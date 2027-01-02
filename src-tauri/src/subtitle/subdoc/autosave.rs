//! ฉบับบันทึกอัตโนมัติของหน้าแก้ซับ เขียน ตัดฉบับเก่า และเปิดคืน
//! แยกจาก subdoc/mod.rs ตอนทำ BUGS ข้อ 162.10 (ROADMAP R11 ข้อ 2 ถึง 4) คำสั่งของหน้าจอยังอยู่ mod.rs
//! พี่กันสั่ง 28 พ.ย. 2569 "เพิ่มข้อ 4เข้าไปในงานนี้ด้วยนะ เอาตามเธอ" ตามที่แคลร์เสนอ
//! ① โควตาต่อไฟล์นับตามที่อยู่ไฟล์เต็ม (ซับในหนังนับตามหนังกับเลขแทร็ก) ซับชื่อเดียวกันคนละโฟลเดอร์ไม่แย่งกัน
//! ② จดรหัสอักษรที่เขียนจริงไว้ในไฟล์ .json ข้างกัน เปิดคืนแล้วได้รหัสเดิม ไม่เดาใหม่
//! ③ เพดานรวมทั้งโฟลเดอร์ 200 ฉบับหรือ 100 MB เกินแล้วลบฉบับเก่าสุดก่อน โฟลเดอร์บนไดรฟ์ C ไม่โตไปเรื่อย ๆ
use super::*;
use crate::app::long_path;
use crate::app::store::write_atomic;

/// เก็บฉบับบันทึกอัตโนมัติกี่ฉบับต่อไฟล์ (แผนหน้าแก้ซับ แคลร์ตั้ง)
pub(crate) const KEEP_AUTOSAVES: usize = 10;
/// จำนวนฉบับต่อไฟล์ที่ผู้ใช้ตั้งในหน้าตั้งค่าหัวข้อซับไตเติล (BUGS ข้อ 242.2) · หน้าจอส่งมากับคำสั่งบันทึกอัตโนมัติทุกครั้ง
static KEEP: std::sync::atomic::AtomicUsize = std::sync::atomic::AtomicUsize::new(KEEP_AUTOSAVES);
/// ตั้งจำนวนฉบับที่เก็บต่อไฟล์ 2 ถึง 50
pub fn set_keep(n: usize) {
    KEEP.store(n.clamp(2, 50), std::sync::atomic::Ordering::Relaxed);
}
fn keep_n() -> usize {
    KEEP.load(std::sync::atomic::Ordering::Relaxed)
}
/// เพดานรวมทั้งโฟลเดอร์ (BUGS ข้อ 162.10 แคลร์เสนอ พี่กันเคาะ)
pub(crate) const MAX_AUTOSAVES: usize = 200;
pub(crate) const MAX_AUTOSAVE_BYTES: u64 = 100 * 1024 * 1024;

/// ข้อมูลข้างไฟล์บันทึกอัตโนมัติ · ชื่อไฟล์ที่แก้ ที่มา เวลาบันทึก
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct AutoItem {
    pub path: String,
    pub name: String,
    pub source: Option<Source>,
    /// วันเวลาเครื่อง ปปปป-ดด-วว ชช:นน:วว
    pub at: String,
    pub events: usize,
    /// ลำดับที่บันทึก เพิ่มขึ้นเสมอ ใช้เรียงใหม่เก่า (บันทึกหลายฉบับในวินาทีเดียวกันก็เรียงถูก)
    #[serde(default)]
    pub seq: u64,
    /// ตัวนับโควตาต่อไฟล์ ที่อยู่ไฟล์เต็ม ซับในหนังต่อท้ายเลขแทร็ก ซับใหม่ที่ยังไม่มีไฟล์ใช้ชื่อ · ฉบับรุ่นก่อนไม่มีช่องนี้ ใช้ชื่อแทน
    #[serde(default)]
    pub key: String,
    /// รหัสอักษรที่เขียนลงไฟล์จริง (ข้อ ②) · ฉบับรุ่นก่อนไม่มี เปิดแล้วเดาเหมือนเดิม
    #[serde(default)]
    pub charset: Option<String>,
}

impl AutoItem {
    fn quota_key(&self) -> &str {
        if self.key.is_empty() {
            &self.name
        } else {
            &self.key
        }
    }
}

