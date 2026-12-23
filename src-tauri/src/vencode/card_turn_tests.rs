use std::cell::RefCell;
use std::path::Path;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};

use super::*;
use crate::vencode::codecs;

/// การ์ด AMD ทำทีละงาน ตัวที่รอบอกว่ารออะไร หยุดระหว่างรอได้ · ยี่ห้ออื่นไม่ต้องรอ
#[test]
fn amd_waits_for_its_turn_and_others_do_not() {
    let amd = codecs::find("hevc_amf").unwrap();
    let nvidia = codecs::find("hevc_nvenc").unwrap();
    let said = RefCell::new(vec![]);
    let halt = AtomicBool::new(false);
    let none = Path::new("");
    let emit = |step: Step| {
        said.borrow_mut().push(step.phase);
        halt.store(true, Ordering::SeqCst);
    };
    let cx = Ctx {
        tools: none,
        work: none,
        user_encoders: none,
        priority: "normal",
        expect: None,
        stop: &|| halt.load(Ordering::SeqCst),
        emit: &emit,
    };
    let first = wait(amd, &cx).unwrap();
    assert!(wait(nvidia, &cx).is_some());
    assert!(said.borrow().is_empty());
    assert!(wait(amd, &cx).is_none(), "การ์ดไม่ว่าง และถูกสั่งหยุด");
    assert_eq!(*said.borrow(), ["รอการ์ดจอ AMD ทำเรื่องอื่นให้เสร็จก่อน"]);
    drop(first);
    assert!(wait(amd, &cx).is_some());
}

#[test]
fn two_threads_never_hold_the_card_together() {
    let amd = codecs::find("av1_amf").unwrap();
    let (inside, most) = (AtomicUsize::new(0), AtomicUsize::new(0));
    std::thread::scope(|s| {
        for _ in 0..3 {
            s.spawn(|| {
                let none = Path::new("");
                let cx = Ctx {
                    tools: none,
                    work: none,
                    user_encoders: none,
                    priority: "normal",
                    expect: None,
                    stop: &|| false,
                    emit: &|_| {},
                };
                let _turn = wait(amd, &cx).unwrap();
                most.fetch_max(inside.fetch_add(1, Ordering::SeqCst) + 1, Ordering::SeqCst);
                std::thread::sleep(Duration::from_millis(20));
                inside.fetch_sub(1, Ordering::SeqCst);
            });
        }
    });
    assert_eq!(most.load(Ordering::SeqCst), 1);
}
