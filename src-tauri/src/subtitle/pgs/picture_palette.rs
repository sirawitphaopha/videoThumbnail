//! จานสีของภาพซับ สีที่ใกล้ที่สุด อัปเดตจานสีของภาพถัดไป และลดจำนวนสีให้เหลือตามที่ PGS รับได้
//! แยกจาก pgs/picture.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R4 (BUGS ข้อ 977.4) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด
#![allow(
    clippy::unwrap_used,
    reason = "ของเดิมก่อนตั้งราวกั้น เก็บทีละไฟล์ จำนวนต่อไฟล์ห้ามเพิ่ม scripts/check-rust-guard.mjs BUGS ข้อ 195.4"
)]
use super::*;

/// สีในจานสีที่ใกล้ที่สุด · เทียบแบบคูณความโปร่งใส สีของจุดที่เกือบใสจึงไม่มีน้ำหนักเกินจริง · คืนเลขสีเริ่มที่ 1
pub(super) fn nearest(pal: &[[u8; 4]], c: [f64; 4]) -> u8 {
    let pm = |p: &[u8; 4]| {
        let a = p[3] as f64 / 255.0;
        [
            p[0] as f64 * a,
            p[1] as f64 * a,
            p[2] as f64 * a,
            p[3] as f64,
        ]
    };
    let ca = c[3] / 255.0;
    let q = [c[0] * ca, c[1] * ca, c[2] * ca, c[3]];
    let mut best = (f64::MAX, 0usize);
    for (i, p) in pal.iter().enumerate() {
        let v = pm(p);
        let d = (v[0] - q[0]).powi(2)
            + (v[1] - q[1]).powi(2)
            + (v[2] - q[2]).powi(2)
            + (v[3] - q[3]).powi(2) * 2.0;
        if d < best.0 {
            best = (d, i);
        }
    }
    (best.1 + 1) as u8
}

/// ภาพใหม่ที่ทุกจุดยังใช้เลขสีเดิมของภาพที่ขึ้นอยู่ได้ เช่นภาพเฟดหรือสีเปลี่ยนทั้งก้อน คืนจานสีใหม่ ไม่ต้องส่งภาพซ้ำ (BUGS ข้อ 126)
/// เขียนเองตามมาตรฐาน PGS ชุดเปลี่ยนจานสี (palette update) ไม่ได้แปลโค้ดของ SUPer
/// ได้ None เมื่อ มีจุดโผล่นอกกรอบเดิม · จุดที่เคยใสกลับมีสี · สีในเลขเดียวกันต่างกันเกินกว่าที่ภาพเดิมต่างอยู่แล้ว · ภาพใสทั้งภาพ
pub fn palette_update(
    prev: &Image,
    rgba: &[u8],
    w: usize,
    h: usize,
    enc: &Enc,
) -> Option<Vec<[u8; 4]>> {
    if prev.objs.is_empty() || rgba.len() < w * h * 4 {
        return None;
    }
    let col = |i: usize| -> [u8; 4] {
        let c = straight(&rgba[i..i + 4]);
        (if enc.vivid > 0.0 {
            vivid(c, enc.vivid)
        } else {
            c
        })
        .to_le_bytes()
    };
    // จุดนอกกรอบเดิมต้องใสทั้งหมด
    let inside = |x: usize, y: usize| {
        prev.objs.iter().any(|o| {
            x >= o.x as usize
                && x < (o.x + o.w) as usize
                && y >= o.y as usize
                && y < (o.y + o.h) as usize
        })
    };
    let mut any = false;
    for y in 0..h {
        let row_in = prev
            .objs
            .iter()
            .any(|o| y >= o.y as usize && y < (o.y + o.h) as usize);
        for x in 0..w {
            if rgba[(y * w + x) * 4 + 3] == 0 {
                continue;
            }
            any = true;
            if !row_in || !inside(x, y) {
                return None;
            }
        }
    }
    if !any {
        return None;
    }
    // รอบแรก ค่าเฉลี่ยแบบคูณความโปร่งใสของแต่ละเลขสี
    let n = prev.palette.len();
    let mut sum = vec![[0f64; 4]; n];
    let mut cnt = vec![0u32; n];
    for o in &prev.objs {
        for yy in 0..o.h as usize {
            for xx in 0..o.w as usize {
                let k = o.px[yy * o.w as usize + xx] as usize;
                let i = ((o.y as usize + yy) * w + o.x as usize + xx) * 4;
                if k == 0 {
                    if rgba[i + 3] != 0 {
                        return None;
                    }
                    continue;
                }
                let c = col(i);
                let a = c[3] as f64;
                for ch in 0..3 {
                    sum[k][ch] += c[ch] as f64 * a / 255.0;
                }
                sum[k][3] += a;
                cnt[k] += 1;
            }
        }
    }
    let mut pal = prev.palette.clone();
    for k in 1..n {
        if cnt[k] == 0 {
            continue;
        }
        let a = sum[k][3] / cnt[k] as f64;
        pal[k] = if a < 0.5 {
            [0, 0, 0, 0]
        } else {
            let f = |ch: usize| {
                ((sum[k][ch] / cnt[k] as f64) * 255.0 / a)
                    .round()
                    .clamp(0.0, 255.0) as u8
            };
            [f(0), f(1), f(2), a.round().clamp(0.0, 255.0) as u8]
        };
    }
    // รอบสอง ทุกจุดต้องใกล้สีใหม่ของเลขตัวเอง ไม่เกินที่ภาพเดิมต่างอยู่แล้วบวกเผื่อ 6
    for o in &prev.objs {
        for yy in 0..o.h as usize {
            for xx in 0..o.w as usize {
                let k = o.px[yy * o.w as usize + xx] as usize;
                if k == 0 {
                    continue;
                }
                let i = ((o.y as usize + yy) * w + o.x as usize + xx) * 4;
                let lim = prev.spread.get(k).copied().unwrap_or(0) as u16 + 6;
                if pm_diff(col(i), pal[k]) as u16 > lim {
                    return None;
                }
            }
        }
    }
    Some(pal)
}

