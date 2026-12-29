//! เปิด libmpv-2.dll สร้างหน้าต่างภาพ และที่จับคำสั่งของ mpv · แยกจาก mpvplay.rs ตอนจัดบรรทัด (BUGS ข้อ 692 695.1) เนื้อโค้ดยกมาทั้งก้อน
use std::ffi::{CStr, CString, OsStr, c_char, c_int, c_void};
use std::os::windows::ffi::OsStrExt;
use std::time::Duration;

use tauri::{AppHandle, Manager};
use windows_sys::Win32::Foundation::{HMODULE, HWND, LPARAM, LRESULT, WPARAM};
use windows_sys::Win32::System::LibraryLoader::{
    GetModuleHandleW, GetProcAddress, LOAD_WITH_ALTERED_SEARCH_PATH, LoadLibraryExW,
};
use windows_sys::Win32::UI::WindowsAndMessaging::{
    CreateWindowExW, DefWindowProcW, GWL_STYLE, GetWindowLongPtrW, HTTRANSPARENT, RegisterClassW,
    SetWindowLongPtrW, WM_NCHITTEST, WNDCLASSW, WS_CHILD, WS_CLIPCHILDREN, WS_CLIPSIBLINGS,
    WS_DISABLED,
};

use crate::app::tools::tools_dir;
use crate::app::winutil::RawProc;

type FCreate = unsafe extern "C" fn() -> *mut c_void;
type FInit = unsafe extern "C" fn(*mut c_void) -> c_int;
type FSetStr = unsafe extern "C" fn(*mut c_void, *const c_char, *const c_char) -> c_int;
type FCmd = unsafe extern "C" fn(*mut c_void, *mut *const c_char) -> c_int;
type FGetStr = unsafe extern "C" fn(*mut c_void, *const c_char) -> *mut c_char;
type FFree = unsafe extern "C" fn(*mut c_void);

/// ที่จับของ mpv กับคำสั่งที่ใช้ · คัดลอกได้ ถือกุญแจแค่ตอนหยิบ
#[derive(Clone, Copy)]
pub(crate) struct Mpv {
    h: *mut c_void,
    set_prop: FSetStr,
    cmd: FCmd,
    get: FGetStr,
    free: FFree,
    /// หน้าต่างลูกที่ mpv วาดภาพ (HWND เป็นเลข)
    pub(crate) wnd: isize,
}
// client API ของ mpv ปลอดภัยต่อเธรด เรียกจากหลายเธรดพร้อมกันได้
unsafe impl Send for Mpv {}

/// รหัสผิดพลาดของ libmpv เป็นประโยคไทย (BUGS ข้อ 150) · ตาราง mpv_error จาก include/mpv/client.h ใน vendor/mpv
pub(super) fn mpv_reason(code: i32) -> String {
    match code {
        -2 => "หน่วยความจำของเครื่องไม่พอ".into(),
        -7..=-4 => "ค่าที่ตั้งให้ mpv ไม่ถูกต้อง".into(),
        -11..=-8 => "mpv ยังไม่มีค่านี้ เช่นยังเปิดไฟล์ไม่เสร็จ".into(),
        -12 => "คำสั่งที่ส่งให้ mpv ทำงานไม่สำเร็จ".into(),
        -13 => "mpv เปิดไฟล์ไม่ได้ ไฟล์อาจถูกย้าย เสีย หรือเป็นชนิดที่เล่นไม่ได้".into(),
        -14 => "mpv เปิดลำโพงไม่ได้ ลองเช็กอุปกรณ์เสียงของ Windows".into(),
        -15 => "mpv เปิดตัววาดภาพไม่ได้ การ์ดจออาจไม่รองรับ".into(),
        -16 => "ไฟล์นี้ไม่มีภาพหรือเสียงให้เล่น".into(),
        -17 => "mpv ไม่รู้จักชนิดไฟล์นี้".into(),
        -18 | -19 => "mpv รุ่นที่แนบมาทำอย่างนี้ไม่ได้".into(),
        -1 | -3 => "mpv ยังไม่พร้อม ลองปิดแล้วเปิดไฟล์ใหม่".into(),
        c => format!("ซึ่ง mpv ตอบรหัส {c} ที่ไม่มีคำอธิบาย"),
    }
}

fn wide(s: &OsStr) -> Vec<u16> {
    s.encode_wide().chain(std::iter::once(0)).collect()
}
fn cs(s: &str) -> CString {
    CString::new(s.replace('\0', "")).unwrap_or_default()
}

