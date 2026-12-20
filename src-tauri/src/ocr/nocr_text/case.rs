//! แก้ตัวพิมพ์ใหญ่เล็กจากความสูงของบรรทัด (แบ่งจาก mod.rs BUGS ข้อ 850)

use super::*;

/// ซีริลลิกที่ตัวเล็กเป็นตัวใหญ่ย่อส่วนในฟอนต์ซับทั่วไป คู่ตัวเล็กกับตัวใหญ่ · ตาม NOcrCaseFixer.CyrillicCaseTwins
pub const CYRILLIC_CASE_TWINS: &str =
    "вВгГдДжЖзЗиИкКлЛмМнНоОпПсСтТуУхХцЦчЧшШщЩъЪыЫьЬэЭюЮяЯєЄѕЅљЉњЊџЏ";

pub(super) const UPPER_LIKE_LOWER: &[&str] = &["V", "W", "U", "S", "Z", "O", "X", "Ø", "C"];

pub(super) const LOWER_LIKE_UPPER: &[&str] = &["v", "w", "u", "s", "z", "o", "x", "ø", "c"];

pub(super) const UPPER_ACCENT: &[&str] = &[
    "Č", "Š", "Ž", "Ś", "Ż", "Ö", "Ü", "Ú", "Ï", "Í", "Ç", "Ì", "Ò", "Ù", "Ó", "Й",
];

pub(super) const LOWER_ACCENT: &[&str] = &[
    "č", "š", "ž", "ś", "ż", "ö", "ü", "ú", "ï", "í", "ç", "ì", "ò", "ù", "ó", "й",
];

/// แก้ตัวพิมพ์ใหญ่เล็กของตัวที่หน้าตาเหมือนกันทั้งสองแบบ (ไม่รวม I กับ l) จากความสูงเทียบตัวอ้างอิงที่เห็นมาแล้วในงานเดียวกัน · ตาม NOcrCaseFixer
#[derive(Default)]
pub struct CaseFixer {
    pub(super) lo_total: i64,
    pub(super) lo_n: i32,
    pub(super) up_total: i64,
    pub(super) up_n: i32,
    pub(super) x_total: i64,
    pub(super) x_n: i32,
    pub(super) cap_total: i64,
    pub(super) cap_n: i32,
}

impl CaseFixer {
    pub fn fix(&mut self, item: &Piece, r: &Hit) -> String {
        let Some(bmp) = &item.bmp else {
            return r.text.clone();
        };
        let h = bmp.height() as i64;
        let t = r.text.as_str();
        // p กับ P หน้าตาเดียวกัน มีแต่ p ที่ห้อยใต้เส้นฐาน
        if matches!(t, "p" | "P")
            && let Some(base) = item.baseline
        {
            let descent = item.top + h as i32 - base;
            return if descent > 2.max(base / 10) {
                "p".into()
            } else {
                "P".into()
            };
        }
        let lower_ref = matches!(t, "e" | "a" | "d" | "t" | "а" | "е");
        let upper_ref = matches!(t, "E" | "H" | "R" | "D" | "T" | "M" | "Б" | "Е" | "Р" | "А");
        if lower_ref {
            self.lo_n += 1;
            self.lo_total += h;
            if self.up_n < 3 {
                self.up_n += 1;
                self.up_total += h + 10;
            }
        }
        if upper_ref {
            self.up_n += 1;
            self.up_total += h;
            if self.lo_n < 3 && h > 20 {
                self.lo_n += 1;
                self.lo_total += h - 10;
            }
        }
        if matches!(t, "e" | "a" | "а" | "е") {
            self.x_total += item.height_above_baseline() as i64;
            self.x_n += 1;
        } else if upper_ref {
            self.cap_total += item.height_above_baseline() as i64;
            self.cap_n += 1;
        }

        if !t.is_empty()
            && t.chars().all(|c| CYRILLIC_CASE_TWINS.contains(c))
            && (t.chars().all(char::is_lowercase) || t.chars().all(char::is_uppercase))
        {
            return self.cyrillic(item, r);
        }
        if self.lo_n <= 2 || self.up_n <= 2 {
            return r.text.clone();
        }
        let (avg_lo, avg_up) = (
            self.lo_total / self.lo_n as i64,
            self.up_total / self.up_n as i64,
        );
        if UPPER_LIKE_LOWER.contains(&t) {
            return if (avg_lo - h).abs() < (avg_up - h).abs() {
                t.to_lowercase()
            } else {
                r.text.clone()
            };
        }
        if LOWER_LIKE_UPPER.contains(&t) {
            return if (avg_lo - h).abs() > (avg_up - h).abs() {
                t.to_uppercase()
            } else {
                r.text.clone()
            };
        }
        let accent_up = UPPER_ACCENT.contains(&t);
        let accent_lo = LOWER_ACCENT.contains(&t);
        if (accent_up || accent_lo)
            && let Some(s) = self.accent_from_baseline(item, t)
        {
            return s;
        }
        let avg_up_f = self.up_total as f64 / self.up_n as f64;
        if accent_up {
            return if (h as f64) < avg_up_f + 3.0 {
                t.to_lowercase()
            } else {
                r.text.clone()
            };
        }
        if accent_lo && h as f64 > avg_up_f + 4.0 {
            return t.to_uppercase();
        }
        r.text.clone()
    }

    /// สระบนตัวใหญ่สูงเลยความสูงตัวใหญ่ไปมาก สระบนตัวเล็กสูงราวตัวใหญ่ · เครื่องหมายใต้ตัว (เซดิลลา) ดูตัวเนื้อว่าใกล้ความสูงตัวเล็กหรือตัวใหญ่ · ตาม FixAccentedCaseFromBaseline
    pub(super) fn accent_from_baseline(&self, item: &Piece, t: &str) -> Option<String> {
        if self.cap_n <= 2 || self.x_n <= 2 || item.baseline.is_none() {
            return None;
        }
        let cap = self.cap_total as f64 / self.cap_n as f64;
        let x = self.x_total as f64 / self.x_n as f64;
        let h = item.height_above_baseline() as f64;
        let below = matches!(t, "Ç" | "ç");
        let upper = if below {
            (h - cap).abs() < (h - x).abs()
        } else {
            h > cap * 1.18
        };
        Some(if upper {
            t.to_uppercase()
        } else {
            t.to_lowercase()
        })
    }

    /// ซีริลลิกคู่แฝด เลือกตัวเล็กหรือใหญ่จากความสูงเหนือเส้นฐานเทียบตัวอ้างอิง · ตัวเล็กที่สอนไว้สูงเท่าตัวใหญ่ (д แบบ ∂) คงตัวเล็ก · ตาม FixCyrillicCase
    pub(super) fn cyrillic(&self, item: &Piece, r: &Hit) -> String {
        let t = &r.text;
        if self.x_n <= 2
            || self.cap_n <= 2
            || (t.chars().next().is_some_and(char::is_lowercase) && r.margin_top * 10 <= r.height)
        {
            return t.clone();
        }
        let x = self.x_total as f64 / self.x_n as f64;
        let cap = self.cap_total as f64 / self.cap_n as f64;
        let h = item.height_above_baseline() as f64;
        if (h - x).abs() < (h - cap).abs() {
            t.to_lowercase()
        } else {
            t.to_uppercase()
        }
    }
}
