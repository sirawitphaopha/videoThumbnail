//! ที่เก็บการตั้งค่าของโปรแกรม settings.json ในโฟลเดอร์ข้อมูลของโปรแกรม
//! เขียนแบบปลอดภัย (สกิล data-integrity · TECH-REVIEW ข้อ 12)
//!   ① เขียนลงไฟล์ชั่วคราวก่อน แล้วสั่งให้ลงดิสก์จริง
//!   ② เก็บไฟล์เดิมไว้เป็น .bak
//!   ③ เปลี่ยนชื่อไฟล์ชั่วคราวเป็นไฟล์จริง
//! เปิดโปรแกรมแล้วไฟล์เสีย อ่านจาก .bak แทน · .bak ก็เสีย ใช้ค่าตั้งต้น แล้วบอกหน้าจอว่าใช้ตัวไหน
//! ค่าที่บันทึกเป็นรหัสภาษาอังกฤษ ไม่ใช่ข้อความที่โชว์บนจอ (data-integrity ข้อ ③)
#![allow(clippy::unwrap_used, reason = "ของเดิมก่อนตั้งราวกั้น เก็บทีละไฟล์ จำนวนต่อไฟล์ห้ามเพิ่ม scripts/check-rust-guard.mjs BUGS ข้อ 195.4")]

use crate::app::lock::LockExt;
use std::path::PathBuf;
use std::sync::Mutex;

use serde::{Deserialize, Serialize};
use serde_json::Value;
use tauri::{AppHandle, Manager, State};

