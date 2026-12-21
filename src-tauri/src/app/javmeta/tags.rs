//! แท็กคลังหนังผู้ใหญ่ รวมคำที่ความหมายเดียวกันเป็นกลุ่ม ซ่อนแท็กที่ไม่ใช่เนื้อหา และแท็กที่ใส่เองรายเรื่อง (BUGS ข้อ 584.145)
//! ข้อมูลที่ดึงจากเว็บไม่ถูกแก้ ใช้ตอนส่งออก .nfo · หน้าจอใช้ตรรกะเดียวกันที่ src/lib/tagGroups.ts
//! ชุดตั้งต้นอ่านจาก src/lib/tagSeed.json ไฟล์เดียวกับหน้าจอ

use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, BTreeSet};

/// หนึ่งกลุ่มแท็ก · name ชื่อที่ขึ้นบนจอ · meaning ความหมายภาษาไทย · words คำที่นับเป็นแท็กนี้ทุกภาษาทุกเว็บ · hidden ไม่ขึ้นในตัวกรอง
/// hints คำในชื่อเรื่องญี่ปุ่นที่ใช้แนะนำแท็กนี้ (นอกจากคำญี่ปุ่นใน words · BUGS ข้อ 584.149)
#[derive(Clone, Debug, Default, Serialize, Deserialize, PartialEq)]
#[serde(default, rename_all = "camelCase")]
pub struct TagGroup {
    pub name: String,
    pub meaning: String,
    pub words: Vec<String>,
    pub hidden: bool,
    pub hints: Vec<String>,
    /// หมวด act kink body look role scene male format (BUGS ข้อ 584.158) หน้าจอจัดกลุ่มตามนี้
    pub cat: String,
}

/// ค่าตั้งแท็ก · manual แท็กที่ใส่เอง (รหัสหนังตัวใหญ่ -> ชื่อแท็ก) ผูกกับรหัส ไม่ผูกกับไฟล์ ดึงข้อมูลทับแล้วไม่หาย
/// hidden_for แท็กของเว็บที่ซ่อนเฉพาะเรื่อง (รหัส -> ชื่อแท็ก) ข้อมูลเว็บยังเก็บ พี่กัน "ซ่อนไว้เป็นข้อมูลแหละ" (BUGS ข้อ 584.149)
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(default, rename_all = "camelCase")]
pub struct JavTags {
    pub groups: Vec<TagGroup>,
    pub manual: BTreeMap<String, Vec<String>>,
    pub hidden_for: BTreeMap<String, Vec<String>>,
    /// รุ่นของชุดตั้งต้นที่ใช้อยู่ หน้าจออัปเกรดเมื่อเก่ากว่า SEED_VER (src/lib/tagGroups.ts upgradeTags · BUGS ข้อ 584.158)
    /// ค่าตั้งที่บันทึกก่อนมีช่องนี้นับเป็นรุ่น 1 ไม่ใช้ค่าตั้งต้น ไม่งั้นได้รุ่นล่าสุดทั้งที่แท็กยังเป็นชุดเก่า (เทส saved_without_seed_ver_is_ver_1)
    #[serde(default = "seed_ver_before_field")]
    pub seed_ver: u32,
    /// แสดงแท็กเรื่องคุณภาพ (กลุ่มที่ hidden) ในแผงรายละเอียดหนัง · ค่าเริ่มต้นไม่แสดง แผงรายละเอียดกดดูชั่วคราวได้
    /// สวิตช์ในหน้าตั้งค่าคลังหนังผู้ใหญ่ (BUGS ข้อ 584.172 พี่กัน "ให้มันปิดอัตโนมัติ เเละสามารถกดเปิดดูเพิ่มที่หน้ารายละเอียด") · แทนช่อง hide_quality เดิมของข้อ 584.159
    pub quality_shown: bool,
}

fn seed_ver_before_field() -> u32 {
    1
}

/// รุ่นของ src/lib/tagSeed.json ต้องตรงกับ SEED_VER ใน src/lib/tagGroups.ts (เทส seed_ver_matches_screen)
pub const SEED_VER: u32 = 2;

const SEED: &str = include_str!("../../../../src/lib/tagSeed.json");

/// กลุ่มตั้งต้น อ่านไม่ได้คืนรายการว่าง (เทส seed_parses ตรวจว่าอ่านได้)
pub fn seed_groups() -> Vec<TagGroup> {
    serde_json::from_str(SEED).unwrap_or_default()
}

/// ค่าตั้งเดิมที่ยังไม่มีช่องแท็กได้ชุดตั้งต้น · ผู้ใช้ลบกลุ่มหมดแล้วบันทึก ช่องนี้มีอยู่ ได้รายการว่างตามที่ลบ
impl Default for JavTags {
    fn default() -> Self {
        Self {
            groups: seed_groups(),
            manual: BTreeMap::new(),
            hidden_for: BTreeMap::new(),
            seed_ver: SEED_VER,
            quality_shown: false,
        }
    }
}

/// กุญแจเทียบคำ ตัวพิมพ์เล็ก ช่องว่างหลายตัวเหลือตัวเดียว
pub fn norm(s: &str) -> String {
    s.split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .to_lowercase()
}

/// กุญแจรหัสหนังของแท็กที่ใส่เอง
pub fn code_key(code: &str) -> String {
    code.trim().to_uppercase()
}

/// แท็กของเรื่อง แท็กจากเว็บเปลี่ยนเป็นชื่อกลุ่ม ตัดที่ซ้ำ ต่อด้วยแท็กที่ใส่เอง · แท็กที่ซ่อนทั้งคลังยังอยู่ (ซ่อนแค่ในตัวกรอง)
/// แท็กที่ซ่อนเฉพาะเรื่องไม่อยู่ (เว็บแปะผิด) · ใช้ตอนส่งออก .nfo
pub fn canon(tags: &[String], code: &str, t: &JavTags) -> Vec<String> {
    let mut idx: BTreeMap<String, String> = BTreeMap::new();
    for g in &t.groups {
        if g.name.trim().is_empty() {
            continue;
        }
        idx.insert(norm(&g.name), g.name.trim().to_string());
        for w in &g.words {
            idx.entry(norm(w))
                .or_insert_with(|| g.name.trim().to_string());
        }
    }
    let manual = t.manual.get(&code_key(code)).cloned().unwrap_or_default();
    let off: BTreeSet<String> = t
        .hidden_for
        .get(&code_key(code))
        .map(|v| v.iter().map(|x| norm(x)).collect())
        .unwrap_or_default();
    let mut seen = BTreeSet::new();
    let mut out = vec![];
    for raw in tags.iter().chain(manual.iter()) {
        let k = norm(raw);
        if k.is_empty() {
            continue;
        }
        let name = idx
            .get(&k)
            .cloned()
            .unwrap_or_else(|| raw.trim().to_string());
        // ซ่อนไว้ด้วยชื่อกลุ่มหรือคำเดิมของเว็บ (ซ่อนก่อนคำนั้นถูกรวมกลุ่ม) ซ่อนเหมือนหน้าจอ tagViews (Gemini ชุดแรก BUGS ข้อ 588.2)
        if (off.contains(&norm(&name)) || off.contains(&k)) && !manual.iter().any(|m| norm(m) == k)
        {
            continue;
        }
        if seen.insert(norm(&name)) {
            out.push(name);
        }
    }
    out
}