/// ที่อยู่ไฟล์ที่ยาวใกล้ 260 ตัวอักษร ใส่คำนำหน้าให้ mpv เปิดได้ (app/long_path.rs) · สั้นกว่านั้นหรือไม่ใช่ไฟล์บนไดรฟ์ ส่งตามเดิม
fn long_arg(p: &str) -> String {
    crate::app::long_path::prefixed(p).unwrap_or_else(|| p.to_string())
}

impl Mpv {
    /// ไฟล์ที่ mpv เปิดอยู่คือเรื่องนี้ไหม
    pub(crate) fn is_open(&self, movie: &str) -> bool {
        self.get("path")
            .is_some_and(|p| crate::app::long_path::same(&p, movie))
    }
    pub(crate) fn set(&self, name: &str, v: &str) -> Result<(), String> {
        let r = unsafe { (self.set_prop)(self.h, cs(name).as_ptr(), cs(v).as_ptr()) };
        if r < 0 {
            Err(format!("ตั้งค่า {name} ของ mpv ไม่ได้ {}", mpv_reason(r)))
        } else {
            Ok(())
        }
    }
    pub(crate) fn get(&self, name: &str) -> Option<String> {
        let p = unsafe { (self.get)(self.h, cs(name).as_ptr()) };
        if p.is_null() {
            return None;
        }
        let s = unsafe { CStr::from_ptr(p) }.to_string_lossy().to_string();
        unsafe { (self.free)(p as *mut c_void) };
        Some(s)
    }
    /// บอก mpv ให้เริ่มอ่านก่อนเวลาที่จะไป เรียกก่อนสั่งไปแบบตรงเฟรมทุกครั้ง · ไฟล์ .ts กับแผ่นไม่มีดัชนี ไม่บอกแล้วเลยไปคีย์เฟรมถัดไป (BUGS ข้อ 1349)
    pub(crate) fn aim(&self, movie: &str, t: f64) {
        let back = crate::video::seek::player_runway(std::path::Path::new(movie), t);
        let _ = self.set("hr-seek-demuxer-offset", &format!("{back:.3}"));
    }
    pub(crate) fn command(&self, args: &[&str]) -> Result<(), String> {
        // ที่อยู่ไฟล์ยาวเติมคำนำหน้าของ Windows ที่จุดส่งคำสั่งจุดเดียว ทั้งหนัง ซับ เสียงข้างหนัง (BUGS ข้อ 704)
        let is_file = matches!(args.first(), Some(&("loadfile" | "sub-add" | "audio-add")));
        let owned: Vec<CString> = args
            .iter()
            .enumerate()
            .map(|(i, a)| {
                if is_file && i == 1 {
                    cs(&long_arg(a))
                } else {
                    cs(a)
                }
            })
            .collect();
        let mut ptrs: Vec<*const c_char> = owned.iter().map(|c| c.as_ptr()).collect();
        ptrs.push(std::ptr::null());
        let r = unsafe { (self.cmd)(self.h, ptrs.as_mut_ptr()) };
        if r < 0 {
            Err(format!(
                "mpv ทำคำสั่ง {} ไม่ได้ {}",
                args.first().copied().unwrap_or(""),
                mpv_reason(r)
            ))
        } else {
            Ok(())
        }
    }
    /// ซูมกับเลื่อนภาพ (ภาพที่ซูมเกินกรอบ หน้าจอคิดมาให้) · zoom เป็น log2 ของตัวคูณ pan เป็นสัดส่วนของความกว้างหรือสูงของภาพ
    pub(crate) fn view(&self, zoom: f64, pan_x: f64, pan_y: f64) {
        let _ = self.set("video-zoom", &format!("{zoom:.5}"));
        let _ = self.set("video-pan-x", &format!("{pan_x:.5}"));
        let _ = self.set("video-pan-y", &format!("{pan_y:.5}"));
    }
}

/// เมาส์ที่ชี้บนหน้าต่างลูกผ่านลงไป
unsafe extern "system" fn wnd_proc(h: HWND, msg: u32, w: WPARAM, l: LPARAM) -> LRESULT {
    if msg == WM_NCHITTEST {
        return HTTRANSPARENT as LRESULT;
    }
    unsafe { DefWindowProcW(h, msg, w, l) }
}

