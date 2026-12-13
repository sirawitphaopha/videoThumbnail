//! ดึงข้อมูลหนังผู้ใหญ่จากเน็ตแบบ Opt-in (ROADMAP ข้อ 20.4–20.7 · แผน docs/PLAN-2026-12-11-ข้อมูลหนังผู้ใหญ่.md ขั้น 3)
//! ใช้ curl.exe ของ Windows (แบบเดียวกับ app/latest.rs) ไม่เพิ่ม crate · ตรวจสวิตช์ jav_online_enabled ทุกครั้ง · มีแคชในเครื่อง

use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::os::windows::process::CommandExt;

use serde_json::Value;
use tauri::{AppHandle, Emitter, Manager};

use crate::app::actlog;
use crate::app::lock::LockExt;
use crate::app::store::SettingsStore;
use crate::media::javcode::{parse_code, same_code};

use super::fetch_html::{
    parse_javdb_detail, parse_javdb_search, parse_javlibrary_detail,
    parse_javlibrary_search, parse_mgstage_detail,
};
use super::fetch_javbus::parse_javbus_detail;
use super::{fetch_more, merge, names, pace, prefix, webcookie, JavMeta};
// ตัวอ่าน JSON ของ r18.dev กับ FANZA แยกไป fetch_json.rs ให้ไฟล์นี้ไม่เกิน 600 บรรทัด (BUGS ข้อ 429 · กฎขนาดไฟล์ BUGS ข้อ 173) ส่งต่อชื่อเดิมให้ที่อื่นเรียกได้เหมือนเดิม
use super::fetch_json::{parse_fanza_json, r18_checked};
use super::fetch_json::jstr;

const CREATE_NO_WINDOW: u32 = 0x0800_0000;
pub(crate) const BROWSER_UA: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

pub(crate) fn cache_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let d = app
        .path()
        .app_local_data_dir()
        .map_err(|e| format!("หาโฟลเดอร์แคชไม่ได้ {e}"))?
        .join("cache")
        .join("javmeta");
    fs::create_dir_all(&d).map_err(|e| format!("สร้างโฟลเดอร์แคชไม่ได้ {e}"))?;
    Ok(d)
}

pub(super) fn safe_key(code: &str) -> String {
    code.chars()
        .map(|c| if c.is_ascii_alphanumeric() || c == '-' { c.to_ascii_uppercase() } else { '_' })
        .collect()
}

/// ชื่อไฟล์รูปนักแสดง เก็บตัวอักษรเดิมทุกภาษา (คันจิ ไทย) ตัวที่ Windows ห้ามเป็น _ ต่อท้ายด้วยค่า hash ของชื่อเต็ม ชื่อต่างกันไม่ทับกัน
/// (BUGS ข้อ 365.2 · เดิมใช้ safe_key ที่เปลี่ยนทุกตัวนอกอักษรอังกฤษเป็น _ ชื่อคันจิสี่ตัวทุกคนได้ ____.jpg รูปทับกัน ลองแล้ว 試験一号 กับ 試験二号 ได้ไฟล์เดียวกัน)
pub(crate) fn photo_key(name: &str) -> String {
    let clean: String = name
        .trim()
        .chars()
        .map(|c| if c.is_alphanumeric() || c == '-' || c == ' ' { c } else { '_' })
        .take(40)
        .collect();
    let clean = clean.trim();
    // FNV-1a 64 บิต ไม่ต้องพึ่งห้องสมุดเพิ่ม ค่าคงที่ทุกครั้งที่รัน
    let mut h: u64 = 0xcbf2_9ce4_8422_2325;
    for b in name.trim().as_bytes() {
        h ^= u64::from(*b);
        h = h.wrapping_mul(0x0100_0000_01b3);
    }
    format!("{}_{:016x}", if clean.is_empty() { "actress" } else { clean }, h)
}

fn classify_net_err(stderr: &str) -> String {
    let low = stderr.to_ascii_lowercase();
    if low.contains("could not resolve host")
        || low.contains("failed to connect")
        || low.contains("network is unreachable")
        || low.contains("connection timed out")
        || low.contains("timed out")
    {
        return "คอมพิวเตอร์ไม่ได้เชื่อมต่ออินเทอร์เน็ต หรือติดต่อเว็บปลายทางไม่ได้ (ตรวจ Wi-Fi / สาย LAN / Proxy)".into();
    }
    let err = stderr.trim();
    if err.is_empty() { "ดึงข้อมูลไม่สำเร็จ".into() } else { err.to_string() }
}

