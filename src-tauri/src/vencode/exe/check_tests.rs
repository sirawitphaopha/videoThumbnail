use super::super::testkit::{enlist, paper_exe};
use super::*;
use crate::app::testkit::TempDir;
use crate::vencode::problems::problems;
use crate::vencode::spec::{EncodeSpec, Problem, VideoSpec};
use crate::vencode::testkit::paper;

fn job(codec: &str, exe: &str, change: impl Fn(&mut VideoSpec)) -> EncodeJob {
    let mut video = VideoSpec {
        encoder: codec.into(),
        exe: exe.into(),
        ..VideoSpec::default()
    };
    if codec == "svt-av1" {
        video.rate.crf = 30.0;
    }
    change(&mut video);
    EncodeJob {
        spec: EncodeSpec {
            video,
            ..EncodeSpec::default()
        },
        ..EncodeJob::default()
    }
}

fn blocks(job: &EncodeJob) -> Vec<(String, String)> {
    let found = problems(job, &paper()).into_iter();
    found
        .filter(|p: &Problem| p.block)
        .map(|p| (p.field, p.text))
        .collect()
}

fn only(job: &EncodeJob) -> (String, String) {
    let mut all = blocks(job);
    assert_eq!(all.len(), 1, "{all:?}");
    all.remove(0)
}

/// 🔴 ตัวที่ใช้ไม่ได้ต้องขวางตั้งแต่ก่อนเริ่ม ห้ามถอยไปใช้ตัวที่แนบเงียบ ๆ
#[test]
fn a_chosen_encoder_that_cannot_run_blocks_the_start() {
    let dir = TempDir::new("venc-exe-check");
    let exe = paper_exe(&dir, "x265");
    let ready = job("x265", &exe.id, |_| {});
    assert_eq!(blocks(&ready), []);
    let (field, text) = only(&job("x264", &exe.id, |_| {}));
    assert_eq!(field, "video.exe");
    assert_eq!(text, "x265 ใช้เข้ารหัสแบบ x264 ไม่ได้");
    let (field, text) = only(&job("x265", "x265-ไม่มีแล้ว", |_| {}));
    assert!(field == "video.exe" && text.contains("ไม่อยู่ในรายชื่อแล้ว"));
    assert!(VideoJob::new(&job("x265", "x265-ไม่มีแล้ว", |_| {}), &paper()).is_err());
    std::fs::write(&exe.path, "ถูกแทนด้วยรุ่นอื่น").unwrap();
    let (field, text) = only(&ready);
    assert!(
        field == "video.exe" && text.contains("เปลี่ยนไปหลังลอง"),
        "{text}"
    );
    std::fs::remove_file(&exe.path).unwrap();
    let (field, text) = only(&ready);
    assert!(
        field == "video.exe" && text.contains("หาไฟล์ของ x265 ไม่เจอ"),
        "{text}"
    );
}

/// ค่าที่ต้องใช้ตัวต้นฉบับหรือ mod ใช้กับตัวที่แนบแล้วขวาง บอกว่าต้องใช้ตัวไหน
#[test]
fn values_for_the_original_encoder_say_so() {
    let dir = TempDir::new("venc-exe-check");
    let list = dir.path().join("จุด.txt");
    std::fs::write(&list, "0 I\n").unwrap();
    let with = |exe: &str, name: &'static str, value: String| {
        job("x265", exe, |v| {
            v.params.insert(name.into(), value.clone());
        })
    };
    let list = list.to_string_lossy().to_string();
    let (field, text) = only(&with("", "qpfile", list.clone()));
    assert_eq!(field, "params.qpfile");
    assert_eq!(text, "qpfile ใช้ไม่ได้กับตัวที่แนบ ต้องใช้ตัวต้นฉบับ");
    let path = dir.path().join("mod.exe");
    std::fs::write(&path, "ก").unwrap();
    let modded = enlist("x265", &path, "x265 ของฉัน", &["only-in-mine"]);
    let (_, text) = only(&with("", "only-in-mine", "1".into()));
    assert_eq!(text, "only-in-mine ใช้ไม่ได้ มีเฉพาะใน x265 ของฉัน");
    let plain = dir.path().join("plain.exe");
    std::fs::write(&plain, "ก").unwrap();
    let plain = enlist("x265", &plain, "x265", &[]);
    let (_, text) = only(&with(&plain.id, "only-in-mine", "1".into()));
    assert!(text.contains("มีเฉพาะใน x265 ของฉัน"), "{text}");
    assert_eq!(blocks(&with(&modded.id, "only-in-mine", "1".into())), []);
    assert_eq!(blocks(&with(&modded.id, "qpfile", list)), []);
    // ค่าที่ตั้งแล้วล้มยังห้ามทุกตัว
    assert_eq!(
        only(&with(&modded.id, "cra-nal", "1".into())).0,
        "params.cra-nal"
    );
}

