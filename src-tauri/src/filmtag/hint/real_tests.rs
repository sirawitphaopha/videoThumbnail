//! วัดกับหนังที่มีเฉลย รันเองเท่านั้น · บอกที่อยู่หนังกับไฟล์เฉลยทางตัวแปรของเครื่อง พิมพ์เฉพาะตัวเลข ไม่มีภาพหรือบทพูด
//! HINT_FILM ไฟล์หนัง · HINT_TRUTH ไฟล์เฉลย .md · HINT_HOME โฟลเดอร์ที่มี joytag whisper anime kotoba sounds · HINT_WORK ที่เก็บของที่ทำค้าง หยุดแล้วรันใหม่ทำต่อ
//! HINT_SET เช่น 5,two,sounds · HINT_SECONDS ทำแค่กี่วินาทีแรกของการจับเวลา
use std::path::PathBuf;
use std::sync::Arc;
use std::time::{Duration, Instant};

use super::film::{Film, Kit};
use super::kinds::{Hear, HintSet, Word};
use super::models::Models;
use super::notes::{Note, Notes};
use super::pace::Pace;
use super::spans::Seen;
use crate::app::testkit::tools;
use crate::filmtag::book::Place;
use crate::filmtag::map::{Maps, Site};
use crate::scene::head::head_of;

fn var(name: &str) -> Option<String> {
    std::env::var(name).ok().filter(|v| !v.is_empty())
}

fn seconds(text: &str) -> Option<f64> {
    let parts: Option<Vec<f64>> = text.trim().split(':').map(|p| p.parse().ok()).collect();
    let parts = parts.filter(|parts| parts.len() == 3)?;
    Some(parts.iter().fold(0.0, |all, part| all * 60.0 + part))
}

/// ชื่อท่าในเฉลยเป็นท่าหลัก · ท่าที่ไม่เสนอได้ชื่อเดิม นับเป็นท่าแต่ไม่มีทางถูก
fn main_of(name: &str) -> Option<&'static str> {
    let has = |word: &str| name.contains(word);
    if has("Reverse Cowgirl") {
        Some("Reverse Cowgirl")
    } else if has("Cowgirl") {
        Some("Cowgirl")
    } else if has("Doggy") || has("จากด้านหลัง") {
        Some("Doggy Style")
    } else if has("Missionary") || has("Mating Press") || has("Single Leg") {
        Some("Missionary")
    } else if has("Blowjob") {
        Some("Blowjob")
    } else if has("Lotus") || has("Scissors") || has("กรรไกร") {
        Some("อื่น")
    } else {
        None
    }
}

/// แบบย่อยของท่าเดียวกันที่ต่อกันห่างไม่เกินนี้นับเป็นช่วงเดียว แบบที่รายงานวัดไว้
const SAME: f64 = 30.0;

