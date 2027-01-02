//! ตอนเปิดโปรแกรม ตั้งบันทึก ค่าตั้ง คลังหนัง ตัวเฝ้าโฟลเดอร์ กวาดไฟล์ค้าง แล้วแสดงหน้าต่าง กับเหตุการณ์ของหน้าต่าง (ย้ายจอ กดปิด)
//! แยกจากฟังก์ชัน run ใน lib.rs ที่ยาว 216 บรรทัด (BUGS ข้อ 342 กฎแบ่งไฟล์ข้อ 173) ย้ายมาทั้งก้อน เนื้อโค้ดไม่เปลี่ยน
//! ยกเว้นอ่านรายชื่อโฟลเดอร์จากคลังหนังใช้ lock_or_recover แทน lock().unwrap() ตอนนี้คลังเพิ่งโหลด ล็อกเป็นพิษไม่ได้ ผลเท่าเดิม
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::time::Duration;

use tauri::{Manager, WindowEvent};

use crate::app::lock::{LockExt, Running};

/// โฟลเดอร์ภาพตัวอย่างที่ล้างทุกครั้งที่เปิดโปรแกรม (AUDIT 2026-12-12 ข้อ 44)
pub const PREVIEWS_SWEEP: &str = "previews";
use crate::app::store::SettingsStore;
use crate::{app, cover, grab};

