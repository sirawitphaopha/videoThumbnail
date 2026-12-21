//! ส่งออก PGS เขียนส่วนของ PGS (PCS WDS PDS ODS END) สีแบบ BT.601 การเตรียมซับ
//! แยกจาก pgs/mod.rs ตอนแบ่งไฟล์ทั้งโปรเจกต์ (BUGS ข้อ 153 ขั้น 12) ย้ายมาทั้งก้อน · ของที่ mod.rs กับไฟล์ข้างกันใช้ร่วม เติม pub(crate) เท่าที่ตัวคอมไพล์ต้องการ
use super::*;

/// ภาพเลขสีแบบ RLE ของ PGS ทีละแถว จบแถวด้วย 00 00 · สีที่ 0 เขียนแบบนับจำนวนเสมอ
pub fn rle(px: &[u8], w: usize, h: usize) -> Vec<u8> {
    let mut o = Vec::with_capacity(px.len() / 4 + h * 2);
    for y in 0..h {
        let row = &px[y * w..(y + 1) * w];
        let mut i = 0;
        while i < w {
            let c = row[i];
            let mut n = 1;
            while i + n < w && row[i + n] == c && n < 16383 {
                n += 1;
            }
            if c == 0 {
                if n < 64 {
                    o.extend([0, n as u8]);
                } else {
                    o.extend([0, 0x40 | (n >> 8) as u8, (n & 0xff) as u8]);
                }
            } else if n < 3 {
                for _ in 0..n {
                    o.push(c);
                }
            } else if n < 64 {
                o.extend([0, 0x80 | n as u8, c]);
            } else {
                o.extend([0, 0xC0 | (n >> 8) as u8, (n & 0xff) as u8, c]);
            }
            i += n;
        }
        o.extend([0, 0]);
    }
    o
}

/// หนึ่งส่วน (segment) พร้อมเวลาแสดง (PTS) กับเวลาเริ่มถอด (DTS) หน่วย 90 kHz
fn seg_d(o: &mut Vec<u8>, pts: u32, dts: u32, kind: u8, data: &[u8]) {
    o.extend(b"PG");
    o.extend(pts.to_be_bytes());
    o.extend(dts.min(pts).to_be_bytes());
    o.push(kind);
    o.extend((data.len() as u16).to_be_bytes());
    o.extend(data);
}
fn be16(v: &mut Vec<u8>, x: u16) {
    v.extend(x.to_be_bytes());
}

/// สถานะของชุดตามมาตรฐาน PGS · เริ่ม epoch ใหม่ (ล้างจอและความจำของตัวถอด) · จุดเริ่มอ่าน (ส่งข้อมูลครบแต่ใช้กรอบเดิม ไม่ล้างจอ) · ปกติ
pub const EPOCH_START: u8 = 0x80;
pub const ACQUISITION: u8 = 0x40;
pub const NORMAL: u8 = 0x00;

/// หัวของหนึ่งชุด
#[derive(Clone, Copy, Debug)]
pub struct Head {
    pub pts: u32,
    pub dts: u32,
    pub comp: u16,
    pub w: u16,
    pub h: u16,
    pub fps: u8,
    pub state: u8,
}

/// ความเร็วของตัวถอดตามแบบจำลองของเครื่องเล่น Blu-ray · ถอดภาพ 16 ล้านไบต์ต่อวินาที (Rd 128 Mbps) · วาดลงจอและล้างจอ 32 ล้านไบต์ต่อวินาที (Rc 256 Mbps)
const RD: u64 = 16_000_000;
const RC: u64 = 32_000_000;
fn ticks(bytes: u64, rate: u64) -> u32 {
    (bytes * 90_000).div_ceil(rate).min(u32::MAX as u64) as u32
}

