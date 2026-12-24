//! รายการฉากที่เล่นต่อกันแบบเสมือน มีแต่ลำดับ ไม่มีไฟล์ (BUGS ข้อ 1112 · แผน encode ชั้น 2.5 · รายงานข้อ 18.2.3) · เก็บใน scenes.json
//! ฉากในรายการถูกลบแล้วเลขยังอยู่ เลิกทำการลบแล้วรายการกลับมาครบ หน้าจอข้ามตัวที่หาไม่เจอเอง
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

use super::join::Seam;
use super::saved::tidy;

/// ยังไม่มีเลขคือรายการใหม่ · ช่องที่รุ่นนี้ไม่รู้จักติดไปกับ rest
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct SceneList {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub name: String,
    /// มิลลิวินาทีนับจาก 1970
    #[serde(default)]
    pub made: i64,
    #[serde(default)]
    pub scenes: Vec<String>,
    /// น้อยกว่า scenes หนึ่งตัว
    #[serde(default)]
    pub joins: Vec<Seam>,
    #[serde(flatten)]
    pub rest: Map<String, Value>,
}

/// บันทึกทับตัวเดิมที่เลขตรงกัน ไม่มีเลขหรือถูกลบไปแล้วเป็นตัวแรกของรายการ
pub fn save(
    lists: &mut Vec<SceneList>,
    mut list: SceneList,
    now: i64,
) -> Result<SceneList, String> {
    list.name = tidy(&list.name);
    if list.name.is_empty() {
        return Err("ยังไม่ได้ตั้งชื่อรายการ".into());
    }
    Seam::check(&list.joins, list.scenes.len())?;
    if list.made <= 0 {
        list.made = now;
    }
    if list.id.is_empty() {
        let taken = |id: &String| lists.iter().any(|l| l.id == *id);
        let mut names = (1..).map(|n| format!("list-{now:x}-{n}"));
        list.id = names.find(|id| !taken(id)).unwrap_or_default();
    }
    if let Some(old) = lists.iter_mut().find(|l| l.id == list.id) {
        old.clone_from(&list);
    } else {
        lists.insert(0, list.clone());
    }
    Ok(list)
}

pub fn remove(lists: &mut Vec<SceneList>, id: &str) -> Result<SceneList, String> {
    let at = lists.iter().position(|l| l.id == id);
    let at = at.ok_or("หารายการนี้ไม่เจอ อาจถูกลบไปแล้ว")?;
    Ok(lists.remove(at))
}

#[cfg(test)]
#[path = "lists_tests.rs"]
mod tests;