pub(crate) fn http_get_opts(url: &str, proxy: &str, cookie: Option<&str>, ua: &str) -> Result<String, String> {
    http_get_timeout(url, proxy, cookie, ua, 15)
}

/// เหมือน http_get_opts แต่กำหนดเวลารอเอง · หน้าแรกของ JavBus ตอบช้ากว่า 15 วินาทีบ่อย ลองแล้วได้ใน 40 วินาที (BUGS ข้อ 369.8)
pub(crate) fn http_get_timeout(url: &str, proxy: &str, cookie: Option<&str>, ua: &str, secs: u32) -> Result<String, String> {
    String::from_utf8(http_get_bytes(url, proxy, cookie, ua, secs)?).map_err(|e| format!("ข้อมูลที่ได้ไม่ใช่ UTF-8 {e}"))
}

/// ไบต์ดิบของหน้าเว็บ ไว้ถอดรหัสเองสำหรับเว็บที่ไม่ใช่ UTF-8 เช่น Caribbeancom ใช้ EUC-JP (BUGS ข้อ 471.3)
pub(crate) fn http_get_bytes(url: &str, proxy: &str, cookie: Option<&str>, ua: &str, secs: u32) -> Result<Vec<u8>, String> {
    curl_bytes(url, proxy, cookie, ua, secs, &[])
}

/// 64 KB แรกของไฟล์ ไว้อ่านขนาดรูปจากหัวไฟล์ ไม่โหลดทั้งรูป (ปกความละเอียดสูง BUGS ข้อ 475.4)
pub(crate) fn http_get_head(url: &str, proxy: &str, ua: &str) -> Result<Vec<u8>, String> {
    curl_bytes(url, proxy, None, ua, 15, &["-r", "0-65535"])
}

/// DNS ของเครื่องหาชื่อเว็บไม่เจอ (ผู้ให้บริการเน็ตกันเว็บผู้ใหญ่ด้วย DNS เช่น adult.contents.fc2.com) · ลองซ้ำผ่าน DNS ของ Cloudflare
/// (BUGS ข้อ 514.7 พี่กันสั่ง "ลองถามคลาวแฟร์" · วัดแล้ว DNS เราเตอร์ตอบว่าไม่มีโดเมน 1.1.1.1 ตอบได้ curl.exe ของ Windows 8.13 รองรับ --doh-url)
pub(crate) const DOH_URL: &str = "https://1.1.1.1/dns-query";

/// ข้อความผิดพลาดของ curl ที่แปลว่าหาชื่อเว็บไม่เจอ ไม่ใช่เน็ตหลุด
pub(crate) fn dns_failed(stderr: &str) -> bool {
    stderr.to_ascii_lowercase().contains("could not resolve host")
}

fn curl_bytes(url: &str, proxy: &str, cookie: Option<&str>, ua: &str, secs: u32, extra: &[&str]) -> Result<Vec<u8>, String> {
    match curl_once(url, proxy, cookie, ua, secs, extra, false) {
        // ใช้ Proxy อยู่ Proxy หาชื่อเว็บเอง ไม่ลองซ้ำ
        Err(e) if proxy.trim().is_empty() && dns_failed(&e) => curl_once(url, proxy, cookie, ua, secs, extra, true).map_err(|e2| {
            if dns_failed(&e2) { "หาเว็บปลายทางไม่เจอ ทั้ง DNS ของเครื่องและ DNS ของ Cloudflare (ตรวจ Wi-Fi สาย LAN หรือ Proxy)".into() } else { classify_net_err(&e2) }
        }),
        Err(e) => Err(classify_net_err(&e)),
        Ok(v) => Ok(v),
    }
}

