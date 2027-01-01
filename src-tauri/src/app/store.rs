//! ที่เก็บการตั้งค่าของโปรแกรม settings.json ในโฟลเดอร์ข้อมูลของโปรแกรม
//! เขียนแบบปลอดภัย (สกิล data-integrity · TECH-REVIEW ข้อ 12)
//!   ① เขียนลงไฟล์ชั่วคราวก่อน แล้วสั่งให้ลงดิสก์จริง
//!   ② เก็บไฟล์เดิมไว้เป็น .bak
//!   ③ เปลี่ยนชื่อไฟล์ชั่วคราวเป็นไฟล์จริง
//! เปิดโปรแกรมแล้วไฟล์เสีย อ่านจาก .bak แทน · .bak ก็เสีย ใช้ค่าตั้งต้น แล้วบอกหน้าจอว่าใช้ตัวไหน
//! ค่าที่บันทึกเป็นรหัสภาษาอังกฤษ ไม่ใช่ข้อความที่โชว์บนจอ (data-integrity ข้อ ③)

use crate::app::held::{self, Unseen};
use crate::app::lock::LockExt;
use std::path::PathBuf;
use std::sync::Mutex;

use serde::{Deserialize, Serialize};
use serde_json::Value;
use tauri::{AppHandle, Manager, State};