/// ตั้งของทุกอย่างตอนเปิดโปรแกรม (Builder::setup) · renamed ข้อความจากตัวย้ายข้อมูลชื่อเดิม จดลงบันทึกหลังตั้งบันทึก
pub fn setup(app: &mut tauri::App, renamed: &[String]) -> Result<(), Box<dyn std::error::Error>> {
    // บันทึกการใช้งาน ตั้งก่อนอย่างอื่น งานที่ตามมาจะได้จดลงไฟล์ได้ (พี่กันเสนอ 12 พ.ย. 2569)
    if let Ok(local) = app.path().app_local_data_dir() {
        app::actlog::init(local.join("logs"));
        app::actlog::note("เปิดโปรแกรม", &format!("รุ่น {}", app.package_info().version));
        for m in renamed {
            app::actlog::note("เปลี่ยนชื่อโปรแกรมเป็น Medikammer", m);
        }
    }
    let path = app::store::settings_path(app.handle())?;
    let settings = SettingsStore::load(path);
    if settings.loaded_from == app::store::LoadedFrom::Partial {
        app::actlog::note(
            "ไฟล์ตั้งค่าเสียบางช่อง",
            &format!("กลับเป็นค่าตั้งต้นเฉพาะ {}", settings.reset_fields.join(", ")),
        );
    }
    // จำนวนสำเนาคลังที่เก็บตามค่าตั้ง ก่อนคลังบันทึกครั้งแรก (BUGS ข้อ 487.2)
    if let Ok(s) = settings.current.lock() {
        app::library::snapshots::set_keep(s.snapshot_hours, s.snapshot_days);
        // ตัวเข้ารหัสที่ผู้ใช้เพิ่มไว้ คิวที่ค้างอาจเลือกตัวพวกนี้อยู่
        crate::vencode::exe::keep(&s.encode.exes);
    }
    let lib = app::library::library_path(app.handle())?;
    let library = app::library::LibraryStore::load(lib);
    // ไฟล์ตั้งค่าเสียหรือหาย รายชื่อโฟลเดอร์คืนจากคลังหนัง ชั้นวางกับประวัติตรวจไม่หาย (AUDIT ข้อ 129)
    let roots: Vec<String> = library
        .movies
        .lock_peek()
        .iter()
        .map(|m| m.root.clone())
        .filter(|r| !r.is_empty())
        .collect();
    let back = settings.recover_folders(roots, library.adult_roots.lock_or_recover().as_deref());
    if back.folders > 0 {
        app::actlog::note(
            "รายชื่อโฟลเดอร์หนังหายจากไฟล์ตั้งค่า",
            &format!("เอาคืนจากคลังหนัง {} โฟลเดอร์", back.folders),
        );
    }
    app.manage(settings);
    app.manage(Arc::new(library));
    // เฝ้าโฟลเดอร์หนัง หลังที่เก็บการตั้งค่ากับคลังพร้อม (BUGS ข้อ 312.1)
    app::library::watch::start(app.handle());
    app::javmeta::webcookie::tidy(app.handle());
    let pending = cover::link::link_path(app.handle())?;
    app.manage(Arc::new(cover::link::LinkStore::load(pending)));
    let jav_path = app::javmeta::meta_path(app.handle())?;
    app.manage(Arc::new(app::javmeta::JavMetaStore::load(jav_path)));
    // โฟลเดอร์รูปที่หน้าจอเปิดผ่าน asset protocol (thumbs previews frames grab ใน tauri.conf.json)
    // เปิดโปรแกรมจากโปรแกรมแบบแพ็กเกจของ Windows (เช่นตอนแคลร์เปิดโหมดพัฒนาจากโปรแกรม Claude) Windows เก็บไฟล์ใหม่ไว้ในโฟลเดอร์ของแพ็กเกจแทน
    // Tauri เทียบที่อยู่จริงของไฟล์หลังคลี่ (canonicalize) กับกติกา ไม่ตรง รูปขึ้น 403 · เจอ 11 พ.ย. 2569 รูปในหน้าครอปของโหมดพัฒนาเป็นรูปเสีย
    // ทางแก้ เขียนไฟล์ทดลองในแต่ละโฟลเดอร์ ดูว่าไฟล์ใหม่ไปอยู่ที่ไหนจริง แล้วเพิ่มโฟลเดอร์จริงนั้นเข้ากติกา · เปิดตามปกติได้โฟลเดอร์เดิม ไม่มีอะไรเปลี่ยน
    if let Ok(local) = app.path().app_local_data_dir() {
        for sub in ["thumbs", "previews", "frames", "grab"] {
            let d = local.join(sub);
            // ภาพตัวอย่างของหน้าใส่โปสเตอร์ ภาพเล็กของรายการรูปในโฟลเดอร์ และปกเดิมของงานรวม ไม่มีอะไรต้องเก็บข้ามรอบ ล้างทิ้งก่อนตั้งกติกา (AUDIT 2026-12-12 ข้อ 44 · เดิมสะสมไม่มีวันลบ)
            if sub == PREVIEWS_SWEEP {
                let _ = std::fs::remove_dir_all(&d);
            }
            let _ = std::fs::create_dir_all(&d);
            let probe = d.join(".scope-probe");
            if std::fs::write(&probe, b"").is_ok() {
                if let Some(real) = std::fs::canonicalize(&probe)
                    .ok()
                    .and_then(|p| p.parent().map(std::path::Path::to_path_buf))
                {
                    let _ = app.asset_protocol_scope().allow_directory(&real, true);
                }
                let _ = std::fs::remove_file(&probe);
            }
        }
    }
    // ที่เก็บข้อมูลหนังผู้ใหญ่ย้ายไปไดรฟ์อื่นแล้ว ให้หน้าจอเปิดรูปจากที่นั่นได้ (BUGS ข้อ 1000.1)
    app::javmeta::home_cmd::settle(app.handle());
    app::javmeta::sweep::start(app.handle());
    // ไฟล์ทำค้างข้างไฟล์ของผู้ใช้ที่จดไว้รอบก่อน ลบหรือย้ายเข้าชื่อจริง แล้วจดลงบันทึกการใช้งาน (BUGS ข้อ 162.4 · app/inflight.rs)
    if let Ok(local) = app.path().app_local_data_dir() {
        let _ = std::fs::create_dir_all(&local);
        for n in crate::app::inflight::init(local.join("inflight.json")) {
            crate::app::actlog::note("เก็บกวาดไฟล์ทำค้าง", &n);
        }
        // ไดรฟ์ของ ISO ที่โปรแกรมเปิดไว้แล้วล้มไปก่อนถอด (AUDIT encode ข้อ 86) · ถาม Windows ช้าได้หลายวินาที
        let mounted = local.join("disc-mounted.json");
        std::thread::spawn(move || crate::vencode::disc::mount::init(mounted));
        std::thread::spawn(|| {
            for n in crate::app::inflight::revisit() {
                crate::app::actlog::note("เก็บกวาดไฟล์ทำค้าง", &n);
            }
        });
    }
    // กวาดไฟล์ชั่วคราวที่ค้างจากงานที่โดนปิดกลางทางหรือไฟดับ (โปรแกรมเปิดได้ทีละตัว ตอนนี้ยังไม่มีงานไหนถือไฟล์)
    // ไดรฟ์ C ที่ว่างน้อย เสียงที่แปลงตอนรวมค้างได้หลาย GB (ผู้ช่วยตรวจขั้น 10 ข้อ 11) · ภาพซับรูป subimg- เป็นของที่เก็บไว้ใช้ซ้ำ ลบเฉพาะที่เกินเพดาน
    if let Ok(tmp) = app.path().app_local_data_dir().map(|d| d.join("tmp")) {
        sweep_tmp(&tmp);
        // ชุดละหนึ่งถึงสองพันไฟล์ ลบบนเธรดแยก หน้าต่างไม่ต้องรอ
        std::thread::spawn(move || {
            let gone = crate::subtitle::subs::picture_shelf::sweep(&tmp);
            if gone > 0 {
                crate::app::actlog::note("เก็บกวาดภาพซับที่ถอดไว้", &format!("{gone} ชุด"));
            }
        });
    }
    // ไฟล์ลองกับภาพของห้องลองค่าที่ไม่ได้ปิดก่อนปิดโปรแกรม (แผน encode ชั้น 4.2)
    crate::vencode::lab::cmds::sweep(app.handle());
    // แคชภาพเต็มของหน้าเฟรมจากรอบก่อน ลบทิ้งทั้งหมด (BUGS ข้อ 170 · grab/full.rs) · โฟลเดอร์ว่างไว้ให้ asset protocol
    // โฟลเดอร์แคชที่ตั้งเองในหน้าตั้งค่า (BUGS ข้อ 170.5 ③) ลบเฉพาะโฟลเดอร์รอบข้างในโฟลเดอร์ grab ของมัน
    let mut roots: Vec<std::path::PathBuf> = app
        .path()
        .app_local_data_dir()
        .map(|d| d.join("grab"))
        .into_iter()
        .collect();
    if let Ok(c) = grab::full::cache_root(&app.handle().clone())
        && c.join(grab::full::MARK).is_file()
    {
        roots.push(c);
    }
    for g in roots {
        for e in std::fs::read_dir(&g).into_iter().flatten().flatten() {
            if e.path().is_dir() && e.file_name().to_str().is_some_and(grab::calc::run_ok) {
                let _ = std::fs::remove_dir_all(e.path());
            }
        }
    }
    // คิวแปลงวิดีโอที่จำไว้ (BUGS ข้อ 1069) · หลังกวาดไฟล์ทำค้าง เรื่องที่ค้างกลับเป็นรอ ไม่เริ่มเอง
    crate::vencode::queue::cmds::init(app.handle())?;
    crate::vencode::auto::cmds::init(app.handle())?;
    let args: Vec<String> = std::env::args().collect();
    let here = std::env::current_dir().unwrap_or_default();
    crate::vencode::auto::cmds::from_line(app.handle(), &args, &here);
    crate::vencode::shelf::start(app.handle());
    crate::scene::start(app.handle());
    crate::scene::find::start(app.handle());
    // หน้าต่างตั้งไว้ไม่แสดงตอนสร้าง (tauri.conf.json visible:false) แสดงที่นี่
    // ตอนเทสผ่าน scripts/dev-app.ps1 เปิดแบบไม่แย่งโฟกัส อยู่หลังหน้าต่างอื่น · เปิดปกติขึ้นหน้าตามปกติ
    // รุ่นจริงที่ติดตั้งแล้วก็ใช้ได้เมื่อคนเปิดตั้งตัวแปรนี้เอง ใช้เทสตัวติดตั้งตอนพี่กันลงเวร ไม่ให้หน้าต่างเด้งขึ้นหน้าจอคนอื่น (ขั้น 8)
    // ตัวแปรนี้แค่วางหน้าต่างไว้หลังสุด ไม่เปิดสิทธิ์หรือคำสั่งอะไรเพิ่ม
    // หน้าต่างใหญ่กว่าจอ (จอเล็ก หรือจำขนาดจากจอใหญ่) ย่อให้พอดีก่อนแสดง
    // ล็อกขนาดเล็กสุด 1,280 × 800 ตามค่าตั้ง ตั้งก่อนแสดงหน้าต่าง (BUGS ข้อ 322) · หน้าจอสั่งซ้ำตอนสลับสวิตช์ในหน้าตั้งค่า
    if let Some(w) = app.get_webview_window("main") {
        let lock = app
            .state::<SettingsStore>()
            .current
            .lock_or_recover()
            .window_min_lock;
        let (mw, mh) = if lock {
            (1280.0, 800.0)
        } else {
            (1024.0, 640.0)
        };
        // ขนาดเล็กสุดที่ Windows ใช้นับรวมขอบลากที่มองไม่เห็น บวกขอบเพิ่มให้พื้นที่ด้านในได้ 1,280 × 800 พอดี (วัดได้ขอบ 16 × 8 ไม่บวกแล้วเหลือ 1,264 × 792)
        let (dw, dh) = match (w.outer_size(), w.inner_size(), w.scale_factor()) {
            (Ok(o), Ok(i), Ok(s)) => (
                f64::from(o.width.saturating_sub(i.width)) / s,
                f64::from(o.height.saturating_sub(i.height)) / s,
            ),
            _ => (0.0, 0.0),
        };
        let _ = w.set_min_size(Some(tauri::LogicalSize::new(mw + dw, mh + dh)));
        app::winfit::fit_monitor(&w);
        app::winutil::keep_size_when_minimized(&w);
    }
    match app.get_webview_window("main") {
        Some(w) if std::env::var("MOVIE_SHELF_BACKGROUND").as_deref() == Ok("1") => {
            app::winutil::show_behind(&w);
            eprintln!("Medikammer: หน้าต่างเทสเปิดแบบไม่แย่งโฟกัส อยู่หลังสุด");
        }
        Some(w) => {
            // ปิดครั้งก่อนตอนขยายเต็มจอ เปิดมาขยายเต็มจอเลย (BUGS ข้อ 89) · ตัวเทสที่เปิดอยู่หลังสุดไม่ขยาย ไม่ไปกินทั้งจอของคนที่ใช้คอม
            if app
                .state::<SettingsStore>()
                .current
                .lock_or_recover()
                .window_maximized
            {
                let _ = w.maximize();
            }
            w.show()?;
            w.set_focus()?;
        }
        None => eprintln!("Medikammer: ยังไม่มีหน้าต่าง main ตอน setup"),
    }
    Ok(())
}

