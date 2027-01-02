//! เทสของ boot.rs (AUDIT-2026-12-12 ข้อ 7 · BUGS ข้อ 441.5)
use super::*;

/// ปิดหน้าต่างเว็บไม่ผ่านตัวถามปิดโปรแกรม · หน้าต่างหลักยังผ่านเหมือนเดิม
#[test]
fn only_main_window_guards_close() {
    assert!(guards_close("main"));
    assert!(!guards_close(crate::app::javmeta::browser::WIN_LABEL));
    assert!(!guards_close("jav-bar"));
}

/// ของค้างทุกชนิดหาย รวมโฟลเดอร์ · แคชที่ใช้ซ้ำกับของที่ไม่รู้จักต้องอยู่ (BUGS ข้อ 1534)
#[test]
fn leftovers_go_and_caches_stay() {
    let dir = crate::app::testkit::TempDir::new("boot-sweep");
    let at = |n: &str| dir.path().join(n);
    let gone = [
        "tess-1.png",
        "fontscan-a-2.ass",
        "cover-raw-9.jpg",
        "hddvd-k-3.partial.sup",
        "vol-1-ปก.jpg",
    ];
    let stay = ["hddvd-k.sup", "subimg-v3-a.png", "ของผู้ใช้.txt"];
    for n in gone.iter().chain(&stay) {
        std::fs::write(at(n), "x").unwrap();
    }
    for n in ["ocrexp-5", "imgconv-in-6", "ocrsrc-k"] {
        std::fs::create_dir(at(n)).unwrap();
        std::fs::write(at(n).join("a.png"), "x").unwrap();
    }
    sweep_tmp(dir.path());
    let mut left: Vec<String> = std::fs::read_dir(dir.path())
        .unwrap()
        .flatten()
        .map(|e| e.file_name().to_string_lossy().to_string())
        .collect();
    left.sort();
    let mut want = vec!["hddvd-k.sup", "ocrsrc-k", "subimg-v3-a.png", "ของผู้ใช้.txt"];
    want.sort_unstable();
    assert_eq!(left, want);
}

/// ไฟล์ชั่วคราวที่โค้ดตั้งชื่อ ต้องอยู่ในรายการกวาด ไม่งั้นปิดโปรแกรมกลางงานแล้วค้างในไดรฟ์ C (BUGS ข้อ 1534)
#[test]
fn every_temporary_name_in_the_code_is_swept() {
    // ไม่ใช่ของชั่วคราว ของที่เก็บไว้ใช้ซ้ำและมีเพดานของตัวเอง กับงานแปลงวิดีโอที่ทำต่อได้ (vencode จดทะเบียนเอง)
    const KEPT: [&str; 9] = [
        "hddvd-",
        "ocrsrc-",
        "subimg-",
        "subfonts-",
        "imgconv-prev-",
        "imgconv-one-",
        "imgconv-src-",
        "imgconv-shows-",
        "venc-partial-",
    ];
    fn walk(dir: &std::path::Path, out: &mut Vec<String>) {
        for e in std::fs::read_dir(dir).unwrap().flatten() {
            let p = e.path();
            let name = e.file_name().to_string_lossy().to_string();
            if p.is_dir() {
                walk(&p, out);
            } else if name.ends_with(".rs") && !name.contains("tests") {
                let text = std::fs::read_to_string(&p).unwrap();
                for after in text.split("work.join(format!(").skip(1) {
                    let quoted = after.trim_start().strip_prefix('"');
                    let prefix = quoted.and_then(|q| q.split(['{', '"']).next());
                    out.extend(
                        prefix
                            .filter(|p| !p.is_empty())
                            .map(|p| format!("{p} ({name})")),
                    );
                }
            }
        }
    }
    let mut names = vec![];
    walk(
        &std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("src"),
        &mut names,
    );
    assert!(names.len() > 12, "{names:?}");
    for n in names {
        let known = app::tools::is_leftover(&n) || KEPT.iter().any(|k| n.starts_with(k));
        assert!(known, "เติมใน TMP_SWEEP {n}");
    }
}

/// หน้าต่างหยุดขยับแล้วทำงานครั้งเดียว · ขยับอีกระหว่างทำงานต้องทำใหม่ (BUGS ข้อ 1534)
#[test]
fn a_window_that_settles_is_fitted_once() {
    let moves = AtomicU64::new(3);
    let done = AtomicU64::new(0);
    settled(&moves, Duration::from_millis(5), || {
        if done.fetch_add(1, Ordering::SeqCst) == 0 {
            moves.fetch_add(1, Ordering::SeqCst);
        }
    });
    assert_eq!(done.load(Ordering::SeqCst), 2);
}
