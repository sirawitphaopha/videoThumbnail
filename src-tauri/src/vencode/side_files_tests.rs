use super::*;
use crate::app::testkit::TempDir;

fn field(encoder: &str, name: &str) -> &'static Field {
    fields::of(encoder).unwrap().exact(name).unwrap()
}

/// 🔴 หนังของผู้ใช้เลือกลงช่องที่ตัวเข้ารหัสเขียนออกไม่ได้ ไม่ว่าช่องไหน
#[test]
fn a_field_the_encoder_writes_never_takes_an_existing_file() {
    let dir = TempDir::new("venc-side-files");
    let movie = dir.path().join("หนัง (2020).mkv");
    std::fs::write(&movie, b"film").unwrap();
    let movie = movie.to_string_lossy();
    let mut written = vec![];
    for encoder in ["x264", "x265", "svt-av1", "aom", "rav1e", "vvenc"] {
        for f in fields::of(encoder)
            .unwrap()
            .fields
            .iter()
            .filter(|f| f.writes)
        {
            let why = trouble(f, &movie).unwrap();
            assert!(why.contains("เขียนทับ"), "{encoder} {} {why}", f.name);
            written.push(format!("{encoder} {}", f.name));
        }
    }
    assert_eq!(
        written,
        [
            "x264 opencl-clbin",
            "x264 dump-yuv",
            "x264 tcfile-out",
            "x265 analysis-save",
            "x265 analysis-reuse-file",
            "x265 csv",
            "x265 recon"
        ]
    );
}

/// ช่องที่เขียนรับชื่อใหม่ในโฟลเดอร์ที่มี ช่องที่อ่านรับไฟล์ที่มี กลับกันไม่ได้
#[test]
fn new_names_are_for_writing_and_real_files_for_reading() {
    let dir = TempDir::new("venc-side-files");
    let text = |name: &str| dir.path().join(name).to_string_lossy().to_string();
    let (dump, matrix) = (field("x264", "dump-yuv"), field("x264", "cqmfile"));
    assert_eq!(trouble(dump, &text("ภาพ.yuv")), None);
    assert!(
        trouble(dump, "ภาพ.yuv").unwrap().contains("ที่อยู่เต็ม"),
        "ชื่อเปล่าไปลงโฟลเดอร์ที่คนใช้ไม่รู้"
    );
    let lost = text("ไม่มี\\ภาพ.yuv");
    assert!(trouble(dump, &lost).unwrap().contains("ไม่มีโฟลเดอร์"));
    let made = text("jm.cfg");
    assert!(trouble(matrix, &made).unwrap().contains("หาไฟล์ไม่เจอ"));
    std::fs::write(&made, b"x").unwrap();
    assert_eq!(trouble(matrix, &made), None);
}

/// แคชของการ์ดจอใช้ซ้ำทุกเรื่อง ไฟล์เดิมของมันเองจึงรับได้ ไฟล์อื่นไม่ได้
#[test]
fn a_cache_may_be_used_again() {
    let dir = TempDir::new("venc-side-files");
    let cache = field("x264", "opencl-clbin");
    for (name, fine) in [("การ์ด.clbin", true), ("หนัง.mp4", false)] {
        let path = dir.path().join(name);
        std::fs::write(&path, b"x").unwrap();
        let got = trouble(cache, &path.to_string_lossy());
        assert_eq!(got.is_none(), fine, "{name} {got:?}");
    }
}

/// ค่าที่โปรแกรมไม่รู้จัก เช่นของ mod กับที่พิมพ์เอง ยังชี้หนังไม่ได้
#[test]
fn a_movie_is_found_wherever_it_is_typed() {
    let dir = TempDir::new("venc-side-files");
    let movie = dir.path().join("หนัง ที่รัก.mkv");
    std::fs::write(&movie, b"film").unwrap();
    let movie = movie.to_string_lossy().replace('\\', "/");
    let typed = |extra: String| VideoSpec {
        extra,
        ..VideoSpec::default()
    };
    for extra in [
        format!("--recon \"{movie}\""),
        format!("\"--recon={movie}\""),
        format!("-x264-params \"dump-yuv='{movie}'\""),
    ] {
        assert!(movie_in(&typed(extra.clone())).is_some(), "{extra}");
    }
    let mut set = VideoSpec::default();
    set.params.insert("mod-log".into(), movie.clone());
    assert_eq!(movie_in(&set), Some(movie));
    assert_eq!(movie_in(&typed("--no-sao --bframes 8".into())), None);
    assert_eq!(movie_in(&typed("--recon D:/ไม่มี/a.mkv".into())), None);
}

/// ลองช่วงสั้นแล้วทิ้งไฟล์ไว้ งานจริงจะเริ่มไม่ได้เพราะเจอไฟล์ที่ตัวเองเพิ่งทำ
#[test]
fn trials_leave_the_requested_files_alone() {
    let mut job = EncodeJob::default();
    job.spec.video.encoder = "x264".into();
    let params = &mut job.spec.video.params;
    params.insert("dump-yuv".into(), "D:\\ภาพ.yuv".into());
    params.insert("aq-mode".into(), "3".into());
    let trial = for_trial(&job);
    let left: Vec<_> = trial.spec.video.params.keys().collect();
    assert_eq!(left, ["aq-mode"]);
}
