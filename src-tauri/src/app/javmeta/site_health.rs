//! ทดสอบตัวดึงทุกเว็บวันละครั้ง จดผลย้อนหลัง 31 วัน ให้หน้าตั้งค่าแสดงว่าวันนี้แต่ละเว็บเป็นยังไง และเดือนที่ผ่านมาเป็นยังไง
//! (BUGS ข้อ 584.130 พี่กัน "อันนี้ดีเลย เอาเเละมันจะบันทึกใน log ได้ เเละมีหน้าเเสดงเรื่องนี้ว่า วันีนนี้ดุงเเล้วเป้นยังไง 1 เดือนย้อนหลังเป็นยังไง เอาไว้ที่หน้าตั้งค่า"
//!  แนวคิดจาก JavSP ที่ทดสอบตัวดึงทุกวัน รู้ทันทีเมื่อเว็บเปลี่ยนหน้าตาจนตัวดึงพัง)
//! ลองทีละเว็บด้วยรหัสตัวอย่างที่เว็บนั้นควรมี ผ่าน jav_fetch_one แบบ only ไม่อ่านไม่เขียนแคช ใช้ตัวคุมจังหวะของแต่ละเว็บเหมือนดึงจริง
//! เก็บที่ AppData/cache/javmeta/site_health.json · จดสรุปลงบันทึกการใช้งาน
//! ห้ามใช้ unsafe / unwrap / expect

use std::collections::BTreeMap;
use std::path::PathBuf;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager};

use crate::app::actlog;
use crate::app::lock::LockExt;
use crate::app::store::SettingsStore;

use super::fetch::cache_dir;
use super::fetch_net::{NO_ANSWER, NO_HOST};
use super::{JavMeta, jsonfile};

/// เว็บกับรหัสตัวอย่างที่เว็บนั้นควรมี · FANZA ต้องมีกุญแจ ไม่มีกุญแจผลเป็น ข้าม
pub const SAMPLES: [(&str, &str); 16] = [
    ("r18.dev", "SSIS-001"),
    ("JavDB", "SSIS-001"),
    ("JavBus", "SSIS-001"),
    ("JavLibrary", "SSIS-001"),
    ("Jav321", "SSIS-001"),
    ("libredmm", "SSIS-001"),
    ("DLgetchu", "SSIS-001"),
    ("FANZA", "SSIS-001"),
    ("MGStage", "200GANA-2814"),
    ("FC2", "FC2-PPV-3910421"),
    ("Caribbeancom", "010120-001"),
    ("1Pondo", "010120_001"),
    ("Tokyo-Hot", "N1000"),
    ("Heydouga", "HEYDOUGA-4030-1594"),
    ("AVEntertainment", "010120-001"),
    // หนังสมัครเล่นของ MGStage ที่ av-wiki บอกชื่อนักแสดง (BUGS ข้อ 584.131)
    ("av-wiki", "200GANA-2814"),
];

/// ผลของเว็บหนึ่งในวันหนึ่ง · status ok ได้ข้อมูล · broken เว็บตอบแต่อ่านช่องหลักไม่ได้ · notfound เว็บตอบแต่ไม่มีเรื่องนี้ · blocked เว็บกันเครื่องเรา · down เว็บล่มหรือเน็ตมีปัญหา · skip ไม่ได้ลอง
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct SiteResult {
    pub site: String,
    pub code: String,
    pub status: String,
    pub ms: u64,
    pub msg: String,
    /// ช่องหลักที่ได้ ชื่อเรื่อง นักแสดง ปก วันออก ค่าย
    pub fields: u32,
    pub at: String,
}

/// ผลย้อนหลังแยกตามวัน ปปปป-ดด-วว
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct HealthLog {
    pub days: BTreeMap<String, Vec<SiteResult>>,
}

static RUNNING: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);

/// ป้ายว่ากำลังทดสอบอยู่ ปลดเองตอนหลุดขอบเขต
pub(crate) struct RunGuard;

impl RunGuard {
    pub(crate) fn take() -> Option<Self> {
        use std::sync::atomic::Ordering;
        RUNNING
            .compare_exchange(false, true, Ordering::AcqRel, Ordering::Acquire)
            .ok()
            .map(|_| Self)
    }
}

