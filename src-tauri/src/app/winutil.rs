//! เรื่องเฉพาะของ Windows ที่ Tauri ไม่มีให้
#![allow(
    unsafe_code,
    reason = "เรียก Win32 หรือ DLL ภายนอกตรง ไฟล์นี้อยู่ในรายการ unsafe ของราวกั้น BUGS ข้อ 195.4"
)]

use std::os::windows::fs::OpenOptionsExt;
use std::os::windows::io::AsRawHandle;
use std::path::Path;
use std::sync::{Once, OnceLock};

use windows_sys::Win32::Foundation::{HANDLE, HWND};

/// ชนิดของที่อยู่คำสั่งที่ GetProcAddress คืน (ตัวใน Option ของ FARPROC) · ไฟล์ที่โหลด DLL ใช้เขียนชนิดต้นทางของ transmute ให้ครบ (clippy missing_transmute_annotations)
/// ดึงจาก FARPROC ของ windows-sys แทนการเขียนชนิดตัวชี้คำสั่งเอง ไฟล์ที่ใช้จึงไม่มีบรรทัดชนิดที่มีคำว่า unsafe เพิ่ม ตัวนับราวกั้นไม่ขึ้น (BUGS ข้อ 500.7.9 พี่กันสั่ง แก้ที่โค้ด)
pub type RawProc = <windows_sys::Win32::Foundation::FARPROC as OptionInner>::Inner;

/// ชนิดตัวใน Option ใช้กับ RawProc ข้างบน
pub trait OptionInner {
    type Inner;
}
impl<T> OptionInner for Option<T> {
    type Inner = T;
}
use windows_sys::Win32::Storage::FileSystem::{
    BY_HANDLE_FILE_INFORMATION, GetFileInformationByHandle, GetVolumeInformationByHandleW,
};
use windows_sys::Win32::System::JobObjects::{
    AssignProcessToJobObject, CreateJobObjectW, JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE,
    JOBOBJECT_EXTENDED_LIMIT_INFORMATION, JobObjectExtendedLimitInformation,
    SetInformationJobObject,
};

/// Job Object ตัวเดียวของโปรแกรม ปิดโปรแกรม (หรือโปรแกรมพัง) = Windows ปิด handle ให้ = เครื่องมือในนี้ตายหมด
/// กัน ffmpeg ค้างถือไฟล์ .partial หลังโปรแกรมพัง (TECH-REVIEW ข้อ 9)
/// ใส่เฉพาะเครื่องมือเบื้องหลัง ไม่ใส่โปรแกรมเล่นหนังที่เปิดให้ผู้ใช้ ไม่งั้นปิดชั้นหนังแล้วหนังที่ดูอยู่ปิดตาม
fn tool_job() -> HANDLE {
    *JOB.get_or_init(|| unsafe {
        let h = CreateJobObjectW(std::ptr::null(), std::ptr::null());
        let mut info: JOBOBJECT_EXTENDED_LIMIT_INFORMATION = std::mem::zeroed();
        info.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
        SetInformationJobObject(
            h,
            JobObjectExtendedLimitInformation,
            &info as *const _ as *const core::ffi::c_void,
            std::mem::size_of::<JOBOBJECT_EXTENDED_LIMIT_INFORMATION>() as u32,
        );
        h as usize
    }) as HANDLE
}
static JOB: OnceLock<usize> = OnceLock::new();

/// ผูกเครื่องมือที่เพิ่งเปิดไว้กับโปรแกรม โปรแกรมปิดเมื่อไหร่ เครื่องมือตายตาม
pub fn kill_with_app(child: &std::process::Child) -> bool {
    unsafe { AssignProcessToJobObject(tool_job(), child.as_raw_handle() as HANDLE) != 0 }
}

/// ลดความสำคัญของเธรดที่เรียก งานที่คิดในโปรแกรมเองหลายเธรดต้องไม่แย่งเครื่องจากหน้าจอกับโปรแกรมอื่น
/// idle คือให้โปรแกรมอื่นใช้เครื่องก่อน · ไม่ใช้ระดับต่ำสุดของ Windows เพราะเครื่องเต็มแล้วเธรดนั้นไม่ได้คิวเลย
pub fn lower_this_thread(idle: bool) -> bool {
    use windows_sys::Win32::System::Threading::{
        GetCurrentThread, SetThreadPriority, THREAD_PRIORITY_BELOW_NORMAL, THREAD_PRIORITY_LOWEST,
    };
    let rank = if idle {
        THREAD_PRIORITY_LOWEST
    } else {
        THREAD_PRIORITY_BELOW_NORMAL
    };
    unsafe { SetThreadPriority(GetCurrentThread(), rank) != 0 }
}