/// หน้าต่างลูกพื้นดำของหน้าต่างโปรแกรม (สร้างบนเธรดหลักที่มีวงรับข้อความ) ซ่อนไว้ก่อน ปิดรับเมาส์และคีย์บอร์ด
pub(super) fn create_child(parent: isize, ex_style: u32) -> isize {
    unsafe {
        let class = wide(OsStr::new("MovieShelfMpvView"));
        let inst = GetModuleHandleW(std::ptr::null());
        let wc = WNDCLASSW {
            style: 0,
            lpfnWndProc: Some(wnd_proc),
            cbClsExtra: 0,
            cbWndExtra: 0,
            hInstance: inst,
            hIcon: std::ptr::null_mut(),
            hCursor: std::ptr::null_mut(),
            hbrBackground: windows_sys::Win32::Graphics::Gdi::GetStockObject(
                windows_sys::Win32::Graphics::Gdi::BLACK_BRUSH,
            ) as _,
            lpszMenuName: std::ptr::null(),
            lpszClassName: class.as_ptr(),
        };
        RegisterClassW(&wc);
        let title = wide(OsStr::new("mpv"));
        CreateWindowExW(
            ex_style,
            class.as_ptr(),
            title.as_ptr(),
            WS_CHILD | WS_CLIPSIBLINGS | WS_CLIPCHILDREN | WS_DISABLED,
            0,
            0,
            16,
            9,
            parent as HWND,
            std::ptr::null_mut(),
            inst,
            std::ptr::null(),
        ) as isize
    }
}

/// หน้าต่างที่ mpv สร้างไว้ข้างในหน้าต่างลูก ปิดรับเมาส์ด้วย (หน้าต่างที่ปิดรับ Windows ส่งคลิกต่อให้หน้าต่างแม่ ไม่ย้ายโฟกัส)
pub(super) unsafe extern "system" fn disable_one(h: HWND, _: LPARAM) -> i32 {
    unsafe {
        let s = GetWindowLongPtrW(h, GWL_STYLE);
        if s & WS_DISABLED as isize == 0 {
            SetWindowLongPtrW(h, GWL_STYLE, s | WS_DISABLED as isize);
        }
    }
    1
}