/// ค่าที่ตัวนี้ไม่มีคำสั่งให้ทำ ถ้าค่าตั้งต้นของความเร็วเป็นอย่างที่ขออยู่แล้วผ่าน ไม่ใช่แล้วต้องบอก ห้ามหายเงียบ
#[test]
fn a_value_that_cannot_be_said_is_not_dropped_silently() {
    let dir = TempDir::new("venc-exe-check");
    let exe = paper_exe(&dir, "x264");
    // x264 มีแต่ --no-dct-decimate ไม่มีคำสั่งเปิด และ tune grain ปิดให้เอง
    let ask = |tune: &'static str| {
        job("x264", &exe.id, move |v| {
            v.params.insert("tune".into(), tune.into());
            v.params.insert("dct-decimate".into(), "1".into());
        })
    };
    assert_eq!(blocks(&ask("film")), []);
    let (field, text) = only(&ask("grain"));
    assert_eq!(field, "params.dct-decimate");
    assert!(text.contains("เป็น 1 ไม่ได้กับ x264"), "{text}");
}

/// SVT-AV1 กับ aomenc เปิดที่อยู่ภาษาญี่ปุ่นไม่ได้ ตัวอื่นเปิดได้
#[test]
fn files_with_foreign_paths_are_refused_where_they_would_fail() {
    let dir = TempDir::new("venc-exe-check");
    let table = dir.path().join("粒子.tbl");
    std::fs::write(&table, "filmgrn1\n").unwrap();
    let table = table.to_string_lossy().to_string();
    let of = |codec: &str, name: &'static str| {
        let exe = paper_exe(&dir, codec);
        blocks(&job(codec, &exe.id, |v| {
            v.params.insert(name.into(), table.clone());
        }))
    };
    let found = of("svt-av1", "fgs-table");
    assert!(
        found.len() == 1 && found[0].1.contains("ภาษาอื่นนอกจากอังกฤษ"),
        "{found:?}"
    );
    assert_eq!(of("rav1e", "film-grain-table"), []);
}

#[test]
fn chapter_keyframes_are_refused_where_impossible() {
    let dir = TempDir::new("venc-exe-check");
    let of = |codec: &str| {
        let exe = paper_exe(&dir, codec);
        blocks(&job(codec, &exe.id, |v| v.keys_at_chapters = true))
    };
    assert_eq!(of("x264"), []);
    assert_eq!(of("svt-av1"), []);
    for codec in ["aom", "rav1e"] {
        let found = of(codec);
        assert_eq!(found.len(), 1, "{found:?}");
        assert_eq!(found[0].0, "video.keysAtChapters");
    }
}

/// ช่องพิมพ์เองใช้กติกาของ exe · ชื่อแบบ ffmpeg ต้องบอกว่าใช้ไม่ได้
#[test]
fn typed_extras_follow_the_chosen_encoder() {
    let dir = TempDir::new("venc-exe-check");
    let exe = paper_exe(&dir, "x265");
    let typed = |id: &str, text: &'static str| blocks(&job("x265", id, |v| v.extra = text.into()));
    assert_eq!(typed(&exe.id, "--no-sao"), []);
    assert_eq!(typed(&exe.id, "-g 240")[0].0, "video.extra");
    assert_eq!(typed("", "-g 240"), []);
}