/// เรียก curl หนึ่งครั้ง · doh ถามชื่อเว็บผ่าน Cloudflare · คืน stderr ดิบตอนไม่สำเร็จ ให้คนเรียกแปลเป็นข้อความ
fn curl_once(url: &str, proxy: &str, cookie: Option<&str>, ua: &str, secs: u32, extra: &[&str], doh: bool) -> Result<Vec<u8>, String> {
    let mut cmd = Command::new("curl.exe");
    cmd.creation_flags(CREATE_NO_WINDOW);
    let t = secs.to_string();
    cmd.args(["-fsSL", "--max-time", t.as_str(), "-A", ua]);
    cmd.args(extra);
    if let Some(c) = cookie {
        cmd.args(["-b", c]);
    }
    if !proxy.trim().is_empty() {
        cmd.args(["--proxy", proxy.trim()]);
    }
    if doh {
        cmd.args(["--doh-url", DOH_URL]);
    }
    cmd.arg(url);
    let out = cmd.output().map_err(|e| format!("เรียก curl.exe ไม่ได้ {e}"))?;
    if !out.status.success() {
        return Err(String::from_utf8_lossy(&out.stderr).into_owned());
    }
    Ok(out.stdout)
}

fn http_get(url: &str, proxy: &str) -> Result<String, String> {
    http_get_opts(url, proxy, None, "Medikammer/0.12")
}

fn fetch_mgstage(code: &str, movie_id: &str, proxy: &str) -> Result<JavMeta, String> {
    let url = format!("https://www.mgstage.com/product/product_detail/{}/", url_part(code));
    match http_get_opts(&url, proxy, Some("adc=1"), BROWSER_UA) {
        // หน้าที่ได้ต้องเป็นรหัสที่ขอ เว็บพาไปหน้าอื่นไม่บันทึกข้อมูลขยะ (AUDIT-2026-12-12 ข้อ 33 · BUGS ข้อ 450.6)
        Ok(html) => parse_mgstage_detail(&html, movie_id, code).and_then(|m| checked_code(m, code, "MGStage")),
        Err(e) if e.contains("403") => Err("MGStage บล็อก IP นอกญี่ปุ่น (ตั้ง Proxy ญี่ปุ่นในตั้งค่าได้)".into()),
        Err(e) => Err(e),
    }
}

/// cookie มาจาก webcookie::cookie_for คุกกี้ตั้งต้นของเว็บรวมกับคุกกี้ Cloudflare ที่จดจากหน้าต่างเว็บ (AUDIT-2026-12-12 ข้อ 71)
fn fetch_javdb(code: &str, movie_id: &str, proxy: &str, cookie: &str) -> Result<JavMeta, String> {
    let search_url = format!("https://javdb.com/search?q={}&f=all&locale=en", url_part(code));
    let search_html = http_get_opts(&search_url, proxy, Some(cookie), BROWSER_UA)?;
    let path = parse_javdb_search(&search_html, code)
        .ok_or_else(|| format!("ไม่พบรหัส {code} บน JavDB"))?;
    let detail_url = format!("https://javdb.com{path}?locale=en");
    let detail_html = http_get_opts(&detail_url, proxy, Some(cookie), BROWSER_UA)?;
    parse_javdb_detail(&detail_html, movie_id, code)
}

fn fetch_javbus(code: &str, movie_id: &str, proxy: &str, cookie: &str) -> Result<JavMeta, String> {
    let url = format!("https://www.javbus.com/{}", url_part(code));
    let html = http_get_opts(&url, proxy, Some(cookie), BROWSER_UA)?;
    parse_javbus_detail(&html, movie_id, code)
}

fn fetch_javlibrary(code: &str, movie_id: &str, proxy: &str, cookie: &str) -> Result<JavMeta, String> {
    let url = format!("https://www.javlibrary.com/en/vl_searchbyid.php?keyword={}", url_part(code));
    let html = http_get_opts(&url, proxy, Some(cookie), BROWSER_UA)?;
    if html.contains("Just a moment") || html.contains("cf-challenge") {
        return Err("JavLibrary ติด Cloudflare เปิดเว็บนี้ในหน้าต่างเว็บผ่านด่านครั้งหนึ่ง ตัวดึงจะใช้คุกกี้นั้นต่อ".into());
    }
    if html.contains("video_title") {
        return parse_javlibrary_detail(&html, movie_id, code);
    }
    let path = parse_javlibrary_search(&html, code)
        .ok_or_else(|| format!("ไม่พบรหัส {code} บน JavLibrary"))?;
    let detail_url = format!("https://www.javlibrary.com/en{path}");
    let detail_html = http_get_opts(&detail_url, proxy, Some(cookie), BROWSER_UA)?;
    parse_javlibrary_detail(&detail_html, movie_id, code)
}

