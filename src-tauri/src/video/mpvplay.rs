//! เล่นหนังในหน้าแก้ซับด้วย mpv แบบ Subtitle Edit (BUGS ข้อ 111 · พี่กันสั่ง 14 พ.ย. 2569 "ทำตอนนี้เลย เเต่ระบบเล่นของ aegi ที่ทำมาไม่ลบ เเต่เอาไว้เปิดตอนตั้งค่าได้")
//! เรียก libmpv-2.dll ตรง (โหลดตอนใช้ครั้งแรกแบบ MACDll64.dll ใน ape.rs ไม่ต้องมีไฟล์ .lib ตอนสร้าง) · mpv ถอดภาพด้วยการ์ดจอ เต็มความละเอียด
//! เสียงออกลำโพงจาก mpv เอง วาดซับ ASS เองแบบโปรแกรมเล่นจริง
//! ภาพ: หน้าต่างลูก (child window) ของหน้าต่างโปรแกรม วางทับตรงกรอบวิดีโอของหน้าแก้ซับ อยู่เหนือหน้าจอของโปรแกรม (WebView2) ให้ mpv วาดลงไป (ตัวเลือก wid)
//!   หน้าต่างลูกกับหน้าต่างที่ mpv สร้างข้างในตั้งเป็นแบบปิดรับเมาส์ (WS_DISABLED) คลิกโดนภาพแล้วไม่แย่งโฟกัสคีย์บอร์ดไปจากหน้าจอโปรแกรม คีย์ลัดยังใช้ได้
//!   หน้าจอส่งตำแหน่งกรอบมาทุกครั้งที่ขยับ ภาพที่ซูมเกินกรอบส่งค่าซูมกับเลื่อนภาพมาด้วย ให้ภาพตรงกับภาพนิ่ง
//! ซับ: ข้อความทั้งไฟล์ของซับที่กำลังแก้ ส่งให้ mpv ผ่าน memory:// ในหน่วยความจำ ไม่เขียนไฟล์
//! ไม่เขียนไฟล์ ไม่แปลงไฟล์ ไม่แก้ภาพหรือเสียงของหนัง (พี่กันย้ำ) · mpv ไม่อ่านค่าตั้งของผู้ใช้ (config=no) ไม่โหลดซับหรือเสียงข้างไฟล์เอง ไม่จำตำแหน่ง
//! mpv หนึ่งตัวใช้ตลอดโปรแกรม เปิดครั้งแรกที่กดเล่น · หยุดแล้วซ่อนหน้าต่าง ไม่ปิด mpv · ไฟล์เดิมเล่นต่อด้วยการ seek ไม่เปิดไฟล์ใหม่
//! กุญแจ: ที่จับของ mpv เป็นของคัดลอกได้ ถือกุญแจแค่ตอนหยิบ (คำสั่งที่รันบนเธรดหลักไม่รอคำสั่งเล่นที่กำลังเปิดไฟล์)
//!   การย้ายหน้าต่างจากเธรดอื่นใช้ SWP_ASYNCWINDOWPOS ไม่รอเธรดหลัก
#![allow(
    unsafe_code,
    reason = "เรียก Win32 หรือ DLL ภายนอกตรง ไฟล์นี้อยู่ในรายการ unsafe ของราวกั้น BUGS ข้อ 195.4"
)]

use std::path::Path;
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

use serde::Serialize;
use tauri::AppHandle;
use windows_sys::Win32::Foundation::{HWND, RECT};
use windows_sys::Win32::Graphics::Gdi::{
    CombineRgn, CreateRectRgn, CreateRoundRectRgn, DeleteObject, RGN_DIFF, SetWindowRgn,
};
use windows_sys::Win32::UI::WindowsAndMessaging::{
    EnumChildWindows, GetClientRect, HWND_TOP, SWP_ASYNCWINDOWPOS, SWP_HIDEWINDOW, SWP_NOACTIVATE,
    SWP_SHOWWINDOW, SetWindowPos,
};

mod open;
mod tracks;
use open::disable_one;
pub(crate) use open::{Mpv, load};
use tracks::{audio_id, put_sub};

