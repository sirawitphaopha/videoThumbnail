//! จุด เส้น ตัวอักษรในฐาน และชิ้นภาพของ nOCR (แบ่งจาก mod.rs BUGS ข้อ 850)

use super::*;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct Pt {
    pub x: i32,
    pub y: i32,
}

/// เส้นหนึ่งเส้นของตัวอักษร
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct NLine {
    pub start: Pt,
    pub end: Pt,
}

pub(super) fn round_away(v: f64) -> i32 {
    if v >= 0.0 {
        (v + 0.5).floor() as i32
    } else {
        -((-v + 0.5).floor() as i32)
    }
}

impl NLine {
    pub fn new(sx: i32, sy: i32, ex: i32, ey: i32) -> Self {
        NLine {
            start: Pt { x: sx, y: sy },
            end: Pt { x: ex, y: ey },
        }
    }
    pub fn is_empty(&self) -> bool {
        self.start == self.end
    }

    /// จุดทุกจุดบนเส้น · ด้านที่ยาวกว่าเดินทีละหนึ่ง อีกด้านปัดแบบห่างจากศูนย์ · ตาม GetPoints กับ LinePointWalker
    pub fn points_of(start: Pt, end: Pt) -> Vec<Pt> {
        let (dx, dy) = (end.x - start.x, end.y - start.y);
        let mut out = vec![];
        if dx.abs() > dy.abs() {
            let (x1, y1, x2, y2) = if dx > 0 {
                (start.x, start.y, end.x, end.y)
            } else {
                (end.x, end.y, start.x, start.y)
            };
            let f = (y2 - y1) as f64 / (x2 - x1) as f64;
            for i in x1..=x2 {
                out.push(Pt {
                    x: i,
                    y: round_away(y1 as f64 + f * (i - x1) as f64),
                });
            }
        } else {
            let (x1, y1, x2, y2) = if dy > 0 {
                (start.x, start.y, end.x, end.y)
            } else {
                (end.x, end.y, start.x, start.y)
            };
            // เส้นที่เหลือจุดเดียว (มักเกิดตอนย่อเส้นสั้นลงภาพเล็ก) Subtitle Edit หาร 0 ด้วย 0 ได้ NaN แล้ว .NET 9 ขึ้นไปแปลง NaN เป็นจำนวนเต็มได้ 0
            // จุดที่ตรวจจึงอยู่คอลัมน์ 0 ไม่ใช่จุดเดิม · ทำตามเพื่อให้ผลเท่า SeConv (พิสูจน์กับซับ ACCA 16 พ.ย. 2569 ' ในตัวเอียงเคยเป็น #)
            if y2 == y1 {
                out.push(Pt { x: 0, y: y1 });
                return out;
            }
            let f = (x2 - x1) as f64 / (y2 - y1) as f64;
            for i in y1..=y2 {
                out.push(Pt {
                    x: round_away(x1 as f64 + f * (i - y1) as f64),
                    y: i,
                });
            }
        }
        out
    }
    pub fn points(&self) -> Vec<Pt> {
        Self::points_of(self.start, self.end)
    }

    pub fn scaled_start(&self, c: &NChar, w: i32, h: i32) -> Pt {
        Pt {
            x: round_away(self.start.x as f64 * w as f64 / c.width as f64),
            y: round_away(self.start.y as f64 * h as f64 / c.height as f64),
        }
    }
    pub fn scaled_end(&self, c: &NChar, w: i32, h: i32) -> Pt {
        Pt {
            x: round_away(self.end.x as f64 * w as f64 / c.width as f64),
            y: round_away(self.end.y as f64 * h as f64 / c.height as f64),
        }
    }
    pub fn scaled_points(&self, c: &NChar, w: i32, h: i32) -> Vec<Pt> {
        Self::points_of(self.scaled_start(c, w, h), self.scaled_end(c, w, h))
    }
}

