//! บันทึกการใช้งาน · จดงานที่เขียน ย้าย หรือลบไฟล์ ค่าตั้งที่เปลี่ยน และไฟล์ทุกไฟล์ที่ลงถังขยะ ลงไฟล์ข้อความรายวันในเครื่องนี้
//! ตั้งแต่ 7 ธ.ค. 2569 จดครบทุกอย่าง คำสั่งทุกตัว การกด การเปลี่ยนหน้า ข้อผิดพลาด ไว้ดูบั๊กย้อนหลัง (BUGS ข้อ 241.7 พี่กันสั่ง "เอาให้ครบ คือมันสามารถเอาไว้ดู bug ได้")
//! บรรทัดใหม่มีชนิดเป็นช่องที่สอง (KINDS) · ไฟล์รายเดือนของเดิม ปปปป-ดด.log ยังอ่านได้ บรรทัดเก่าไม่มีชนิดนับเป็น งาน
//! ไว้ย้อนดูว่ากดอะไรไปก่อนเจอปัญหา (พี่กันเสนอ 12 พ.ย. 2569 "ทำ log ของโปรแกรม ว่าเราทำอะไรในโปรแกรมมั่ง เอาไว้ตรวจทาน")
//! ไม่ส่งออกเน็ต · เก็บ 12 เดือนล่าสุด (แคลร์ตั้ง) · มีชื่อไฟล์หนังของผู้ใช้ จึงอยู่ในโฟลเดอร์ของโปรแกรมเท่านั้น
#![allow(
    unsafe_code,
    reason = "เรียก Win32 หรือ DLL ภายนอกตรง ไฟล์นี้อยู่ในรายการ unsafe ของราวกั้น BUGS ข้อ 195.4"
)]

use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::Instant;

use serde::Serialize;
use serde_json::Value;
use tauri::AppHandle;

/// โฟลเดอร์บันทึก · ตั้งตอนเปิดโปรแกรม ยังไม่ตั้ง (เช่นใน cargo test) ไม่จดอะไร · ถือล็อกตลอดตอนเขียน บรรทัดไม่ปนกัน
static DIR: Mutex<Option<PathBuf>> = Mutex::new(None);

/// เก็บไฟล์บันทึกย้อนหลังกี่เดือน (แคลร์ตั้ง)
const KEEP_MONTHS: u16 = 12;

/// ชนิดของบรรทัด ช่องที่สองของบรรทัดใหม่ · งาน คำสั่งที่เขียนหรือลบไฟล์ (WATCH) · คำสั่ง คำสั่งอื่นจากหน้าจอ · กด ปุ่มที่กด · หน้า เปลี่ยนหน้า
/// ผิดพลาด คำสั่งที่พังกับข้อผิดพลาดของหน้าจอ · ระบบ เหตุการณ์ที่โค้ดจดเอง (เปิดโปรแกรม เก็บกวาด ล็อกเป็นพิษ)
pub const KINDS: [&str; 6] = ["งาน", "คำสั่ง", "กด", "หน้า", "ผิดพลาด", "ระบบ"];

/// คำสั่งที่เรียกถี่มากหรือเป็นตัวอ่านข้อมูลทีละชิ้น ไม่จด (ส่วนของชื่อ) · คำสั่งอื่นที่ซ้ำตัวเดิมภายใน 2 วินาทีจดครั้งเดียว
const NOISY: &[&str] = &[
    "actlog_",
    "running",
    "_peek",
    "_peaks",
    "_frame",
    "frames",
    "_wave",
    "_window",
    "_overview",
    "_pcm",
    "mpv_state",
    "scene_strip",
    "filmtag_open",
    "pose_book",
    "filmtag_all",
    "filmtag_map",
    "filmhint_open",
    "filmhint_guess",
    "filmhint_queue",
    "filmhint_models",
    "anim_try",
    "cmp_diff",
    "scene_list",
    "scene_lists",
    "scene_lines_find",
    "scene_lines_state",
    "scene_cut_plan",
    "scene_join_plan",
    "mpv_rect",
    "mpv_holes",
    "mpv_still",
    "mpv_watch_seek",
    "mpv_dev_",
    "vid_table",
    "poster_view",
    "link_image",
    "_status",
    "_progress",
    "thai_check",
    "venc_check",
    "venc_dynamic",
    "venc_look",
    "venc_preview",
    "venc_command_parts",
    "venc_gpu",
    "venc_exe_list",
    "venc_segments",
    "venc_auto_shown",
    "venc_name_check",
];