/// รหัสโทนสีที่ยอมรับ ต้องตรงกับรายการ TONES ใน src/lib/tones/list.ts ทุกตัว (เทส tone_ids_match_screen ตรวจให้)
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
    /// ระบบ encode โฟลเดอร์ไฟล์ที่แปลง ทำพร้อมกันกี่เรื่อง ความสำคัญของงาน (BUGS ข้อ 1065 · vencode/mod.rs)
    pub encode: crate::vencode::EncodeSet,
    /// ภาพเคลื่อนไหวจากฉาก (scene/mod.rs)
    pub anim: crate::anim::AnimSet,
    /// หน้าติดแท็กกับเมนูท่า (BUGS ข้อ 1229)
    pub film_tag: crate::filmtag::TagSet,
    // การ์ดเปิดเล่นหนัง · ว่าง = โปรแกรมเลือกเอง MPC-HC ก่อน (players.rs) · "system" = โปรแกรมหลักของ Windows · นอกนั้นคือที่อยู่โปรแกรม
    pub player_path: String,
    /// โปรแกรมเล่นที่พี่กันเพิ่มเอง
    pub players: Vec<String>,
    // ค่าหน้าตาที่จำไว้
    pub sidebar_collapsed: bool,
    /// "grid" | "table"
    pub view_mode: String,
    /// มุมมองของคลังหนังผู้ใหญ่ แยกจากชั้นวางปกติ "grid" | "spine" สันกล่องดีวีดี | "table" · ว่างคือยังไม่เคยเลือก ใช้ตาม view_mode (BUGS ข้อ 1385)
    pub jav_view: String,
    /// การเรียงตอนดูเป็นสันกล่อง ค่าตั้งต้นเรียงตามค่าย · มุมมองอื่นยังใช้ sort
    pub spine_sort: String,
    /// สีพลาสติกของกล่องดีวีดี รายชื่ออยู่ src/pages/shelf/dvd/caseColors.ts (BUGS ข้อ 1387)
    pub dvd_case: String,
    /// หน้าตาชั้นกล่องดีวีดี "wood" ไม้ร้านเช่า | "plain" เรียบตามธีม | "steel" เหล็กดำ (BUGS ข้อ 1390)
    pub dvd_shelf: String,
    /// รหัสการเรียง เช่น "name-asc"
    pub sort: String,
    /// "tall" ดูปกตั้ง | "wide" ดูปกนอน · เรื่องที่มีปกแบบเดียวขึ้นแบบนั้นเสมอ
    pub cover_orient: String,
    /// เก็บรูปที่จับคู่ไว้ที่ไหน "beside" คัดลอกไปข้างไฟล์หนัง (ค่าตั้งต้น พี่กันเคาะ) | "app" สำเนาในโปรแกรม | "link" จับคู่อย่างเดียว
    pub link_store: String,
    /// แบบที่ติ๊กไว้ เลือกได้หลายแบบพร้อมกัน (พี่กันสั่ง 8 พ.ย. 2569) · link_store คือแบบหลักที่คิดจากค่านี้ ข้างไฟล์หนังก่อน แล้วในโปรแกรม แล้วจับคู่อย่างเดียว
    pub link_stores: Vec<String>,
    /// โทนสีทั้งโปรแกรม รายชื่ออยู่ src/lib/tones/list.ts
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
    /// แท็กคลังหนังผู้ใหญ่ กลุ่มคำความหมายเดียวกัน ความหมาย แท็กที่ซ่อน แท็กที่ใส่เองรายเรื่อง (BUGS ข้อ 584.145 · javmeta/tags.rs)
    pub jav_tags: crate::app::javmeta::tags::JavTags,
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
    /// งานดึงแต่ละเว็บมีแท็บของตัวเองในหน้าต่างเว็บ ดึงหลายเว็บพร้อมกันได้ ตัวอ่านอ่านแท็บของงานนั้น · ปิดคือใช้แท็บที่เลือกอยู่แท็บเดียวแบบเดิม (BUGS ข้อ 968 · javmeta/browser.rs)
    pub jav_web_tab_per_job: bool,
    /// ตัวแปลงชื่อนักแสดงที่ใช้ตอนดึง ts1 ถึง ts4 ฝั่งหน้าจอ rs1 ถึง rs4 ฝั่ง Rust (BUGS ข้อ 954 · javmeta/namekit/select.rs · src/lib/nameReaders.ts)
    pub jav_name_reader: String,
    /// ส่งออก .nfo แล้วโหลดรูปนักแสดงลงโฟลเดอร์ .actors ข้างหนังแบบ Javinizer · ไม่ทับรูปเดิม (BUGS ข้อ 471.2 · app/javmeta/actors.rs)
    pub jav_actor_thumbs: bool,
    /// หาปกความละเอียดสูงจากที่เก็บรูปใหญ่ของ FANZA XCITY กับ av-channel แทนปก FANZA กว้าง 800 จุด (BUGS ข้อ 475.4 · app/javmeta/fetch_hires.rs)
    pub jav_hires_covers: bool,
    /// ดึงครบทุกเว็บเพื่อเก็บปกของทุกเว็บไว้ให้เลือกในหน้าตรวจทานปก ช้าลงแต่ได้ตัวเลือกครบ (BUGS ข้อ 476.5) · ปิดคือหยุดเมื่อช่องหลักครบแบบเดิม
    pub jav_cover_collect: bool,
    /// เว็บที่ไม่เอาปก ทั้งปกหลักและตัวเลือก ชื่อตรงกับ merge::SITES กับ XCITY av-channel (BUGS ข้อ 476.5)
    pub jav_cover_skip: Vec<String>,
    /// เว็บที่ไม่ถามเลยตอนดึงข้อมูล ชื่อตรงกับ merge::SITES (BUGS ข้อ 1417.8)
    pub jav_site_skip: Vec<String>,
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

// ค่าตั้งต้นของทุกช่อง แยกไฟล์ตอนเพิ่มช่องแท็กเพราะไฟล์นี้เกิน 450 บรรทัด (BUGS ข้อ 584.145)
#[path = "store_defaults.rs"]
mod defaults;

#[path = "store_clean.rs"]
mod clean;

/// อ่านไฟล์แล้วได้ค่ามาจากไหน บอกหน้าจอให้รู้ว่าเกิดอะไรขึ้นตอนเปิด
#[derive(Clone, Copy, Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub enum LoadedFrom {
    File,
    Backup,
    Defaults,
    New,
    Partial,
}

pub struct SettingsStore {
    path: PathBuf,
    pub current: Mutex<Settings>,
    pub loaded_from: LoadedFrom,
    /// ชื่อช่องที่อ่านไม่ได้แล้วกลับเป็นค่าตั้งต้นเฉพาะช่องนั้น (ตอน loaded_from เป็น Partial) · ไว้จดบันทึกการใช้งานกับตัวเทส
    pub reset_fields: Vec<String>,
    /// ไฟล์ตั้งค่าเสียหรือหาย รายชื่อโฟลเดอร์หนังเอาคืนจากคลังหนัง (AUDIT ข้อ 129)
    pub recovered: Mutex<Recovered>,
    /// บันทึกสำเร็จแล้วอย่างน้อยครั้งหนึ่ง = ไฟล์ตั้งค่ากลับมาดีแล้ว ไม่ต้องเตือนว่าใช้ชุดสำรองอีก
    /// (เดิมเตือนทุกครั้งที่หน้าจอโหลดใหม่ แม้บันทึกทับไฟล์เสียไปแล้ว)
    saved_once: std::sync::atomic::AtomicBool,
    unseen: Unseen,
}