/// ตัวอักษรหนึ่งตัวในฐาน · expand_count มากกว่า 0 คือตัวที่ประกอบจากหลายชิ้นในภาพ
#[derive(Debug, Clone, PartialEq, Default)]
pub struct NChar {
    pub text: String,
    pub width: i32,
    pub height: i32,
    pub margin_top: i32,
    pub italic: bool,
    pub fg: Vec<NLine>,
    pub bg: Vec<NLine>,
    pub expand_count: i32,
}

impl NChar {
    pub fn named(text: &str) -> Self {
        NChar {
            text: text.into(),
            ..Default::default()
        }
    }
    /// ความสูงเป็นร้อยละของความกว้าง ใช้กรองสัดส่วนก่อนเทียบจุด
    pub fn h2w(&self) -> f64 {
        self.height as f64 * 100.0 / self.width as f64
    }
    /// ตัวที่หน้าตาคล้ายกันมาก (O o 0 ' - : ") ได้งบจุดผิดของตัวเอง
    pub fn is_sensitive(&self) -> bool {
        matches!(self.text.as_str(), "O" | "o" | "0" | "'" | "-" | ":" | "\"")
    }
    /// สำเนาแบบ NOcrChar(NOcrChar old) ไม่คัด expand_count
    pub fn copy(&self) -> Self {
        NChar {
            expand_count: 0,
            ..self.clone()
        }
    }

    /// อ่านหนึ่งตัวจากไฟล์ที่ตำแหน่ง pos · คืน None เมื่อจบไฟล์หรือข้อมูลเสีย · ตาม NOcrChar(ref position, file, isVersion2)
    pub fn read(pos: &mut usize, f: &[u8], v2: bool) -> Option<NChar> {
        let b = |p: &mut usize| -> Option<i32> {
            let v = *f.get(*p)? as i32;
            *p += 1;
            Some(v)
        };
        let w16 = |p: &mut usize| -> Option<i32> {
            let hi = b(p)?;
            let lo = b(p)?;
            Some(hi << 8 | lo)
        };
        let mut c = NChar::default();
        let short;
        if v2 {
            if *pos + 4 >= f.len() {
                return None;
            }
            short = f[*pos] & 0b0001_0000 > 0;
            c.italic = f[*pos] & 0b0010_0000 > 0;
            if short {
                c.expand_count = b(pos)? & 0b1111;
                c.width = b(pos)?;
                c.height = b(pos)?;
                c.margin_top = b(pos)?;
            } else {
                *pos += 1;
                c.expand_count = b(pos)?;
                c.width = w16(pos)?;
                c.height = w16(pos)?;
                c.margin_top = w16(pos)?;
            }
        } else {
            if *pos + 9 > f.len() {
                return None;
            }
            short = false;
            c.width = w16(pos)?;
            c.height = w16(pos)?;
            c.margin_top = w16(pos)?;
            c.italic = b(pos)? != 0;
            c.expand_count = b(pos)?;
        }
        let len = b(pos)? as usize;
        if len > 0 {
            c.text = String::from_utf8_lossy(f.get(*pos..*pos + len)?).to_string();
            *pos += len;
        }
        let lines = |p: &mut usize| -> Option<Vec<NLine>> {
            let n = if short { b(p)? } else { w16(p)? };
            let mut v = Vec::with_capacity(n as usize);
            for _ in 0..n {
                v.push(if short {
                    NLine::new(b(p)?, b(p)?, b(p)?, b(p)?)
                } else {
                    NLine::new(w16(p)?, w16(p)?, w16(p)?, w16(p)?)
                });
            }
            Some(v)
        };
        c.fg = lines(pos)?;
        c.bg = lines(pos)?;
        Some(c)
    }

    /// ตัวที่ใช้ได้ ขนาดไม่เกินจอ 1080p และข้อความไม่มี \0 · ตาม NOcrChar.cs ของ Subtitle Edit
    pub fn is_valid(&self) -> bool {
        self.width > 0
            && self.height > 0
            && self.width <= 1920
            && self.height <= 1080
            && !self.text.contains('\0')
    }