/// เครื่องมือที่ขาด dll หรือล้มกลางทาง Windows ต้องไม่เด้งกล่องข้อผิดพลาดขึ้นจอ รหัสจบบอกเหตุอยู่แล้ว
/// ลูกได้โหมดนี้ติดไปตอนเกิด ตั้งครั้งเดียวก่อนเปิดตัวแรก (แผน encode ชั้น 3.2 ผู้ใช้ชี้ x265.exe ที่ไม่มี dll ข้างตัว)
pub fn no_error_boxes() {
    use windows_sys::Win32::System::Diagnostics::Debug::{
        SEM_FAILCRITICALERRORS, SEM_NOGPFAULTERRORBOX, SEM_NOOPENFILEERRORBOX, SetErrorMode,
    };
    static SET: Once = Once::new();
    SET.call_once(|| {
        unsafe {
            SetErrorMode(SEM_FAILCRITICALERRORS | SEM_NOGPFAULTERRORBOX | SEM_NOOPENFILEERRORBOX)
        };
    });
}

/// เปิดโปรแกรมเล่นหนังที่ผู้ใช้ดูเอง ขอแยกออกจาก Job Object ของโปรเซสแม่ก่อน
/// โหมดพัฒนา cargo ครอบชั้นหนังไว้ใน Job ที่ปิดลูกทั้งหมดตอน cargo หยุด สร้าง Rust ใหม่แล้ว MPC-HC ที่ดูอยู่ปิดตาม
/// (BUGS ข้อ 269.2 พี่กันถาม "ตอนปิด dev เเล้วทำไมไปปิด mpc hc เราด้วยล่ะ") · Job ไม่ยอมให้แยก เปิดแบบเดิม
pub fn spawn_free(
    exe: impl AsRef<std::ffi::OsStr>,
    arg: impl AsRef<std::ffi::OsStr>,
) -> std::io::Result<()> {
    use std::os::windows::process::CommandExt;
    const CREATE_BREAKAWAY_FROM_JOB: u32 = 0x0100_0000;
    match std::process::Command::new(exe.as_ref())
        .arg(arg.as_ref())
        .creation_flags(CREATE_BREAKAWAY_FROM_JOB)
        .spawn()
    {
        Ok(_) => Ok(()),
        Err(_) => std::process::Command::new(exe.as_ref())
            .arg(arg.as_ref())
            .spawn()
            .map(|_| ()),
    }
}

/// เลขประจำไฟล์ของ Windows (เลขไดรฟ์ + เลขไฟล์) คงเดิมแม้เปลี่ยนชื่อหรือย้ายในไดรฟ์เดียวกัน
/// ใช้จำว่าไฟล์ที่ชื่อเปลี่ยนใน Explorer คือเรื่องเดิม ประวัติไม่หาย (TECH-REVIEW ข้อ 12)
/// เปิดแบบขออ่านแค่ข้อมูลไฟล์ ยอมให้โปรแกรมอื่นอ่าน เขียน ลบ ไม่ไปกันใคร
pub fn file_id(path: &Path) -> Option<String> {
    numbers(path).map(|(id, _)| id)
}

/// เลขที่เอาไปจำข้ามวันได้ · ไดรฟ์ exFAT กับ FAT32 คิดเลขจากช่องในโฟลเดอร์ ลบเรื่องหนึ่งแล้วเรื่องใหม่ได้เลขเดิม (BUGS ข้อ 1526)
/// None บนไดรฟ์แบบนั้น ให้จำด้วยที่อยู่แทน
pub fn lasting_id(path: &Path) -> Option<String> {
    numbers(path).and_then(|(id, kind)| lasts(&kind).then_some(id))
}

fn lasts(file_system: &str) -> bool {
    matches!(file_system, "NTFS" | "ReFS")
}

