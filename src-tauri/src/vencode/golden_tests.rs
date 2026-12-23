//! คำสั่งของชุดตั้งต้นทุกชุดกับต้นฉบับห้าแบบ ต้องเหมือนที่ชั้น 1.2 สร้างทุกตัวอักษรเมื่อไม่ได้เปิดตัวกรอง (BUGS ข้อ 1074)
//! golden-1.2.txt สร้างจากโค้ดของ commit 92c8bd35 ก่อนมีตัวกรอง · เปลี่ยนคำสั่งโดยตั้งใจในชั้นหลัง ต้องอ่านผลต่างทีละบรรทัดก่อนแก้ไฟล์นี้
use super::args::VideoJob;
use super::presets;
use super::size;
use super::source::SourceInfo;
use super::spec::EncodeJob;
use super::testkit::paper;
use super::timing::Rational;
use super::tracks;

fn sources() -> Vec<(&'static str, SourceInfo)> {
    let edit = |change: &dyn Fn(&mut SourceInfo)| {
        let mut s = paper();
        change(&mut s);
        s
    };
    vec![
        ("hd", paper()),
        (
            "uhd-hdr",
            edit(&|s| {
                let v = &mut s.video;
                (v.width, v.height, v.bits) = (3840, 2160, 10);
                v.pix_fmt = "yuv420p10le".into();
                v.transfer = "smpte2084".into();
                v.primaries = "bt2020".into();
                v.matrix = "bt2020nc".into();
                v.hdr = "hdr10".into();
            }),
        ),
        (
            "dvd",
            edit(&|s| {
                let v = &mut s.video;
                (v.width, v.height) = (720, 480);
                v.sar = "32:27".into();
                v.field_order = "tt".into();
                (v.fps, v.avg_fps) = (30_000.0 / 1001.0, 30_000.0 / 1001.0);
                v.rate = Rational {
                    num: 30_000,
                    den: 1001,
                };
            }),
        ),
        (
            "phone",
            edit(&|s| {
                let v = &mut s.video;
                v.rotation = -90;
                v.vfr = true;
                v.range = "pc".into();
                (v.fps, v.avg_fps, v.peak_fps) = (30.0, 28.5, 30.2);
            }),
        ),
        (
            "odd-444",
            edit(&|s| {
                let v = &mut s.video;
                (v.width, v.height) = (853, 479);
                v.chroma = "444".into();
                v.pix_fmt = "yuv444p".into();
            }),
        ),
    ]
}

/// บรรทัดละหนึ่งรอบของหนึ่งชุดกับหนึ่งต้นฉบับ
fn commands() -> String {
    let mut out = String::new();
    let all = presets::all().unwrap();
    assert!(all.len() >= 55, "ชุดตั้งต้นหาย เหลือ {}", all.len());
    for preset in &all {
        for (name, src) in sources() {
            let job = EncodeJob {
                src: src.path.clone(),
                spec: preset.spec.clone(),
                ..EncodeJob::default()
            };
            let made = VideoJob::new(&job, &src).and_then(|v| {
                let t = tracks::resolve(&job, &src, v.container);
                let kbps = size::planned_kbps(&job, &src, &t)?;
                let need = size::need_bytes(&v, &job, &t, None);
                let lines = v
                    .plan()
                    .into_iter()
                    .map(|p| v.args(p, kbps, "out").join(" "));
                Ok(format!("{need} {}", lines.collect::<Vec<_>>().join(" || ")))
            });
            let made = made.unwrap_or_else(|e| format!("ทำไม่ได้ {e}"));
            out.extend([preset.id.as_str(), " ", name, " ", &made, "\n"]);
        }
    }
    out
}

#[test]
fn commands_are_unchanged_when_every_filter_is_off() {
    let was = include_str!("golden-1.2.txt").replace("\r\n", "\n");
    let now = commands();
    for (a, b) in was.lines().zip(now.lines()) {
        assert_eq!(a, b);
    }
    assert_eq!(was.lines().count(), now.lines().count());
}
