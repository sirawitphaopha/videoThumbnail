use super::super::testkit::{around, engine, paper_exe};
use super::*;
use crate::app::testkit::TempDir;
use crate::vencode::spec::{EncodeSpec, VideoSpec};
use crate::vencode::testkit::paper;

#[test]
fn the_raw_file_sits_beside_the_picture() {
    let dir = TempDir::new("venc-exe-stage");
    let of = |codec| {
        let e = engine(&paper_exe(&dir, codec));
        raw_name(&e, "D:\\หนัง 漢字\\a.partial-1\\partial-video0.mp4")
    };
    assert_eq!(of("x265"), "partial-video0.hevc");
    assert_eq!(of("svt-av1"), "partial-video0.ivf");
}

/// 🔴 ไฟล์ถูกแทนระหว่างทำหลายรอบ หรือโฟลเดอร์ยาวจนต้องพักที่อื่น ต้องไม่รันเลย
#[test]
fn nothing_runs_when_the_ground_has_moved() {
    let dir = TempDir::new("venc-exe-stage");
    let exe = paper_exe(&dir, "x265");
    let job = crate::vencode::spec::EncodeJob {
        spec: EncodeSpec {
            video: VideoSpec {
                exe: exe.id.clone(),
                ..VideoSpec::default()
            },
            ..EncodeSpec::default()
        },
        ..Default::default()
    };
    let src = paper();
    let v = VideoJob::new(&job, &src).unwrap();
    let try_in = |beside: &Path| {
        let order = v.order(Pass::Single, 0, "partial-video0.mkv");
        around(&|| false, |cx| {
            let scratch = Scratch::new(beside, "a", cx.work).unwrap();
            order.run(cx, &scratch, &mut |_| {}).map(|_| ())
        })
    };
    let deep = dir.path().join("ย".repeat(100)).join("ว".repeat(100));
    std::fs::create_dir_all(&deep).unwrap();
    assert!(try_in(&deep).is_err_and(|e| e.contains("ยาวเกิน")));
    // ไฟล์ปลอมรันไม่ได้อยู่แล้ว ถ้าถึงขั้นรันจะได้ข้อความอื่น
    assert!(try_in(dir.path()).is_err_and(|e| e.contains("เปิดบน Windows เครื่องนี้ไม่ได้")));
    std::fs::write(&exe.path, "อีกตัวหนึ่ง").unwrap();
    assert!(try_in(dir.path()).is_err_and(|e| e.contains("เปลี่ยนไปหลังลอง")));
}