/// รหัสโทนสีที่ยอมรับ ต้องตรงกับรายการ TONES ใน src/lib/tones.ts ทุกตัว (เทส tone_ids_match_screen ตรวจให้)
/// BUGS ข้อ 203.71 เดิมรายชื่อนี้มีห้าโทน ไม่มีเทลกับฟ้าน้ำทะเลที่เพิ่มฝั่งหน้าจอ 28 พ.ย. 2569 กดสองโทนนี้แล้วค่าตั้งกลับเป็นโรสควอตซ์
pub(crate) const TONE_IDS: &[&str] = &["quartz", "wine", "night", "sage", "mauve", "teal", "ocean"];

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(default, rename_all = "camelCase")]
pub struct Settings {
    // การ์ดโฟลเดอร์หนัง
    pub folders: Vec<String>,
    pub rescan_on_start: bool,
    /// เฝ้าโฟลเดอร์หนัง มีหนังใหม่ ย้าย หรือลบ อ่านโฟลเดอร์เอง (BUGS ข้อ 312.1 · ค่าตั้งต้นเปิด แคลร์ตั้ง)
    pub watch_folders: bool,
    // การ์ดใส่โปสเตอร์
    pub check_source_before: bool,
    pub check_output_after: bool,
    /// "mkv" | "mp4"
    pub output_format: String,
    /// "keep" = ย้ายไปโฟลเดอร์ไฟล์เดิม · "trash" = ลงถังขยะหลังตรวจผ่าน
    pub original_after: String,
    /// ว่าง = โฟลเดอร์ ไฟล์เดิม ข้างไฟล์หนังแต่ละเรื่อง
    pub originals_folder: String,
    /// "jpg" | "png"
    pub poster_format: String,
    pub jpg_quality: u8,
    pub shrink_large_posters: bool,
    // การ์ดตรวจไฟล์
    /// "quick" | "full"
    pub default_check: String,
    pub quick_check_on_start: bool,
    /// 0 = ไม่ต้องเตือน · 7 · 30 · 90
    pub recheck_reminder_days: u32,
    // การ์ดชั้นวาง
    /// "s" | "m" | "l"
    pub cover_size: String,
    pub show_names: bool,
    pub show_dots: bool,
    /// เรื่องที่ยังไม่มีปก แสดงภาพสุ่มจากหนังแทนแถบทะแยง · ค่าตั้งต้นปิด (แคลร์ตั้ง)
    pub show_frames: bool,
    /// หน้ากราฟเสียง ซูมเหมือนกันทุกกราฟ · ปิด = ซูมเฉพาะกราฟที่ดูอยู่
    pub graph_zoom_all: bool,
    /// รูปกราฟที่บันทึก ขนาด ชนิด bit DPI
    pub graph_img: crate::audio::graphimg::GraphImg,
    /// ภาพเฟรมที่บันทึกจากหน้าเฟรม ชนิด คุณภาพ ที่เก็บ (BUGS ข้อ 170 · grab/mod.rs)
    pub frame_img: crate::grab::FrameImg,
    // การ์ดเปิดเล่นหนัง · ว่าง = โปรแกรมเลือกเอง MPC-HC ก่อน (players.rs) · "system" = โปรแกรมหลักของ Windows · นอกนั้นคือที่อยู่โปรแกรม
    pub player_path: String,
    /// โปรแกรมเล่นที่พี่กันเพิ่มเอง
    pub players: Vec<String>,
    // ค่าหน้าตาที่จำไว้
    pub sidebar_collapsed: bool,
    /// "grid" | "table"
    pub view_mode: String,
    /// รหัสการเรียง เช่น "name-asc"
    pub sort: String,
    /// "tall" ดูปกตั้ง | "wide" ดูปกนอน · เรื่องที่มีปกแบบเดียวขึ้นแบบนั้นเสมอ
    pub cover_orient: String,
    /// เก็บรูปที่จับคู่ไว้ที่ไหน "beside" คัดลอกไปข้างไฟล์หนัง (ค่าตั้งต้น พี่กันเคาะ) | "app" สำเนาในโปรแกรม | "link" จับคู่อย่างเดียว
    pub link_store: String,
    /// แบบที่ติ๊กไว้ เลือกได้หลายแบบพร้อมกัน (พี่กันสั่ง 8 พ.ย. 2569) · link_store คือแบบหลักที่คิดจากค่านี้ ข้างไฟล์หนังก่อน แล้วในโปรแกรม แล้วจับคู่อย่างเดียว
    pub link_stores: Vec<String>,
    /// โทนสีทั้งโปรแกรม รายชื่ออยู่ src/lib/tones.ts
    pub tone: String,
    /// กระดานจับคู่ แผงรูปกับแผงหนัง "list" รายการ | "only" แค่รูป (พี่กันสั่ง *"เเละเราขอเปลี่ยนมุมมองเป็นทั้งเเบบที่เธอมีตอนนี้ กับเเสดงเเค่รุป"*)
    pub link_board_images: String,
    pub link_board_movies: String,
    /// บันทึกไฟล์ .sha256 ถามที่บันทึกทุกครั้ง · ปิด = บันทึกข้างไฟล์หนังทันที (BUGS ข้อ 30 พี่กันเคาะ "ตั้งค่าได้ว่าถามหรือบันทึกข้างไฟล์" · ค่าตั้งต้นถาม แคลร์ตั้ง)
    pub hash_save_ask: bool,
    /// ปิดโปรแกรมตอนขยายเต็มจออยู่ เปิดครั้งหน้าขยายเต็มจอเลย (BUGS ข้อ 89 พี่กันแทรก 13 พ.ย. 2569 "จำค่าหน้าต่างหน่อย เเบบตอนขยายจอเเล้วปิด ถ้าเปิดมาเเล้วมันก็จะขยายจอเลย")
    pub window_maximized: bool,
    /// ล็อกหน้าต่างไม่ให้ย่อเล็กกว่า 1,280 × 800 · ปิด = ย่อได้ถึง 1,024 × 640 ตาม tauri.conf.json (BUGS ข้อ 322 พี่กันสั่ง "fix เอาไว้เลย ย่อเล็กกว่านี้ไม่ได้ เเละเอาปุ่มตั้งค่าไว้ที่ตั้งค่าด้วย เปิดปิดได้")
    pub window_min_lock: bool,
    /// ตัวเล่นหนังในหน้าแก้ซับ "mpv" ฝัง libmpv แบบ Subtitle Edit (ค่าตั้งต้น) | "aegisub" อ่านภาพทีละเฟรมเดินตามเสียงแบบ Aegisub
    /// (BUGS ข้อ 111 พี่กันสั่ง 14 พ.ย. 2569 "ทำตอนนี้เลย เเต่ระบบเล่นของ aegi ที่ทำมาไม่ลบ เเต่เอาไว้เปิดตอนตั้งค่าได้")
    pub sub_player: String,
    /// รูปแบบชื่อไฟล์แทร็กที่แยกออกจากหนัง แบบ gMKVExtractGUI (BUGS ข้อ 130) · ตัวแทน {Filename} {Type} {Number} {Language} {Delay} {TrackName}
    pub extract_pattern: String,
    /// คีย์ลัดที่ตั้งเอง รหัสคำสั่งในทะเบียน src/lib/keymap.ts ไปเป็นรายการคีย์ เช่น "Ctrl+Shift+KeyS" · คำสั่งที่ไม่มีในนี้ใช้คีย์ตั้งต้น
    /// รายการว่างคือไม่ใช้คีย์ใดเลย (BUGS ข้อ 162.3 พี่กันสั่ง 28 พ.ย. 2569 "หน้าตั้งค่าที่เขียนคีย์ลัดทั้งหมด ในทุกฟังชั่น และสามารถปรับได้")
    pub hotkeys: std::collections::BTreeMap<String, Vec<String>>,
    /// โฟลเดอร์ของหน้าคลังหนังผู้ใหญ่ แยกจาก folders ของชั้นวางหนังปกติ (ROADMAP ข้อ 20.8)
    pub adult_folders: Vec<String>,
    /// อนุญาตออกเน็ตดึงข้อมูลหนังผู้ใหญ่ตามรหัส · ตั้งต้นปิดเพื่อคงหลักการออฟไลน์เป็นหลัก (ROADMAP ข้อ 20.7)
    pub jav_online_enabled: bool,
    /// ชื่อนักแสดงที่แสดงบนชั้นวาง "romaji" | "kanji" | "both"
    pub jav_name_mode: String,
    /// ตัวสะกดชื่อนักแสดงอักษรโรมัน "hepburn" (Shiori ตั้งต้น) | "kunrei" (Siori) · พี่กันเคาะเฮปเบิร์นเป็นหลัก (BUGS ข้อ 520)
    pub jav_romaji_style: String,
    /// คู่ชื่อนักแสดงที่สลับนามสกุลกับชื่อต้นซึ่งผู้ใช้สั่งไม่ให้รวม (กุญแจคำเรียงตัวอักษร · BUGS ข้อ 518)
    pub jav_alias_no_merge: Vec<String>,
    /// DMM / FANZA Affiliate API v3 (ไม่บังคับ)
    pub jav_dmm_api_id: String,
    pub jav_dmm_aff_id: String,
    /// Proxy สำหรับดึงข้อมูลหนัง (ไม่บังคับ)
    pub jav_proxy: String,
    /// แพตเทิร์นตั้งชื่อไฟล์ตามรหัสตั้งต้น
    pub jav_rename_pattern: String,
    /// รายชื่อนักแสดงที่กดหัวใจไว้ในคลังหนังผู้ใหญ่
    pub jav_fav_actresses: Vec<String>,
    /// รูปนักแสดงที่ผู้ใช้เลือกเอง (ชื่อนักแสดง -> ที่อยู่ไฟล์รูป)
    pub jav_actress_photos: std::collections::BTreeMap<String, String>,
    /// ชื่ออื่นของนักแสดงที่ตั้งเอง (ชื่อหลัก -> ชื่ออื่น) คนเดียวหลายชื่อรวมเป็นการ์ดเดียว (BUGS ข้อ 395 · src/lib/actressAlias.ts)
    pub jav_actress_aliases: std::collections::BTreeMap<String, Vec<String>>,
    /// ป้ายคลังของแต่ละเรื่อง (รหัสเรื่อง -> "adult" หรือ "regular") ชนะโฟลเดอร์ · คลิกขวาย้ายเรื่องระหว่างชั้นวางปกติกับคลังหนังผู้ใหญ่ ไม่ย้ายไฟล์
    /// (BUGS ข้อ 365.5 พี่กันเลือกติดป้าย ไม่ย้ายไฟล์) · รหัสเรื่องคือรหัสไฟล์ของ Windows ไม่เปลี่ยนตอนเปลี่ยนชื่อ
    pub jav_scope_override: std::collections::BTreeMap<String, String>,
    /// โฟลเดอร์รูปปกที่โหลดไว้เอง เช่นโฟลเดอร์ดาวน์โหลด ระบบจับรูปตามรหัสในชื่อไฟล์มาเป็นตัวเลือกเทียบ (BUGS ข้อ 411)
    pub jav_cover_folders: Vec<String>,
    /// เว็บที่ใช้ก่อนของแต่ละช่องข้อมูล (ช่อง -> เว็บ เช่น actresses -> JavLibrary) ช่องที่ไม่ได้ตั้งใช้เว็บแรกที่มีค่า
    /// (AUDIT-2026-12-12 ข้อ 72 · BUGS ข้อ 464.3 · app/javmeta/merge.rs)
    pub jav_field_priority: std::collections::BTreeMap<String, String>,
    /// ดึงเว็บถัดไปมาเติมเมื่อนักแสดง ปก แนว วันออก หรือค่ายยังว่าง · ปิดคือเว็บแรกที่ได้จบเลยแบบเดิม
    pub jav_fill_missing: bool,
    /// ส่งออก .nfo แล้วโหลดรูปนักแสดงลงโฟลเดอร์ .actors ข้างหนังแบบ Javinizer · ไม่ทับรูปเดิม (BUGS ข้อ 471.2 · app/javmeta/actors.rs)
    pub jav_actor_thumbs: bool,
    /// หาปกความละเอียดสูงจาก XCITY กับ av-channel แทนปก FANZA กว้าง 800 จุด (BUGS ข้อ 475.4 · app/javmeta/fetch_hires.rs)
    pub jav_hires_covers: bool,
    /// ดึงครบทุกเว็บเพื่อเก็บปกของทุกเว็บไว้ให้เลือกในหน้าตรวจทานปก ช้าลงแต่ได้ตัวเลือกครบ (BUGS ข้อ 476.5) · ปิดคือหยุดเมื่อช่องหลักครบแบบเดิม
    pub jav_cover_collect: bool,
    /// เว็บที่ไม่เอาปก ทั้งปกหลักและตัวเลือก ชื่อตรงกับ merge::SITES กับ XCITY av-channel (BUGS ข้อ 476.5)
    pub jav_cover_skip: Vec<String>,
    /// ปกเดิมที่เก็บไว้ตอนเปลี่ยนปกใน MKV เรื่องละกี่รูป 1 ถึง 50 ตั้งต้น 10 (BUGS ข้อ 484.4 485.1)
    pub old_cover_keep: u32,
    /// ตรวจละเอียดใส่ -err_detect crccheck+bitstream ตั้งต้นเปิด (BUGS ข้อ 482.8 485.3)
    pub check_crc: bool,
    /// ตรวจโครง MKV แบบ mkvalidator ทั้งตรวจแบบเร็วและละเอียด ตั้งต้นเปิด (BUGS ข้อ 482.12 485.3)
    pub check_mkv_structure: bool,
    /// สำเนาคลังหนัง เก็บทุกสำเนากี่ชั่วโมง กับเก็บวันละไฟล์กี่วัน ตั้งต้น 48 กับ 30 (BUGS ข้อ 487.2)
    pub snapshot_hours: u32,
    pub snapshot_days: u32,
}