pub(crate) fn download_file(url: &str, dest: &Path, proxy: &str) -> Result<(), String> {
    download_with(url, dest, proxy, "Medikammer/0.12", None)
}

/// โหลดไฟล์แบบกำหนดตัวตนเบราว์เซอร์กับหน้าที่อ้างอิง · รูปของ JavBus ต้องบอกว่ามาจากหน้าเว็บของเขา ไม่งั้น Cloudflare ตอบ 403 (BUGS ข้อ 369.8)
/// เข้ารหัสส่วนที่ต่อเข้าลิงก์ ตัวที่ไม่ใช่ A-Z a-z 0-9 - _ . ~ เป็น %XX · รหัสที่พิมพ์มีวรรค (FC2 PPV 123456) curl ไม่พัง (Gemini ชี้ BUGS ข้อ 527)
pub(crate) fn url_part(s: &str) -> String {
    s.bytes().map(|b| if b.is_ascii_alphanumeric() || b"-_.~".contains(&b) { char::from(b).to_string() } else { format!("%{b:02X}") }).collect()
}

static PARTIAL_SEQ: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);

/// โหลดไฟล์ลง dest · DNS ในบ้านหาเว็บไม่เจอลองซ้ำผ่าน Cloudflare แบบเดียวกับ curl_bytes · บอกเหตุผลที่โหลดไม่ได้ (Gemini ชี้ BUGS ข้อ 527)
pub(crate) fn download_with(url: &str, dest: &Path, proxy: &str, ua: &str, referer: Option<&str>) -> Result<(), String> {
    match download_once(url, dest, proxy, ua, referer, false) {
        Err(e) if proxy.trim().is_empty() && dns_failed(&e) => download_once(url, dest, proxy, ua, referer, true).map_err(|e2| format!("โหลดรูปปกไม่สำเร็จ {}", classify_net_err(&e2))),
        Err(e) => Err(format!("โหลดรูปปกไม่สำเร็จ {}", classify_net_err(&e))),
        Ok(()) => Ok(()),
    }
}

/// โหลดหนึ่งครั้ง · คืน stderr ดิบตอน curl ไม่สำเร็จ · ไฟล์ชั่วคราวต่อท้ายเลขโปรเซสกับลำดับ โหลดพร้อมกันไม่ชน
fn download_once(url: &str, dest: &Path, proxy: &str, ua: &str, referer: Option<&str>, doh: bool) -> Result<(), String> {
    if let Some(p) = dest.parent() {
        fs::create_dir_all(p).map_err(|e| format!("สร้างโฟลเดอร์ไม่ได้ {e}"))?;
    }
    let seq = PARTIAL_SEQ.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
    let tmp = PathBuf::from(format!("{}.{}-{seq}.partial", dest.display(), std::process::id()));
    let mut cmd = Command::new("curl.exe");
    cmd.creation_flags(CREATE_NO_WINDOW);
    cmd.args(["-fsSL", "--max-time", "25", "-A", ua]);
    if let Some(r) = referer {
        cmd.args(["-e", r]);
    }
    cmd.arg("-o");
    cmd.arg(&tmp);
    if !proxy.trim().is_empty() {
        cmd.args(["--proxy", proxy.trim()]);
    }
    if doh {
        cmd.args(["--doh-url", DOH_URL]);
    }
    cmd.arg(url);
    let out = cmd.output().map_err(|e| format!("เรียก curl.exe ไม่ได้ {e}"))?;
    if !out.status.success() {
        let _ = fs::remove_file(&tmp);
        return Err(String::from_utf8_lossy(&out.stderr).into_owned());
    }
    let _ = fs::remove_file(dest);
    fs::rename(&tmp, dest).map_err(|e| format!("บันทึกรูปปกไม่ได้ {e}"))
}

