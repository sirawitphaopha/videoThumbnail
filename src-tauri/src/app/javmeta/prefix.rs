//! ตารางเลขค่ายของรหัสภายใน FANZA (BUGS ข้อ 373.1 373.2)
//!
//! หมายเหตุ รหัสบนกล่องหนัง เช่น START-608 ไม่ใช่รหัสที่ FANZA ใช้ในระบบ FANZA เก็บแต่ละเรื่องด้วยรหัสภายใน (content id)
//! ส่วนใหญ่คือรหัสบนกล่องตัวพิมพ์เล็กเติมศูนย์ให้เลขครบ 5 หลัก SNOS-145 → snos00145
//! บางค่ายมีเลขค่ายแปะหน้า START-608 → 1start00608 (SOD เลข 1) · REBD-1086 → h_346rebd01086 · MBDD-2202 → n_707mbdd2202
//! r18.dev กับรูปปกของ FANZA ใช้รหัสภายใน ถามด้วยรหัสที่ไม่มีเลขค่ายเว็บตอบว่าไม่มีเรื่องนี้ (404)
//! เลขค่ายคงที่ทั้งค่าย รู้ครั้งเดียวใช้ได้ทุกเรื่อง · ชื่อรูปปกที่โหลดจาก FANZA คือรหัสภายในตัวจริงต่อท้าย pl ps จึงใช้เรียนได้
//! (ชุดรูปของพี่กัน 125 ปก มีเลขค่าย 26 ปก ก่อนมีตารางนี้ดึงไม่ได้ 16)
//!
//! เก็บสองที่ พี่กันเคาะ "ได้" · รายชื่อตั้งต้นในโค้ด (SEED) ติดไปกับโปรแกรม · ส่วนที่เรียนเพิ่มเก็บ AppData/jav_label_prefix.json
//! ทุกครั้งที่ขยับรุ่น ย้ายส่วนที่เรียนเข้า SEED

use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

use crate::app::actlog;
use crate::app::lock::LockExt;
use crate::media::javcode::{is_month_day, split_cid, to_halfwidth};

