//! ส่วนกลางของโปรแกรม ค่าตั้ง คลังหนัง งานที่ทำอยู่ บันทึกการใช้งาน เครื่องมือภายนอก ไฟล์ผลลัพธ์ ไดรฟ์ หน้าต่าง เช็กรุ่นล่าสุด ค่า hash
//! จัดกลุ่มตอนแบ่งไฟล์ทั้งโปรเจกต์ (BUGS ข้อ 153 · docs/PLAN-2026-11-22-แบ่งไฟล์.md ขั้น 10) โมดูลข้างในย้ายมาทั้งไฟล์ เนื้อโค้ดไม่เปลี่ยน
//! ไฟล์อื่นเรียกผ่าน crate::app::<โมดูล> · คำสั่งที่หน้าจอเรียกลงทะเบียนในรายการคำสั่งของ lib.rs ด้วยที่อยู่เต็ม

pub mod actlog;
pub mod actlog_view;
mod actlog_words;
pub mod beside;
pub mod boot;
pub mod drives;
pub mod finish;
pub mod frameserver;
pub mod hashes;
pub mod held;
pub mod imgresize;
pub mod inflight;
/// ข้อมูลหนังผู้ใหญ่ตามรหัส (ROADMAP ข้อ 20 · แผน docs/PLAN-2026-12-11-ข้อมูลหนังผู้ใหญ่.md)
pub mod javmeta;
pub mod jobs;
pub mod last_words;
pub mod latest;
pub mod library;
pub mod lock;
pub mod long_path;
pub mod moved;
pub mod mux_log;
pub mod old_name;
pub mod outfile;
pub mod precheck;
pub mod reading;
pub mod store;
pub mod streams;
/// ของใช้ในเทส สร้างหนังสั้น แนบไฟล์ ดึงไฟล์แนบ
#[cfg(test)]
#[path = "testkit_tests.rs"]
pub(crate) mod testkit;
mod thank_links;
/// เขียนทะเบียนหมายเหตุกลับไฟล์ในโฟลเดอร์โปรเจกต์ เฉพาะโหมดพัฒนา (BUGS ข้อ 490)
#[cfg(debug_assertions)]
pub mod tips;
pub mod tool_reason;
pub mod tools;
pub mod trash;
pub mod turn;
mod twice_labelled;
/// ย่อหน้าต่างให้พอดีจอ (แยกจาก winutil.rs BUGS ข้อ 977.1)
pub mod webview_args;
pub mod winfit;
pub mod winutil;
/// ตัวอ่าน XML กลาง ใช้ crate quick-xml (BUGS ข้อ 313.2)
pub mod xml;
