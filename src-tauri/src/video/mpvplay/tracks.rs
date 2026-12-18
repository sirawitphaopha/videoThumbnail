//! เลือกแทร็กเสียงกับใส่ซับที่กำลังแก้ให้ mpv · แยกจาก mpvplay.rs ตอนจัดบรรทัด (BUGS ข้อ 692 695.1)
use super::{Mpv, SUB_ID};

/// แทร็กเสียงของ mpv ที่ตรงกับเลขสตรีมของไฟล์ (ff-index) หรือแทร็กเสียงที่มาจากไฟล์เสียงแยก
pub(super) fn audio_id(m: &Mpv, ff: Option<i64>, external: bool) -> Option<String> {
    let n: i64 = m.get("track-list/count")?.parse().ok()?;
    (0..n).rev().find_map(|i| {
        if m.get(&format!("track-list/{i}/type")).as_deref() != Some("audio") {
            return None;
        }
        let ext = m.get(&format!("track-list/{i}/external")).as_deref() == Some("yes");
        let ok = if external {
            ext
        } else {
            !ext && ff.is_some()
                && m.get(&format!("track-list/{i}/ff-index"))
                    .and_then(|v| v.parse::<i64>().ok())
                    == ff
        };
        if ok {
            m.get(&format!("track-list/{i}/id"))
        } else {
            None
        }
    })
}

/// ใส่ซับที่กำลังแก้ (ข้อความทั้งไฟล์) แทนฉบับเดิม · ผ่าน memory:// ไม่เขียนไฟล์
pub(super) fn put_sub(m: &Mpv, text: Option<&str>) -> Result<(), String> {
    let mut id = SUB_ID.lock().map_err(|_| "ตัวเล่น mpv ค้าง".to_string())?;
    if let Some(old) = id.take() {
        let _ = m.command(&["sub-remove", &old.to_string()]);
    }
    let Some(t) = text.filter(|t| !t.trim().is_empty()) else {
        return m.set("sid", "no");
    };
    m.command(&["sub-add", &format!("memory://{t}"), "select", "ซับที่กำลังแก้"])?;
    *id = m.get("sid").and_then(|v| v.parse().ok());
    Ok(())
}