impl Default for Settings {
    /// ค่าตั้งต้นตามหน้าตั้งค่าในต้นแบบ (docs/MOCKUP-SPEC.md ข้อ 9)
    fn default() -> Self {
        Self {
            folders: vec![],
            rescan_on_start: true,
            watch_folders: true,
            check_source_before: true,
            check_output_after: true,
            output_format: "mkv".into(),
            original_after: "keep".into(),
            originals_folder: String::new(),
            poster_format: "jpg".into(),
            jpg_quality: 90,
            shrink_large_posters: true,
            default_check: "quick".into(),
            quick_check_on_start: false,
            recheck_reminder_days: 30,
            cover_size: "m".into(),
            show_names: true,
            show_dots: true,
            show_frames: false,
            graph_zoom_all: false,
            graph_img: Default::default(),
            frame_img: Default::default(),
            player_path: String::new(),
            players: vec![],
            sidebar_collapsed: false,
            view_mode: "grid".into(),
            sort: "name-asc".into(),
            cover_orient: "tall".into(),
            link_store: "beside".into(),
            // ว่างไว้ ไฟล์ตั้งค่าเก่าจะได้คิดจาก link_store เดิม ไม่กลายเป็นข้างไฟล์หนังเอง
            link_stores: vec![],
            tone: "quartz".into(),
            link_board_images: "list".into(),
            link_board_movies: "list".into(),
            hash_save_ask: true,
            window_maximized: false,
            window_min_lock: true,
            sub_player: "mpv".into(),
            extract_pattern: crate::media::extract::DEFAULT_PATTERN.into(),
            hotkeys: Default::default(),
            adult_folders: vec![],
            jav_online_enabled: false,
            jav_name_mode: "romaji".into(),
            jav_romaji_style: "hepburn".into(),
            jav_alias_no_merge: vec![],
            jav_dmm_api_id: String::new(),
            jav_dmm_aff_id: String::new(),
            jav_proxy: String::new(),
            jav_rename_pattern: "{code} [{actress}] {title}".into(),
            jav_fav_actresses: vec![],
            jav_actress_photos: Default::default(),
            jav_actress_aliases: Default::default(),
            jav_scope_override: Default::default(),
            jav_cover_folders: vec![],
            jav_field_priority: Default::default(),
            jav_fill_missing: true,
            jav_actor_thumbs: true,
            jav_hires_covers: true,
            jav_cover_collect: true,
            jav_cover_skip: vec![],
            old_cover_keep: 10,
            check_crc: true,
            check_mkv_structure: true,
            snapshot_hours: 48,
            snapshot_days: 30,
        }
    }
}