    pub(super) fn all_byte(&self) -> bool {
        let ok = |l: &[NLine]| {
            l.len() <= 255
                && l.iter().all(|p| {
                    [p.start.x, p.start.y, p.end.x, p.end.y]
                        .iter()
                        .all(|v| (0..=255).contains(v))
                })
        };
        self.width <= 255
            && self.height <= 255
            && self.margin_top <= 255
            && self.expand_count < 16
            && ok(&self.fg)
            && ok(&self.bg)
    }

    /// เขียนตัวอักษรลงไฟล์ · ค่าทุกค่าไม่เกินหนึ่งไบต์ใช้แบบสั้น ไม่งั้นแบบสองไบต์ · ตาม Save
    pub fn write(&self, out: &mut Vec<u8>) {
        let text = self.text.as_bytes();
        let tlen = text.len().min(255);
        if self.all_byte() {
            out.push(
                0b0001_0000
                    | if self.italic { 0b0010_0000 } else { 0 }
                    | (self.expand_count.max(0) as u8),
            );
            out.extend([
                self.width as u8,
                self.height as u8,
                self.margin_top as u8,
                tlen as u8,
            ]);
            out.extend(&text[..tlen]);
            for l in [&self.fg, &self.bg] {
                out.push(l.len() as u8);
                for p in l.iter() {
                    out.extend([
                        p.start.x as u8,
                        p.start.y as u8,
                        p.end.x as u8,
                        p.end.y as u8,
                    ]);
                }
            }
        } else {
            let w16 = |o: &mut Vec<u8>, v: i32| {
                o.extend([((v as u32 >> 8) & 0xFF) as u8, (v as u32 & 0xFF) as u8])
            };
            out.push(if self.italic { 0b0010_0000 } else { 0 });
            out.push(self.expand_count as u8);
            w16(out, self.width);
            w16(out, self.height);
            w16(out, self.margin_top);
            out.push(tlen as u8);
            out.extend(&text[..tlen]);
            for l in [&self.fg, &self.bg] {
                w16(out, l.len() as i32);
                for p in l.iter() {
                    w16(out, p.start.x);
                    w16(out, p.start.y);
                    w16(out, p.end.x);
                    w16(out, p.end.y);
                }
            }
        }
    }
}

/// ชิ้นในภาพที่ตัวแยกตัวอักษรตัดออกมา หรือเครื่องหมายพิเศษ (ขึ้นบรรทัดใหม่ เว้นวรรค) · ตาม ImageSplitterItem2
#[derive(Debug, Clone, Default)]
pub struct Piece {
    pub x: i32,
    pub y: i32,
    pub parent_y: i32,
    pub top: i32,
    pub space_pixels: i32,
    pub bmp: Option<Bmp>,
    pub special: Option<String>,
    pub could_be_space_before: bool,
    /// เส้นฐานของบรรทัดในพิกัดเดียวกับ top · ไม่รู้เป็น None
    pub baseline: Option<i32>,
}

impl Piece {
    pub fn glyph(x: i32, y: i32, bmp: Bmp) -> Self {
        Piece {
            x,
            y,
            bmp: Some(bmp),
            ..Default::default()
        }
    }
    pub fn special(s: &str) -> Self {
        Piece {
            special: Some(s.into()),
            ..Default::default()
        }
    }
    pub fn is_newline(&self) -> bool {
        self.special.as_deref() == Some("\n")
    }
    /// ความสูงเหนือเส้นฐาน ไม่รู้เส้นฐานใช้ความสูงทั้งชิ้น
    pub fn height_above_baseline(&self) -> i32 {
        match (&self.baseline, &self.bmp) {
            (Some(b), Some(m)) => (m.height() as i32).min(b - self.top),
            (_, Some(m)) => m.height() as i32,
            _ => 0,
        }
    }
}
