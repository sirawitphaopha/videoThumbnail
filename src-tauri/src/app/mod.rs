//! ส่วนกลางของโปรแกรม ค่าตั้ง คลังหนัง งานที่ทำอยู่ บันทึกการใช้งาน เครื่องมือภายนอก ไฟล์ผลลัพธ์ ไดรฟ์ หน้าต่าง เช็กรุ่นล่าสุด ค่า hash
//! จัดกลุ่มตอนแบ่งไฟล์ทั้งโปรเจกต์ (BUGS ข้อ 153 · docs/PLAN-2026-11-22-แบ่งไฟล์.md ขั้น 10) โมดูลข้างในย้ายมาทั้งไฟล์ เนื้อโค้ดไม่เปลี่ยน
//! ไฟล์อื่นเรียกผ่าน crate::app::<โมดูล> · คำสั่งที่หน้าจอเรียกลงทะเบียนในรายการคำสั่งของ lib.rs ด้วยที่อยู่เต็ม

pub mod store;
pub mod library;
pub mod jobs;
pub mod actlog;
pub mod actlog_view;
pub mod tools;
pub mod outfile;
pub mod trash;
/// ตัวอ่าน XML กลาง ใช้ crate quick-xml (BUGS ข้อ 313.2)
pub mod xml;
pub mod drives;
pub mod winutil;
pub mod latest;
pub mod hashes;
pub mod inflight;
pub mod lock;
pub mod rename;
pub mod imgresize;
pub mod boot;
/// ข้อมูลหนังผู้ใหญ่ตามรหัส (ROADMAP ข้อ 20 · แผน docs/PLAN-2026-12-11-ข้อมูลหนังผู้ใหญ่.md)
pub mod javmeta;
/// เขียนทะเบียนหมายเหตุกลับไฟล์ในโฟลเดอร์โปรเจกต์ เฉพาะโหมดพัฒนา (BUGS ข้อ 490)
#[cfg(debug_assertions)]
pub mod tips;
