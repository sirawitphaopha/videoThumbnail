//! ภาพขาวดำของ Binary OCR อ่านเขียน กุญแจ และตัวเดารูปทรง (แบ่งจาก mod.rs BUGS ข้อ 850)

use super::*;

/// MurmurHash3 แบบ 32 บิต ค่าตั้งต้น 144 · ตาม MurMurHash3.Hash
pub fn murmur3(arr: &[u8]) -> u32 {
    const C1: u32 = 0xcc9e2d51;
    const C2: u32 = 0x1b873593;
    let mut h1: u32 = 144;
    let mix = |k: u32| k.wrapping_mul(C1).rotate_left(15).wrapping_mul(C2);
    let n = arr.len() / 4;
    for i in 0..n {
        let k = u32::from_le_bytes([arr[i * 4], arr[i * 4 + 1], arr[i * 4 + 2], arr[i * 4 + 3]]);
        h1 ^= mix(k);
        h1 = h1.rotate_left(13).wrapping_mul(5).wrapping_add(0xe6546b64);
    }
    let tail = &arr[n * 4..];
    let k = match tail.len() {
        3 => tail[0] as u32 | (tail[1] as u32) << 8 | (tail[2] as u32) << 16,
        2 => tail[0] as u32 | (tail[1] as u32) << 8,
        1 => tail[0] as u32,
        _ => 0,
    };
    if !tail.is_empty() {
        h1 ^= mix(k);
    }
    h1 ^= arr.len() as u32;
    h1 ^= h1 >> 16;
    h1 = h1.wrapping_mul(0x85ebca6b);
    h1 ^= h1 >> 13;
    h1 = h1.wrapping_mul(0xc2b2ae35);
    h1 ^ (h1 >> 16)
}

/// ภาพหนึ่งตัวในฐาน หนึ่งไบต์ต่อหนึ่งจุด (1 หมึก 0 พื้น) · ตาม BinaryOcrBitmap
#[derive(Debug, Clone, Default)]
pub struct BBmp {
    pub w: i32,
    pub h: i32,
    pub x: i32,
    pub y: i32,
    pub colored: i32,
    pub hash: u32,
    pub italic: bool,
    pub expand: i32,
    pub text: Option<String>,
    pub colors: Vec<u8>,
    /// ภาพที่ตามมาของตัวขยายจับ (ไม่มีข้อความ)
    pub expanded: Vec<BBmp>,
}

impl BBmp {
    /// จากภาพสองสี จุดที่ความทึบตั้งแต่ 100 เป็นหมึก
    pub fn from_bmp(b: &Bmp) -> Self {
        let (w, h) = (b.width() as i32, b.height() as i32);
        let colors: Vec<u8> = b.pixels().map(|p| (p[3] >= 100) as u8).collect();
        let colored = colors.iter().filter(|c| **c > 0).count() as i32;
        BBmp {
            w,
            h,
            colored,
            hash: murmur3(&colors),
            colors,
            ..Default::default()
        }
    }

    /// กุญแจของภาพที่หน้าต่างประวัติใช้ · ตาม Key
    pub fn key(&self) -> String {
        // จำนวนชิ้นอยู่ในกุญแจด้วย สอนภาพเดียวกันทั้งแบบชิ้นเดียวและหลายชิ้นแล้วลบตัวหนึ่ง ไม่ไปลบอีกตัว (BUGS ข้อ 1534)
        format!(
            "{}|#|{}_{}x{}_{}_{}",
            self.text.as_deref().unwrap_or(""),
            self.hash,
            self.w,
            self.h,
            self.colored,
            self.expand
        )
    }

    /// อ่านหนึ่งภาพ หัว 16 ไบต์ ข้อความ UTF-8 แล้วจุดทีละไบต์ · อ่านไม่ครบคืน None
    pub(super) fn read(buf: &[u8], pos: &mut usize) -> Option<BBmp> {
        let h = buf.get(*pos..*pos + 16)?;
        let be16 = |i: usize| (h[i] as i32) << 8 | h[i + 1] as i32;
        let mut b = BBmp {
            w: be16(0),
            h: be16(2),
            x: be16(4),
            y: be16(6),
            colored: be16(8),
            italic: h[10] & 0x80 != 0,
            expand: (h[10] & 0x7f) as i32,
            hash: u32::from_be_bytes([h[11], h[12], h[13], h[14]]),
            ..Default::default()
        };
        let tl = h[15] as usize;
        *pos += 16;
        if tl > 0 {
            let t = buf.get(*pos..(*pos + tl).min(buf.len()))?;
            b.text = Some(String::from_utf8_lossy(t).to_string());
            *pos += tl;
        }
        let n = (b.w as usize) * (b.h as usize);
        // ไฟล์ฐานเสียบอกขนาดเกินไบต์ที่เหลือในไฟล์ ถือว่าเสีย หยุดอ่าน ไม่จองหน่วยความจำมหึมา (ผู้ช่วยตรวจทาน R10)
        if n > buf.len().saturating_sub(*pos) + 16 {
            return None;
        }
        let end = (*pos + n).min(buf.len());
        b.colors = buf[*pos..end].to_vec();
        b.colors.resize(n, 0);
        *pos = end;
        Some(b)
    }

