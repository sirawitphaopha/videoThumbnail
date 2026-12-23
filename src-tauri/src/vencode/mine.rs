//! ชุดค่าที่ผู้ใช้บันทึกเอง encode-presets.json ส่งออกและนำเข้าได้ (BUGS ข้อ 1069 · รายงานข้อ 18.6.4)
//! ขอบที่ตัดกับซับที่ฝังเป็นของเรื่องนั้น อยู่ใน EncodeJob ไม่อยู่ใน EncodeSpec จึงไม่ติดมากับชุด
//! ไฟล์เสียแล้วไม่ถือว่าว่าง ไม่เขียนทับ (javmeta/jsonfile.rs) · นำเข้าไม่ได้ไม่แตะของเดิม
use std::path::Path;
use std::sync::Mutex;

use serde::{Deserialize, Serialize};

use super::args::known;
use super::spec::EncodeSpec;
use crate::app::javmeta::jsonfile;
use crate::app::lock::LockExt;
use crate::app::store::write_atomic;

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct MyPreset {
    /// ไม่เปลี่ยนเมื่อแก้ชื่อหรือค่า ไฟล์ที่แปลงแล้วจำรหัสนี้ไว้
    pub id: String,
    pub name: String,
    pub spec: EncodeSpec,
}

/// ป้ายบอกว่าไฟล์นี้เป็นชุดค่าของโปรแกรม · EncodeSpec เติมค่าตั้งต้นให้ทุกช่องที่ไม่มี ไม่ดูป้ายแล้ว JSON อะไรก็กลายเป็นชุดได้
const KIND: &str = "medikammer-encode-preset";
/// ไฟล์ชุดค่าจริงไม่กี่ kB
const MOST_BYTES: u64 = 1 << 20;
const MOST_LETTERS: usize = 100;

#[derive(Serialize, Deserialize)]
struct Shared {
    kind: String,
    name: String,
    spec: EncodeSpec,
}

/// อ่าน แก้ แล้วเขียนทั้งไฟล์ ทำทีละคำสั่ง
static ONE_AT_A_TIME: Mutex<()> = Mutex::new(());

pub fn all(file: &Path) -> Result<Vec<MyPreset>, String> {
    Ok(jsonfile::load(file)?.data)
}

/// มี id คือแก้ชุดเดิม · ชื่อซ้ำต่อท้าย (2)
pub fn save(
    file: &Path,
    id: Option<&str>,
    name: &str,
    spec: EncodeSpec,
) -> Result<MyPreset, String> {
    let name = name.trim();
    if name.is_empty() {
        return Err("ยังไม่ได้ตั้งชื่อชุด".into());
    }
    if name.chars().count() > MOST_LETTERS {
        return Err(format!("ชื่อชุดยาวเกิน {MOST_LETTERS} ตัวอักษร"));
    }
    let _turn = ONE_AT_A_TIME.lock_or_recover();
    let have = all(file)?;
    if id.is_some_and(|id| !have.iter().any(|p| p.id == id)) {
        return Err(NOT_FOUND.into());
    }
    let id = id.map_or_else(
        || format!("mine-{}", crate::cover::poster_image::unique()),
        str::to_string,
    );
    let preset = MyPreset {
        name: free_name(name, &id, &have),
        id,
        spec,
    };
    jsonfile::update::<Vec<MyPreset>>(file, |all| {
        match all.iter_mut().find(|p| p.id == preset.id) {
            Some(old) => old.clone_from(&preset),
            None => all.push(preset.clone()),
        }
    })?;
    Ok(preset)
}

const NOT_FOUND: &str = "หาชุดนี้ไม่เจอ อาจถูกลบไปแล้ว";

fn free_name(name: &str, id: &str, have: &[MyPreset]) -> String {
    let taken = |name: &str| {
        let others = have.iter().filter(|p| p.id != id);
        others
            .map(|p| p.name.to_lowercase())
            .any(|n| n == name.to_lowercase())
    };
    let numbered = (2..).map(|n| format!("{name} ({n})"));
    std::iter::once(name.to_string())
        .chain(numbered)
        .find(|n| !taken(n))
        .unwrap_or_default()
}

pub fn delete(file: &Path, id: &str) -> Result<(), String> {
    let _turn = ONE_AT_A_TIME.lock_or_recover();
    jsonfile::update::<Vec<MyPreset>>(file, |all| all.retain(|p| p.id != id))
}

pub fn export(file: &Path, id: &str, to: &Path) -> Result<(), String> {
    let preset = all(file)?.into_iter().find(|p| p.id == id);
    let preset = preset.ok_or(NOT_FOUND)?;
    let text = serde_json::to_vec_pretty(&Shared {
        kind: KIND.into(),
        name: preset.name,
        spec: preset.spec,
    })
    .map_err(|e| e.to_string())?;
    write_atomic(to, &text, false).map_err(|e| format!("เขียนไฟล์ชุดค่าไม่ได้ {e}"))
}

pub fn import(file: &Path, from: &Path) -> Result<MyPreset, String> {
    let shared = read_shared(from)?;
    save(file, None, &shared.name, shared.spec)
}

fn read_shared(from: &Path) -> Result<Shared, String> {
    let unreadable = |e: std::io::Error| format!("เปิดไฟล์ชุดค่าไม่ได้ {e}");
    if std::fs::metadata(from).map_err(unreadable)?.len() > MOST_BYTES {
        return Err("ไฟล์ใหญ่เกินกว่าจะเป็นชุดค่าของ Medikammer".into());
    }
    let text = std::fs::read(from).map_err(unreadable)?;
    // Notepad รุ่นเก่าเติมป้าย UTF-8 ไว้ต้นไฟล์
    let text = text.strip_prefix(b"\xEF\xBB\xBF").unwrap_or(&text);
    let shared: Shared = serde_json::from_slice(text)
        .map_err(|e| format!("ไฟล์นี้ไม่ใช่ชุดค่าของ Medikammer หรือเนื้อไฟล์เสีย {e}"))?;
    if shared.kind != KIND {
        return Err("ไฟล์นี้ไม่ใช่ชุดค่าของ Medikammer".into());
    }
    known(&shared.spec).map_err(|e| format!("ชุดนี้ใช้กับโปรแกรมรุ่นนี้ไม่ได้ {e}"))?;
    Ok(shared)
}

#[cfg(test)]
#[path = "mine_tests.rs"]
mod tests;