/// คำสั่งล่าสุดที่จด กับเวลา · กันคำสั่งตัวเดิมที่เรียกรัว ๆ จดซ้ำ
static LAST: Mutex<Option<(String, Instant)>> = Mutex::new(None);

/// คำสั่งจากหน้าจอที่จด กับชื่องานที่คนอ่านรู้เรื่อง · คำสั่งอ่านอย่างเดียว คำสั่งดูตัวอย่าง และงานในหน่วยความจำไม่จด
const WATCH: &[(&str, &str)] = &[
    ("set_settings", "เปลี่ยนค่าตั้ง"),
    ("tips_save", "แก้ข้อความหมายเหตุในทะเบียน (โหมดพัฒนา)"),
    ("ctx_labels_save", "แก้ชื่อข้อเมนูคลิกขวา (โหมดพัฒนา)"),
    ("set_rating", "ให้ดาว"),
    ("rename_movie", "เปลี่ยนชื่อไฟล์หนัง"),
    ("poster_apply", "ใส่โปสเตอร์เข้าไฟล์หนัง"),
    ("merge_apply", "รวมไฟล์ในหน้าเสียงและซับ"),
    ("extract_start", "แยกแทร็กออกจากหนัง"),
    ("convert_one", "แปลงเสียง"),
    ("hash_save", "บันทึกไฟล์ .sha256"),
    ("graph_save", "บันทึกกราฟเสียง"),
    ("subdoc_save", "บันทึกไฟล์ซับในหน้าแก้ซับ"),
    ("vid_keys_save", "บันทึกไฟล์ keyframe ในหน้าแก้ซับ"),
    ("sub_audio_save", "บันทึกเสียงของบรรทัดซับเป็นไฟล์"),
    ("ocr_tess_download", "โหลดชุดภาษา Tesseract"),
    ("ocr_paddle_download", "โหลดโมเดลภาษา PaddleOCR"),
    ("ocr_teach", "สอนตัวอักษร OCR บันทึกลงฐาน"),
    ("ocr_word", "เพิ่มคำของ OCR ลงพจนานุกรม รายชื่อ หรือรายการแก้คำ"),
    ("ocr_db_delete", "ลบฐานตัวอักษร OCR ลงถังขยะ"),
    ("ocr_image_out", "คัดลอกหรือบันทึกภาพซับจากหน้า OCR"),
    ("ocr_db_new", "สร้างฐานตัวอักษร OCR ใหม่"),
    ("ocr_db_rename", "เปลี่ยนชื่อฐานตัวอักษร OCR"),
    ("ocr_db_char_update", "แก้ตัวอักษรในฐาน OCR"),
    ("ocr_db_char_delete", "ลบตัวอักษรออกจากฐาน OCR"),
    ("ocr_history_update", "แก้ตัวอักษรที่สอนไปแล้วในฐาน OCR"),
    ("ocr_history_delete", "ลบตัวอักษรที่สอนไปแล้วออกจากฐาน OCR"),
    ("ocr_train", "ฝึกฐานตัวอักษร OCR จากฟอนต์"),
    ("ocr_db_optimize", "ย่อฐานตัวอักษร OCR สำรองไฟล์เดิมเป็น .bak"),
    ("ocr_export", "ส่งออกซับจาก OCR เป็นไฟล์ซับตัวหนังสือ"),
    ("ocr_save_html", "บันทึกภาพซับพร้อมหน้า HTML จาก OCR"),
    ("ocr_inspect_update", "แก้ตัวอักษรในฐาน OCR จากหน้าต่างตรวจบรรทัด"),
    (
        "ocr_inspect_delete",
        "ลบตัวอักษรออกจากฐาน OCR จากหน้าต่างตรวจบรรทัด",
    ),
    ("pgs_export", "ส่งออกซับเป็น PGS"),
    ("imgsub_convert", "แปลงซับภาพเป็นซับภาพ"),
    ("vid_snapshot", "บันทึกหรือคัดลอกภาพจากหน้าแก้ซับ"),
    ("grab_save", "บันทึกหรือคัดลอกเฟรมจากหน้าเฟรม"),
    ("set_frame_like", "กดหรือเลิกหัวใจของเฟรม"),
    ("graph_save_image", "บันทึกรูปกราฟ"),
    ("graph_cache_clear", "ล้างกราฟที่เก็บไว้"),
    ("check_start", "ตรวจไฟล์"),
    ("venc_run", "แปลงไฟล์วิดีโอ (encode)"),
    ("lab_run", "ลองค่าเข้ารหัสในห้องลองค่า"),
    ("disc_copy", "คัดลอกหนังจากแผ่น"),
    ("venc_find_crf", "หา crf ให้ได้คะแนนที่ตั้ง"),
    ("cmp_score", "วัดคะแนนภาพเทียบกับต้นฉบับ"),
    ("venc_light", "อ่านความสว่างรายฉากของหนัง"),
    ("venc_queue_start", "เริ่มคิวแปลงวิดีโอ"),
    ("venc_queue_at", "ตั้งหรือยกเลิกเวลาเริ่มคิวแปลงวิดีโอ"),
    ("venc_auto_folder_remove", "เลิกเฝ้าโฟลเดอร์ของคิวแปลงวิดีโอ"),
    ("venc_auto_folder", "ตั้งโฟลเดอร์ที่คิวแปลงวิดีโอเฝ้า"),
    ("venc_auto_command", "ตั้งคำสั่งเมื่อแปลงวิดีโอเสร็จ"),
    ("venc_segments_drop", "ลบท่อนที่เก็บไว้ทำต่อของเรื่องในคิว"),
    ("venc_trash_source", "ส่งต้นฉบับลงถังขยะหลังแปลงวิดีโอ"),
    ("venc_power", "ให้เครื่องหลับหรือปิดหลังแปลงวิดีโอ"),
    ("venc_my_preset_save", "บันทึกชุดค่า encode"),
    ("venc_my_preset_delete", "ลบชุดค่า encode"),
    ("venc_my_preset_import", "นำเข้าชุดค่า encode"),
    ("venc_my_preset_export", "ส่งออกชุดค่า encode"),
    ("venc_exe_add", "เพิ่มตัวเข้ารหัสวิดีโอและลองก่อนรับ"),
    ("venc_exe_remove", "เอาตัวเข้ารหัสวิดีโอออกจากรายชื่อ ไม่ลบไฟล์"),
    ("venc_shelf_put", "ขึ้นชั้นหรือเอาไฟล์ที่แปลงลงจากชั้นของคลังหนัง"),
    ("venc_shelf_forget", "เอารายการไฟล์ที่แปลงออก ไม่ลบไฟล์"),
    ("venc_shelf_trash", "ส่งไฟล์ที่แปลงลงถังขยะ"),
    ("filmhint_run", "เริ่มหรือพักคิวให้ AI ดูหนัง"),
    ("filmhint_get", "โหลดโมเดลของ AI แนะนำช่วง"),
    ("filmhint_forget", "ลบโมเดลของ AI แนะนำช่วง"),
    ("filmtag_save", "บันทึกแท็กบนเวลาของหนัง ไม่แตะไฟล์หนัง"),
    ("pose_edit", "แก้ป้าย ภาพวาด หรือท่าที่เพิ่มเองในเมนูท่า"),
    ("scene_add", "จำฉากจากหนัง"),
    ("scene_set", "แก้ฉากที่จำไว้"),
    ("scene_remove", "ลบฉากที่จำไว้ ไม่แตะไฟล์หนัง"),
    ("scene_restore", "เลิกทำการลบฉาก"),
    ("scene_choose_film", "เลือกไฟล์หนังให้ฉาก"),
    ("anim_make", "ทำภาพเคลื่อนไหวจากหนัง"),
    ("cmp_set_save", "บันทึกชุดเทียบเฟรม"),
    ("cmp_set_remove", "เอาชุดเทียบเฟรมออก ไม่แตะไฟล์หนัง"),
    ("cmp_keep", "จำการจับคู่เฟรมที่เลื่อนเอง"),
    ("scene_cut", "ตัดฉากเป็นไฟล์"),
    ("scene_join", "รวมฉากเป็นไฟล์เดียว"),
    ("scene_list_save", "บันทึกรายการฉากที่เล่นต่อกัน"),
    ("scene_list_remove", "ลบรายการฉากที่เล่นต่อกัน ฉากไม่หาย"),
    ("venc_covers_full_clear", "ลบปกขนาดเต็มที่เก็บไว้"),
    ("venc_covers_full_run", "เปิดหรือปิดการเก็บปกขนาดเต็ม"),
    ("pair_set", "จับคู่เสียงหรือซับกับหนัง"),
    ("link_confirm", "ยืนยันปกจับคู่"),
    ("link_migrate", "ย้ายที่เก็บรูปจับคู่"),
    ("link_remove", "เอาปกจับคู่ออก"),
    ("link_unsave", "ยกเลิกปกจับคู่ที่ยืนยันแล้ว"),
    ("link_cover_pick", "เลือกปกที่แสดง"),
    ("force_close", "ปิดโปรแกรมทั้งที่มีงานค้าง"),
];

