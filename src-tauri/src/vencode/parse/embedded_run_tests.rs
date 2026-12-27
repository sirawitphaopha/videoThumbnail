//! เข้ารหัสจริงแล้วอ่านค่าที่ตัวเข้ารหัสฝังกลับมา เข้ารหัสซ้ำด้วยค่าที่อ่านได้ต้องใช้ค่าเดียวกันทุกตัว (BUGS ข้อ 1075 · รายงานข้อ 4.7)
//! ตั้งครั้งละหลายช่อง ไม่ใช่การลองว่า ffmpeg รับค่าไหน (scripts/check-encode-values.mjs ทำแล้ว)
use std::collections::BTreeMap;
use std::path::Path;
use std::sync::Mutex;

use super::embedded::{Embedded, of_file};
use super::embedded_step::OF_FILM;
use super::*;
use crate::app::testkit::{TempDir, tools};
use crate::app::tools::{run_tool_timeout, tool_succeeded};
use crate::vencode::fields::{self, Field, Kind, Usable};
use crate::vencode::params;
use crate::vencode::pieces::Line;
use crate::vencode::testkit::{PATIENCE, try_all};

type Values = BTreeMap<String, String>;

/// เข้ารหัสแล้วอ่านค่ากลับ · ไม่มีคือตัวเข้ารหัสไม่รับค่าชุดนี้
fn encoded(encoder: &str, set: &Values, out: &Path) -> Option<Embedded> {
    let codec = codecs::find(encoder).unwrap();
    let mut line = Line::default();
    line.own(
        "-nostdin -v error -y -f lavfi -i testsrc2=s=640x360:r=24:d=1 -frames:v 24 -c:v"
            .split(' ')
            .map(String::from),
    );
    line.own([codec.lib.to_string()]);
    params::add(&mut line, codec, set, &[], &|_| String::new());
    line.own([out.to_string_lossy().into()]);
    let made = run_tool_timeout(&tools(), "ffmpeg", line.words(), PATIENCE).unwrap();
    if !tool_succeeded("ffmpeg", &made.status) {
        return None;
    }
    // ปิด info แล้วตัวเข้ารหัสไม่ฝังอะไรเลย
    of_file(&tools(), out, EncodeSpec::default()).ok()
}

/// ค่าหนึ่งค่าที่ต่างจากค่าตั้งต้น ใกล้กลางช่วง ไม่ให้หลายช่องรวมกันแล้วสุดโต่ง
fn other(f: &Field, usual: &Values) -> Option<String> {
    let now = usual.get(&f.name).map_or("", String::as_str);
    match f.kind {
        Kind::Switch => Some(if now == f.on {
            f.off.clone()
        } else {
            f.on.clone()
        }),
        Kind::Choice => f.choices.iter().map(|c| c.value.clone()).find(|v| v != now),
        Kind::Number => {
            let min = f.span.min.unwrap_or(0.0);
            let top = f.span.max.unwrap_or(min + 8.0);
            let step = if top - min > 2.0 { 1.0 } else { 0.5 };
            [min + step, min + 2.0 * step]
                .into_iter()
                .filter(|v| *v <= top)
                .map(|v| format!("{v}"))
                .find(|v| v != now)
        }
        Kind::Parts => Some("1:2".into()),
        Kind::Text | Kind::File | Kind::Matrix | Kind::Times => None,
    }
}

