//! ตัวอ่านซับรูป VobSub ของ DVD (ไฟล์ .idx คู่ .sub) · แผน OCR ขั้น 1 กับ BUGS ข้อ 144
//! เดิมตัวดูซับให้ ffmpeg วาดซับ VobSub เป็นภาพเต็มจอทุกครั้งที่ซับเปลี่ยน หนังยาวสองชั่วโมงรอนานมาก
//! (พี่กันทัก 16 พ.ย. 2569 "เเต่พอเอาไฟล์นี้เข้าเพื่อดูเเค่ซํบ มันรอนานมากกกกก") · ตอนนี้อ่านไฟล์ .sub เองตามตำแหน่งใน .idx
//! ซับ VobSub ในหนัง MKV ดึงด้วย mkvextract ได้ .idx กับ .sub ก่อน (ใช้เวลาเท่าอ่านไฟล์หนังหนึ่งรอบ มีเปอร์เซ็นต์บอก)
//! ไฟล์ห่ออื่นที่มี VobSub (MP4) ให้ ffmpeg ลอกแทร็กเป็น MKV ชั่วคราวก่อน แล้วทำแบบเดียวกัน
//!
//! แปลจากซอร์ส Subtitle Edit (src/libse/VobSub/SubPicture.cs Idx.cs VobSubParser.cs VobSubMergedPack.cs
//! และ PacketizedElementaryStream.cs) ซึ่งใช้สัญญาอนุญาต MIT
//!   Copyright (c) 2001-2026 Nikolaj Lynge Olsson and contributors
//!   Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
//!   documentation files (the "Software"), to deal in the Software without restriction, including without limitation
//!   the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and
//!   to permit persons to whom the Software is furnished to do so, subject to the following conditions:
//!   The above copyright notice and this permission notice shall be included in all copies or substantial portions
//!   of the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED.
//! ตัวถอดภาพแบบ RLE เขียนตามแบบมาตรฐานของ DVD (http://www.mpucoder.com/DVD/spu.html) แบบเดียวกับตัวถอดของ ffmpeg
//! ไม่แตะไฟล์หนังและไฟล์ซับต้นฉบับ อ่านอย่างเดียว ไฟล์ชั่วคราวอยู่ในโฟลเดอร์ทำงานของโปรแกรม ลบเมื่อจบ

use crate::app::tools::{run_tool_timeout, tool_command, tool_succeeded};
use std::ffi::OsString;
use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::time::Duration;

pub use super::vobidx::{IdxFile, idx_or_sub};

/// ภาพหนึ่งหน่วยของ DVD (SPU) ที่อ่านคำสั่งแล้ว · ตาม SubPicture.cs
#[derive(Debug, Clone, PartialEq)]
pub struct Spu {
    pub forced: bool,
    /// เวลาที่ซับหายนับจากเวลาเริ่ม (วินาที) · ไม่มีคำสั่งหยุดแสดงเป็น None
    pub delay: Option<f64>,
    /// กรอบแสดงผล x1 y1 x2 y2 (รวมจุดปลาย)
    pub area: (u32, u32, u32, u32),
    /// ไบต์แรกของกรอบในข้อมูลภาพ (x สามไบต์ แล้ว y สามไบต์) · ใช้ตอนเลื่อนตำแหน่งในไฟล์
    pub area_at: Option<usize>,
    /// ตำแหน่งข้อมูลภาพของแถวคู่กับแถวคี่
    pub fields: (usize, usize),
    /// เลขสีในจานสี 16 สีของ พื้น ตัว เน้น 1 เน้น 2
    pub colors: [u8; 4],
    /// ความทึบ 0–15 ของสี่สีนั้น · None คือไม่มีคำสั่งตั้งความทึบ
    pub contrast: Option<[u8; 4]>,
}

pub(super) fn be16(d: &[u8], i: usize) -> usize {
    d.get(i..i + 2)
        .map_or(0, |b| ((b[0] as usize) << 8) | b[1] as usize)
}