/// รายชื่อตั้งต้น (ค่าย, เลขค่าย, ที่มา) · 17 ค่ายแรกจากชื่อรูปปกในเครื่องของพี่กัน 12 ธ.ค. 2569 · ที่เหลือค่ายใหญ่ที่รู้กันทั่วไป
pub const SEED: &[(&str, &str, &str)] = &[
    ("ABF", "118", "ชื่อรูปปก"),
    ("DANDYA", "1", "ชื่อรูปปก"),
    ("DLDSS", "1", "ชื่อรูปปก"),
    ("DSVR", "13", "ชื่อรูปปก"),
    ("JURA", "h_086", "ชื่อรูปปก"),
    ("MBDD", "n_707", "ชื่อรูปปก"),
    ("MURIKURI", "1", "ชื่อรูปปก"),
    ("NAMH", "1", "ชื่อรูปปก"),
    ("NHDTC", "1", "ชื่อรูปปก"),
    ("NMSL", "h_1814", "ชื่อรูปปก"),
    ("REBD", "h_346", "ชื่อรูปปก"),
    ("REBDB", "h_346", "ชื่อรูปปก"),
    ("SAN", "h_796", "ชื่อรูปปก"),
    ("SDMF", "1", "ชื่อรูปปก"),
    ("SDNM", "1", "ชื่อรูปปก"),
    ("SGKI", "1", "ชื่อรูปปก"),
    ("START", "1", "ชื่อรูปปก"),
    ("STARS", "1", "ค่ายใหญ่ SOD"),
    ("SDAB", "1", "ค่ายใหญ่ SOD"),
    ("SDJS", "1", "ค่ายใหญ่ SOD"),
    ("SDDE", "1", "ค่ายใหญ่ SOD"),
    ("KMHRS", "1", "ค่ายใหญ่ SOD"),
    ("ABP", "118", "ค่ายใหญ่ Prestige"),
    ("ABW", "118", "ค่ายใหญ่ Prestige"),
    ("CHN", "118", "ค่ายใหญ่ Prestige"),
];

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Learned {
    pub prefix: String,
    pub source: String,
    pub at: String,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct PrefixRow {
    pub label: String,
    pub prefix: String,
    pub source: String,
    /// มากับโปรแกรม ไม่ใช่เรียนในเครื่องนี้
    pub builtin: bool,
}

static LOCK: Mutex<()> = Mutex::new(());

fn file_of(app: &AppHandle) -> Option<PathBuf> {
    app.path()
        .app_local_data_dir()
        .ok()
        .map(|d| d.join("jav_label_prefix.json"))
}

fn read(path: &Path) -> BTreeMap<String, Learned> {
    super::jsonfile::read_or_default(path)
}

/// แยกเลขค่ายจากรหัสภายใน 1start00608 → (START, "1") · h_346rebd01086 → (REBD, "h_346") · ไม่มีเลขค่ายคืน None
pub fn prefix_of_cid(cid: &str) -> Option<(String, String)> {
    let low = to_halfwidth(cid).trim().to_ascii_lowercase();
    let b = low.as_bytes();
    let mut i = 0;
    if b.len() > 2 && matches!(b[0], b'h' | b'n') && b[1] == b'_' {
        i = 2;
        while i < b.len() && b[i].is_ascii_digit() {
            i += 1;
        }
        if i == 2 {
            return None;
        }
    } else {
        while i < b.len() && i < 4 && b[i].is_ascii_digit() {
            i += 1;
        }
    }
    if i == 0 {
        return None;
    }
    let (label, _) = split_cid(&low)?;
    // หลังเลขนำหน้าต้องเป็นชื่อค่ายพอดี · เลขนำหน้าเกิน 4 หลักหรือค่ายที่มีเลขในชื่อ (3DSVR) เดิมจำเลขค่ายแหว่ง (Gemini ชี้ BUGS ข้อ 534)
    if !low[i..].starts_with(&label.to_ascii_lowercase()) {
        return None;
    }
    Some((label, low[..i].to_string()))
}

/// ตัดตัวท้ายของชื่อรูปปก FANZA (pl ps jp-เลข) และนามสกุล ให้เหลือรหัสภายใน
pub(crate) fn cid_of_cover_name(filename: &str) -> Option<String> {
    let base = filename.rsplit(['\\', '/']).next().unwrap_or(filename);
    let stem = base
        .rsplit_once('.')
        .map_or(base, |(s, _)| s)
        .to_ascii_lowercase();
    let tok = stem.split([' ', '(']).next().unwrap_or_default();
    let body = if let Some(b) = tok.strip_suffix("pl").or_else(|| tok.strip_suffix("ps")) {
        b
    } else if let Some(i) = tok.rfind("jp-").filter(|&i| {
        let rest = &tok[i + 3..];
        !rest.is_empty() && rest.bytes().all(|c| c.is_ascii_digit())
    }) {
        // หลัง jp- ต้องเป็นตัวเลขล้วน (Gemini ชี้ BUGS ข้อ 534)
        &tok[..i]
    } else {
        tok
    };
    (!body.is_empty()).then(|| body.to_string())
}

/// เลขค่ายของค่ายนี้ · ที่เรียนในเครื่องชนะรายชื่อตั้งต้น
pub fn lookup(app: &AppHandle, label: &str) -> Option<String> {
    let up = label.to_ascii_uppercase();
    if let Some(p) = file_of(app)
        && let Some(l) = read(&p).get(&up)
    {
        return Some(l.prefix.clone());
    }
    SEED.iter()
        .find(|(l, _, _)| *l == up)
        .map(|(_, p, _)| p.to_string())
}

/// จดเลขค่าย · ตรงกับที่รู้อยู่แล้วไม่จดซ้ำ · คืน true เมื่อเป็นค่ายใหม่หรือเลขเปลี่ยน
pub fn learn(app: &AppHandle, label: &str, prefix: &str, source: &str) -> bool {
    !learn_many(
        app,
        &BTreeMap::from([(label.to_string(), prefix.to_string())]),
        source,
    )
    .is_empty()
}

/// จดเลขค่ายหลายค่ายในการเขียนไฟล์ครั้งเดียว · เช็กค่าเดิมใต้ล็อกเดียวกับที่เขียน สองงานพร้อมกันไม่จดซ้ำ (Gemini ชี้ BUGS ข้อ 534) · คืนรายการที่จดใหม่ "ค่าย เลข"
fn learn_many(app: &AppHandle, items: &BTreeMap<String, String>, source: &str) -> Vec<String> {
    let Some(path) = file_of(app) else {
        return vec![];
    };
    let _one = LOCK.lock_or_recover();
    let mut learned: Vec<String> = vec![];
    // บันทึกแบบปลอดภัย อ่านของเดิมไม่ได้ไม่ทับ (AUDIT-2026-12-12 ข้อ 35 · BUGS ข้อ 450.8)
    let ok = super::jsonfile::update::<BTreeMap<String, Learned>>(&path, |map| {
        for (label, prefix) in items {
            let up = label.to_ascii_uppercase();
            if up.is_empty() || prefix.is_empty() {
                continue;
            }
            let known = map.get(&up).map(|l| l.prefix.clone()).or_else(|| {
                SEED.iter()
                    .find(|(l, _, _)| *l == up)
                    .map(|(_, p, _)| p.to_string())
            });
            if known.as_deref() == Some(prefix.as_str()) {
                continue;
            }
            map.insert(
                up.clone(),
                Learned {
                    prefix: prefix.clone(),
                    source: source.to_string(),
                    at: chrono_now(),
                },
            );
            learned.push(format!("{up} {prefix}"));
        }
    })
    .is_ok();
    if !ok {
        return vec![];
    }
    for l in &learned {
        actlog::note("เรียนเลขค่าย FANZA", &format!("{l} · จาก{source}"));
    }
    learned
}

fn chrono_now() -> String {
    let secs = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_or(0, |d| d.as_secs());
    secs.to_string()
}

/// เลขค่ายที่ชื่อไฟล์นี้บอก · เลขสี่หลักที่เป็นเดือนวัน 1007mide472 คือวันที่โหลด ไม่ใช่เลขค่าย (BUGS ข้อ 1396.9)
fn prefix_of_name(filename: &str) -> Option<(String, String)> {
    cid_of_cover_name(filename)
        .and_then(|cid| prefix_of_cid(&cid))
        .filter(|(_, prefix)| !is_month_day(prefix))
}

/// เรียนจากชื่อไฟล์ (รูปปก FANZA หรือไฟล์ที่ตั้งชื่อเป็นรหัสภายใน)
pub fn learn_from_name(app: &AppHandle, filename: &str, source: &str) -> bool {
    prefix_of_name(filename).is_some_and(|(label, prefix)| learn(app, &label, &prefix, source))
}

/// รหัสภายในที่จะลองถามเว็บ เรียงจากน่าจะใช่ที่สุด · ใช้เลขค่ายที่รู้ แบบเลขครบ 5 หลักกับแบบเลขเดิม
pub fn candidates(app: &AppHandle, code: &str) -> Vec<String> {
    let Some((label, num)) = code
        .trim()
        .to_ascii_uppercase()
        .rsplit_once('-')
        .map(|(l, n)| (l.to_string(), n.to_string()))
    else {
        return vec![];
    };
    if !num.bytes().all(|c| c.is_ascii_digit()) || num.is_empty() {
        return vec![];
    }
    let Some(p) = lookup(app, &label) else {
        return vec![];
    };
    let l = label.to_ascii_lowercase();
    let mut out = vec![format!("{p}{l}{num:0>5}")];
    let raw = format!("{p}{l}{num}");
    if !out.contains(&raw) {
        out.push(raw);
    }
    out
}

#[tauri::command]
pub fn jav_prefix_list(app: AppHandle) -> Vec<PrefixRow> {
    let learned = file_of(&app).map(|p| read(&p)).unwrap_or_default();
    let mut rows: BTreeMap<String, PrefixRow> = SEED
        .iter()
        .map(|(l, p, s)| {
            (
                l.to_string(),
                PrefixRow {
                    label: l.to_string(),
                    prefix: p.to_string(),
                    source: s.to_string(),
                    builtin: true,
                },
            )
        })
        .collect();
    for (l, x) in learned {
        rows.insert(
            l.clone(),
            PrefixRow {
                label: l,
                prefix: x.prefix,
                source: x.source,
                builtin: false,
            },
        );
    }
    rows.into_values().collect()
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LearnResult {
    pub files: usize,
    pub learned: Vec<String>,
}

/// อ่านชื่อรูปทุกไฟล์ในโฟลเดอร์ (ไม่ลงโฟลเดอร์ย่อย) แล้วเรียนเลขค่าย · พี่กันจะโหลดรูปปกจากทุกค่ายมาให้เรียน
#[tauri::command]
pub async fn jav_prefix_learn_folder(
    app: AppHandle,
    folder: String,
) -> Result<LearnResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let rd = fs::read_dir(&folder).map_err(|e| format!("เปิดโฟลเดอร์ไม่ได้ {e}"))?;
        let mut files = 0;
        // รวบทุกรูปก่อน แล้วเขียนไฟล์ครั้งเดียว (เดิมเขียนทีละรูป · Gemini ชี้ BUGS ข้อ 534)
        let mut found: BTreeMap<String, String> = BTreeMap::new();
        for e in rd.flatten() {
            let p = e.path();
            let ext = p
                .extension()
                .and_then(|x| x.to_str())
                .unwrap_or_default()
                .to_ascii_lowercase();
            if !p.is_file() || !matches!(ext.as_str(), "jpg" | "jpeg" | "png" | "webp") {
                continue;
            }
            files += 1;
            let name = p
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_default();
            if let Some((label, prefix)) = cid_of_cover_name(&name).and_then(|c| prefix_of_cid(&c))
            {
                found.entry(label).or_insert(prefix);
            }
        }
        let learned = learn_many(&app, &found, "โฟลเดอร์รูปปก");
        actlog::note(
            "เรียนเลขค่ายจากโฟลเดอร์",
            &format!("{folder} · รูป {files} ไฟล์ · ค่ายใหม่ {}", learned.len()),
        );
        Ok(LearnResult { files, learned })
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn prefix_from_cids_and_cover_names() {
        assert_eq!(
            prefix_of_cid("1start00608"),
            Some(("START".into(), "1".into()))
        );
        assert_eq!(
            prefix_of_cid("118abf387"),
            Some(("ABF".into(), "118".into()))
        );
        assert_eq!(
            prefix_of_cid("h_346rebd01086"),
            Some(("REBD".into(), "h_346".into()))
        );
        assert_eq!(
            prefix_of_cid("n_707mbdd2202"),
            Some(("MBDD".into(), "n_707".into()))
        );
        assert_eq!(prefix_of_cid("snos00145"), None, "ค่ายที่ไม่มีเลขค่าย");
        assert_eq!(
            cid_of_cover_name("1start290pl.jpg").as_deref(),
            Some("1start290")
        );
        assert_eq!(
            cid_of_cover_name("mida882pl (1).jpg").as_deref(),
            Some("mida882")
        );
        assert_eq!(
            cid_of_cover_name("ipzz942jp-3.jpg").as_deref(),
            Some("ipzz942")
        );
        // วันที่โหลดติดหน้ารหัสไม่ใช่เลขค่าย เลขค่ายจริงยังเรียนได้
        for name in ["1007mide472.mp4", "0826chn083.avi", "1231abp383FHD.mp4"] {
            assert_eq!(prefix_of_name(name), None, "{name}");
        }
        assert_eq!(
            prefix_of_name("1start290pl.jpg"),
            Some(("START".into(), "1".into()))
        );
        // รายชื่อตั้งต้นไม่ซ้ำ และทุกเลขค่ายแยกกลับได้
        for (l, p, _) in SEED {
            assert_eq!(SEED.iter().filter(|(x, _, _)| x == l).count(), 1, "{l} ซ้ำ");
            assert_eq!(
                prefix_of_cid(&format!("{p}{}00123", l.to_ascii_lowercase())),
                Some((l.to_string(), p.to_string()))
            );
        }
    }
}
