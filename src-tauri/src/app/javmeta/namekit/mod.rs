//! ตัวแปลงชื่อนักแสดงจากคำอ่านคานะเป็นอักษรโรมัน สามรุ่นแยกกัน (BUGS ข้อ 943.5 943.6)
//! ยกจาก src/lib/kana.ts กับ scripts/proto-720-names.mjs · ไม่เรียกค่าตั้งหรือหน้าต่างของโปรแกรม แยกออกเป็นเครตได้ภายหลัง
//! รุ่น 1 ตัวเดิมที่แปลงรอบแรก · รุ่น 2 แก้ 5 ข้อจากคลังทดสอบ · รุ่น 3 รุ่น 2 ต่อคลังชื่อของ Javinizer
//! ผลรุ่น 1 กับ 2 ล็อกไว้ ห้ามแก้ตรรกะของ v1.rs v2.rs · รุ่นใหม่ทำไฟล์ใหม่

pub mod common;
pub mod library;
pub mod persons;
pub mod pipeline;
pub mod select;
pub mod v1;
pub mod v2;
pub mod v3;

use std::path::PathBuf;
use std::sync::LazyLock;

use serde::Serialize;

use pipeline::{Library, Ver, convert};
use v3::Javinizer;

/// ตาราง Javinizer อ่านครั้งเดียว ใช้ไฟล์เดียวกับรายชื่อตั้งต้น
static JAVINIZER: LazyLock<Javinizer> = LazyLock::new(|| Javinizer::parse(super::names_seed::CSV));

/// เลขรุ่นจากหน้าจอ · นอกช่วงใช้รุ่นล่าสุด
pub fn ver_of(n: u8) -> Ver {
    match n {
        1 => Ver::V1,
        2 => Ver::V2,
        _ => Ver::V3,
    }
}

/// ชื่อที่แปลงได้กับวิธีที่แบ่ง
#[derive(Serialize, Debug, PartialEq, Eq)]
pub struct NameReading {
    pub romaji: String,
    pub how: String,
}

/// แปลงชื่อนักแสดงหนึ่งคนตามรุ่นที่เลือก · hints คือชื่อโรมันที่เว็บอื่นเขียนให้คนเดียวกัน
pub fn reading(ver: Ver, kana: &str, kanji: &str, hints: &[String]) -> NameReading {
    let mut hints = hints.to_vec();
    if ver == Ver::V3 {
        let jv = JAVINIZER.name_of(kanji, kana);
        if !jv.is_empty() {
            hints.push(jv);
        }
    }
    let (romaji, how) = pipeline::read_name(ver, kanji, kana, &hints);
    NameReading { romaji, how }
}

/// คำสั่งหน้าจอ แปลงชื่อหนึ่งคน · ver 1 2 3
#[tauri::command]
pub fn jav_name_reading(kana: String, kanji: String, hints: Vec<String>, ver: u8) -> NameReading {
    reading(ver_of(ver), &kana, &kanji, &hints)
}

/// ผลแปลงทั้งคลังที่เขียนลงไฟล์
#[derive(Serialize)]
struct Written<'a> {
    ver: u8,
    persons: &'a [persons::Summary],
    #[serde(rename = "noKana")]
    no_kana: &'a [String],
    extras: usize,
}

/// แปลงข้อมูลที่ดึงมาทั้งคลัง (โฟลเดอร์ที่มี ข้อมูล/<เว็บ>.jsonl) เขียนผลลง <dir>/ตัวแปลง/rust-v<รุ่น>/ชื่อนักแสดง.json
/// คืนจำนวนคนตามป้าย มั่นใจ ต้องตรวจสอบ ไม่มั่นใจ · ใช้เทียบผลกับตัวแปลงเดิมของสคริปต์
pub fn convert_library(dir: &std::path::Path, ver: Ver) -> Result<[usize; 3], String> {
    let lib = Library::load(dir)?;
    let done = convert(&lib, ver, &JAVINIZER);
    let list = persons::summarize(ver, &done.people);
    let n = ver as u8;
    let out_dir = dir.join("ตัวแปลง").join(format!("rust-v{n}"));
    std::fs::create_dir_all(&out_dir)
        .map_err(|e| format!("สร้าง {} ไม่ได้ {e}", out_dir.display()))?;
    let body = Written {
        ver: n,
        persons: &list,
        no_kana: &done.no_kana,
        extras: done.extras,
    };
    let text = serde_json::to_string_pretty(&body).map_err(|e| e.to_string())?;
    let f = out_dir.join("ชื่อนักแสดง.json");
    std::fs::write(&f, text).map_err(|e| format!("เขียน {} ไม่ได้ {e}", f.display()))?;
    let count = |l: &str| list.iter().filter(|q| q.level == l).count();
    Ok([count("มั่นใจ"), count("ต้องตรวจสอบ"), count("ไม่มั่นใจ")])
}

/// คำสั่งหน้าจอ แปลงทั้งคลังทดสอบตามรุ่น · งานอ่านไฟล์หนัก ทำนอกเธรดหน้าจอ
#[tauri::command]
pub async fn jav_names_library(dir: String, ver: u8) -> Result<[usize; 3], String> {
    tauri::async_runtime::spawn_blocking(move || convert_library(&PathBuf::from(dir), ver_of(ver)))
        .await
        .map_err(|e| e.to_string())?
}

#[cfg(test)]
#[path = "namekit_tests.rs"]
mod namekit_tests;
