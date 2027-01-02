//! ระบบ OCR ซับรูป ตัวอ่าน PaddleOCR Tesseract nOCR Binary OCR ตัวสอนเอง ตัวเตรียมภาพ ตัวแก้คำ ตัวชี้จุดสงสัย งาน OCR ส่งออก
//! จัดกลุ่มตอนแบ่งไฟล์ทั้งโปรเจกต์ (BUGS ข้อ 153 · docs/PLAN-2026-11-22-แบ่งไฟล์.md ขั้น 10) โมดูลข้างในย้ายมาทั้งไฟล์ เนื้อโค้ดไม่เปลี่ยน
//! ไฟล์อื่นเรียกผ่าน crate::ocr::<โมดูล> · คำสั่งที่หน้าจอเรียกลงทะเบียนในรายการคำสั่งของ lib.rs ด้วยที่อยู่เต็ม

pub mod binocr;
mod dbseen;
mod fetch_file;
pub mod nocr;
pub mod nocr_lines;
pub mod nocr_split;
pub mod nocr_text;
pub mod nocr_train;
pub mod ocrbreak;
pub mod ocrexport;
pub mod ocrfix;
pub mod ocrfix_guess;
pub mod ocrfix_list;
pub mod ocrfix_words;
pub mod ocrjob;
pub mod ocrmanual;
pub mod ocrprep;
pub mod ocrsrc;
pub mod ocrwork;
pub mod ownocr;
pub mod paddle;
pub mod paddle_cache;
pub mod paddle_dl;
pub mod suspect;
pub mod tesseract;
pub mod thaiseg;
pub mod userdict;

/// จำนวนเธรดของตัวอ่านหนึ่งตัว PaddleOCR กับ Tesseract ใช้เท่ากัน ครึ่งหนึ่งของเครื่องแบบ dev.ps1 ไม่เกิน 4
fn reader_threads() -> usize {
    std::thread::available_parallelism()
        .map_or(4, std::num::NonZero::get)
        .div_ceil(2)
        .clamp(1, 4)
}

/// ข้อความของตัวหนึ่งในไฟล์ฐาน เก็บความยาวหนึ่งไบต์ · ยาวเกิน 255 ไบต์ตัดที่ขอบอักษร ไม่ผ่ากลางตัวไทย
/// ใช้ทั้งฐาน nOCR และ Binary OCR (ผู้ช่วยตรวจทาน R12 · BUGS ข้อ 1534)
pub(crate) fn short_text(text: &str) -> &str {
    &text[..text.floor_char_boundary(255)]
}

#[cfg(test)]
mod short_text_tests;
