//! เทสของ boot.rs (AUDIT-2026-12-12 ข้อ 7 · BUGS ข้อ 441.5)
use super::*;

/// ปิดหน้าต่างเว็บไม่ผ่านตัวถามปิดโปรแกรม · หน้าต่างหลักยังผ่านเหมือนเดิม
#[test]
fn only_main_window_guards_close() {
    assert!(guards_close("main"));
    assert!(!guards_close(crate::app::javmeta::browser::WIN_LABEL));
    assert!(!guards_close("jav-bar"));
}
