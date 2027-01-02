//! ความจุไดรฟ์ที่โฟลเดอร์หนังอยู่ กับไดรฟ์ที่โปรแกรมเก็บข้อมูลของตัวเอง (BUGS ข้อ 88 พี่กันแทรก 13 พ.ย. 2569
//! "เราขอเพิ่มที่หน้าตั้งค่า หัวข้อโฟลเด้อหนัง เเสดงความจุของไดรฟ์ที่ฟลเด้ออหนังใช้อยู่ด้วย เเละถ้าเนื้อที่เหลือ 10% ไปเตือนที่หน้าชั้นวาง")
//! อ่านอย่างเดียว ไม่เขียนอะไรลงไดรฟ์ · ไดรฟ์ที่ถอดออกอยู่ข้ามไป หน้าจอบอกเรื่องโฟลเดอร์หายเองอยู่แล้ว
#![allow(
    unsafe_code,
    reason = "เรียก Win32 หรือ DLL ภายนอกตรง ไฟล์นี้อยู่ในรายการ unsafe ของราวกั้น BUGS ข้อ 195.4"
)]

use crate::app::lock::LockExt;
use std::path::Path;

use serde::Serialize;
use tauri::Manager;

use crate::app::outfile::wide;

#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct DriveSpace {
    /// รากของไดรฟ์ เช่น "D:\" หรือ "\\NAS\หนัง\"
    pub root: String,
    pub total: u64,
    pub free: u64,
    /// โฟลเดอร์หนังที่อยู่บนไดรฟ์นี้ ตามลำดับในหน้าตั้งค่า
    pub folders: Vec<String>,
    /// ไดรฟ์นี้เป็นที่โปรแกรมเก็บค่าตั้ง คลังหนัง และภาพปก
    pub app: bool,
}

/// รากของไดรฟ์ที่ที่อยู่นี้อยู่ · ใช้ GetVolumePathNameW ไดรฟ์ที่ต่อเป็นโฟลเดอร์ก็ได้รากที่ถูก
fn volume_root(p: &Path) -> Option<String> {
    use windows_sys::Win32::Storage::FileSystem::GetVolumePathNameW;
    let mut buf = [0u16; 1024];
    let ok = unsafe { GetVolumePathNameW(wide(p).as_ptr(), buf.as_mut_ptr(), buf.len() as u32) };
    if ok == 0 {
        return None;
    }
    let n = buf.iter().position(|&c| c == 0).unwrap_or(0);
    Some(String::from_utf16_lossy(&buf[..n]))
}

/// ที่ว่างกับความจุทั้งหมด · อ่านไม่ได้ (ไดรฟ์ถอดออก) คืน None
fn space_of(root: &str) -> Option<(u64, u64)> {
    use windows_sys::Win32::Storage::FileSystem::GetDiskFreeSpaceExW;
    let (mut free, mut total) = (0u64, 0u64);
    let ok = unsafe {
        GetDiskFreeSpaceExW(
            wide(Path::new(root)).as_ptr(),
            &mut free,
            &mut total,
            std::ptr::null_mut(),
        )
    };
    (ok != 0 && total > 0).then_some((free, total))
}

/// รวมโฟลเดอร์ที่อยู่ไดรฟ์เดียวกันเป็นแถวเดียว ไดรฟ์ของโปรแกรมต่อท้ายถ้ายังไม่มี
pub fn drives_for(folders: &[String], app_dir: Option<&Path>) -> Vec<DriveSpace> {
    let mut out: Vec<DriveSpace> = vec![];
    let mut add = |root: String, folder: Option<&String>, app: bool| {
        let i = match out.iter().position(|d| d.root.eq_ignore_ascii_case(&root)) {
            Some(i) => i,
            None => {
                let Some((free, total)) = space_of(&root) else {
                    return;
                };
                out.push(DriveSpace {
                    root,
                    total,
                    free,
                    folders: vec![],
                    app: false,
                });
                out.len() - 1
            }
        };
        if let Some(f) = folder {
            out[i].folders.push(f.clone());
        }
        out[i].app |= app;
    };
    for f in folders {
        if !Path::new(f).is_dir() {
            continue;
        }
        if let Some(r) = volume_root(Path::new(f)) {
            add(r, Some(f), false);
        }
    }
    if let Some(r) = app_dir.and_then(volume_root) {
        add(r, None, true);
    }
    out
}

