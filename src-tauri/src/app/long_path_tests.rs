//! เทสของ long_path.rs
use super::*;
use crate::app::tools::{run_tool, tool_succeeded};
use std::path::PathBuf;

/// ที่อยู่ยาวได้คำนำหน้า สั้นไม่แตะ เติมแล้วไม่เติมซ้ำ ไดรฟ์เครือข่ายใช้แบบ UNC (BUGS ข้อ 704 · 856)
#[test]
fn long_paths_get_prefix_once() {
    let long = format!(r"D:\AV\{}.mp4", "a".repeat(260));
    let fixed = format!(r"\\?\{long}");
    assert_eq!(prefixed(&long).as_deref(), Some(fixed.as_str()));
    assert_eq!(
        prefixed(&long.replace('\\', "/")).as_deref(),
        Some(fixed.as_str())
    );
    assert_eq!(prefixed(&fixed), None, "เติมแล้วไม่เติมซ้ำ");
    let share = format!(r"\\nas\หนัง\{}.mkv", "ก".repeat(250));
    assert_eq!(prefixed(&share), Some(format!(r"\\?\UNC\{}", &share[2..])));
    assert_eq!(prefixed(r"D:\หนัง\สั้น.mkv"), None);
    assert_eq!(prefixed(&format!("memory://{}", "x".repeat(400))), None);
}

/// เริ่มเติมที่ 248 ตัวพอดี
#[test]
fn prefix_starts_at_the_limit() {
    let of = |n: usize| format!(r"D:\{}", "a".repeat(n - 3));
    assert_eq!(prefixed(&of(247)), None);
    assert!(prefixed(&of(248)).is_some());
}

/// mkvextract ส่งเลขแทร็กนำหน้าที่อยู่ · ข้อความยาวที่ไม่ใช่ที่อยู่ต้องไม่ถูกแก้
#[test]
fn mkv_args_with_track_number() {
    let long = format!(r"D:\{}.srt", "ก".repeat(260));
    let arg = |s: &str| mkv_arg(OsStr::new(s)).to_string_lossy().to_string();
    assert_eq!(arg(&long), format!(r"\\?\{long}"));
    assert_eq!(arg(&format!("2:{long}")), format!(r"2:\\?\{long}"));
    let title = format!("title={}", "ชื่อ".repeat(100));
    assert_eq!(arg(&title), title);
    let name = format!("0:{}", "ชื่อแทร็ก".repeat(60));
    assert_eq!(arg(&name), name);
    assert_eq!(arg("--attach-file"), "--attach-file");
}

/// ลบโฟลเดอร์ทดลองให้แม้เทสล้มกลางทาง
struct Deep(PathBuf);
impl Drop for Deep {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

/// เครื่องมือ MKV ตัวจริงสามตัว อ่าน เขียน แยกแทร็ก และแก้ไฟล์ที่ที่อยู่ยาวเกิน 260 ได้ (รายงานตรวจทานข้อ 26)
#[test]
fn mkv_tools_handle_long_paths() {
    let root = Deep(std::env::temp_dir().join(format!("long-path-{}", std::process::id())));
    let dir = root.0.join("ก".repeat(120)).join("ข".repeat(120));
    std::fs::create_dir_all(&dir).expect("สร้างโฟลเดอร์ลึก");
    let sub = dir.join("ซับ.srt");
    std::fs::write(&sub, "1\n00:00:00,000 --> 00:00:01,000\nสวัสดี\n").expect("เขียนซับ");
    let (film, out) = (dir.join("หนัง.mkv"), dir.join("แยก.srt"));
    assert!(film.as_os_str().to_string_lossy().encode_utf16().count() > 260);

    let tools = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tools");
    let run = |name: &str, args: &[&OsStr]| {
        let r = run_tool(&tools, name, args).expect("เปิดเครื่องมือ");
        assert!(
            tool_succeeded(name, &r.status),
            "{name} {}",
            String::from_utf8_lossy(&r.stdout)
        );
    };
    run("mkvmerge", &["-o".as_ref(), film.as_ref(), sub.as_ref()]);
    run(
        "mkvpropedit",
        &[film.as_ref(), "--set".as_ref(), "title=ก".as_ref()],
    );
    let mut track = OsString::from("0:");
    track.push(&out);
    run("mkvextract", &[film.as_ref(), "tracks".as_ref(), &track]);
    let text = std::fs::read_to_string(&out).expect("ต้องได้ซับที่แยก");
    assert!(text.contains("สวัสดี"));
}