/// เวลาที่ตัวถอดต้องใช้ก่อนแสดงชุดนี้ได้ (หน่วย 90 kHz) · ล้างจอทั้งจอตอนเริ่ม epoch · ถอดทุกภาพที่ส่งมา · วาดทุกกรอบ
/// เวลาที่ตัวถอดต้องใช้ก่อนแสดงชุดนี้ (หน่วย 90 kHz) ตามแบบจำลองตัวถอด HDMV PGS (BUGS ข้อ 168 อ่านวิธีคิดจาก doc/codec.md ของ SUPer แล้วเขียนเอง)
/// objs คือ (กว้าง, สูง, เลขกรอบ) เรียงตามลำดับในชุด · ตัวถอดภาพ (Rd) กับตัววาดลงจอ (Rc) ทำงานคู่ขนานกัน จึงไม่ใช่ผลบวกทั้งหมด
/// ① ล้างจอ Wd เริ่ม epoch ล้างทั้งจอ นอกนั้นล้างเฉพาะกรอบที่ไม่มีภาพในชุดนี้ · ② ถอดภาพทีละภาพ D · ③ วาดกรอบที่มีภาพ C
/// ภาพเดียว max(Wd, D0) + C ของกรอบนั้น · สองภาพ max(f, D0 + D1) + C ของกรอบภาพหลัง โดย f = max(Wd, D0) บวก C ของกรอบภาพแรกเมื่อภาพแรกอยู่กรอบนั้นคนเดียว
pub fn decode_ticks(
    state: u8,
    w: u16,
    h: u16,
    objs: &[(u16, u16, u8)],
    wins: &[(u16, u16, u16, u16)],
) -> u32 {
    let area = |i: u8| {
        wins.get(i as usize)
            .map_or(0, |&(_, _, ww, hh)| ww as u64 * hh as u64)
    };
    let wd = if state == EPOCH_START {
        ticks(w as u64 * h as u64, RC)
    } else {
        ticks(
            (0..wins.len() as u8)
                .filter(|&i| !objs.iter().any(|o| o.2 == i))
                .map(area)
                .sum(),
            RC,
        )
    };
    let d = |k: usize| ticks(objs[k].0 as u64 * objs[k].1 as u64, RD);
    let c = |i: u8| ticks(area(i), RC);
    match objs.len() {
        0 => wd,
        1 => wd.max(d(0)) + c(objs[0].2),
        _ => {
            let f = wd.max(d(0))
                + if objs[1].2 != objs[0].2 {
                    c(objs[0].2)
                } else {
                    0
                };
            f.max(d(0) + d(1)) + c(objs[1].2)
        }
    }
}

/// ภาพในชุดพร้อมเลขกรอบ ใช้กติกาเดียวกับ show_set_x
pub fn obj_wins(img: &Image, wins: &[(u16, u16, u16, u16)]) -> Vec<(u16, u16, u8)> {
    img.objs
        .iter()
        .enumerate()
        .map(|(i, ob)| (ob.w, ob.h, win_of(ob, wins).unwrap_or(i as u8)))
        .collect()
}

/// เวลาถอดที่นานที่สุดที่ชุดหนึ่งเป็นได้ (ล้างจอ ถอดภาพเต็มจอ วาดเต็มจอ) ใช้เป็นระยะที่ชุดเก่ากว่านี้ไม่มีทางขวางชุดใหม่แล้ว
pub fn max_decode_ticks(w: u16, h: u16) -> u32 {
    let px = w as u64 * h as u64;
    2 * ticks(px, RC) + ticks(px, RD) + 1
}

fn pcs_bytes(hd: &Head, pal_update: bool, comp_objs: &[(u16, u8, u16, u16)]) -> Vec<u8> {
    let mut pcs = vec![];
    be16(&mut pcs, hd.w);
    be16(&mut pcs, hd.h);
    pcs.push(hd.fps);
    be16(&mut pcs, hd.comp);
    pcs.extend([
        hd.state,
        if pal_update { 0x80 } else { 0x00 },
        0x00,
        comp_objs.len() as u8,
    ]);
    for &(id, win, x, y) in comp_objs {
        be16(&mut pcs, id);
        pcs.push(win);
        pcs.push(0);
        be16(&mut pcs, x);
        be16(&mut pcs, y);
    }
    pcs
}
fn wds_bytes(wins: &[(u16, u16, u16, u16)]) -> Vec<u8> {
    let mut wds = vec![wins.len() as u8];
    for (i, (x, y, ww, hh)) in wins.iter().enumerate() {
        wds.push(i as u8);
        be16(&mut wds, *x);
        be16(&mut wds, *y);
        be16(&mut wds, *ww);
        be16(&mut wds, *hh);
    }
    wds
}
fn pds_bytes(palette: &[[u8; 4]], ver: u8, bt709: bool) -> Vec<u8> {
    let mut pds = vec![0u8, ver];
    for (i, c) in palette.iter().enumerate() {
        let (y, cr, cb) = if c[3] == 0 {
            (16, 128, 128)
        } else {
            ycrcb(c[0], c[1], c[2], bt709)
        };
        pds.extend([i as u8, y, cr, cb, c[3]]);
    }
    pds
}

