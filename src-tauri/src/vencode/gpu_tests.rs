use super::*;
use crate::app::testkit::tools;
use crate::app::tools::ToolFail;

fn failure(code: i32, line: &str) -> Trouble {
    Trouble::Failed(proc::Failure {
        why: ToolFail {
            why: "พัง".into(),
            detail: None,
            known: false,
        },
        lines: vec![line.into()],
        warned: vec![],
        code: Some(code),
    })
}

const CRASH: i32 = 3_221_225_477_u32 as i32;

/// ไดรเวอร์ล้มสุ่ม ลองซ้ำหนึ่งครั้ง · ล้มเพราะเหตุอื่นไม่ลองซ้ำ
#[test]
fn a_driver_crash_gets_one_more_try() {
    let amd = codecs::find("hevc_amf").unwrap();
    let run = |results: Vec<Option<i32>>| {
        let mut left = results.into_iter();
        let mut count = 0;
        let end = twice(
            || {
                count += 1;
                left.next()
                    .unwrap()
                    .map_or(Ok(vec![]), |code| Err(failure(code, "x")))
            },
            |f| why::driver_fell(amd, f.code),
        );
        (count, end.is_none())
    };
    assert_eq!(run(vec![None]), (1, true));
    assert_eq!(
        run(vec![Some(CRASH), None]),
        (2, true),
        "ครั้งที่สองผ่าน แปลว่าใช้ได้"
    );
    assert_eq!(run(vec![Some(CRASH), Some(CRASH)]), (2, false));
    assert_eq!(run(vec![Some(8)]), (1, false));
}

#[test]
fn the_card_name_is_read_from_the_driver() {
    let name = |line: &str| name_in(&[line.to_string()]);
    assert_eq!(
        name(
            "[D3D11VA @ 0000025e16653100] [info] Using device 1002:1636 (AMD Radeon(TM) Graphics)."
        )
        .as_deref(),
        Some("AMD Radeon(TM) Graphics")
    );
    assert_eq!(name("Using device 10de:1f99 ()."), None);
    assert_eq!(name("อย่างอื่น"), None);
}

/// ลองจริงกับเครื่องที่รันเทส ไม่ผูกกับการ์ดรุ่นไหน
#[test]
fn every_card_encoder_gets_an_answer_quickly() {
    let began = Instant::now();
    let all = probe(&tools(), &|| false);
    assert!(
        began.elapsed() < Duration::from_secs(30),
        "{:?}",
        began.elapsed()
    );
    let want: Vec<&str> = codecs::table()
        .codecs
        .iter()
        .filter(|c| !c.hardware.is_empty())
        .map(|c| c.id)
        .collect();
    let got: Vec<&str> = all.iter().map(|s| s.id.as_str()).collect();
    assert_eq!(got, want);
    for s in &all {
        assert_eq!(s.ok, s.why.is_empty(), "{s:?}");
        assert!(!s.card.is_empty(), "{s:?}");
    }
    eprintln!("{:?} {all:#?}", began.elapsed());
}

/// กดหยุดหรือปิดโปรแกรมแล้วต้องเลิกทันที
#[test]
fn stopping_ends_the_probe_at_once() {
    let began = Instant::now();
    let all = probe(&tools(), &|| true);
    assert!(all.iter().all(|s| !s.ok));
    assert!(
        began.elapsed() < Duration::from_secs(5),
        "{:?}",
        began.elapsed()
    );
}
