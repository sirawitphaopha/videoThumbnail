//! รายการปกเดิมที่เก็บไว้ index.json · เป็นของเรื่องไหน ซ้ำไหม เกินโควตาไหม อ่านกับบันทึกรายการ
//! แยกจาก oldcover.rs ตอนแบ่งไฟล์ (BUGS ข้อ 840.1) ไม่พึ่งหน้าต่างโปรแกรม
use super::*;
use crate::app::library::Movie;
use crate::app::lock::LockExt;

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct OldCover {
    pub id: String,
    /// ที่อยู่ไฟล์หนัง
    pub path: String,
    /// ชื่อไฟล์แนบเดิม เช่น cover.jpg
    pub name: String,
    pub mime: String,
    /// ชื่อไฟล์รูปในโฟลเดอร์ cover-backup
    pub file: String,
    pub sha: String,
    /// วินาที unix ตอนเก็บ
    pub at: i64,
    pub size: u64,
    /// รหัสเรื่องในคลัง ตามไฟล์ไปเองตอนเปลี่ยนชื่อหรือย้าย · รายการเก่าที่ไม่มีใช้ที่อยู่ไฟล์แทน
    /// (BUGS ข้อ 601.5 · เดิมผูกกับที่อยู่อย่างเดียว เปลี่ยนชื่อหนังแล้วคืนปกเดิมหาไม่เจอ)
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub movie: Option<String>,
}

/// ที่อยู่เดียวกันไหม ไม่สนตัวเล็กตัวใหญ่ และ / กับ \ (BUGS ข้อ 601.5)
pub(super) fn same_path(a: &str, b: &str) -> bool {
    a.replace('/', "\\").to_lowercase() == b.replace('/', "\\").to_lowercase()
}

/// ปกเดิมรายการนี้เป็นของเรื่องนี้ไหม · มีรหัสเรื่องทั้งคู่เทียบรหัส ไม่งั้นเทียบที่อยู่
pub(crate) fn belongs(x: &OldCover, path: &str, movie: Option<&str>) -> bool {
    match (x.movie.as_deref(), movie) {
        (Some(a), Some(b)) => a == b,
        _ => same_path(&x.path, path),
    }
}

/// กันสองงานอ่านรายการชุดเดียวกันแล้วบันทึกทับกัน
pub(super) static LIST: Mutex<()> = Mutex::new(());

/// เรื่องที่ห่อหรือรวมใหม่ได้เลขใหม่ ปกเดิมตามไปอยู่กับเลขใหม่ · คืนว่ามีรายการไหนเปลี่ยนไหม (BUGS ข้อ 1526)
pub(crate) fn renumber(list: &mut [OldCover], new_ids: &HashMap<String, String>) -> bool {
    let mut any = false;
    for x in list {
        if let Some(new) = x.movie.as_ref().and_then(|old| new_ids.get(old)) {
            x.movie = Some(new.clone());
            any = true;
        }
    }
    any
}

/// รายการที่หลุดจากเรื่องไปก่อนมี renumber · เลขเก่าไม่อยู่ในคลังแล้ว แต่ไฟล์ที่ที่อยู่เดิมยังเป็นเรื่องในคลัง
pub(crate) fn adopt(list: &mut [OldCover], films: &[Movie]) -> bool {
    let known: std::collections::HashSet<&str> = films.iter().map(|m| m.id.as_str()).collect();
    let mut any = false;
    for x in list {
        if x.movie.as_deref().is_none_or(|id| known.contains(id)) {
            continue;
        }
        if let Some(m) = films.iter().find(|m| same_path(&m.path, &x.path)) {
            x.movie = Some(m.id.clone());
            any = true;
        }
    }
    any
}

/// อ่าน แก้ แล้วบันทึกเมื่อมีอะไรเปลี่ยน
pub(crate) fn edit(
    root: &Path,
    change: impl FnOnce(&mut [OldCover]) -> bool,
) -> Result<(), String> {
    let _one = LIST.lock_or_recover();
    let mut list = load_strict(root)?;
    if change(&mut list) {
        save(root, &list)?;
    }
    Ok(())
}

pub(crate) fn load(root: &Path) -> Vec<OldCover> {
    load_strict(root).unwrap_or_default()
}

