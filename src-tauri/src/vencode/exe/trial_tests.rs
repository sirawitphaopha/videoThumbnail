use super::super::testkit::{ALL, around, engine, enlist, real};
use super::super::tongue::of;
use super::*;

/// ตัวจริงทุกตัวต้องผ่าน และผ่านด้วยท่อเดียวกับตอนแปลงจริง
#[test]
fn every_real_encoder_passes() {
    for (codec, path, name, _) in ALL {
        let Some(path) = real(path) else { continue };
        let exe = enlist(codec, &path, name, &[]);
        let tongue = engine(&exe).tongue;
        let made = around(&|| false, |cx| try_out(&exe, tongue, cx));
        assert_eq!(made, Ok(()), "{name}");
    }
}

/// ตัวที่พูดคนละภาษากับที่คิด หรือไม่ใช่ตัวเข้ารหัส ต้องไม่ผ่าน พร้อมคำของมันเอง
#[test]
fn a_wrong_program_is_refused_with_its_own_words() {
    let Some(path) = real("_built/x265.exe") else {
        return;
    };
    let exe = enlist("x264", &path, "x265", &[]);
    let made = around(&|| false, |cx| try_out(&exe, of("x264").unwrap(), cx));
    let Err(No::Why(why)) = made else {
        panic!("{made:?}");
    };
    assert!(why.starts_with("เข้ารหัสภาพ 8 บิตไม่ได้ x265 บอกว่า"), "{why}");
}

/// 🔴 จบเหมือนสำเร็จแต่ภาพไม่ครบ จับได้เพราะนับเฟรมที่ถอดได้จริง ไม่ใช่เชื่อรหัสจบ
#[test]
fn a_short_file_does_not_pass() {
    let Some(path) = real("x264/x264-r3222-b35605a.exe") else {
        return;
    };
    let exe = enlist("x264", &path, "x264", &[]);
    let careless = Tongue {
        input: "--demuxer y4m --seek 4",
        ..*of("x264").unwrap()
    };
    let made = around(&|| false, |cx| try_out(&exe, &careless, cx));
    let why = "ลองเข้ารหัสภาพ 8 บิต 24 เฟรม ได้ออกมา 20 เฟรม จึงใช้ตัวนี้ไม่ได้";
    assert_eq!(made, Err(No::Why(why.into())));
}

#[test]
fn stopping_is_not_a_refusal() {
    let Some(path) = real("_built/x265.exe") else {
        return;
    };
    let exe = enlist("x265", &path, "x265", &[]);
    let made = around(&|| true, |cx| try_out(&exe, of("x265").unwrap(), cx));
    assert_eq!(made, Err(No::Stopped));
}