/// เลขไฟล์ กับชนิดระบบไฟล์ของไดรฟ์ ถามจากไฟล์ที่เปิดอยู่ตัวเดียวกัน
fn numbers(path: &Path) -> Option<(String, String)> {
    const FILE_READ_ATTRIBUTES: u32 = 0x80;
    let f = std::fs::OpenOptions::new()
        .access_mode(FILE_READ_ATTRIBUTES)
        .share_mode(7)
        .open(path)
        .ok()?;
    let handle = f.as_raw_handle() as HANDLE;
    let mut kind = [0u16; 32];
    unsafe {
        let mut info: BY_HANDLE_FILE_INFORMATION = std::mem::zeroed();
        if GetFileInformationByHandle(handle, &mut info) == 0 {
            return None;
        }
        // ถามชนิดไม่ได้ได้ชื่อว่าง นับเป็นเลขที่จำข้ามวันไม่ได้
        GetVolumeInformationByHandleW(
            handle,
            std::ptr::null_mut(),
            0,
            std::ptr::null_mut(),
            std::ptr::null_mut(),
            std::ptr::null_mut(),
            kind.as_mut_ptr(),
            kind.len() as u32,
        );
        let id = format!(
            "{:08x}-{:08x}{:08x}",
            info.dwVolumeSerialNumber, info.nFileIndexHigh, info.nFileIndexLow
        );
        let kind = kind.split(|c| *c == 0).next().unwrap_or_default();
        Some((id, String::from_utf16_lossy(kind)))
    }
}

/// ไฟล์ exe ของโปรแกรมหลักที่ Windows ใช้เปิดไฟล์นามสกุลนี้ เช่น ".mkv" (TECH-REVIEW ข้อ 14)
/// None = ไม่ได้ตั้งโปรแกรมหลัก · ถามไม่ได้ · หรือได้ของที่ไม่ใช่ไฟล์ exe ที่มีอยู่จริง (แอปแบบ Store บางตัว)
pub fn default_app_for(ext: &str) -> Option<std::path::PathBuf> {
    assoc_exe(ext, 0)
}

/// ที่อยู่โปรแกรมจากชื่อไฟล์ เช่น "vlc.exe" ตามที่ลงทะเบียนไว้กับ Windows (App Paths)
pub fn app_path_for(exe: &str) -> Option<std::path::PathBuf> {
    assoc_exe(exe, windows_sys::Win32::UI::Shell::ASSOCF_OPEN_BYEXENAME)
}

fn assoc_exe(ext: &str, more: u32) -> Option<std::path::PathBuf> {
    use std::os::windows::ffi::OsStrExt;
    // ASSOCF_INIT_IGNOREUNKNOWN ไม่ได้ตั้งโปรแกรมไว้ให้ตอบว่าไม่มี · ไม่ใส่ Windows ตอบเป็นหน้าต่างเลือกโปรแกรมที่จะเปิด (เจอตอนเทส 7 พ.ย. 2569)
    use windows_sys::Win32::UI::Shell::{
        ASSOCF_INIT_IGNOREUNKNOWN, ASSOCF_NOTRUNCATE, ASSOCSTR_EXECUTABLE, AssocQueryStringW,
    };
    let ext: Vec<u16> = std::ffi::OsStr::new(ext)
        .encode_wide()
        .chain(Some(0))
        .collect();
    let mut buf = vec![0u16; 2048];
    let mut len = buf.len() as u32;
    let hr = unsafe {
        AssocQueryStringW(
            ASSOCF_NOTRUNCATE | ASSOCF_INIT_IGNOREUNKNOWN | more,
            ASSOCSTR_EXECUTABLE,
            ext.as_ptr(),
            std::ptr::null(),
            buf.as_mut_ptr(),
            &mut len,
        )
    };
    if hr != 0 {
        return None;
    }
    let n = buf.iter().position(|&c| c == 0).unwrap_or(buf.len());
    let p = std::path::PathBuf::from(String::from_utf16_lossy(&buf[..n]).trim());
    let is_exe = p.extension().is_some_and(|e| e.eq_ignore_ascii_case("exe"));
    (is_exe && p.is_absolute() && p.is_file()).then_some(p)
}

use windows_sys::Win32::UI::WindowsAndMessaging::{
    HWND_BOTTOM, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SetWindowPos,
};