/// โฟลเดอร์หนังที่คืนจากคลัง ตอนไฟล์ตั้งค่าเสียหรือหาย
#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Recovered {
    pub folders: usize,
    /// ในจำนวนนั้นเป็นของคลังหนังผู้ใหญ่กี่โฟลเดอร์ · ไม่มีคือคลังจากรุ่นก่อนไม่ได้จดไว้ ทุกโฟลเดอร์ไปอยู่ชั้นวาง ต้องบอก
    pub adult: Option<usize>,
}

impl Settings {
    /// โฟลเดอร์หนังทุกโฟลเดอร์ ชั้นวางกับคลังหนังผู้ใหญ่ ไม่ซ้ำ
    pub fn all_folders(&self) -> Vec<String> {
        let mut all = self.folders.clone();
        for f in &self.adult_folders {
            if !all.iter().any(|x| x.eq_ignore_ascii_case(f)) {
                all.push(f.clone());
            }
        }
        all
    }

    /// โฟลเดอร์หนังที่อยู่ในที่เก็บไฟล์เดิม
    fn inside_originals(&self) -> Option<String> {
        let low = |p: &str| {
            p.trim_end_matches(['\\', '/'])
                .replace('/', "\\")
                .to_lowercase()
        };
        let keep = low(&self.originals_folder);
        let under = |f: &String| {
            let f = low(f);
            f == keep || f.starts_with(&format!("{keep}\\"))
        };
        (!keep.is_empty()).then(|| self.all_folders().into_iter().find(under))?
    }

    /// โฟลเดอร์ที่ตัวอ่านกับตัวเฝ้าต้องข้าม · ครอบโฟลเดอร์หนังอยู่ใช้ไม่ได้ ข้ามแล้วหนังทั้งโฟลเดอร์ไม่ขึ้นชั้น (BUGS ข้อ 1526)
    pub fn originals_to_skip(&self) -> String {
        match self.inside_originals() {
            Some(_) => String::new(),
            None => self.originals_folder.clone(),
        }
    }