/// อ่านลำดับคำสั่งของภาพ · ตาม ParseDisplayControlCommands ของ SubPicture.cs
/// ภาพที่มีคำสั่งหยุดแสดงหลายครั้ง ใช้ค่าตอนหยุดแสดงที่นานที่สุดแบบ Subtitle Edit
pub fn parse_spu(d: &[u8]) -> Option<Spu> {
    if d.len() < 4 {
        return None;
    }
    let mut cur = Spu {
        forced: false,
        delay: None,
        area: (0, 0, 0, 0),
        area_at: None,
        fields: (0, 0),
        colors: [0, 1, 2, 3],
        contrast: None,
    };
    let mut best: Option<Spu> = None;
    let mut addr = be16(d, 2);
    let mut last = 0usize;
    let mut guard = 0;
    while addr > last && addr + 1 < d.len() && guard < 64 {
        guard += 1;
        let wait = be16(d, addr);
        let mut i = addr + 4;
        let mut n = 0;
        while i < d.len() && d[i] != 0xFF && n < 1000 {
            n += 1;
            match d[i] {
                0x00 => {
                    cur.forced = true;
                    i += 1;
                }
                0x01 => {
                    i += 1;
                }
                0x02 => {
                    let t = ((wait << 10) as f64) / 90.0 / 1000.0;
                    cur.delay = Some(t);
                    if best.as_ref().and_then(|b| b.delay).is_none_or(|bd| t > bd) {
                        best = Some(cur.clone());
                    }
                    i += 1;
                }
                0x03 => {
                    if i + 2 < d.len() {
                        cur.colors = [
                            d[i + 2] & 0x0F,
                            d[i + 2] >> 4,
                            d[i + 1] & 0x0F,
                            d[i + 1] >> 4,
                        ];
                    }
                    i += 3;
                }
                0x04 => {
                    if i + 2 < d.len() && (d[i + 1] as u16 + d[i + 2] as u16) > 0 {
                        cur.contrast = Some([
                            d[i + 2] & 0x0F,
                            d[i + 2] >> 4,
                            d[i + 1] & 0x0F,
                            d[i + 1] >> 4,
                        ]);
                    }
                    i += 3;
                }
                0x05 => {
                    if i + 6 < d.len() && cur.area_at.is_none() {
                        let x1 = ((d[i + 1] as u32) << 4) | (d[i + 2] as u32 >> 4);
                        let x2 = ((d[i + 2] as u32 & 0x0F) << 8) | d[i + 3] as u32;
                        let y1 = ((d[i + 4] as u32) << 4) | (d[i + 5] as u32 >> 4);
                        let y2 = ((d[i + 5] as u32 & 0x0F) << 8) | d[i + 6] as u32;
                        cur.area = (x1, y1, x2, y2);
                        cur.area_at = Some(i + 1);
                    }
                    i += 7;
                }
                0x06 => {
                    cur.fields = (be16(d, i + 1), be16(d, i + 3));
                    i += 5;
                }
                0x07 => {
                    // เปลี่ยนสีกับความทึบทีละช่วง · Subtitle Edit ข้ามไปตามความยาวพารามิเตอร์ ไม่ใช้ค่า ทำแบบเดียวกัน
                    i += 1;
                    if i + 1 < d.len() {
                        i += (d[i + 1] as usize).max(1);
                    } else {
                        i += 1;
                    }
                }
                _ => {
                    i += 1;
                }
            }
        }
        last = addr;
        addr = be16(d, addr + 2);
    }
    // คำสั่งบังคับแสดงอาจอยู่คนละลำดับกับคำสั่งหยุด นับว่าบังคับถ้าเจอที่ไหนก็ได้
    let forced = cur.forced;
    let mut s = best.unwrap_or(cur);
    s.forced |= forced;
    if s.area.2 < s.area.0 || s.area.3 < s.area.1 {
        return None;
    }
    Some(s)
}

/// ตัวอ่านทีละสี่บิตของข้อมูลภาพ
struct Nib<'a> {
    d: &'a [u8],
    p: usize,
}
impl Nib<'_> {
    fn get(&mut self) -> Option<u32> {
        let b = *self.d.get(self.p / 2)?;
        let v = if self.p.is_multiple_of(2) {
            b >> 4
        } else {
            b & 0x0F
        };
        self.p += 1;
        Some(v as u32)
    }
    fn align(&mut self) {
        if self.p % 2 == 1 {
            self.p += 1;
        }
    }
}

