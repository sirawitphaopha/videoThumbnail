//! ฐานของ Binary OCR กับการเทียบภาพ (แบ่งจาก mod.rs BUGS ข้อ 850)

use super::*;

#[inline]
pub(super) fn raw_alpha(b: &Bmp, i: usize) -> u8 {
    *b.as_raw().get(i).unwrap_or(&0)
}

/// จุดหมึกของภาพในฐานที่ภาพจริงไม่มีหมึก (ความทึบต่ำกว่า 100) เดินตามขนาดภาพในฐาน · ตาม IsBitmapsAlike(BinaryOcrBitmap, NikseBitmap2)
pub fn alike_bn(b: &BBmp, n: &Bmp) -> i32 {
    let max = b.w * b.h / 5;
    let w4 = n.width() as usize * 4;
    let mut d = 0;
    for y in 0..b.h {
        for x in 0..b.w {
            if b.px(x, y) > 0 && raw_alpha(n, y as usize * w4 + x as usize * 4 + 3) < 100 {
                d += 1;
                if d > max {
                    return d + 10;
                }
            }
        }
    }
    d
}

/// จุดที่ภาพจริงไม่มีหมึกแต่ภาพในฐานมี เดินตามขนาดภาพจริง ข้ามแถวแรกกับคอลัมน์แรก · ตาม IsBitmapsAlike(NikseBitmap2, BinaryOcrBitmap)
pub fn alike_nb(n: &Bmp, b: &BBmp) -> i32 {
    let (w, h) = (n.width() as i32, n.height() as i32);
    let max = w * h / 5;
    let mut d = 0;
    for y in 1..h {
        for x in 1..w {
            if raw_alpha(n, ((y * w + x) * 4 + 3) as usize) < 100
                && *b.colors.get((y * b.w + x) as usize).unwrap_or(&0) > 0
            {
                d += 1;
                if d > max {
                    return d + 10;
                }
            }
        }
    }
    d
}

/// จุดที่ต่างกันของสองภาพในฐาน · ตาม IsBitmapsAlike(BinaryOcrBitmap, BinaryOcrBitmap)
pub fn alike_bb(a: &BBmp, b: &BBmp) -> i32 {
    let max = a.w * a.h / 5;
    let mut d = 0;
    for (i, c) in a.colors.iter().enumerate().take((a.w * a.h) as usize) {
        if c != b.colors.get(i).unwrap_or(&0) {
            d += 1;
            if d > max {
                return d + 10;
            }
        }
    }
    d
}

pub(super) const MAX_COMMA_QUOTE_TOP_DIFF: i32 = 15;

/// จุลภาคกับอะพอสทรอฟีภาพเดียวกัน ต่างแค่ตำแหน่งบน · ตาม AllowEqual
pub fn allow_equal(m: &BBmp, nb: &BBmp) -> bool {
    !matches!(m.text.as_deref(), Some(",") | Some("'"))
        || (m.y - nb.y).abs() <= MAX_COMMA_QUOTE_TOP_DIFF
}

/// ลำดับภาพในฐานตอนนี้ (ตัวจับคู่เลื่อนภาพที่ตรงพอดีบ่อยขึ้นหน้า) กับดัชนีตามขนาดที่สร้างใหม่เมื่อลำดับเปลี่ยน
#[derive(Default)]
pub(super) struct Order {
    pub(super) list: Vec<u32>,
    pub(super) by_size: Option<HashMap<(i32, i32), Vec<u32>>>,
}

/// ฐาน Binary OCR ไฟล์ .db (gzip) · ตาม BinaryOcrDb
pub struct BinDb {
    pub file: PathBuf,
    pub images: Vec<BBmp>,
    pub expanded: Vec<BBmp>,
    pub(super) order: Mutex<Order>,
}

impl BinDb {
    pub fn empty(file: &Path) -> Self {
        BinDb {
            file: file.into(),
            images: vec![],
            expanded: vec![],
            order: Mutex::new(Order::default()),
        }
    }

    pub fn load(file: &Path) -> Result<Self, String> {
        let mut db = Self::empty(file);
        if !file.is_file() {
            return Ok(db);
        }
        let raw = std::fs::read(file).map_err(|e| format!("อ่านไฟล์ฐาน Binary OCR ไม่ได้ {e}"))?;
        let mut buf = vec![];
        flate2::read::GzDecoder::new(&raw[..])
            .read_to_end(&mut buf)
            .map_err(|_| "ไฟล์ฐาน Binary OCR เสีย ถอดไฟล์ที่บีบไว้ไม่ได้".to_string())?;
        let mut pos = 0;
        while let Some(mut b) = BBmp::read(&buf, &mut pos) {
            if b.expand > 0 {
                for _ in 1..b.expand {
                    match BBmp::read(&buf, &mut pos) {
                        Some(s) => b.expanded.push(s),
                        None => break,
                    }
                }
                db.expanded.push(b);
            } else {
                db.images.push(b);
            }
        }
        db.reset_order();
        Ok(db)
    }

    pub(super) fn reset_order(&self) {
        *self.order.lock_or_recover() = Order {
            list: (0..self.images.len() as u32).collect(),
            by_size: None,
        };
    }