/// วันเวลาตามนาฬิกาเครื่อง
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Stamp {
    pub y: u16,
    pub mo: u16,
    pub d: u16,
    pub h: u16,
    pub mi: u16,
    pub s: u16,
}

impl Stamp {
    fn text(&self) -> String {
        format!(
            "{:04}-{:02}-{:02} {:02}:{:02}:{:02}",
            self.y, self.mo, self.d, self.h, self.mi, self.s
        )
    }
    /// วันที่ ปปปป-ดด-วว
    pub fn ymd(&self) -> String {
        format!("{:04}-{:02}-{:02}", self.y, self.mo, self.d)
    }
    /// ไฟล์รายวัน ปปปป-ดด-วว.log (เดิมรายเดือน ปปปป-ดด.log BUGS ข้อ 241.7)
    pub fn file(&self) -> String {
        format!("{:04}-{:02}-{:02}.log", self.y, self.mo, self.d)
    }
}

pub(crate) fn now_local() -> Stamp {
    use windows_sys::Win32::System::SystemInformation::GetLocalTime;
    let mut t = unsafe { std::mem::zeroed() };
    unsafe { GetLocalTime(&mut t) };
    Stamp {
        y: t.wYear,
        mo: t.wMonth,
        d: t.wDay,
        h: t.wHour,
        mi: t.wMinute,
        s: t.wSecond,
    }
}

