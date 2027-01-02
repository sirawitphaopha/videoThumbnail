//! รุ่นของชุดภาษา Tesseract ที่โหลดเพิ่มได้ best มาตรฐาน fast (BUGS ข้อ 1528)
//! เดิมโหลดรุ่นมาตรฐานทุกครั้งทั้งที่จอบอกว่าเป็น best · ตอนนี้ผู้ใช้เลือกรุ่นเอง และล็อกที่ commit เดียวของแต่ละที่เก็บ
//! ตาราง data/tesseract-langs.csv ภาษา รุ่น ขนาด รหัส SHA-1 แบบ git จากรายชื่อไฟล์ของ commit นั้น (api.github.com/repos/tesseract-ocr/<ที่เก็บ>/git/trees/<commit>)
//! ไฟล์ที่เหมือนกันทุกรุ่น (equ) เก็บแถวเดียว ไฟล์ที่เป็นลิงก์ในที่เก็บ (frk) โหลดแล้วใช้ไม่ได้ ไม่เก็บ
//! ขยับ commit เมื่อไหร่ต้องสร้างตารางใหม่ · ห้ามใช้ unsafe / unwrap / expect
use super::*;
use sha1::Digest as _;

const TABLE: &str = include_str!("../../data/tesseract-langs.csv");

/// best แม่นที่สุด · standard มีเครื่องยนต์แบบเก่าในบางภาษา · fast เล็กและเร็ว
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Edition {
    Best,
    Standard,
    Fast,
}

/// ไฟล์ชุดภาษาหนึ่งไฟล์บนที่เก็บของ Tesseract
#[derive(Debug, Clone, Copy, serde::Serialize)]
pub struct Packed {
    pub edition: Edition,
    pub size: u64,
    #[serde(skip)]
    sha: &'static str,
}

/// ไฟล์ของภาษานี้ทุกรุ่นที่มี เรียง best มาตรฐาน fast
pub fn packs(code: &str) -> Vec<Packed> {
    TABLE
        .lines()
        .filter_map(|l| {
            let [lang, edition, size, sha] = l.split(',').collect::<Vec<_>>()[..] else {
                return None;
            };
            let edition = match edition {
                "best" => Edition::Best,
                "standard" => Edition::Standard,
                "fast" => Edition::Fast,
                _ => return None,
            };
            (lang == code).then_some(Packed {
                edition,
                size: size.parse().ok()?,
                sha,
            })
        })
        .collect()
}

/// รุ่นของไฟล์ที่มีในเครื่อง ดูจากขนาด แต่ละรุ่นของภาษาเดียวกันไม่เท่ากัน · ไฟล์ที่ผู้ใช้เอามาวางเองอาจไม่ตรงรุ่นไหน
pub fn edition_of(file: &Path, code: &str) -> Option<Edition> {
    let size = std::fs::metadata(file).ok()?.len();
    packs(code)
        .into_iter()
        .find(|p| p.size == size)
        .map(|p| p.edition)
}

impl Packed {
    pub fn url(&self, code: &str) -> String {
        let home = match self.edition {
            Edition::Best => "tessdata_best/62367fe704461011109aafb29855b0ebb74b6f3d",
            Edition::Standard => "tessdata/59bfb6f4a13eb11896bbc2eeae0f98f2a2f63cc8",
            Edition::Fast => "tessdata_fast/88169441a5a6de8aa40939d709b3db1ab4270774",
        };
        format!("https://raw.githubusercontent.com/tesseract-ocr/{home}/{code}.traineddata")
    }

    /// ไฟล์ที่โหลดมาตรงกับต้นทางทุกไบต์ · git คิด SHA-1 จากคำว่า blob กับขนาดนำหน้าเนื้อไฟล์
    pub fn matches(&self, file: &Path) -> std::io::Result<bool> {
        let mut f = std::fs::File::open(file)?;
        let size = f.metadata()?.len();
        let mut h = sha1::Sha1::new();
        h.update(format!("blob {size}\0"));
        std::io::copy(&mut f, &mut h)?;
        Ok(size == self.size && format!("{:x}", h.finalize()) == self.sha)
    }
}

#[cfg(test)]
#[path = "tesseract_editions_tests.rs"]
mod tests;
