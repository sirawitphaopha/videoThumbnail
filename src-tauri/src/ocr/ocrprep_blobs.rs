//! แบ่งบรรทัดตามก้อนหมึกที่ติดกัน ใช้เมื่อบรรทัดซ้อนกันจนแบ่งตามแถวไม่ได้
//! แยกจาก ocrprep.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R2 (BUGS ข้อ 977.2) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด
#![allow(
    clippy::unwrap_used,
    reason = "ของเดิมก่อนตั้งราวกั้น เก็บทีละไฟล์ จำนวนต่อไฟล์ห้ามเพิ่ม scripts/check-rust-guard.mjs BUGS ข้อ 195.4"
)]
use super::*;

/// ก้อนหมึกที่ติดกัน (8 ทิศ) กรอบ (x0 y0 x1 y1 แบบไม่รวมปลาย) กับจุดทั้งหมด
struct Blob {
    y0: u32,
    y1: u32,
    px: Vec<(u32, u32)>,
}

fn blobs(img: &RgbaImage, min_alpha: u8) -> Vec<Blob> {
    let (w, h) = img.dimensions();
    let mut seen = vec![false; (w * h) as usize];
    let mut out = vec![];
    for sy in 0..h {
        for sx in 0..w {
            let i = (sy * w + sx) as usize;
            if seen[i] || img.get_pixel(sx, sy)[3] <= min_alpha {
                continue;
            }
            seen[i] = true;
            let mut stack = vec![(sx, sy)];
            let mut b = Blob {
                y0: sy,
                y1: sy + 1,
                px: vec![],
            };
            while let Some((x, y)) = stack.pop() {
                b.px.push((x, y));
                b.y0 = b.y0.min(y);
                b.y1 = b.y1.max(y + 1);
                for dy in -1i32..=1 {
                    for dx in -1i32..=1 {
                        let (nx, ny) = (x as i32 + dx, y as i32 + dy);
                        if nx < 0 || ny < 0 || nx >= w as i32 || ny >= h as i32 {
                            continue;
                        }
                        let j = (ny as u32 * w + nx as u32) as usize;
                        if !seen[j] && img.get_pixel(nx as u32, ny as u32)[3] > min_alpha {
                            seen[j] = true;
                            stack.push((nx as u32, ny as u32));
                        }
                    }
                }
            }
            out.push(b);
        }
    }
    out
}

