//! Medikammer (ชื่อเดิม ชั้นหนัง) · ฝั่งทำงานหนักของโปรแกรม

mod anim;
mod app;
mod audio;
mod commands;
mod compare;
mod cover;
mod filmtag;
mod grab;
mod intro;
mod media;
mod merge;
mod ocr;
mod scene;
mod subtitle;
mod vencode;
mod video;

use std::sync::Arc;

use tauri::{Emitter, Manager, RunEvent};

use app::jobs::Jobs;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
// ส่วนตอนเปิดโปรแกรมกับเหตุการณ์หน้าต่างอยู่ app/boot.rs (BUGS ข้อ 342) · ป้าย allow unwrap เดิมเอาออก ไม่มี unwrap เหลือในฟังก์ชันนี้
pub fn run() {
    // ย้ายข้อมูลจากชื่อเดิม ชั้นหนัง ก่อน Tauri สร้างโฟลเดอร์ของชื่อใหม่ (BUGS ข้อ 297) ข้อความจดลงบันทึกหลังตั้งบันทึกแล้ว
    let renamed = app::old_name::migrate_from_env();
    let builder = tauri::Builder::default()
        // เปิดได้ทีละหน้าต่าง สองหน้าต่างจะเขียนทับคลังหนังของกันและกัน (TECH-REVIEW ข้อ 12)
        .plugin(tauri_plugin_single_instance::init(|app, args, cwd| {
            // สั่ง encode จากบรรทัดคำสั่งขณะโปรแกรมเปิดอยู่ ไม่ดึงหน้าต่างขึ้นมาแย่งจอ (แผน encode ชั้น 5.4)
            if vencode::auto::cmds::from_line(app, &args, std::path::Path::new(&cwd)) {
                return;
            }
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.unminimize();
                let _ = w.set_focus();
            }
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_notification::init())
        .manage(Arc::new(Jobs::default()))
        .manage(cover::poster::PosterState::default())
        .manage(merge::MergeState::default())
        .manage(audio::convert::ConvertState::default())
        .setup(move |app| app::boot::setup(app, &renamed))
        .on_window_event(app::boot::on_window_event);

    // ทางเข้ากลางของคำสั่งจากหน้าจอ จดงานที่เขียน ย้าย หรือลบไฟล์ลงบันทึกการใช้งานก่อนส่งต่อ (actlog.rs WATCH)
    // typed บอกชนิดของรายการคำสั่งตั้งแต่ตอนสร้าง ไม่งั้นตัวคอมไพล์เดาชนิดไม่ได้เมื่อห่อด้วยตัวจด
    fn typed<F: Fn(tauri::ipc::Invoke<tauri::Wry>) -> bool>(f: F) -> F {
        f
    }
    #[cfg(debug_assertions)]
    let handler = typed(commands::handlers!(
        app::tips::tips_save,
        app::tips::ctx_labels_save,
        app::jobs::dev_fake_job,
        cover::poster::dev_fake_free,
        app::library::dev_set_check,
        app::library::cmds::dev_clear_parked,
        app::library::cmds::dev_forget_parked,
        audio::audiograph::graph_dev_forget,
    ));
    #[cfg(not(debug_assertions))]
    let handler = typed(commands::handlers!());
    let builder = builder.invoke_handler(move |invoke| {
        app::actlog::invoke(invoke.message.command(), invoke.message.payload());
        handler(invoke)
    });

    let mut context = tauri::generate_context!();
    app::webview_args::apply(&mut context.config_mut().app.windows);
    let app = match builder.build(context) {
        Ok(app) => app,
        // สร้างหน้าต่างไม่ได้ ไม่มีอะไรให้ทำต่อ จดสาเหตุลงบันทึกการใช้งานแล้วจบ
        Err(e) => {
            app::actlog::note("เปิดโปรแกรม Medikammer ไม่สำเร็จ", &e.to_string());
            eprintln!("เปิดโปรแกรม Medikammer ไม่สำเร็จ {e}");
            std::process::exit(1);
        }
    };
    // กันปิดตอนมีงาน ทางที่ 2 โปรแกรมกำลังจะออก (หน้าต่างสุดท้ายหายไปด้วยทางอื่น) · ผลตรวจขั้น 0 โค้ดข้อ 6
    // ทางนี้ไม่กันเรื่องคู่รูปปก หน้าต่างหายไปแล้วถามไม่ได้ โปรแกรมจะค้างโดยไม่มีหน้าต่าง · คู่ที่รอจดลงไฟล์ไว้แล้ว ไม่หาย
    app.run(|app, event| {
        if let RunEvent::ExitRequested { api, .. } = event {
            let jobs = app.state::<Arc<Jobs>>();
            if !jobs.may_close() {
                api.prevent_exit();
                let _ = app.emit("close-blocked", jobs.count());
            }
        }
    });
}