static MPV: OnceLock<Mutex<Option<Mpv>>> = OnceLock::new();
pub(crate) fn slot() -> &'static Mutex<Option<Mpv>> {
    MPV.get_or_init(|| Mutex::new(None))
}
/// ที่จับของ mpv ที่เปิดแล้ว (ยังไม่เคยกดเล่น = None)
pub(crate) fn cur() -> Option<Mpv> {
    *slot().lock().ok()?
}

/// เลขแทร็กซับที่เพิ่มจากซับที่กำลังแก้ ไว้เอาออกก่อนใส่ฉบับใหม่
pub(crate) static SUB_ID: Mutex<Option<i64>> = Mutex::new(None);
/// คำสั่งเล่นทำทีละคำสั่ง (กดเล่นซ้ำเร็ว ๆ ไม่เปิดไฟล์ซ้อนกัน) · คำสั่งอื่นไม่รอกุญแจนี้
pub(crate) static PLAY: Mutex<()> = Mutex::new(());

/// วางหน้าต่างภาพ (จุดจริงของจอ เทียบมุมซ้ายบนของหน้าต่างโปรแกรม) · เรียกจากเธรดไหนก็ได้ ไม่รอเธรดหลัก
/// กรอบล่าสุดที่สั่งวางหน้าต่างภาพ mpv กับเวลา · ตัวเฝ้าหน้าดูหนังจดลงบันทึก (BUGS ข้อ 271.2)
/// x y กว้าง สูง แสดงไหม เวลาที่สั่ง
pub(crate) type Placed = (i32, i32, i32, i32, bool, std::time::Instant);
pub(crate) static LAST_PLACE: std::sync::Mutex<Option<Placed>> = std::sync::Mutex::new(None);

/// มีช่องเจาะจากเมนูหรือกล่องอยู่ (mpv_holes) · ไม่มีเจาะรูเล็กที่มุมแทน
static HOLES_ON: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);
/// ขนาดที่ตั้งรูมุมไว้ล่าสุด (กว้าง << 32 | สูง) · ตั้งใหม่เฉพาะตอนขนาดเปลี่ยน place ถูกเรียกทุกเฟรมตอนตามกรอบ · 0 = ต้องตั้งใหม่
static CORNER_AT: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);

pub(crate) fn place(wnd: isize, x: i32, y: i32, w: i32, h: i32, show: bool) {
    if let Ok(mut l) = LAST_PLACE.lock() {
        *l = Some((x, y, w, h, show, std::time::Instant::now()));
    }
    let key = ((w.max(1) as u64) << 32) | h.max(1) as u64;
    let corner = show
        && !HOLES_ON.load(std::sync::atomic::Ordering::SeqCst)
        && CORNER_AT.swap(key, std::sync::atomic::Ordering::SeqCst) != key;
    unsafe {
        SetWindowPos(
            wnd as HWND,
            HWND_TOP,
            x,
            y,
            w.max(1),
            h.max(1),
            SWP_NOACTIVATE
                | SWP_ASYNCWINDOWPOS
                | if show { SWP_SHOWWINDOW } else { SWP_HIDEWINDOW },
        );
        // รูเล็ก 1 จุดที่มุมซ้ายบน หน้าต่างภาพไม่เป็นสี่เหลี่ยมเต็ม Windows จึงไม่ยกไปวาดบนชั้นพิเศษของการ์ดจอ
        // ลองหาต้นเหตุแถบงานดำ เมาส์หายตอนเล่น อาการหายตอนเปิดเมนูที่เจาะหรือซ่อนหน้าต่างภาพ (BUGS ข้อ 271.6 175.84)
        if corner {
            let rgn = CreateRectRgn(0, 0, w.max(1), h.max(1));
            let dot = CreateRectRgn(0, 0, 1, 1);
            CombineRgn(rgn, rgn, dot, RGN_DIFF);
            DeleteObject(dot as _);
            SetWindowRgn(wnd as HWND, rgn, 1);
        }
        EnumChildWindows(wnd as HWND, Some(disable_one), 0);
    }
}