/// แสดงหน้าต่างโดยไม่แย่งโฟกัส แล้วส่งไปอยู่หลังหน้าต่างอื่นทั้งหมด
/// ใช้ตอนแคลร์เปิดโปรแกรมเทส (scripts/dev-app.ps1) ไม่ให้เด้งขึ้นมาบังงานของพี่กัน (พี่กันขอ 6 พ.ย. 2569)
/// ตัวติดตั้งจริงไม่ใช้ เปิดแล้วขึ้นหน้าตามปกติ
///
/// 🔴 ต้องให้ Tauri เป็นคนแสดงหน้าต่าง (w.show) ห้ามใช้ ShowWindow ของ Windows ตรง ๆ
/// ตัวจัดหน้าต่าง tao จำเองว่าหน้าต่างเปิดอยู่ไหม แสดงตรง ๆ แล้ว tao ยังจำว่าซ่อน
/// พอกดขยายหรือย่อ tao เขียนค่าหน้าต่างใหม่แล้วสั่ง SW_HIDE ตามที่จำไว้ หน้าต่างหายไปเหมือนโปรแกรมปิด
/// (tao window_state.rs apply_diff · พี่กันเจอ 7 พ.ย. 2569 *"จริงๆนะะ เรากดขยายจอ เเล้วมันปิดโปรแกรมมมม"*)
/// ไม่ให้แย่งโฟกัสตอนเปิด ตั้งหน้าต่างเป็นแบบไม่รับโฟกัสเฉพาะช่วงแสดง (WS_EX_NOACTIVATE) แล้วคืนค่าทันที
/// เดิมค้างค่านี้ไว้ กดในหน้าต่างแล้วคีย์บอร์ดยังอยู่ที่โปรแกรมเดิม พิมพ์ในช่องไหนก็ไม่เข้า ไปเข้าโปรแกรมอื่นแทน (พี่กันเจอ 9 พ.ย. 2569)
pub fn show_behind(w: &tauri::WebviewWindow) {
    let _ = w.set_focusable(false);
    let _ = w.show();
    if let Ok(h) = w.hwnd() {
        unsafe {
            SetWindowPos(
                h.0 as HWND,
                HWND_BOTTOM,
                0,
                0,
                0,
                0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE,
            );
        }
    }
    let _ = w.set_focusable(true);
}

/// เลขประจำตัวกันขนาดตอนย่อ ใช้กับ SetWindowSubclass (เลขอะไรก็ได้ที่ไม่ซ้ำกับของ wry)
const KEEP_SIZE_ID: usize = 0x4D4B_5A31;

/// ขนาดพื้นที่ด้านในล่าสุดก่อนย่อ (ค่า lparam ของ WM_SIZE ที่ไม่ใช่แบบย่อ ความกว้าง 16 บิตล่าง ความสูง 16 บิตบน) · 0 = ยังไม่เคยเห็น
static LAST_SIZE: std::sync::atomic::AtomicIsize = std::sync::atomic::AtomicIsize::new(0);

/// หน้าต่างย่อลงแถบงานอยู่ ไม่ให้หน้าโปรแกรมหดตาม (BUGS ข้อ 574.1)
/// เดิมย่อหน้าต่างแล้ว Windows ส่งข้อความเปลี่ยนขนาดแบบย่อ (SIZE_MINIMIZED) แนบขนาด 144 × 19 จุดมาด้วย
/// wry ข้ามข้อความแบบย่ออยู่แล้ว แต่ตัวเลือก unstable ของ Tauri (เปิดตั้งแต่รุ่น 0.13.3 ให้หน้าต่างเว็บแบบเบราว์เซอร์ ข้อ 433)
/// ทำให้หน้าเว็บหลักปรับขนาดตามขนาดในข้อความทุกแบบ (tauri-runtime-wry ตอน Resized) หน้าเว็บจึงหดเหลือ 144 × 19
/// (วัดจริง 14 ธ.ค. 2569 หน้าเว็บเห็น innerWidth 144 innerHeight 19 document.hidden ยังเป็น false)
/// สไตล์ที่คิดจากความสูงจอ (ระยะปุ่มเมนูซ้าย ข้อ 360.2 · กฎหน้าต่างเตี้ยกว่า 860) หดเป็นแบบชิดสุด
/// เปิดกลับแล้วเฟรมแรกยังเป็นแบบชิด เมนูยืดกลับให้เห็นแวบหนึ่ง
/// ตอนนี้ข้อความแบบย่อยังส่งต่อตามเดิม (tao ยังรู้ว่าหน้าต่างไม่ขยายเต็มจอแล้ว) แต่ขนาดที่แนบเปลี่ยนเป็นขนาดล่าสุดก่อนย่อ
pub fn keep_size_when_minimized(w: &tauri::WebviewWindow) {
    use windows_sys::Win32::UI::Shell::SetWindowSubclass;
    if let Ok(h) = w.hwnd() {
        unsafe {
            SetWindowSubclass(h.0 as HWND, Some(keep_size_proc), KEEP_SIZE_ID, 0);
        }
    }
}

