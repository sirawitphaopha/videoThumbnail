//! ตัดสินว่าช่องว่างระหว่างตัวอักษรเป็นเว้นวรรคไหม (แบ่งจาก mod.rs BUGS ข้อ 850)

use super::*;

pub(super) const SPLIT_PIXELS_ARE_SPACE: i32 = 1;

pub(super) const DEFAULT_RELATIVE_THRESHOLD: f64 = 0.22;

pub(super) const MIN_JUMP_RATIO: f64 = 1.5;

pub(super) const MIN_JUMP_SIZE: f64 = 0.08;

pub(super) const MIN_SPACE: f64 = 0.18;

pub(super) const MAX_LETTER_GAP: f64 = 0.5;

pub(super) const MAX_HISTORY: usize = 100;

pub(super) const BODY_GAP_WEIGHT: f64 = 0.25;

pub(super) const WIDE_BODY_GAP_WEIGHT: f64 = 0.5;

pub(super) const WIDE_BOX_GAP_SHARE: f64 = 0.6;

pub(super) const MIN_OVERHANG_SHARE: f64 = 0.1;

/// ตัดสินว่าช่องไหนเป็นเว้นวรรคจริง เทียบกับความสูงของตัวอักษร ไม่ใช้จำนวนจุดตายตัว
/// ซับ DVD เว้นคำราว 7–9 จุด ส่วนซับ Blu-ray ตัวใหญ่ห่างตัวช่องระหว่างตัวอักษรก็ 12 จุดแล้ว · วัดจากซับจริง ช่องระหว่างตัวไม่เกินราว 0.19 ของความสูงบรรทัด
/// เว้นคำเริ่มราว 0.22 จึงหาเกณฑ์ทีละภาพจากช่วงกระโดดที่ใหญ่ที่สุดของช่องที่เรียงแล้ว ภาพคำเดียวใช้ค่ากลางของภาพก่อน ๆ · ตาม NOcrSpaceDetector
#[derive(Default)]
pub struct SpaceDetector {
    pub(super) history: Mutex<Vec<f64>>,
}

impl SpaceDetector {
    /// เอาชิ้นเว้นวรรคที่เป็นแค่ช่องระหว่างตัวอักษรออก · คืนรายการใหม่กับเกณฑ์เป็นจุดของบรรทัดแรก (ไม่มีบรรทัดได้ 12) · ตาม RemoveFalseSpaces
    pub fn remove_false_spaces(&self, letters: Vec<Piece>) -> (Vec<Piece>, i32) {
        let lines = get_lines(&letters);
        let rel = self.find_relative_threshold(&letters, &lines);
        let mut keep = vec![false; letters.len()];
        let mut px = -1;
        for &(start, end, height) in &lines {
            let threshold = 2.max(round_away(height as f64 * rel));
            if px < 0 && height > 0 {
                px = threshold;
            }
            let gaps = effective_gaps(&letters, start, end, height, threshold);
            for i in start..end {
                keep[i] = !(is_space(&letters[i]) && gaps[i - start] < threshold as f64);
            }
            if end < letters.len() {
                keep[end] = true;
            }
        }
        if px < 0 {
            px = 12;
        }
        (
            letters
                .into_iter()
                .zip(keep)
                .filter(|(_, k)| *k)
                .map(|(p, _)| p)
                .collect(),
            px,
        )
    }

    pub(super) fn find_relative_threshold(
        &self,
        letters: &[Piece],
        lines: &[(usize, usize, i32)],
    ) -> f64 {
        let mut gaps = vec![];
        for &(start, end, height) in lines {
            if height <= 0 {
                continue;
            }
            for p in &letters[start..end] {
                if is_space(p) {
                    gaps.push(p.space_pixels as f64 / height as f64);
                }
            }
        }
        gaps.sort_by(|a, b| a.total_cmp(b));
        let (mut best_ratio, mut best) = (0.0, -1.0);
        for w in gaps.windows(2) {
            let (low, high) = (w[0], w[1]);
            if high < MIN_SPACE || low > MAX_LETTER_GAP || high - low < MIN_JUMP_SIZE {
                continue;
            }
            let ratio = high / low.max(0.02);
            if ratio > best_ratio {
                best_ratio = ratio;
                best = (low + high) / 2.0;
            }
        }
        let mut h = self.history.lock_or_recover();
        if best_ratio >= MIN_JUMP_RATIO {
            if h.len() >= MAX_HISTORY {
                h.remove(0);
            }
            h.push(best);
            return best;
        }
        if !h.is_empty() {
            let mut s = h.clone();
            s.sort_by(|a, b| a.total_cmp(b));
            return s[s.len() / 2];
        }
        DEFAULT_RELATIVE_THRESHOLD
    }
}

