//! แบ่งซีนใหญ่จากแผ่นภาพของแผนที่ ไม่ใช้โมเดล (BUGS ข้อ 1231 · แผนขั้น 5) ไม่แตะไฟล์หนัง
//! จอดำสั้น ๆ คั่นกลาง คือเปลี่ยนห้องแน่ · สีสองข้างต่างกันชัดแต่ไม่มีจอดำ คือน่าจะเปลี่ยน
//! ลองกับ 12 เรื่องที่มีจุดจริง เจอ 29 จาก 34 จุด สองเรื่องที่เฉลยไว้ครบหกจุด (รายงานลองโมเดลหาฉาก ข้อ 3.4 กับสคริปต์ split.mjs)
use std::path::Path;

use image::RgbImage;
use serde::{Deserialize, Serialize};

use super::sheets::{COLS, PER, Sheets, file_of};

/// ช่องแบ่งเป็นตาราง 3 × 3 ช่องละสามค่า ความสว่าง แดงเทียบน้ำเงิน เขียวเทียบที่เหลือ กับค่ากลางของทั้งภาพ
const PARTS: u32 = 3;
const TONES: usize = 30;

/// มืดกว่านี้คือจอดำ สองข้างต้องสว่างกว่าหนึ่งเท่าครึ่ง ไม่งั้นเป็นเรื่องที่ถ่ายมืดทั้งเรื่อง
pub const DARK: f64 = 0.06;
const BRIGHTER: f64 = 1.5;
/// มืดนานกว่านี้ไม่ใช่รอยคั่น วินาที
const DARK_LONG: f64 = 21.0;
/// ภาพมืดห่างกันไม่เกินนี้เป็นรอยเดียวกัน
const DARK_JOIN: f64 = 15.0;
/// ดูความสว่างสองข้างไกลเท่านี้
const DARK_SIDE: f64 = 36.0;
/// เทียบสีสองข้างไกลเท่านี้
const TONE_SIDE: f64 = 120.0;
/// สีต่างเท่านี้น่าจะเปลี่ยนห้อง ต่างเกินเส้นที่สองถือว่าแน่
const MAYBE: f64 = 0.45;
const SURE: f64 = 1.0;
/// เส้นจากสีห่างกันอย่างน้อยเท่านี้
const APART: f64 = 300.0;
/// ใกล้จอดำกว่านี้เป็นจุดเดียวกัน
const NEAR: f64 = 120.0;
/// ต้นเรื่องเป็นโลโก้ ท้ายเรื่องเป็นเครดิต
const HEAD: f64 = 30.0;
const TAIL: f64 = 60.0;

/// เส้นแบ่งซีน · sure ใช้เป็นหัวซีนได้เลย ไม่ sure เป็นขีดจาง ๆ ให้กดรับ
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
pub struct Cut {
    pub at: f64,
    pub sure: bool,
}

/// หน้าตาของช่องหนึ่งช่อง
#[derive(Clone, Debug, PartialEq)]
pub struct Look {
    light: f64,
    tone: [f64; TONES],
}

/// อ่านสีของช่องที่มุมซ้ายบนอยู่ตรง x y
pub fn look_at(sheet: &RgbImage, x: u32, y: u32, size: [u32; 2]) -> Look {
    let [w, h] = size;
    let mut sums = [[0f64; 3]; (PARTS * PARTS) as usize];
    let mut counts = [0f64; (PARTS * PARTS) as usize];
    let mut light = 0.0;
    // ทุกสี่จุดพอแล้ว ภาพเล็กย่อแบบเฉลี่ยมาแล้ว
    for dy in (0..h).step_by(2) {
        for dx in (0..w).step_by(2) {
            let Some(pixel) = sheet.get_pixel_checked(x + dx, y + dy) else {
                continue;
            };
            let [r, g, b] = pixel.0.map(|v| f64::from(v) / 255.0);
            let sum = r + g + b + 0.05;
            let part = (dy * PARTS / h * PARTS + dx * PARTS / w) as usize;
            let tones = [
                (r + g + b) / 3.0 * 0.7,
                (r - b) / sum * 2.0,
                (g - (r + b) / 2.0) / sum * 3.0,
            ];
            if let (Some(sums), Some(count)) = (sums.get_mut(part), counts.get_mut(part)) {
                for (sum, tone) in sums.iter_mut().zip(tones) {
                    *sum += tone;
                }
                *count += 1.0;
            }
            light += (r + g + b) / 3.0;
        }
    }
    let all: f64 = counts.iter().sum();
    let mut tone = [0f64; TONES];
    let (whole, parts) = tone.split_at_mut(3);
    for ((sums, count), part) in sums.iter().zip(counts).zip(parts.chunks_mut(3)) {
        for ((sum, out), whole) in sums.iter().zip(part).zip(&mut *whole) {
            let mean = sum / count.max(1.0);
            // ค่ากลางทั้งภาพหนักกว่ารายช่อง มุมกล้องเปลี่ยนในห้องเดิมจึงมีผลน้อย
            *whole += mean / f64::from(PARTS * PARTS) * 3.0;
            *out = mean * 0.25;
        }
    }
    Look {
        light: light / all.max(1.0),
        tone,
    }
}