impl Settings {
    /// ติ๊กทั้งข้างไฟล์หนังกับในโปรแกรม ได้สำเนาสองที่ · จับคู่อย่างเดียวติ๊กคู่กับแบบอื่นไม่เพิ่มไฟล์ โปรแกรมจำที่อยู่รูปต้นฉบับอยู่แล้วทุกแบบ
    pub fn normalize_link_stores(&mut self) {
        const STORES: [&str; 3] = ["beside", "app", "link"];
        self.link_stores.retain(|s| STORES.contains(&s.as_str()));
        if self.link_stores.is_empty() { self.link_stores = vec![self.link_store.clone()]; }
        if let Some(main) = STORES.iter().find(|s| self.link_stores.iter().any(|x| x == *s)) { self.link_store = main.to_string(); }
    }

    pub fn also_app(&self) -> bool {
        self.link_stores.iter().any(|x| x == "beside") && self.link_stores.iter().any(|x| x == "app")
    }

    /// ค่าที่อยู่นอกรายการที่รับ กลับเป็นค่าตั้งต้น ไม่ปล่อยค่ามั่วลงไฟล์
    fn sanitize(mut self) -> Self {
        let d = Settings::default();
        let pick = |v: &str, ok: &[&str], dflt: &str| if ok.contains(&v) { v.to_string() } else { dflt.to_string() };
        self.output_format = pick(&self.output_format, &["mkv", "mp4"], &d.output_format);
        self.original_after = pick(&self.original_after, &["keep", "trash"], &d.original_after);
        self.poster_format = pick(&self.poster_format, &["jpg", "png"], &d.poster_format);
        self.default_check = pick(&self.default_check, &["quick", "full"], &d.default_check);
        if !(1..=50).contains(&self.old_cover_keep) { self.old_cover_keep = d.old_cover_keep; }
        if !(1..=720).contains(&self.snapshot_hours) { self.snapshot_hours = d.snapshot_hours; }
        if !(1..=3650).contains(&self.snapshot_days) { self.snapshot_days = d.snapshot_days; }
        self.cover_size = pick(&self.cover_size, &["s", "m", "l"], &d.cover_size);
        self.view_mode = pick(&self.view_mode, &["grid", "table"], &d.view_mode);
        self.jav_name_mode = pick(&self.jav_name_mode, &["romaji", "kanji", "both"], &d.jav_name_mode);
        self.jav_romaji_style = pick(&self.jav_romaji_style, &["hepburn", "kunrei"], &d.jav_romaji_style);
        // คู่ชื่อที่สั่งแยก ตัดช่องว่าง ตัวเล็ก ไม่ซ้ำ (BUGS ข้อ 518)
        let mut seen = std::collections::BTreeSet::new();
        self.jav_alias_no_merge = self.jav_alias_no_merge.iter().map(|k| k.trim().to_lowercase()).filter(|k| !k.is_empty() && seen.insert(k.clone())).collect();
        // ป้ายคลังรับแค่สองค่า ค่าอื่นทิ้ง (เรื่องนั้นกลับไปแยกตามโฟลเดอร์)
        self.jav_scope_override.retain(|k, v| !k.trim().is_empty() && (v == "adult" || v == "regular"));
        // ช่องหรือเว็บที่ตัวดึงไม่รู้จักทิ้ง (AUDIT-2026-12-12 ข้อ 72)
        self.jav_field_priority = crate::app::javmeta::merge::clean_priority(&self.jav_field_priority);
        self.cover_orient = pick(&self.cover_orient, &["tall", "wide"], &d.cover_orient);
        self.link_store = pick(&self.link_store, &["beside", "app", "link"], &d.link_store);
        self.normalize_link_stores();
        self.tone = pick(&self.tone, TONE_IDS, &d.tone);
        self.link_board_images = pick(&self.link_board_images, &["list", "only"], &d.link_board_images);
        self.link_board_movies = pick(&self.link_board_movies, &["list", "only"], &d.link_board_movies);
        self.sub_player = pick(&self.sub_player, &["mpv", "aegisub"], &d.sub_player);
        if self.extract_pattern.trim().is_empty() || self.extract_pattern.chars().count() > 200 { self.extract_pattern = d.extract_pattern.clone(); }
        if !(50..=100).contains(&self.jpg_quality) { self.jpg_quality = d.jpg_quality; }
        if ![0, 7, 30, 90].contains(&self.recheck_reminder_days) { self.recheck_reminder_days = d.recheck_reminder_days; }
        // ค่ารูปกราฟกรองช่องต่อช่องเหมือนช่องอื่น ค่าผิดหลุดลงไฟล์แล้วบันทึกรูปกราฟพังทุกครั้ง (AUDIT ข้อ 130)
        // ช่วงตามที่หน้าตั้งค่ารับ กว้าง 0 คือตามจอ ไม่งั้น 320 ถึง 8192 · DPI 1 ถึง 9600 · คุณภาพ 1 ถึง 100
        let (g, gd) = (&mut self.graph_img, &d.graph_img);
        g.format = pick(&g.format, &["png", "jpg", "webp", "heic", "tiff"], &gd.format);
        g.subsampling = pick(&g.subsampling, &["444", "420"], &gd.subsampling);
        g.compress = pick(&g.compress, &["fast", "default", "best"], &gd.compress);
        g.dir_mode = pick(&g.dir_mode, &["beside", "folder"], &gd.dir_mode);
        if g.bits != 8 && g.bits != 16 { g.bits = gd.bits; }
        if g.width != 0 && !(320..=8192).contains(&g.width) { g.width = gd.width; }
        if !(1..=9600).contains(&g.dpi) { g.dpi = gd.dpi; }
        if !(1..=100).contains(&g.quality) { g.quality = gd.quality; }
        // โฟลเดอร์ซ้ำ เทียบทั้งรายการ ไม่สนตัวพิมพ์ และไม่สนเครื่องหมาย \ หรือ / ท้าย · D:\หนัง กับ D:\หนัง\ คือที่เดียวกัน เก็บตัวแรก (AUDIT ข้อ 130)
        // เดิม dedup_by ตัดเฉพาะตัวที่อยู่ติดกันและข้อความต้องเหมือนกันทุกตัว
        let mut seen = std::collections::HashSet::new();
        self.folders.retain(|f| !f.trim().is_empty() && seen.insert(folder_key(f)));
        self.hotkeys = clean_hotkeys(std::mem::take(&mut self.hotkeys));
        self.frame_img = std::mem::take(&mut self.frame_img).sanitized();
        self
    }
}

