//! แผ่นนี้เข้ารหัสกันสำเนาไว้ไหม ดูจากเนื้อหนังจริง ไม่ดูจากชื่อโฟลเดอร์ (BUGS ข้อ 1170)
//! แผ่นที่ถอดแล้วยังมีโฟลเดอร์ AACS ค้างอยู่ได้ ส่วนหนังที่เข้ารหัสไว้ เปิดแล้วได้แต่ขยะโดยไม่มีข้อผิดพลาด
//! Blu-ray ที่ไม่ได้เข้ารหัส ทุก 192 ไบต์มี 0x47 ที่ตำแหน่งเดิม · DVD จดไว้ที่หัวแพ็กเก็ตว่าเนื้อถูกสลับ
use std::fs::File;
use std::io::{Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};

use super::{DiscKind, Place};
use crate::vencode::text::size_of;

const SECTOR: usize = 2048;
const PACKET: usize = 192;
/// ดูกี่จุดในไฟล์ ต้นหนังบางแผ่นไม่ได้เข้ารหัสทั้งที่กลางเรื่องเข้ารหัส
const SPOTS: u64 = 24;

/// อ่านทีละเซกเตอร์ ท้ายไฟล์ได้เท่าที่มี
fn sectors(path: &Path, first: u64, count: usize) -> std::io::Result<Vec<u8>> {
    let mut file = File::open(path)?;
    file.seek(SeekFrom::Start(first * SECTOR as u64))?;
    let mut data = Vec::with_capacity(count * SECTOR);
    file.take((count * SECTOR) as u64).read_to_end(&mut data)?;
    Ok(data)
}

pub fn locked(place: &Place) -> bool {
    biggest(place).is_some_and(|file| scrambled(&file, place.kind))
}

/// ไฟล์หนังที่ใหญ่สุดในแผ่น
fn biggest(place: &Place) -> Option<PathBuf> {
    let (dir, ext) = match place.kind {
        DiscKind::Bluray => (place.root.join("BDMV").join("STREAM"), "m2ts"),
        DiscKind::Dvd => (place.root.join("VIDEO_TS"), "vob"),
    };
    let files = std::fs::read_dir(dir).ok()?.flatten().filter(|f| {
        let name = f.path();
        name.extension()
            .is_some_and(|e| e.eq_ignore_ascii_case(ext))
    });
    files
        .max_by_key(|f| f.metadata().map_or(0, |m| m.len()))
        .map(|f| f.path())
}

/// DVD จดธงไว้ที่หัวของก้อนภาพ เสียง และซับ · ก้อนหัวระบบ 0xBB ก้อนเติมที่ว่าง 0xBE และก้อนนำทาง 0xBF ไม่มีธงนี้
/// ก้อนเติมที่ว่างมีแต่ 0xFF ตรงนั้น นับด้วยแล้วแผ่นที่ไม่ได้ล็อกถูกบอกว่ากันสำเนา (AUDIT encode ข้อ 37)
fn scrambled(file: &Path, kind: DiscKind) -> bool {
    let total = size_of(file) / SECTOR as u64;
    let (mut clear, mut hidden) = (0, 0);
    for spot in 0..SPOTS {
        // หน่วยที่ Blu-ray เข้ารหัสยาวสามเซกเตอร์ อ่านให้คร่อมหนึ่งหน่วยเต็ม
        let Ok(data) = sectors(file, total * spot / SPOTS, 6) else {
            continue;
        };
        match kind {
            DiscKind::Bluray if beats(&data) => clear += 1,
            DiscKind::Bluray => hidden += 1,
            DiscKind::Dvd => {
                for pack in data
                    .as_chunks::<SECTOR>()
                    .0
                    .iter()
                    .filter(|s| s.starts_with(&[0, 0, 1, 0xba]))
                    .filter(|s| !matches!(s.get(17), Some(0xbb | 0xbe | 0xbf)))
                {
                    if pack.get(20).is_some_and(|b| b & 0x30 != 0) {
                        hidden += 1;
                    } else {
                        clear += 1;
                    }
                }
            }
        }
    }
    match kind {
        // เนื้อที่เข้ารหัสไม่มีจังหวะนี้เลย · ไฟล์ที่เสียบางจุดยังนับว่าไม่ได้เข้ารหัส
        DiscKind::Bluray => clear < hidden,
        // แผ่นกันสำเนาสลับเนื้อแค่บางแพ็กเก็ต
        DiscKind::Dvd => hidden > 0,
    }
}

/// มี 0x47 ทุก 192 ไบต์ตลอดช่วงที่อ่าน
fn beats(data: &[u8]) -> bool {
    (0..PACKET).any(|from| {
        let mut all = data.iter().skip(from).step_by(PACKET).peekable();
        all.peek().is_some() && all.all(|b| *b == 0x47)
    })
}

#[cfg(test)]
#[path = "guard_tests.rs"]
mod tests;