/// อ่านรายการปกเดิม · ยังไม่มีไฟล์ได้รายการว่าง · อ่านไม่ได้ลองสำเนา .bak · อ่านไม่ได้ทั้งคู่คืนข้อผิดพลาด
/// (BUGS ข้อ 601.5 · เดิมอ่านไม่ได้ถือว่าว่างแล้วบันทึกทับ รายการปกเดิมของทุกเรื่องหาย รูปยังอยู่แต่ไม่รู้ว่าเป็นของเรื่องไหน)
pub(crate) fn load_strict(root: &Path) -> Result<Vec<OldCover>, String> {
    let idx = root.join("index.json");
    if !idx.exists() {
        return Ok(vec![]);
    }
    let read = |p: &Path| {
        std::fs::read(p)
            .ok()
            .and_then(|b| serde_json::from_slice::<Vec<OldCover>>(&b).ok())
    };
    read(&idx)
        .or_else(|| read(&idx.with_extension("json.bak")))
        .ok_or_else(|| {
            "อ่านรายการปกเดิมไม่ได้ (index.json เสียหรือถูกล็อก) จึงยังไม่ได้แก้ไฟล์ ลองใหม่อีกครั้ง".into()
        })
}

pub(super) fn save(root: &Path, list: &[OldCover]) -> Result<(), String> {
    let bytes = serde_json::to_vec(list).map_err(|e| e.to_string())?;
    crate::app::store::write_atomic(&root.join("index.json"), &bytes, true)
        .map_err(|e| format!("บันทึกรายการปกเดิมไม่ได้ {e}"))
}

/// รายการเรียงตามลำดับที่เก็บเสมอ ตัวหน้าสุดเก่าสุด · เดิมเรียงตามเวลาเครื่อง นาฬิกาถอยหลังแล้วรูปที่เพิ่งเก็บถูกลบทันที (BUGS ข้อ 1533)
/// เพิ่มรายการใหม่ · ซ้ำ (เรื่องเดียวกัน sha เดียวกัน) ไม่เพิ่ม · คืนรายการที่เกินโควตาของเรื่องนั้น ให้ผู้เรียกลบไฟล์รูป
pub(crate) fn add_entry(
    list: &mut Vec<OldCover>,
    e: OldCover,
    keep: usize,
) -> (bool, Vec<OldCover>) {
    let (path, movie) = (e.path.clone(), e.movie.clone());
    if list
        .iter()
        .any(|x| belongs(x, &path, movie.as_deref()) && x.sha == e.sha)
    {
        return (false, vec![]);
    }
    list.push(e);
    let mine: Vec<String> = list
        .iter()
        .filter(|x| belongs(x, &path, movie.as_deref()))
        .map(|x| x.id.clone())
        .collect();
    let over = mine.len().saturating_sub(keep.max(1));
    let gone: Vec<String> = mine.into_iter().take(over).collect();
    let (out, keep): (Vec<OldCover>, Vec<OldCover>) = std::mem::take(list)
        .into_iter()
        .partition(|x| gone.contains(&x.id));
    *list = keep;
    (true, out)
}

/// ผลของการส่งปกเดิมลงถังขยะ
#[derive(Serialize, Clone, Copy, Debug, PartialEq, Eq)]
pub struct Binned {
    pub sent: usize,
    /// ส่งไม่ได้ ยังอยู่ในรายการ
    pub left: usize,
}

/// ส่งรูปของกลุ่มที่เลือกลงถังขยะ เอาออกจากรายการเฉพาะรูปที่ไปแล้ว
/// เดิมเอาออกจากรายการก่อน รูปที่ส่งไม่ได้ค้างอยู่ในโฟลเดอร์โดยไม่มีใครรู้ว่าเป็นของเรื่องไหน (AUDIT รอบ 1 ข้อ 92 · BUGS ข้อ 1533)
pub(crate) fn bin(
    root: &Path,
    keys: &std::collections::HashSet<String>,
    trash: &dyn Fn(&Path) -> Result<(), String>,
) -> Result<Binned, String> {
    let _one = LIST.lock_or_recover();
    let mut list = load_strict(root)?;
    let mut done = Binned { sent: 0, left: 0 };
    list.retain(|x| {
        let file = root.join(&x.file);
        if !keys.contains(&group_key(x)) {
            return true;
        }
        if !file.exists() {
            return false;
        }
        let gone = trash(&file).is_ok();
        *(if gone { &mut done.sent } else { &mut done.left }) += 1;
        !gone
    });
    save(root, &list)?;
    Ok(done)
}

/// กุญแจกลุ่ม · รหัสเรื่องถ้ามี ไม่งั้นที่อยู่ตัวเล็ก
pub(crate) fn group_key(x: &OldCover) -> String {
    x.movie.clone().map_or_else(
        || format!("path:{}", x.path.replace('/', "\\").to_lowercase()),
        |m| format!("id:{m}"),
    )
}

/// สถานะไฟล์หนังของกลุ่ม · exists กับ drive_ok ส่งมาเพื่อเทสได้
pub(crate) fn group_state(path: &str, exists: &dyn Fn(&Path) -> bool) -> &'static str {
    let p = Path::new(path);
    if exists(p) {
        return "lib";
    }
    let root: PathBuf = p.components().take(2).collect();
    if root.as_os_str().is_empty() || !exists(&root) {
        "offline"
    } else {
        "missing"
    }
}
