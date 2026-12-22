//! จำหน้าเว็บล่าสุดที่ตัวดึงของเธรดนี้โหลดได้ ให้ตัวเก็บข้อมูลแยกเว็บ (site_store.rs) เก็บหน้าดิบไว้ดูย้อนหลัง (BUGS ข้อ 987.5)
//! ตัวดึงแต่ละเว็บรันบนเธรดของตัวเอง (fetch_sources::ask_parallel) หน้าสุดท้ายที่โหลดได้ก่อนตัวแกะตอบสำเร็จคือหน้าของเรื่องนั้น
//! จดเฉพาะระหว่าง watch นอกนั้นตัวโหลดทำงานเหมือนเดิม
//! ห้ามใช้ unsafe / unwrap / expect

use std::cell::RefCell;

/// หน้าเว็บหนึ่งหน้า ไบต์ตรงตามที่เว็บส่งมา
#[derive(Debug, Clone, PartialEq, Eq)]
pub(super) struct Page {
    pub url: String,
    pub bytes: Vec<u8>,
}

/// None = ไม่ได้เฝ้าอยู่ · Some(None) = เฝ้าอยู่ ยังไม่มีหน้าไหนโหลดได้
type Slot = Option<Option<Page>>;

thread_local! {
    static SLOT: RefCell<Slot> = const { RefCell::new(None) };
}

/// ลิงก์ที่เก็บได้ · FANZA API v3 มีกุญแจของผู้ใช้อยู่หลังเครื่องหมายคำถาม ตัดทิ้งไม่ให้ลงไฟล์
fn safe_url(url: &str) -> String {
    match url.split_once('?') {
        Some((head, q)) if q.contains("api_id=") || q.contains("affiliate_id=") => head.to_string(),
        _ => url.to_string(),
    }
}

/// ตัวโหลดเรียกทุกครั้งที่ได้หน้าเว็บ
pub(super) fn seen(url: &str, bytes: &[u8]) {
    SLOT.with_borrow_mut(|s| {
        if let Some(page) = s {
            *page = Some(Page {
                url: safe_url(url),
                bytes: bytes.to_vec(),
            });
        }
    });
}

/// รันตัวดึงของเว็บหนึ่ง คืนผลกับหน้าสุดท้ายที่โหลดได้
pub(super) fn watch<T>(run: impl FnOnce() -> T) -> (T, Option<Page>) {
    SLOT.set(Some(None));
    let out = run();
    (out, SLOT.take().flatten())
}

#[cfg(test)]
#[path = "page_tap_tests.rs"]
mod tests;