    fn originals_apart(&self) -> Result<(), String> {
        match self.inside_originals() {
            Some(f) => Err(format!(
                "ที่เก็บไฟล์เดิม {} ต้องไม่ใช่โฟลเดอร์หนังหรือครอบโฟลเดอร์หนัง {f} ไม่งั้นไฟล์เดิมจะขึ้นชั้นเป็นเรื่องซ้ำ และหนังใหม่จะไม่ขึ้นชั้นเอง",
                self.originals_folder
            )),
            None => Ok(()),
        }
    }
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
        let unseen = held::bytes(&path).is_err_and(|e| e.kind() != std::io::ErrorKind::NotFound);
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
        Self {
            path,
            current: Mutex::new(s),
            loaded_from: from,
            reset_fields,
            recovered: Mutex::default(),
            saved_once: Default::default(),
            unseen: Unseen::new(unseen),
        }
    }

    /// รายชื่อโฟลเดอร์หนังช่องนี้หายไปเพราะไฟล์ตั้งค่า ไม่ใช่เพราะผู้ใช้เอาออก
    fn lost(&self, field: &str) -> bool {
        match self.loaded_from {
            LoadedFrom::Defaults | LoadedFrom::New => true,
            LoadedFrom::Partial => self.reset_fields.iter().any(|f| f == field),
            LoadedFrom::File | LoadedFrom::Backup => false,
        }
    }

    /// ไฟล์ตั้งค่าเสียหรือหายแล้วรายชื่อโฟลเดอร์ว่าง เอาโฟลเดอร์คืนจากคลังหนัง (ช่อง root ของแต่ละเรื่อง) แทนการเริ่มชั้นเปล่า (AUDIT ข้อ 129)
    /// เดิมพี่กันต้องเพิ่มโฟลเดอร์ใหม่เอง แล้วการอ่านโฟลเดอร์ทิ้งเรื่องที่อยู่นอกโฟลเดอร์ที่ตั้ง ประวัติตรวจกับค่า hash ของเรื่องเหล่านั้นหายตาม
    /// เก็บในหน่วยความจำ ไม่เขียนไฟล์ ครั้งแรกที่พี่กันเปลี่ยนค่าใด ๆ รายชื่อนี้จะลงไฟล์ไปด้วย
    /// adult โฟลเดอร์ของคลังหนังผู้ใหญ่ที่คลังจดไว้ คืนเข้าช่องของมัน ปกจะได้ไม่ไปขึ้นชั้นวางปกติ (BUGS ข้อ 1526)
    /// โฟลเดอร์ที่ยังอยู่ในไฟล์ตั้งค่าไม่แตะ
    pub fn recover_folders(
        &self,
        roots: impl IntoIterator<Item = String>,
        adult: Option<&[String]>,
    ) -> Recovered {
        let (plain_lost, adult_lost) = (self.lost("folders"), self.lost("adultFolders"));
        if !plain_lost && !adult_lost {
            return Recovered::default();
        }
        let mut cur = self.current.lock_or_recover();
        let mut next = cur.clone();
        let (mut folders, mut in_adult) = (0, 0);
        for root in roots {
            if next
                .all_folders()
                .iter()
                .any(|f| f.eq_ignore_ascii_case(&root))
            {
                continue;
            }
            folders += 1;
            if !plain_lost || adult.is_some_and(|a| a.iter().any(|f| f.eq_ignore_ascii_case(&root)))
            {
                in_adult += 1;
                next.adult_folders.push(root);
            } else {
                next.folders.push(root);
            }
        }
        *cur = next.sanitize();
        let back = Recovered {
            folders,
            adult: (adult.is_some() || !plain_lost).then_some(in_adult),
        };
        *self.recovered.lock_or_recover() = back;
        back
    }

    pub fn save(&self, s: &Settings) -> Result<(), String> {
        let bytes = serde_json::to_vec_pretty(s).map_err(|e| e.to_string())?;
        self.unseen.set_aside(&self.path)?;
        let current_ok = read_settings(&self.path).is_some();
        // ไดรฟ์เต็มบอกตรง ๆ ว่าไดรฟ์ไหนเต็ม ไม่ใช่ข้อความของ Windows ภาษาอังกฤษ (BUGS ข้อ 88 ① · พี่กัน "ต้องบอกด้วยว่าตอนนี้ไดรฟ์เต็ม")
        // ขึ้นต้นด้วย DISK_FULL: ให้หน้าจอแยกแถบแจ้งแบบไดรฟ์เต็มได้
        write_atomic(&self.path, &bytes, current_ok).map_err(|e| {
            if crate::app::drives::is_disk_full(&e) {
                format!(
                    "DISK_FULL:{}",
                    crate::app::outfile::drive_letter(&self.path)
                )
            } else {
                format!("บันทึกการตั้งค่าไม่สำเร็จ: {e}")
            }
        })?;
        self.saved_once
            .store(true, std::sync::atomic::Ordering::Relaxed);
        Ok(())
    }

    /// จำว่าปิดตอนขยายเต็มจอไหม (BUGS ข้อ 89) · ค่าเดิมเท่ากันไม่เขียนไฟล์ · บันทึกไม่ได้ก็ปล่อยไป ไม่ขวางการปิดโปรแกรม
    pub fn remember_maximized(&self, v: bool) {
        let mut cur = self.current.lock_or_recover();
        if cur.window_maximized == v {
            return;
        }
        let mut next = cur.clone();
        next.window_maximized = v;
        if self.save(&next).is_ok() {
            *cur = next;
        }
    }

    /// ที่มาของการตั้งค่าที่หน้าจอควรรู้ตอนนี้ · บันทึกแล้วนับเป็นไฟล์ปกติ
    pub fn source_now(&self) -> LoadedFrom {
        if self.saved_once.load(std::sync::atomic::Ordering::Relaxed) {
            LoadedFrom::File
        } else {
            self.loaded_from
        }
    }
}