/// วันนี้แบบ YYYY-MM-DD (เวลาสากล)
pub(crate) fn today_ymd() -> String {
    let days = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs() / 86_400).unwrap_or(0) as i64;
    // แปลงวันนับจาก 1970 เป็นวันที่ (Howard Hinnant civil_from_days)
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    format!("{:04}-{m:02}-{d:02}", yoe + era * 400 + i64::from(m <= 2))
}

/// ข้อมูลที่ควรจำไว้ · เรื่องที่ยังไม่ออก (วันออกยังไม่ถึงหรือไม่มีวันออก) หรือยังไม่มีนักแสดง ไม่จำ ดึงครั้งหน้าลองใหม่
/// เดิมจำข้อมูลไม่ครบของเรื่องที่ยังไม่ออกไว้ตลอด (AUDIT-2026-12-12 ข้อ 37 · BUGS ข้อ 450.10)
pub(crate) fn cache_ok(m: &JavMeta, today: &str) -> bool {
    !m.actresses.is_empty() && !m.release_date.trim().is_empty() && m.release_date.as_str() <= today
}

/// รหัสที่หน้าเว็บบอกต้องตรงกับที่ขอ ไม่งั้นถือว่าเว็บพาไปเรื่องอื่น (BUGS ข้อ 370.7)
pub(super) fn checked_code(m: JavMeta, code: &str, site: &str) -> Result<JavMeta, String> {
    if m.code.is_empty() || same_code(&m.code, code) { Ok(m) } else { Err(format!("{site} พาไปเรื่อง {} ไม่ใช่ {code}", m.code)) }
}


