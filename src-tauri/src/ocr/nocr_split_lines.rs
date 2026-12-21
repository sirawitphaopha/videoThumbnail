//! แบ่งภาพซับเป็นบรรทัด ตัดแถวใสบนล่าง แบ่งตามแถวใส เส้นตัดที่ไต่อ้อมหมึก และแบบเข้มเมื่อตัวห้อยแตะบรรทัดล่าง · ตาม Subtitle Edit
//! แยกจาก nocr_split.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R2 (BUGS ข้อ 977.2) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด
use super::*;

/// ความสูงส่วนที่ไม่ใส (ตัดแถวใสบนกับล่าง) · ตาม GetNonTransparentHeight
pub fn non_clear_height(b: &Bmp) -> i32 {
    let h = b.height() as i32;
    let (mut start, mut bottom) = (0, 0);
    for y in 0..h {
        let c = row_clear(b, y, 0);
        if start == y && c {
            start += 1;
            continue;
        }
        if c {
            bottom += 1;
        } else {
            bottom = 0;
        }
    }
    h - start - bottom
}

/// ตัดแถวใสด้านบน (alpha ไม่เกิน 10) คืนจำนวนแถวที่ตัด · ตาม CropTopTransparent(0)
fn crop_top_clear(b: &mut Bmp) -> i32 {
    let h = b.height() as i32;
    let Some(top) = (0..h).find(|y| !row_clear(b, *y, 10)) else {
        return 0;
    };
    if top == 0 {
        return 0;
    }
    *b = copy_rect(b, 0, top, b.width() as i32, h - top);
    top
}

/// ตัดแถวใสบนและล่างของชิ้นตัวอักษร · ตาม CropTopAndBottom(bmp, out topCropping)
pub fn crop_top_bottom(b: &Bmp) -> (Bmp, i32) {
    let (w, h) = (b.width() as i32, b.height() as i32);
    let mut start = 0;
    for y in 0..(h - 2).max(0) {
        if (0..w).any(|x| a(b, x, y) != 0) {
            break;
        }
        start += 1;
    }
    let mut hh = h;
    let mut y = h - 1;
    while y > 3 {
        let done = (0..w).any(|x| a(b, x, y) != 0);
        hh = y;
        if done {
            break;
        }
        y -= 1;
    }
    if hh - start < 0 {
        return (RgbaImage::new(0, 0), start);
    }
    (copy_rect(b, 0, start, w, hh - start + 1), start)
}

/// แบ่งบรรทัดตามแถวใสที่ติดกันอย่างน้อย min_clear แถว · ตาม SplitToLinesByMinTransparentHorizontalLines
pub fn split_by_clear_rows(b: &Bmp, min_h: i32, min_clear: i32) -> Vec<Piece> {
    let h = b.height() as i32;
    let w = b.width() as i32;
    let mut parts = vec![];
    let (mut start, mut last_clear, mut seq) = (0, -1, 0);
    let mut y = min_h;
    while y < h - min_h {
        let c = row_clear(b, y, 0);
        if start == y && c {
            start += 1;
            y += 1;
            continue;
        }
        if c {
            if last_clear == y - 1 {
                if seq == 0 {
                    seq += 1;
                }
                seq += 1;
            }
            if seq >= min_clear && last_clear - start > min_h {
                let mut part = copy_rect(b, 0, start, w, last_clear - start - 1);
                if !only_clear(&part)
                    && non_clear_height(&part) as f64 + seq as f64 * 0.4 >= min_h as f64
                {
                    let ct = crop_top_clear(&mut part);
                    parts.push(Piece::glyph(0, start + ct, part));
                    start = last_clear + 1;
                }
            }
            last_clear = y;
        } else {
            seq = 0;
            last_clear = -1;
        }
        y += 1;
    }
    if h - start > 1 {
        let mut part = copy_rect(b, 0, start, w, h - start);
        if !only_clear(&part) {
            let ct = crop_top_clear(&mut part);
            parts.push(Piece::glyph(0, start + ct, part));
        }
    }
    parts
}

