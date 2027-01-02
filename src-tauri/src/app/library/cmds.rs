//! คำสั่งที่หน้าจอเรียกกับคลังหนัง อ่านคลัง อ่านโฟลเดอร์เบื้องหลัง ให้คะแนนดาว
//! แยกจาก library/mod.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R1 (BUGS ข้อ 977.1) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด
use std::panic::{AssertUnwindSafe, catch_unwind};

use super::same_film::follow_relocated;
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
pub fn get_library(lib: State<'_, Arc<LibraryStore>>) -> LibraryReply {
    LibraryReply {
        movies: lib.movies.lock_peek().clone(),
        folders: lib.folders.lock_peek().clone(),
        scanning: lib.is_scanning(),
        load_warning: lib.load_warning.lock_or_recover().clone(),
    }
}

/// เริ่มอ่านโฟลเดอร์เบื้องหลัง · กำลังอ่านอยู่แล้วไม่เริ่มซ้ำ
/// ส่งเหตุการณ์ scan-started · scan-progress · movie-updated (ทีละเรื่อง) · scan-finished (คลังทั้งก้อน)
/// อ่านอย่างเดียว ไม่แตะไฟล์หนัง จึงไม่ถือตัวกันปิด · เครื่องมือที่เปิดอยู่ตายตามโปรแกรมด้วย Job Object
#[tauri::command]
pub fn scan_library(app: AppHandle, lib: State<'_, Arc<LibraryStore>>) -> Result<(), String> {
    // หาโฟลเดอร์ก่อนตั้งว่ากำลังอ่าน · เดิมตั้งก่อนแล้วหาไม่เจอคืนข้อผิดพลาด สถานะค้าง กำลังอ่าน ชั้นวางอ่านใหม่ไม่ได้จนปิดเปิดโปรแกรม (BUGS ข้อ 334.3 รายงาน Gemini ข้อ 8)
    let tools = crate::app::tools::tools_dir(&app)?;
    let local = app.path().app_local_data_dir().map_err(|e| e.to_string())?;
    let lib = lib.inner().clone();
    let Some(reading) = Reading::begin(&lib) else {
        lib.mark_rescan();
        return Ok(());
    };
    let (folders, originals) = {
        let s = app.state::<SettingsStore>();
        let s = s.current.lock_or_recover();
        lib.adult_roots
            .lock_or_recover()
            .replace(s.adult_folders.clone());
        (s.all_folders(), s.originals_to_skip())
    };
    let _ = app.emit("scan-started", &folders);
    std::thread::spawn(move || {
        let work = || {
            read_folders(
                &app,
                &lib,
                reading,
                (&tools, &local),
                (&folders, &originals),
            )
        };
        if catch_unwind(AssertUnwindSafe(work)).is_err() {
            stopped_midway(&app, &lib);
        }
    });
    Ok(())
}

/// ถือธงกำลังอ่านโฟลเดอร์ · หลุดขอบเขตแล้วคืนธงเสมอ รวมตอนโค้ดล้มกลางทาง
/// เดิมคืนธงด้วยมือ ล้มแล้วชั้นวางขึ้นว่ากำลังอ่านค้าง เปลี่ยนชื่อหนังไม่ได้จนปิดเปิดโปรแกรม (BUGS ข้อ 1534)
pub(crate) struct Reading(Arc<LibraryStore>);

impl Reading {
    pub(crate) fn begin(lib: &Arc<LibraryStore>) -> Option<Self> {
        lib.try_begin_exclusive().then(|| Self(lib.clone()))
    }
}

impl Drop for Reading {
    fn drop(&mut self) {
        self.0.end_exclusive();
    }
}

/// อ่านโฟลเดอร์ล้มกลางทาง บอกหน้าจอแล้วส่งชั้นที่มีอยู่ให้ ป้ายกำลังอ่านจะได้หาย
/// ไม่อ่านซ้ำเอง เรื่องเดิมจะทำให้ล้มวนไม่จบ
fn stopped_midway(app: &AppHandle, lib: &LibraryStore) {
    lib.take_rescan();
    crate::app::actlog::note("อ่านโฟลเดอร์หนังล้มกลางทาง", "");
    let said = "อ่านโฟลเดอร์หนังไม่จบเพราะโปรแกรมเจอปัญหา ชั้นวางยังเป็นชุดเดิม กดอ่านโฟลเดอร์ใหม่ได้";
    let _ = app.emit("library-error", said);
    let _ = app.emit(
        "scan-finished",
        LibraryReply {
            movies: lib.movies.lock_peek().clone(),
            folders: lib.folders.lock_peek().clone(),
            scanning: false,
            load_warning: None,
        },
    );
}

