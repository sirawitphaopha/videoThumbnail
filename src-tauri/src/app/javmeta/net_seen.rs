//! นับว่าเว็บตอบกลับมากี่ครั้งระหว่างงานหนึ่ง ตอบว่าไม่มีเรื่องหรือปฏิเสธก็นับ · ต่อไม่ติดหรือโปรแกรมปฏิเสธเองไม่นับ (BUGS ข้อ 1526)
//! เดิมเดาจากข้อความผิดพลาด โควตาที่โปรแกรมนับเองดูเหมือนเว็บตอบ เน็ตหลุดจึงไปพักเว็บที่ยังดี
//! นับแยกทีละเธรด ตัวดึงแต่ละเว็บรันบนเธรดของตัวเอง แบบเดียวกับ page_tap.rs
use std::cell::Cell;

thread_local! {
    static REPLIES: Cell<usize> = const { Cell::new(0) };
}

/// ผลของ curl หนึ่งครั้ง · ได้หน้าเว็บ หรือเว็บบอกสถานะผิดพลาดกลับมา
pub(super) fn note<T>(got: &Result<T, String>) {
    let replied = got
        .as_ref()
        .err()
        .is_none_or(|e| e.contains("returned error"));
    if replied {
        REPLIES.set(REPLIES.get() + 1);
    }
}

/// รันงานแล้วบอกว่าเว็บตอบกี่ครั้ง · ซ้อนกันได้
pub(super) fn count<T>(run: impl FnOnce() -> T) -> (T, usize) {
    let before = REPLIES.get();
    let out = run();
    (out, REPLIES.get() - before)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_replies_from_a_site_count() {
        let refused = Err("curl: (22) The requested URL returned error: 404".to_string());
        let silent = Err(super::super::fetch_net::NO_ANSWER.to_string());
        let ((), all) = count(|| {
            note(&Ok(()));
            let ((), inner) = count(|| note::<()>(&refused));
            assert_eq!(inner, 1);
            note::<()>(&silent);
        });
        assert_eq!(all, 2);
    }
}