/// กรองคีย์ลัดที่ตั้งเอง ไม่ปล่อยค่ามั่วลงไฟล์ (BUGS ข้อ 162.3)
/// รหัสคำสั่งเป็นตัวเล็ก ตัวเลข จุด ขีด ยาวไม่เกิน 60 · ไม่เกิน 400 คำสั่ง · คำสั่งละไม่เกิน 4 คีย์ ไม่ซ้ำกัน
/// คีย์เป็นตัวกด Ctrl Shift Alt ตามลำดับนี้ คั่นด้วย + แล้วตามด้วยชื่อปุ่ม (KeyboardEvent.code) เช่น Ctrl+Shift+KeyS F3 Numpad5
pub fn clean_hotkeys(map: std::collections::BTreeMap<String, Vec<String>>) -> std::collections::BTreeMap<String, Vec<String>> {
    let id_ok = |id: &str| !id.is_empty() && id.len() <= 60 && id.chars().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '.' || c == '-');
    let key_ok = |k: &str| {
        let parts: Vec<&str> = k.split('+').collect();
        let Some((code, mods)) = parts.split_last() else { return false };
        let order = ["Ctrl", "Shift", "Alt"];
        let mut last = -1i32;
        for m in mods {
            let Some(i) = order.iter().position(|o| o == m) else { return false };
            if i as i32 <= last { return false; }
            last = i as i32;
        }
        !code.is_empty() && code.len() <= 24 && code.chars().all(|c| c.is_ascii_alphanumeric()) && !["Control", "Shift", "Alt", "Meta"].iter().any(|x| code.starts_with(x))
    };
    map.into_iter().filter(|(id, _)| id_ok(id)).take(400).map(|(id, keys)| {
        let mut seen = std::collections::HashSet::new();
        let keys: Vec<String> = keys.into_iter().filter(|k| key_ok(k) && seen.insert(k.clone())).take(4).collect();
        (id, keys)
    }).collect()
}

