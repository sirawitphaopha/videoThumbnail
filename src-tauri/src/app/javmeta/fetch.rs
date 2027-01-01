//! ดึงข้อมูลหนังผู้ใหญ่จากเน็ตแบบ Opt-in (ROADMAP ข้อ 20.4–20.7 · แผน docs/PLAN-2026-12-11-ข้อมูลหนังผู้ใหญ่.md ขั้น 3)
//! ใช้ curl.exe ของ Windows (แบบเดียวกับ app/latest.rs) ไม่เพิ่ม crate · ตรวจสวิตช์ jav_online_enabled ทุกครั้ง · มีแคชในเครื่อง

use std::fs;
use std::path::PathBuf;

use tauri::{AppHandle, Manager};

use crate::app::actlog;
use crate::app::lock::LockExt;
use crate::app::store::SettingsStore;
use crate::media::javcode::{ParsedCode, date_house, parse_code, same_code};

// รายชื่อเว็บที่ถามกับตัวจับเวลาแต่ละเว็บอยู่ fetch_sources.rs
use super::fetch_sources::{self, Ask, Steps};
use super::{JavMeta, merge, names, page_tap, site_cmd, webcookie};
// ส่วนต่อเน็ตอยู่ fetch_net.rs ส่งต่อชื่อเดิมให้ที่อื่นเรียกผ่าน fetch:: ได้เหมือนเดิม (BUGS ข้อ 738.2)
pub(crate) use super::fetch_net::{
    BROWSER_UA, download_file, download_with, http_get_bytes, http_get_head, http_get_opts,
    http_get_timeout, url_part,
};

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
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '-' {
                c.to_ascii_uppercase()
            } else {
                '_'
            }
        })
        .collect()
}

/// ชื่อไฟล์คำตอบที่จำไว้ · รู้ค่ายแล้วแยกไฟล์ตามค่าย เลขวันที่เดียวกันของสองค่ายไม่ใช้คำตอบร่วมกัน (BUGS ข้อ 1518)
pub(super) fn cache_name(code: &str, house: Option<&str>) -> String {
    let key = safe_key(code);
    house.map_or_else(|| format!("{key}.json"), |h| format!("{key}~{h}.json"))
}

/// ค่ายของหนังเรื่องนี้ จากชื่อไฟล์ในคลัง · เฉพาะรหัสแบบวันที่ขีดล่างซึ่งหลายค่ายใช้ร่วมกัน
fn house_of(app: &AppHandle, movie_id: &str, parsed: &ParsedCode) -> Option<&'static str> {
    if parsed.kind != "uncensored" || parsed.code.as_bytes().get(6) != Some(&b'_') {
        return None;
    }
    let lib = app.state::<std::sync::Arc<crate::app::library::LibraryStore>>();
    let movies = lib.movies.lock_peek();
    let film = movies.iter().find(|m| m.id == movie_id)?;
    date_house(&film.name)
}

/// ชื่อไฟล์รูปนักแสดง เก็บตัวอักษรเดิมทุกภาษา (คันจิ ไทย) ตัวที่ Windows ห้ามเป็น _ ต่อท้ายด้วยค่า hash ของชื่อเต็ม ชื่อต่างกันไม่ทับกัน
/// (BUGS ข้อ 365.2 · เดิมใช้ safe_key ที่เปลี่ยนทุกตัวนอกอักษรอังกฤษเป็น _ ชื่อคันจิสี่ตัวทุกคนได้ ____.jpg รูปทับกัน ลองแล้ว 試験一号 กับ 試験二号 ได้ไฟล์เดียวกัน)
pub(crate) fn photo_key(name: &str) -> String {
    let clean: String = name
        .trim()
        .chars()
        .map(|c| {
            if c.is_alphanumeric() || c == '-' || c == ' ' {
                c
            } else {
                '_'
            }
        })
        .take(40)
        .collect();
    let clean = clean.trim();
    // FNV-1a 64 บิต ไม่ต้องพึ่งห้องสมุดเพิ่ม ค่าคงที่ทุกครั้งที่รัน
    let mut h: u64 = 0xcbf2_9ce4_8422_2325;
    for b in name.trim().as_bytes() {
        h ^= u64::from(*b);
        h = h.wrapping_mul(0x0100_0000_01b3);
    }
    format!(
        "{}_{:016x}",
        if clean.is_empty() { "actress" } else { clean },
        h
    )
}

/// วันนี้แบบ YYYY-MM-DD ตามนาฬิกาเครื่อง
pub(crate) fn today_ymd() -> String {
    // วันตามนาฬิกาเครื่อง ตรงกับหน้าจอ เดิมคิดจากเวลาสากล ช่วงเที่ยงคืนถึงเจ็ดโมงเช้าได้วันก่อน (Gemini ชุดแรก BUGS ข้อ 588.2)
    crate::app::actlog::now_local().ymd()
}

