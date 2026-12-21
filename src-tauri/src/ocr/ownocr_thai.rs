//! ตัวอักษรไทยของตัวสอนเอง เรียงสระวรรณยุกต์ให้ถูก (normalize_thai) ชุดกลุ่มอักษรไทยที่ใช้สอนจากฟอนต์ แยกกลุ่มอักษร
//! แยกจาก ownocr.rs ตอนแก้ AUDIT 2026-12-12 ข้อ 66 (BUGS ข้อ 461.6 · ownocr.rs เกิน 450 บรรทัด) เนื้อโค้ดยกมาทั้งก้อน
use super::{THAI_ABOVE, THAI_BASES, THAI_BELOW};

/// เรียงอักขระไทยตามลำดับที่ภาษาไทยเก็บ ข้อความหน้าตาเหมือนกันจะได้ค้นคำเจอและตัวแก้คำรู้จัก (ผู้ช่วยตรวจทาน T12 · BUGS ข้อ 162.5)
/// ① นิคหิต (ตามด้วยวรรณยุกต์ได้) แล้วสระอา คือสระอำ "นํ้า" เป็น "น้ำ"
/// ② วรรณยุกต์ที่อยู่หลังสระอำ ย้ายไปก่อนสระอำ "นำ้" เป็น "น้ำ"
/// ③ สระเอสองตัวติดกันคือสระแอ "เเ" เป็น "แ"
/// ④ เครื่องหมายบนล่างของพยัญชนะตัวเดียวกัน สระบนล่างก่อน วรรณยุกต์กับทัณฑฆาตทีหลัง "ก่ี" เป็น "กี่" และตัวซ้ำติดกันเหลือตัวเดียว
pub fn normalize_thai(s: &str) -> String {
    let c: Vec<char> = s.chars().collect();
    let tone = |x: char| ('\u{e48}'..='\u{e4b}').contains(&x);
    let mut out: Vec<char> = Vec::with_capacity(c.len());
    let mut i = 0;
    while i < c.len() {
        if c[i] == '\u{e4d}' {
            let t = c.get(i + 1).copied().filter(|x| tone(*x));
            let k = i + 1 + t.is_some() as usize;
            if c.get(k) == Some(&'\u{e32}') {
                if let Some(t) = t {
                    out.push(t);
                }
                out.push('\u{e33}');
                i = k + 1;
                continue;
            }
        }
        // สระอาที่นิคหิตมาทีหลัง (า ํ · า ํ วรรณยุกต์ · า วรรณยุกต์ ํ) นิคหิตอยู่เหนือสระอามากกว่าพยัญชนะในบางฟอนต์ เรียงสลับ รวมเป็นสระอำ
        // วรรณยุกต์ย้ายไปก่อนสระอำ (AUDIT 2026-12-12 ข้อ 66 · เดิมรวมแค่แบบนิคหิตมาก่อนสระอา "น้ำ" "ทำ" อ่านได้เป็นสระอาตามด้วยนิคหิต)
        if c[i] == '\u{e32}' {
            let (a, b) = (c.get(i + 1).copied(), c.get(i + 2).copied());
            let hit = match (a, b) {
                (Some('\u{e4d}'), Some(t)) if tone(t) => Some((Some(t), 3)),
                (Some('\u{e4d}'), _) => Some((None, 2)),
                (Some(t), Some('\u{e4d}')) if tone(t) => Some((Some(t), 3)),
                _ => None,
            };
            if let Some((t, n)) = hit {
                if let Some(t) = t
                    && !out.last().is_some_and(|x| tone(*x))
                {
                    out.push(t);
                }
                out.push('\u{e33}');
                i += n;
                continue;
            }
        }
        if c[i] == '\u{e40}' && c.get(i + 1) == Some(&'\u{e40}') {
            out.push('\u{e41}');
            i += 2;
            continue;
        }
        // วรรณยุกต์ตามหลังสระอำ ย้ายไปก่อนสระอำ
        if tone(c[i]) && out.last() == Some(&'\u{e33}') {
            // ย้ายมาไฟล์ใหม่แล้วเลิก unwrap (ราวกั้น Rust) · out.last() เป็นสระอำอยู่แล้ว pop ได้เสมอ
            if let Some(am) = out.pop() {
                if !out.last().is_some_and(|x| tone(*x)) {
                    out.push(c[i]);
                }
                out.push(am);
            }
            i += 1;
            continue;
        }
        out.push(c[i]);
        i += 1;
    }
    // เรียงเครื่องหมายบนล่างที่ติดกันของพยัญชนะตัวเดียวกัน
    let rank = |x: char| match x {
        '\u{e31}' | '\u{e34}'..='\u{e3a}' | '\u{e47}' => Some(0),
        '\u{e48}'..='\u{e4c}' => Some(1),
        '\u{e4d}' | '\u{e4e}' => Some(1),
        _ => None,
    };
    let mut res = String::with_capacity(s.len());
    let mut k = 0;
    while k < out.len() {
        if rank(out[k]).is_none() {
            res.push(out[k]);
            k += 1;
            continue;
        }
        let mut j = k;
        while j < out.len() && rank(out[j]).is_some() {
            j += 1;
        }
        let mut run = out[k..j].to_vec();
        run.sort_by_key(|x| rank(*x));
        run.dedup();
        res.extend(run);
        k = j;
    }
    res
}

