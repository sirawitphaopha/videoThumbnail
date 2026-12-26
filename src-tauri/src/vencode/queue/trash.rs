//! ส่งต้นฉบับลงถังขยะหลังแปลงเสร็จ เมื่อผู้ใช้กดเองเท่านั้น (BUGS ข้อ 1069 · รายงานข้อ 18.2.9)
//! 🔴 ที่เดียวในระบบ encode ที่แตะต้นฉบับ ต้องผ่านครบทุกด่าน ไม่ผ่านข้อไหนบอกเหตุผลแล้วไม่ทำ · ห้ามลบถาวรทุกกรณี ไดรฟ์ที่ไม่มีถังขยะจึงไม่ทำให้
use std::path::Path;

use super::{EncodeItem, EncodeState, Queue, QueueProblem};
use crate::app::actlog;
use crate::app::outfile::drive_is_fixed;
use crate::app::reading;
use crate::app::winutil::file_id;
use crate::vencode::history;
use crate::vencode::spec::EncodeResult;

impl Queue {
    pub fn trash_source(&self, id: &str) -> Result<(), QueueProblem> {
        let refuse = |why: String| QueueProblem::new("trash", "ส่งต้นฉบับลงถังขยะไม่ได้", vec![why]);
        let checked = self.look(|g| {
            let item = g.items.iter().find(|i| i.id == id);
            let item = item.ok_or("หาเรื่องนี้ในคิวไม่เจอ")?;
            check_item(item, &g.items).map(|made| (item.job.src.clone(), made.clone()))
        })?;
        let (src, made) = checked.map_err(|why| refuse(why.into()))?;
        let file = Path::new(&src);
        check_files(file, &made).map_err(|why| refuse(why.into()))?;
        self.host.trash(file).map_err(refuse)?;
        if let Err(why) = history::source_trashed(&self.history(), &src) {
            actlog::note("จดว่าต้นฉบับลงถังขยะแล้วไม่ได้", &why);
        }
        self.host.listed();
        self.record(|g| {
            if let Some(item) = g.item(id) {
                item.trashed = true;
            }
        })?;
        Ok(())
    }
}

/// ด่านที่ดูจากคิว คืนผลแปลงที่ตรวจผ่านแล้ว
fn check_item<'a>(
    item: &'a EncodeItem,
    all: &[EncodeItem],
) -> Result<&'a EncodeResult, &'static str> {
    if item.trashed {
        return Err("ส่งต้นฉบับลงถังขยะไปแล้ว");
    }
    // เครื่องยนต์คืนผลเฉพาะไฟล์ที่ตรวจผ่านแล้ว (verify.rs) มีผลจึงแปลว่าตรวจผ่าน
    let (EncodeState::Done, Some(made)) = (item.state, &item.result) else {
        return Err("เรื่องนี้ยังแปลงไม่เสร็จ หรือยังไม่ผ่านการตรวจ");
    };
    if made.damaged {
        return Err("ต้นฉบับมีจุดเสีย ภาพในไฟล์ใหม่จึงไม่ครบ เก็บต้นฉบับไว้เผื่อกู้ได้");
    }
    if made.lacks() {
        return Err("ไฟล์ใหม่มีของไม่ครบเท่าต้นฉบับ หรือยังเทียบไม่ได้ ดูหัวข้อเทียบกับต้นฉบับในรายละเอียดของไฟล์");
    }
    if !item.job.whole_film() {
        return Err("ไฟล์ใหม่เป็นแค่ช่วงที่ตัดมา ส่วนที่เหลือของเรื่องอยู่ในต้นฉบับที่เดียว");
    }
    let needed = all.iter().any(|other| {
        matches!(other.state, EncodeState::Wait | EncodeState::Work)
            && other
                .job
                .reads()
                .any(|src| src.to_lowercase() == item.job.src.to_lowercase())
    });
    if needed {
        return Err("ในคิวยังมีเรื่องที่ต้องใช้ต้นฉบับนี้");
    }
    Ok(made)
}

/// ด่านที่ดูจากไฟล์จริง ทำติดกับตอนส่งลงถัง
fn check_files(src: &Path, made: &EncodeResult) -> Result<(), &'static str> {
    let size = |file: &Path| {
        let meta = std::fs::metadata(file)
            .ok()
            .filter(std::fs::Metadata::is_file);
        meta.map(|m| m.len())
    };
    // แบ่งเป็นหลายไฟล์ ต้องอยู่ครบทุกไฟล์
    for (file, was) in made.files() {
        match size(file) {
            None => return Err("หาไฟล์ใหม่ไม่เจอ อาจถูกย้าย เปลี่ยนชื่อ หรือไดรฟ์ถอดออกอยู่"),
            Some(0) => return Err("ไฟล์ใหม่ว่างเปล่า"),
            Some(n) if n != was => return Err("ไฟล์ใหม่ขนาดไม่เท่าตอนแปลงเสร็จ อาจถูกแก้หรือเสีย"),
            Some(_) => {}
        }
    }
    match size(src) {
        None => return Err("หาไฟล์ต้นฉบับไม่เจอ"),
        Some(n) if n != made.src_size => return Err("ต้นฉบับขนาดไม่เท่าตอนแปลง อาจเป็นคนละไฟล์กับที่แปลง"),
        Some(_) => {}
    }
    if made.files().any(|(new, _)| same_file(src, new)) {
        return Err("ต้นฉบับกับไฟล์ใหม่เป็นไฟล์เดียวกัน");
    }
    if !drive_is_fixed(src) {
        return Err("ไดรฟ์นี้ไม่มีถังขยะ ลบแล้วกู้คืนไม่ได้ จึงไม่ลบให้");
    }
    if src.to_string_lossy().encode_utf16().count() >= 260 {
        return Err("ที่อยู่ไฟล์ยาวเกินที่ถังขยะของ Windows รับได้");
    }
    if !reading::is_free(src) {
        let other = "ต้นฉบับเปิดอยู่ในโปรแกรมอื่น ปิดก่อนแล้วลองใหม่";
        return Err(reading::by_us(src).map_or(other, |_| reading::BY_US));
    }
    Ok(())
}

/// ชื่อต่างกันแต่เป็นไฟล์เดียวกันได้ (hard link ทางลัดของโฟลเดอร์) จึงดูเลขประจำไฟล์ของ Windows · อ่านเลขไม่ได้ถือว่าไฟล์เดียวกันไว้ก่อน
fn same_file(a: &Path, b: &Path) -> bool {
    match (file_id(a), file_id(b)) {
        (Some(a), Some(b)) => a == b,
        _ => true,
    }
}

#[cfg(test)]
#[path = "trash_tests.rs"]
mod tests;
