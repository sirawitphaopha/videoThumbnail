//! หาขอบดำ ภาพสลับเส้น และจอดำกับหนังสั้นที่สร้างเอง (BUGS ข้อ 1074)
use crate::app::finish::Trouble;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Instant;

use super::*;
use crate::app::testkit::{TempDir, tools};
use crate::vencode::testkit::{ffmpeg, listing};

pub(super) fn seen(path: &Path, work: &TempDir) -> EncodeLook {
    let job = EncodeJob {
        src: path.to_string_lossy().into(),
        ..EncodeJob::default()
    };
    with_ctx(work, &|| false, |cx| look(&job, cx)).unwrap()
}

fn with_ctx<T>(work: &TempDir, stop: &(dyn Fn() -> bool + Sync), run: impl FnOnce(&Ctx) -> T) -> T {
    run(&Ctx {
        tools: &tools(),
        work: work.path(),
        user_encoders: work.path(),
        priority: "normal",
        expect: None,
        stop,
        emit: &|_| {},
    })
}

/// หนังที่บีบจริง ขอบสี่ด้านไม่เท่ากัน มีฉากมืดล้วน ฉากที่ขอบภาพมืด และจอดำหัวท้าย
fn bordered(dir: &TempDir, name: &str, [t, b, l, r]: [u32; 4], pix: &str) -> PathBuf {
    let (w, h) = (640 - l - r, 360 - t - b);
    let out = dir.path().join(name);
    // หนึ่งวินาทีดำ สามวินาทีสว่าง สองวินาทีมืดมีแสงกลางจอ สองวินาทีมืดสนิท สองวินาทีสว่าง วินาทีครึ่งดำ
    let black = |d: f64| format!("color=black:s={w}x{h}:r=24:d={d}");
    // ลายคมจัดของ testsrc2 ดูเหมือนเส้นหวี เบลอให้เป็นภาพแบบกล้องถ่าย
    let bright = |d: f64| format!("testsrc2=s={w}x{h}:r=24:d={d},gblur=1.2,eq=brightness=0.1");
    let lamp = format!(
        "nullsrc=s={w}x{h}:r=24:d=2,geq=lum='16+150*lt(hypot(X-W/2-90*sin(N/9),Y-H/2-50*cos(N/7)),60)':cb=128:cr=128"
    );
    let parts = [
        black(1.0),
        bright(3.0),
        lamp,
        black(2.0),
        bright(2.0),
        black(1.5),
    ];
    let inputs: String = parts
        .iter()
        .map(|p| format!("-f lavfi -i {} ", p.replace(' ', "~")))
        .collect();
    let join: String = (0..parts.len())
        .map(|i| format!("[{i}:v]format=yuv420p,setsar=1[p{i}];"))
        .collect();
    let labels: String = (0..parts.len()).map(|i| format!("[p{i}]")).collect();
    ffmpeg(
        &format!(
            "{inputs}-filter_complex {join}{labels}concat=n={}:v=1,format={pix},pad=640:360:{l}:{t} -c:v libx264 -crf 20 -preset veryfast -g 12",
            parts.len()
        ),
        &[],
        &out,
    );
    out
}

#[test]
fn borders_survive_real_compression_and_dark_scenes() {
    let dir = TempDir::new("venc-look");
    for (name, edges, pix) in [
        ("a.mkv", [48, 36, 6, 10], "yuv420p"),
        ("b.mkv", [0, 0, 0, 0], "yuv420p"),
        ("c.mkv", [22, 0, 0, 14], "yuv420p10le"),
        ("d.mkv", [21, 35, 3, 9], "yuv444p"),
    ] {
        let file = bordered(&dir, name, edges, pix);
        let made = seen(&file, &dir);
        let c = made.crop.unwrap_or_else(|| panic!("{name} ไม่ได้ขอบ"));
        assert_eq!([c.top, c.bottom, c.left, c.right], edges, "{name} {c:?}");
        assert!(c.sure && c.samples >= 6, "{name} {c:?}");
        assert_eq!(made.scan.kind, "progressive", "{name} {:?}", made.scan);
        assert!(
            (made.black.start - 1.0).abs() < 0.1,
            "{name} {:?}",
            made.black
        );
        assert!(
            (made.black.end - 1.5).abs() < 0.1,
            "{name} {:?}",
            made.black
        );
        std::fs::remove_file(file).unwrap();
        assert_eq!(listing(dir.path()), Vec::<String>::new(), "เหลือไฟล์ชั่วคราว");
    }
}

