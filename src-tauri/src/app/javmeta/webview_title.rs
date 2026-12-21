//! ชื่อหน้าเว็บ (document.title) แยกตามแท็บ เป็นทางส่งผลจากสคริปต์ในหน้าเว็บกลับมา (BUGS ข้อ 968)
//! เดิมเก็บช่องเดียวเฉพาะแท็บที่เลือก ดึงสองเว็บพร้อมกันแล้วผลของแท็บหนึ่งทับอีกแท็บ หรือรอผลจากแท็บที่ไม่ได้เลือกไม่มีวันได้
//! ห้ามใช้ unsafe / unwrap / expect

use std::collections::BTreeMap;
use std::sync::Mutex;

use crate::app::lock::LockExt;

static TITLES: Mutex<BTreeMap<String, String>> = Mutex::new(BTreeMap::new());

/// จดชื่อหน้าเว็บล่าสุดของแท็บ
pub(super) fn set(label: &str, title: String) {
    TITLES.lock_or_recover().insert(label.to_string(), title);
}

/// ล้างผลค้างของแท็บนี้ก่อนสั่งสคริปต์ใหม่ จะได้ไม่อ่านผลของรอบก่อน
pub(super) fn clear(label: &str) {
    TITLES.lock_or_recover().remove(label);
}

/// ชื่อหน้าเว็บของแท็บนี้ขึ้นต้นด้วยป้ายที่รอ เอาออกแล้วคืนส่วนที่เหลือ · ยังไม่ใช่ป้ายนั้นคงไว้แล้วคืน None
pub(super) fn take(label: &str, prefix: &str) -> Option<String> {
    let mut g = TITLES.lock_or_recover();
    let rest = g.get(label)?.strip_prefix(prefix)?.to_string();
    g.remove(label);
    Some(rest)
}

/// ปิดแท็บแล้วลืมชื่อหน้าเว็บของแท็บนั้น
pub(super) fn forget(label: &str) {
    clear(label);
}

#[cfg(test)]
#[path = "webview_title_tests.rs"]
mod tests;