static AUTO_SEQ: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);

/// เวลาเครื่องเป็นไมโครวินาที ไม่ซ้ำกับครั้งก่อน
fn next_seq() -> u64 {
    use std::sync::atomic::Ordering;
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_or(0, |d| d.as_micros() as u64);
    let mut cur = AUTO_SEQ.load(Ordering::SeqCst);
    loop {
        let want = now.max(cur + 1);
        match AUTO_SEQ.compare_exchange(cur, want, Ordering::SeqCst, Ordering::SeqCst) {
            Ok(_) => return want,
            Err(v) => cur = v,
        }
    }
}

/// ชื่อที่ใช้เป็นไฟล์ได้ · ตัวที่ Windows ห้ามเปลี่ยนเป็นขีดล่าง
fn safe_name(s: &str) -> String {
    s.chars()
        .map(|c| {
            if matches!(c, '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*') || (c as u32) < 32
            {
                '_'
            } else {
                c
            }
        })
        .collect()
}

/// ตัวนับโควตาของเอกสาร (ข้อ ①) · Windows ไม่สนตัวพิมพ์ใหญ่เล็กของที่อยู่ เทียบแบบตัวเล็กหมด
fn key_of(doc: &SubDoc, name: &str) -> String {
    match &doc.source {
        Some(s) if s.in_movie => format!(
            "{}#{}",
            s.path.to_lowercase(),
            s.tid.map(|t| t.to_string()).unwrap_or_default()
        ),
        Some(s) => s.path.to_lowercase(),
        None => format!("ใหม่:{name}"),
    }
}

fn remove(item: &AutoItem) {
    // ไฟล์ของโปรแกรมเอง ไม่ต้องลงถังขยะ
    let _ = std::fs::remove_file(&item.path);
    let _ = std::fs::remove_file(format!("{}.json", item.path));
}

fn bytes_of(item: &AutoItem) -> u64 {
    let f = |p: &str| std::fs::metadata(p).map_or(0, |m| m.len());
    f(&item.path) + f(&format!("{}.json", item.path))
}

/// เขียนไฟล์ซับกับไฟล์ .json ของมัน · ไฟดับกลางทางไม่ได้ไฟล์ครึ่งเดียว (BUGS ข้อ 1534)
/// เขียนคู่ของมันไม่ได้ เอาตัวซับออก ไม่เหลือฉบับที่ไม่มีใครเห็นและไม่มีใครลบ
pub(crate) fn write_pair(
    (file, bytes): (&Path, &[u8]),
    (notes, json): (&Path, &[u8]),
) -> std::io::Result<()> {
    write_atomic(file, bytes, false)?;
    write_atomic(notes, json, false).inspect_err(|_| {
        let _ = std::fs::remove_file(file);
    })
}

/// เขียนฉบับบันทึกอัตโนมัติ ไฟล์ซับจริงที่เปิดด้วยโปรแกรมอื่นได้ กับไฟล์ .json ข้างกัน · เก็บ 10 ฉบับล่าสุดต่อไฟล์ และไม่เกินเพดานรวม
pub fn autosave_to(dir: &Path, doc: &SubDoc, name: &str) -> Result<AutoItem, String> {
    autosave_capped(dir, doc, name, MAX_AUTOSAVES, MAX_AUTOSAVE_BYTES)
}

