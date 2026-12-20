//! เปิด บันทึก เพิ่ม ลบตัวอักษรในฐาน nOCR (แบ่งจาก mod.rs BUGS ข้อ 850)

use super::*;

impl NOcrDb {
    pub fn empty(file: &Path) -> Self {
        NOcrDb {
            file: file.into(),
            chars: vec![],
            expanded: vec![],
            cache: Mutex::new(HashMap::new()),
        }
    }

    /// เปิดไฟล์ฐาน · ไม่มีไฟล์ได้ฐานว่าง · ตาม LoadOcrCharacters
    pub fn load(file: &Path) -> Result<Self, String> {
        let mut db = Self::empty(file);
        if !file.is_file() {
            return Ok(db);
        }
        let raw = std::fs::read(file).map_err(|e| format!("อ่านไฟล์ฐาน nOCR ไม่ได้ {e}"))?;
        let mut buf = vec![];
        flate2::read::GzDecoder::new(&raw[..])
            .read_to_end(&mut buf)
            .map_err(|_| "ไฟล์ฐาน nOCR เสีย ถอดไฟล์ที่บีบไว้ไม่ได้".to_string())?;
        let v2 = buf.starts_with(b"V2");
        let mut pos = if v2 { 2 } else { 0 };
        // ตัวที่ใช้ไม่ได้ข้ามไปอ่านตัวถัดไป · เดิมเจอตัวเสียตัวแรกแล้วหยุดทั้งไฟล์ ตัวที่สอนใหม่อยู่หน้าสุด เปิดฐานจึงได้ฐานว่างแล้วบันทึกทับจนหาย (ผู้ช่วยตรวจทาน R3)
        while let Some(c) = NChar::read(&mut pos, &buf, v2) {
            if !c.is_valid() {
                continue;
            }
            if c.expand_count > 0 {
                db.expanded.push(c);
            } else {
                db.chars.push(c);
            }
        }
        Ok(db)
    }

    /// บันทึกลงชื่อชั่วคราวแล้วย้ายทับไฟล์เดิม (ไฟล์เดิมลงถังขยะ) · ตาม Save
    pub fn save(&self) -> Result<(), String> {
        let mut raw = b"V2".to_vec();
        // ตัวที่เปิดฐานแล้วใช้ไม่ได้ (ใหญ่เกิน 1920 × 1080) ไม่บันทึก · ใช้ได้ในรอบนี้แต่ไม่ทำให้ฐานเสีย (ผู้ช่วยตรวจทาน R3)
        for c in self
            .chars
            .iter()
            .chain(&self.expanded)
            .filter(|c| c.is_valid())
        {
            c.write(&mut raw);
        }
        let mut enc = flate2::write::GzEncoder::new(Vec::new(), flate2::Compression::default());
        enc.write_all(&raw).map_err(|e| e.to_string())?;
        let gz = enc.finish().map_err(|e| e.to_string())?;
        if let Some(d) = self.file.parent() {
            std::fs::create_dir_all(d).map_err(|e| format!("สร้างโฟลเดอร์ฐานไม่ได้ {e}"))?;
        }
        let part = PathBuf::from(format!("{}.partial", self.file.display()));
        std::fs::write(&part, gz).map_err(|e| format!("เขียนไฟล์ฐาน nOCR ไม่ได้ {e}"))?;
        crate::app::outfile::replace_often(&part, &self.file)?;
        self.cache.lock_or_recover().clear();
        Ok(())
    }

    pub fn total(&self) -> usize {
        self.chars.len() + self.expanded.len()
    }

    /// เพิ่มตัวอักษรไว้หน้าสุด (ตัวที่สอนล่าสุดชนะเมื่อดีเท่ากัน) · ตาม Add
    pub fn add(&mut self, c: NChar) {
        if c.expand_count > 0 {
            self.expanded.insert(0, c);
        } else {
            self.chars.insert(0, c);
        }
        self.cache.lock_or_recover().clear();
    }

    pub fn remove(&mut self, c: &NChar) {
        let list = if c.expand_count > 0 {
            &mut self.expanded
        } else {
            &mut self.chars
        };
        if let Some(i) = list.iter().position(|x| x == c) {
            list.remove(i);
        }
        self.cache.lock_or_recover().clear();
    }

    pub fn clear_cache(&self) {
        self.cache.lock_or_recover().clear();
    }
}

/// ฐานที่มีในโฟลเดอร์ (ชื่อไม่มีนามสกุล เรียงตามชื่อ) · ตาม GetDatabases
#[allow(
    clippy::unwrap_used,
    reason = "ของเดิมก่อนตั้งราวกั้น เก็บทีละจุด BUGS ข้อ 195.4"
)]
pub fn databases(dir: &Path) -> Vec<String> {
    let mut v: Vec<String> = std::fs::read_dir(dir)
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|e| {
            let p = e.path();
            (p.extension()
                .is_some_and(|x| x.eq_ignore_ascii_case("nocr")))
            .then(|| p.file_stem().unwrap().to_string_lossy().to_string())
        })
        .collect();
    v.sort();
    v
}