    pub fn save(&self) -> Result<(), String> {
        let mut raw = vec![];
        for i in self.order.lock_or_recover().list.iter() {
            self.images[*i as usize].write(&mut raw);
        }
        for b in &self.expanded {
            b.write(&mut raw);
            for s in &b.expanded {
                s.write(&mut raw);
            }
        }
        let mut enc = flate2::write::GzEncoder::new(Vec::new(), flate2::Compression::default());
        enc.write_all(&raw).map_err(|e| e.to_string())?;
        let gz = enc.finish().map_err(|e| e.to_string())?;
        if let Some(d) = self.file.parent() {
            std::fs::create_dir_all(d).map_err(|e| format!("สร้างโฟลเดอร์ฐานไม่ได้ {e}"))?;
        }
        let part = PathBuf::from(format!("{}.partial", self.file.display()));
        std::fs::write(&part, gz).map_err(|e| format!("เขียนไฟล์ฐาน Binary OCR ไม่ได้ {e}"))?;
        crate::app::outfile::replace_often(&part, &self.file)
    }

    pub fn total(&self) -> usize {
        self.images.len() + self.expanded.len()
    }

    /// ภาพในฐานที่ขนาดตรงนี้ ตามลำดับปัจจุบัน · ตาม GetCompareImagesBySize
    #[allow(
        clippy::unwrap_used,
        reason = "ของเดิมก่อนตั้งราวกั้น เก็บทีละจุด BUGS ข้อ 195.4"
    )]
    pub(super) fn by_size(&self, w: i32, h: i32) -> Vec<u32> {
        let mut o = self.order.lock_or_recover();
        if o.by_size.is_none() {
            let mut m: HashMap<(i32, i32), Vec<u32>> = HashMap::new();
            for &i in &o.list {
                let b = &self.images[i as usize];
                m.entry((b.w, b.h)).or_default().push(i);
            }
            o.by_size = Some(m);
        }
        o.by_size
            .as_ref()
            .unwrap()
            .get(&(w, h))
            .cloned()
            .unwrap_or_default()
    }

    /// ภาพที่ตรงพอดีตัวแรกตามลำดับ · ตาม FindExactMatchItem
    pub fn find_exact(&self, bob: &BBmp) -> Option<u32> {
        self.by_size(bob.w, bob.h).into_iter().find(|&i| {
            let b = &self.images[i as usize];
            b.hash == bob.hash && b.colored == bob.colored && allow_equal(b, bob)
        })
    }

    /// อยู่ใน 201 ภาพแรกไหม ไม่อยู่เลื่อนขึ้นหน้าสุด · ตาม MoveToFront ที่ FindBestMatch เรียก
    pub(super) fn hot(&self, i: u32) {
        let mut o = self.order.lock_or_recover();
        let n = o.list.len().min(201);
        if o.list[..n].contains(&i) {
            return;
        }
        if let Some(p) = o.list.iter().position(|x| *x == i) {
            o.list.remove(p);
            o.list.insert(0, i);
            o.by_size = None;
        }
    }

    /// เพิ่มภาพที่สอน · มีอยู่แล้วตอบผิดพลาด · ตาม Add
    pub fn add(&mut self, b: BBmp) -> Result<(), String> {
        if b.expand > 0 {
            if b.expanded.len() as i32 != b.expand - 1 {
                return Err(format!("ภาพขยายจับต้องมีภาพตามมา {} ภาพ", b.expand - 1));
            }
            let dup = self.expanded.iter().any(|e| {
                e.hash == b.hash
                    && e.w == b.w
                    && e.h == b.h
                    && e.colored == b.colored
                    && e.expand == b.expand
                    && e.colors_equal(&b)
                    && e.expanded
                        .iter()
                        .zip(&b.expanded)
                        .all(|(x, y)| x.hash == y.hash && x.colors_equal(y))
            });
            if dup {
                return Err("ภาพนี้มีในฐานแล้ว".into());
            }
            self.expanded.push(b);
        } else {
            if self.images.iter().any(|e| {
                e.hash == b.hash
                    && e.w == b.w
                    && e.h == b.h
                    && e.colored == b.colored
                    && allow_equal(e, &b)
            }) {
                return Err("ภาพนี้มีในฐานแล้ว".into());
            }
            self.images.push(b);
            let mut o = self.order.lock_or_recover();
            o.list.push(self.images.len() as u32 - 1);
            o.by_size = None;
        }
        Ok(())
    }

    /// เอาภาพออก (ตัวเดียวหรือตัวขยายจับ) ตามกุญแจ
    pub fn remove(&mut self, key: &str) {
        if let Some(p) = self.expanded.iter().position(|b| b.key() == key) {
            self.expanded.remove(p);
            return;
        }
        if let Some(p) = self.images.iter().position(|b| b.key() == key) {
            self.images.remove(p);
            self.reset_order();
        }
    }
}

/// ฐานที่มีในโฟลเดอร์ (ไฟล์ .db) · ตาม GetDatabases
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
            p.extension()
                .is_some_and(|x| x.eq_ignore_ascii_case("db"))
                .then(|| p.file_stem().unwrap().to_string_lossy().to_string())
        })
        .collect();
    v.sort();
    v
}