/// ไฟล์ยาวดูเฉพาะเฟรมหลักหลายจุด ได้คำตอบเดียวกับอ่านทั้งไฟล์ · มีเฟรมหลักเฟรมเดียวก็ยังดูได้ แค่ไม่กล้าบอกว่าแน่
#[test]
fn long_files_are_sampled_from_key_frames() {
    let dir = TempDir::new("venc-long");
    let short = bordered(&dir, "short.mkv", [48, 36, 6, 10], "yuv420p");
    let long = dir.path().join("long.mkv");
    ffmpeg("-stream_loop 6 -i @ -c copy", &[&short], &long);
    let made = seen(&long, &dir);
    let c = made.crop.unwrap();
    assert_eq!([c.top, c.bottom, c.left, c.right], [48, 36, 6, 10], "{c:?}");
    assert!(c.sure && c.samples >= 8, "{c:?}");
    assert_eq!(made.scan.kind, "progressive");
    assert!(
        (made.black.start - 1.0).abs() < 0.1 && (made.black.end - 1.5).abs() < 0.1,
        "{:?}",
        made.black
    );
    let lone = dir.path().join("lone.mkv");
    ffmpeg(
        "-f lavfi -i testsrc2=s=300x140:r=24:d=70 -vf pad=320:180:12:20 -c:v libx264 -preset ultrafast -g 9999 -sc_threshold 0",
        &[],
        &lone,
    );
    let c = seen(&lone, &dir).crop.unwrap();
    assert_eq!(
        [c.top, c.bottom, c.left, c.right, c.samples],
        [20, 20, 12, 8, 1],
        "{c:?}"
    );
    assert!(!c.sure, "เห็นเฟรมเดียวทั้งเรื่อง");
    // ภาพนิ่งทั้งเรื่องแต่คนละเฟรม นับครบทุกช่วง
    let still = dir.path().join("still.mkv");
    ffmpeg(
        "-f lavfi -i color=0x808080:s=300x140:r=24:d=70 -vf pad=320:180:12:20 -c:v libx264 -preset ultrafast -g 24",
        &[],
        &still,
    );
    let c = seen(&still, &dir).crop.unwrap();
    assert!(c.sure && c.samples == 24, "{c:?}");
}

/// ขอบเป็นของภาพหลังหมุนตามป้าย วิดีโอมือถือบนล่างต้องไม่สลับเป็นซ้ายขวา
#[test]
fn borders_of_a_rotated_phone_clip_are_upright() {
    let dir = TempDir::new("venc-turn");
    let flat = bordered(&dir, "flat.mp4", [48, 36, 6, 10], "yuv420p");
    let phone = dir.path().join("phone.mp4");
    ffmpeg("-display_rotation 90 -i @ -c copy", &[&flat], &phone);
    let c = seen(&phone, &dir).crop.unwrap();
    // หมุนทวนเข็ม บนเดิมไปอยู่ซ้าย ขวาเดิมไปอยู่บน
    assert_eq!([c.top, c.bottom, c.left, c.right], [10, 6, 48, 36], "{c:?}");
}