/// ตัวเทียบโฟลเดอร์ซ้ำ ตัดช่องว่างกับเครื่องหมายคั่นท้าย แล้วเป็นตัวพิมพ์เล็ก · ใช้เทียบอย่างเดียว ค่าที่เก็บยังเป็นแบบที่พี่กันเลือก (ราก D:\ ต้องคง \ ไว้)
pub fn folder_key(f: &str) -> String {
    f.trim().trim_end_matches(['\\', '/']).to_lowercase()
}

/// อ่านไฟล์แล้วได้ค่ามาจากไหน บอกหน้าจอให้รู้ว่าเกิดอะไรขึ้นตอนเปิด
#[derive(Clone, Copy, Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub enum LoadedFrom { File, Backup, Defaults, New, Partial }

pub struct SettingsStore {
    path: PathBuf,
    pub current: Mutex<Settings>,
    pub loaded_from: LoadedFrom,
    /// ชื่อช่องที่อ่านไม่ได้แล้วกลับเป็นค่าตั้งต้นเฉพาะช่องนั้น (ตอน loaded_from เป็น Partial) · ไว้จดบันทึกการใช้งานกับตัวเทส
    pub reset_fields: Vec<String>,
    /// ไฟล์ตั้งค่าเสียทั้งสองชุดแล้ว รายชื่อโฟลเดอร์หนังเอาคืนจากคลังหนังได้กี่โฟลเดอร์ (AUDIT ข้อ 129)
    pub recovered_folders: std::sync::atomic::AtomicUsize,
    /// บันทึกสำเร็จแล้วอย่างน้อยครั้งหนึ่ง = ไฟล์ตั้งค่ากลับมาดีแล้ว ไม่ต้องเตือนว่าใช้ชุดสำรองอีก
    /// (เดิมเตือนทุกครั้งที่หน้าจอโหลดใหม่ แม้บันทึกทับไฟล์เสียไปแล้ว)
    saved_once: std::sync::atomic::AtomicBool,
}