pub(crate) fn load(app: &AppHandle) -> Result<Mpv, String> {
    let dir = tools_dir(app)?;
    let dll = dir.join("libmpv-2.dll");
    if !dll.exists() {
        return Err("ไม่มี libmpv-2.dll ในโฟลเดอร์เครื่องมือ ใช้ตัวเล่นแบบ Aegisub แทนได้ในหน้าตั้งค่า".into());
    }
    let lib: HMODULE = unsafe {
        LoadLibraryExW(
            wide(dll.as_os_str()).as_ptr(),
            std::ptr::null_mut(),
            LOAD_WITH_ALTERED_SEARCH_PATH,
        )
    };
    if lib.is_null() {
        return Err(format!(
            "เปิด libmpv-2.dll ไม่ได้ {}",
            crate::app::tools::dll_reason("libmpv-2.dll")
        ));
    }
    let sym = |n: &[u8]| {
        unsafe { GetProcAddress(lib, n.as_ptr()) }.ok_or_else(|| {
            format!(
                "libmpv-2.dll ไม่มีคำสั่ง {}",
                String::from_utf8_lossy(&n[..n.len() - 1])
            )
        })
    };
    // ชนิดฟังก์ชันตรงกับ include/mpv/client.h ของชุดที่แนบ (cdecl บน 64 บิตเป็นแบบเดียวกับ system)
    let (create, init, set_opt, set_prop, cmd, get, free): (
        FCreate,
        FInit,
        FSetStr,
        FSetStr,
        FCmd,
        FGetStr,
        FFree,
    ) = unsafe {
        (
            std::mem::transmute::<RawProc, FCreate>(sym(b"mpv_create\0")?),
            std::mem::transmute::<RawProc, FInit>(sym(b"mpv_initialize\0")?),
            std::mem::transmute::<RawProc, FSetStr>(sym(b"mpv_set_option_string\0")?),
            std::mem::transmute::<RawProc, FSetStr>(sym(b"mpv_set_property_string\0")?),
            std::mem::transmute::<RawProc, FCmd>(sym(b"mpv_command\0")?),
            std::mem::transmute::<RawProc, FGetStr>(sym(b"mpv_get_property_string\0")?),
            std::mem::transmute::<RawProc, FFree>(sym(b"mpv_free\0")?),
        )
    };
    let parent = app
        .get_webview_window("main")
        .ok_or("หาหน้าต่างโปรแกรมไม่เจอ")?
        .hwnd()
        .map_err(|e| e.to_string())?
        .0 as isize;
    // หน้าต่างลูกต้องสร้างบนเธรดหลัก (เธรดนั้นรับข้อความของหน้าต่าง)
    let (tx, rx) = std::sync::mpsc::channel();
    app.run_on_main_thread(move || {
        let _ = tx.send(create_child(parent, 0));
    })
    .map_err(|e| e.to_string())?;
    let wnd = rx
        .recv_timeout(Duration::from_secs(5))
        .map_err(|_| "สร้างกรอบภาพของ mpv ไม่ได้".to_string())?;
    if wnd == 0 {
        return Err("สร้างกรอบภาพของ mpv ไม่ได้".into());
    }
    let h = unsafe { create() };
    if h.is_null() {
        return Err("เปิด mpv ไม่ได้".into());
    }
    let opt = |k: &str, v: &str| unsafe { set_opt(h, cs(k).as_ptr(), cs(v).as_ptr()) };
    for (k, v) in [
        ("config", "no"),
        ("terminal", "no"),
        ("idle", "yes"),
        ("keep-open", "yes"),
        ("osc", "no"),
        ("osd-level", "0"),
        ("input-default-bindings", "no"),
        ("input-vo-keyboard", "no"),
        ("input-cursor", "no"),
        ("input-cursor-passthrough", "yes"),
        ("cursor-autohide", "no"),
        // ไม่ให้ mpv เขียนความคืบหน้าลงปุ่มบนแถบงานของ Windows ลองปิดเป็นค่าแรกของการหาต้นเหตุแถบงานดำ เมาส์หายตอนเล่น (BUGS ข้อ 271.5 175.84 พี่กันสั่ง "ลองเลย")
        ("taskbar-progress", "no"),
        // ห้ามตั้ง d3d11-flip=no หน้าต่างของโปรแกรมไม่มีพื้นให้วาดแบบส่งผ่านหน้าต่างแม่ mpv วาดภาพแต่ไม่ขึ้นจอ กรอบหนังว่างทั้งกรอบ
        // (BUGS ข้อ 175.99 พี่กัน "ไม่มีภาพโว้ย" หลังแคลร์ใส่ค่านี้แก้ข้อ 175.84 จอหรี่ตอนจับภาพหน้าจอ ข้อ 175.84 ยังต้องหาทางอื่น)
        ("hwdec", "auto-safe"),
        ("sub-auto", "no"),
        ("audio-file-auto", "no"),
        ("cover-art-auto", "no"),
        ("save-position-on-quit", "no"),
        ("ytdl", "no"),
        ("embeddedfonts", "yes"),
        ("keepaspect", "yes"),
        ("background-color", "#000000"),
        ("volume-max", "200"),
        // ซับที่กำลังแก้แสดงทุกบรรทัดตามเวลาในไฟล์ ไม่ย้ายหนีขอบภาพเอง (ตรงกับที่ผู้แก้เห็นในโปรแกรมเล่นทั่วไป)
        ("sub-visibility", "yes"),
    ] {
        opt(k, v);
    }
    opt("wid", &wnd.to_string());
    // เปิดหนังแล้วภาพขึ้นเร็วแบบ MPC-HC (BUGS ข้อ 695.1) · คงตัววาดภาพไว้ข้ามเรื่อง ไม่เตรียมการ์ดจอใหม่ทุกครั้ง (หน้าต่างภาพซ่อนอยู่ตอนไม่มีหนัง)
    // และจำโค้ดการ์ดจอที่แปลงแล้วลงเครื่อง เดิมแปลงใหม่ทุกเรื่อง · ลองแล้วภาพแรก 0.48 ถึง 0.66 วินาที เหลือ 0.16 ถึง 0.22
    opt("force-window", "yes");
    if let Ok(d) = app.path().app_local_data_dir() {
        let d = d.join("cache").join("mpv");
        if std::fs::create_dir_all(&d).is_ok() {
            opt("gpu-shader-cache-dir", &d.to_string_lossy());
        }
    }
    // รุ่นทดสอบเขียนบันทึกการทำงานของ mpv ไว้ไล่ตอนเกิดเหตุ (BUGS ข้อ 175.84 จอรอบโปรแกรมดำ เมาส์หาย กดอะไรไม่ได้)
    #[cfg(debug_assertions)]
    {
        let log = crate::video::mpvtools::run_log_path();
        opt("log-file", &log.to_string_lossy());
        opt("msg-level", "all=v");
    }
    let r = unsafe { init(h) };
    if r < 0 {
        return Err(format!("เริ่ม mpv ไม่ได้ {}", mpv_reason(r)));
    }
    Ok(Mpv {
        h,
        set_prop,
        cmd,
        get,
        free,
        wnd,
    })
}