/// ฟิล์ม วิดีโอสลับเส้น และครึ่งต่อครึ่ง ทั้งครึ่งบนมาก่อนและครึ่งล่างมาก่อน
#[test]
fn interlaced_kinds_are_named() {
    let dir = TempDir::new("venc-scan");
    let film = |first: &str, field: &str, d: u32| {
        format!(
            "testsrc2=s=640x360:r=24000/1001:d={d},format=yuv420p,telecine=pattern=23:first_field={first},setfield={field}"
        )
    };
    let tv = |how: &str, field: &str, d: u32| {
        format!(
            "testsrc2=s=640x360:r=60000/1001:d={d},format=yuv420p,tinterlace={how},setfield={field}"
        )
    };
    let code = "-c:v libx264 -crf 18 -preset veryfast -flags +ilme+ildct -g 15";
    let made = |name: &str, source: &str| {
        let out = dir.path().join(name);
        ffmpeg(&format!("-f lavfi -i {source} {code}"), &[], &out);
        let s = seen(&out, &dir).scan;
        (s.kind.clone(), s.order.clone(), s)
    };
    let (kind, order, s) = made("film.mkv", &film("top", "tff", 20));
    assert_eq!(
        (kind.as_str(), order.as_str()),
        ("telecine", "tff"),
        "{s:?}"
    );
    assert!(s.text.contains("23.976"));
    let (kind, order, s) = made("film-b.mkv", &film("bottom", "bff", 20));
    assert_eq!(
        (kind.as_str(), order.as_str()),
        ("telecine", "bff"),
        "{s:?}"
    );
    let (kind, order, s) = made("tv.mkv", &tv("interleave_top", "tff", 20));
    assert_eq!(
        (kind.as_str(), order.as_str()),
        ("interlaced", "tff"),
        "{s:?}"
    );
    let (kind, order, s) = made("tv-b.mkv", &tv("interleave_bottom", "bff", 20));
    assert_eq!(
        (kind.as_str(), order.as_str()),
        ("interlaced", "bff"),
        "{s:?}"
    );
    let both = dir.path().join("both.mkv");
    ffmpeg(
        &format!(
            "-f lavfi -i {} -f lavfi -i {} -filter_complex [0:v][1:v]concat=n=2:v=1 {code}",
            film("top", "tff", 12),
            tv("interleave_top", "tff", 12)
        ),
        &[],
        &both,
    );
    let s = seen(&both, &dir).scan;
    assert_eq!(
        (s.kind.as_str(), s.order.as_str()),
        ("mixed", "tff"),
        "{s:?}"
    );
}

