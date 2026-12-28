//! แปลงไฟล์แบบที่เจอในโลกจริงให้จบทุกเรื่อง (BUGS ข้อ 1267 · AUDIT encode ข้อเสนอ 110)
//! ไฟล์มาจาก node scripts/make-test-media.mjs --only=world เครื่องที่ยังไม่ได้สร้างข้ามพร้อมบอก · อ่านอย่างเดียว
use std::path::PathBuf;

use super::testkit::{job, run, try_all};
use crate::app::testkit::TempDir;

pub(super) fn films() -> Vec<PathBuf> {
    let place = concat!(env!("CARGO_MANIFEST_DIR"), "/../test-media/สร้าง/encode");
    let all = std::fs::read_dir(place).into_iter().flatten().flatten();
    let named = |p: &PathBuf| {
        let name = p.file_name().unwrap_or_default().to_string_lossy();
        name.starts_with("โลกจริง-")
    };
    all.map(|e| e.path()).filter(named).collect()
}

/// ทั้งเรื่องและตัดกลางเรื่องต้องจบ ต้นฉบับดีทุกไฟล์ จึงห้ามมีหมายเหตุว่าเสียหรือขาด
#[test]
fn films_from_the_real_world_finish() {
    let films = films();
    if films.is_empty() {
        eprintln!("ข้าม ยังไม่ได้สร้างชุด world");
        return;
    }
    let dir = TempDir::new("venc-world");
    let jobs: Vec<_> = films
        .iter()
        .flat_map(|film| [(film, None), (film, Some([3.3, 6.0]))])
        .collect();
    let bad = try_all(&jobs, |(film, cut)| {
        let mut j = job(film, dir.path(), "x264", "mkv");
        let stem = film.file_stem().unwrap_or_default().to_string_lossy();
        j.name = format!("{stem} {}", cut.is_some());
        j.cut = *cut;
        let r = run(&j).map_err(|p| format!("{} {} {:?}", j.name, p.title, p.detail))?;
        let odd = ["เสีย", "ขาด", "ไม่ครบ", "เลื่อน"];
        let told = r
            .notes
            .iter()
            .any(|n| odd.iter().any(|word| n.contains(word)));
        if told || r.damaged || r.lacks() {
            return Err(format!("{} {:?} {:?}", j.name, r.notes, r.proof));
        }
        Ok(())
    });
    assert!(bad.is_empty(), "{bad:#?}");
}
