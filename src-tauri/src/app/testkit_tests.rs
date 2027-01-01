//! ของใช้ในเทสที่ลองกับไฟล์หนังจริง · สร้างหนังสั้นเองในโฟลเดอร์ชั่วคราว ไม่พึ่งไฟล์ใน test-media (BUGS ข้อ 840.5)
use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, Ordering};
use std::time::Duration;

use crate::app::tools::{run_tool_timeout, tool_succeeded};

pub(crate) fn tools() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tools")
}

/// โฟลเดอร์ชั่วคราว ลบเองแม้เทสล้มกลางทาง
pub(crate) struct TempDir(PathBuf);

impl TempDir {
    pub(crate) fn new(tag: &str) -> Self {
        static N: AtomicU32 = AtomicU32::new(0);
        let n = N.fetch_add(1, Ordering::Relaxed);
        let dir = std::env::temp_dir().join(format!("ms-kit-{tag}-{}-{n}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        TempDir(dir)
    }
    pub(crate) fn path(&self) -> &Path {
        &self.0
    }
}

impl Drop for TempDir {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

/// จับไฟล์ไว้แบบที่ตัวสแกนไวรัสจับ ไม่มีใครเปิดอ่านได้จนกว่าจะปล่อย
pub(crate) fn hold_shut(file: &Path) -> std::fs::File {
    use std::os::windows::fs::OpenOptionsExt;
    let mut grip = std::fs::File::options();
    grip.read(true).share_mode(0).open(file).unwrap()
}

/// เรียกเครื่องมือ ต้องจบในหนึ่งนาทีและสำเร็จ · ไม่มีเวลาหมด ffmpeg ค้างแล้วเทสค้างตาม (เจอ 20 ธ.ค. 2569 จาก -shortest กับไฟล์ที่มีซับ)
fn run(name: &str, args: &[OsString]) {
    let r = run_tool_timeout(&tools(), name, args, Duration::from_secs(60)).unwrap();
    assert!(
        tool_succeeded(name, &r.status),
        "{name} {}{}",
        String::from_utf8_lossy(&r.stdout),
        String::from_utf8_lossy(&r.stderr)
    );
}

/// หนังสองวินาที ภาพ เสียง ซับ อย่างละแทร็ก · ชนิดไฟล์ตามนามสกุลของ name
pub(crate) fn movie(dir: &Path, name: &str) -> PathBuf {
    let sub = dir.join(format!("{name}.ซับ.srt"));
    std::fs::write(&sub, "1\n00:00:00,200 --> 00:00:01,500\nสวัสดี\n").unwrap();
    let out = dir.join(name);
    let text = if name.ends_with(".mp4") {
        "mov_text"
    } else {
        "srt"
    };
    let mut args: Vec<OsString> =
        "-nostdin -v error -f lavfi -i testsrc2=s=64x48:r=25:d=2 -f lavfi -i sine=f=440:d=2 -i"
            .split(' ')
            .map(OsString::from)
            .collect();
    args.push(sub.clone().into());
    args.extend(
        "-map 0:v -map 1:a -map 2:s -c:v libx264 -c:a aac -c:s"
            .split(' ')
            .map(OsString::from),
    );
    args.extend([text.into(), out.clone().into()]);
    run("ffmpeg", &args);
    std::fs::remove_file(&sub).unwrap();
    out
}

/// รูป JPG สีเดียว
pub(crate) fn jpg(w: u32, h: u32, color: [u8; 3]) -> Vec<u8> {
    let mut out = std::io::Cursor::new(vec![]);
    image::RgbImage::from_pixel(w, h, image::Rgb(color))
        .write_to(&mut out, image::ImageFormat::Jpeg)
        .unwrap();
    out.into_inner()
}

/// แนบไฟล์เข้า MKV ด้วย mkvpropedit
pub(crate) fn attach(movie: &Path, name: &str, mime: &str, bytes: &[u8]) {
    let file = movie.with_file_name(format!("แนบ-{name}"));
    std::fs::write(&file, bytes).unwrap();
    let args = [
        movie.as_os_str().to_owned(),
        "--attachment-name".into(),
        name.into(),
        "--attachment-mime-type".into(),
        mime.into(),
        "--add-attachment".into(),
        file.clone().into(),
    ];
    run("mkvpropedit", &args);
    std::fs::remove_file(&file).unwrap();
}

/// ไบต์ของไฟล์แนบชื่อนี้
pub(crate) fn attached(movie: &Path, name: &str) -> Option<Vec<u8>> {
    let atts = crate::app::streams::mkv_attachments(&tools(), movie).unwrap();
    let id = atts.iter().find(|a| a.0 == name)?.2;
    let out = movie.with_file_name(format!("ดึง-{id}"));
    let mut target = OsString::from(format!("{id}:"));
    target.push(&out);
    run("mkvextract", &[movie.into(), "attachments".into(), target]);
    let bytes = std::fs::read(&out).ok();
    let _ = std::fs::remove_file(&out);
    bytes
}
