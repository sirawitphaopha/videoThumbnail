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
use super::{Actress, JavMeta};

const CREATE_NO_WINDOW: u32 = 0x0800_0000;
const BROWSER_UA: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

fn cache_dir(app: &AppHandle) -> Result<PathBuf, String> {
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

fn http_get_opts(url: &str, proxy: &str, cookie: Option<&str>, ua: &str) -> Result<String, String> {
    let mut cmd = Command::new("curl.exe");
    cmd.creation_flags(CREATE_NO_WINDOW);
    cmd.args(["-fsSL", "--max-time", "15", "-A", ua]);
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

fn download_file(url: &str, dest: &Path, proxy: &str) -> Result<(), String> {
    if let Some(p) = dest.parent() {
        fs::create_dir_all(p).map_err(|e| format!("สร้างโฟลเดอร์ไม่ได้ {e}"))?;
    }
    let tmp = PathBuf::from(format!("{}.partial", dest.display()));
    let mut cmd = Command::new("curl.exe");
    cmd.creation_flags(CREATE_NO_WINDOW);
    cmd.args(["-fsSL", "--max-time", "25", "-A", "Medikammer/0.12", "-o"]);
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

fn jstr(v: &Value, key: &str) -> String {
    v.get(key).and_then(Value::as_str).unwrap_or("").trim().to_string()
}

/// แปลง JSON จาก r18.dev เป็น JavMeta (ใช้ทดสอบได้แบบออฟไลน์ด้วย)
/// รหัสที่หน้าเว็บบอกต้องตรงกับที่ขอ ไม่งั้นถือว่าเว็บพาไปเรื่องอื่น (BUGS ข้อ 370.7)
fn checked_code(m: JavMeta, code: &str, site: &str) -> Result<JavMeta, String> {
    if m.code.is_empty() || same_code(&m.code, code) { Ok(m) } else { Err(format!("{site} พาไปเรื่อง {} ไม่ใช่ {code}", m.code)) }
}

/// อ่าน JSON ของ r18.dev แล้วเช็กว่าเป็นเรื่องที่ขอจริง (content_id หรือ dvd_id ต้องตรงกับรหัส) (BUGS ข้อ 370.7)
pub fn r18_checked(text: &str, movie_id: &str, code: &str) -> Result<JavMeta, String> {
    let v: Value = serde_json::from_str(text).map_err(|e| format!("อ่าน JSON จาก r18.dev ไม่ได้ {e}"))?;
    let (cid, dvd) = (jstr(&v, "content_id"), jstr(&v, "dvd_id"));
    let ok = (!dvd.is_empty() && same_code(&dvd, code)) || (!cid.is_empty() && same_code(&cid, code));
    if !ok {
        return Err(format!("r18.dev ส่งเรื่องอื่นมา ({}) ไม่ใช่ {code}", if cid.is_empty() { dvd } else { cid }));
    }
    parse_r18dev_json(text, movie_id, code)
}

pub fn parse_r18dev_json(text: &str, movie_id: &str, fallback_code: &str) -> Result<JavMeta, String> {
    let v: Value = serde_json::from_str(text).map_err(|e| format!("อ่าน JSON จาก r18.dev ไม่ได้ {e}"))?;
    let code = {
        let c = jstr(&v, "dvd_id");
        if c.is_empty() { fallback_code.to_ascii_uppercase() } else { c.to_ascii_uppercase() }
    };
    let title_orig = {
        let ja = jstr(&v, "title_ja");
        if ja.is_empty() { jstr(&v, "title") } else { ja }
    };
    let title_en = jstr(&v, "title_en");
    let release_date = jstr(&v, "release_date").chars().take(10).collect();
    let studio = {
        let m_en = jstr(&v, "maker_name_en");
        let m_ja = jstr(&v, "maker_name_ja");
        if !m_en.is_empty() {
            m_en
        } else if !m_ja.is_empty() {
            m_ja
        } else {
            v.get("maker")
                .map(|m| {
                    let r = jstr(m, "name_romaji");
                    if !r.is_empty() { r } else { let n = jstr(m, "name"); if !n.is_empty() { n } else { jstr(m, "name_ja") } }
                })
                .unwrap_or_default()
        }
    };
    let label = v
        .get("label")
        .map(|m| {
            let r = jstr(m, "name_romaji");
            if r.is_empty() { jstr(m, "name_ja") } else { r }
        })
        .unwrap_or_default();
    let series = v
        .get("series")
        .map(|m| {
            let r = jstr(m, "name_romaji");
            if r.is_empty() { jstr(m, "name_ja") } else { r }
        })
        .unwrap_or_default();
    let director = v
        .get("directors")
        .and_then(Value::as_array)
        .and_then(|arr| arr.first())
        .map(|d| {
            let r = jstr(d, "name_romaji");
            if r.is_empty() { jstr(d, "name_kanji") } else { r }
        })
        .unwrap_or_default();

    let mut actresses = Vec::new();
    if let Some(arr) = v.get("actresses").and_then(Value::as_array) {
        for a in arr {
            let romaji = {
                let r = jstr(a, "name_romaji");
                if r.is_empty() { jstr(a, "name") } else { r }
            };
            let kanji = jstr(a, "name_kanji");
            let name = if !romaji.is_empty() { romaji.clone() } else { kanji.clone() };
            if !name.is_empty() {
                actresses.push(Actress { name, romaji, kanji, aliases: vec![] });
            }
        }
    }

    let mut tags = Vec::new();
    if let Some(arr) = v.get("categories").and_then(Value::as_array) {
        for c in arr {
            let t = {
                let en = jstr(c, "name_en");
                if !en.is_empty() { en } else { let n = jstr(c, "name"); if !n.is_empty() { n } else { jstr(c, "name_ja") } }
            };
            if !t.is_empty() && !tags.iter().any(|x| x == &t) {
                tags.push(t);
            }
        }
    }

    let cover_url = {
        let u = jstr(&v, "jacket_full_url");
        if !u.is_empty() {
            u
        } else {
            v.get("images")
                .and_then(|im| im.get("jacket_image"))
                .map(|ji| {
                    let l2 = jstr(ji, "large2");
                    if !l2.is_empty() { l2 } else { jstr(ji, "large") }
                })
                .unwrap_or_default()
        }
    };
    Ok(JavMeta {
        movie_id: movie_id.to_string(),
        code,
        title_orig,
        title_en,
        release_date,
        studio,
        label,
        series,
        director,
        actresses,
        tags,
        cover_url,
        source: "r18.dev".into(),
        updated_at: String::new(),
    })
}

/// แปลง JSON จาก DMM / FANZA Affiliate API v3 เป็น JavMeta
pub fn parse_fanza_json(text: &str, movie_id: &str, fallback_code: &str) -> Result<JavMeta, String> {
    let v: Value = serde_json::from_str(text).map_err(|e| format!("อ่าน JSON จาก FANZA ไม่ได้ {e}"))?;
    let item = v
        .get("result")
        .and_then(|r| r.get("items"))
        .and_then(Value::as_array)
        .and_then(|arr| arr.first())
        .ok_or_else(|| "ไม่พบข้อมูลรหัสนี้บน FANZA".to_string())?;

    let info = item.get("iteminfo");
    let first_name = |k: &str| -> String {
        info.and_then(|x| x.get(k))
            .and_then(Value::as_array)
            .and_then(|arr| arr.first())
            .map(|o| jstr(o, "name"))
            .unwrap_or_default()
    };
    let mut actresses = Vec::new();
    if let Some(arr) = info.and_then(|x| x.get("actress")).and_then(Value::as_array) {
        for a in arr {
            let kanji = jstr(a, "name");
            let romaji = jstr(a, "ruby");
            if !kanji.is_empty() {
                actresses.push(Actress { name: kanji.clone(), romaji, kanji, aliases: vec![] });
            }
        }
    }
    let mut tags = Vec::new();
    if let Some(arr) = info.and_then(|x| x.get("genre")).and_then(Value::as_array) {
        for g in arr {
            let n = jstr(g, "name");
            if !n.is_empty() && !tags.iter().any(|x| x == &n) {
                tags.push(n);
            }
        }
    }
    let cover_url = item
        .get("imageURL")
        .map(|u| {
            let l = jstr(u, "large");
            if l.is_empty() { jstr(u, "small") } else { l }
        })
        .unwrap_or_default();

    Ok(JavMeta {
        movie_id: movie_id.to_string(),
        code: fallback_code.to_ascii_uppercase(),
        title_orig: jstr(item, "title"),
        title_en: String::new(),
        release_date: jstr(item, "date").chars().take(10).collect(),
        studio: first_name("maker"),
        label: first_name("label"),
        series: first_name("series"),
        director: first_name("director"),
        actresses,
        tags,
        cover_url,
        source: "FANZA".into(),
        updated_at: String::new(),
    })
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

    tauri::async_runtime::spawn_blocking(move || {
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
        let save_cache = |m: &JavMeta| {
            if let Ok(bytes) = serde_json::to_vec_pretty(m) {
                let _ = fs::write(&cfile, bytes);
            }
        };

        // 1) รหัสค่าย MGS / Prestige -> ลอง MGStage ก่อน (ต้องอยู่ญี่ปุ่นหรือตั้ง Proxy ญี่ปุ่น)
        if parsed.kind == "mgs" {
            step("MGStage");
            match fetch_mgstage(&code, &movie_id, &proxy) {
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
            match http_get(&url, &proxy).and_then(|t| parse_fanza_json(&t, &movie_id, &code)) {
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
                let text = http_get(&format!("https://r18.dev/videos/vod/movies/detail/-/combined={cid}/json"), &proxy)?;
                r18_checked(&text, &movie_id, &code)
            };
            let mut why = vec![];
            if let Some(cid) = parsed.dmm_cid.as_deref() {
                match comb(cid) { Ok(m) => return Ok(m), Err(e) => why.push(format!("{cid}: {e}")) }
            }
            let dvd_text = http_get(&format!("https://r18.dev/videos/vod/movies/detail/-/dvd_id={code}/json"), &proxy)?;
            let cid = serde_json::from_str::<Value>(&dvd_text).ok().map(|v| jstr(&v, "content_id")).unwrap_or_default();
            if !cid.is_empty() && Some(cid.as_str()) != parsed.dmm_cid.as_deref() {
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
        match fetch_javdb(&code, &movie_id, &proxy).and_then(|m| checked_code(m, &code, "JavDB")) {
            Ok(m) => {
                save_cache(&m);
                actlog::note("ดึงข้อมูลหนัง", &format!("{code} ← JavDB · {}", took()));
                return Ok(m);
            }
            Err(e) => errs.push(format!("JavDB: {e}")),
        }
        step("JavBus");
        match fetch_javbus(&code, &movie_id, &proxy).and_then(|m| checked_code(m, &code, "JavBus")) {
            Ok(m) => {
                save_cache(&m);
                actlog::note("ดึงข้อมูลหนัง", &format!("{code} ← JavBus · {}", took()));
                return Ok(m);
            }
            Err(e) => errs.push(format!("JavBus: {e}")),
        }
        step("JavLibrary");
        match fetch_javlibrary(&code, &movie_id, &proxy).and_then(|m| checked_code(m, &code, "JavLibrary")) {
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
    .map_err(|e| e.to_string())?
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

/// ล้างแคชข้อมูลและรูปปกที่ดึงมาในเครื่อง
#[tauri::command]
pub fn jav_cache_clear(app: AppHandle) -> Result<usize, String> {
    let dir = cache_dir(&app)?;
    let mut removed = 0usize;
    for sub in [dir.clone(), dir.join("covers")] {
        for e in fs::read_dir(&sub).into_iter().flatten().flatten() {
            if e.path().is_file() && fs::remove_file(e.path()).is_ok() {
                removed += 1;
            }
        }
    }
    actlog::note("ล้างแคชข้อมูลหนังผู้ใหญ่", &format!("ลบ {removed} ไฟล์"));
    Ok(removed)
}