/// ลดสีเหลือไม่เกิน k สีด้วย median cut (ถ่วงตามจำนวนจุด) · คืนสีที่ใช้กับเลขสีของทุกสีเดิม (เริ่มที่ 1)
pub fn reduce(hist: HashMap<u32, u32>, k: usize) -> (Vec<[u8; 4]>, HashMap<u32, u8>) {
    let all: Vec<([u8; 4], u32, u32)> = hist
        .into_iter()
        .map(|(c, n)| (c.to_le_bytes(), n, c))
        .collect();
    if all.len() <= k {
        let pal = all.iter().map(|x| x.0).collect();
        let map = all
            .iter()
            .enumerate()
            .map(|(i, x)| (x.2, (i + 1) as u8))
            .collect();
        return (pal, map);
    }
    let mut boxes: Vec<Vec<([u8; 4], u32, u32)>> = vec![all];
    while boxes.len() < k {
        // กล่องที่ช่วงสีกว้างที่สุด แบ่งตามสีช่องนั้นที่จุดกึ่งกลางของจำนวนจุด
        let pick = boxes
            .iter()
            .enumerate()
            .filter(|(_, b)| b.len() > 1)
            .map(|(i, b)| {
                let (ch, range) = (0..4)
                    .map(|c| {
                        let lo = b.iter().map(|x| x.0[c]).min().unwrap();
                        let hi = b.iter().map(|x| x.0[c]).max().unwrap();
                        (c, hi - lo)
                    })
                    .max_by_key(|x| x.1)
                    .unwrap();
                (i, ch, range)
            })
            .max_by_key(|x| x.2);
        let Some((i, ch, _)) = pick else { break };
        let mut b = boxes.swap_remove(i);
        b.sort_by_key(|x| x.0[ch]);
        let total: u64 = b.iter().map(|x| x.1 as u64).sum();
        let mut acc = 0u64;
        let mut cut = 1;
        for (j, x) in b.iter().enumerate() {
            acc += x.1 as u64;
            if acc * 2 >= total {
                cut = (j + 1).clamp(1, b.len() - 1);
                break;
            }
        }
        let rest = b.split_off(cut);
        boxes.push(b);
        boxes.push(rest);
    }
    let mut pal = vec![];
    let mut map = HashMap::new();
    for (i, b) in boxes.iter().enumerate() {
        let n: u64 = b.iter().map(|x| x.1 as u64).sum::<u64>().max(1);
        let mut s = [0u64; 4];
        for x in b {
            for c in 0..4 {
                s[c] += x.0[c] as u64 * x.1 as u64;
            }
        }
        pal.push([
            (s[0] / n) as u8,
            (s[1] / n) as u8,
            (s[2] / n) as u8,
            (s[3] / n) as u8,
        ]);
        for x in b {
            map.insert(x.2, (i + 1) as u8);
        }
    }
    (pal, map)
}

/// median cut แบบเดียวกับ reduce แต่แบ่งตามแปดช่อง (สีตอนทึบสี่ช่องกับสีตอนกลางเฟดสี่ช่อง) · คืนกลุ่มไม่เกิน k กลุ่ม
pub(super) fn cut8(all: Vec<([u8; 8], u32, u64)>, k: usize) -> Vec<Vec<([u8; 8], u32, u64)>> {
    if all.len() <= k {
        return all.into_iter().map(|x| vec![x]).collect();
    }
    let mut boxes = vec![all];
    while boxes.len() < k {
        let pick = boxes
            .iter()
            .enumerate()
            .filter(|(_, b)| b.len() > 1)
            .map(|(i, b)| {
                let (ch, range) = (0..8)
                    .map(|c| {
                        let lo = b.iter().map(|x| x.0[c]).min().unwrap();
                        let hi = b.iter().map(|x| x.0[c]).max().unwrap();
                        (c, hi - lo)
                    })
                    .max_by_key(|x| x.1)
                    .unwrap();
                (i, ch, range)
            })
            .max_by_key(|x| x.2);
        let Some((i, ch, _)) = pick else { break };
        let mut b = boxes.swap_remove(i);
        b.sort_by_key(|x| x.0[ch]);
        let total: u64 = b.iter().map(|x| x.1 as u64).sum();
        let mut acc = 0u64;
        let mut cut = 1;
        for (j, x) in b.iter().enumerate() {
            acc += x.1 as u64;
            if acc * 2 >= total {
                cut = (j + 1).clamp(1, b.len() - 1);
                break;
            }
        }
        let rest = b.split_off(cut);
        boxes.push(b);
        boxes.push(rest);
    }
    boxes
}