/// ไฟล์กับโฟลเดอร์ชั่วคราวที่ค้าง · ทางเชื่อมไปที่อื่นไม่แตะ
fn sweep_tmp(tmp: &std::path::Path) {
    for e in std::fs::read_dir(tmp).into_iter().flatten().flatten() {
        if !app::tools::is_leftover(&e.file_name().to_string_lossy()) {
            continue;
        }
        let _ = match e.file_type() {
            Ok(t) if t.is_dir() => std::fs::remove_dir_all(e.path()),
            Ok(t) if t.is_file() => std::fs::remove_file(e.path()),
            _ => Ok(()),
        };
    }
}

/// เหตุการณ์ของหน้าต่าง (Builder::on_window_event)
pub fn on_window_event(window: &tauri::Window, event: &WindowEvent) {
    // ลากหน้าต่างไปจอที่เล็กกว่า ย่อให้พอดีพื้นที่ใช้ได้ของจอนั้น · รอหยุดลาก 0.4 วินาทีก่อน ไม่สู้มือคนที่ลากอยู่
    if let WindowEvent::Moved(_) = event {
        static MOVES: AtomicU64 = AtomicU64::new(0);
        static WAITING: AtomicBool = AtomicBool::new(false);
        MOVES.fetch_add(1, Ordering::SeqCst);
        // เธรดเดียวรอทั้งการลาก เดิมเปิดเธรดใหม่ทุกครั้งที่หน้าต่างขยับ (BUGS ข้อ 1534)
        if let Some(w) = window.app_handle().get_webview_window(window.label())
            && let Some(waiting) = Running::take(&WAITING)
        {
            std::thread::spawn(move || {
                let _waiting = waiting;
                settled(&MOVES, Duration::from_millis(400), || {
                    app::winfit::fit_monitor(&w);
                });
            });
        }
    }
    if let WindowEvent::CloseRequested { api, .. } = event {
        // หน้าต่างเว็บ (jav-web) ปิดได้เลย ไม่ถามปิดโปรแกรม ไม่จำขนาดแทนหน้าต่างหลัก
        // เดิมกดปิดหน้าต่างเว็บตอนมีงานค้าง ขึ้นกล่องถามปิดโปรแกรม กดยืนยันแล้วงานทั้งโปรแกรมถูกยกเลิก (AUDIT-2026-12-12 ข้อ 7 · BUGS ข้อ 441.5)
        if !guards_close(window.label()) {
            return;
        }
        // จำว่ากดปิดตอนขยายเต็มจอไหม (BUGS ข้อ 89) · ปิดจากแถบงานตอนย่ออยู่ ไม่รู้ว่าก่อนย่อเป็นแบบไหน จึงคงค่าเดิม
        if !window.is_minimized().unwrap_or(false) {
            window
                .app_handle()
                .state::<SettingsStore>()
                .remember_maximized(window.is_maximized().unwrap_or(false));
        }
        if app::jobs::guard_close(window.app_handle()) {
            api.prevent_close();
        } else {
            // หน้าต่างหลักปิดจริง ปิดหน้าต่างเว็บที่ซ่อนอยู่ตามไปด้วย ไม่งั้นโปรแกรมค้างเบื้องหลัง เปิดใหม่ก็ไม่ขึ้น เพราะตัวกันเปิดซ้อนหาหน้าต่าง main ไม่เจอ
            // (AUDIT-2026-12-12 ข้อ 1 · BUGS ข้อ 436.1) · ใช้ destroy ไม่ผ่านตัวถามปิดโปรแกรมซ้ำอีกรอบ
            app::javmeta::browser::destroy(window.app_handle());
        }
    }
}

/// รอจนตัวนับหยุดขยับครบ quiet แล้วทำงาน · ขยับอีกระหว่างทำงาน รอแล้วทำใหม่
fn settled(moves: &AtomicU64, quiet: Duration, work: impl Fn()) {
    let mut seen = None;
    loop {
        let now = moves.load(Ordering::SeqCst);
        if seen == Some(now) {
            work();
            if moves.load(Ordering::SeqCst) == now {
                return;
            }
        }
        seen = Some(now);
        std::thread::sleep(quiet);
    }
}

/// หน้าต่างไหนต้องผ่านตัวถามปิดโปรแกรมกับจำขนาดหน้าต่าง · เฉพาะหน้าต่างหลัก
pub(crate) fn guards_close(label: &str) -> bool {
    label == "main"
}

#[cfg(test)]
#[path = "boot_tests.rs"]
mod tests;