/// แบ่งภาพเป็นบรรทัดด้วยก้อนหมึก · ก้อนที่สูงอย่างน้อย 45% ของก้อนที่สูงที่สุดเป็นตัวหลัก (เกณฑ์เดียวกับเครื่องหมายลอยในตัวหาเส้นฐานของ Subtitle Edit)
/// ตัวหลักที่แถวซ้อนกันอย่างน้อยครึ่งของตัวที่เตี้ยกว่าอยู่บรรทัดเดียวกัน · ก้อนเล็ก (สระ วรรณยุกต์ จุด) อยู่กับบรรทัดที่แถวซ้อนกันมากที่สุด
/// ไม่ซ้อนอยู่กับบรรทัดที่ช่องว่างใกล้กว่า เท่ากันเลือกบรรทัดล่าง (ของที่ลอยเหนือบรรทัดพบบ่อยกว่า) · ช่องว่างไกลเกินครึ่งความสูงของบรรทัดนั้น
/// เป็นบรรทัดของตัวเอง (บรรทัดที่มีแต่จุดสามจุดหรือขีด) · คืนตำแหน่งบนกับภาพของแต่ละบรรทัดที่ลบหมึกของบรรทัดอื่นออกแล้ว เรียงบนลงล่าง
pub(super) fn split_by_components(img: &RgbaImage, min_alpha: u8) -> Vec<(u32, RgbaImage)> {
    let bl = blobs(img, min_alpha);
    let hmax = bl.iter().map(|b| b.y1 - b.y0).max().unwrap_or(0);
    if hmax == 0 {
        return vec![];
    }
    let is_main: Vec<bool> = bl
        .iter()
        .map(|b| (b.y1 - b.y0) * 100 >= hmax * 45)
        .collect();
    let mut mains: Vec<(u32, u32)> = bl
        .iter()
        .zip(&is_main)
        .filter(|(_, m)| **m)
        .map(|(b, _)| (b.y0, b.y1))
        .collect();
    mains.sort();
    let mut lines: Vec<(u32, u32)> = vec![];
    for (a, b) in mains {
        if let Some(l) = lines.last_mut() {
            let ov = l.1.min(b).saturating_sub(l.0.max(a));
            if ov * 2 >= (l.1 - l.0).min(b - a) {
                l.0 = l.0.min(a);
                l.1 = l.1.max(b);
                continue;
            }
        }
        lines.push((a, b));
    }
    // ก้อนไหนอยู่บรรทัดไหน · usize::MAX คือก้อนที่ห่างทุกบรรทัด
    let mut owner: Vec<usize> = bl
        .iter()
        .zip(&is_main)
        .map(|(b, m)| {
            let best = lines
                .iter()
                .enumerate()
                .map(|(i, l)| (i, l.1.min(b.y1).saturating_sub(l.0.max(b.y0))))
                .max_by_key(|x| (x.1, x.0))
                .unwrap();
            if best.1 > 0 || *m {
                return best.0;
            }
            let (i, gap) = lines
                .iter()
                .enumerate()
                .map(|(i, l)| {
                    (
                        i,
                        if l.0 >= b.y1 {
                            l.0 - b.y1
                        } else {
                            b.y0.saturating_sub(l.1)
                        },
                    )
                })
                .min_by_key(|x| (x.1, std::cmp::Reverse(x.0)))
                .unwrap();
            if gap * 2 <= (lines[i].1 - lines[i].0).max(4) {
                i
            } else {
                usize::MAX
            }
        })
        .collect();
    // ก้อนที่ห่างทุกบรรทัด รวมกลุ่มตามแถวที่ซ้อนหรือติดกัน แล้วเป็นบรรทัดของตัวเอง
    let mut alone: Vec<(u32, u32)> = bl
        .iter()
        .zip(&owner)
        .filter(|(_, o)| **o == usize::MAX)
        .map(|(b, _)| (b.y0, b.y1))
        .collect();
    alone.sort();
    let mut groups: Vec<(u32, u32)> = vec![];
    for (a, b) in alone {
        match groups.last_mut() {
            Some(g) if a <= g.1 => g.1 = g.1.max(b),
            _ => groups.push((a, b)),
        }
    }
    for (k, o) in owner.iter_mut().enumerate() {
        if *o == usize::MAX {
            *o = lines.len()
                + groups
                    .iter()
                    .position(|g| bl[k].y0 >= g.0 && bl[k].y1 <= g.1)
                    .unwrap();
        }
    }
    lines.extend(groups);
    let (w, _) = img.dimensions();
    let mut out: Vec<(u32, RgbaImage)> = (0..lines.len())
        .filter_map(|li| {
            let mine: Vec<&Blob> = bl
                .iter()
                .zip(&owner)
                .filter(|(_, o)| **o == li)
                .map(|(b, _)| b)
                .collect();
            let top = mine.iter().map(|b| b.y0).min()?;
            let bottom = mine.iter().map(|b| b.y1).max()?;
            let mut im = image::imageops::crop_imm(img, 0, top, w, bottom - top).to_image();
            for (b, o) in bl.iter().zip(&owner) {
                if *o == li || b.y1 <= top || b.y0 >= bottom {
                    continue;
                }
                for &(x, y) in &b.px {
                    if y >= top && y < bottom {
                        im.put_pixel(x, y - top, image::Rgba([0, 0, 0, 0]));
                    }
                }
            }
            Some((top, im))
        })
        .collect();
    out.sort_by_key(|x| x.0);
    out
}