#[path = "store_io.rs"]
mod io;
pub use io::write_atomic;
use io::{read_settings, read_settings_lenient};

impl SettingsStore {
    /// ลำดับอ่าน ไฟล์จริงครบทุกช่อง → ไฟล์จริงอ่านทีละช่อง → ไฟล์สำรองครบ → ไฟล์สำรองทีละช่อง → ค่าตั้งต้น
    /// ไฟล์จริงที่เสียแค่บางช่องมาก่อนไฟล์สำรอง เพราะไฟล์สำรองช้ากว่าหนึ่งครั้ง โฟลเดอร์ที่เพิ่งเพิ่มอาจไม่มี · ไฟล์จริงที่เขียนค้างครึ่งไฟล์อ่านเป็น JSON ไม่ได้ จึงไปใช้ไฟล์สำรองตามเดิม
    pub fn load(path: PathBuf) -> Self {
        let bak = path.with_extension("json.bak");
        let mut reset_fields = vec![];
        let (s, from) = if !path.exists() && !bak.exists() {
            (Settings::default(), LoadedFrom::New)
        } else if let Some(s) = read_settings(&path) {
            (s, LoadedFrom::File)
        } else if let Some((s, bad)) = read_settings_lenient(&path) {
            reset_fields = bad;
            (s, LoadedFrom::Partial)
        } else if let Some(s) = read_settings(&bak) {
            (s, LoadedFrom::Backup)
        } else if let Some((s, bad)) = read_settings_lenient(&bak) {
            reset_fields = bad;
            (s, LoadedFrom::Partial)
        } else {
            (Settings::default(), LoadedFrom::Defaults)
        };
        Self { path, current: Mutex::new(s), loaded_from: from, reset_fields, recovered_folders: Default::default(), saved_once: Default::default() }
    }

    /// ไฟล์ตั้งค่าเสียทั้งสองชุดแล้วรายชื่อโฟลเดอร์ว่าง เอาโฟลเดอร์คืนจากคลังหนัง (ช่อง root ของแต่ละเรื่อง) แทนการเริ่มชั้นเปล่า (AUDIT ข้อ 129)
    /// เดิมพี่กันต้องเพิ่มโฟลเดอร์ใหม่เอง แล้วการอ่านโฟลเดอร์ทิ้งเรื่องที่อยู่นอกโฟลเดอร์ที่ตั้ง ประวัติตรวจกับค่า hash ของเรื่องเหล่านั้นหายตาม
    /// เก็บในหน่วยความจำ ไม่เขียนไฟล์ ครั้งแรกที่พี่กันเปลี่ยนค่าใด ๆ รายชื่อนี้จะลงไฟล์ไปด้วย · คืนจำนวนโฟลเดอร์ที่ได้คืน
    pub fn recover_folders(&self, roots: impl IntoIterator<Item = String>) -> usize {
        if self.loaded_from != LoadedFrom::Defaults { return 0; }
        let mut cur = self.current.lock_or_recover();
        if !cur.folders.is_empty() { return 0; }
        let mut next = cur.clone();
        next.folders = roots.into_iter().collect();
        let next = next.sanitize();
        let n = next.folders.len();
        *cur = next;
        self.recovered_folders.store(n, std::sync::atomic::Ordering::Relaxed);
        n
    }