    pub(super) fn write(&self, out: &mut Vec<u8>) {
        for v in [self.w, self.h, self.x, self.y, self.colored] {
            out.extend_from_slice(&(v as u16).to_be_bytes());
        }
        out.push((self.expand & 0x7f) as u8 + if self.italic { 0x80 } else { 0 });
        out.extend_from_slice(&self.hash.to_be_bytes());
        // ความยาวเก็บหนึ่งไบต์ ข้อความยาวเกิน 255 ไบต์ตัดที่ขอบอักษร · เดิมความยาววนรอบ ภาพหลังจากนั้นเพี้ยนทั้งไฟล์ (ผู้ช่วยตรวจทาน R12)
        match &self.text {
            Some(t) => {
                let t = crate::ocr::short_text(t);
                out.push(t.len() as u8);
                out.extend_from_slice(t.as_bytes());
            }
            None => out.push(0),
        }
        out.extend_from_slice(&self.colors);
    }

    pub fn px(&self, x: i32, y: i32) -> u8 {
        self.colors[(self.w * y + x) as usize]
    }
    pub fn colors_equal(&self, o: &BBmp) -> bool {
        self.colors == o.colors
    }
    pub(super) fn hor_clear(&self) -> Vec<bool> {
        (0..self.h)
            .map(|y| (0..self.w).all(|x| self.px(x, y) == 0))
            .collect()
    }
    pub(super) fn ver_clear(&self) -> Vec<bool> {
        (0..self.w)
            .map(|x| (0..self.h).all(|y| self.px(x, y) == 0))
            .collect()
    }

    // ---- รูปทรงที่เดาได้โดยไม่มีในฐาน (ฐาน Latin)