/// ช่วงชิ้นของแต่ละบรรทัด (ไม่รวมชิ้นขึ้นบรรทัดใหม่) กับความสูงหมึกของบรรทัด · ตาม GetLines
pub(super) fn get_lines(letters: &[Piece]) -> Vec<(usize, usize, i32)> {
    let mut lines = vec![];
    let mut start = 0;
    loop {
        let (mut end, mut top, mut bottom) = (start, i32::MAX, i32::MIN);
        while end < letters.len() && !letters[end].is_newline() {
            if let Some(b) = &letters[end].bmp {
                top = top.min(letters[end].top);
                bottom = bottom.max(letters[end].top + b.height() as i32);
            }
            end += 1;
        }
        lines.push((start, end, if bottom > top { bottom - top } else { 0 }));
        if end >= letters.len() {
            break;
        }
        start = end + 1;
    }
    lines
}

/// ความกว้างช่องของบรรทัดหนึ่ง บวกส่วนหนึ่งของที่ว่างระหว่างเนื้อตัวอักษรสองข้าง · หาง y j ขอ f คาน T ยื่นเข้าไปในช่อง กรอบจึงบอกช่องแคบกว่าจริง
/// นับหนึ่งในสี่ ตัวที่จิกกันในคำ (To Ty) จึงยังเป็นช่องระหว่างตัว · กรอบห่างเกินครึ่งเกณฑ์แล้วและมีตัวยื่นจริง นับครึ่ง · ตาม GetEffectiveGaps
#[allow(
    clippy::unwrap_used,
    reason = "ของเดิมก่อนตั้งราวกั้น เก็บทีละจุด BUGS ข้อ 195.4"
)]
pub(super) fn effective_gaps(
    letters: &[Piece],
    start: usize,
    end: usize,
    height: i32,
    threshold: i32,
) -> Vec<f64> {
    let mut gaps = vec![0.0; end - start];
    for i in start..end {
        let item = &letters[i];
        if !is_space(item) {
            continue;
        }
        gaps[i - start] = item.space_pixels as f64;
        let mut before = i as i64 - 1;
        while before >= start as i64 && letters[before as usize].bmp.is_none() {
            before -= 1;
        }
        let mut after = i + 1;
        while after < end && letters[after].bmp.is_none() {
            after += 1;
        }
        if before < start as i64 || after >= end {
            continue;
        }
        let (l, r) = (&letters[before as usize], &letters[after]);
        let (lb, rb) = (l.bmp.as_ref().unwrap(), r.bmp.as_ref().unwrap());
        if !letter_sized(lb, height) || !letter_sized(rb, height) {
            continue;
        }
        let body = body_gap(l, r);
        if body > item.space_pixels {
            let mut w = BODY_GAP_WEIGHT;
            if item.space_pixels as f64 >= threshold as f64 * WIDE_BOX_GAP_SHARE
                && (right_overhang(lb) + left_overhang(rb)) as f64
                    >= 2f64.max(height as f64 * MIN_OVERHANG_SHARE)
            {
                w = WIDE_BODY_GAP_WEIGHT;
            }
            gaps[i - start] = item.space_pixels as f64 + w * (body - item.space_pixels) as f64;
        }
    }
    gaps
}

/// กรอบยื่นขวาเลยหมึกในครึ่งล่างเท่าไร (แขน f r t คาน T ปากบนของ V W) · ตาม RightOverhang
pub(super) fn right_overhang(b: &Bmp) -> i32 {
    let (w, h) = (b.width() as i32, b.height() as i32);
    let mut right = -1;
    for y in h / 2..h {
        let mut x = w - 1;
        while x > right {
            if alpha(b, x, y) > 150 {
                right = x;
                break;
            }
            x -= 1;
        }
    }
    if right < 0 { 0 } else { w - 1 - right }
}

