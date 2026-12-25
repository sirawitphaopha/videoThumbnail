use std::os::windows::fs::OpenOptionsExt;

use super::*;
use crate::app::inflight::pending;
use crate::app::testkit::TempDir;

fn noted(dir: &Path) -> bool {
    let dir = dir.display().to_string();
    pending().iter().any(|e| e.path == dir)
}

/// ลบได้แล้วเลิกจำ · ลบไม่ได้ยังจำ ให้ตัวกวาดตอนเปิดโปรแกรมครั้งหน้าลองใหม่
#[test]
fn a_folder_that_cannot_be_removed_is_remembered() {
    let (out, work) = (
        TempDir::new("venc-scratch"),
        TempDir::new("venc-scratch-work"),
    );
    let made = || Scratch::new(out.path(), "หนัง", work.path()).unwrap();
    let easy = made();
    let dir = easy.dir().to_path_buf();
    assert!(noted(&dir));
    drop(easy);
    assert!(!dir.exists() && !noted(&dir));

    let stuck = made();
    let (dir, file) = (
        stuck.dir().to_path_buf(),
        stuck.file("partial-video0.mkv").unwrap(),
    );
    let mut held = std::fs::File::options();
    let held = held
        .create(true)
        .write(true)
        .share_mode(0)
        .open(&file)
        .unwrap();
    drop(stuck);
    assert!(dir.exists() && noted(&dir));
    drop(held);
}

#[test]
fn an_unplugged_drive_does_not_count_as_removed() {
    let gone = ('A'..='Z').map(|c| PathBuf::from(format!("{c}:\\หนัง")));
    let gone = gone.into_iter().find(|p| is_away(p)).unwrap();
    assert!(!removed(&gone));
}