fn can_down(b: &Bmp, x: i32, y: i32, s: i32) -> bool {
    (0..=s + 1).all(|i| a(b, x - 1, y + i) < 150) && (s..=s + 1).all(|i| a(b, x, y + i) < 150)
}
fn can_up(b: &Bmp, x: i32, y: i32, s: i32) -> bool {
    (0..=s + 1).all(|i| a(b, x - 1, y - i) < 150) && (s..=s + 1).all(|i| a(b, x, y - i) < 150)
}
fn can_up_right(b: &Bmp, up: i32, right: i32, x: i32, y: i32, min_h: i32) -> bool {
    if y - up < 0 || x + right >= b.width() as i32 || y + min_h > b.height() as i32 {
        return false;
    }
    let mut my = y;
    while my > y - up && my > 1 {
        if a(b, x, my) > 150 {
            return false;
        }
        my -= 1;
    }
    (x..(x + right).min(b.width() as i32)).all(|mx| a(b, mx, y - up) <= 150)
}

/// แบ่งบรรทัดด้วยเส้นตัดที่ไต่ขึ้นลงอ้อมหมึกได้ ใช้เมื่อบรรทัดบนกับล่างแตะกัน · แบ่งไม่ได้คืนชิ้นเดิม · ตาม SplitToLinesNew
pub fn split_lines_new(item: &Piece, min_h: i32) -> Vec<Piece> {
    let Some(src) = item.bmp.as_ref() else {
        return vec![item.clone()];
    };
    let mut bmp = src.clone();
    let (w, h) = (bmp.width() as i32, bmp.height() as i32);
    let mut split: Vec<(i32, Vec<(i32, i32)>)> = vec![];
    let mut start = 0;
    let half = min_h / 2;
    let mut started = false;
    let mut y = min_h;
    while y < h - min_h {
        if start == y && row_clear(&bmp, y, 0) {
            start += 1;
            y += 1;
            continue;
        }
        let mut pts: Vec<(i32, i32)> = vec![];
        let (mut dy, mut completed, mut back, mut x) = (0i32, false, 0, 0i32);
        let max_up = 10.min(half);
        while x < w {
            let cy = y + dy;
            if cy < 0 || cy >= h {
                started = true;
                break;
            }
            let (a1, a2) = (
                a(&bmp, x, cy),
                if cy + 1 < h { a(&bmp, x, cy + 1) } else { 0 },
            );
            if a1 > 150 || a2 > 150 {
                if x > 1 && dy < 8 && cy + 3 < h && can_down(&bmp, x, cy, 2) {
                    dy += 2;
                } else if x > 1 && dy < 8 && cy + 4 < h && can_down(&bmp, x, cy, 3) {
                    dy += 3;
                } else if x > 1 && dy < 7 && cy + 5 < h && can_down(&bmp, x, cy, 4) {
                    dy += 4;
                } else if x > 1 && dy > -7 && cy - 3 >= 0 && can_up(&bmp, x, cy, 2) {
                    dy -= 2;
                } else if x > 1 && dy > -7 && cy - 4 >= 0 && can_up(&bmp, x, cy, 3) {
                    dy -= 3;
                } else if x > 1 && dy > -7 && cy - 5 >= 0 && can_up(&bmp, x, cy, 4) {
                    dy -= 4;
                } else if x > 10 && back < 3 && dy > -7 {
                    let mut done = false;
                    'f: for i in 1..max_up {
                        for k in 1..9 {
                            if can_up_right(&bmp, i, 12, x - k, cy, min_h) {
                                back += 1;
                                x -= k;
                                pts.retain(|p| p.0 <= x);
                                dy -= i + 1;
                                done = true;
                                break 'f;
                            }
                        }
                    }
                    if !done {
                        started = true;
                        break;
                    }
                } else {
                    started = true;
                    break;
                }
            }
            if started {
                pts.push((x, cy));
            }
            completed = x == w - 1;
            x += 1;
        }
        if completed {
            split.push((y, pts));
        }
        y += 1;
    }
    let mut parts = vec![];
    for (key, pts) in split {
        if key - start > min_h && !pts.is_empty() {
            let max_y = pts.iter().map(|p| p.1).max().unwrap();
            let min_y = pts.iter().map(|p| p.1).min().unwrap();
            let mut part = copy_rect(&bmp, 0, start, w, max_y - start);
            for &(px, py) in &pts {
                for yy in (py - 1)..(start + part.height() as i32) {
                    clear_px(&mut part, px, yy - start);
                }
            }
            if !only_clear(&part) && non_clear_height(&part) >= min_h {
                for &(px, py) in &pts {
                    let mut yy = py;
                    while yy >= min_y {
                        clear_px(&mut bmp, px, yy);
                        yy -= 1;
                    }
                }
                let ct = crop_top_clear(&mut part);
                parts.push(Piece::glyph(item.x, start + ct + item.y, part));
                start = key + 1;
            }
        }
    }
    if h - start > 1 && !parts.is_empty() {
        let mut part = copy_rect(&bmp, 0, start, w, h - start);
        if !only_clear(&part) {
            let ct = crop_top_clear(&mut part);
            parts.push(Piece::glyph(item.x, start + ct + item.y, part));
        }
    }
    if parts.len() <= 1 {
        vec![item.clone()]
    } else {
        parts
    }
}

