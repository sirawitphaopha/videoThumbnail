use super::super::testkit::*;
use super::*;
use crate::vencode::picture::Borders;

const HD: u64 = 1920 * 1080;

/// ขนาดไฟล์ที่ได้ถ้าภาพใช้บิตเป็น times เท่าของตาราง
fn sized(times: f64) -> u64 {
    let picture = HD as f64 * FPS * per_dot(HD as f64) * times;
    ((picture + 540_000.0) * 7200.0 / 8.0) as u64
}

#[test]
fn bigger_pictures_use_fewer_bits_per_dot() {
    let table = Guide::of(&[]);
    let each = |w: u64, h: u64| table.kbps(w * h)[1] / (w * h) as f64;
    assert!(each(720, 480) > each(1280, 720) && each(1280, 720) > each(1920, 1080));
    assert!(each(1920, 1080) > each(3840, 2160));
    // ตัดขอบดำแล้วอยู่แถวเดียวกัน
    assert!((each(1920, 800) - each(1920, 1080)).abs() < 1e-9);
    assert!((each(1280, 536) - each(1280, 720)).abs() < 1e-9);
    assert!((each(3840, 1600) - each(3840, 2160)).abs() < 1e-9);
    let [low, high] = table.kbps(HD);
    assert!(1500.0 < low && low < high && high < 8000.0, "{low} {high}");
}

/// ไฟล์จริงพอแล้วค่ากลางขยับตาม · เรื่องแปลกเรื่องเดียวไม่พาไป ไฟล์น้อยไปใช้ตาราง
#[test]
fn real_files_move_the_middle() {
    let table = Guide::of(&[]).kbps(HD);
    let mut all: Vec<Encoded> = (0..ENOUGH - 1)
        .map(|n| encoded(&n.to_string(), sized(1.5)))
        .collect();
    assert_eq!(Guide::of(&all).real, 0);
    assert_eq!(Guide::of(&all).kbps(HD), table);
    all.push(encoded("แปลก", sized(40.0)));
    let guide = Guide::of(&all);
    assert_eq!(guide.real, ENOUGH);
    let moved = guide.kbps(HD)[0] / table[0];
    assert!((moved - 1.5).abs() < 0.01, "{moved}");
    // ใช้กับความละเอียดอื่นได้ด้วย
    let small = guide.kbps(720 * 480)[0] / Guide::of(&[]).kbps(720 * 480)[0];
    assert!((small - 1.5).abs() < 0.01, "{small}");
    let wild: Vec<Encoded> = (0..9)
        .map(|n| encoded(&n.to_string(), sized(40.0)))
        .collect();
    let capped = Guide::of(&wild).kbps(HD)[0] / table[0];
    assert!((capped - TRUST[1]).abs() < 1e-9, "{capped}");
}

/// ไฟล์ที่บอกไม่ได้ว่าภาพต้องใช้บิตเท่าไหร่ ไม่เอามาคิด
#[test]
fn files_that_say_nothing_are_left_out() {
    let mode = |mode: &str| {
        let mode = mode.to_string();
        move |e: &mut Encoded| e.spec.video.rate.mode.clone_from(&mode)
    };
    let (sized_mode, bitrate, score) = (mode("size"), mode("bitrate"), mode("score"));
    type Edit<'a> = &'a dyn Fn(&mut Encoded);
    let cases: [(&str, Edit, bool); 11] = [
        ("ปกติ", &|_| {}, true),
        ("ตั้งคะแนน", &score, true),
        ("ตั้งขนาด", &sized_mode, false),
        ("ตั้งบิตเรต", &bitrate, false),
        ("H.264", &|e| e.spec.video.encoder = "x264".into(), false),
        (
            "การ์ดจอ",
            &|e| e.spec.video.encoder = "hevc_nvenc".into(),
            true,
        ),
        ("ตัดช่วง", &|e| e.cut = Some([0.0, 5.0]), false),
        ("รวมฉาก", &|e| e.joined = true, false),
        ("ต้นฉบับเสีย", &|e| e.result.damaged = true, false),
        ("ไม่รู้เฟรม", &|e| e.result.frames = 0, false),
        (
            "เสียงอ่านไม่ออก",
            &|e| {
                if let Some(a) = &mut e.after {
                    a.audio = "อะไร".into();
                }
            },
            false,
        ),
    ];
    for (what, edit, used) in cases {
        let mut e = encoded("a", sized(1.0));
        edit(&mut e);
        assert_eq!(share(&e).is_some(), used, "{what}");
    }
}

/// ยังไม่เคยอ่านไฟล์ใหม่ คิดจากต้นฉบับ · ย่อหรือเอาเสียงออกแล้วบอกไม่ได้
#[test]
fn the_source_stands_in_until_the_new_file_is_read() {
    let unread = |edit: &dyn Fn(&mut Encoded)| {
        let mut e = encoded("a", sized(1.0));
        e.before = e.after.take();
        edit(&mut e);
        share(&e)
    };
    let plain = unread(&|_| {}).unwrap();
    assert!((plain - 1.0).abs() < 0.01, "{plain}");
    let cropped = unread(&|e| {
        e.crop = Some(Borders {
            top: 140,
            bottom: 140,
            ..Borders::default()
        });
    });
    assert!(cropped.unwrap() > 1.3, "จุดน้อยลง บิตต่อจุดต้องมากขึ้น");
    assert_eq!(unread(&|e| e.spec.picture.short = 720), None);
    assert_eq!(unread(&|e| e.spec.audio.mode = "none".into()), None);
    assert_eq!(unread(&|e| e.before = None), None);
}