/// ตั้งโฟลเดอร์บันทึกตอนเปิดโปรแกรม แล้วลบไฟล์ที่เก่ากว่า 12 เดือน
pub fn init(dir: PathBuf) {
    let _ = fs::create_dir_all(&dir);
    prune(&dir, now_local(), KEEP_MONTHS);
    *DIR.lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner) = Some(dir);
}

/// จดหนึ่งบรรทัดชนิด ระบบ · เขียนไม่ได้ก็ปล่อยผ่าน งานหลักต้องไม่ล้มเพราะบันทึก
pub fn note(what: &str, detail: &str) {
    note_kind("ระบบ", what, detail);
}

/// จดหนึ่งบรรทัดพร้อมชนิด (KINDS) · ชนิดที่ไม่อยู่ในรายการนับเป็น ระบบ
pub fn note_kind(kind: &str, what: &str, detail: &str) {
    let kind = if KINDS.contains(&kind) {
        kind
    } else {
        "ระบบ"
    };
    let dir = DIR
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner);
    if let Some(d) = dir.as_ref() {
        let _ = append(d, now_local(), &format!("{kind}  {what}"), detail);
    }
}

/// ทางเข้ากลางของคำสั่งจากหน้าจอ (lib.rs invoke_handler) · คำสั่งใน WATCH จดเป็น งาน พร้อมค่าที่ส่งมาเต็ม
/// คำสั่งอื่นจดเป็น คำสั่ง ค่าที่ส่งมาตัดเหลือ 300 ตัว (BUGS ข้อ 241.7) · คำสั่งใน NOISY กับตัวเดิมที่ซ้ำภายใน 2 วินาทีไม่จด
pub fn invoke(cmd: &str, body: &tauri::ipc::InvokeBody) {
    let detail = || match body {
        tauri::ipc::InvokeBody::Json(v) => json_detail(v),
        tauri::ipc::InvokeBody::Raw(b) => format!("ข้อมูล {} ไบต์", b.len()),
    };
    if let Some((_, what)) = WATCH.iter().find(|(c, _)| *c == cmd) {
        note_kind("งาน", what, &detail());
        return;
    }
    if NOISY.iter().any(|n| cmd.contains(n)) || cmd.starts_with("plugin:") {
        return;
    }
    {
        let mut last = LAST
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        if last
            .as_ref()
            .is_some_and(|(c, t)| c == cmd && t.elapsed().as_secs_f32() < 2.0)
        {
            return;
        }
        *last = Some((cmd.to_string(), Instant::now()));
    }
    let d: String = detail().chars().take(300).collect();
    note_kind("คำสั่ง", cmd, &d);
}

