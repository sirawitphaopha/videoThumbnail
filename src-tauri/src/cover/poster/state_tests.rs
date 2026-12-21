//! เทสของที่เก็บสถานะหน้าใส่โปสเตอร์ (mod state_tests) · จำรูปเดิมไว้คืนตอนยกเลิกหน้าครอปของรูปใหม่ (AUDIT ข้อ 42)
use super::*;

fn img(v: u8) -> Source {
    Source {
        img: RgbImage::from_pixel(2, 3, image::Rgb([v, v, v])),
    }
}

/// มีรูปที่กดใช้ เปิดรูปใหม่แล้วยกเลิก ต้องได้รูปเดิม ไบต์เดิม และภาพตัวอย่างเดิมคืน
#[test]
fn cancel_after_open_restores_chosen() {
    let st = PosterState::default();
    let dir = std::env::temp_dir().join(format!("poster-prev-{}", std::process::id()));
    // ลบโฟลเดอร์ชั่วคราวแม้เทสล้มกลางทาง (BUGS ข้อ 601.5)
    struct Gone(PathBuf);
    impl Drop for Gone {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }
    let _gone = Gone(dir.clone());
    std::fs::create_dir_all(&dir).unwrap();
    let (old_prev, new_prev) = (dir.join("old.jpg"), dir.join("new.jpg"));
    std::fs::write(&old_prev, b"a").unwrap();
    std::fs::write(&new_prev, b"b").unwrap();
    *st.source.lock().unwrap() = Some(img(10));
    *st.chosen.lock().unwrap() = Some((vec![1, 2, 3], "jpg".into()));
    st.keep_preview("src", old_prev.clone());
    // เปิดรูปใหม่ (ลำดับเดียวกับ poster_open)
    st.open_source(img(200));
    st.keep_preview("src", new_prev.clone());
    assert!(
        st.chosen.lock().unwrap().is_none(),
        "เปิดรูปใหม่แล้วยังไม่มีรูปที่กดใช้"
    );
    assert!(old_prev.exists(), "ภาพตัวอย่างของรูปเดิมต้องยังอยู่ ไว้คืนหน้าครอป");
    assert!(st.restore_prev());
    assert_eq!(st.chosen.lock().unwrap().as_ref().unwrap().0, vec![1, 2, 3]);
    assert_eq!(
        st.source
            .lock()
            .unwrap()
            .as_ref()
            .unwrap()
            .img
            .get_pixel(0, 0)
            .0,
        [10, 10, 10]
    );
    assert_eq!(st.previews.lock().unwrap().get("src"), Some(&old_prev));
    assert!(!new_prev.exists(), "ภาพตัวอย่างของรูปที่ยกเลิกถูกลบ");
    assert!(!st.restore_prev(), "คืนแล้วไม่มีอะไรให้คืนซ้ำ");
    std::fs::remove_dir_all(&dir).unwrap();
}

/// เปิดรูปใหม่ซ้อนจากหน้าครอปที่ยังไม่กดใช้ ของที่จำไว้ต้องเป็นรูปที่กดใช้ล่าสุด ไม่ใช่รูปที่ยังไม่ได้ใช้
#[test]
fn second_open_keeps_last_chosen() {
    let st = PosterState::default();
    *st.source.lock().unwrap() = Some(img(10));
    *st.chosen.lock().unwrap() = Some((vec![9], "png".into()));
    st.open_source(img(50));
    st.open_source(img(90));
    assert!(st.restore_prev());
    assert_eq!(st.chosen.lock().unwrap().as_ref().unwrap().0, vec![9]);
    assert_eq!(
        st.source
            .lock()
            .unwrap()
            .as_ref()
            .unwrap()
            .img
            .get_pixel(0, 0)
            .0,
        [10, 10, 10]
    );
}

/// ไม่มีรูปที่กดใช้ก่อนเปิด ยกเลิกแล้วไม่มีอะไรให้คืน · ล้างรูปแล้วของที่จำไว้หายด้วย
#[test]
fn nothing_to_restore_without_chosen_or_after_clear() {
    let st = PosterState::default();
    *st.source.lock().unwrap() = Some(img(10));
    st.open_source(img(20));
    assert!(!st.restore_prev());
    *st.chosen.lock().unwrap() = Some((vec![1], "jpg".into()));
    st.open_source(img(30));
    st.drop_prev();
    assert!(!st.restore_prev());
}

/// BUGS ข้อ 174.14 · เปิดรูปใหม่ระหว่างที่คำสั่งทำรูปวิ่งอยู่ ช่องรูปต้องไม่ว่างแม้ชั่วขณะ
/// อ่านแบบเดียวกับ poster_render (กุญแจ rendered แล้ว source) วนอ่านพร้อมกับเปิดรูปใหม่ 2,000 รอบ · โค้ดเดิมยกรูปออกก่อนใส่ เจอช่องว่างภายในไม่กี่รอบ
#[test]
fn open_never_leaves_slot_empty() {
    let st = PosterState::default();
    *st.source.lock().unwrap() = Some(img(1));
    let done = std::sync::atomic::AtomicBool::new(false);
    let empty = std::sync::atomic::AtomicUsize::new(0);
    std::thread::scope(|s| {
        s.spawn(|| {
            while !done.load(std::sync::atomic::Ordering::Relaxed) {
                let _cache = st.rendered.lock().unwrap();
                if st.source.lock().unwrap().is_none() {
                    empty.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
                }
            }
        });
        for i in 0..2000u32 {
            *st.chosen.lock().unwrap() = Some((vec![1], "jpg".into()));
            st.open_source(img((i % 250) as u8));
        }
        done.store(true, std::sync::atomic::Ordering::Relaxed);
    });
    assert_eq!(
        empty.load(std::sync::atomic::Ordering::Relaxed),
        0,
        "คำสั่งทำรูปเห็นช่องรูปว่าง"
    );
}

/// AUDIT 2026-12-12 ข้อ 38 39 · mkvpropedit ไม่ถูกตัดที่ 5 นาที · ธงกำลังใส่โปสเตอร์ใช้ตัวที่คืนเองตอนพัง
/// ทั้งสองต้องเปิดโปรแกรมกับไฟล์จริงถึงจะเห็น ตรวจที่ซอร์ส แก้กลับแบบเดิมแล้วเทสนี้แดง
#[test]
fn propedit_not_cut_and_flag_released() {
    assert!(
        PROPEDIT_LIMIT >= std::time::Duration::from_secs(3600),
        "เวลารอต้องไม่ต่ำกว่า 1 ชั่วโมง"
    );
    let apply = include_str!("apply_cover.rs");
    assert!(
        apply.contains("run_tool_timeout(&d.tools, \"mkvpropedit\", &args, PROPEDIT_LIMIT)"),
        "mkvpropedit ใช้ PROPEDIT_LIMIT"
    );
    assert!(!apply.contains("Duration::from_secs(300)"), "ไม่มีตัวตัด 5 นาที");
    let m = include_str!("mod.rs");
    let at = m.find("pub async fn poster_apply").unwrap();
    let body = &m[at..at + m[at..].find("\n}").unwrap()];
    assert!(
        body.contains("Running::take(&st.running)") && !body.contains("st.running.store(false"),
        "{body}"
    );
}
