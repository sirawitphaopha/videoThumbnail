//! เปิด บันทึก เพิ่ม ลบตัวอักษรในฐาน nOCR (แบ่งจาก mod.rs BUGS ข้อ 850)

use super::*;
use crate::ocr::dbseen::Seen;

impl NOcrDb {
    pub fn empty(file: &Path) -> Self {
        NOcrDb {
            file: file.into(),
            seen: Seen::now(file),
            chars: vec![],
            expanded: vec![],
            cache: Mutex::new(HashMap::new()),
        }
    }

    /// อ่านมาจากฐานอื่น แต่บันทึกลงไฟล์นี้
    pub fn saved_at(self, file: &Path) -> Self {
        Self {
            file: file.into(),
            seen: Seen::now(file),
            ..self
        }
    }

    /// ไฟล์ของฐานนี้ถูกสร้าง แทน หรือลบจากที่อื่นหลังเปิดมา
    pub fn is_stale(&self) -> bool {
        self.seen.is_stale(&self.file)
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
        self.put(false)
    }

    /// ฐานที่ฝึกใหม่ทั้งชุดแทนฐานเดิม · ของเดิมลงถังขยะเสมอ ที่สอนด้วยมือในรอบนี้กู้คืนได้ (BUGS ข้อ 1526)
    pub fn save_whole(&self) -> Result<(), String> {
        self.put(true)
    }

    fn put(&self, whole: bool) -> Result<(), String> {
        self.seen.check(&self.file)?;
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
        crate::app::outfile::save_over(&self.file, &gz, whole)?;
        self.seen.renew(&self.file);
        self.cache.lock_or_recover().clear();
        Ok(())
    }

    pub fn total(&self) -> usize {
        self.chars.len() + self.expanded.len()
    }

    /// เพิ่มตัวอักษรไว้หน้าสุด (ตัวที่สอนล่าสุดชนะเมื่อดีเท่ากัน) · ตาม Add
    /// ตัวที่ไฟล์ฐานเก็บไม่ได้ไม่รับ เดิมรับไว้ในแรมแล้วทิ้งตอนบันทึก จอบอกว่าจำแล้วแต่เปิดใหม่หาย (AUDIT รอบ 2 ข้อ 61 · BUGS ข้อ 1533)
    pub fn add(&mut self, c: NChar) -> Result<(), String> {
        if !c.is_valid() {
            return Err(format!(
                "ตัวนี้ใหญ่ {} × {} จุด ฐาน nOCR เก็บได้ไม่เกิน 1920 × 1080 จึงยังไม่ได้จำ ลดจำนวนชิ้นที่รวมกันแล้วสอนใหม่",
                c.width, c.height
            ));
        }
        if c.expand_count > 0 {
            self.expanded.insert(0, c);
        } else {
            self.chars.insert(0, c);
        }
        self.cache.lock_or_recover().clear();
        Ok(())
    }

    pub fn clear_cache(&self) {
        self.cache.lock_or_recover().clear();
    }
}

/// ฐานที่มีในโฟลเดอร์ (ชื่อไม่มีนามสกุล เรียงตามชื่อ) · ตาม GetDatabases
pub fn databases(dir: &Path) -> Vec<String> {
    let mut v: Vec<String> = std::fs::read_dir(dir)
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|e| {
            let p = e.path();
            p.extension().filter(|x| x.eq_ignore_ascii_case("nocr"))?;
            Some(p.file_stem()?.to_string_lossy().to_string())
        })
        .collect();
    v.sort();
    v
}