impl Drop for RunGuard {
    fn drop(&mut self) {
        RUNNING.store(false, std::sync::atomic::Ordering::Release);
    }
}

pub(super) const HEALTH: &str = "site_health.json";

fn file_of(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(cache_dir(app)?.join(HEALTH))
}

/// จัดข้อความผิดพลาดเป็นสถานะ · เลขสถานะอ่านที่เดียวกับตัวหน่วง (pace::http_status)
/// เดิมหาเลข 403 ลอย ๆ รหัส HEYDOUGA-4030-1594 จึงขึ้นว่าโดนเว็บกันทุกครั้งที่ไม่ได้ ไม่ว่าเพราะอะไร (BUGS ข้อ 1526)
pub(crate) fn classify(err: &str) -> &'static str {
    let e = err.to_ascii_lowercase();
    let status = super::pace::http_status(err);
    if err.contains("ไม่ได้ลองเว็บ") || err.contains("ไม่ได้ใส่กุญแจ")
    {
        "skip"
    } else if err.contains(NO_HOST) || err.contains(NO_ANSWER) || e.contains("timed out") {
        // ข้อความ DNS พ่วงคำว่า Cloudflare (DNS ของ Cloudflare) ต้องเช็กก่อนกลุ่มโดนบล็อก
        "down"
    } else if matches!(status, Some(403 | 429))
        || e.contains("cloudflare")
        || err.contains("บล็อก")
        || err.contains("ด่าน")
        || e.contains("just a moment")
        // ถามถี่เกิน (429) หรือขึ้นข้อสอบกันบอต นับเป็นเว็บกันเครื่องเรา ไม่ใช่เว็บล่ม (Gemini รอบสอง BUGS ข้อ 584.239)
        || e.contains("too many requests")
        || e.contains("captcha")
    {
        "blocked"
    } else if err.contains("ไม่มีเรื่อง")
        || err.contains("ไม่พบ")
        || err.contains("ไม่มีข้อมูล")
        || status == Some(404)
        || err.contains("ส่งเรื่องอื่นมา")
    {
        "notfound"
    } else {
        "down"
    }
}

/// สถานะของเว็บที่ตอบมา · แกะช่องหลักไม่ได้สักช่องคือตัวอ่านพัง (Gemini ชุดแรก BUGS ข้อ 588.2)
pub(crate) fn ok_status(fields: u32) -> &'static str {
    if fields == 0 { "broken" } else { "ok" }
}

/// นับช่องหลักที่ได้ (ชื่อเรื่อง นักแสดง ปก วันออก ค่าย)
pub(crate) fn field_count(m: &JavMeta) -> u32 {
    let title = !m.title_orig.trim().is_empty() || !m.title_en.trim().is_empty();
    [
        title,
        !m.actresses.is_empty(),
        !m.cover_url.trim().is_empty(),
        !m.release_date.trim().is_empty(),
        !m.studio.trim().is_empty(),
    ]
    .iter()
    .filter(|x| **x)
    .count() as u32
}

/// ตัดวันที่เก่ากว่า 31 วันทิ้ง (เรียงตามวันที่ เก็บ 31 วันล่าสุด)
pub(crate) fn keep_recent(log: &mut HealthLog) {
    while log.days.len() > 31 {
        let Some(first) = log.days.keys().next().cloned() else {
            break;
        };
        log.days.remove(&first);
    }
}

/// วันที่ของรอบทดสอบ ใช้วันตามนาฬิกาเครื่องให้ตรงกับหน้าจอ · เดิมใช้วันตามเวลาสากล ช่วงเที่ยงคืนถึงเจ็ดโมงเช้าได้วันก่อน (BUGS ข้อ 584.130)
pub(crate) fn run_day() -> String {
    crate::app::actlog::now_local().ymd()
}

/// ผลย้อนหลังทั้งหมด
#[tauri::command(async)]
pub fn jav_site_health_get(app: AppHandle) -> Result<HealthLog, String> {
    Ok(jsonfile::read_or_default(&file_of(&app)?))
}