/// ไฟล์ที่ไม่ได้ติดป้ายสลับเส้น วัดลำดับครึ่งภาพให้ก่อนแก้ · ติดป้ายแล้วไม่เสียเวลาวัด
#[test]
fn unmarked_files_get_their_field_order_measured() {
    let dir = TempDir::new("venc-field");
    let out = dir.path().join("unmarked.mkv");
    ffmpeg(
        "-f lavfi -i testsrc2=s=640x360:r=60000/1001:d=8,format=yuv420p,tinterlace=interleave_bottom,setfield=prog -c:v ffv1 -field_order progressive",
        &[],
        &out,
    );
    let f = |json: &str| serde_json::from_str(json).unwrap();
    let mut src = source::read(&tools(), &out).unwrap();
    assert!(
        !src.video.interlaced(),
        "คลิปลองต้องไม่ติดป้าย {}",
        src.video.field_order
    );
    with_ctx(&dir, &|| false, |cx| settle_field(&mut src, &f("{}"), cx));
    assert_eq!(src.video.first_field, "", "ไม่ได้แก้สลับเส้น ไม่ต้องวัด");
    with_ctx(&dir, &|| false, |cx| {
        settle_field(&mut src, &f(r#"{ "scan": "deint" }"#), cx)
    });
    assert_eq!(src.video.first_field, "bff");
    src.video.first_field = "";
    src.video.field_order = "tt".into();
    with_ctx(&dir, &|| false, |cx| {
        settle_field(&mut src, &f(r#"{ "scan": "deint" }"#), cx)
    });
    assert_eq!(src.video.first_field, "");
}

/// ทั้งเรื่องดำ และไฟล์ที่ไม่มีภาพให้ดู ต้องบอกว่าดูไม่ได้ ไม่ล้ม
#[test]
fn black_films_have_no_borders_to_find() {
    let dir = TempDir::new("venc-black");
    let out = dir.path().join("black.mkv");
    ffmpeg(
        "-f lavfi -i color=black:s=320x180:r=24:d=6 -c:v libx264",
        &[],
        &out,
    );
    let made = seen(&out, &dir);
    assert_eq!(made.crop, None);
    assert_eq!(made.scan.kind, "unknown");
    assert!(
        (made.black.start - 6.0).abs() < 0.1 && made.black.end == 0.0,
        "{:?}",
        made.black
    );
}

/// วิดีโอ RGB ไม่มีแผ่นความสว่างให้แยก เดิมบอกว่าไม่มีจอดำทุกไฟล์ · ลองทั้ง 8 บิตกับ 10 บิต พร้อมขอบดำ
#[test]
fn rgb_films_have_their_black_found_too() {
    let dir = TempDir::new("venc-rgb");
    for (name, dots) in [("a.mkv", "gbrp"), ("b.mkv", "gbrp10le")] {
        let out = dir.path().join(name);
        ffmpeg(
            &format!(
                "-f lavfi -i testsrc2=s=320x140:r=24:d=6,pad=320:180:0:20,drawbox=t=fill:c=black:enable='lt(t,2)+gte(t,5)',format={dots} -c:v ffv1"
            ),
            &[],
            &out,
        );
        let made = seen(&out, &dir);
        let near = |a: f64, b: f64| (a - b).abs() < 0.1;
        assert!(
            near(made.black.start, 2.0) && near(made.black.end, 1.0),
            "{name} {:?}",
            made.black
        );
        let crop = made.crop.unwrap();
        assert_eq!((crop.top, crop.bottom), (20, 20), "{name}");
    }
}

#[test]
fn asking_to_stop_ends_quickly_and_leaves_nothing() {
    let dir = TempDir::new("venc-halt");
    let file = bordered(&dir, "a.mkv", [48, 36, 6, 10], "yuv420p");
    let stop = AtomicBool::new(false);
    let job = EncodeJob {
        src: file.to_string_lossy().into(),
        ..EncodeJob::default()
    };
    let asked = std::sync::Mutex::new(None);
    let made = with_ctx(
        &dir,
        &|| {
            // ธงหยุดขึ้นเองหลังเริ่มครึ่งวินาที
            let mut at = asked.lock().unwrap();
            let start = *at.get_or_insert_with(Instant::now);
            if start.elapsed().as_millis() > 500 {
                stop.store(true, Ordering::SeqCst);
            }
            stop.load(Ordering::SeqCst)
        },
        |cx| look(&job, cx),
    );
    assert_eq!(made.unwrap_err().kind, Trouble::Cancelled);
    let start = asked.lock().unwrap().unwrap();
    assert!(start.elapsed().as_secs_f64() < 3.0, "{:?}", start.elapsed());
    assert_eq!(listing(dir.path()), ["a.mkv"]);
}

/// ลองกับไฟล์จริง อ่านอย่างเดียว · VENC_LOOK=ที่อยู่ไฟล์หรือโฟลเดอร์ แล้วรันด้วย --ignored --nocapture
#[test]
#[ignore = "ต้องบอกไฟล์จริงเอง"]
fn real_files_on_demand() {
    let root = PathBuf::from(std::env::var("VENC_LOOK").expect("บอกไฟล์ใน VENC_LOOK"));
    let work = TempDir::new("venc-real");
    let mut files: Vec<PathBuf> = if root.is_dir() {
        std::fs::read_dir(&root)
            .unwrap()
            .map(|e| e.unwrap().path())
            .collect()
    } else {
        vec![root]
    };
    files.sort();
    for file in files {
        let job = EncodeJob {
            src: file.to_string_lossy().into(),
            ..EncodeJob::default()
        };
        let start = Instant::now();
        let made = with_ctx(&work, &|| false, |cx| look(&job, cx));
        let name = file.file_name().unwrap().to_string_lossy();
        println!(
            "{name}\n  {:.1} วินาที {made:?}",
            start.elapsed().as_secs_f64()
        );
    }
}