/// ดึงได้แล้วจำทุกเรื่อง ช่องไหนว่างก็จำ อยากได้ใหม่กดดึงซ้ำ (BUGS ข้อ 1453 พี่กัน "ดึงมาเเล้วคือดึงมาเเล้ว")
/// เว้นเรื่องที่ปกยังเป็นรูปแทนที่ Now Printing ดึงครั้งหน้าได้ลองปกจริง (BUGS ข้อ 375 · ROADMAP ข้อ 20.9.8)
pub(crate) fn cache_ok(m: &JavMeta) -> bool {
    !m.cover_url.contains("now_printing")
}

/// รหัสที่หน้าเว็บบอกต้องตรงกับที่ขอ ไม่งั้นถือว่าเว็บพาไปเรื่องอื่น (BUGS ข้อ 370.7)
pub(super) fn checked_code(m: JavMeta, code: &str, site: &str) -> Result<JavMeta, String> {
    if m.code.is_empty() || same_code(&m.code, code) {
        Ok(m)
    } else {
        Err(format!("{site} พาไปเรื่อง {} ไม่ใช่ {code}", m.code))
    }
}

/// ดึงข้อมูล 1 เรื่องตามรหัส (ตรวจสวิตช์ jav_online_enabled + แคช + Fallback)
#[tauri::command]
pub async fn jav_fetch_one(
    app: AppHandle,
    movie_id: String,
    code: String,
    force: bool,
    quick: Option<bool>,
    only: Option<String>,
) -> Result<JavMeta, String> {
    // only = ตัวทดสอบเว็บทุกวันลองเว็บเดียว ไม่อ่านไม่เขียนแคช (BUGS ข้อ 584.130 site_health.rs)
    let only = only.filter(|s| !s.trim().is_empty());
    let force = force || only.is_some();
    let probe = only.is_some();
    // quick = หน้าดึงล่าสุดดึงชื่อใต้รูปเบื้องหลัง ถาม r18.dev เว็บเดียว ไม่ไล่ทุกเว็บ ไม่แย่งคิวงานที่สั่งเอง (AUDIT-2026-12-12 ข้อ 37 · BUGS ข้อ 450.10)
    let quick = quick.unwrap_or(false);
    let (online, api_id, aff_id, proxy, prio, fill, hires, (collect, skip, off)) = {
        let s = app.state::<SettingsStore>();
        let g = s.current.lock_or_recover();
        (
            g.jav_online_enabled,
            g.jav_dmm_api_id.clone(),
            g.jav_dmm_aff_id.clone(),
            g.jav_proxy.clone(),
            g.jav_field_priority.clone(),
            g.jav_fill_missing,
            g.jav_hires_covers,
            (
                g.jav_cover_collect,
                g.jav_cover_skip.clone(),
                g.jav_site_skip.clone(),
            ),
        )
    };
    if !online {
        return Err("ปิดการออกเน็ตอยู่ในหน้าตั้งค่าคลังหนังผู้ใหญ่ (เปิดสวิตช์ก่อนดึงข้อมูล)".into());
    }
    let code = code.trim().to_ascii_uppercase();
    if code.is_empty() {
        return Err("กรุณาระบุรหัสหนังก่อนดึงข้อมูล".into());
    }
    let cdir = cache_dir(&app)?;
    let parsed = parse_code(&code);
    let house = house_of(&app, &movie_id, &parsed);
    let cfile = cdir.join(cache_name(&code, house));
    let ask = Ask {
        cids: fetch_sources::cids_of(&app, &code, parsed.dmm_cid.as_deref()),
        r18_cid: std::sync::Mutex::default(),
        parsed,
        house,
        code,
        movie_id,
        proxy,
        quick,
        fanza_key: (api_id, aff_id),
        // คุกกี้ของแต่ละเว็บ รวมคุกกี้ Cloudflare ที่จดจากหน้าต่างเว็บ (AUDIT-2026-12-12 ข้อ 71 · BUGS ข้อ 464.2)
        ck_db: webcookie::cookie_for(&app, "javdb.com", "over18=1"),
        ck_bus: webcookie::cookie_for(&app, "javbus.com", "existmag=mag"),
        ck_lib: webcookie::cookie_for(&app, "javlibrary.com", "over18=18"),
        app: app.clone(),
    };
    let names_app = app.clone();
    let mut got = tauri::async_runtime::spawn_blocking(move || {
        if !force
            && cfile.is_file()
            && let Ok(bytes) = fs::read(&cfile)
            && let Ok(mut cached) = serde_json::from_slice::<JavMeta>(&bytes)
        {
            cached.movie_id = ask.movie_id;
            return Ok(cached);
        }
        let code = &ask.code;
        let mut errs: Vec<String> = Vec::new();
        let save_cache = |m: &JavMeta| {
            if !cache_ok(m) {
                return;
            }
            if let Ok(bytes) = serde_json::to_vec_pretty(m) {
                let _ = fs::write(&cfile, bytes);
            }
        };

        let mut sources = ask.sources();
        if let Some(o) = &only {
            sources.retain(|(n, _)| n == o);
            if sources.is_empty() {
                return Err(format!("รหัส {code} ไม่ได้ลองเว็บ {o}"));
            }
        } else {
            // เว็บที่ปิดไว้ในหน้าตั้งค่าไม่ถามเลย (BUGS ข้อ 1417.8)
            sources.retain(|(n, _)| !off.iter().any(|x| x == n));
            if sources.is_empty() {
                return Err(format!(
                    "เว็บที่มีรหัส {code} ปิดไว้หมดในหน้าตั้งค่าคลังหนังผู้ใหญ่ หัวข้อเว็บที่ดึงข้อมูล"
                ));
            }
        }
        let mut steps = Steps::new(&ask.app, code, sources.len());
        let mut got: Vec<JavMeta> = vec![];
        let mut asked: Vec<super::AskedSite> = vec![];
        let mut pages = std::collections::BTreeMap::new();
        // ถามทุกเว็บพร้อมกัน ยกเว้นดึงแบบเร็วกับทดสอบเว็บเดียว · Jav321 รอรหัสภายในจาก FANZA หรือ r18.dev จึงถามรอบหลัง
        // ผลเรียงตามลำดับเว็บเดิม ตัวรวมผลเลือกเว็บต่อช่องตามค่าตั้งเหมือนเดิม (พี่กันเคาะ BUGS ข้อ 941)
        if !quick && !probe && sources.len() > 1 {
            (got, asked) = fetch_sources::ask_parallel(&sources, &mut steps, &mut errs, &mut pages);
        }
        for (i, (name, run)) in sources.iter().enumerate() {
            if !asked.is_empty() {
                break;
            }
            // ได้ข้อมูลแล้วและช่องที่ต้องการครบ หยุด ไม่ไล่เว็บที่เหลือ · เปิดเก็บปกจากทุกเว็บไว้ให้เลือก ไล่ครบทุกเว็บ (BUGS ข้อ 476.5 พี่กัน "ตอนดึงอาจจะช้า ไม่เป็นไร")
            if !got.is_empty()
                && !(collect && !quick)
                && !merge::need_more(
                    &got,
                    &prio,
                    fill && !quick,
                    &sources[i..].iter().map(|(n, _)| *n).collect::<Vec<&str>>(),
                )
            {
                break;
            }
            steps.begin(name);
            let mut seen = super::AskedSite {
                site: name.to_string(),
                ..Default::default()
            };
            let (r, page) = page_tap::watch(run);
            match r {
                Ok(m) => {
                    if let Some(p) = page {
                        pages.insert(m.source.clone(), p);
                    }
                    seen.cover = m.cover_url.starts_with("http")
                        || m.covers.iter().any(|c| c.url.starts_with("http"));
                    got.push(m);
                }
                Err(e) => {
                    errs.push(format!("{name}: {e}"));
                    seen.err = e;
                }
            }
            asked.push(seen);
        }
        let t = steps.took();
        // เก็บของแต่ละเว็บแยกกันไว้เทียบ ก่อนตัดปกและรวมผล · ดึงแบบเร็วกับทดสอบเว็บไม่เก็บ (BUGS ข้อ 987.5)
        if !quick && !probe {
            site_cmd::keep_round(&ask.app, code, &got, pages, &asked);
        }
        // เว็บที่ปิดไว้ในหน้าตั้งค่าไม่เอาปก ทั้งปกหลักและตัวเลือก ช่องอื่นของเว็บนั้นยังใช้ (BUGS ข้อ 476.5)
        for m in got
            .iter_mut()
            .filter(|m| skip.iter().any(|s| s == &m.source))
        {
            m.cover_url.clear();
            m.covers.clear();
        }
        match merge::merge(&got, &prio) {
            Some(mut m) => {
                // ปกความละเอียดสูงแทนปกเดิม เว้นแต่ตั้งเว็บของช่องปกไว้เอง (BUGS ข้อ 475.4 738 · fetch_hires.rs)
                // ทดสอบเว็บ (โหมด only) ไม่ไปหาปกความละเอียดสูง ไม่ถามเว็บเกินจำเป็น (Gemini ชุดแรก BUGS ข้อ 588.2)
                if hires && !quick && !probe && !prio.contains_key("cover") {
                    fetch_sources::add_hires(&mut m, &mut asked, &ask, &skip, collect);
                }
                // ดึงแบบเร็ว (r18.dev เว็บเดียว) ไม่จดแคชหลัก ดึงเต็มทีหลังจะได้ถามทุกเว็บ ได้ปกจากทุกเว็บ (Gemini ชี้ BUGS ข้อ 527)
                m.asked = asked;
                if !quick && !probe {
                    save_cache(&m);
                }
                actlog::note("ดึงข้อมูลหนัง", &format!("{code} ← {} · {t}", m.source));
                Ok(m)
            }
            None if quick => Err(format!(
                "r18.dev ไม่มีข้อมูล {code} (ดึงแบบเร็ว กดที่เรื่องเพื่อลองทุกเว็บ)"
            )),
            None => {
                actlog::note("ดึงข้อมูลหนังไม่สำเร็จ", &format!("{code} · {t}"));
                Err(format!(
                    "ดึงข้อมูล {code} ไม่สำเร็จ ({}) · ใช้เวลา {t}",
                    errs.join(" · ")
                ))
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
