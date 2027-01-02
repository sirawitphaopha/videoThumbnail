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

/// ได้เลขค่ายมาจากไหน · เว็บยืนยันแล้ว หรือเดาจากชื่อไฟล์
/// เดิมเชื่อเท่ากัน ชื่อไฟล์แปลกไฟล์เดียวทับเลขที่ถูก ทั้งค่ายถามเว็บด้วยรหัสผิดก่อนทุกครั้ง (BUGS ข้อ 1526)
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Told {
    FilmName,
    CoverFolder,
    R18,
    BoxCover,
}

impl Told {
    const fn words(self) -> &'static str {
        match self {
            Self::FilmName => "ชื่อไฟล์",
            Self::CoverFolder => "โฟลเดอร์รูปปก",
            Self::R18 => "ผลดึงจาก r18.dev",
            Self::BoxCover => "ปกกล่องดีวีดีที่โหลดได้",
        }
    }
    const fn proven(self) -> bool {
        matches!(self, Self::R18 | Self::BoxCover)
    }
}

/// ค่ายที่เจ้าของลบเลขที่จำผิดทิ้ง · จดไว้ว่าห้ามเดาจากชื่อไฟล์อีก เว็บยืนยันมาถึงจดใหม่
const FORGOTTEN: &str = "ลบเอง";

impl Learned {
    fn proven(&self) -> bool {
        [Told::R18, Told::BoxCover]
            .iter()
            .any(|f| f.words() == self.source)
    }
    /// ของที่รุ่นก่อนจำไว้จากชื่อไฟล์ เลขที่เป็นวันเดือนหรือปีไม่ใช้
    fn usable(&self) -> bool {
        self.proven() || (!self.prefix.is_empty() && !looks_like_date(&self.prefix))
    }
}

/// เลขสี่หลักที่เป็นเดือนวันหรือปี คือวันที่โหลดหรือปีที่ออก ไม่ใช่เลขค่าย
fn looks_like_date(prefix: &str) -> bool {
    let year = prefix.len() == 4
        && prefix
            .parse::<u16>()
            .is_ok_and(|y| (1980..2100).contains(&y));
    year || is_month_day(prefix)
}

fn seed(label: &str) -> Option<&'static str> {
    SEED.iter().find(|(l, _, _)| *l == label).map(|x| x.1)
}

/// เลขค่ายที่จะใช้จริง · เว็บยืนยันแล้ว → รายชื่อตั้งต้น → เดาจากชื่อไฟล์
fn best(map: &BTreeMap<String, Learned>, label: &str) -> Option<String> {
    let mine = map.get(label).filter(|l| l.usable());
    mine.filter(|l| l.proven())
        .map(|l| l.prefix.clone())
        .or_else(|| seed(label).map(Into::into))
        .or_else(|| mine.map(|l| l.prefix.clone()))
}

