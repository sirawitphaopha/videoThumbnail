use super::super::testkit::paper;
use super::*;

fn plan(change: impl FnOnce(&mut AnimSpec), src: Arc<SourceInfo>) -> Result<Plan, String> {
    let mut spec = AnimSpec {
        from: 10.0,
        to: 20.0,
        ..AnimSpec::default()
    };
    change(&mut spec);
    Plan::new(&spec, src)
}

fn film() -> Arc<SourceInfo> {
    paper(1920, 1080, 24.0)
}

#[test]
fn usual_gif_is_half_the_film_at_640() {
    let p = plan(|_| {}, film()).unwrap();
    assert_eq!((p.frames, p.rate.to_string()), (120, "12".into()));
    assert_eq!(p.size, sizing::Size { w: 640, h: 360 });
    assert_eq!(p.pix, "yuv444p");
}

#[test]
fn each_kind_keeps_its_own_depth() {
    let pix = |kind, bits| {
        let p = plan(
            |s| {
                s.kind = kind;
                s.bits = bits;
            },
            film(),
        );
        p.unwrap().pix
    };
    assert_eq!(pix(Kind::Webp, 10), "yuv444p");
    assert_eq!(pix(Kind::Avif, 8), "yuv420p");
    assert_eq!(pix(Kind::Avif, 10), "yuv420p10le");
}

/// ด้านยาวเกินเพดานของนามสกุล บอกเพดานกับขนาดที่ตั้งไว้ · หนังแนวตั้งชนที่ความสูง
#[test]
fn too_big_a_side_is_refused() {
    let grown = |width, src| {
        plan(
            |s| {
                s.kind = Kind::Webp;
                s.width = width;
                s.picture.filters.enlarge = true;
            },
            src,
        )
    };
    assert!(grown(16_382, film()).is_ok());
    let why = grown(16_400, film()).err().unwrap();
    assert!(why.contains("16383") && why.contains("16400"), "{why}");
    assert!(grown(12_000, paper(1080, 1920, 24.0)).is_err());
}

/// ค่าปรับภาพที่ใช้ไม่ได้ หยุดก่อนถอดหนังพร้อมบอกเหตุ
#[test]
fn bad_picture_settings_are_told() {
    let why = plan(|s| s.picture.filters.lut = "D:\\ไม่มี.cube".into(), film()).err();
    assert!(why.is_some_and(|w| w.len() > 10));
    let late = plan(|s| (s.from, s.to) = (9000.0, 9010.0), film()).err();
    assert!(late.unwrap().contains("หลังจบเรื่อง"));
}

/// เฟรมเรตตั้งที่ช่องเดียว ที่ค้างมากับค่าปรับภาพไม่มีผล
#[test]
fn picture_rate_is_ignored() {
    let p = plan(
        |s| {
            s.picture.filters.fps.mode = "cfr".into();
            s.picture.filters.fps.value = "5".into();
        },
        film(),
    )
    .unwrap();
    assert_eq!(
        (p.frames, p.job.spec.picture.filters.fps.mode.as_str()),
        (120, "")
    );
}

/// เปลี่ยนแค่ตอนทำไฟล์ใช้ม้วนเดิม เปลี่ยนภาพต้องถ่ายใหม่
#[test]
fn key_follows_the_picture_only() {
    let key = |change: fn(&mut AnimSpec)| plan(change, film()).unwrap().key();
    let base = key(|_| {});
    let same: [fn(&mut AnimSpec); 6] = [
        |s| s.quality = 20,
        |s| s.colors = 16,
        |s| s.rounds = 3,
        |s| s.play = super::super::spec::Play::Bounce,
        |s| s.max_kb = 100,
        |s| s.effort = 2,
    ];
    for change in same {
        assert_eq!(key(change), base);
    }
    let other: [fn(&mut AnimSpec); 7] = [
        |s| s.from = 10.5,
        |s| s.width = 480,
        |s| s.speed = 2.0,
        |s| s.kind = Kind::Avif,
        |s| s.fps.mode = super::super::spec::FpsMode::Same,
        |s| s.picture.filters.color.gray = true,
        |s| {
            s.crop = Some(crate::vencode::picture::Borders {
                top: 10,
                ..Default::default()
            })
        },
    ];
    for change in other {
        assert_ne!(key(change), base);
    }
}
