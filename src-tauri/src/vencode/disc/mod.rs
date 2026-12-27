//! เปิดหนังจากแผ่น โฟลเดอร์หรือไฟล์ ISO ของ Blu-ray กับ DVD ที่ไม่มีตัวกันสำเนา (BUGS ข้อ 1170 · รายงานข้อ 7.10.2)
//! คัดลอกเรื่องที่เลือกออกมาเป็น MKV ก่อน ไม่เข้ารหัสใหม่ แล้วค่อยเข้าคิว · หนังในแผ่นแบ่งเป็นหลายไฟล์และเวลาไม่ต่อกัน ทุกขั้นหลังจากนี้จึงไม่ต้องรู้จักแผ่น
//! 🔴 อ่านแผ่นอย่างเดียว · แผ่นที่เข้ารหัสกันสำเนาบอกแล้วหยุด ไม่ถอดให้
//! find.rs นี่คือแผ่นอะไร · mount.rs ให้ Windows เปิด ISO เป็นไดรฟ์ · playlist.rs รายการเล่นของ Blu-ray · titles.rs มีเรื่องอะไรบ้าง · guard.rs เข้ารหัสไว้ไหม · copy.rs คัดลอก
pub mod cmds;
mod copy;
mod find;
mod guard;
mod holes;
pub mod mount;
mod playlist;
#[cfg(test)]
#[path = "testkit_tests.rs"]
mod testkit;
mod titles;

use std::path::PathBuf;

use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum DiscKind {
    Bluray,
    Dvd,
}

/// แผ่นที่หาเจอ
#[derive(Clone, Debug, PartialEq)]
pub struct Place {
    pub kind: DiscKind,
    /// โฟลเดอร์ที่มี BDMV หรือ VIDEO_TS อยู่ข้างใน
    pub root: PathBuf,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize)]
pub struct DiscTrack {
    /// ชื่อชนิดที่แสดงได้เลย เช่น DTS-HD Master Audio
    pub codec: String,
    /// รหัสภาษาสามตัว ว่างคือแผ่นไม่บอก
    pub lang: String,
}

/// เรื่องหนึ่งในแผ่น
#[derive(Clone, Debug, Default, PartialEq, Serialize)]
pub struct DiscTitle {
    /// เลขรายการเล่นของ Blu-ray หรือเลขเรื่องของ DVD
    pub id: u32,
    pub seconds: f64,
    pub chapters: usize,
    /// ไบต์ 0 คือไม่รู้
    pub size: u64,
    pub width: u32,
    pub height: u32,
    pub audio: Vec<DiscTrack>,
    pub subs: Vec<DiscTrack>,
}

/// สิ่งที่หน้าเลือกเรื่องแสดง
#[derive(Clone, Debug, Serialize)]
pub struct Disc {
    pub kind: DiscKind,
    pub name: String,
    /// เรื่องยาวสุดอยู่บนสุด
    pub titles: Vec<DiscTitle>,
    /// เรื่องสั้นที่ไม่ได้แสดง
    pub short: usize,
    /// เรื่องที่เปิดไม่ได้
    pub broken: usize,
    /// เรื่องที่เกินจำนวนที่แสดง
    pub over: usize,
}
