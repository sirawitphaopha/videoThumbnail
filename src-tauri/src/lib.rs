//! Medikammer (ชื่อเดิม ชั้นหนัง) · ฝั่งทำงานหนักของโปรแกรม

mod app;
mod audio;
mod media;
mod subtitle;
mod cover;
mod merge;
mod video;
mod ocr;
mod grab;

use std::sync::Arc;

use tauri::{Emitter, Manager, RunEvent};

use app::jobs::Jobs;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
// ส่วนตอนเปิดโปรแกรมกับเหตุการณ์หน้าต่างอยู่ app/boot.rs (BUGS ข้อ 342) · ป้าย allow unwrap เดิมเอาออก ไม่มี unwrap เหลือในฟังก์ชันนี้
pub fn run() {
    // ย้ายข้อมูลจากชื่อเดิม ชั้นหนัง ก่อน Tauri สร้างโฟลเดอร์ของชื่อใหม่ (BUGS ข้อ 297) ข้อความจดลงบันทึกหลังตั้งบันทึกแล้ว
    let renamed = app::rename::migrate_from_env();
    let builder = tauri::Builder::default()
        // เปิดได้ทีละหน้าต่าง สองหน้าต่างจะเขียนทับคลังหนังของกันและกัน (TECH-REVIEW ข้อ 12)
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.unminimize();
                let _ = w.set_focus();
            }
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .manage(Arc::new(Jobs::default()))
        .manage(cover::poster::PosterState::default())
        .manage(merge::MergeState::default())
        .manage(audio::convert::ConvertState::default())
        .setup(move |app| app::boot::setup(app, &renamed))
        .on_window_event(app::boot::on_window_event);

    // ทางเข้ากลางของคำสั่งจากหน้าจอ จดงานที่เขียน ย้าย หรือลบไฟล์ลงบันทึกการใช้งานก่อนส่งต่อ (actlog.rs WATCH)
    // typed บอกชนิดของรายการคำสั่งตั้งแต่ตอนสร้าง ไม่งั้นตัวคอมไพล์เดาชนิดไม่ได้เมื่อห่อด้วยตัวจด
    fn typed<F: Fn(tauri::ipc::Invoke<tauri::Wry>) -> bool>(f: F) -> F { f }
    #[cfg(debug_assertions)]
    let handler = typed(tauri::generate_handler![
        app::actlog::actlog_info, app::actlog::actlog_open_dir, app::actlog_view::actlog_days, app::actlog_view::actlog_read, app::actlog_view::actlog_open_file, app::actlog_view::actlog_ui,
        app::tools::check_tools, app::tools::check_icaros, app::tools::open_icaros_page, app::store::get_settings, app::store::set_settings, app::drives::drive_space, app::drives::drive_open, app::drives::folder_open, app::drives::drive_free, media::chapters::chapters_read,
        app::tips::tips_save, app::tips::ctx_labels_save,
        app::jobs::running_jobs, app::jobs::force_close, app::jobs::dev_fake_job, cover::poster::dev_fake_free, app::library::dev_set_check, app::library::dev_clear_parked,
        app::library::get_library, app::library::scan_library, app::library::open::play_movie, app::library::open::play_movie_with, app::library::open::reveal_movie, app::library::set_rating,
        cover::rename::check_rename, cover::rename::rename_movie,
        cover::poster::poster_open, cover::poster::poster_view, cover::poster::poster_render, cover::poster::poster_clear, cover::poster::poster_restore, cover::poster::poster_folder_images,
        cover::poster::poster_inspect, cover::poster::poster_apply, cover::poster::poster_cancel, cover::poster::poster_check_name, cover::poster::poster_old_covers, cover::poster::poster_restore_old, cover::poster::poster_old_cover_stats, cover::poster::poster_old_cover_groups, cover::poster::poster_old_cover_trash, app::library::snapshots::library_snapshots,
        app::latest::thanks_open, app::latest::licenses_open, app::latest::licenses_read, app::latest::licenses_link, subtitle::thaiwrap::thai_wrap, subtitle::thaiwrap::thai_check, ocr::userdict::user_dict_list, ocr::userdict::user_dict_remove, ocr::userdict::user_dict_set, media::bitrate::bitrate_start, media::bitrate::bitrate_tracks, media::bitrate::bitrate_stop, merge::inspect::merge_inspect, merge::inspect::remux_fonts, merge::inspect::merge_add_file, merge::merge_apply, merge::merge_cancel, merge::merge_cover_preview, merge::merge_cover_drop, audio::encode::cmds::encode_preview, audio::encode::cmds::encoders_status, audio::encode::cmds::encoders_open_dir, audio::encode::cmds::encoders_user_dir, app::latest::encoders_latest, app::latest::encoders_open_page, app::latest::open_itunes_page, subtitle::fonts::font_info,
        audio::delay::delay_find, audio::delay::delay_view, audio::delay::delay_preview,
        subtitle::subs::movie_frame, subtitle::subs::sub_text, subtitle::subs::sub_frame, subtitle::subs::sub_wave, subtitle::subs::sub_images, subtitle::subs::sub_image_times, subtitle::subs::sub_images_cancel, ocr::ocrsrc::ocr_source, ocr::ocrsrc::ocr_source_pngs, subtitle::subs::ocr_vobsub_recolor, subtitle::subs::ocr_vobsub_preview, ocr::ocrjob::ocr_read, ocr::ocrjob::ocr_teach, ocr::ocrjob::ocr_word, ocr::ocrjob::ocr_suggest, ocr::ocrjob::ocr_names, ocr::ocrjob::ocr_dbs, ocr::ocrjob::ocr_history, ocr::ocrjob::ocr_history_update, ocr::ocrjob::ocr_history_delete, ocr::ocrjob::ocr_inspect, ocr::ocrjob::ocr_inspect_update, ocr::ocrjob::ocr_inspect_delete, ocr::ocrjob::ocr_inspect_draw, ocr::ocrjob::ocr_inspect_teach, ocr::ocrjob::ocr_inspect_reload, ocr::ocrjob::ocr_remove_items, ocr::ocrjob::ocr_stop, ocr::ocrjob::ocr_prep_preview, ocr::ocrjob::ocr_paddle_models, ocr::ocrjob::ocr_db_delete, ocr::ocrjob::ocr_image_out, ocr::ocrmanual::ocr_db_new, ocr::ocrmanual::ocr_db_rename, ocr::ocrmanual::ocr_db_chars, ocr::ocrmanual::ocr_db_char_update, ocr::ocrmanual::ocr_db_char_delete, ocr::ocrmanual::ocr_train, ocr::ocrmanual::ocr_train_cancel, ocr::ocrmanual::ocr_train_preview, ocr::ocrmanual::ocr_db_optimize, ocr::ocrexport::ocr_export_formats, ocr::ocrexport::ocr_export_preview, ocr::ocrexport::ocr_export, ocr::ocrexport::ocr_export_doc, ocr::ocrexport::ocr_save_html, ocr::tesseract::ocr_tess_langs, ocr::tesseract::ocr_tess_download, ocr::tesseract::ocr_tess_cancel, ocr::paddle_dl::ocr_paddle_langs, ocr::paddle_dl::ocr_paddle_download, ocr::paddle_dl::ocr_paddle_cancel,
        subtitle::subdoc::subdoc_open, subtitle::subdoc::newdoc::subdoc_new, subtitle::subdoc::subdoc_stamp, subtitle::subdoc::subdoc_save, subtitle::subdoc::subdoc_convert, subtitle::subdoc::subdoc_free_name, subtitle::subdoc::subdoc_render, subtitle::subdoc::subdoc_parse_text, subtitle::subdoc::subdoc_temp, subtitle::subshot::sub_overlay, subtitle::subshot::vid_snapshot, video::vidframes::vid_colorspace,
        subtitle::subdoc::subdoc_set_dirty, subtitle::subdoc::subdoc_autosave, subtitle::subdoc::subdoc_autosaves, subtitle::subdoc::subdoc_open_autosave, subtitle::fonts::font_families,
        video::vidframes::vid_table, video::vidframes::vid_table_stop, video::vidframes::vid_frames, video::vidframes::vid_scenes, video::vidframes::vid_scenes_stop, video::vidframes::vid_keys_load, video::vidframes::vid_keys_save, video::vidplay::vid_play, video::vidplay::vid_play_stop, video::mpvplay::mpv_play, video::mpvplay::mpv_state, video::mpvplay::mpv_rect, video::mpvplay::mpv_holes, video::mpvplay::mpv_sub, video::mpvplay::mpv_volume, video::mpvplay::mpv_stop, video::mpvtools::mpv_available, video::mpvplay::mpv_dev_props, video::mpvtools::mpv_dev_shot,
        grab::thumbs::grab_thumbs, grab::thumbs::grab_thumbs_stop, grab::thumbs::grab_peek, grab::trick::trick_start, grab::trick::trick_drop, grab::full::grab_full, grab::full::grab_full_stop, grab::full::grab_clean, grab::save::grab_save, grab::grab_saved, grab::grab_dir, grab::set_frame_like, grab::names::grab_clash, grab::space::grab_space, grab::hdr::grab_color, grab::sheet::grab_sheet_frames, grab::sheet::grab_sheet_save,
        video::mpvwatch::mpv_watch_open, video::mpvwatch::mpv_watch_tracks, video::mpvwatch::mpv_watch_track, video::mpvwatch::mpv_watch_sub_add, video::mpvwatch::mpv_watch_pause, video::mpvwatch::mpv_watch_speed, video::mpvwatch::mpv_watch_seek, video::mpvwatch::mpv_watch_step, video::mpvwatch::mpv_still,
        subtitle::subaudio::sub_pcm, subtitle::subaudio::sub_audio_save, subtitle::subaudio::sub_peaks, subtitle::pgs::pgs_export, subtitle::pgs::pgs_cancel, subtitle::pgs::pgs_preview, subtitle::pgs::pgs_engines, subtitle::pgs::pgs_estimate, subtitle::imgconv::imgsub_convert, subtitle::imgconv::imgsub_cancel, subtitle::imgconv::imgsub_tools, subtitle::imgconv::imgsub_preview,
        cover::pairs::pair_set, cover::pairs::pair_check, cover::pairs::pair_play,
        cover::link::rows::link_state, cover::link::link_titles, cover::link::link_is_dir, cover::link::rows::link_images, cover::link::rows::link_add_images, cover::link::rows::link_remove_images, cover::link::rows::link_auto, cover::link::rows::link_pair, cover::link::rows::link_undo, cover::link::rows::link_row_update, cover::link::rows::link_set_crop, cover::link::commands::link_confirm, cover::link::commands::link_cancel, cover::link::commands::link_resolve, cover::link::commands::link_unsave, cover::link::commands::link_remove, cover::link::commands::link_open_row, cover::link::commands::link_cover_pick, cover::link::commands::link_migrate,
        audio::convert::convert_probe, audio::convert::convert_size_probe, audio::convert::convert_cover, audio::convert::convert_expand, audio::convert::convert_one, audio::convert::convert_cancel,
        media::fileinfo::media_info, media::mkvtree::mkv_tree, media::fileinfo::audio_codec_detail, media::encinfo::audio_encoder_info, media::encinfo::flac_verify, media::fileinfo::hash_file, media::fileinfo::hash_cancel, media::fileinfo::hash_running, media::fileinfo::hash_compare, media::fileinfo::hash_save, app::winutil::clipboard_text,
        media::extract::extract_start, media::extract::extract_info, media::extract::extract_cancel, media::extract::extract_running, media::extract::extract_default_folder,
        media::check::check_start, media::check::check_cancel, media::check::check_running, media::check::play_at, media::players::list_players,
        audio::audiograph::graph_info, audio::audiograph::graph_exist, audio::audiograph::graph_overview, audio::audiograph::graph_window, audio::audiograph::play::graph_pcm, audio::audiograph::graph_psd, audio::audiograph::graph_cancel, audio::audiograph::graph_save, audio::graphimg::graph_save_image,
        audio::audiograph::graph_cache_info, audio::audiograph::graph_cache_clear, audio::audiograph::graph_dev_forget,
        app::javmeta::jav_parse_code, app::javmeta::jav_meta_list, app::javmeta::jav_meta_save, app::javmeta::jav_meta_remove, app::javmeta::jav_nfo_import, app::javmeta::jav_nfo_export,
        app::javmeta::fetch::jav_fetch_one, app::javmeta::fetch_files::jav_download_cover, app::javmeta::fetch_files::jav_download_cover_to, app::javmeta::fetch_files::jav_save_actress_photo, app::javmeta::actress_photos::jav_actress_photo_list, app::javmeta::actress_photos::jav_actress_photo_fetch, app::javmeta::actress_photos::jav_actress_photo_remove, app::javmeta::actress_photos::jav_actress_photo_pending, app::javmeta::actress_profile_cmd::jav_actress_profiles, app::javmeta::site_health::jav_site_health_get, app::javmeta::site_health::jav_site_health_run, app::javmeta::actress_profile_cmd::jav_actress_profile_read, app::javmeta::actress_profile_cmd::jav_actress_profile_match, app::javmeta::actress_profile_cmd::jav_actress_profile_save, app::javmeta::actress_profile_bulk::jav_actress_profile_step, app::javmeta::actress_profile_bulk::jav_web_scan_fx, app::javmeta::actress_rename::jav_actress_set_main, app::javmeta::actress_rename::jav_actress_profile_remove, app::javmeta::names_order::jav_actress_set_order, app::javmeta::fetch_cache::jav_cache_clear, app::javmeta::fetch_cache::jav_cache_info, app::javmeta::latest::jav_latest, app::javmeta::latest::jav_latest_thumb, app::javmeta::rename_history::jav_rename_undo, app::javmeta::rename_history::jav_rename_history, app::javmeta::rename_history::jav_rename_open_log, app::javmeta::rename_history::jav_rename_undo_count, app::javmeta::prefix::jav_prefix_list, app::javmeta::prefix::jav_prefix_learn_folder, app::javmeta::covers::jav_cover_prepare, app::javmeta::covers::jav_cover_list, app::javmeta::covers::jav_cover_update, app::javmeta::covers::jav_cover_link, app::javmeta::covers::jav_cover_export_png, app::javmeta::covers_learn::jav_crop_learn_folder, app::javmeta::localcovers::jav_local_covers, media::imghash::image_compare,
        app::javmeta::webview::jav_web_open, app::javmeta::webview::jav_web_grab, app::javmeta::webview::jav_web_region_start, app::javmeta::webview::jav_web_region_poll, app::javmeta::webview::jav_web_close, app::javmeta::webview::jav_web_clear_profile,
        app::javmeta::rename::jav_rename_preview, app::javmeta::rename::jav_rename_apply,
        app::javmeta::browser::jav_browser_state, app::javmeta::browser::jav_browser_go, app::javmeta::browser::jav_browser_back, app::javmeta::browser::jav_browser_forward, app::javmeta::browser::jav_browser_reload, app::javmeta::browser::jav_browser_new_tab, app::javmeta::browser::jav_browser_switch, app::javmeta::browser::jav_browser_close_tab, app::javmeta::browser_block::jav_browser_allow_blocked, app::javmeta::browser_block::jav_browser_dismiss_blocked, app::javmeta::browser_block::jav_browser_open_external, app::javmeta::webcookie::jav_web_cookie_sites,
    ]);
    #[cfg(not(debug_assertions))]
    let handler = typed(tauri::generate_handler![
        app::actlog::actlog_info, app::actlog::actlog_open_dir, app::actlog_view::actlog_days, app::actlog_view::actlog_read, app::actlog_view::actlog_open_file, app::actlog_view::actlog_ui,
        app::tools::check_tools, app::tools::check_icaros, app::tools::open_icaros_page, app::store::get_settings, app::store::set_settings, app::drives::drive_space, app::drives::drive_open, app::drives::folder_open, app::drives::drive_free, media::chapters::chapters_read,
        app::jobs::running_jobs, app::jobs::force_close,
        app::library::get_library, app::library::scan_library, app::library::open::play_movie, app::library::open::play_movie_with, app::library::open::reveal_movie, app::library::set_rating,
        cover::rename::check_rename, cover::rename::rename_movie,
        cover::poster::poster_open, cover::poster::poster_view, cover::poster::poster_render, cover::poster::poster_clear, cover::poster::poster_restore, cover::poster::poster_folder_images,
        cover::poster::poster_inspect, cover::poster::poster_apply, cover::poster::poster_cancel, cover::poster::poster_check_name, cover::poster::poster_old_covers, cover::poster::poster_restore_old, cover::poster::poster_old_cover_stats, cover::poster::poster_old_cover_groups, cover::poster::poster_old_cover_trash, app::library::snapshots::library_snapshots,
        app::latest::thanks_open, app::latest::licenses_open, app::latest::licenses_read, app::latest::licenses_link, subtitle::thaiwrap::thai_wrap, subtitle::thaiwrap::thai_check, ocr::userdict::user_dict_list, ocr::userdict::user_dict_remove, ocr::userdict::user_dict_set, media::bitrate::bitrate_start, media::bitrate::bitrate_tracks, media::bitrate::bitrate_stop, merge::inspect::merge_inspect, merge::inspect::remux_fonts, merge::inspect::merge_add_file, merge::merge_apply, merge::merge_cancel, merge::merge_cover_preview, merge::merge_cover_drop, audio::encode::cmds::encode_preview, audio::encode::cmds::encoders_status, audio::encode::cmds::encoders_open_dir, audio::encode::cmds::encoders_user_dir, app::latest::encoders_latest, app::latest::encoders_open_page, app::latest::open_itunes_page, subtitle::fonts::font_info,
        audio::delay::delay_find, audio::delay::delay_view, audio::delay::delay_preview,
        subtitle::subs::movie_frame, subtitle::subs::sub_text, subtitle::subs::sub_frame, subtitle::subs::sub_wave, subtitle::subs::sub_images, subtitle::subs::sub_image_times, subtitle::subs::sub_images_cancel, ocr::ocrsrc::ocr_source, ocr::ocrsrc::ocr_source_pngs, subtitle::subs::ocr_vobsub_recolor, subtitle::subs::ocr_vobsub_preview, ocr::ocrjob::ocr_read, ocr::ocrjob::ocr_teach, ocr::ocrjob::ocr_word, ocr::ocrjob::ocr_suggest, ocr::ocrjob::ocr_names, ocr::ocrjob::ocr_dbs, ocr::ocrjob::ocr_history, ocr::ocrjob::ocr_history_update, ocr::ocrjob::ocr_history_delete, ocr::ocrjob::ocr_inspect, ocr::ocrjob::ocr_inspect_update, ocr::ocrjob::ocr_inspect_delete, ocr::ocrjob::ocr_inspect_draw, ocr::ocrjob::ocr_inspect_teach, ocr::ocrjob::ocr_inspect_reload, ocr::ocrjob::ocr_remove_items, ocr::ocrjob::ocr_stop, ocr::ocrjob::ocr_prep_preview, ocr::ocrjob::ocr_paddle_models, ocr::ocrjob::ocr_db_delete, ocr::ocrjob::ocr_image_out, ocr::ocrmanual::ocr_db_new, ocr::ocrmanual::ocr_db_rename, ocr::ocrmanual::ocr_db_chars, ocr::ocrmanual::ocr_db_char_update, ocr::ocrmanual::ocr_db_char_delete, ocr::ocrmanual::ocr_train, ocr::ocrmanual::ocr_train_cancel, ocr::ocrmanual::ocr_train_preview, ocr::ocrmanual::ocr_db_optimize, ocr::ocrexport::ocr_export_formats, ocr::ocrexport::ocr_export_preview, ocr::ocrexport::ocr_export, ocr::ocrexport::ocr_export_doc, ocr::ocrexport::ocr_save_html, ocr::tesseract::ocr_tess_langs, ocr::tesseract::ocr_tess_download, ocr::tesseract::ocr_tess_cancel, ocr::paddle_dl::ocr_paddle_langs, ocr::paddle_dl::ocr_paddle_download, ocr::paddle_dl::ocr_paddle_cancel,
        subtitle::subdoc::subdoc_open, subtitle::subdoc::newdoc::subdoc_new, subtitle::subdoc::subdoc_stamp, subtitle::subdoc::subdoc_save, subtitle::subdoc::subdoc_convert, subtitle::subdoc::subdoc_free_name, subtitle::subdoc::subdoc_render, subtitle::subdoc::subdoc_parse_text, subtitle::subdoc::subdoc_temp, subtitle::subshot::sub_overlay, subtitle::subshot::vid_snapshot, video::vidframes::vid_colorspace,
        subtitle::subdoc::subdoc_set_dirty, subtitle::subdoc::subdoc_autosave, subtitle::subdoc::subdoc_autosaves, subtitle::subdoc::subdoc_open_autosave, subtitle::fonts::font_families,
        video::vidframes::vid_table, video::vidframes::vid_table_stop, video::vidframes::vid_frames, video::vidframes::vid_scenes, video::vidframes::vid_scenes_stop, video::vidframes::vid_keys_load, video::vidframes::vid_keys_save, video::vidplay::vid_play, video::vidplay::vid_play_stop, video::mpvplay::mpv_play, video::mpvplay::mpv_state, video::mpvplay::mpv_rect, video::mpvplay::mpv_holes, video::mpvplay::mpv_sub, video::mpvplay::mpv_volume, video::mpvplay::mpv_stop, video::mpvtools::mpv_available, video::mpvplay::mpv_dev_props, video::mpvtools::mpv_dev_shot,
        grab::thumbs::grab_thumbs, grab::thumbs::grab_thumbs_stop, grab::thumbs::grab_peek, grab::trick::trick_start, grab::trick::trick_drop, grab::full::grab_full, grab::full::grab_full_stop, grab::full::grab_clean, grab::save::grab_save, grab::grab_saved, grab::grab_dir, grab::set_frame_like, grab::names::grab_clash, grab::space::grab_space, grab::hdr::grab_color, grab::sheet::grab_sheet_frames, grab::sheet::grab_sheet_save,
        video::mpvwatch::mpv_watch_open, video::mpvwatch::mpv_watch_tracks, video::mpvwatch::mpv_watch_track, video::mpvwatch::mpv_watch_sub_add, video::mpvwatch::mpv_watch_pause, video::mpvwatch::mpv_watch_speed, video::mpvwatch::mpv_watch_seek, video::mpvwatch::mpv_watch_step, video::mpvwatch::mpv_still,
        subtitle::subaudio::sub_pcm, subtitle::subaudio::sub_audio_save, subtitle::subaudio::sub_peaks, subtitle::pgs::pgs_export, subtitle::pgs::pgs_cancel, subtitle::pgs::pgs_preview, subtitle::pgs::pgs_engines, subtitle::pgs::pgs_estimate, subtitle::imgconv::imgsub_convert, subtitle::imgconv::imgsub_cancel, subtitle::imgconv::imgsub_tools, subtitle::imgconv::imgsub_preview,
        cover::pairs::pair_set, cover::pairs::pair_check, cover::pairs::pair_play,
        cover::link::rows::link_state, cover::link::link_titles, cover::link::link_is_dir, cover::link::rows::link_images, cover::link::rows::link_add_images, cover::link::rows::link_remove_images, cover::link::rows::link_auto, cover::link::rows::link_pair, cover::link::rows::link_undo, cover::link::rows::link_row_update, cover::link::rows::link_set_crop, cover::link::commands::link_confirm, cover::link::commands::link_cancel, cover::link::commands::link_resolve, cover::link::commands::link_unsave, cover::link::commands::link_remove, cover::link::commands::link_open_row, cover::link::commands::link_cover_pick, cover::link::commands::link_migrate,
        audio::convert::convert_probe, audio::convert::convert_size_probe, audio::convert::convert_cover, audio::convert::convert_expand, audio::convert::convert_one, audio::convert::convert_cancel,
        media::fileinfo::media_info, media::mkvtree::mkv_tree, media::fileinfo::audio_codec_detail, media::encinfo::audio_encoder_info, media::encinfo::flac_verify, media::fileinfo::hash_file, media::fileinfo::hash_cancel, media::fileinfo::hash_running, media::fileinfo::hash_compare, media::fileinfo::hash_save, app::winutil::clipboard_text,
        media::extract::extract_start, media::extract::extract_info, media::extract::extract_cancel, media::extract::extract_running, media::extract::extract_default_folder,
        media::check::check_start, media::check::check_cancel, media::check::check_running, media::check::play_at, media::players::list_players,
        audio::audiograph::graph_info, audio::audiograph::graph_exist, audio::audiograph::graph_overview, audio::audiograph::graph_window, audio::audiograph::play::graph_pcm, audio::audiograph::graph_psd, audio::audiograph::graph_cancel, audio::audiograph::graph_save, audio::graphimg::graph_save_image,
        audio::audiograph::graph_cache_info, audio::audiograph::graph_cache_clear,
        app::javmeta::jav_parse_code, app::javmeta::jav_meta_list, app::javmeta::jav_meta_save, app::javmeta::jav_meta_remove, app::javmeta::jav_nfo_import, app::javmeta::jav_nfo_export,
        app::javmeta::fetch::jav_fetch_one, app::javmeta::fetch_files::jav_download_cover, app::javmeta::fetch_files::jav_download_cover_to, app::javmeta::fetch_files::jav_save_actress_photo, app::javmeta::actress_photos::jav_actress_photo_list, app::javmeta::actress_photos::jav_actress_photo_fetch, app::javmeta::actress_photos::jav_actress_photo_remove, app::javmeta::actress_photos::jav_actress_photo_pending, app::javmeta::actress_profile_cmd::jav_actress_profiles, app::javmeta::site_health::jav_site_health_get, app::javmeta::site_health::jav_site_health_run, app::javmeta::actress_profile_cmd::jav_actress_profile_read, app::javmeta::actress_profile_cmd::jav_actress_profile_match, app::javmeta::actress_profile_cmd::jav_actress_profile_save, app::javmeta::actress_profile_bulk::jav_actress_profile_step, app::javmeta::actress_profile_bulk::jav_web_scan_fx, app::javmeta::actress_rename::jav_actress_set_main, app::javmeta::actress_rename::jav_actress_profile_remove, app::javmeta::names_order::jav_actress_set_order, app::javmeta::fetch_cache::jav_cache_clear, app::javmeta::fetch_cache::jav_cache_info, app::javmeta::latest::jav_latest, app::javmeta::latest::jav_latest_thumb, app::javmeta::rename_history::jav_rename_undo, app::javmeta::rename_history::jav_rename_history, app::javmeta::rename_history::jav_rename_open_log, app::javmeta::rename_history::jav_rename_undo_count, app::javmeta::prefix::jav_prefix_list, app::javmeta::prefix::jav_prefix_learn_folder, app::javmeta::covers::jav_cover_prepare, app::javmeta::covers::jav_cover_list, app::javmeta::covers::jav_cover_update, app::javmeta::covers::jav_cover_link, app::javmeta::covers::jav_cover_export_png, app::javmeta::covers_learn::jav_crop_learn_folder, app::javmeta::localcovers::jav_local_covers, media::imghash::image_compare,
        app::javmeta::webview::jav_web_open, app::javmeta::webview::jav_web_grab, app::javmeta::webview::jav_web_region_start, app::javmeta::webview::jav_web_region_poll, app::javmeta::webview::jav_web_close, app::javmeta::webview::jav_web_clear_profile,
        app::javmeta::rename::jav_rename_preview, app::javmeta::rename::jav_rename_apply,
        app::javmeta::browser::jav_browser_state, app::javmeta::browser::jav_browser_go, app::javmeta::browser::jav_browser_back, app::javmeta::browser::jav_browser_forward, app::javmeta::browser::jav_browser_reload, app::javmeta::browser::jav_browser_new_tab, app::javmeta::browser::jav_browser_switch, app::javmeta::browser::jav_browser_close_tab, app::javmeta::browser_block::jav_browser_allow_blocked, app::javmeta::browser_block::jav_browser_dismiss_blocked, app::javmeta::browser_block::jav_browser_open_external, app::javmeta::webcookie::jav_web_cookie_sites,
    ]);
    let builder = builder.invoke_handler(move |invoke| {
        app::actlog::invoke(invoke.message.command(), invoke.message.payload());
        handler(invoke)
    });

    #[allow(clippy::expect_used, reason = "สร้างหน้าต่างโปรแกรมไม่ได้ ไม่มีอะไรให้ทำต่อ ล้มพร้อมข้อความดีกว่าเงียบ (ราวกั้น BUGS ข้อ 195.4)")]
    builder
        .build(tauri::generate_context!())
        .expect("เปิดโปรแกรม Medikammer ไม่สำเร็จ")
        // กันปิดตอนมีงาน ทางที่ 2 โปรแกรมกำลังจะออก (หน้าต่างสุดท้ายหายไปด้วยทางอื่น) · ผลตรวจขั้น 0 โค้ดข้อ 6
        // ทางนี้ไม่กันเรื่องคู่รูปปก หน้าต่างหายไปแล้วถามไม่ได้ โปรแกรมจะค้างโดยไม่มีหน้าต่าง · คู่ที่รอจดลงไฟล์ไว้แล้ว ไม่หาย
        .run(|app, event| {
            if let RunEvent::ExitRequested { api, .. } = event {
                let jobs = app.state::<Arc<Jobs>>();
                if !jobs.may_close() {
                    api.prevent_exit();
                    let _ = app.emit("close-blocked", jobs.count());
                }
            }
        });
}