#[derive(Serialize)]
/// drop เฟรมที่ตกตั้งแต่เปิดไฟล์ วาดไม่ทันจึงข้าม (frame-drop-count) รวมที่ตัวถอดข้าม (decoder-frame-drop-count) (BUGS ข้อ 175.59)
pub struct MpvState {
    t: Option<f64>,
    eof: bool,
    paused: bool,
    drop: u64,
}

/// เล่นหนังจาก t0 วินาที (นับแบบ ffmpeg -ss จาก start_time ของไฟล์) · ภาพวาดในหน้าต่างลูกตรงตำแหน่ง x y w h
/// audio_ff เลขสตรีมเสียงในไฟล์หนัง (แทร็กเดียวกับคลื่นเสียงของหน้าแก้ซับ) · audio_file ไฟล์เสียงแยกที่เปิดไว้
/// sub ข้อความทั้งไฟล์ของซับที่กำลังแก้ · sub_delay วินาทีที่เลื่อนซับ (ดีเลย์ของแทร็กซับกับฐานเวลาของเฟรมแรก)
/// volume 0 ถึง 200 แบบ mpv (ยกกำลังสามในตัว ตรงกับความดังแบบ Aegisub ของหน้าแก้ซับ) · zoom pan ภาพที่ซูมเกินกรอบ
#[allow(
    clippy::too_many_arguments,
    reason = "พารามิเตอร์แต่ละตัวเป็นค่าของขั้นตอนนี้โดยตรง รวมเป็นโครงสร้างแล้วอ่านยากกว่าและไม่มีที่อื่นใช้ร่วม (BUGS ข้อ 571.7)"
)]
#[tauri::command]
pub async fn mpv_play(
    app: AppHandle,
    movie: String,
    t0: f64,
    audio_ff: Option<i64>,
    audio_file: Option<String>,
    sub: Option<String>,
    sub_delay: f64,
    x: i32,
    y: i32,
    w: i32,
    h: i32,
    zoom: f64,
    pan_x: f64,
    pan_y: f64,
    volume: f64,
) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        if !Path::new(&movie).exists() {
            return Err("หาไฟล์หนังไม่เจอ ไดรฟ์อาจถอดออกอยู่".to_string());
        }
        let _one = PLAY.lock().map_err(|_| "ตัวเล่น mpv ค้าง".to_string())?;
        let m = match cur() {
            Some(m) => m,
            None => {
                let m = load(&app)?;
                *slot().lock().map_err(|_| "ตัวเล่น mpv ค้าง".to_string())? = Some(m);
                m
            }
        };
        m.set("pause", "yes")?;
        m.set("volume", &format!("{:.1}", volume.clamp(0.0, 200.0)))?;
        // ค่าตั้งการเล่นวิดีโอของหน้าดูหนังไม่ติดมาหน้าแก้ซับ (ขนาดซับ ตัดขอบ ภาษา) mpv ตัวเดียวกัน (BUGS ข้อ 256.1)
        for (k, v) in super::mpvwatch::default_props() {
            let _ = m.set(k, &v);
        }
        m.view(zoom, pan_x, pan_y);
        let t0 = t0.max(0.0);
        // รอไฟล์เปิดเสร็จ (รายการแทร็กมาแล้ว) ไม่เกิน 10 วินาที
        let ready = |m: &Mpv| -> bool {
            let t = Instant::now();
            while m
                .get("track-list/count")
                .and_then(|v| v.parse::<i64>().ok())
                .unwrap_or(0)
                == 0
            {
                if t.elapsed() > Duration::from_secs(10) {
                    return false;
                }
                std::thread::sleep(Duration::from_millis(30));
            }
            true
        };
        // ไฟล์เดิมยังเปิดอยู่ (ย้ายภาพระหว่างเล่น) ไปเวลาใหม่แบบตรงเฟรม ไม่ต้องเปิดไฟล์ใหม่
        // ไฟล์ที่กำลังเปิดอยู่ (กดเล่นแล้วเลือกบรรทัดทันที) รอให้เปิดเสร็จก่อน ไม่งั้นคำสั่ง seek ล้ม · seek ไม่ได้ เปิดไฟล์ใหม่จากเวลานั้นแทน
        let loaded = m.is_open(&movie) && m.get("idle-active").as_deref() == Some("no");
        let sought = loaded
            && ready(&m)
            && m.command(&["seek", &format!("{t0:.4}"), "absolute+exact"])
                .is_ok();
        if !sought {
            *SUB_ID.lock().map_err(|_| "ตัวเล่น mpv ค้าง".to_string())? = None;
            m.set("start", &format!("{t0:.4}"))?;
            m.set("sid", "no")?;
            // แทร็กเสียงที่หน้าดูหนังเลือกไว้ไม่ติดมา (ผู้ช่วยตรวจทานระบบเฟรม ข้อ 7)
            m.set("aid", "auto")?;
            if !open_new(&m, &movie) {
                return Err("mpv เปิดไฟล์หนังไม่สำเร็จ".into());
            }
        }
        if let Some(f) = audio_file.as_deref().filter(|f| Path::new(f).exists()) {
            let have = audio_id(&m, None, true);
            match have {
                Some(id)
                    if m.get("current-tracks/audio/external-filename").as_deref() == Some(f) =>
                {
                    let _ = m.set("aid", &id);
                }
                _ => {
                    m.command(&["audio-add", f, "select"])?;
                    if let Some(id) = audio_id(&m, None, true) {
                        let _ = m.set("aid", &id);
                    }
                }
            }
        } else if let Some(id) = audio_id(&m, audio_ff, false) {
            let _ = m.set("aid", &id);
        }
        let _ = m.set("sub-delay", &format!("{sub_delay:.4}"));
        put_sub(&m, sub.as_deref())?;
        place(m.wnd, x, y, w, h, true);
        m.set("pause", "no")?;
        Ok(())
    })
    .await
    .map_err(|e| e.to_string())?
}