/// พยางค์ที่ใช้ฝึก · ตัวหลักเดี่ยวทุกตัว พยัญชนะกับสระล่าง สระบน วรรณยุกต์ สระบนซ้อนวรรณยุกต์ (วรรณยุกต์ชั้นบน) และสระอำ
pub fn thai_clusters() -> Vec<String> {
    let mut v: Vec<String> = THAI_BASES.chars().map(|c| c.to_string()).collect();
    for m in THAI_BELOW.chars().chain(THAI_ABOVE.chars()) {
        v.push(format!("ก{m}"));
    }
    for up in ['\u{e34}', '\u{e35}', '\u{e36}', '\u{e37}'] {
        for t in ['\u{e48}', '\u{e49}', '\u{e4a}', '\u{e4b}', '\u{e4c}'] {
            v.push(format!("ก{up}{t}"));
        }
    }
    for t in ['\u{e48}', '\u{e49}', '\u{e4a}', '\u{e4b}'] {
        v.push(format!("ป{t}"));
        v.push(format!("น{t}\u{e33}"));
    }
    v.push("กำ".into());
    v.push("ป\u{e38}\u{e48}".into());
    v.push("'".into());
    v.push("\"".into());
    v
}

/// แยกพยางค์เป็นตัวหลัก ก้อนล่าง ก้อนบน (บนเรียงจากล่างขึ้นบน) · สระอำเป็นนิคหิตบนกับสระอาหลัก
pub fn split_cluster(s: &str) -> (Vec<String>, Vec<String>, Vec<String>) {
    let (mut b, mut lo, mut up) = (vec![], vec![], vec![]);
    let mut tail = vec![];
    for c in s.chars() {
        if c == '\u{e33}' {
            up.push("\u{e4d}".to_string());
            tail.push("\u{e32}".to_string());
        } else if THAI_BELOW.contains(c) {
            lo.push(c.to_string());
        } else if THAI_ABOVE.contains(c) {
            up.push(c.to_string());
        } else {
            b.push(c.to_string());
        }
    }
    // นิคหิตของสระอำอยู่ใต้วรรณยุกต์ (นิคหิตก่อน)
    if up.len() > 1
        && up.last().map(|s| s.as_str()) == Some("\u{e4d}")
        && let Some(n) = up.pop()
    {
        up.insert(0, n);
    }
    b.extend(tail);
    (b, lo, up)
}