/// ดึงข้อมูล 1 เรื่องตามรหัส (ตรวจสวิตช์ jav_online_enabled + แคช + Fallback)
#[tauri::command]
pub async fn jav_fetch_one(
    app: AppHandle,
    movie_id: String,
    code: String,
    force: bool,
    quick: Option<bool>,
) -> Result<JavMeta, String> {
    // quick = หน้าดึงล่าสุดดึงชื่อใต้รูปเบื้องหลัง ถาม r18.dev เว็บเดียว ไม่ไล่ทุกเว็บ ไม่แย่งคิวงานที่สั่งเอง (AUDIT-2026-12-12 ข้อ 37 · BUGS ข้อ 450.10)
    let quick = quick.unwrap_or(false);
    let (online, api_id, aff_id, proxy, prio, fill, hires, (collect, skip)) = {
        let s = app.state::<SettingsStore>();
        let g = s.current.lock_or_recover();
        (g.jav_online_enabled, g.jav_dmm_api_id.clone(), g.jav_dmm_aff_id.clone(), g.jav_proxy.clone(), g.jav_field_priority.clone(), g.jav_fill_missing, g.jav_hires_covers, (g.jav_cover_collect, g.jav_cover_skip.clone()))
    };
    if !online {
        return Err("ปิดการออกเน็ตอยู่ในหน้าตั้งค่าคลังหนังผู้ใหญ่ (เปิดสวิตช์ก่อนดึงข้อมูล)".into());
    }
    let code = code.trim().to_ascii_uppercase();
    if code.is_empty() {
        return Err("กรุณาระบุรหัสหนังก่อนดึงข้อมูล".into());
    }
    let cdir = cache_dir(&app)?;
    let cfile = cdir.join(format!("{}.json", safe_key(&code)));
    // บอกหน้าจอว่ากำลังลองเว็บไหน ลำดับที่เท่าไหร่ (BUGS ข้อ 369.4 พี่กันสั่ง "ระหว่างรอ ต้องมีการบอกนะ ไม่เงียบ")
    // เดิมหน้าจอขึ้นแค่ กำลังดึงข้อมูล… นิ่งตลอด ทั้งที่ไล่หลายเว็บนานได้เป็นนาที
    let ev_app = app.clone();
    let ev_code = code.clone();

    let pre_cids = prefix::candidates(&app, &code);
    // คุกกี้ของแต่ละเว็บ รวมคุกกี้ Cloudflare ที่จดจากหน้าต่างเว็บ (AUDIT-2026-12-12 ข้อ 71 · BUGS ข้อ 464.2)
    let ck_db = webcookie::cookie_for(&app, "javdb.com", "over18=1");
    let ck_bus = webcookie::cookie_for(&app, "javbus.com", "existmag=mag");
    let ck_lib = webcookie::cookie_for(&app, "javlibrary.com", "over18=18");
    let learn_app = app.clone();
    let names_app = app.clone();
    let mut got = tauri::async_runtime::spawn_blocking(move || {
        if !force
            && cfile.is_file()
            && let Ok(bytes) = fs::read(&cfile)
            && let Ok(mut cached) = serde_json::from_slice::<JavMeta>(&bytes)
        {
            cached.movie_id = movie_id;
            return Ok(cached);
        }
        let parsed = parse_code(&code);
        let mut errs: Vec<String> = Vec::new();
        let total = std::cell::Cell::new(0usize);
        // จดเวลาเริ่มของแต่ละเว็บ ไว้บอกว่าเว็บไหนใช้กี่วินาที ลงบันทึกการใช้งานทุกครั้งทั้งได้และไม่ได้ (BUGS ข้อ 370.8 พี่กันถาม "ได้จดเวลาไว้ไหม สำคัญนะ")
        let marks: std::cell::RefCell<Vec<(String, std::time::Instant)>> = std::cell::RefCell::new(vec![]);
        let step = |source: &str| {
            let nth = {
                let mut m = marks.borrow_mut();
                m.push((source.to_string(), std::time::Instant::now()));
                m.len()
            };
            let _ = ev_app.emit("jav-fetch-step", serde_json::json!({ "code": ev_code, "source": source, "n": nth, "total": total.get() }));
        };
        let took = || -> String {
            let m = marks.borrow();
            let now = std::time::Instant::now();
            let parts: Vec<String> = m.iter().enumerate().map(|(i, (src, t))| {
                let end = m.get(i + 1).map(|x| x.1).unwrap_or(now);
                format!("{src} {:.1}", end.duration_since(*t).as_secs_f64())
            }).collect();
            format!("{} วินาที", parts.join(" · "))
        };
        // ปกชั่วคราว Now Printing ไม่จำข้อมูลไว้ ดึงครั้งหน้าจะได้ลองใหม่ (BUGS ข้อ 375 · ROADMAP ข้อ 20.9.8)
        let save_cache = |m: &JavMeta| {
            if m.cover_url.contains("now_printing") || !cache_ok(m, &today_ymd()) { return; }
            if let Ok(bytes) = serde_json::to_vec_pretty(m) {
                let _ = fs::write(&cfile, bytes);
            }
        };

        // ทุกเว็บที่ลองได้ เรียงตามลำดับเดิม (MGStage ของรหัสค่าย MGS · FANZA เมื่อใส่กุญแจ · r18.dev · JavDB · JavBus · JavLibrary)
        // เดิมเว็บแรกที่ได้ชนะทั้งเรื่อง ตอนนี้รวมหลายเว็บ เลือกเว็บต่อช่องตามค่าตั้ง และดึงต่อเมื่อช่องหลักยังว่าง
        // (AUDIT-2026-12-12 ข้อ 72 · BUGS ข้อ 464.3 · app/javmeta/merge.rs)
        type Run<'a> = fetch_more::Run<'a>;
        // รหัสภายในสำหรับ Jav321 ชุดเดียวกับที่ r18.dev ใช้ (BUGS ข้อ 471.3)
        let mut j321_cids = pre_cids.clone();
        if let Some(c) = parsed.dmm_cid.clone()
            && !j321_cids.contains(&c)
        {
            j321_cids.push(c);
        }
        let mut sources: Vec<(&str, Run)> = vec![];
        // 0) รหัสไม่เซ็นเซอร์ (FC2 Caribbeancom ตระกูล 1Pondo Tokyo-Hot) ลองเว็บของค่ายนั้นก่อน (BUGS ข้อ 471.3 · fetch_more.rs)
        if !quick {
            sources.extend(fetch_more::first_sources(&parsed.kind, &code, &movie_id, &proxy));
        }
        // 1) รหัสค่าย MGS / Prestige -> ลอง MGStage ก่อน (ต้องอยู่ญี่ปุ่นหรือตั้ง Proxy ญี่ปุ่น)
        if !quick && parsed.kind == "mgs" {
            sources.push(("MGStage", Box::new(|| pace::call("MGStage", || fetch_mgstage(&code, &movie_id, &proxy)))));
        }
        // 2) ถ้าใส่ DMM/FANZA API key และเป็นรหัสค่ายหลัก ลอง FANZA API v3
        if !quick && !api_id.is_empty() && !aff_id.is_empty() && parsed.kind == "standard" {
            let kw = parsed.dmm_cid.clone().unwrap_or_else(|| code.clone());
            let url = format!(
                "https://api.dmm.com/affiliate/v3/ItemList?api_id={api_id}&affiliate_id={aff_id}&site=FANZA&service_code=digital&floor_code=videoa&keyword={kw}&hits=5&output=json"
            );
            let (px, mid, cd) = (&proxy, &movie_id, &code);
            sources.push(("FANZA", Box::new(move || pace::call("FANZA", || http_get(&url, px)).and_then(|t| parse_fanza_json(&t, mid, cd)))));
        }
        // 3) r18.dev · ลอง content id ที่คำนวณเองก่อน แล้วค่อยถามด้วย dvd_id · ทุกผลต้องมี content_id ตรงกับรหัสที่ขอ
        // (BUGS ข้อ 370.7 เดิมถาม dvd_id ก่อนแล้วเชื่อ content_id ที่ได้ทันที r18.dev ส่งเรื่องอื่นมา ขอ CAWB-040 ได้ cawb00004
        //  ขอ FWAY-105 ได้ fway00015 ข้อมูล 18 จาก 101 เรื่องในรายงานผิดทั้งเรื่อง ทั้งชื่อเรื่อง นักแสดง ปก)
        sources.push(("r18.dev", Box::new(|| {
            let comb = |cid: &str| -> Result<JavMeta, String> {
                let text = pace::call("r18.dev", || http_get(&format!("https://r18.dev/videos/vod/movies/detail/-/combined={cid}/json"), &proxy))?;
                let m = r18_checked(&text, &movie_id, &code)?;
                // ได้ด้วยรหัสภายในแบบมีเลขค่าย จดเลขค่ายไว้ (BUGS ข้อ 373.1)
                prefix::learn_from_name(&learn_app, &format!("{cid}pl.jpg"), "ผลดึงจาก r18.dev");
                Ok(m)
            };
            let mut why = vec![];
            // รหัสภายในแบบมีเลขค่ายจากตารางเลขค่ายก่อน แล้วแบบไม่มีเลขค่าย (BUGS ข้อ 373.1 เดิมไม่รู้เลขค่าย 16 เรื่องดึงไม่ได้)
            let mut cids = pre_cids.clone();
            if let Some(c) = parsed.dmm_cid.clone()
                && !cids.contains(&c)
            {
                cids.push(c);
            }
            for cid in &cids {
                match comb(cid) { Ok(m) => return Ok(m), Err(e) => why.push(format!("{cid}: {e}")) }
            }
            let dvd_text = pace::call("r18.dev", || http_get(&format!("https://r18.dev/videos/vod/movies/detail/-/dvd_id={}/json", url_part(&code)), &proxy))?;
            let cid = serde_json::from_str::<Value>(&dvd_text).ok().map(|v| jstr(&v, "content_id")).unwrap_or_default();
            if !cid.is_empty() && !cids.contains(&cid) {
                if !same_code(&cid, &code) {
                    why.push(format!("ส่งเรื่องอื่นมา ({cid}) ไม่ใช่ {code}"));
                    return Err(why.join(" · "));
                }
                if let Ok(m) = comb(&cid) { return Ok(m); }
            }
            r18_checked(&dvd_text, &movie_id, &code).map_err(|e| { why.push(e); why.join(" · ") })
        })));
        // 4) JavDB → JavBus → JavLibrary
        if !quick {
            sources.push(("JavDB", Box::new(|| pace::call("JavDB", || fetch_javdb(&code, &movie_id, &proxy, &ck_db)).and_then(|m| checked_code(m, &code, "JavDB")))));
            sources.push(("JavBus", Box::new(|| pace::call("JavBus", || fetch_javbus(&code, &movie_id, &proxy, &ck_bus)).and_then(|m| checked_code(m, &code, "JavBus")))));
            sources.push(("JavLibrary", Box::new(|| pace::call("JavLibrary", || fetch_javlibrary(&code, &movie_id, &proxy, &ck_lib)).and_then(|m| checked_code(m, &code, "JavLibrary")))));
            // 5) Jav321 เว็บเสริมแบบ Javinizer (BUGS ข้อ 471.3)
            sources.extend(fetch_more::late_sources(&parsed.kind, &code, &movie_id, &proxy, &j321_cids));
        }
        total.set(sources.len());
        let mut got: Vec<JavMeta> = vec![];
        let mut tried: Vec<String> = vec![];
        for (i, (name, run)) in sources.iter().enumerate() {
            // ได้ข้อมูลแล้วและช่องที่ต้องการครบ หยุด ไม่ไล่เว็บที่เหลือ · เปิดเก็บปกจากทุกเว็บไว้ให้เลือก ไล่ครบทุกเว็บ (BUGS ข้อ 476.5 พี่กัน "ตอนดึงอาจจะช้า ไม่เป็นไร")
            if !got.is_empty() && !(collect && !quick) && !merge::need_more(&got, &prio, fill && !quick, &sources[i..].iter().map(|(n, _)| *n).collect::<Vec<&str>>()) {
                break;
            }
            step(name);
            tried.push(name.to_string());
            match run() {
                Ok(m) => got.push(m),
                Err(e) => errs.push(format!("{name}: {e}")),
            }
        }
        let t = took();
        // เว็บที่ปิดไว้ในหน้าตั้งค่าไม่เอาปก ทั้งปกหลักและตัวเลือก ช่องอื่นของเว็บนั้นยังใช้ (BUGS ข้อ 476.5)
        for m in got.iter_mut().filter(|m| skip.iter().any(|s| s == &m.source)) {
            m.cover_url.clear();
            m.covers.clear();
        }
        match merge::merge(&got, &prio) {
            Some(mut m) => {
                // ปกความละเอียดสูงจาก XCITY หรือ av-channel แทนปกเดิม เว้นแต่ตั้งเว็บของช่องปกไว้เอง (BUGS ข้อ 475.4 · fetch_hires.rs)
                if hires && !quick && !prio.contains_key("cover")
                    && let Some((site, url)) = fetch_more::hires_cover(&code, &proxy, &skip)
                {
                    m.covers.push(super::CoverSrc { site: site.to_string(), url: url.clone() });
                    m.cover_url = url;
                    m.source = format!("{} + ปกจาก {site}", m.source);
                }
                // ดึงแบบเร็ว (r18.dev เว็บเดียว) ไม่จดแคชหลัก ดึงเต็มทีหลังจะได้ถามทุกเว็บ ได้ปกจากทุกเว็บ (Gemini ชี้ BUGS ข้อ 527)
                if !quick { save_cache(&m); }
                actlog::note("ดึงข้อมูลหนัง", &format!("{code} ← {} · {t}", m.source));
                Ok(m)
            }
            None if quick => Err(format!("r18.dev ไม่มีข้อมูล {code} (ดึงแบบเร็ว กดที่เรื่องเพื่อลองทุกเว็บ)")),
            None => {
                actlog::note("ดึงข้อมูลหนังไม่สำเร็จ", &format!("{code} · {t}"));
                Err(format!("ดึงข้อมูล {code} ไม่สำเร็จ ({}) · ใช้เวลา {t}", errs.join(" · ")))
            }
        }
    })
    .await
    .map_err(|e| e.to_string())??;
    // ชื่อนักแสดงสองภาษา ล้างชื่อค่าย ทั้งข้อมูลที่ดึงใหม่และที่จำไว้ (BUGS ข้อ 394.1)
    names::fix(&names_app, &mut got);
    // คำที่เว็บเซ็นเซอร์ไว้ในข้อมูลภาษาอังกฤษ แทนด้วยคำจริง ทั้งข้อมูลที่ดึงใหม่และที่จำไว้ (BUGS ข้อ 470.10)
    super::uncensor::fix(&mut got);
    Ok(got)
}

