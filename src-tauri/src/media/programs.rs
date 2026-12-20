//! E-AC-3 ที่มีหลายรายการในแทร็กเดียว นับเป็นแทร็กเดียวตามไฟล์จริง (BUGS ข้อ 730.2)
//! MediaInfo ตั้งแต่ 26.12 แยกเป็นเสียงคนละหัวข้อ ไฟล์ที่มีสองแทร็กจึงขึ้นสามหัวข้อ
//! หน้าแยกแทร็กกับหน้ากราฟเสียงนับแทร็กตามลำดับหัวข้อ ไม่รวมกลับจะหยิบผิดแทร็ก
//! รหัสของรายการเขียนเป็น รหัสแทร็ก-เลขรายการ เช่น 1-2 หรือ 256 (0x100)-2

use serde_json::Value;

use super::fileinfo::Section;

fn is_eac3(format: &str) -> bool {
    format.starts_with("E-AC-3")
}

/// รหัสแทร็กที่รายการนี้อยู่ ไม่ใช่รายการย่อยได้ None · raw คือไฟล์ .eac3 ล้วน ทั้งไฟล์มีแทร็กเดียว ได้ข้อความว่าง
fn track_of(raw: bool, format: &str, id: &str) -> Option<String> {
    if raw {
        return Some(String::new());
    }
    let (track, n) = id.rsplit_once('-')?;
    (is_eac3(format) && !n.is_empty() && n.bytes().all(|b| b.is_ascii_digit()))
        .then(|| track.to_string())
}

fn row<'a>(s: &'a Section, key: &str) -> &'a str {
    s.rows
        .iter()
        .find(|r| r.0 == key)
        .map_or("", |r| r.1.as_str())
}

/// รวมรายการย่อยเข้ากับหัวข้อแรกของแทร็ก ช่องที่ต่างจากรายการแรกต่อท้ายเป็น Program 2 ตามด้วยชื่อช่อง แล้วเรียงเลขหัวข้อใหม่
pub fn fold(sections: Vec<Section>) -> Vec<Section> {
    let raw = sections.first().is_some_and(|g| is_eac3(row(g, "Format")));
    let total = sections.len();
    let mut out: Vec<Section> = Vec::with_capacity(total);
    let mut last: Option<String> = None;
    let mut program = 1;
    for mut s in sections {
        if s.kind != "audio" {
            out.push(s);
            continue;
        }
        let track = track_of(raw, row(&s, "Format"), row(&s, "ID"));
        let same = track.is_some() && track == last;
        if let Some(first) = out.iter_mut().rfind(|x| x.kind == "audio").filter(|_| same) {
            program += 1;
            for (k, v) in s.rows {
                if k != "ID" && row(first, &k) != v {
                    first.rows.push((format!("Program {program} {k}"), v));
                }
            }
            continue;
        }
        program = 1;
        if let Some(t) = track.as_ref().filter(|t| !t.is_empty())
            && let Some(id) = s.rows.iter_mut().find(|r| r.0 == "ID")
        {
            id.1.clone_from(t);
        }
        last = track;
        out.push(s);
    }
    if out.len() < total {
        let many = out.iter().filter(|s| s.kind == "audio").count() > 1;
        for (i, s) in out.iter_mut().filter(|s| s.kind == "audio").enumerate() {
            s.title = if many {
                format!("Audio #{}", i + 1)
            } else {
                "Audio".into()
            };
        }
    }
    out
}

/// แทร็กเสียงจากผล JSON ตามลำดับแทร็กในไฟล์ รายการย่อยใช้ตัวแรกของแทร็ก
pub fn audio_tracks(tracks: &[Value]) -> Vec<&Value> {
    let text = |t: &Value, k: &str| t[k].as_str().unwrap_or_default().to_string();
    let raw = tracks
        .iter()
        .any(|t| t["@type"] == "General" && is_eac3(&text(t, "Format")));
    let mut last: Option<String> = None;
    tracks
        .iter()
        .filter(|t| t["@type"] == "Audio")
        .filter(|t| {
            let track = track_of(raw, &text(t, "Format"), &text(t, "ID"));
            let same = track.is_some() && track == last;
            last = track;
            !same
        })
        .collect()
}

#[cfg(test)]
#[path = "programs_tests.rs"]
mod tests;