/// ตั้งค่าทีละกลุ่ม → ไฟล์ → อ่านค่าที่ฝัง → เข้ารหัสด้วยค่าที่อ่านได้ → ไฟล์ที่สองต้องฝังข้อความเดียวกันทุกตัวอักษร
/// ไม่เทียบทีละช่องกับที่ตั้ง เพราะตัวเข้ารหัสปรับค่าที่ขัดกันเองและไม่ได้ฝังบางค่า สิ่งที่ต้องเหมือนคือค่าที่ใช้จริง
fn check_all(encoder: &str) {
    let sheet = fields::of(encoder).unwrap();
    let usual = sheet.values("medium", "");
    let ready = |f: &&Field| {
        f.usable == Usable::Yes
            && f.bind.is_empty()
            // เรื่องของหนังไฟล์นั้น ตั้งใจไม่ให้ตามมา (AUDIT encode ข้อ 4)
            && !OF_FILM.contains(&f.name.as_str())
            && !["preset", "tune", "profile"].contains(&f.name.as_str())
    };
    let all: Vec<(String, String)> = sheet
        .fields
        .iter()
        .filter(ready)
        .filter_map(|f| Some((f.name.clone(), other(f, &usual)?)))
        .collect();
    let dir = TempDir::new("venc-inside");
    // กระจายช่องที่อยู่ติดกันไปคนละกลุ่ม ช่องข้างกันมักขัดกันเอง
    let groups = all.len().div_ceil(8);
    let sets: Vec<(usize, Values)> = (0..groups)
        .map(|g| (g, all.iter().skip(g).step_by(groups).cloned().collect()))
        .collect();
    let refused = Mutex::new(vec![]);
    let bad = try_all(&sets, |(g, set)| {
        let again = |name: &str, set: &Values| {
            let file = |n| dir.path().join(format!("{g}-{name}-{n}.mkv"));
            let first = encoded(encoder, set, &file(1))?;
            let second = encoded(encoder, &first.spec.video.params, &file(2));
            Some(apart(set, &first, second.as_ref()))
        };
        if let Some(bad) = again("all", set) {
            return bad.map_or(Ok(()), Err);
        }
        // ค่าบางคู่ใช้ด้วยกันไม่ได้ แยกทีละค่า · ค่าที่ต้องมีภาพหรือค่าอื่นแบบเฉพาะไม่รับแม้อยู่ตัวเดียว
        let mut bad = vec![];
        for (name, value) in set {
            match again(name, &Values::from([(name.clone(), value.clone())])) {
                Some(more) => bad.extend(more),
                None => refused.lock().unwrap().push(name.clone()),
            }
        }
        if bad.is_empty() {
            Ok(())
        } else {
            Err(bad.join("\n"))
        }
    });
    assert!(
        bad.is_empty(),
        "ลอง {} ค่า ไม่ตรง\n{}",
        all.len(),
        bad.join("\n")
    );
    let refused = refused.into_inner().unwrap();
    assert!(refused.len() * 12 < all.len(), "ไม่ได้ลอง {refused:?}");
}

/// คิดจากจำนวนเธรดของเครื่อง หรือ x265 เลือกเองจาก preset โดยไม่มีช่องให้ตั้ง · cll ปิดแล้วแค่ไม่เขียนชื่อ จึงไม่รู้ว่าปิด
const OWN_BUSINESS: [&str; 7] = [
    "threads",
    "lookahead_threads",
    "slices",
    "frame-threads",
    "numa-pools",
    "mcstf-ref-range",
    "cll",
];

/// คำที่ต่างกันของข้อความที่ฝังในสองไฟล์
fn apart(set: &Values, first: &Embedded, second: Option<&Embedded>) -> Option<String> {
    let Some(second) = second else {
        return Some(format!(
            "{set:?}\n  อ่านได้ {:?} ตัวเข้ารหัสไม่รับ",
            first.spec.video.params
        ));
    };
    let words = |e: &Embedded| -> Vec<String> {
        let all = e.text.split(" / ");
        all.filter(|w| !OWN_BUSINESS.contains(&w.split('=').next().unwrap()))
            .map(String::from)
            .collect()
    };
    let (a, b) = (words(first), words(second));
    let only = |a: &[String], b: &[String]| -> Vec<String> {
        a.iter().filter(|w| !b.contains(w)).cloned().collect()
    };
    let (gone, new) = (only(&a, &b), only(&b, &a));
    (gone != new).then(|| format!("{set:?}\n  ไฟล์แรก {gone:?} ไฟล์ที่สอง {new:?}"))
}

#[test]
fn x264_values_come_back_from_the_file() {
    check_all("x264");
}

#[test]
fn x265_values_come_back_from_the_file() {
    check_all("x265");
}