pub fn settings_path(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("settings.json"))
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SettingsReply {
    pub settings: Settings,
    pub loaded_from: LoadedFrom,
    /// รายชื่อโฟลเดอร์หนังที่ได้คืนจากคลังหนัง · หน้าจอบอกในแถบแจ้ง
    pub recovered: Recovered,
    /// ช่องที่อ่านไม่ได้แล้วกลับเป็นค่าตั้งต้น
    pub reset_fields: Vec<String>,
}

#[tauri::command]
pub fn get_settings(store: State<'_, SettingsStore>) -> SettingsReply {
    SettingsReply {
        settings: store.current.lock_or_recover().clone(),
        loaded_from: store.source_now(),
        recovered: *store.recovered.lock_or_recover(),
        reset_fields: store.reset_fields.clone(),
    }
}

/// แก้การตั้งค่าเฉพาะช่องที่ส่งมา ช่องอื่นคงเดิม (ไม่ล้างช่องที่ไม่ได้ส่ง · data-integrity ข้อ ①)
/// บันทึกลงไฟล์ทันที บันทึกไม่สำเร็จ = ค่าในหน่วยความจำไม่เปลี่ยน แล้วส่งข้อผิดพลาดกลับไปบอกหน้าจอ
#[tauri::command]
pub fn set_settings(
    app: tauri::AppHandle,
    store: State<'_, SettingsStore>,
    patch: Value,
) -> Result<Settings, String> {
    let Value::Object(patch) = patch else {
        return Err("ค่าที่ส่งมาไม่ใช่ชุดการตั้งค่า".into());
    };
    // โปรแกรมเล่นที่จำไว้ล้างทุกครั้งที่บันทึกค่าตั้ง เปลี่ยนโปรแกรมเล่นแล้วต้องเลือกใหม่ (BUGS ข้อ 601.9.2 ⑤)
    crate::media::check::forget_auto_player();
    let mut cur = store.current.lock_or_recover();
    let mut merged = serde_json::to_value(&*cur).map_err(|e| e.to_string())?;
    // ค่าตั้งแปลงเป็นชุดข้อมูลเสมอ แต่ไม่ใช้ unwrap ตามราวกั้น (Gemini ชุดแรก BUGS ข้อ 592)
    let obj = merged.as_object_mut().ok_or("ชุดการตั้งค่าไม่ถูกต้อง")?;
    for (k, v) in patch {
        if !obj.contains_key(&k) {
            return Err(format!("ไม่มีการตั้งค่าชื่อ {k}"));
        }
        obj.insert(k, v);
    }
    let next: Settings =
        serde_json::from_value(merged).map_err(|e| format!("ค่าที่ส่งมาผิดชนิด: {e}"))?;
    let mut next = next.sanitize();
    // รายชื่อตัวเข้ารหัสเขียนทาง venc_exe_add กับ venc_exe_remove เท่านั้น หน้าจอที่จำรายชื่อเก่าส่งก้อน encode มาทับไม่ได้
    next.encode.exes.clone_from(&cur.encode.exes);
    if cur.originals_folder != next.originals_folder || cur.all_folders() != next.all_folders() {
        next.originals_apart()?;
    }
    store.save(&next)?;
    // รายชื่อโฟลเดอร์หรือสวิตช์เฝ้าโฟลเดอร์เปลี่ยน ตั้งตัวเฝ้าใหม่ (BUGS ข้อ 312.1 · รวมโฟลเดอร์คลังหนังผู้ใหญ่ข้อ 20.8)
    let rewatch = cur.folders != next.folders
        || cur.adult_folders != next.adult_folders
        || cur.watch_folders != next.watch_folders;
    // จำนวนสำเนาคลังที่เก็บ (BUGS ข้อ 487.2)
    crate::app::library::snapshots::set_keep(next.snapshot_hours, next.snapshot_days);
    *cur = next.clone();
    drop(cur);
    if rewatch {
        crate::app::library::watch::refresh(&app);
    }
    Ok(next)
}

#[cfg(test)]
#[path = "store_tests.rs"]
mod tests;