/// กรอบที่ภาพอยู่ข้างใน (เลขกรอบ) · ภาพต้องอยู่ในกรอบทั้งภาพ
fn win_of(o: &Obj, wins: &[(u16, u16, u16, u16)]) -> Option<u8> {
    wins.iter()
        .position(|&(x, y, ww, hh)| {
            o.x >= x && o.y >= y && o.x + o.w <= x + ww && o.y + o.h <= y + hh
        })
        .map(|i| i as u8)
}
/// ทุกภาพอยู่ในกรอบชุดเดิมได้ คนละกรอบกัน
pub fn fits(img: &Image, wins: &[(u16, u16, u16, u16)]) -> bool {
    let mut used = vec![false; wins.len()];
    for o in &img.objs {
        match win_of(o, wins) {
            Some(k) if !used[k as usize] => used[k as usize] = true,
            _ => return false,
        }
    }
    true
}
/// กรอบของ epoch ใหม่ กว้างเต็มจอตามแนวนอน และเผื่อบนล่างอย่างละหนึ่งในแปดของความสูงภาพ (อย่างน้อย 8 จุด)
/// ภาพเคลื่อน ภาพที่โตขึ้นนิดหน่อย หรือบรรทัดถัดไปที่ยาวไม่เท่ากัน ยังอยู่ในกรอบเดิมได้ ไม่ต้องล้างจอใหม่
/// (เจอ 15 พ.ย. 2569 คาราโอเกะที่ตัวอักษรตกลงมาจากขอบบน ภาพสูงขึ้นทีละจุดทุกเฟรม กรอบพอดีภาพต้องเริ่ม epoch ใหม่ทุกเฟรม เครื่องเล่น Blu-ray ถอดไม่ทัน 5 ชุด)
/// moving คือเริ่ม epoch ใหม่กลางภาพเคลื่อนไหว (ภาพก่อนหน้ายังขึ้นอยู่) เผื่อครึ่งหนึ่งของความสูงภาพ (อย่างน้อย 32 จุด) ภาพที่โตต่อจะใช้กรอบนี้ได้อีกหลายเฟรม
/// สองกรอบไม่ทับกัน เส้นแบ่งอยู่กึ่งกลางระหว่างสองภาพ
/// travel คือระยะที่ข้อความของบรรทัด \move ที่ขึ้นอยู่จะวิ่งขึ้นและวิ่งลง (จุดบนจอ) เผื่อกรอบตามนั้น ข้อความวิ่งจบในกรอบเดียว ไม่ต้องเริ่ม epoch ใหม่ระหว่างทาง
pub fn epoch_windows(
    img: &Image,
    w: u16,
    h: u16,
    moving: bool,
    travel: (i32, i32),
) -> Vec<(u16, u16, u16, u16)> {
    let mut v: Vec<(i32, i32)> = img
        .objs
        .iter()
        .map(|o| {
            let pad = if moving {
                (o.h as i32 / 2).max(32)
            } else {
                (o.h as i32 / 8).max(8)
            };
            let (up, down) = (
                pad.max(if travel.0 > 0 { travel.0 + 8 } else { 0 }),
                pad.max(if travel.1 > 0 { travel.1 + 8 } else { 0 }),
            );
            (
                (o.y as i32 - up).max(0),
                (o.y as i32 + o.h as i32 + down).min(h as i32),
            )
        })
        .collect();
    for i in 1..v.len() {
        let (a_end, b_start) = (
            img.objs[i - 1].y as i32 + img.objs[i - 1].h as i32,
            img.objs[i].y as i32,
        );
        if v[i - 1].1 > v[i].0 {
            let mid = (a_end + b_start) / 2;
            v[i - 1].1 = mid.max(a_end);
            v[i].0 = mid.max(a_end).min(b_start);
        }
    }
    v.iter()
        .map(|&(y0, y1)| (0, y0 as u16, w, (y1 - y0).max(1) as u16))
        .collect()
}

