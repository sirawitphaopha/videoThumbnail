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
    parse_javbus_detail, parse_javdb_detail, parse_javdb_search, parse_javlibrary_detail,
    parse_javlibrary_search, parse_mgstage_detail,
};
use super::{names, pace, prefix, JavMeta};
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

fn safe_key(code: &str) -> String {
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
    let mut cmd = Command::new("curl.exe");
    cmd.creation_flags(CREATE_NO_WINDOW);
    let t = secs.to_string();
    cmd.args(["-fsSL", "--max-time", t.as_str(), "-A", ua]);
    if let Some(c) = cookie {
        cmd.args(["-b", c]);
    }
    if !proxy.trim().is_empty() {
        cmd.args(["--proxy", proxy.trim()]);
    }
    cmd.arg(url);
    let out = cmd.output().map_err(|e| format!("เรียก curl.exe ไม่ได้ {e}"))?;
    if !out.status.success() {
        let err = String::from_utf8_lossy(&out.stderr);
        return Err(classify_net_err(&err));
    }
    String::from_utf8(out.stdout).map_err(|e| format!("ข้อมูลที่ได้ไม่ใช่ UTF-8 {e}"))
}

fn http_get(url: &str, proxy: &str) -> Result<String, String> {
    http_get_opts(url, proxy, None, "Medikammer/0.12")
}

fn fetch_mgstage(code: &str, movie_id: &str, proxy: &str) -> Result<JavMeta, String> {
    let url = format!("https://www.mgstage.com/product/product_detail/{code}/");
    match http_get_opts(&url, proxy, Some("adc=1"), BROWSER_UA) {
        Ok(html) => parse_mgstage_detail(&html, movie_id, code),
        Err(e) if e.contains("403") => Err("MGStage บล็อก IP นอกญี่ปุ่น (ตั้ง Proxy ญี่ปุ่นในตั้งค่าได้)".into()),
        Err(e) => Err(e),
    }
}

fn fetch_javdb(code: &str, movie_id: &str, proxy: &str) -> Result<JavMeta, String> {
    let search_url = format!("https://javdb.com/search?q={code}&f=all&locale=en");
    let search_html = http_get_opts(&search_url, proxy, Some("over18=1"), BROWSER_UA)?;
    let path = parse_javdb_search(&search_html, code)
        .ok_or_else(|| format!("ไม่พบรหัส {code} บน JavDB"))?;
    let detail_url = format!("https://javdb.com{path}?locale=en");
    let detail_html = http_get_opts(&detail_url, proxy, Some("over18=1"), BROWSER_UA)?;
    parse_javdb_detail(&detail_html, movie_id, code)
}

fn fetch_javbus(code: &str, movie_id: &str, proxy: &str) -> Result<JavMeta, String> {
    let url = format!("https://www.javbus.com/{code}");
    let html = http_get_opts(&url, proxy, Some("existmag=mag"), BROWSER_UA)?;
    parse_javbus_detail(&html, movie_id, code)
}

fn fetch_javlibrary(code: &str, movie_id: &str, proxy: &str) -> Result<JavMeta, String> {
    let url = format!("https://www.javlibrary.com/en/vl_searchbyid.php?keyword={code}");
    let html = http_get_opts(&url, proxy, Some("over18=18"), BROWSER_UA)?;
    if html.contains("Just a moment") || html.contains("cf-challenge") {
        return Err("JavLibrary ติด Cloudflare (ไม่ข้าม)".into());
    }
    if html.contains("video_title") {
        return parse_javlibrary_detail(&html, movie_id, code);
    }
    let path = parse_javlibrary_search(&html, code)
        .ok_or_else(|| format!("ไม่พบรหัส {code} บน JavLibrary"))?;
    let detail_url = format!("https://www.javlibrary.com/en{path}");
    let detail_html = http_get_opts(&detail_url, proxy, Some("over18=18"), BROWSER_UA)?;
    parse_javlibrary_detail(&detail_html, movie_id, code)
}

pub(crate) fn download_file(url: &str, dest: &Path, proxy: &str) -> Result<(), String> {
    download_with(url, dest, proxy, "Medikammer/0.12", None)
}