/// จดของใหม่ลงตาราง คืนรายการที่จด "ค่าย เลข" · ที่เดาจากชื่อไฟล์จดได้เฉพาะค่ายที่ยังไม่รู้
fn take_in(
    map: &mut BTreeMap<String, Learned>,
    items: &BTreeMap<String, String>,
    from: Told,
) -> Vec<String> {
    let mut learned = vec![];
    for (label, prefix) in items {
        let up = label.to_ascii_uppercase();
        if up.is_empty() || prefix.is_empty() {
            continue;
        }
        let known = best(map, &up);
        let forgotten = map.get(&up).is_some_and(|l| l.source == FORGOTTEN);
        if known.as_ref() == Some(prefix) || (!from.proven() && (known.is_some() || forgotten)) {
            continue;
        }
        learned.push(format!("{up} {prefix}"));
        map.insert(
            up,
            Learned {
                prefix: prefix.clone(),
                source: from.words().into(),
                at: chrono_now(),
            },
        );
    }
    learned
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

/// เลขค่ายของค่ายนี้
pub fn lookup(app: &AppHandle, label: &str) -> Option<String> {
    let learned = file_of(app).map(|p| read(&p)).unwrap_or_default();
    best(&learned, &label.to_ascii_uppercase())
}

/// จดเลขค่ายหลายค่ายในการเขียนไฟล์ครั้งเดียว · เช็กค่าเดิมใต้ล็อกเดียวกับที่เขียน สองงานพร้อมกันไม่จดซ้ำ (Gemini ชี้ BUGS ข้อ 534) · คืนรายการที่จดใหม่ "ค่าย เลข"
/// ไม่มีอะไรใหม่ไม่เขียนไฟล์ · เดิมเปิดชั้นวางทีไรเขียนไฟล์เดิมซ้ำเป็นร้อยครั้ง สำเนาสำรองถูกทับด้วยของเดียวกันจนหมดความหมาย (BUGS ข้อ 1526)
fn learn_many(app: &AppHandle, items: &BTreeMap<String, String>, from: Told) -> Vec<String> {
    file_of(app)
        .filter(|_| !items.is_empty())
        .map_or_else(Vec::new, |path| learn_at(&path, items, from))
}

fn learn_at(path: &Path, items: &BTreeMap<String, String>, from: Told) -> Vec<String> {
    let _one = LOCK.lock_or_recover();
    let mut learned: Vec<String> = vec![];
    // บันทึกแบบปลอดภัย อ่านของเดิมไม่ได้ไม่ทับ (AUDIT-2026-12-12 ข้อ 35 · BUGS ข้อ 450.8)
    let ok = super::jsonfile::update_if::<BTreeMap<String, Learned>>(path, |map| {
        learned = take_in(map, items, from);
        !learned.is_empty()
    })
    .is_ok();
    if !ok {
        return vec![];
    }
    for l in &learned {
        actlog::note("เรียนเลขค่าย FANZA", &format!("{l} · จาก{}", from.words()));
    }
    learned
}

fn chrono_now() -> String {
    let secs = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_or(0, |d| d.as_secs());
    secs.to_string()
}

/// เลขค่ายที่ชื่อไฟล์นี้บอก · เลขสี่หลักที่เป็นเดือนวันหรือปี 1007mide472 2023abp123 ไม่ใช่เลขค่าย (BUGS ข้อ 1396.9 1526)
fn prefix_of_name(filename: &str) -> Option<(String, String)> {
    cid_of_cover_name(filename)
        .and_then(|cid| prefix_of_cid(&cid))
        .filter(|(_, prefix)| !looks_like_date(prefix))
}

/// เรียนจากรหัสภายในที่เว็บยืนยันแล้วว่ามีเรื่องนี้จริง
pub fn learn_cid(app: &AppHandle, cid: &str, from: Told) {
    learn_many(app, &prefix_of_cid(cid).into_iter().collect(), from);
}

/// เรียนจากชื่อไฟล์ทั้งรายการ เขียนไฟล์ไม่เกินหนึ่งครั้ง · ค่ายเดียวกันหลายเลข เอาเลขแรกที่เจอ
pub fn learn_from_names<'a>(
    app: &AppHandle,
    names: impl IntoIterator<Item = &'a str>,
    from: Told,
) -> Vec<String> {
    learn_many(app, &told_by(names), from)
}

fn told_by<'a>(names: impl IntoIterator<Item = &'a str>) -> BTreeMap<String, String> {
    let mut found = BTreeMap::new();
    for (label, prefix) in names.into_iter().filter_map(prefix_of_name) {
        found.entry(label).or_insert(prefix);
    }
    found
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
    // ขึ้นเฉพาะเลขที่ใช้จริง ที่เดาแล้วแพ้รายชื่อตั้งต้นไม่ทับให้สับสน
    let used: Vec<String> = learned
        .iter()
        .filter(|(l, x)| x.usable() && best(&learned, l).as_ref() == Some(&x.prefix))
        .map(|(l, _)| l.clone())
        .collect();
    for (l, x) in learned.into_iter().filter(|(l, _)| used.contains(l)) {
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

/// ลบเลขค่ายที่จำผิด · ค่ายที่มากับโปรแกรมกลับไปใช้เลขตั้งต้น ค่ายอื่นไม่เดาจากชื่อไฟล์อีก
#[tauri::command(async)]
pub fn jav_prefix_forget(app: AppHandle, label: &str) -> Result<(), String> {
    let path = file_of(&app).ok_or("หาที่เก็บเลขค่ายไม่ได้")?;
    let up = label.trim().to_ascii_uppercase();
    let _one = LOCK.lock_or_recover();
    super::jsonfile::update_if::<BTreeMap<String, Learned>>(&path, |map| forget(map, &up))?;
    actlog::note("ลบเลขค่าย FANZA ที่จำไว้", &up);
    Ok(())
}

fn forget(map: &mut BTreeMap<String, Learned>, label: &str) -> bool {
    let Some(old) = map.get_mut(label) else {
        return false;
    };
    *old = Learned {
        prefix: String::new(),
        source: FORGOTTEN.into(),
        at: chrono_now(),
    };
    true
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
        // รวบทุกรูปก่อน แล้วเขียนไฟล์ครั้งเดียว (เดิมเขียนทีละรูป · Gemini ชี้ BUGS ข้อ 534)
        let mut names: Vec<String> = vec![];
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
            names.push(e.file_name().to_string_lossy().into_owned());
        }
        let files = names.len();
        let learned = learn_from_names(&app, names.iter().map(String::as_str), Told::CoverFolder);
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
#[path = "prefix_tests.rs"]
mod tests;