/// ความทึบแบบดัชนีเรียงของ NikseBitmap2 · x เท่าความกว้างคือจุดแรกของแถวถัดไป (Subtitle Edit อ่านเลยขอบแบบนี้ในตัวแบ่งแบบเข้ม)
fn a_lin(b: &Bmp, x: i32, y: i32) -> u8 {
    let w = b.width() as i32;
    let i = y * w + x;
    if i < 0 || i >= w * b.height() as i32 {
        0
    } else {
        b.get_pixel((i % w) as u32, (i / w) as u32)[3]
    }
}

/// แบ่งบรรทัดที่ตัวห้อยของบรรทัดบนแตะตัวสูงของบรรทัดล่าง จนไม่มีแถวใสคั่น · เมื่อสูงเกินความสูงเฉลี่ยแล้ว แถวที่หมึกของแถวนี้กับแถวก่อนไม่ซ้อนกันในแนวนอนนับเป็นแถวใส
/// ตาม SplitToLinesAggressive
pub(super) fn split_lines_aggressive(b: &Bmp, min_h: i32, avg: f64) -> Vec<Piece> {
    let (w, h) = (b.width() as i32, b.height() as i32);
    let (mut start, mut size) = (0i32, 0i32);
    let mut parts = vec![];
    let left = |row: i32| {
        let mut x = 0;
        while x < w && a_lin(b, x, row) == 0 {
            x += 1;
        }
        x
    };
    let right = |row: i32| {
        let mut x = w;
        while x > 0 && a_lin(b, x, row) == 0 {
            x -= 1;
        }
        x
    };
    for y in 0..h {
        let mut clear = row_clear(b, y, 0);
        if size > 5 && size >= min_h && size as f64 > avg && !clear && w > 50 && y < h - 5 {
            if left(y) >= right(y - 1) {
                clear = true;
            }
            if left(y - 1) >= right(y) {
                clear = true;
            }
        }
        if clear {
            if size > 2 && size <= min_h {
                size += 1;
            } else {
                if size > 2 {
                    parts.push(Piece::glyph(0, start, copy_rect(b, 0, start, w, size + 1)));
                }
                size = 0;
                start = y;
            }
        } else {
            size += 1;
        }
    }
    if size > 2 {
        if size == h {
            if size > 100 {
                return crate::ocr::ocrprep::split_lines_transparent_or_black(b)
                    .into_iter()
                    .map(|l| Piece::glyph(0, l.y as i32, l.img))
                    .collect();
            }
            parts.push(Piece::glyph(0, start, b.clone()));
        } else {
            parts.push(Piece::glyph(0, start, copy_rect(b, 0, start, w, size + 1)));
        }
    }
    parts
}