/// ขนาดที่ส่งต่อให้ tao กับ wry และขนาดล่าสุดที่จำต่อ · แยกจากตัวกรองให้เทสได้โดยไม่ต้องมีหน้าต่าง
/// ข้อความแบบย่อใช้ขนาดล่าสุดก่อนย่อแทน (ยังไม่เคยเห็นขนาดจริงใช้ของเดิม) · แบบอื่นส่งของเดิมแล้วจำไว้
pub(crate) fn size_to_pass(minimized: bool, lparam: isize, last: isize) -> (isize, isize) {
    match (minimized, last) {
        (true, 0) => (lparam, last),
        (true, _) => (last, last),
        (false, _) => (lparam, lparam),
    }
}

/// ตัวกรองข้อความของหน้าต่างหลัก ติดทีหลัง wry จึงได้อ่านก่อน wry กับ tao · ประกาศเป็นฟังก์ชันธรรมดา Rust แปลงเป็นชนิดที่ SetWindowSubclass รับได้เอง
extern "system" fn keep_size_proc(
    hwnd: HWND,
    msg: u32,
    wparam: windows_sys::Win32::Foundation::WPARAM,
    lparam: windows_sys::Win32::Foundation::LPARAM,
    _id: usize,
    _data: usize,
) -> windows_sys::Win32::Foundation::LRESULT {
    use std::sync::atomic::Ordering;
    use windows_sys::Win32::UI::Shell::DefSubclassProc;
    use windows_sys::Win32::UI::WindowsAndMessaging::{SIZE_MINIMIZED, WM_SIZE};
    let mut pass = lparam;
    if msg == WM_SIZE {
        let (out, keep) = size_to_pass(
            wparam == SIZE_MINIMIZED as usize,
            lparam,
            LAST_SIZE.load(Ordering::Relaxed),
        );
        LAST_SIZE.store(keep, Ordering::Relaxed);
        pass = out;
    }
    unsafe { DefSubclassProc(hwnd, msg, wparam, pass) }
}

/// ข้อความ UTF-16 ถึงตัวจบ 0 ตัวแรก ไม่มีตัวจบใช้ทั้งก้อน
pub(crate) fn utf16_until_nul(buf: &[u16]) -> String {
    let n = buf.iter().position(|&c| c == 0).unwrap_or(buf.len());
    String::from_utf16_lossy(&buf[..n])
}

/// ข้อความในคลิปบอร์ดของ Windows · ปุ่มวางในช่องค่า hash (BUGS ข้อ 31)
/// อ่านฝั่ง Rust เพราะ navigator.clipboard.readText ของ WebView2 ขึ้นหน้าต่างขออนุญาต · คลิปบอร์ดไม่มีข้อความได้ข้อความว่าง
#[tauri::command]
pub fn clipboard_text() -> Result<String, String> {
    use windows_sys::Win32::System::DataExchange::{
        CloseClipboard, GetClipboardData, OpenClipboard,
    };
    use windows_sys::Win32::System::Memory::{GlobalLock, GlobalSize, GlobalUnlock};
    const CF_UNICODETEXT: u32 = 13;
    unsafe {
        // โปรแกรมอื่นถือคลิปบอร์ดอยู่ชั่วขณะ ลองซ้ำสั้น ๆ ก่อนบอกว่าเปิดไม่ได้
        let mut opened = false;
        for _ in 0..5 {
            if OpenClipboard(std::ptr::null_mut()) != 0 {
                opened = true;
                break;
            }
            std::thread::sleep(std::time::Duration::from_millis(20));
        }
        if !opened {
            return Err("เปิดคลิปบอร์ดไม่ได้ ลองกดอีกครั้ง".into());
        }
        let h = GetClipboardData(CF_UNICODETEXT);
        let out = if h.is_null() {
            Ok(String::new())
        } else {
            let p = GlobalLock(h as _) as *const u16;
            if p.is_null() {
                Err("อ่านคลิปบอร์ดไม่ได้".into())
            } else {
                // อ่านไม่เกินขนาดของก้อนหน่วยความจำ ข้อความที่โปรแกรมอื่นวางไว้ไม่มีตัวจบ 0 ไม่อ่านเลยขอบ (AUDIT ข้อ 134)
                let units = GlobalSize(h as _) / 2;
                let s = utf16_until_nul(std::slice::from_raw_parts(p, units));
                GlobalUnlock(h as _);
                Ok(s)
            }
        };
        CloseClipboard();
        out
    }
}

