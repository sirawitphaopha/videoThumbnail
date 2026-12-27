//! ค่าที่ต่างจากชุดที่เลือก (BUGS ข้อ 1105 · รายงานข้อ 7.16.2) · คิดตอนแปลงเสร็จแล้วจดไว้ ชุดของผู้ใช้แก้หรือลบทีหลังได้
//! ชื่อช่องตรงกับหน้าตั้งค่าละเอียด ค่าที่ลง params ใช้ชื่อตรงตัว ค่ากลางใช้ชื่อ bind เช่น rate.crf · เปิดปิดเป็น 1 กับ 0 ไม่ได้ตั้งเป็นว่าง
use crate::vencode::choice::SoundMode;
use std::collections::BTreeMap;
use std::path::Path;

use serde::{Deserialize, Serialize};
use serde_json::Value;

use super::super::spec::EncodeSpec;
use super::super::{mine, presets};

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Change {
    pub name: String,
    pub from: String,
    pub to: String,
}

/// คำที่หน้าจอเติมหน้าชื่อเมื่อแก้ค่าจากชุด กับชื่อกลุ่มของชุดที่บันทึกเอง (src/lib/encode/presets.ts)
const EDITED: &str = "แก้จาก ";
const MINE: &str = "ของฉัน";

/// ค่าที่ต่างจากชุด · หาชุดที่มาไม่เจอได้ None ต่างจากไม่มีค่าไหนต่าง
pub fn from_preset(id: &str, name: &str, spec: &EncodeSpec, mine: &Path) -> Option<Vec<Change>> {
    // ชุดของผู้ใช้อ่านไม่ได้ ยังหาในชุดของโปรแกรมได้
    let own = mine::all(mine).unwrap_or_default();
    let own = own
        .into_iter()
        .map(|p| (p.id, MINE.to_string(), p.name, p.spec));
    let shipped = presets::all().unwrap_or_default();
    let shipped = shipped.into_iter().map(|p| (p.id, p.group, p.name, p.spec));
    let edited = name.strip_prefix(EDITED);
    let (.., base) = own.chain(shipped).find(|(pid, group, pname, _)| {
        if id.is_empty() {
            edited == Some(format!("{group} {pname}").as_str())
        } else {
            pid == id
        }
    })?;
    Some(between(&base, spec))
}

type Leaves = BTreeMap<String, String>;

fn between(base: &EncodeSpec, now: &EncodeSpec) -> Vec<Change> {
    let (old, new) = (leaves(base), leaves(now));
    let mut names: Vec<&String> = old.keys().chain(new.keys()).collect();
    // ตัวเข้ารหัสกับคุณภาพสำคัญสุด ขึ้นก่อน
    names.sort_by_key(|n| {
        (
            *n != "encoder",
            !n.starts_with("rate."),
            n.contains('.'),
            *n,
        )
    });
    names.dedup();
    let value = |all: &Leaves, name: &str| all.get(name).cloned().unwrap_or_default();
    names
        .into_iter()
        .filter(|name| in_use(name, now) && old.get(*name) != new.get(*name))
        .map(|name| Change {
            name: name.clone(),
            from: value(&old, name),
            to: value(&new, name),
        })
        .collect()
}

/// เลขของวิธีคุมคุณภาพที่ไม่ได้ใช้ กับค่าแปลงเสียงตอนไม่ได้แปลงเสียง ต่างไปก็ไม่มีผลกับไฟล์
fn in_use(name: &str, now: &EncodeSpec) -> bool {
    let mode = now.video.rate.mode.as_str();
    match name {
        "rate.crf" => mode == "crf",
        "rate.score.kind" | "rate.score.value" => mode == "score",
        "rate.kbps" => mode == "bitrate",
        "rate.sizeMb" => mode == "size",
        "rate.passes" => matches!(mode, "bitrate" | "size"),
        _ if name.starts_with("audio.spec.") => now.audio.mode == SoundMode::Convert,
        _ => true,
    }
}

/// ทุกค่าของชุดเป็นข้อความ เฉพาะที่ตั้งไว้
fn leaves(spec: &EncodeSpec) -> Leaves {
    let mut out = Leaves::new();
    if let Ok(tree) = serde_json::to_value(spec) {
        walk(&tree, "", &mut out);
    }
    out
}

fn walk(at: &Value, path: &str, out: &mut Leaves) {
    if let Value::Object(fields) = at {
        for (name, value) in fields {
            // ช่องของวิดีโอไม่มีคำนำหน้า ตามชื่อช่องของหน้าตั้งค่าละเอียด
            let below = match path {
                "" if name == "video" => String::new(),
                "" if name == "params" => String::new(),
                "" => name.clone(),
                _ => format!("{path}.{name}"),
            };
            walk(value, &below, out);
        }
        return;
    }
    let zero_is_unset = path == "bits" || path == "picture.short" || path.starts_with("rate.");
    let text = said(at);
    if !(text.is_empty() || zero_is_unset && text == "0") {
        out.insert(path.into(), text);
    }
}

fn said(value: &Value) -> String {
    match value {
        Value::Null | Value::Object(_) => String::new(),
        Value::Bool(on) => String::from(if *on { "1" } else { "0" }),
        // 20.0 กับ 20 เป็นค่าเดียวกัน
        Value::Number(n) => n.as_f64().map_or_else(|| n.to_string(), |n| n.to_string()),
        Value::String(s) => s.clone(),
        Value::Array(list) => list.iter().map(said).collect::<Vec<_>>().join(","),
    }
}

#[cfg(test)]
#[path = "changes_tests.rs"]
mod tests;