/// เขียนแล้วตัดตามเพดานที่ส่งมา · เทสส่งเพดานเล็กไว้ลองเพดานขนาด ไม่ต้องเขียนไฟล์ 100 MB
pub(crate) fn autosave_capped(
    dir: &Path,
    doc: &SubDoc,
    name: &str,
    max_n: usize,
    max_bytes: u64,
) -> Result<AutoItem, String> {
    let t = crate::app::actlog::now_local();
    let ext = match doc.kind.as_str() {
        "ass" => "ass",
        "ssa" => "ssa",
        "vtt" => "vtt",
        _ => "srt",
    };
    let base = safe_name(name);
    let stamp = format!(
        "{:04}{:02}{:02}-{:02}{:02}{:02}",
        t.y, t.mo, t.d, t.h, t.mi, t.s
    );
    // ตั้งจากชื่อที่ยาวสุดคือไฟล์ชั่วคราวของ .json ชื่อซับยาวแล้วเขียนได้ทุกไฟล์ (app/long_path.rs · BUGS ข้อ 1526)
    let named = |no: &str| {
        let longest = long_path::named(dir, &base, &format!(".{stamp}{no}.{ext}.json.tmp"));
        longest.with_extension("").with_extension("")
    };
    let mut file = named("");
    let mut n = 2;
    while file.exists() {
        file = named(&format!("-{n}"));
        n += 1;
    }
    let (bytes, enc, _) = to_bytes(doc);
    let item = AutoItem {
        path: file.display().to_string(),
        name: name.into(),
        source: doc.source.clone(),
        at: format!(
            "{:04}-{:02}-{:02} {:02}:{:02}:{:02}",
            t.y, t.mo, t.d, t.h, t.mi, t.s
        ),
        events: doc.events.len(),
        seq: next_seq(),
        key: key_of(doc, name),
        charset: Some(enc.charset),
    };
    let json = serde_json::to_vec_pretty(&item).map_err(|e| e.to_string())?;
    let notes = PathBuf::from(format!("{}.json", file.display()));
    write_pair((&file, &bytes), (&notes, &json))
        .map_err(|e| crate::app::drives::write_failed("บันทึกอัตโนมัติไม่สำเร็จ", &file, &e))?;
    prune(dir, &item, max_n, max_bytes);
    Ok(item)
}

/// ตัดฉบับเก่า · ฉบับที่เพิ่งเขียนไม่ถูกตัดเสมอ นาฬิกาเครื่องถอยหลัง (ซิงก์เวลา) ลำดับของฉบับใหม่น้อยกว่าฉบับเก่า
/// เดิมถูกลบทันทีหลังเขียนทั้งที่ตอบว่าบันทึกอัตโนมัติแล้ว (ผู้ช่วยตรวจทาน R11)
fn prune(dir: &Path, item: &AutoItem, max_n: usize, max_bytes: u64) {
    // ใหม่สุดก่อน อ่านรายการครั้งเดียว แต่ละฉบับต้องเปิดไฟล์
    let mut rest = list_autosaves(dir);
    rest.retain(|a| a.path != item.path);
    // ① ฉบับของไฟล์เดียวกันเกิน 10 ฉบับรวมฉบับใหม่ ตัดเก่าสุดออก
    let mut same = 1;
    rest.retain(|a| {
        if a.quota_key() != item.quota_key() {
            return true;
        }
        same += 1;
        if same > keep_n() {
            remove(a);
        }
        same <= keep_n()
    });
    // ③ เพดานรวมทั้งโฟลเดอร์ นับฉบับใหม่ก่อน แล้วเก็บจากใหม่ไปเก่าจนเต็มเพดาน ที่เหลือลบ
    let mut count = 1;
    let mut total = bytes_of(item);
    for a in rest {
        let b = bytes_of(&a);
        if count + 1 > max_n || total + b > max_bytes {
            remove(&a);
            continue;
        }
        count += 1;
        total += b;
    }
}

/// ฉบับที่ไฟดับก่อนเขียนไฟล์ .json ข้างกัน (ของรุ่นก่อนแก้ BUGS ข้อ 1534) · ตัวซับยังดี ขึ้นรายการด้วยชื่อไฟล์
fn without_notes(file: &Path) -> Option<AutoItem> {
    let kind = file.extension()?.to_str()?;
    if !["srt", "ass", "ssa", "vtt"].contains(&kind)
        || Path::new(&format!("{}.json", file.display())).is_file()
    {
        return None;
    }
    // ชื่อไฟล์ลงท้ายด้วยเวลาที่เขียน ชื่อซับ.20270102-101500
    let stem = file.file_stem()?.to_str()?;
    let (name, stamp) = stem.rsplit_once('.')?;
    let d = |a: usize, b: usize| {
        stamp
            .get(a..b)
            .filter(|x| x.bytes().all(|c| c.is_ascii_digit()))
    };
    let at = format!(
        "{}-{}-{} {}:{}:{}",
        d(0, 4)?,
        d(4, 6)?,
        d(6, 8)?,
        d(9, 11)?,
        d(11, 13)?,
        d(13, 15)?
    );
    let made = std::fs::metadata(file).ok()?.modified().ok()?;
    Some(AutoItem {
        path: file.display().to_string(),
        name: name.into(),
        source: None,
        at,
        events: 0,
        seq: made
            .duration_since(std::time::UNIX_EPOCH)
            .map_or(0, |d| d.as_micros() as u64),
        key: format!("ใหม่:{name}"),
        charset: None,
    })
}