/// ของทั้งเรื่องจากแผ่นที่ทำไว้ แผ่นไหนอ่านไม่ได้ข้ามไป
pub fn divide(home: &Path, have: &Sheets) -> Vec<Cut> {
    let mut times: Vec<f64> = vec![];
    let mut looks: Vec<Look> = vec![];
    for (n, page) in have.times.chunks(PER).enumerate() {
        let Ok(sheet) = image::open(file_of(home, n)) else {
            continue;
        };
        let sheet = sheet.to_rgb8();
        for (i, at) in (0u32..).zip(page) {
            let (column, row) = (i % COLS as u32, i / COLS as u32);
            let [w, h] = have.tile;
            times.push(*at);
            looks.push(look_at(&sheet, column * w, row * h, have.tile));
        }
    }
    split(&times, &looks, &have.dark)
}

fn middle(values: &mut [f64]) -> Option<f64> {
    values.sort_by(f64::total_cmp);
    values.get(values.len() / 2).copied()
}

/// times เรียงแล้ว ยาวเท่า looks · black เวลาที่เป็นจอดำ เรียงแล้ว
pub fn split(times: &[f64], looks: &[Look], black: &[f64]) -> Vec<Cut> {
    let shots: Vec<(f64, &Look)> = times.iter().copied().zip(looks).collect();
    let Some(end) = shots.last().map(|(at, _)| *at) else {
        return vec![];
    };
    let inside = |at: f64| at >= HEAD && at <= end - TAIL;
    let mut cuts: Vec<Cut> = dark(&shots, black)
        .into_iter()
        .filter(|at| inside(*at))
        .map(|at| Cut { at, sure: true })
        .collect();
    let mut seen = 0;
    let mut picked: Vec<f64> = vec![];
    for (much, at) in changes(&shots) {
        if much < MAYBE {
            break;
        }
        if !inside(at) || picked.iter().any(|p| (p - at).abs() <= APART) {
            continue;
        }
        picked.push(at);
        if cuts.iter().all(|cut| (cut.at - at).abs() > NEAR) {
            let sure = much >= SURE;
            cuts.push(Cut { at, sure });
        }
        seen += 1;
        if seen == 25 {
            break;
        }
    }
    cuts.sort_by(|a, b| a.at.total_cmp(&b.at));
    cuts
}

/// กลางรอยจอดำทุกรอย
fn dark(shots: &[(f64, &Look)], black: &[f64]) -> Vec<f64> {
    let mut runs: Vec<(f64, f64)> = vec![];
    for at in black {
        match runs.last_mut() {
            Some((_, last)) if at - *last <= DARK_JOIN => *last = *at,
            _ => runs.push((*at, *at)),
        }
    }
    let bright = |from: f64, to: f64| {
        let near = shots.iter().filter(|(at, _)| (from..=to).contains(at));
        let mut lights: Vec<f64> = near.map(|(_, look)| look.light).collect();
        middle(&mut lights).is_some_and(|light| light > DARK * BRIGHTER)
    };
    runs.into_iter()
        .filter(|(from, to)| to - from <= DARK_LONG)
        .filter(|(from, to)| {
            bright(from - DARK_SIDE, from - 0.001) && bright(to + 0.001, to + DARK_SIDE)
        })
        .map(|(from, to)| f64::midpoint(from, to))
        .collect()
}

/// ต่างเกือบเท่าจุดสูงสุดถือว่าเป็นยอดเดียวกัน
const TOP: f64 = 0.98;

/// ทุกจุดกับความต่างของสีสองข้าง ต่างมากก่อน · จุดที่ให้คือกลางของยอด ค่ากลางของสีทำให้ยอดแบนได้ยาวเป็นนาที
fn changes(shots: &[(f64, &Look)]) -> Vec<(f64, f64)> {
    let tone_of = |side: &[(f64, &Look)]| -> Option<[f64; TONES]> {
        let mut out = [0f64; TONES];
        for (i, out) in out.iter_mut().enumerate() {
            let mut one: Vec<f64> = side
                .iter()
                .filter_map(|(_, look)| look.tone.get(i).copied())
                .collect();
            *out = middle(&mut one)?;
        }
        Some(out)
    };
    let mut all: Vec<(f64, f64)> = vec![];
    for (at, _) in shots {
        let first = shots.partition_point(|(t, _)| *t < at - TONE_SIDE);
        let here = shots.partition_point(|(t, _)| *t < *at);
        let last = shots.partition_point(|(t, _)| *t <= at + TONE_SIDE);
        let sides = (shots.get(first..here), shots.get(here + 1..last));
        let (Some(before), Some(after)) = sides else {
            continue;
        };
        if let (Some(before), Some(after)) = (tone_of(before), tone_of(after)) {
            let far = before.iter().zip(after).map(|(a, b)| (a - b).powi(2));
            all.push((far.sum::<f64>().sqrt(), *at));
        }
    }
    let mut peaks: Vec<(f64, f64)> = vec![];
    for (i, (much, at)) in all.iter().enumerate() {
        let near = |(m, t): &&(f64, f64)| *m >= much * TOP && (t - at).abs() <= TONE_SIDE;
        let (left, right) = all.split_at(i);
        let first = left.iter().rev().take_while(near).last();
        let last = right.iter().take_while(near).last();
        let from = first.map_or(*at, |(_, t)| *t);
        peaks.push((*much, f64::midpoint(from, last.map_or(*at, |(_, t)| *t))));
    }
    peaks.sort_by(|a, b| b.0.total_cmp(&a.0));
    peaks
}

#[cfg(test)]
#[path = "cuts_tests.rs"]
mod tests;