/// ถอดภาพทั้งกรอบเป็นเลขสี 0–3 ทีละจุด · แถวคู่อ่านจาก fields.0 แถวคี่จาก fields.1
/// รหัสความยาว 4 8 12 16 บิต รหัส 16 บิตที่ความยาวเป็นศูนย์คือเติมสีถึงสุดแถว จบแถวแล้วขยับไปขอบไบต์ถัดไป
pub fn decode_indices(d: &[u8], spu: &Spu) -> (u32, u32, Vec<u8>) {
    let w = spu.area.2 - spu.area.0 + 1;
    let h = spu.area.3 - spu.area.1 + 1;
    let mut px = vec![0u8; (w * h) as usize];
    for (field, start) in [(0u32, spu.fields.0), (1u32, spu.fields.1)] {
        let mut r = Nib { d, p: start * 2 };
        let mut y = field;
        'rows: while y < h {
            let mut x = 0u32;
            while x < w {
                let Some(mut v) = r.get() else { break 'rows };
                if v < 0x4 {
                    let Some(n) = r.get() else { break 'rows };
                    v = (v << 4) | n;
                    if v < 0x10 {
                        let Some(n) = r.get() else { break 'rows };
                        v = (v << 4) | n;
                        if v < 0x40 {
                            let Some(n) = r.get() else { break 'rows };
                            v = (v << 4) | n;
                        }
                    }
                }
                let c = (v & 3) as u8;
                let mut len = v >> 2;
                if len == 0 {
                    len = w - x;
                }
                let len = len.min(w - x);
                if c != 0 {
                    let row = (y * w) as usize;
                    for k in x..x + len {
                        px[row + k as usize] = c;
                    }
                }
                x += len;
            }
            r.align();
            y += 2;
        }
    }
    (w, h, px)
}

/// สีจริงของสี่สีจากจานสีของ .idx กับความทึบในภาพ · ตาม GetBitmap ของ VobSubMergedPack (พื้นเริ่มต้นใส)
/// ไม่มีจานสี (ไฟล์ .sub ไม่มี .idx) ใช้ตัวขาวขอบดำแบบ Subtitle Edit เดาจากภาพในตัวคุมงาน OCR ภายหลัง ตอนนี้ใช้ขาว ดำ เทา
pub fn spu_rgba(spu: &Spu, palette: &[[u8; 3]]) -> [[u8; 4]; 4] {
    let mut out = [
        [0, 0, 0, 0],
        [0, 0, 0, 255],
        [255, 255, 255, 255],
        [0, 0, 0, 255],
    ];
    if palette.len() >= 16 {
        for k in 0..4 {
            let [r, g, b] = palette[spu.colors[k] as usize & 15];
            out[k] = [r, g, b, 255];
        }
    } else {
        out = [
            [0, 0, 0, 0],
            [255, 255, 255, 255],
            [0, 0, 0, 255],
            [128, 128, 128, 255],
        ];
    }
    if let Some(c) = spu.contrast {
        for k in 0..4 {
            out[k][3] = c[k] * 17;
        }
    } else {
        out[0][3] = 0;
    }
    out
}

/// ภาพทั้งกรอบแสดงผลตามสีที่ให้มา
pub fn render(d: &[u8], spu: &Spu, rgba: [[u8; 4]; 4]) -> image::RgbaImage {
    let (w, h, px) = decode_indices(d, spu);
    let mut img = image::RgbaImage::new(w, h);
    for (p, &c) in img.pixels_mut().zip(px.iter()) {
        *p = image::Rgba(rgba[c as usize]);
    }
    img
}

/// อ่าน SPU หนึ่งภาพจากไฟล์ .sub เริ่มที่ตำแหน่ง pos · ต่อข้อมูลจากหลายแพ็กของ MPEG-PS จนครบตามขนาดในสองไบต์แรก
/// แพ็กของสตรีมย่อยอื่น (ซับภาษาอื่นในไฟล์เดียวกัน) ข้าม · ตาม OpenSubIdx ของ VobSubParser.cs
pub fn spu_at(sub: &[u8], pos: usize) -> Option<Vec<u8>> {
    Some(spu_map(sub, pos)?.iter().map(|&i| sub[i]).collect())
}

/// ตำแหน่งในไฟล์ .sub ของทุกไบต์ใน SPU หนึ่งภาพ เรียงตามลำดับในภาพ · ใช้ตอนแก้ค่าในไฟล์ เพราะภาพหนึ่งภาพถูกแบ่งเป็นหลายแพ็ก
pub fn spu_map(sub: &[u8], pos: usize) -> Option<Vec<usize>> {
    let mut out: Vec<usize> = Vec::new();
    let mut want: Option<usize> = None;
    let mut sid: Option<u8> = None;
    let mut p = pos;
    let mut guard = 0;
    while p + 9 < sub.len() && guard < 4096 {
        guard += 1;
        if sub[p..p + 4] == [0, 0, 1, 0xBA] {
            // หัวแพ็กแบบ MPEG-2 ยาว 14 ไบต์บวกไบต์เติม · แบบ MPEG-1 ยาว 12
            p += if sub[p + 4] & 0xC0 == 0x40 {
                14 + (sub.get(p + 13).copied().unwrap_or(0) & 7) as usize
            } else {
                12
            };
            continue;
        }
        if sub.get(p..p + 3) != Some(&[0, 0, 1]) {
            return None;
        }
        let code = sub[p + 3];
        let len = be16(sub, p + 4);
        if code == 0xBE || code == 0xB9 {
            p += if code == 0xB9 { 4 } else { 6 + len };
            continue;
        }
        if code != 0xBD {
            p += 6 + len;
            continue;
        }
        let hdr = sub.get(p + 8).copied()? as usize;
        let ps = p + 9 + hdr;
        let id = *sub.get(ps)?;
        let end = (p + 6 + len).min(sub.len());
        p += 6 + len;
        if !(0x20..=0x3F).contains(&id) {
            continue;
        }
        if *sid.get_or_insert(id) != id {
            continue;
        }
        if ps < end {
            out.extend(ps + 1..end);
        }
        if want.is_none() && out.len() >= 2 {
            want = Some(((sub[out[0]] as usize) << 8) | sub[out[1]] as usize);
        }
        if let Some(n) = want
            && n >= 4
            && out.len() >= n
        {
            out.truncate(n);
            return Some(out);
        }
    }
    match want {
        Some(n) if n >= 4 && out.len() >= n => {
            out.truncate(n);
            Some(out)
        }
        _ => None,
    }
}

/// ซับหนึ่งภาพที่อ่านจาก VobSub
#[derive(Debug, Clone)]
pub struct VobShow {
    pub start: f64,
    pub end: Option<f64>,
    pub canvas: (u32, u32),
    /// ตำแหน่งบนจอของกรอบแสดงผล
    pub at: (u32, u32),
    pub forced: bool,
    /// ขนาดกรอบแสดงผล
    pub size: (u32, u32),
    /// ข้อมูลดิบของภาพ ไม่กี่ KB ต่อภาพ · วาดเป็นภาพตอนใช้ทีละภาพ
    pub spu: Vec<u8>,
    /// สีสี่ช่องตามจานสีของไฟล์
    pub colors: [[u8; 4]; 4],
}

impl VobShow {
    /// ภาพทั้งกรอบแสดงผลตามจานสีของไฟล์ · custom สีที่ผู้ใช้เลือกในหน้าต่างสีของ VobSub (แผน OCR ขั้น 11)
    pub fn picture(&self, custom: Option<[[u8; 4]; 4]>) -> image::RgbaImage {
        parse_spu(&self.spu).map_or_else(
            || image::RgbaImage::new(self.size.0, self.size.1),
            |spu| render(&self.spu, &spu, custom.unwrap_or(self.colors)),
        )
    }
}

/// ผลอ่านทั้งไฟล์ · broken ภาพที่ .idx บอกว่ามีแต่ใน .sub อ่านไม่ได้
#[derive(Debug, Clone, Default)]
pub struct VobRead {
    pub shows: Vec<VobShow>,
    pub broken: usize,
}

/// กรอบใหญ่กว่านี้ไม่มีในแผ่นจริง เป็นข้อมูลเสีย วาดแล้วกินแรมภาพละหลายสิบ MB
const MAX_AREA: (u32, u32) = (1920, 1152);

/// อ่านทุกภาพของภาษาที่เลือกจากไฟล์ .idx กับ .sub · ภาพที่เสียหรือเล็กผิดปกติตัดทิ้งแบบ MergeVobSubPacks ของ Subtitle Edit
/// เวลาจบใช้คำสั่งหยุดแสดงในภาพ ไม่มีใช้เวลาเริ่มของภาพถัดไป (ไม่เกิน 60 วินาทีแบบตัวดูซับรูปเดิม)
/// เก็บแค่ข้อมูลดิบ ไม่วาดทุกภาพไว้พร้อมกัน เดิมแผ่นที่ทุกภาพเต็มจอใช้แรมเกิน 2 GB (BUGS ข้อ 1526)
pub fn read(idx: &IdxFile, sub: &[u8], lang: usize, progress: &dyn Fn(f64)) -> VobRead {
    let Some(l) = idx
        .langs
        .get(lang)
        .filter(|l| !l.entries.is_empty())
        .or_else(|| idx.langs.iter().find(|l| !l.entries.is_empty()))
    else {
        return VobRead::default();
    };
    let mut broken = l.unread;
    // ขนาดจอไม่มีในไฟล์ เดาจากกรอบที่ไกลที่สุด ปัดเป็น 720 × 480 หรือ 720 × 576 แบบ DVD
    let mut out: Vec<VobShow> = Vec::with_capacity(l.entries.len());
    let total = l.entries.len().max(1);
    for (k, &(t, pos)) in l.entries.iter().enumerate() {
        if k % 50 == 0 {
            progress(k as f64 * 100.0 / total as f64);
        }
        let data = spu_at(sub, pos as usize);
        let Some((data, spu)) = data.and_then(|d| parse_spu(&d).map(|spu| (d, spu))) else {
            broken += 1;
            continue;
        };
        let (w, h) = (spu.area.2 - spu.area.0 + 1, spu.area.3 - spu.area.1 + 1);
        if w > MAX_AREA.0 || h > MAX_AREA.1 {
            broken += 1;
            continue;
        }
        if w <= 3 || h <= 2 {
            continue;
        }
        if spu.delay.is_some_and(|d| d < 0.1) && w <= 10 && h <= 10 {
            continue;
        }
        out.push(VobShow {
            start: t,
            end: spu.delay.filter(|d| *d > 0.0).map(|d| t + d),
            canvas: idx.size,
            at: (spu.area.0, spu.area.1),
            forced: spu.forced,
            size: (w, h),
            colors: spu_rgba(&spu, &idx.palette),
            spu: data,
        });
    }
    for i in 0..out.len() {
        if out[i].end.is_none()
            && let Some(n) = out.get(i + 1).map(|n| n.start)
            && n > out[i].start
            && n - out[i].start <= 60.0
        {
            out[i].end = Some(n);
        }
    }
    if idx.size.0 == 0 {
        let maxy = out.iter().map(|s| s.at.1 + s.size.1).max().unwrap_or(0);
        let maxx = out.iter().map(|s| s.at.0 + s.size.0).max().unwrap_or(0);
        let canvas = (maxx.max(720), if maxy > 480 { maxy.max(576) } else { 480 });
        for s in &mut out {
            s.canvas = canvas;
        }
    }
    progress(100.0);
    VobRead { shows: out, broken }
}

#[cfg(test)]
#[path = "vobsub_tests.rs"]
mod tests;

/// หาไฟล์กับแยกคู่ไฟล์ (แยกไฟล์ BUGS ข้อ 977.6)
#[path = "vobsub_files.rs"]
mod files;
pub use files::*;