/// โหลดไฟล์แบบกำหนดตัวตนเบราว์เซอร์กับหน้าที่อ้างอิง · รูปของ JavBus ต้องบอกว่ามาจากหน้าเว็บของเขา ไม่งั้น Cloudflare ตอบ 403 (BUGS ข้อ 369.8)
pub(crate) fn download_with(url: &str, dest: &Path, proxy: &str, ua: &str, referer: Option<&str>) -> Result<(), String> {
    if let Some(p) = dest.parent() {
        fs::create_dir_all(p).map_err(|e| format!("สร้างโฟลเดอร์ไม่ได้ {e}"))?;
    }
    let tmp = PathBuf::from(format!("{}.partial", dest.display()));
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
    cmd.arg(url);
    let out = cmd.output().map_err(|e| format!("เรียก curl.exe ไม่ได้ {e}"))?;
    if !out.status.success() {
        let _ = fs::remove_file(&tmp);
        return Err("โหลดรูปปกไม่สำเร็จ".into());
    }
    let _ = fs::remove_file(dest);
    fs::rename(&tmp, dest).map_err(|e| format!("บันทึกรูปปกไม่ได้ {e}"))
}

/// รหัสที่หน้าเว็บบอกต้องตรงกับที่ขอ ไม่งั้นถือว่าเว็บพาไปเรื่องอื่น (BUGS ข้อ 370.7)
fn checked_code(m: JavMeta, code: &str, site: &str) -> Result<JavMeta, String> {
    if m.code.is_empty() || same_code(&m.code, code) { Ok(m) } else { Err(format!("{site} พาไปเรื่อง {} ไม่ใช่ {code}", m.code)) }
}