/// ช่วงจากตารางในไฟล์เฉลย | เวลา ถึง เวลา | ท่า |
fn truth(text: &str) -> Vec<(f64, f64, &'static str)> {
    let table = text.split("## ตารางเรียบร้อย").nth(1).unwrap();
    let row = |line: &str| {
        let mut cells = line.split('|').skip(1);
        let (from, to) = cells.next()?.trim().split_once(" ถึง ")?;
        Some((seconds(from)?, seconds(to)?, main_of(cells.next()?)?))
    };
    let mut out: Vec<(f64, f64, &'static str)> = vec![];
    for (from, to, name) in table.lines().filter_map(row) {
        match out.last_mut() {
            Some((_, end, last)) if *last == name && from - *end <= SAME => *end = to,
            _ => out.push((from, to, name)),
        }
    }
    out
}

struct Plain;

impl Site for Plain {
    fn tools(&self) -> PathBuf {
        tools()
    }
    fn closing(&self) -> bool {
        false
    }
    fn drawn(&self, _: &std::path::Path) {}
}

/// คะแนนต่อภาพแบบเดียวกับรายงาน ไม่นับภาพที่ห่างขอบช่วงไม่เกินสิบวินาที
fn measure(note: &Note, truth: &[(f64, f64, &str)]) {
    let look = note.raw.look.as_ref().unwrap();
    let edge = |at: f64| {
        truth
            .iter()
            .any(|(a, b, _)| (a - at).abs() <= 10.0 || (b - at).abs() <= 10.0)
    };
    let real = |at: f64| {
        truth
            .iter()
            .find(|(a, b, _)| (*a..=*b).contains(&at))
            .map(|t| t.2)
    };
    let said = |at: f64| {
        note.spans
            .iter()
            .find(|s| s.from <= at && at < s.to)
            .map(|s| s.name.as_str())
    };
    let (mut pose, mut pose_ok, mut mouth, mut mouth_ok, mut other, mut wrong) = (0, 0, 0, 0, 0, 0);
    for at in (0..look.shots.len())
        .map(|n| (n as f64 + 0.5) * f64::from(look.every))
        .filter(|at| !edge(*at))
    {
        match (real(at), said(at)) {
            (Some("Blowjob"), said) => {
                mouth += 1;
                mouth_ok += usize::from(said == Some("Blowjob"));
            }
            (real, said) => {
                other += 1;
                wrong += usize::from(said == Some("Blowjob"));
                if real.is_some() {
                    pose += 1;
                    pose_ok += usize::from(said == real);
                }
            }
        }
    }
    let share = |a: usize, b: usize| a as f64 * 100.0 / b.max(1) as f64;
    println!("ท่าหลัก {pose_ok}/{pose} = {:.1}%", share(pose_ok, pose));
    println!(
        "ใช้ปาก {mouth_ok}/{mouth} = {:.1}% ทักผิด {wrong}/{other} = {:.1}%",
        share(mouth_ok, mouth),
        share(wrong, other)
    );
    for span in &note.spans {
        let shots = (0..look.shots.len()).map(|n| (n as f64 + 0.5) * f64::from(look.every));
        let inside: Vec<f64> = shots
            .filter(|at| (span.from..span.to).contains(at))
            .collect();
        let right = inside
            .iter()
            .filter(|at| real(**at) == Some(span.name.as_str()))
            .count();
        println!(
            "{:>6.0} ถึง {:>6.0} {:<16} มั่นใจ {:.2} ไม่แน่ใจ {} ถูก {:.0}%",
            span.from,
            span.to,
            span.name,
            span.sure,
            span.unsure,
            share(right, inside.len())
        );
    }
}

#[test]
#[ignore = "ต้องบอกไฟล์หนังกับเฉลยเอง ใช้เวลาหลายสิบนาที"]
fn measure_a_film_with_known_answers() {
    let film = PathBuf::from(var("HINT_FILM").unwrap());
    let (home, work) = (
        PathBuf::from(var("HINT_HOME").unwrap()),
        PathBuf::from(var("HINT_WORK").unwrap()),
    );
    let set = var("HINT_SET").unwrap_or_else(|| "5".into());
    let has = |word: &str| set.split(',').any(|part| part == word);
    let set = HintSet {
        look: [5, 10].into_iter().find(|n| has(&n.to_string())),
        hear: if has("two") {
            Some(Hear::Two)
        } else {
            has("one").then_some(Hear::One)
        },
        sounds: has("sounds"),
    };
    let head = head_of(&tools(), &film, Duration::from_secs(60)).unwrap();
    let limit = var("HINT_SECONDS")
        .and_then(|s| s.parse().ok())
        .map(Duration::from_secs_f64);
    let since = Instant::now();
    let over = || limit.is_some_and(|limit| since.elapsed() > limit);
    let notes = Notes::new(work.join("ai"));
    let maps = Arc::new(Maps::new(work.join("map")));
    let seen = Film {
        key: "k".into(),
        place: Place {
            path: film.to_string_lossy().into(),
            size: std::fs::metadata(&film).unwrap().len(),
            duration: head.duration,
            ..Place::default()
        },
    };
    let done = Kit {
        tools: &tools(),
        models: &Models::new(home, work.join("models")),
        notes: &notes,
        pace: &Pace::open(&work.join("pace.json"), true),
        work: &work.join("work"),
        over: &over,
        cuts: &|| {
            let cuts = maps.cuts(&film, &Plain, &over)?;
            Ok(cuts
                .iter()
                .filter(|cut| cut.sure)
                .map(|cut| cut.at)
                .collect())
        },
        tell: &|p| {
            let pace = std::fs::read_to_string(work.join("pace.json")).unwrap_or_default();
            let _ = std::fs::write(
                work.join("ตอนนี้.txt"),
                format!("{p:?} {:.0} วินาที {pace}", since.elapsed().as_secs_f64()),
            );
        },
        saved: &|| {},
    }
    .run(&seen, set);
    println!("ผล {done:?} ใช้ {:.0} วินาที", since.elapsed().as_secs_f64());
    let Some(note) = notes.read("k").unwrap() else {
        return;
    };
    println!(
        "เส้นแบ่งซีน {:?}",
        maps.cuts(&film, &Plain, &|| false).unwrap()
    );
    let truth = truth(&std::fs::read_to_string(var("HINT_TRUTH").unwrap()).unwrap());
    if note.raw.look.is_some() {
        measure(&note, &truth);
        println!("เปลือย {:?}", note.bare);
    }
    for kind in [Word::In, Word::Out, Word::Climax] {
        let marks = note.marks.iter().filter(|m| m.kind == kind);
        println!(
            "{kind:?} {:?}",
            marks.map(|m| (m.at, m.heard)).collect::<Vec<_>>()
        );
    }
    for sound in &note.sounds {
        println!("{} {:?}", sound.name, sound.spans);
    }
}

/// คะแนนที่ตัวต้นแบบเก็บไว้ ผ่านตัวโหวตของเรา · HINT_SCORES ไฟล์ jsonl คั่นด้วย ; HINT_CUTS เส้นแบ่งซีนเป็นวินาที
#[test]
#[ignore = "ต้องบอกไฟล์คะแนนของตัวต้นแบบเอง"]
fn measure_the_scores_of_the_prototype() {
    let mut rows: Vec<(f64, serde_json::Value)> = vec![];
    for file in var("HINT_SCORES").unwrap().split(';') {
        let text = std::fs::read_to_string(file).unwrap();
        rows.extend(
            text.lines()
                .map(|line| serde_json::from_str::<(f64, serde_json::Value)>(line).unwrap()),
        );
    }
    rows.sort_by(|a, b| a.0.total_cmp(&b.0));
    let every = (rows[1].0 - rows[0].0) as u32;
    let score = |row: &serde_json::Value| {
        super::tags::NAMES.map(|name| (row[name].as_f64().unwrap_or(0.0) * 1000.0).round() as u16)
    };
    // สองไฟล์ของต้นแบบต่อกันไม่ตรงจังหวะ วางลงช่องที่ใกล้สุด
    let mut shots = vec![
        [0; super::tags::NAMES.len()];
        (rows.last().unwrap().0 / f64::from(every)) as usize + 1
    ];
    for (at, row) in &rows {
        shots[(at / f64::from(every)) as usize] = score(row);
    }
    let cuts: Vec<f64> = var("HINT_CUTS")
        .unwrap()
        .split(',')
        .map(|c| c.parse().unwrap())
        .collect();
    let duration = shots.len() as f64 * f64::from(every);
    let seen = Seen {
        every: f64::from(every),
        shots: &shots,
        cuts: &cuts,
        duration,
    };
    let note = Note {
        spans: seen.spans(None),
        raw: super::notes::Raw {
            look: Some(super::notes::Looked::new("ต้นแบบ", every, shots.clone())),
            ..Default::default()
        },
        ..Note::default()
    };
    measure(
        &note,
        &truth(&std::fs::read_to_string(var("HINT_TRUTH").unwrap()).unwrap()),
    );
}
