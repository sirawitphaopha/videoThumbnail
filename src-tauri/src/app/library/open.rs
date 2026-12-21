//! เปิดเล่นหนังกับเปิดโฟลเดอร์ที่เก็บไฟล์ · แยกจาก mod.rs 12 ธ.ค. 2569 (BUGS ข้อ 438.2 ไฟล์เกินเพดาน 450) เนื้อเดิมไม่แก้
use std::path::Path;

use tauri::AppHandle;

/// เปิดเล่นด้วยโปรแกรมที่ตั้งไว้ ไม่ได้ตั้งใช้ MPC-HC ไม่มีใช้ตัวอื่นที่หาเจอ แล้วค่อยโปรแกรมหลักของ Windows (check::player_for)
#[tauri::command(async)]
pub fn play_movie(app: AppHandle, path: String) -> Result<(), String> {
    let p = Path::new(&path);
    // กติกาเดียวกับปุ่มเปิดเล่นที่นาทีที่เสีย (AUDIT ข้อ 133)
    if !crate::media::check::playable(p) {
        return Err("เปิดเล่นได้เฉพาะไฟล์หนังกับไฟล์เสียง".into());
    }
    if !p.exists() {
        return Err("หาไฟล์ไม่เจอ ไดรฟ์อาจถอดออกอยู่".into());
    }
    match crate::media::check::player_for(&app, p)? {
        Some(exe) => crate::app::winutil::spawn_free(&exe, p)
            .map_err(|e| format!("เปิดโปรแกรมเล่นหนังไม่ได้: {e}")),
        None => {
            use tauri_plugin_opener::OpenerExt;
            app.opener()
                .open_path(path, None::<&str>)
                .map_err(|e| format!("เปิดเล่นไม่ได้: {e}"))
        }
    }
}

/// เปิดเล่นด้วยโปรแกรมที่เลือกจากเมนูคลิกขวา (BUGS ข้อ 164.5 · ROADMAP ข้อ 39 เมนูย่อยเลือกโปรแกรมเล่น)
/// รับเฉพาะโปรแกรมที่อยู่ในรายการโปรแกรมเล่นของเครื่อง (list_players) ไม่รันไฟล์อื่นตามที่หน้าจอส่งมา
#[tauri::command]
pub fn play_movie_with(app: AppHandle, path: String, player: String) -> Result<(), String> {
    let p = Path::new(&path);
    if !crate::media::check::playable(p) {
        return Err("เปิดเล่นได้เฉพาะไฟล์หนังกับไฟล์เสียง".into());
    }
    if !p.exists() {
        return Err("หาไฟล์ไม่เจอ ไดรฟ์อาจถอดออกอยู่".into());
    }
    let ok = crate::media::players::list_players(app)
        .players
        .iter()
        .any(|x| x.exists && x.path.eq_ignore_ascii_case(&player));
    if !ok {
        return Err("โปรแกรมนี้ไม่อยู่ในรายการโปรแกรมเล่นของเครื่อง".into());
    }
    crate::app::winutil::spawn_free(&player, p).map_err(|e| format!("เปิดโปรแกรมเล่นหนังไม่ได้: {e}"))
}

/// เปิดโฟลเดอร์ที่เก็บไฟล์ แล้วเลือกไฟล์นั้นไว้
#[tauri::command]
pub fn reveal_movie(app: AppHandle, path: String) -> Result<(), String> {
    let p = Path::new(&path);
    if !p.exists() {
        return Err("หาไฟล์ไม่เจอ ไดรฟ์อาจถอดออกอยู่".into());
    }
    use tauri_plugin_opener::OpenerExt;
    app.opener()
        .reveal_item_in_dir(p)
        .map_err(|e| format!("เปิดโฟลเดอร์ไม่ได้: {e}"))
}