/// กรอบยื่นซ้ายเลยหมึกในครึ่งบนเท่าไร (ขอของ j J ใต้ก้าน) · ตาม LeftOverhang
pub(super) fn left_overhang(b: &Bmp) -> i32 {
    let (w, h) = (b.width() as i32, b.height() as i32);
    let mut left = i32::MAX;
    for y in 0..h / 2 {
        let mut x = 0;
        while x < left && x < w {
            if alpha(b, x, y) > 150 {
                left = x;
                break;
            }
            x += 1;
        }
    }
    if left == i32::MAX { 0 } else { left }
}

/// สูงอย่างน้อย 45% ของบรรทัดและมีหมึกอย่างน้อยสามในสี่ของแถว · ตาม IsLetterSized
pub(super) fn letter_sized(b: &Bmp, line_h: i32) -> bool {
    let h = b.height() as i32;
    if h * 100 < line_h * 45 {
        return false;
    }
    let ink = (0..h)
        .filter(|&y| (0..b.width() as i32).any(|x| alpha(b, x, y) > 150))
        .count() as i32;
    ink * 4 >= h * 3
}

/// ระยะแนวนอนที่ใกล้ที่สุดระหว่างหมึกของสองชิ้นในแถวที่มีหมึกทั้งคู่ ไม่มีแถวร่วมได้ −1 · ตาม BodyGap
#[allow(
    clippy::unwrap_used,
    reason = "ของเดิมก่อนตั้งราวกั้น เก็บทีละจุด BUGS ข้อ 195.4"
)]
pub(super) fn body_gap(l: &Piece, r: &Piece) -> i32 {
    let (a, b) = (l.bmp.as_ref().unwrap(), r.bmp.as_ref().unwrap());
    let top = l.top.max(r.top);
    let bottom = (l.top + a.height() as i32).min(r.top + b.height() as i32);
    let mut best = i32::MAX;
    for y in top..bottom {
        let edge = (0..a.width() as i32)
            .rev()
            .find(|&x| alpha(a, x, y - l.top) > 150)
            .map(|x| l.x + x);
        let Some(edge) = edge else { continue };
        if let Some(x) = (0..b.width() as i32).find(|&x| alpha(b, x, y - r.top) > 150) {
            best = best.min(r.x + x - edge - 1);
        }
    }
    if best == i32::MAX { -1 } else { best }
}

/// เอาเว้นวรรคในตัวเลขออก · เลข 1 ผอมเหลือที่ว่างสองข้าง ช่องข้าง 1 จึงเกินเกณฑ์ทั้งที่ตัวเลขอื่นในจำนวนเดียวกันไม่เกิน ("1 5" "1 940")
/// ระหว่างตัวเลขสองตัว และจาก 1 ตัวตรงไปจุด จุลภาค ทวิภาค ยอมถึงสองเท่าของเกณฑ์ · จาก 1 ไปอย่างอื่นยอมเกินนิดเดียว · ตาม RemoveFalseSpacesInNumbers
pub fn remove_false_spaces_in_numbers(hits: &mut Vec<Hit>, list: &[Piece], px: i32) {
    let mut del = vec![];
    for i in 0..hits.len().saturating_sub(1) {
        let m = &hits[i];
        if !m.text.chars().last().is_some_and(is_digit) {
            continue;
        }
        let Some(space) = hits[i + 1].piece.and_then(|k| list.get(k)) else {
            continue;
        };
        if !is_space(space) {
            continue;
        }
        let ends_one = m.text.ends_with('1');
        let next = hits
            .get(i + 2)
            .and_then(|h| h.text.chars().next())
            .unwrap_or('\0');
        let limit = if is_digit(next) && (ends_one || next == '1') {
            px * 2
        } else if m.italic || !ends_one {
            continue;
        } else if matches!(next, '.' | ',' | ':') {
            px * 2
        } else {
            px + 1.max(round_away(px as f64 * 0.3))
        };
        if space.space_pixels < limit {
            del.push(i + 1);
        }
    }
    for k in del.into_iter().rev() {
        hits.remove(k);
    }
}