/// ค่าที่ส่งมาของคำสั่ง · เอกสารซับ (doc) ยาวทั้งไฟล์ กับภาพวิดีโอจำลอง (bg ของ vid_snapshot) ตัดออกก่อนจด เหลือที่อยู่ไฟล์กับแบบบันทึก
/// เดิมเนื้อซับยาวจนบรรทัดถูกตัดก่อนถึงที่อยู่ไฟล์ บันทึกที่ล้มไม่มีที่อยู่ไฟล์เลย (ผู้ช่วยตรวจทาน R13)
fn json_detail(v: &serde_json::Value) -> String {
    let mut v = v.clone();
    if let Some(o) = v.as_object_mut() {
        o.remove("doc");
        o.remove("bg");
    }
    mask_secrets(&mut v);
    brief(&v)
}

/// ช่องที่ชื่อมี api aff proxy token password จดแค่ว่าเปลี่ยน ค่าเป็น ••• · ค่าว่างคงว่าง
/// (AUDIT 2026-12-12 ข้อ 43 · เดิมจดกุญแจ DMM API กับ proxy ที่อาจมีรหัสผ่านเต็ม ๆ ลงไฟล์ข้อความธรรมดา)
pub fn mask_secrets(v: &mut serde_json::Value) {
    match v {
        serde_json::Value::Object(o) => {
            for (k, x) in o.iter_mut() {
                let lk = k.to_lowercase();
                if ["api", "aff", "proxy", "token", "password"]
                    .iter()
                    .any(|w| lk.contains(w))
                    && !matches!(x, serde_json::Value::Null)
                    && x.as_str() != Some("")
                {
                    *x = serde_json::Value::String("•••".into());
                } else {
                    mask_secrets(x);
                }
            }
        }
        serde_json::Value::Array(a) => a.iter_mut().for_each(mask_secrets),
        _ => {}
    }
}

fn append(dir: &Path, t: Stamp, what: &str, detail: &str) -> std::io::Result<()> {
    let mut f = OpenOptions::new()
        .create(true)
        .append(true)
        .open(dir.join(t.file()))?;
    writeln!(f, "{}", line(t, what, detail))
}

/// หนึ่งบรรทัด วันเวลา ชื่องาน รายละเอียด คั่นด้วยเว้นวรรคสองช่อง · รายละเอียดยาวเกิน 1,500 ตัวอักษรตัดท้าย
pub fn line(t: Stamp, what: &str, detail: &str) -> String {
    let flat: String = detail
        .split(['\r', '\n'])
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .collect::<Vec<_>>()
        .join(" ");
    let cut: String = flat.chars().take(1500).collect();
    let more = if cut.chars().count() < flat.chars().count() {
        "…"
    } else {
        ""
    };
    if cut.is_empty() {
        format!("{}  {what}", t.text())
    } else {
        format!("{}  {what}  {cut}{more}", t.text())
    }
}