#[tauri::command]
pub async fn drive_space(
    app: tauri::AppHandle,
    folders: Vec<String>,
) -> Result<Vec<DriveSpace>, String> {
    let app_dir = app.path().app_data_dir().ok();
    tauri::async_runtime::spawn_blocking(move || drives_for(&folders, app_dir.as_deref()))
        .await
        .map_err(|e| e.to_string())
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct FreeInfo {
    pub free: u64,
    /// ตัวอักษรไดรฟ์ เช่น "D"
    pub drive: String,
}

/// ที่ว่างของไดรฟ์ที่จะเขียนไฟล์ ใช้เตือนข้างปุ่มเริ่มก่อนกด (BUGS ข้อ 94 พี่กันสั่ง 13 พ.ย. 2569 "ถ้ารันไฟล์ไปแล้วเนื้อที่เต็มแน่ ๆ ต้องบอกนะ")
/// ส่งได้ทั้งไฟล์และโฟลเดอร์ ไฟล์ใช้โฟลเดอร์ของมัน โฟลเดอร์ที่ยังไม่มีใช้โฟลเดอร์แม่ที่มีอยู่ · ใช้ free_space ตัวเดียวกับที่งานเช็กตอนเริ่ม ตัวเลขจึงตรงกัน
#[tauri::command]
pub fn drive_free(path: &str) -> FreeInfo {
    let mut p = std::path::PathBuf::from(path);
    if p.is_file() {
        p.pop();
    }
    while !p.as_os_str().is_empty() && !p.is_dir() {
        if !p.pop() {
            break;
        }
    }
    FreeInfo {
        free: crate::app::outfile::free_space(&p),
        drive: crate::app::outfile::drive_letter(&p),
    }
}

/// เปิดรากไดรฟ์ใน Explorer จากคำเตือนไดรฟ์ใกล้เต็มบนชั้นวาง (BUGS ข้อ 88 พี่กันสั่ง 13 พ.ย. 2569 "ให้กดเเล้วเปิดโฟลเด้อไดรฟื C เลย")
/// เปิดได้เฉพาะรากไดรฟ์ที่โฟลเดอร์หนังหรือโปรแกรมใช้อยู่ หน้าจอส่งที่อยู่อื่นมาเปิดไม่ได้ (แบบเดียวกับ encoders_open_page)
#[tauri::command]
pub fn drive_open(
    app: tauri::AppHandle,
    store: tauri::State<'_, crate::app::store::SettingsStore>,
    root: &str,
) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt;
    let folders = store.current.lock_or_recover().all_folders();
    let app_dir = app.path().app_data_dir().ok();
    let ok = drives_for(&folders, app_dir.as_deref())
        .into_iter()
        .any(|d| d.root.eq_ignore_ascii_case(root));
    if !ok {
        return Err("ไดรฟ์นี้ไม่ได้อยู่ในรายการความจุไดรฟ์".into());
    }
    app.opener()
        .open_path(root, None::<&str>)
        .map_err(|e| format!("เปิดไดรฟ์ไม่ได้: {e}"))
}

/// อยู่ในรายการโฟลเดอร์หนังของคลังไหนก็ได้ รวมคลังหนังผู้ใหญ่ (BUGS ข้อ 1526)
fn is_film_folder(set: &crate::app::store::Settings, path: &str) -> bool {
    let key = |s: &str| {
        s.trim_end_matches(['\\', '/'])
            .replace('/', "\\")
            .to_lowercase()
    };
    set.all_folders().iter().any(|f| key(f) == key(path))
}

/// เปิดโฟลเดอร์หนังใน Explorer จากเมนูโฟลเดอร์บนแถบชื่อของชั้นวาง (BUGS ข้อ 178.19)
/// เปิดได้เฉพาะโฟลเดอร์ที่อยู่ในรายการโฟลเดอร์หนังของค่าตั้ง หน้าจอส่งที่อยู่อื่นมาเปิดไม่ได้ (แบบ drive_open)
#[tauri::command]
pub fn folder_open(
    app: tauri::AppHandle,
    store: tauri::State<'_, crate::app::store::SettingsStore>,
    path: &str,
) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt;
    if !is_film_folder(&store.current.lock_or_recover(), path) {
        return Err("โฟลเดอร์นี้ไม่ได้อยู่ในรายการโฟลเดอร์หนัง".into());
    }
    if !Path::new(&path).is_dir() {
        return Err("หาโฟลเดอร์ไม่เจอ ไดรฟ์อาจถอดออกอยู่".into());
    }
    app.opener()
        .open_path(path, None::<&str>)
        .map_err(|e| format!("เปิดโฟลเดอร์ไม่ได้: {e}"))
}

/// ข้อผิดพลาดตอนเขียนไฟล์ที่เกิดจากไดรฟ์เต็ม (ERROR_DISK_FULL 112 · ERROR_HANDLE_DISK_FULL 39) · ใช้บอกผู้ใช้ตรง ๆ ว่าไดรฟ์เต็ม (BUGS ข้อ 88 ①)
pub fn is_disk_full(e: &std::io::Error) -> bool {
    matches!(e.raw_os_error(), Some(112) | Some(39)) || e.kind() == std::io::ErrorKind::StorageFull
}

/// เขียนไฟล์ข้อมูลของโปรแกรมไม่ได้ ประโยคไทยที่บอกเหตุ · what บอกว่ากำลังทำอะไร เช่น บันทึกคลังหนังไม่สำเร็จ
pub fn write_failed(what: &str, file: &Path, e: &std::io::Error) -> String {
    if is_disk_full(e) {
        let drive = crate::app::outfile::drive_letter(file);
        return format!("{what} พื้นที่ในไดรฟ์ {drive} เต็ม ลบไฟล์ที่ไม่ใช้แล้วลองใหม่");
    }
    let why = e
        .raw_os_error()
        .map_or_else(|| e.to_string(), crate::app::tools::win_reason);
    format!("{what} {why}")
}

/// แบบเดียวกัน แต่ไดรฟ์เต็มได้รหัส DISK_FULL:<ไดรฟ์> ให้หน้าจอขึ้นแถบไดรฟ์เต็ม (BUGS ข้อ 88 ①)
pub fn write_failed_code(what: &str, file: &Path, e: &std::io::Error) -> String {
    if is_disk_full(e) {
        format!("DISK_FULL:{}", crate::app::outfile::drive_letter(file))
    } else {
        write_failed(what, file, e)
    }
}

#[cfg(test)]
#[path = "drives_tests.rs"]
mod tests;