/// เนื้องานของ scan_library ในเธรดเบื้องหลัง
fn read_folders(
    app: &AppHandle,
    lib: &LibraryStore,
    reading: Reading,
    (tools, local): (&Path, &Path),
    (folders, originals): (&[String], &str),
) {
    // อ่าน encodes.json ทั้งไฟล์ ทำในเธรดนี้ หน้าต่างจะได้ไม่หน่วง
    let encodes = crate::vencode::shelf::for_library(app);
    let env = ScanEnv {
        tools,
        thumbs: &local.join("thumbs"),
        work: &local.join("tmp"),
        folders,
        originals,
        workers: 3,
        encodes: &encodes,
    };
    // คลังในหน่วยความจำเสียจากงานที่ล้มก่อนหน้า ไม่อ่านทับ บอกหน้าจอแล้วปลดธงกำลังอ่าน
    let existing = match lib.movies.lock_strict() {
        Ok(g) => g.clone(),
        Err(e) => {
            drop(reading);
            let _ = app.emit("library-error", e);
            return;
        }
    };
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
    let mut moved = r.moved;
    let saved = (|| {
        {
            let mut p = lib.parked.lock_strict()?;
            for x in r.parked {
                p.retain(|o| o.id != x.id);
                p.push(x);
            }
            moved.extend(restore_parked(&mut movies, &mut p));
            p.retain(|x| worth_keeping(x, folders));
        }
        {
            // ตรวจไฟล์เสร็จระหว่างอ่านโฟลเดอร์ (ขั้น 6) ผลตรวจในคลังใหม่กว่าสำเนาตอนเริ่มอ่าน ห้ามโดนรายการที่อ่านเสร็จทับ
            let mut cur = lib.movies.lock_strict()?;
            follow_relocated(&mut movies, &before, &cur);
            keep_changes_made_during_scan(&mut movies, &before, &cur);
            cur.clone_from(&movies);
        }
        lib.folders.lock_strict()?.clone_from(&r.folders);
        lib.save()
    })();
    // ระบบอื่นที่จำเลขเรื่องไว้เอง (ข้อมูลหนังผู้ใหญ่ ทะเบียนปก แท็ก ฉาก) ตามเรื่องที่ย้ายไป (BUGS ข้อ 1518)
    crate::app::moved::films_found_again(app, &moved);
    crate::filmtag::scanned(app, &movies);
    let parked = lib.parked.lock_peek().clone();
    crate::app::javmeta::follow::adopt(app, &movies, &parked);
    drop(reading);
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
}

/// ล้างปกที่จำไว้ของหนังที่หาย มีเฉพาะตอนทดสอบ · ตัวตรวจลบชุดทดสอบแล้วลอกกลับที่อยู่เดิม ปกรอบก่อนต้องไม่กลับมา
#[cfg(debug_assertions)]
#[tauri::command]
pub fn dev_clear_parked(lib: State<'_, Arc<LibraryStore>>) -> Result<(), String> {
    lib.parked.lock_strict()?.clear();
    lib.save()
}

/// ล้างเฉพาะของหนังเทสที่ที่อยู่ขึ้นต้นด้วย under มีเฉพาะตอนทดสอบ ใช้ตอนคลังจริงเปิดอยู่ (BUGS ข้อ 1136)
/// คนละชื่อกับตัวล้างทั้งหมด โปรแกรมรุ่นก่อนไม่รู้จักจะบอกว่าไม่มีคำสั่ง ไม่ใช่ล้างของจริงไปด้วย
#[cfg(debug_assertions)]
#[tauri::command]
pub fn dev_forget_parked(lib: State<'_, Arc<LibraryStore>>, under: &str) -> Result<(), String> {
    if !under.contains("test-media") {
        return Err("ล้างได้เฉพาะโฟลเดอร์ไฟล์เทส".into());
    }
    lib.parked
        .lock_strict()?
        .retain(|p| !p.path.starts_with(under));
    lib.save()
}

/// ให้คะแนนดาว 0 ถึง 5 · 0 = ล้างคะแนน
#[tauri::command]
pub fn set_rating(
    app: AppHandle,
    lib: State<'_, Arc<LibraryStore>>,
    id: &str,
    stars: u8,
) -> Result<Movie, String> {
    if stars > 5 {
        return Err("คะแนนต้องอยู่ระหว่าง 0 ถึง 5 ดาว".into());
    }
    let m = lib.change_movie(id, |m| m.rating = stars)?;
    let _ = app.emit("movie-updated", &m);
    Ok(m)
}