    pub fn is_period(&self) -> bool {
        if self.expand > 0 || self.y < 20 {
            return false;
        }
        if self.small_dot() {
            return true;
        }
        !(self.w < self.h || self.w < 5 || self.w > 10 || self.h < 3 || self.h > 9)
    }
    pub(super) fn small_dot(&self) -> bool {
        (self.w == 4 && self.h == 5 && self.colored == 20)
            || (self.w == 5 && self.h == 6 && self.colored >= 28)
            || (self.w == 6 && self.h == 7 && self.colored >= 40)
    }
    pub fn is_period_at_top(&self, lowercase_h: i32) -> bool {
        if self.expand > 0 || self.y as f64 > lowercase_h as f64 * 0.7 {
            return false;
        }
        if self.small_dot() {
            return true;
        }
        !(self.w < self.h || self.w < 5 || self.w > 10 || self.h < 3 || self.h > 9)
    }
    pub fn is_comma(&self) -> bool {
        !(self.expand > 0
            || self.y < 20
            || self.h < self.w
            || self.w < 4
            || self.w > 12
            || self.h < 8
            || self.h > 15)
    }
    pub fn is_apostrophe(&self) -> bool {
        if self.expand > 0
            || self.y > 10
            || self.h < self.w - 2
            || self.w < 4
            || self.w > 12
            || self.h < 8
            || self.h > 16
        {
            return false;
        }
        if self.w as f64 * self.h as f64 / self.colored as f64 > 1.2 {
            return false;
        }
        self.h as f64 / self.w as f64 >= 2.0
    }
    /// ตัว i เล็ก และเป็นตัวเอียงไหม · ตาม IsLowercaseI
    pub fn is_lowercase_i(&self) -> (bool, bool) {
        let mut italic = false;
        if self.expand > 0
            || self.y > 20
            || self.h < self.w + 10
            || self.w < 3
            || self.w > 20
            || self.h < 21
            || self.h > 60
        {
            return (false, false);
        }
        if (self.h as f64 / self.w as f64) < 2.2 {
            return (false, false);
        }
        let (w, h) = (self.w, self.h);
        if w > h / 4 {
            if self.px(1, 1) == 0
                && self.px(2, 2) == 0
                && self.px(w - 1, h - 1) == 0
                && self.px(w - 2, h - 2) == 0
            {
                italic = true;
            }
            if h > 40 && (self.px(3, 3) == 1 || self.px(w - 3, h - 3) == 1) {
                italic = false;
            }
        }
        let t = self.hor_clear();
        if t[0] || t[1] {
            return (false, italic);
        }
        if (0..h / 2).any(|i| t[(h - i - 1) as usize]) {
            return (false, italic);
        }
        let top = h / 7;
        ((0..6).any(|i| t[(top + i) as usize]), italic)
    }
    /// ตัว j เล็กตัวตรง · ตาม IsLowercaseJ
    pub fn is_lowercase_j(&self) -> bool {
        let (w, h) = (self.w, self.h);
        if self.expand > 0
            || self.y > 20
            || h < w * 2
            || !(5..=25).contains(&w)
            || !(21..=70).contains(&h)
        {
            return false;
        }
        let t = self.hor_clear();
        if t[0] || t[1] {
            return false;
        }
        if (0..h / 2).any(|i| t[(h - i - 1) as usize]) {
            return false;
        }
        let mut top = h / 7;
        for i in 0..6 {
            if t[(top + i) as usize] {
                top += i;
                let free = (0..w).take_while(|&x| self.px(x, h / 2) == 0).count() as i32;
                if free < 3 || free as f64 > w as f64 * 0.67 {
                    return false;
                }
                let mut y = top;
                while (y as f64) < h as f64 * 0.67 {
                    if (0..free).any(|x| self.px(x, y) != 0) {
                        return false;
                    }
                    y += 1;
                }
                return true;
            }
        }
        false
    }
    pub fn is_colon(&self) -> bool {
        let (w, h) = (self.w, self.h);
        if self.expand > 0
            || self.y < 5
            || self.y > 45
            || w > h / 2
            || !(3..=18).contains(&w)
            || !(14..=45).contains(&h)
        {
            return false;
        }
        if self.colored * 2 > w * h {
            return false;
        }
        let t = self.hor_clear();
        if t[0] || t[1] || t[2] || t[(h - 1) as usize] || t[(h - 2) as usize] || t[(h - 3) as usize]
        {
            return false;
        }
        let (start, end) = (h / 4 + 1, h / 4 * 3 - 1);
        (start..end).all(|y| t[y as usize])
    }
    pub fn is_dash(&self) -> bool {
        let (w, h) = (self.w, self.h);
        if self.expand > 0
            || self.y < 13
            || h as f64 * 2.3 > w as f64
            || !(10..=25).contains(&w)
            || !(3..=7).contains(&h)
        {
            return false;
        }
        if self.colored + 7 < w * h {
            return false;
        }
        !self.hor_clear().iter().any(|c| *c) && !self.ver_clear().iter().any(|c| *c)
    }
    pub fn is_exclamation(&self) -> bool {
        let (w, h) = (self.w, self.h);
        if self.expand > 0
            || self.y > 20
            || h < w + 10
            || !(3..=17).contains(&w)
            || !(21..=50).contains(&h)
        {
            return false;
        }
        if (h as f64 / w as f64) < 2.3 {
            return false;
        }
        let t = self.hor_clear();
        if t[(h - 1) as usize] || t[(h - 2) as usize] {
            return false;
        }
        if (0..h / 2).any(|i| t[i as usize]) {
            return false;
        }
        let bottom = h - h / 7;
        (0..6).any(|i| t[(bottom - i) as usize])
    }
    pub fn is_lowercase_l(&self) -> bool {
        let (w, h) = (self.w, self.h);
        if self.expand > 0
            || self.y > 20
            || h < w + 10
            || !(4..=17).contains(&w)
            || !(21..=50).contains(&h)
        {
            return false;
        }
        !self.hor_clear().iter().any(|c| *c)
    }
    pub(super) fn round_corners_clear(&self) -> bool {
        let (w, h) = (self.w, self.h);
        self.px(1, 1) == 0
            && self.px(1, h - 1) == 0
            && self.px(w - 1, 0) == 0
            && self.px(w - 2, h - 2) == 0
    }
    pub fn is_c(&self) -> bool {
        let (w, h) = (self.w, self.h);
        if self.expand > 0
            || self.y > 20
            || h < w + 1
            || !(12..=49).contains(&w)
            || !(15..=55).contains(&h)
        {
            return false;
        }
        if !self.round_corners_clear()
            || self.hor_clear().iter().any(|c| *c)
            || self.ver_clear().iter().any(|c| *c)
        {
            return false;
        }
        // halfHeightM1 = halfHeight-- ใน C# ได้ค่าเดิม แล้ว halfHeight ลดลงหนึ่ง
        let (hw, hm1, hh) = (w / 2 - 1, h / 2, h / 2 - 1);
        (hw..w).all(|x| self.px(x, hh) == 0 && self.px(x, hm1) == 0)
    }
    pub fn is_o(&self) -> bool {
        let (w, h) = (self.w, self.h);
        if self.expand > 0
            || self.y > 20
            || (h - w).abs() > (h as f64 / 6.0).round_ties_even() as i32
            || !(12..=49).contains(&w)
            || !(15..=55).contains(&h)
        {
            return false;
        }
        if !self.round_corners_clear()
            || self.hor_clear().iter().any(|c| *c)
            || self.ver_clear().iter().any(|c| *c)
        {
            return false;
        }
        let (hw, hh, rl) = (w / 2 - 1, h / 2, w / 6);
        (hw - rl..hw + rl)
            .all(|x| self.px(x, hh - 1) == 0 && self.px(x, hh) == 0 && self.px(x, hh + 1) == 0)
    }
}