/// ดึงข้อมูล 1 เรื่องตามรหัส (ตรวจสวิตช์ jav_online_enabled + แคช + Fallback)
#[tauri::command]
pub async fn jav_fetch_one(
    app: AppHandle,
    movie_id: String,
    code: String,
    force: bool,
) -> Result<JavMeta, String> {
    let (online, api_id, aff_id, proxy) = {
        let s = app.state::<SettingsStore>();
        let g = s.current.lock_or_recover();
        (g.jav_online_enabled, g.jav_dmm_api_id.clone(), g.jav_dmm_aff_id.clone(), g.jav_proxy.clone())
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
        let total = usize::from(parsed.kind == "mgs") + usize::from(!api_id.is_empty() && !aff_id.is_empty() && parsed.kind == "standard") + 4;
        // จดเวลาเริ่มของแต่ละเว็บ ไว้บอกว่าเว็บไหนใช้กี่วินาที ลงบันทึกการใช้งานทุกครั้งทั้งได้และไม่ได้ (BUGS ข้อ 370.8 พี่กันถาม "ได้จดเวลาไว้ไหม สำคัญนะ")
        let marks: std::cell::RefCell<Vec<(String, std::time::Instant)>> = std::cell::RefCell::new(vec![]);
        let step = |source: &str| {
            let nth = {
                let mut m = marks.borrow_mut();
                m.push((source.to_string(), std::time::Instant::now()));
                m.len()
            };
            let _ = ev_app.emit("jav-fetch-step", serde_json::json!({ "code": ev_code, "source": source, "n": nth, "total": total }));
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
            if m.cover_url.contains("now_printing") { return; }
            if let Ok(bytes) = serde_json::to_vec_pretty(m) {
                let _ = fs::write(&cfile, bytes);
            }
        };

        // 1) รหัสค่าย MGS / Prestige -> ลอง MGStage ก่อน (ต้องอยู่ญี่ปุ่นหรือตั้ง Proxy ญี่ปุ่น)
        if parsed.kind == "mgs" {
            step("MGStage");
            match pace::call("MGStage", || fetch_mgstage(&code, &movie_id, &proxy)) {
                Ok(m) => {
                    save_cache(&m);
                    actlog::note("ดึงข้อมูลหนัง", &format!("{code} ← MGStage · {}", took()));
                    return Ok(m);
                }
                Err(e) => errs.push(format!("MGStage: {e}")),
            }
        }

        // 2) ถ้าใส่ DMM/FANZA API key และเป็นรหัสค่ายหลัก ลอง FANZA API v3 ก่อน
        if !api_id.is_empty() && !aff_id.is_empty() && parsed.kind == "standard" {
            step("FANZA");
            let kw = parsed.dmm_cid.as_deref().unwrap_or(&code);
            let url = format!(
                "https://api.dmm.com/affiliate/v3/ItemList?api_id={api_id}&affiliate_id={aff_id}&site=FANZA&service_code=digital&floor_code=videoa&keyword={kw}&hits=5&output=json"
            );
            match pace::call("FANZA", || http_get(&url, &proxy)).and_then(|t| parse_fanza_json(&t, &movie_id, &code)) {
                Ok(m) => {
                    save_cache(&m);
                    actlog::note("ดึงข้อมูลหนัง", &format!("{code} ← FANZA · {}", took()));
                    return Ok(m);
                }
                Err(e) => errs.push(format!("FANZA: {e}")),
            }
        }

        // 3) r18.dev · ลอง content id ที่คำนวณเองก่อน แล้วค่อยถามด้วย dvd_id · ทุกผลต้องมี content_id ตรงกับรหัสที่ขอ
        // (BUGS ข้อ 370.7 เดิมถาม dvd_id ก่อนแล้วเชื่อ content_id ที่ได้ทันที r18.dev ส่งเรื่องอื่นมา ขอ CAWB-040 ได้ cawb00004
        //  ขอ FWAY-105 ได้ fway00015 ข้อมูล 18 จาก 101 เรื่องในรายงานผิดทั้งเรื่อง ทั้งชื่อเรื่อง นักแสดง ปก)
        step("r18.dev");
        let r18_res = (|| -> Result<JavMeta, String> {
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
            let dvd_text = pace::call("r18.dev", || http_get(&format!("https://r18.dev/videos/vod/movies/detail/-/dvd_id={code}/json"), &proxy))?;
            let cid = serde_json::from_str::<Value>(&dvd_text).ok().map(|v| jstr(&v, "content_id")).unwrap_or_default();
            if !cid.is_empty() && !cids.contains(&cid) {
                if !same_code(&cid, &code) {
                    why.push(format!("ส่งเรื่องอื่นมา ({cid}) ไม่ใช่ {code}"));
                    return Err(why.join(" · "));
                }
                if let Ok(m) = comb(&cid) { return Ok(m); }
            }
            r18_checked(&dvd_text, &movie_id, &code).map_err(|e| { why.push(e); why.join(" · ") })
        })();
        match r18_res {
            Ok(m) => {
                save_cache(&m);
                actlog::note("ดึงข้อมูลหนัง", &format!("{code} ← r18.dev · {}", took()));
                return Ok(m);
            }
            Err(e) => errs.push(format!("r18.dev: {e}")),
        }

        // 4) Fallback ไป JavDB → JavBus → JavLibrary
        step("JavDB");
        match pace::call("JavDB", || fetch_javdb(&code, &movie_id, &proxy)).and_then(|m| checked_code(m, &code, "JavDB")) {
            Ok(m) => {
                save_cache(&m);
                actlog::note("ดึงข้อมูลหนัง", &format!("{code} ← JavDB · {}", took()));
                return Ok(m);
            }
            Err(e) => errs.push(format!("JavDB: {e}")),
        }
        step("JavBus");
        match pace::call("JavBus", || fetch_javbus(&code, &movie_id, &proxy)).and_then(|m| checked_code(m, &code, "JavBus")) {
            Ok(m) => {
                save_cache(&m);
                actlog::note("ดึงข้อมูลหนัง", &format!("{code} ← JavBus · {}", took()));
                return Ok(m);
            }
            Err(e) => errs.push(format!("JavBus: {e}")),
        }
        step("JavLibrary");
        match pace::call("JavLibrary", || fetch_javlibrary(&code, &movie_id, &proxy)).and_then(|m| checked_code(m, &code, "JavLibrary")) {
            Ok(m) => {
                save_cache(&m);
                actlog::note("ดึงข้อมูลหนัง", &format!("{code} ← JavLibrary · {}", took()));
                Ok(m)
            }
            Err(e) => {
                errs.push(format!("JavLibrary: {e}"));
                let t = took();
                actlog::note("ดึงข้อมูลหนังไม่สำเร็จ", &format!("{code} · {t}"));
                Err(format!("ดึงข้อมูล {code} ไม่สำเร็จ ({}) · ใช้เวลา {t}", errs.join(" · ")))
            }
        }
    })
    .await
    .map_err(|e| e.to_string())??;
    // ชื่อนักแสดงสองภาษา ล้างชื่อค่าย ทั้งข้อมูลที่ดึงใหม่และที่จำไว้ (BUGS ข้อ 394.1)
    names::fix(&names_app, &mut got);
    Ok(got)
}

