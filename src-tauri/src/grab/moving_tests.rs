use super::super::names::{remap_saved, rename_frames};
use super::super::{merge_saved, record_saved};
use super::*;
use crate::app::testkit::TempDir;

fn gif(seconds: f64) -> Moving {
    Moving {
        kind: "gif".into(),
        seconds,
        frames: 120,
    }
}

/// ตั้งโฟลเดอร์แยกไว้ใช้ที่ตั้ง ไม่ตั้งไปกับภาพเฟรม · แยกโฟลเดอร์ละเรื่องทั้งสองแบบ
#[test]
fn clips_go_where_the_settings_say() {
    let film = Path::new("D:\\หนัง\\ดาวเหนือ.mkv");
    let mut set = Settings::default();
    let beside = clips_dir(&set, film);
    assert_eq!(
        beside,
        calc::save_dir(film, set.frame_img.folder().as_deref())
    );
    set.anim.dir = " D:\\ภาพเคลื่อนไหว ".into();
    let own = clips_dir(&set, film);
    assert_eq!(own.parent(), Some(Path::new("D:\\ภาพเคลื่อนไหว")));
    assert_eq!(own.file_name(), beside.file_name());
}

/// คลังเก่าไม่มีช่องชนิด คือภาพนิ่ง และเขียนกลับแล้วเหมือนเดิม
#[test]
fn old_libraries_hold_stills() {
    let text = r#"{"n":3,"path":"D:\\a.png","at":7}"#;
    let old: SavedFrame = serde_json::from_str(text).unwrap();
    assert_eq!(old.moving, None);
    assert_eq!(serde_json::to_string(&old).unwrap(), text);
    let text = r#"{"n":3,"path":"D:\\a.gif","at":7,"kind":"gif","seconds":10.0,"frames":120}"#;
    let new: SavedFrame = serde_json::from_str(text).unwrap();
    assert_eq!(new.moving, Some(gif(10.0)));
    assert_eq!(serde_json::to_string(&new).unwrap(), text);
}

/// ภาพนิ่งกับภาพเคลื่อนไหวของเฟรมเดียวกันอยู่ด้วยกันได้ ไม่ว่าบันทึกอันไหนก่อน · เริ่มเฟรมเดียวกันได้หลายไฟล์
#[test]
fn stills_and_moving_do_not_replace_each_other() {
    let mut list = vec![];
    record_saved(&mut list, 24, "", "", "D:\\f\\24.png", 1);
    record_moving(&mut list, 24, "D:\\f\\ทะเล.gif", gif(5.0), 2);
    record_moving(&mut list, 24, "D:\\f\\ทะเล (2).gif", gif(3.0), 3);
    record_saved(&mut list, 24, "", "", "D:\\f\\24.jpg", 4);
    let paths = |list: &[SavedFrame]| list.iter().map(|s| s.path.clone()).collect::<Vec<_>>();
    let mut all = paths(&list);
    all.sort();
    assert_eq!(
        all,
        ["D:\\f\\24.jpg", "D:\\f\\ทะเล (2).gif", "D:\\f\\ทะเล.gif"]
    );
    // ไฟล์เดิมทำใหม่ จดแทนที่เดิม
    record_moving(&mut list, 30, "D:/F/ทะเล.gif", gif(9.0), 5);
    assert_eq!(list.len(), 3);
    let out = merge_saved(&list, &[(24, String::new(), "D:\\f\\24.jpg".into())]);
    assert_eq!(out.len(), 3);
    let still = out.iter().find(|o| o.path.ends_with("jpg")).unwrap();
    assert_eq!(
        (still.moving.clone(), still.recorded, still.at),
        (None, true, Some(4))
    );
    let again = out.iter().find(|o| o.n == 30).unwrap();
    assert_eq!(
        (again.moving.clone(), again.exists),
        (Some(gif(9.0)), false)
    );
}

/// ที่หน้าจออ่าน ช่องชนิดอยู่ชั้นเดียวกับช่องอื่น ภาพนิ่งไม่มีช่องพวกนี้เลย
#[test]
fn the_window_reads_flat_fields() {
    let mut list = vec![];
    record_moving(&mut list, 5, "D:\\f\\a.gif", gif(10.0), 2);
    record_saved(&mut list, 6, "", "", "D:\\f\\6.png", 1);
    let out = serde_json::to_value(merge_saved(&list, &[])).unwrap();
    assert_eq!(
        (&out[0]["kind"], &out[0]["seconds"], &out[0]["frames"]),
        (&"gif".into(), &10.0.into(), &120.into())
    );
    assert!(out[1].get("kind").is_none() && out[1].get("seconds").is_none());
}

/// เปลี่ยนชื่อหนังแล้วโฟลเดอร์ภาพย้ายทั้งโฟลเดอร์ ภาพเคลื่อนไหวชื่อคงเดิมแต่ที่อยู่ต้องตามไป
#[test]
fn renamed_films_keep_their_moving_pictures() {
    let dir = TempDir::new("grab-moving");
    let old = dir.path().join("หนัง frames");
    std::fs::create_dir_all(&old).unwrap();
    std::fs::write(old.join("หนัง 00-00-05 ทะเล.gif"), b"x").unwrap();
    std::fs::write(old.join("จด.txt"), b"x").unwrap();
    let mut list = vec![];
    let path = old.join("หนัง 00-00-05 ทะเล.gif");
    record_moving(&mut list, 120, &path.to_string_lossy(), gif(5.0), 1);
    let mv = |a: &Path, b: &Path| std::fs::rename(a, b).map_err(|e| e.to_string());
    let film = |name: &str| dir.path().join(name);
    let done = rename_frames(&film("หนัง.mkv"), &film("ดาว.mkv"), None, &mv).unwrap();
    remap_saved(&mut list, &done.moved);
    let moved = dir.path().join("ดาว frames").join("หนัง 00-00-05 ทะเล.gif");
    assert_eq!(Path::new(&list[0].path), moved);
    assert!(moved.is_file());
    assert_eq!(done.moved.len(), 1);
}
