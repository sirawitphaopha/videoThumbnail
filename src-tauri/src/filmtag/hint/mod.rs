//! AI ดูและฟังหนังแล้วแนะนำช่วงของท่า จุดจากเสียง และชนิดเสียง (BUGS ข้อ 1231 · แผน docs/PLAN-2026-12-26-ลงมือแท็กฉาก.md ขั้น 6 กับ 7)
//! 🔴 เป็นแค่คำแนะนำ เก็บแยกจากแท็กของผู้ใช้ทั้งหมด · ไฟล์หนังอ่านอย่างเดียว ภาพไม่ถูกเขียนลงดิสก์ · ทุกอย่างทำในเครื่อง ออกเน็ตเฉพาะตอนกดโหลดโมเดล
//!
//! ดูภาพ look.rs แท็กที่ใช้ tags.rs โหวตเป็นท่า vote.rs เป็นช่วง spans.rs
//! ฟัง sound.rs ถอดเสียง hear.rs ถอดคำพูด words.rs หาคำ sounds.rs ชนิดเสียง mel.rs ตารางความถี่
//! brain.rs เปิดโมเดล pipe.rs ท่อของเครื่องมือ · models.rs โมเดลที่ใช้ fetch.rs โหลด
//! film.rs ทำหนึ่งเรื่อง work.rs ชิ้นที่ทำค้าง pace.rs คาดเวลา notes.rs ไฟล์ผล gone.rs ที่กดทิ้งแล้ว · queue.rs คิว
//! kinds.rs ชนิดที่ส่งหน้าจอ desk.rs ต่อกับโปรแกรมจริง cmds.rs คำสั่ง
mod brain;
pub mod cmds;
pub mod desk;
mod fetch;
mod film;
mod gone;
mod hear;
mod kinds;
mod look;
mod mel;
mod models;
mod notes;
mod pace;
mod pipe;
mod queue;
mod sound;
mod sounds;
mod spans;
mod tags;
mod vote;
mod words;
mod work;

pub use desk::{Hints, followed};

use crate::scene::shots::Miss;

#[cfg(test)]
#[path = "real_tests.rs"]
mod real;
