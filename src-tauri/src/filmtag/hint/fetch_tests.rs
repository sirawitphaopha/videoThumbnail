use std::cell::RefCell;

use super::*;
use crate::app::testkit::TempDir;
use crate::filmtag::hint::models::ModelId;

/// ค่าที่ต้องอยู่ตลอดโปรแกรมตามชนิดของ Model
fn part(name: &'static str, from: &Path, sha: &str, size: u64) -> Part {
    let url = format!("file:///{}", from.display()).replace('\\', "/");
    Part {
        name,
        url: Box::leak(url.into_boxed_str()),
        sha256: Box::leak(sha.to_string().into_boxed_str()),
        size,
    }
}

fn model(parts: Vec<Part>, unpacked: Option<u64>, main: &'static str) -> Model {
    Model {
        id: ModelId::Sounds,
        parts: Box::leak(parts.into_boxed_slice()),
        unpacked,
        main,
        version: "ทดสอบ",
        home: "",
        license: "",
    }
}

struct Source {
    dir: TempDir,
    file: PathBuf,
    bytes: Vec<u8>,
    sha: String,
}

/// ต้นทางปลอมเป็นไฟล์ในเครื่อง curl อ่านแบบ file:// ได้ และต่อจากกลางไฟล์ได้เหมือนเว็บ
fn source(size: usize) -> Source {
    let dir = TempDir::new("hint-fetch");
    let file = dir.path().join("source.bin");
    let bytes: Vec<u8> = (0..size).map(|n| (n * 31 % 251) as u8).collect();
    std::fs::write(&file, &bytes).unwrap();
    let sha = sha256(&file).unwrap();
    Source {
        dir,
        file,
        bytes,
        sha,
    }
}

#[test]
fn a_whole_file_lands_under_its_real_name() {
    let s = source(3_000_000);
    let dest = s.dir.path().join("models").join("sounds");
    let one = model(
        vec![part("model.onnx", &s.file, &s.sha, 3_000_000)],
        None,
        "model.onnx",
    );
    let shares = RefCell::new(vec![]);
    get(&one, &dest, &Net::default(), &|| false, &|share| {
        shares.borrow_mut().push(share)
    })
    .unwrap();
    assert_eq!(std::fs::read(dest.join("model.onnx")).unwrap(), s.bytes);
    assert!(!partial(&dest).exists());
    assert!(
        shares
            .borrow()
            .iter()
            .all(|share| (0.0..=1.0).contains(share))
    );
}

#[test]
fn goes_on_from_a_half_file() {
    let s = source(2_000_000);
    let dest = s.dir.path().join("sounds");
    std::fs::create_dir_all(partial(&dest)).unwrap();
    std::fs::write(partial(&dest).join("model.onnx"), &s.bytes[..900_000]).unwrap();
    let one = model(
        vec![part("model.onnx", &s.file, &s.sha, 2_000_000)],
        None,
        "model.onnx",
    );
    get(&one, &dest, &Net::default(), &|| false, &|_| {}).unwrap();
    assert_eq!(std::fs::read(dest.join("model.onnx")).unwrap(), s.bytes);
}

#[test]
fn failing_half_way_keeps_what_came_and_can_go_on() {
    let s = source(500_000);
    let dest = s.dir.path().join("joytag");
    let gone = s.dir.path().join("ไม่มี.bin");
    let second = part("model.onnx", &gone, &s.sha, 500_000);
    let broken = model(
        vec![part("top_tags.txt", &s.file, &s.sha, 500_000), second],
        None,
        "model.onnx",
    );
    let why = get(&broken, &dest, &Net::default(), &|| false, &|_| {});
    assert!(why.is_err_and(|why| !why.is_empty()));
    assert!(!dest.exists(), "ยังไม่ครบไม่ขึ้นชื่อจริง");
    assert_eq!(length(&partial(&dest).join("top_tags.txt")), 500_000);
    std::fs::copy(&s.file, &gone).unwrap();
    get(&broken, &dest, &Net::default(), &|| false, &|_| {}).unwrap();
    assert!(dest.join("model.onnx").is_file() && dest.join("top_tags.txt").is_file());
}

#[test]
fn a_wrong_file_is_thrown_away() {
    let s = source(1000);
    let dest = s.dir.path().join("sounds");
    let one = model(
        vec![part("model.onnx", &s.file, &"0".repeat(64), 1000)],
        None,
        "model.onnx",
    );
    let why = get(&one, &dest, &Net::default(), &|| false, &|_| {}).unwrap_err();
    assert!(why.contains("ไม่ตรง"), "{why}");
    assert!(!dest.exists() && !partial(&dest).join("model.onnx").exists());
}

#[test]
fn stopping_leaves_no_real_name() {
    let s = source(1000);
    let dest = s.dir.path().join("sounds");
    let one = model(
        vec![part("model.onnx", &s.file, &s.sha, 1000)],
        None,
        "model.onnx",
    );
    assert_eq!(
        get(&one, &dest, &Net::default(), &|| true, &|_| {}),
        Err(STOPPED.into())
    );
    assert!(!dest.exists());
}

#[test]
fn the_engine_is_taken_out_of_its_zip() {
    let s = source(10);
    let root = s.dir.path();
    let release = root.join("Release");
    std::fs::create_dir_all(&release).unwrap();
    for name in [
        "whisper-cli.exe",
        "whisper.dll",
        "ggml-cpu-x64.dll",
        "wchess.exe",
    ] {
        std::fs::write(release.join(name), name).unwrap();
    }
    let zip = root.join("engine.zip");
    let args: [OsString; 6] = [
        "-a".into(),
        "-cf".into(),
        zip.clone().into(),
        "-C".into(),
        root.into(),
        "Release".into(),
    ];
    assert!(
        tool_command(&system(), "tar", args)
            .status()
            .unwrap()
            .success()
    );
    let (sha, size) = (sha256(&zip).unwrap(), length(&zip));
    let one = model(
        vec![part("engine.zip", &zip, &sha, size)],
        Some(100),
        "whisper-cli.exe",
    );
    let dest = root.join("whisper-cpu");
    get(&one, &dest, &Net::default(), &|| false, &|_| {}).unwrap();
    let mut names: Vec<_> = std::fs::read_dir(&dest)
        .unwrap()
        .flatten()
        .map(|e| e.file_name().into_string().unwrap())
        .collect();
    names.sort();
    assert_eq!(
        names,
        ["ggml-cpu-x64.dll", "whisper-cli.exe", "whisper.dll"]
    );
}

#[test]
fn a_dropped_line_reads_as_advice() {
    assert!(explain("Recv failure (curl 56)").contains("โหลดต่อ"));
    assert!(explain("(curl 23)").contains("เต็ม"));
    assert_eq!(explain(STOPPED), STOPPED);
}