/// เว็บที่ต้องลอง กับผลของเว็บที่ปิดไว้ในหน้าตั้งค่าซึ่งไม่ถาม (BUGS ข้อ 1534)
fn to_try(off: &[String], today: &str) -> (Vec<(&'static str, &'static str)>, Vec<SiteResult>) {
    let (closed, open): (Vec<_>, Vec<_>) = SAMPLES
        .iter()
        .copied()
        .partition(|(site, _)| off.iter().any(|o| o == site));
    let skipped = closed.into_iter().map(|(site, code)| SiteResult {
        site: site.into(),
        code: code.into(),
        status: "skip".into(),
        msg: "ปิดเว็บนี้ไว้ในหน้าตั้งค่า".into(),
        at: today.into(),
        ..Default::default()
    });
    (open, skipped.collect())
}

/// ลองทุกเว็บตอนนี้ แล้วจดผลของวันนี้ทับผลเดิมของวันนี้ · ส่งเหตุการณ์ jav-site-health บอกว่ากำลังลองเว็บไหน
#[tauri::command]
pub async fn jav_site_health_run(app: AppHandle) -> Result<Vec<SiteResult>, String> {
    // รอบอัตโนมัติประจำวันกับปุ่มในหน้าตั้งค่าไม่รันซ้อนกัน ปลดเองตอนจบทุกทาง รวมตอนออกกลางคัน (Gemini รอบสอง BUGS ข้อ 584.239)
    let Some(_running) = RunGuard::take() else {
        return Err("กำลังทดสอบเว็บอยู่แล้ว รอให้เสร็จก่อน".into());
    };
    let today = run_day();
    let off = {
        let s = app.state::<SettingsStore>();
        let g = s.current.lock_or_recover();
        g.jav_site_skip.clone()
    };
    let (list, mut out) = to_try(&off, &today);
    let total = list.len();
    for (i, (site, code)) in list.iter().enumerate() {
        let _ = app.emit(
            "jav-site-health",
            serde_json::json!({ "site": site, "n": i + 1, "total": total }),
        );
        let t0 = std::time::Instant::now();
        let res = super::fetch::jav_fetch_one(
            app.clone(),
            format!("health-{site}"),
            (*code).to_string(),
            true,
            Some(false),
            Some((*site).to_string()),
        )
        .await;
        let ms = u64::try_from(t0.elapsed().as_millis()).unwrap_or(u64::MAX);
        let r = match res {
            // เว็บตอบแต่แกะช่องหลักไม่ได้สักช่อง ตัวอ่านพังเพราะเว็บเปลี่ยนหน้า ไม่นับว่าได้ข้อมูล (Gemini ชุดแรก BUGS ข้อ 588.2)
            Ok(m) => {
                let fields = field_count(&m);
                SiteResult {
                    site: (*site).into(),
                    code: (*code).into(),
                    status: ok_status(fields).into(),
                    ms,
                    msg: if fields == 0 {
                        "เว็บตอบแต่อ่านข้อมูลหลักไม่ได้สักช่อง".into()
                    } else {
                        String::new()
                    },
                    fields,
                    at: today.clone(),
                }
            }
            Err(e) => {
                // ปิดการออกเน็ตอยู่ ไม่ลองต่อ ไม่จดว่าทุกเว็บล่ม
                if e.contains("ปิดการออกเน็ต") {
                    return Err(e);
                }
                SiteResult {
                    site: (*site).into(),
                    code: (*code).into(),
                    status: classify(&e).into(),
                    ms,
                    msg: e.chars().take(300).collect(),
                    fields: 0,
                    at: today.clone(),
                }
            }
        };
        out.push(r);
    }
    let keep = out.clone();
    let day = today.clone();
    jsonfile::update(&file_of(&app)?, |log: &mut HealthLog| {
        log.days.insert(day, keep);
        keep_recent(log);
    })?;
    let ok = out.iter().filter(|r| r.status == "ok").count();
    let bad: Vec<String> = out
        .iter()
        .filter(|r| r.status != "ok" && r.status != "skip")
        .map(|r| format!("{} {}", r.site, r.status))
        .collect();
    actlog::note(
        "ทดสอบเว็บดึงข้อมูล",
        &format!(
            "ได้ {ok} จาก {total}{}",
            if bad.is_empty() {
                String::new()
            } else {
                format!(" · {}", bad.join(" · "))
            }
        ),
    );
    Ok(out)
}

#[cfg(test)]
#[path = "site_health_tests.rs"]
mod tests;