/// ภาพลงคลิปบอร์ดของ Windows สองแบบพร้อมกัน (เมนูคลิกขวาบนภาพหน้าแก้ซับ แบบ Aegisub video/frame/copy · BUGS ข้อ 111)
/// แบบ PNG เก็บพื้นโปร่งใสของภาพเฉพาะซับ โปรแกรมอย่าง Word เบราว์เซอร์ Photoshop อ่านแบบนี้ · แบบ DIB 32 บิตให้โปรแกรมเก่าอย่าง Paint
/// hwnd ต้องเป็นหน้าต่างจริง OpenClipboard ด้วยหน้าต่างว่างแล้ว EmptyClipboard ตั้งเจ้าของเป็นว่าง SetClipboardData จะไม่สำเร็จ (เอกสารของ Windows)
pub fn clipboard_image(hwnd: isize, png: &[u8], rgba: &image::RgbaImage) -> Result<(), String> {
    use windows_sys::Win32::Foundation::GlobalFree;
    use windows_sys::Win32::System::DataExchange::{
        CloseClipboard, EmptyClipboard, OpenClipboard, RegisterClipboardFormatW, SetClipboardData,
    };
    use windows_sys::Win32::System::Memory::{
        GMEM_MOVEABLE, GlobalAlloc, GlobalLock, GlobalUnlock,
    };
    const CF_DIB: u32 = 8;
    let (w, h) = rgba.dimensions();
    // หัว BITMAPINFOHEADER 40 ไบต์ ตามด้วยจุดภาพ BGRA เรียงแถวล่างขึ้นบน (ความสูงเป็นบวก)
    let mut dib = Vec::with_capacity(40 + (w * h * 4) as usize);
    for v in [40u32, w] {
        dib.extend_from_slice(&v.to_le_bytes());
    }
    dib.extend_from_slice(&(h as i32).to_le_bytes());
    dib.extend_from_slice(&1u16.to_le_bytes());
    dib.extend_from_slice(&32u16.to_le_bytes());
    for v in [0u32, w * h * 4, 0, 0, 0, 0] {
        dib.extend_from_slice(&v.to_le_bytes());
    }
    for y in (0..h).rev() {
        for x in 0..w {
            let p = rgba.get_pixel(x, y).0;
            dib.extend_from_slice(&[p[2], p[1], p[0], p[3]]);
        }
    }
    // ข้อมูลที่ส่งให้คลิปบอร์ดแล้วเป็นของระบบ · ส่งไม่สำเร็จต้องคืนหน่วยความจำเอง
    // เรียกเฉพาะตอนเปิดคลิปบอร์ดอยู่
    fn put(fmt: u32, data: &[u8]) -> bool {
        unsafe {
            let g = GlobalAlloc(GMEM_MOVEABLE, data.len());
            if g.is_null() {
                return false;
            }
            let p = GlobalLock(g) as *mut u8;
            if p.is_null() {
                GlobalFree(g);
                return false;
            }
            std::ptr::copy_nonoverlapping(data.as_ptr(), p, data.len());
            GlobalUnlock(g);
            if SetClipboardData(fmt, g as _).is_null() {
                GlobalFree(g);
                return false;
            }
            true
        }
    }
    unsafe {
        let mut opened = false;
        for _ in 0..5 {
            if OpenClipboard(hwnd as HWND) != 0 {
                opened = true;
                break;
            }
            std::thread::sleep(std::time::Duration::from_millis(20));
        }
        if !opened {
            return Err("เปิดคลิปบอร์ดไม่ได้ ลองกดอีกครั้ง".into());
        }
        EmptyClipboard();
        let name: Vec<u16> = "PNG".encode_utf16().chain(Some(0)).collect();
        let png_fmt = RegisterClipboardFormatW(name.as_ptr());
        let a = png_fmt != 0 && put(png_fmt, png);
        let b = put(CF_DIB, &dib);
        CloseClipboard();
        if a || b {
            Ok(())
        } else {
            Err("ใส่ภาพลงคลิปบอร์ดไม่ได้".into())
        }
    }
}

#[cfg(test)]
#[path = "winutil_tests.rs"]
mod tests;