/// ฉบับบันทึกอัตโนมัติทั้งหมด ใหม่สุดก่อน · อ่านจากไฟล์ .json ข้างไฟล์ซับ
pub fn list_autosaves(dir: &Path) -> Vec<AutoItem> {
    let mut out: Vec<AutoItem> = std::fs::read_dir(dir)
        .map(|rd| {
            rd.flatten()
                .filter_map(|e| {
                    let p = e.path();
                    if p.extension()?.to_str()? != "json" {
                        return without_notes(&p);
                    }
                    let item: AutoItem = serde_json::from_slice(&std::fs::read(&p).ok()?).ok()?;
                    // ไฟล์ซับอยู่ข้าง .json เสมอ ไม่เชื่อที่อยู่ที่จดไว้ โฟลเดอร์ของโปรแกรมเคยย้ายที่ (BUGS ข้อ 1526)
                    let file = p.with_extension("");
                    file.is_file().then(|| AutoItem {
                        path: file.display().to_string(),
                        ..item
                    })
                })
                .collect()
        })
        .unwrap_or_default();
    out.sort_by_key(|x| std::cmp::Reverse(x.seq));
    out
}

/// เปิดฉบับบันทึกอัตโนมัติ · ที่มาเป็นไฟล์เดิมที่แก้ (ขนาดกับเวลาแก้ล่าสุด) กดบันทึกแล้วเขียนทับไฟล์เดิม ไม่ใช่ฉบับอัตโนมัติ
/// ไฟล์เดิมหายไปแล้ว หรือเป็นซับในหนัง ที่มาเป็นแบบซับในหนัง ต้องบันทึกเป็นไฟล์ใหม่
pub fn open_autosave(dir: &Path, path: &Path) -> Result<SubDoc, String> {
    if path.parent() != Some(dir) {
        return Err("เปิดได้เฉพาะไฟล์ในโฟลเดอร์บันทึกอัตโนมัติ".into());
    }
    let item: AutoItem = match without_notes(path) {
        Some(item) => item,
        None => serde_json::from_slice(
            &std::fs::read(format!("{}.json", path.display())).map_err(|e| e.to_string())?,
        )
        .map_err(|e| e.to_string())?,
    };
    let bytes = std::fs::read(path).map_err(|e| format!("อ่านฉบับบันทึกอัตโนมัติไม่ได้ {e}"))?;
    let ext = path
        .extension()
        .map(|e| e.to_string_lossy().to_string())
        .unwrap_or_default();
    // ② ใช้รหัสอักษรที่จดไว้ตอนเขียน ไม่เดาใหม่ (ซับไทย TIS-620 สั้น ๆ เดาผิดเป็น Windows-1252 ได้)
    let mut doc = parse_doc(&bytes, &ext, item.charset.as_deref());
    doc.source = match item.source {
        Some(s) if !s.in_movie && Path::new(&s.path).exists() => {
            let (size, mtime) = stamp(Path::new(&s.path));
            Some(Source { size, mtime, ..s })
        }
        // ซับในหนังเก็บขนาดกับเวลาแก้ของหนังตอนเปิดไว้ หนังเปลี่ยนไปแล้วใส่กลับเข้าหนังไม่ได้ (R3)
        Some(s) if s.in_movie => Some(s),
        // ไฟล์ซับเดิมหายไปแล้ว ยังเป็นไฟล์ซับ ไม่ใช่ซับในหนัง (เดิมตั้งเป็นในหนัง กดบันทึกแล้วไปทางใส่กลับเข้าหนังของหนังที่เปิดอยู่ · ผู้ช่วยตรวจทาน R1)
        // บันทึกทับได้ "missing" หน้าจอพาไปบันทึกเป็นไฟล์ใหม่
        Some(s) => Some(Source {
            size: 0,
            mtime: 0,
            ..s
        }),
        None => None,
    };
    Ok(doc)
}