/// โหลดรูปปกจาก coverUrl ลงแคชในเครื่อง (ใช้เปิดต่อใน CropDialog หรือจับคู่ปก)
#[tauri::command]
pub async fn jav_download_cover(app: AppHandle, url: String, code: String) -> Result<String, String> {
    let (online, proxy) = {
        let s = app.state::<SettingsStore>();
        let g = s.current.lock_or_recover();
        (g.jav_online_enabled, g.jav_proxy.clone())
    };
    if !online {
        return Err("ปิดการออกเน็ตอยู่ในหน้าตั้งค่าคลังหนังผู้ใหญ่".into());
    }
    if !url.starts_with("http://") && !url.starts_with("https://") {
        return Err("ลิงก์รูปปกไม่ถูกต้อง".into());
    }
    let dest = cache_dir(&app)?.join("covers").join(format!("{}.jpg", safe_key(&code)));
    tauri::async_runtime::spawn_blocking(move || {
        if !dest.is_file() {
            download_file(&url, &dest, &proxy)?;
        }
        Ok(dest.to_string_lossy().to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}

/// โหลดรูปปกจาก coverUrl ไปยังตำแหน่งที่ผู้ใช้เลือก (คลิกขวา → ดาวน์โหลดรูปปก)
#[tauri::command]
pub async fn jav_download_cover_to(app: AppHandle, url: String, dest_path: String) -> Result<String, String> {
    let (online, proxy) = {
        let s = app.state::<SettingsStore>();
        let g = s.current.lock_or_recover();
        (g.jav_online_enabled, g.jav_proxy.clone())
    };
    if !online {
        return Err("ปิดการออกเน็ตอยู่ในหน้าตั้งค่าคลังหนังผู้ใหญ่".into());
    }
    if !url.starts_with("http://") && !url.starts_with("https://") {
        return Err("ลิงก์รูปปกไม่ถูกต้อง".into());
    }
    let dest = PathBuf::from(&dest_path);
    tauri::async_runtime::spawn_blocking(move || {
        download_file(&url, &dest, &proxy)?;
        actlog::note("ดาวน์โหลดรูปปก", &dest.display().to_string());
        Ok(dest.to_string_lossy().to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}

/// คัดลอกรูปนักแสดงที่ครอปแล้วมาเก็บถาวรใน AppData/cache/javmeta/actresses
#[tauri::command]
pub fn jav_save_actress_photo(app: AppHandle, name: String, src_path: String) -> Result<String, String> {
    let dir = cache_dir(&app)?.join("actresses");
    fs::create_dir_all(&dir).map_err(|e| format!("สร้างโฟลเดอร์รูปนักแสดงไม่ได้ {e}"))?;
    let src = Path::new(&src_path);
    let ext = src.extension().and_then(|e| e.to_str()).unwrap_or("jpg");
    let dest = dir.join(format!("{}.{ext}", photo_key(&name)));
    fs::copy(src, &dest).map_err(|e| format!("บันทึกรูปนักแสดงไม่ได้ {e}"))?;
    actlog::note("บันทึกรูปนักแสดง", &name);
    Ok(dest.to_string_lossy().to_string())
}
