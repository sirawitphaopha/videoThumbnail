//! คำสั่งที่หน้าจอเรียกกับคลังหนัง อ่านคลัง อ่านโฟลเดอร์เบื้องหลัง ให้คะแนนดาว
//! แยกจาก library/mod.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R1 (BUGS ข้อ 977.1) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด
use super::*;

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct LibraryReply {
    pub movies: Vec<Movie>,
    pub folders: Vec<FolderState>,
    pub scanning: bool,
    /// อ่านคลังเดิมไม่ได้ตอนเปิด (AUDIT-2026-12-12 ข้อ 16)
    pub load_warning: Option<String>,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct Progress {
    done: usize,
    total: usize,
}

pub fn library_path(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("library.json"))
}

#[tauri::command]
#[allow(
    clippy::unwrap_used,
    reason = "ของเดิมก่อนตั้งราวกั้น เก็บทีละจุด BUGS ข้อ 195.4"
)]
pub fn get_library(lib: State<'_, Arc<LibraryStore>>) -> LibraryReply {
    LibraryReply {
        movies: lib.movies.lock().unwrap().clone(),
        folders: lib.folders.lock().unwrap().clone(),
        scanning: lib.is_scanning(),
        load_warning: lib.load_warning.lock_or_recover().clone(),
    }
}

/// เริ่มอ่านโฟลเดอร์เบื้องหลัง · กำลังอ่านอยู่แล้วไม่เริ่มซ้ำ
/// ส่งเหตุการณ์ scan-started · scan-progress · movie-updated (ทีละเรื่อง) · scan-finished (คลังทั้งก้อน)
/// อ่านอย่างเดียว ไม่แตะไฟล์หนัง จึงไม่ถือตัวกันปิด · เครื่องมือที่เปิดอยู่ตายตามโปรแกรมด้วย Job Object
#[tauri::command]
#[allow(
    clippy::unwrap_used,
    reason = "ของเดิมก่อนตั้งราวกั้น เก็บทีละจุด BUGS ข้อ 195.4"
)]
pub fn scan_library(app: AppHandle, lib: State<'_, Arc<LibraryStore>>) -> Result<(), String> {
    // หาโฟลเดอร์ก่อนตั้งว่ากำลังอ่าน · เดิมตั้งก่อนแล้วหาไม่เจอคืนข้อผิดพลาด สถานะค้าง กำลังอ่าน ชั้นวางอ่านใหม่ไม่ได้จนปิดเปิดโปรแกรม (BUGS ข้อ 334.3 รายงาน Gemini ข้อ 8)
    let tools = crate::app::tools::tools_dir(&app)?;
    let local = app.path().app_local_data_dir().map_err(|e| e.to_string())?;
    if lib.scanning.swap(true, Ordering::SeqCst) {
        lib.mark_rescan();
        return Ok(());
    }
    let lib = lib.inner().clone();
    let (folders, originals) = {
        let s = app.state::<SettingsStore>();
        let s = s.current.lock_or_recover();
        let mut all = s.folders.clone();
        for f in &s.adult_folders {
            if !all.iter().any(|x| x.eq_ignore_ascii_case(f)) {
                all.push(f.clone());
            }
        }
        (all, s.originals_folder.clone())
    };
    let _ = app.emit("scan-started", &folders);
    std::thread::spawn(move || {
        let env = ScanEnv {
            tools: &tools,
            thumbs: &local.join("thumbs"),
            work: &local.join("tmp"),
            folders: &folders,
            originals: &originals,
            workers: 3,
        };
        let existing = lib.movies.lock().unwrap().clone();
        let before = existing.clone();
        let last = Mutex::new(std::time::Instant::now() - std::time::Duration::from_secs(1));
        let r = scan_core(&env, existing, &|m, done, total| {
            let _ = app.emit("movie-updated", m);
            let mut l = last.lock_or_recover();
            // ความคืบหน้าไม่เกินราว 10 ครั้งต่อวินาที (TECH-REVIEW ข้อ 8)
            if l.elapsed().as_millis() >= 100 || done == total {
                *l = std::time::Instant::now();
                let _ = app.emit("scan-progress", Progress { done, total });
            }
        });
        let mut movies = r.movies;
        {
            let mut p = lib.parked.lock().unwrap();
            for x in r.parked {
                p.retain(|o| o.id != x.id);
                p.push(x);
            }
            restore_parked(&mut movies, &mut p);
        }
        {
            // ตรวจไฟล์เสร็จระหว่างอ่านโฟลเดอร์ (ขั้น 6) ผลตรวจในคลังใหม่กว่าสำเนาตอนเริ่มอ่าน ห้ามโดนรายการที่อ่านเสร็จทับ
            let mut cur = lib.movies.lock().unwrap();
            keep_newer_checks(&mut movies, &before, &cur);
            cur.clone_from(&movies);
        }
        lib.folders.lock().unwrap().clone_from(&r.folders);
        let saved = lib.save();
        lib.scanning.store(false, Ordering::SeqCst);
        let again = lib.take_rescan();
        let _ = app.emit(
            "scan-finished",
            LibraryReply {
                movies,
                folders: r.folders,
                scanning: false,
                load_warning: None,
            },
        );
        if let Err(e) = saved {
            let _ = app.emit("library-error", e);
        }
        if again {
            let _ = scan_library(app.clone(), app.state::<Arc<LibraryStore>>());
        }
    });
    Ok(())
}

/// ล้างปกที่จำไว้ของหนังที่หาย มีเฉพาะตอนทดสอบ · ตัวตรวจลบชุดทดสอบแล้วลอกกลับที่อยู่เดิม ปกรอบก่อนต้องไม่กลับมา
#[cfg(debug_assertions)]
#[tauri::command]
#[allow(
    clippy::unwrap_used,
    reason = "ของเดิมก่อนตั้งราวกั้น เก็บทีละจุด BUGS ข้อ 195.4"
)]
pub fn dev_clear_parked(lib: State<'_, Arc<LibraryStore>>) -> Result<(), String> {
    lib.parked.lock().unwrap().clear();
    lib.save()
}

/// ให้คะแนนดาว 0 ถึง 5 · 0 = ล้างคะแนน
#[tauri::command]
pub fn set_rating(
    app: AppHandle,
    lib: State<'_, Arc<LibraryStore>>,
    id: String,
    stars: u8,
) -> Result<Movie, String> {
    if stars > 5 {
        return Err("คะแนนต้องอยู่ระหว่าง 0 ถึง 5 ดาว".into());
    }
    let m = lib
        .update_movie(&id, |m| m.rating = stars)
        .ok_or("หาหนังในคลังไม่เจอ")?;
    lib.save()?;
    let _ = app.emit("movie-updated", &m);
    Ok(m)
}