    pub fn save(&self, s: &Settings) -> Result<(), String> {
        let bytes = serde_json::to_vec_pretty(s).map_err(|e| e.to_string())?;
        let current_ok = read_settings(&self.path).is_some();
        // ไดรฟ์เต็มบอกตรง ๆ ว่าไดรฟ์ไหนเต็ม ไม่ใช่ข้อความของ Windows ภาษาอังกฤษ (BUGS ข้อ 88 ① · พี่กัน "ต้องบอกด้วยว่าตอนนี้ไดรฟ์เต็ม")
        // ขึ้นต้นด้วย DISK_FULL: ให้หน้าจอแยกแถบแจ้งแบบไดรฟ์เต็มได้
        write_atomic(&self.path, &bytes, current_ok).map_err(|e| if crate::app::drives::is_disk_full(&e) {
            format!("DISK_FULL:{}", crate::app::outfile::drive_letter(&self.path))
        } else { format!("บันทึกการตั้งค่าไม่สำเร็จ: {e}") })?;
        self.saved_once.store(true, std::sync::atomic::Ordering::Relaxed);
        Ok(())
    }

    /// จำว่าปิดตอนขยายเต็มจอไหม (BUGS ข้อ 89) · ค่าเดิมเท่ากันไม่เขียนไฟล์ · บันทึกไม่ได้ก็ปล่อยไป ไม่ขวางการปิดโปรแกรม
    pub fn remember_maximized(&self, v: bool) {
        let mut cur = self.current.lock_or_recover();
        if cur.window_maximized == v { return; }
        let mut next = cur.clone();
        next.window_maximized = v;
        if self.save(&next).is_ok() { *cur = next; }
    }

    /// ที่มาของการตั้งค่าที่หน้าจอควรรู้ตอนนี้ · บันทึกแล้วนับเป็นไฟล์ปกติ
    pub fn source_now(&self) -> LoadedFrom {
        if self.saved_once.load(std::sync::atomic::Ordering::Relaxed) { LoadedFrom::File } else { self.loaded_from }
    }
}

pub fn settings_path(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app.path().app_data_dir().map_err(|e| e.to_string())?.join("settings.json"))
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SettingsReply {
    pub settings: Settings,
    pub loaded_from: LoadedFrom,
    /// ตอนไฟล์เสียทั้งสองชุด รายชื่อโฟลเดอร์หนังได้คืนจากคลังหนังกี่โฟลเดอร์ · หน้าจอบอกในแถบแจ้ง
    pub recovered_folders: usize,
}

#[tauri::command]
pub fn get_settings(store: State<'_, SettingsStore>) -> SettingsReply {
    SettingsReply {
        settings: store.current.lock_or_recover().clone(),
        loaded_from: store.source_now(),
        recovered_folders: store.recovered_folders.load(std::sync::atomic::Ordering::Relaxed),
    }
}

/// แก้การตั้งค่าเฉพาะช่องที่ส่งมา ช่องอื่นคงเดิม (ไม่ล้างช่องที่ไม่ได้ส่ง · data-integrity ข้อ ①)
/// บันทึกลงไฟล์ทันที บันทึกไม่สำเร็จ = ค่าในหน่วยความจำไม่เปลี่ยน แล้วส่งข้อผิดพลาดกลับไปบอกหน้าจอ
#[tauri::command]
pub fn set_settings(app: tauri::AppHandle, store: State<'_, SettingsStore>, patch: Value) -> Result<Settings, String> {
    let Value::Object(patch) = patch else { return Err("ค่าที่ส่งมาไม่ใช่ชุดการตั้งค่า".into()) };
    let mut cur = store.current.lock_or_recover();
    let mut merged = serde_json::to_value(&*cur).map_err(|e| e.to_string())?;
    let obj = merged.as_object_mut().unwrap();
    for (k, v) in patch {
        if !obj.contains_key(&k) { return Err(format!("ไม่มีการตั้งค่าชื่อ {k}")); }
        obj.insert(k, v);
    }
    let next: Settings = serde_json::from_value(merged).map_err(|e| format!("ค่าที่ส่งมาผิดชนิด: {e}"))?;
    let next = next.sanitize();
    store.save(&next)?;
    // รายชื่อโฟลเดอร์หรือสวิตช์เฝ้าโฟลเดอร์เปลี่ยน ตั้งตัวเฝ้าใหม่ (BUGS ข้อ 312.1 · รวมโฟลเดอร์คลังหนังผู้ใหญ่ข้อ 20.8)
    let rewatch = cur.folders != next.folders || cur.adult_folders != next.adult_folders || cur.watch_folders != next.watch_folders;
    // จำนวนสำเนาคลังที่เก็บ (BUGS ข้อ 487.2)
    crate::app::library::snapshots::set_keep(next.snapshot_hours, next.snapshot_days);
    *cur = next.clone();
    drop(cur);
    if rewatch { crate::app::library::watch::refresh(&app); }
    Ok(next)
}

#[cfg(test)]
#[path = "store_tests.rs"]
mod tests;