/// ค่าที่ส่งมาแบบอ่านง่าย · ข้อความไม่มีเครื่องหมายคำพูด ที่อยู่ไฟล์ไม่มีแบ็กสแลชซ้อน
pub fn brief(v: &Value) -> String {
    match v {
        Value::Null => "ว่าง".into(),
        Value::String(s) => s.clone(),
        Value::Array(a) => format!("[{}]", a.iter().map(brief).collect::<Vec<_>>().join(", ")),
        Value::Object(o) => o
            .iter()
            .map(|(k, x)| match x {
                Value::Object(_) => format!("{k} {{{}}}", brief(x)),
                _ => format!("{k}: {}", brief(x)),
            })
            .collect::<Vec<_>>()
            .join(", "),
        other => other.to_string(),
    }
}

/// ลบไฟล์บันทึกที่เก่ากว่าจำนวนเดือนที่เก็บ นับจากเดือนของวันนี้ · แตะเฉพาะไฟล์ชื่อแบบ ปปปป-ดด.log กับ ปปปป-ดด-วว.log
pub(crate) fn prune(dir: &Path, today: Stamp, keep_months: u16) {
    let now = u32::from(today.y) * 12 + u32::from(today.mo) - 1;
    for p in fs::read_dir(dir)
        .into_iter()
        .flatten()
        .flatten()
        .map(|e| e.path())
    {
        let Some(n) = p.file_name().and_then(|n| n.to_str()) else {
            continue;
        };
        if !is_log_name(n) {
            continue;
        }
        let (Ok(y), Ok(m)) = (n[..4].parse::<u32>(), n[5..7].parse::<u32>()) else {
            continue;
        };
        if (y * 12 + m.saturating_sub(1)) + u32::from(keep_months) <= now {
            let _ = fs::remove_file(&p);
        }
    }
}

/// ชื่อไฟล์บันทึก รายเดือน ปปปป-ดด.log (ของเดิม) หรือรายวัน ปปปป-ดด-วว.log
pub(crate) fn is_log_name(n: &str) -> bool {
    let b = n.as_bytes();
    let digits =
        |r: std::ops::Range<usize>| b.get(r).is_some_and(|x| x.iter().all(u8::is_ascii_digit));
    let month = n.ends_with(".log") && b.get(4) == Some(&b'-') && digits(0..4) && digits(5..7);
    month && (n.len() == 11 || (n.len() == 14 && b.get(7) == Some(&b'-') && digits(8..10)))
}

pub(crate) fn dir() -> Option<PathBuf> {
    DIR.lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner)
        .clone()
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LogInfo {
    pub dir: String,
    /// จำนวนรายการที่จดในวันนี้ (ชื่อช่องเดิม หน้าจอเก่าอ่านช่องนี้)
    pub month_lines: usize,
}

/// ที่อยู่โฟลเดอร์บันทึกกับจำนวนรายการวันนี้ ให้การ์ดในหน้าตั้งค่า
#[tauri::command]
pub fn actlog_info() -> Result<LogInfo, String> {
    let dir = DIR
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner)
        .clone()
        .ok_or("ยังไม่ได้ตั้งโฟลเดอร์บันทึก")?;
    let month_lines =
        fs::read_to_string(dir.join(now_local().file())).map_or(0, |s| s.lines().count());
    Ok(LogInfo {
        dir: dir.to_string_lossy().to_string(),
        month_lines,
    })
}

/// เปิดโฟลเดอร์บันทึกใน Explorer
#[tauri::command]
pub fn actlog_open_dir(app: AppHandle) -> Result<String, String> {
    use tauri_plugin_opener::OpenerExt;
    let dir = DIR
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner)
        .clone()
        .ok_or("ยังไม่ได้ตั้งโฟลเดอร์บันทึก")?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    app.opener()
        .open_path(dir.to_string_lossy().to_string(), None::<&str>)
        .map_err(|e| e.to_string())?;
    Ok(dir.to_string_lossy().to_string())
}

#[cfg(test)]
#[path = "actlog_tests.rs"]
mod tests;
