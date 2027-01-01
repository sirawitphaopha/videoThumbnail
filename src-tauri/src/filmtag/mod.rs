//! แท็กบนเวลาของหนัง ท่า การกระทำ และหมุดฉากเสร็จ กับแผนที่ภาพทั้งเรื่อง (BUGS ข้อ 1229 · แผน docs/PLAN-2026-12-26-ลงมือแท็กฉาก.md)
//! เก็บเรื่องละไฟล์ในโฟลเดอร์ scene-tags แยกจาก scenes.json ซึ่งเขียนใหม่ทั้งไฟล์ทุกครั้งที่แก้ เรื่องหนึ่งมีราว 25 ช่วง รวมแล้วหลักหมื่น
//! 🔴 ไฟล์หนังอ่านอย่างเดียวทั้งโฟลเดอร์ · ไฟล์แท็กที่อ่านไม่ได้ไม่ถือว่าว่าง ไม่เขียนทับ
//!
//! book.rs ของเรื่องหนึ่ง body.rs ตรวจของที่หน้าจอส่งมา keep.rs อ่านเขียน same.rs ไฟล์ไหนเป็นเรื่องเดียวกัน
//! poses.rs เมนูท่า ป้ายที่ตั้งเอง ท่าที่เพิ่มเอง ภาพวาด · set.rs ค่าตั้ง · map/ แผนที่ภาพจากคีย์เฟรม · desk.rs ของที่ใช้ร่วมกัน cmds.rs คำสั่งของหน้าจอ
//! hint/ AI แนะนำช่วง (BUGS ข้อ 1231) เก็บผลแยกจากแท็กของผู้ใช้
mod body;
mod book;
pub mod cmds;
mod desk;
pub mod hint;
mod keep;
mod map;
mod poses;
mod same;
mod set;

use std::sync::Arc;

use tauri::Manager;

pub use set::TagSet;

/// ไฟล์หนังที่เปลี่ยนชื่อ ย้าย หรือห่อใหม่จากในโปรแกรม แท็กตามไปก่อน แล้วผลของ AI ใช้คีย์ใหม่ของแท็ก
pub fn followed(app: &tauri::AppHandle, pairs: &[(String, String)]) {
    cmds::followed(app, pairs);
    hint::followed(app, pairs);
}

/// คลังอ่านโฟลเดอร์เสร็จ ไฟล์ที่ผู้ใช้เปลี่ยนชื่อเองในคลังนี้ แท็กรู้ที่อยู่ตอนนี้ · ยังไม่เคยเปิดหน้าแท็กไม่ต้องทำ ตอนเปิดครั้งแรกตามให้เอง
pub fn scanned(app: &tauri::AppHandle, movies: &[crate::app::library::Movie]) {
    if let Some(desk) = app.try_state::<Arc<desk::Desk>>()
        && desk.settle(movies)
    {
        desk::tell(app);
    }
}