/// เปิดไฟล์ใหม่แทนไฟล์เดิม แล้วรอจนเป็นไฟล์ใหม่จริง (path ตรง ไม่ว่าง มีรายการแทร็ก) ไม่เกิน 10 วินาที
/// loadfile แค่ต่อคิว ไฟล์เดิมยังเปิดอยู่ตอนคำสั่งคืนค่า เดิมดูแค่จำนวนแทร็กแล้วเห็นแทร็กของไฟล์เดิม ใส่ซับหรือเสียงเข้าไฟล์เดิมที่กำลังจะปิด (ผู้ช่วยตรวจทานระบบเฟรม ข้อ 2)
pub(crate) fn open_new(m: &Mpv, movie: &str) -> bool {
    let _ = m.command(&["stop"]);
    let t = Instant::now();
    while m.get("idle-active").as_deref() != Some("yes") && t.elapsed() < Duration::from_secs(3) {
        std::thread::sleep(Duration::from_millis(15));
    }
    if m.command(&["loadfile", movie, "replace"]).is_err() {
        return false;
    }
    let t = Instant::now();
    loop {
        let ok = m.is_open(movie)
            && m.get("idle-active").as_deref() == Some("no")
            && m.get("track-list/count")
                .and_then(|v| v.parse::<i64>().ok())
                .unwrap_or(0)
                > 0;
        if ok {
            return true;
        }
        if t.elapsed() > Duration::from_secs(10) {
            return false;
        }
        std::thread::sleep(Duration::from_millis(30));
    }
}

/// เวลาที่เล่นถึง (วินาทีของไฟล์ นับจาก start_time) จบเรื่องหรือยัง หยุดอยู่ไหม · รันนอกเธรดหลัก หน้าจอถามถี่ได้
#[tauri::command(async)]
pub fn mpv_state() -> MpvState {
    super::mpvwatch::poll_seen();
    let Some(m) = cur() else {
        return MpvState {
            t: None,
            eof: false,
            paused: true,
            drop: 0,
        };
    };
    let n = |k: &str| m.get(k).and_then(|v| v.parse::<u64>().ok()).unwrap_or(0);
    MpvState {
        t: m.get("time-pos").and_then(|v| v.parse().ok()),
        eof: m.get("eof-reached").as_deref() == Some("yes"),
        paused: m.get("pause").as_deref() != Some("no"),
        drop: n("frame-drop-count") + n("decoder-frame-drop-count"),
    }
}

