//! เปิดไฟล์คลังหนัง · ไฟล์หลักเสียหรือหายใช้อะไรแทน และบอกผู้ใช้ว่าอย่างไร
//! แยกจาก library/mod.rs ตอนให้อ่านทีละเรื่องได้ (BUGS ข้อ 1534)
use super::*;

/// คัดลอกไฟล์คลังที่อ่านไม่ได้ไว้ข้างกัน ชื่อ library.broken-<เวลา>.json หรือ .bak
fn copy_broken(src: &Path, tail: &str) -> Option<String> {
    let to = src.with_file_name(format!("library.broken-{}.{tail}", now()));
    fs::copy(src, &to).ok()?;
    Some(to.display().to_string())
}

/// เก็บไฟล์เสียทั้งคู่ไว้ก่อนเริ่มคลังว่าง · คืนข้อความบอกผู้ใช้
pub(crate) fn keep_broken(path: &Path, bak: &Path) -> String {
    let both = [(path, "json"), (bak, "json.bak")];
    let kept: Vec<String> = both
        .iter()
        .filter_map(|(src, tail)| copy_broken(src, tail))
        .collect();
    let at = if kept.is_empty() {
        "คัดลอกเก็บไม่สำเร็จ".to_string()
    } else {
        format!("เก็บไฟล์เดิมไว้ที่ {}", kept.join(" กับ "))
    };
    format!(
        "อ่านคลังหนังเดิมไม่ได้ทั้งไฟล์หลักและไฟล์สำรอง ชั้นวางจึงเริ่มใหม่ หนังจะกลับมาเมื่ออ่านโฟลเดอร์ แต่ประวัติตรวจ ดาว และปกจับคู่ยังไม่กลับ  {at}"
    )
}

pub(super) fn read_library(path: &Path) -> Option<LibraryFile> {
    held::json(path).good()
}

/// ไฟล์ที่เป็น JSON ครบแต่บางเรื่องผิดชนิด อ่านทีละเรื่อง · คืนคลังกับเรื่องที่อ่านไม่ได้
/// เดิมเรื่องเดียวเสียทิ้งทั้งคลัง ถอยไปใช้ไฟล์สำรองที่เก่ากว่า (BUGS ข้อ 1534)
fn read_each(path: &Path) -> Option<(LibraryFile, Vec<Value>)> {
    let Value::Object(mut file) = held::json(path).good()? else {
        return None;
    };
    let mut torn = vec![];
    let mut films = |key: &str| -> Option<Vec<Movie>> {
        let Value::Array(all) = file.remove(key)? else {
            return None;
        };
        let read = |one: Value| match Movie::deserialize(&one) {
            Ok(m) => Some(m),
            Err(_) => {
                torn.push(one);
                None
            }
        };
        Some(all.into_iter().filter_map(read).collect())
    };
    let (movies, parked) = (films("movies")?, films("parked").unwrap_or_default());
    let mut rest = |key: &str| file.remove(key).unwrap_or_default();
    let lib = LibraryFile {
        version: u32::deserialize(rest("version")).unwrap_or_default(),
        adult_roots: Deserialize::deserialize(rest("adult_roots")).unwrap_or_default(),
        movies,
        parked,
    };
    Some((lib, torn))
}

/// เรื่องที่อ่านไม่ได้ เอาจากไฟล์สำรองเฉพาะเรื่องนั้น · เรื่องอื่นใช้ของไฟล์หลักที่ใหม่กว่า
fn fill_torn(
    mut lib: LibraryFile,
    torn: &[Value],
    bak: Option<LibraryFile>,
) -> (LibraryFile, Option<String>) {
    let lost = |m: &Movie| torn.iter().any(|t| t["id"].as_str() == Some(&m.id));
    let bak = bak.unwrap_or_default();
    let had = lib.movies.len() + lib.parked.len();
    lib.movies.extend(bak.movies.into_iter().filter(lost));
    lib.parked.extend(bak.parked.into_iter().filter(lost));
    let back = lib.movies.len() + lib.parked.len() - had;
    let said = format!(
        "ข้อมูลในไฟล์คลังหนังอ่านไม่ได้ {} เรื่อง เอาคืนจากไฟล์สำรองได้ {back} เรื่อง เรื่องอื่นอยู่ครบ  เก็บไฟล์เดิมไว้ในโฟลเดอร์ข้อมูล ชื่อขึ้นต้นด้วย library.broken",
        torn.len()
    );
    (lib, (!torn.is_empty()).then_some(said))
}

/// ไฟล์หลักใช้ไม่ได้เพราะอะไร ใช้ในแถบแจ้ง
fn what_happened(main: &Kept<LibraryFile>) -> &'static str {
    match main {
        Kept::Gone => "ไฟล์คลังหนังหายไป",
        Kept::Unread(_) => "โปรแกรมอื่นจับไฟล์คลังหนังอยู่ตอนเปิดโปรแกรม",
        _ => "ไฟล์คลังหนังอ่านไม่ได้",
    }
}

fn newest_copy(path: &Path) -> Option<(LibraryFile, String)> {
    let named = |file: &PathBuf| {
        let name = file.file_name()?.to_string_lossy().to_string();
        Some((read_library(file)?, name))
    };
    snapshots::newest_first(path).iter().find_map(named)
}

/// คลังที่ใช้ได้ กับข้อความบอกเมื่อไม่ใช่ไฟล์หลัก
pub(super) fn open_library(path: &Path, main: Kept<LibraryFile>) -> (LibraryFile, Option<String>) {
    const LOST: &str = "งานที่ทำหลังสำรองครั้งล่าสุดอาจหายบางส่วน";
    let bak = path.with_extension("json.bak");
    let why = what_happened(&main);
    let keep = match main {
        Kept::Good(lib) => return (lib, None),
        Kept::Broken(_) => {
            if let Some((lib, torn)) = read_each(path) {
                copy_broken(path, "json");
                return fill_torn(lib, &torn, read_library(&bak));
            }
            ""
        }
        // ไฟล์ที่ถูกจับอยู่เก็บสำเนาก่อนเขียนทับครั้งแรก (held::Unseen) ตอนนี้ยังคัดลอกไม่ได้
        Kept::Unread(_) => "  ไฟล์เดิมยังอยู่ จะเก็บสำเนาไว้ในโฟลเดอร์ข้อมูล ชื่อขึ้นต้นด้วย library.unread",
        _ => "",
    };
    if let Some(lib) = read_library(&bak) {
        copy_broken(path, "json");
        return (lib, Some(format!("{why} จึงใช้ไฟล์สำรองล่าสุดแทน {LOST}{keep}")));
    }
    let had = path.exists() || bak.exists();
    let kept = had.then(|| keep_broken(path, &bak));
    // ไฟล์จริงกับ .bak อ่านไม่ได้ทั้งคู่ ลองสำเนารายชั่วโมงรายวันจากใหม่ไปเก่า (AUDIT-2026-12-12 ข้อ 80 · BUGS ข้อ 482.5)
    match newest_copy(path) {
        Some((lib, name)) => {
            let said = format!(
                "{why} และไฟล์สำรองล่าสุดก็ใช้ไม่ได้ จึงใช้สำเนา {name} แทน งานที่ทำหลังสำเนานั้นไม่กลับ{keep}"
            );
            (lib, Some(said))
        }
        None => (LibraryFile::default(), kept),
    }
}

#[cfg(test)]
#[path = "open_file_tests.rs"]
mod tests;
