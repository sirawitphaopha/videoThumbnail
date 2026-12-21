//! รวมผลแปลงเป็นรายคน แล้วติดป้ายความมั่นใจแบบเครตตัดปก (BUGS ข้อ 943.3 943.5)
//! มั่นใจ = ชื่อตัวอังกฤษ หรือแบ่งได้และมีเว็บอื่นเขียนตรงเสียง ไม่มีเว็บไหนเขียนเป็นชื่ออื่น · ชื่อเดียวสั้นที่ทุกเว็บก็เขียนคำเดียว
//! ต้องตรวจสอบ = แบ่งได้แต่มีเว็บเขียนต่าง ไม่มีเว็บยืนยัน หรือได้นามสกุลจากการเดา · ไม่มั่นใจ = แบ่งนามสกุลไม่ได้

use serde::Serialize;

use super::common::{no_space, same_name, to_hira};
use super::pipeline::{Person, Ver, first_paren};

/// นักแสดงหนึ่งคนรวมทุกเรื่อง
#[derive(Serialize, Clone, Debug, Default)]
pub struct Summary {
    pub kanji: String,
    pub kana: String,
    pub codes: Vec<String>,
    pub romajis: Vec<String>,
    pub hows: Vec<String>,
    pub diff: Vec<String>,
    pub agree: Vec<String>,
    pub written: Vec<String>,
    /// ชื่อในวงเล็บ (คันจิ ชื่อโรมันที่ได้)
    pub olds: Vec<(String, String)>,
    /// เสียงเดียวกันแต่สะกดเสียงยาวต่าง (รายงานตรวจทานข้อ 11)
    pub long_vowel: Vec<String>,
    pub level: String,
    pub why: String,
}

fn add(v: &mut Vec<String>, s: &str) {
    if !v.iter().any(|x| x == s) {
        v.push(s.to_string());
    }
}

/// รวมเป็นรายคนตามคันจิกับคานะ เรียงตามลำดับที่เจอครั้งแรก แล้วติดป้าย
pub fn summarize(ver: Ver, people: &[Person]) -> Vec<Summary> {
    let mut out: Vec<Summary> = vec![];
    for p in people {
        let i = out
            .iter()
            .position(|q| q.kanji == p.kanji && q.kana == p.kana)
            .unwrap_or_else(|| {
                out.push(Summary {
                    kanji: p.kanji.clone(),
                    kana: p.kana.clone(),
                    ..Summary::default()
                });
                out.len() - 1
            });
        let q = &mut out[i];
        q.codes.push(p.code.clone());
        add(&mut q.romajis, &p.romaji);
        add(
            &mut q.hows,
            if p.how.is_empty() {
                "แบ่งไม่ได้"
            } else {
                &p.how
            },
        );
        for d in &p.diff {
            add(&mut q.diff, d);
        }
        for a in &p.agree {
            add(&mut q.agree, a);
        }
        for (_, w) in &p.written {
            add(&mut q.written, &first_paren(ver, w));
        }
        for d in &p.long_vowel {
            add(&mut q.long_vowel, d);
        }
        for o in &p.olds {
            // ชื่อเดียวกันเรื่องหลังเขียนทับ แบบ Map ของสคริปต์เดิม
            match q.olds.iter_mut().find(|(k, _)| *k == o.kanji) {
                Some(e) => o.romaji.clone_into(&mut e.1),
                None => q.olds.push((o.kanji.clone(), o.romaji.clone())),
            }
        }
    }
    for q in &mut out {
        let (level, why) = level_of(q);
        q.level = level.to_string();
        q.why = why;
    }
    out
}

/// ป้ายความมั่นใจกับเหตุผล
fn level_of(q: &Summary) -> (&'static str, String) {
    let romaji = q.romajis.first().cloned().unwrap_or_default();
    // เขียนชื่อในวงเล็บ หรือเขียนเสียงเดียวกันแต่ติดกัน ไม่นับว่าขัดกัน · Javinizer เขียนต่างแต่มีเว็บอื่นยืนยันแล้วไม่นับ
    let site_agree = q.agree.iter().any(|s| s != "Javinizer");
    let real: Vec<&String> = q
        .diff
        .iter()
        .filter(|d| {
            !d.contains("(ชื่อในวงเล็บ)")
                && !d.contains("(ติดกัน)")
                && !(site_agree && d.starts_with("Javinizer"))
        })
        .collect();
    if q.hows.iter().any(|h| h == "ชื่อตัวอังกฤษ") {
        return ("มั่นใจ", "ชื่อตัวอังกฤษที่เขาใช้อยู่แล้ว".into());
    }
    if !romaji.contains(char::is_whitespace) {
        // ชื่อเดียวจริงสั้น (らんか さちこ ひとみ) · ยาวกว่า 4 ตัวที่เว็บเขียนติดกันคือเว็บก็แบ่งไม่ได้ (今村日那乃)
        let short = to_hira(&no_space(&q.kana)).chars().count() <= 4;
        let single = short
            && !q.written.is_empty()
            && q.written
                .iter()
                .all(|w| !w.contains(char::is_whitespace) && same_name(w, &romaji));
        return if single {
            ("มั่นใจ", "ชื่อเดียว ทุกเว็บก็เขียนคำเดียว".into())
        } else {
            ("ไม่มั่นใจ", "แบ่งนามสกุลกับชื่อต้นไม่ได้".into())
        };
    }
    if q.hows.iter().any(|h| h == "นามสกุลจากคลัง") {
        return ("ต้องตรวจสอบ", "นามสกุลเดาจากคนอื่นในคลัง ไม่มีเว็บยืนยัน".into());
    }
    if let Some(h) = q.hows.iter().find(|h| h.starts_with("นามสกุลจาก Javinizer"))
    {
        return ("ต้องตรวจสอบ", format!("{h} ไม่มีเว็บยืนยัน"));
    }
    if !real.is_empty() {
        let list: Vec<&str> = real.iter().map(|s| s.as_str()).collect();
        return ("ต้องตรวจสอบ", format!("มีเว็บเขียนต่าง {}", list.join(" · ")));
    }
    if q.agree.is_empty() {
        return ("ต้องตรวจสอบ", "ไม่มีเว็บอื่นเขียนชื่อนี้ยืนยัน".into());
    }
    ("มั่นใจ", format!("ตรงกับ {}", q.agree.join(" ")))
}