/// ย้ายหรือซ่อนกรอบภาพ (หน้าจอส่งมาเมื่อกรอบวิดีโอขยับ เปลี่ยนขนาด ซูม หรือมีของอื่นเปิดทับ)
#[allow(
    clippy::too_many_arguments,
    reason = "พารามิเตอร์แต่ละตัวเป็นค่าของขั้นตอนนี้โดยตรง รวมเป็นโครงสร้างแล้วอ่านยากกว่าและไม่มีที่อื่นใช้ร่วม (BUGS ข้อ 571.7)"
)]
#[tauri::command]
pub fn mpv_rect(x: i32, y: i32, w: i32, h: i32, show: bool, zoom: f64, pan_x: f64, pan_y: f64) {
    if let Some(m) = cur() {
        m.view(zoom, pan_x, pan_y);
        place(m.wnd, x, y, w, h, show);
    }
}

/// เจาะช่องในหน้าต่างภาพของ mpv ตรงเมนู ดรอปดาวน์ กล่องคำอธิบาย หรือภาพตอนชี้ที่ทับกรอบภาพ หน้าจอข้างใต้เห็นผ่านช่อง หนังเล่นต่อรอบ ๆ
/// holes เป็นจุดจริงของจอ [x, y, กว้าง, สูง, รัศมีมุม] เทียบมุมซ้ายบนของหน้าต่างภาพ · มุมมนเท่ามุมของเมนู มุมจึงเห็นภาพหนัง ไม่เห็นพื้นมืด (BUGS ข้อ 175.75) · ว่าง = เลิกเจาะ (BUGS ข้อ 175.67 เดิมขึ้นภาพนิ่งแทน ภาพค้างทั้งที่เวลาเดิน)
#[tauri::command]
pub fn mpv_holes(holes: Vec<[i32; 5]>) {
    let Some(m) = cur() else { return };
    unsafe {
        let hwnd = m.wnd as HWND;
        HOLES_ON.store(!holes.is_empty(), std::sync::atomic::Ordering::SeqCst);
        CORNER_AT.store(0, std::sync::atomic::Ordering::SeqCst);
        let mut rc: RECT = std::mem::zeroed();
        GetClientRect(hwnd, &mut rc);
        let rgn = CreateRectRgn(0, 0, rc.right.max(1), rc.bottom.max(1));
        // ไม่มีช่องเจาะ เหลือรูเล็ก 1 จุดที่มุมซ้ายบนแทนการคืนเป็นสี่เหลี่ยมเต็ม (BUGS ข้อ 271.6)
        if holes.is_empty() {
            let dot = CreateRectRgn(0, 0, 1, 1);
            CombineRgn(rgn, rgn, dot, RGN_DIFF);
            DeleteObject(dot as _);
            SetWindowRgn(hwnd, rgn, 1);
            return;
        }
        for h in &holes {
            let hr = if h[4] > 0 {
                CreateRoundRectRgn(
                    h[0],
                    h[1],
                    h[0] + h[2] + 1,
                    h[1] + h[3] + 1,
                    h[4] * 2,
                    h[4] * 2,
                )
            } else {
                CreateRectRgn(h[0], h[1], h[0] + h[2], h[1] + h[3])
            };
            CombineRgn(rgn, rgn, hr, RGN_DIFF);
            DeleteObject(hr as _);
        }
        // ระบบเป็นเจ้าของพื้นที่นี้หลังตั้งแล้ว ห้ามลบเอง
        SetWindowRgn(hwnd, rgn, 1);
    }
}

/// ซับที่กำลังแก้เปลี่ยนระหว่างเล่น ใส่ฉบับใหม่
#[tauri::command(async)]
pub fn mpv_sub(sub: Option<String>, sub_delay: f64) -> Result<(), String> {
    match cur() {
        Some(m) => {
            let _ = m.set("sub-delay", &format!("{sub_delay:.4}"));
            put_sub(&m, sub.as_deref())
        }
        None => Ok(()),
    }
}

/// ความดังของ mpv 0 ถึง 200
#[tauri::command(async)]
pub fn mpv_volume(volume: f64) {
    if let Some(m) = cur() {
        let _ = m.set("volume", &format!("{:.1}", volume.clamp(0.0, 200.0)));
    }
}