/// ชุดแสดงภาพเต็ม PCS WDS PDS ODS END · ใช้ตอนเริ่ม epoch หรือจุดเริ่มอ่าน · obj_ver คือรุ่นของภาพในกรอบเดิม (เพิ่มทุกครั้งที่ส่งภาพใหม่ใน epoch เดียวกัน)
pub fn show_set_x(
    hd: &Head,
    img: &Image,
    wins: &[(u16, u16, u16, u16)],
    pal_ver: u8,
    obj_ver: u8,
    bt709: bool,
) -> Vec<u8> {
    let mut o = vec![];
    let comp_objs: Vec<(u16, u8, u16, u16)> = img
        .objs
        .iter()
        .enumerate()
        .map(|(i, ob)| (i as u16, win_of(ob, wins).unwrap_or(i as u8), ob.x, ob.y))
        .collect();
    seg_d(
        &mut o,
        hd.pts,
        hd.dts,
        0x16,
        &pcs_bytes(hd, false, &comp_objs),
    );
    seg_d(&mut o, hd.pts, hd.dts, 0x17, &wds_bytes(wins));
    seg_d(
        &mut o,
        hd.pts,
        hd.dts,
        0x14,
        &pds_bytes(&img.palette, pal_ver, bt709),
    );
    // เวลาเริ่มถอดของแต่ละภาพต่อกันตามลำดับ หลังล้างจอ (ถ้าเริ่ม epoch)
    let mut at = hd.dts.saturating_add(if hd.state == EPOCH_START {
        ticks(hd.w as u64 * hd.h as u64, RC)
    } else {
        0
    });
    for (i, ob) in img.objs.iter().enumerate() {
        let data = rle(&ob.px, ob.w as usize, ob.h as usize);
        // ส่วนแรกมีหัว 11 ไบต์ ส่วนต่อมา 4 ไบต์ · ขนาดข้อมูลรวม 24 บิตนับความกว้างความสูงด้วย
        let first_max = 65535 - 11;
        let mut pos = 0;
        let mut first = true;
        while first || pos < data.len() {
            let room = if first { first_max } else { 65535 - 4 };
            let end = (pos + room).min(data.len());
            let last = end >= data.len();
            let mut d = vec![];
            be16(&mut d, i as u16);
            d.push(obj_ver);
            d.push(match (first, last) {
                (true, true) => 0xC0,
                (true, false) => 0x80,
                (false, true) => 0x40,
                _ => 0x00,
            });
            if first {
                let n = data.len() + 4;
                d.extend([(n >> 16) as u8, (n >> 8) as u8, n as u8]);
                be16(&mut d, ob.w);
                be16(&mut d, ob.h);
            }
            d.extend(&data[pos..end]);
            seg_d(&mut o, hd.pts, at, 0x15, &d);
            pos = end;
            first = false;
        }
        at = at.saturating_add(ticks(ob.w as u64 * ob.h as u64, RD));
    }
    seg_d(&mut o, hd.pts, at, 0x80, &[]);
    o
}

/// ชุดเปลี่ยนแค่จานสี PCS (ธง palette update) PDS END · ภาพเดิมในตัวถอดใช้ต่อ ไม่ส่งซ้ำ (ภาพเฟด สีเปลี่ยน)
pub fn palette_set(
    hd: &Head,
    img: &Image,
    wins: &[(u16, u16, u16, u16)],
    palette: &[[u8; 4]],
    pal_ver: u8,
    bt709: bool,
) -> Vec<u8> {
    let mut o = vec![];
    let comp_objs: Vec<(u16, u8, u16, u16)> = img
        .objs
        .iter()
        .enumerate()
        .map(|(i, ob)| (i as u16, win_of(ob, wins).unwrap_or(i as u8), ob.x, ob.y))
        .collect();
    seg_d(
        &mut o,
        hd.pts,
        hd.dts,
        0x16,
        &pcs_bytes(hd, true, &comp_objs),
    );
    seg_d(
        &mut o,
        hd.pts,
        hd.dts,
        0x14,
        &pds_bytes(palette, pal_ver, bt709),
    );
    seg_d(&mut o, hd.pts, hd.dts, 0x80, &[]);
    o
}

/// ชุดแสดงภาพแบบเดิม เริ่ม epoch ใหม่ กรอบเท่าภาพ (ใช้ในตัวคาดขนาดและเทส)
pub fn show_set(pts: u32, comp: u16, w: u16, h: u16, fps: u8, img: &Image, bt709: bool) -> Vec<u8> {
    let wins: Vec<(u16, u16, u16, u16)> = img.objs.iter().map(|o| (o.x, o.y, o.w, o.h)).collect();
    show_set_x(
        &Head {
            pts,
            dts: 0,
            comp,
            w,
            h,
            fps,
            state: EPOCH_START,
        },
        img,
        &wins,
        0,
        0,
        bt709,
    )
}

/// ชุดล้างจอ PCS ไม่มีภาพ กรอบของ epoch END
pub fn clear_set_x(hd: &Head, wins: &[(u16, u16, u16, u16)]) -> Vec<u8> {
    let mut o = vec![];
    seg_d(&mut o, hd.pts, hd.dts, 0x16, &pcs_bytes(hd, false, &[]));
    seg_d(&mut o, hd.pts, hd.dts, 0x17, &wds_bytes(wins));
    seg_d(&mut o, hd.pts, hd.dts, 0x80, &[]);
    o
}