/// หยุดเล่น ซ่อนกรอบภาพ คืนเวลาที่เล่นถึง · unload ปิดไฟล์ด้วย (เปลี่ยนหนังหรือออกจากหน้า) ไม่งั้นไฟล์ยังเปิดค้างไว้ กดเล่นต่อได้ทันที
#[tauri::command]
pub fn mpv_stop(unload: bool) -> Option<f64> {
    super::mpvwatch::watch_off();
    let m = cur()?;
    let _ = m.set("pause", "yes");
    let t = m.get("time-pos").and_then(|v| v.parse().ok());
    place(m.wnd, 0, 0, 1, 1, false);
    if unload {
        let _ = m.command(&["stop"]);
        if let Ok(mut id) = SUB_ID.lock() {
            *id = None;
        }
    }
    t
}

/// รุ่นทดสอบเท่านั้น ให้ตัวตรวจอ่านค่าของ mpv ตรง ๆ (แทร็กเสียงที่เลือก ซับ ซูม หน้าต่างแสดงอยู่ไหม)
#[cfg(debug_assertions)]
#[tauri::command(async)]
pub fn mpv_dev_props(names: Vec<String>) -> Vec<Option<String>> {
    let Some(m) = cur() else {
        return names.iter().map(|_| None).collect();
    };
    names
        .iter()
        .map(|n| {
            if n == "@visible" {
                return Some(
                    unsafe {
                        windows_sys::Win32::UI::WindowsAndMessaging::IsWindowVisible(m.wnd as HWND)
                            != 0
                    }
                    .to_string(),
                );
            }
            // @in:x,y จุดจริงของจอเทียบมุมซ้ายบนของหน้าต่างภาพ ภาพของ mpv วาดตรงจุดนี้ไหม · false = เป็นช่องที่เจาะ (BUGS ข้อ 175.77 ตัวตรวจคลิกขวารัว ๆ)
            if let Some(xy) = n.strip_prefix("@in:") {
                let mut it = xy.split(',').filter_map(|v| v.trim().parse::<i32>().ok());
                let (x, y) = (it.next()?, it.next()?);
                return Some(
                    unsafe {
                        use windows_sys::Win32::Graphics::Gdi::{
                            CreateRectRgn, DeleteObject, ERROR, GetWindowRgn, PtInRegion,
                        };
                        let rgn = CreateRectRgn(0, 0, 0, 0);
                        let kind = GetWindowRgn(m.wnd as HWND, rgn);
                        let inside = if kind == ERROR {
                            true
                        } else {
                            PtInRegion(rgn, x, y) != 0
                        };
                        DeleteObject(rgn as _);
                        inside
                    }
                    .to_string(),
                );
            }
            if n == "@rect" {
                // ตำแหน่งเทียบมุมซ้ายบนของพื้นที่หน้าต่างโปรแกรม (จุดจริงของจอ) ให้เทียบกับกรอบบนหน้าจอได้ตรง
                use windows_sys::Win32::Foundation::{POINT, RECT};
                let mut r = RECT {
                    left: 0,
                    top: 0,
                    right: 0,
                    bottom: 0,
                };
                let mut p = POINT { x: 0, y: 0 };
                unsafe {
                    windows_sys::Win32::UI::WindowsAndMessaging::GetWindowRect(
                        m.wnd as HWND,
                        &mut r,
                    );
                    let parent =
                        windows_sys::Win32::UI::WindowsAndMessaging::GetParent(m.wnd as HWND);
                    windows_sys::Win32::Graphics::Gdi::ClientToScreen(parent, &mut p);
                }
                return Some(format!(
                    "{},{},{},{}",
                    r.left - p.x,
                    r.top - p.y,
                    r.right - r.left,
                    r.bottom - r.top
                ));
            }
            m.get(n)
        })
        .collect()
}
#[cfg(not(debug_assertions))]
#[tauri::command]
pub fn mpv_dev_props(names: Vec<String>) -> Vec<Option<String>> {
    names.iter().map(|_| None).collect()
}

#[cfg(test)]
#[path = "mpvplay_tests.rs"]
mod tests;
