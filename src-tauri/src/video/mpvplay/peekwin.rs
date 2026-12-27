//! หน้าต่างภาพตัวอย่างบนแถบเวลา ลอยเหนือภาพหนังกับหน้าจอ (BUGS ข้อ 1260)
//! เดิมเจาะช่องในภาพหนังให้เห็นหน้าจอข้างใต้ ช่องกับหน้าจอขยับไม่พร้อมกัน เลื่อนเมาส์เร็วแล้วเห็นกรอบดำ หรือภาพแคบลง
//! หน้าต่างแบบ layered รับพิกเซลกับตำแหน่งในคำสั่งเดียว (UpdateLayeredWindow) สองอย่างจึงขึ้นจอพร้อมกันเสมอ
//! หน้าต่างลูกเป็นแบบ layered ได้เมื่อใบประกาศของโปรแกรมบอกว่ารองรับ Windows 8 ขึ้นไป (src-tauri/app.manifest)
//! ใช้จากเธรดหลักเท่านั้น คำสั่ง Tauri ที่ไม่ใช่ async รันบนเธรดหลัก
#![allow(
    unsafe_code,
    reason = "เรียก Win32 ตรง ไฟล์นี้อยู่ในรายการ unsafe ของราวกั้น BUGS ข้อ 1260"
)]

use std::sync::atomic::{AtomicBool, AtomicIsize, Ordering::SeqCst};

use tauri::ipc::{InvokeBody, Request};
use windows_sys::Win32::Foundation::{HWND, POINT, SIZE};
use windows_sys::Win32::Graphics::Gdi::{
    AC_SRC_ALPHA, AC_SRC_OVER, BI_RGB, BITMAPINFO, BITMAPINFOHEADER, BLENDFUNCTION,
    CreateCompatibleDC, CreateDIBSection, DIB_RGB_COLORS, DeleteDC, DeleteObject, SelectObject,
};
use windows_sys::Win32::UI::WindowsAndMessaging::{
    GetParent, HWND_TOP, SW_HIDE, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SWP_SHOWWINDOW,
    SetWindowPos, ShowWindow, ULW_ALPHA, UpdateLayeredWindow, WS_EX_LAYERED, WS_EX_NOACTIVATE,
    WS_EX_TRANSPARENT,
};

use super::open::create_child;

static WND: AtomicIsize = AtomicIsize::new(0);
static SHOWN: AtomicBool = AtomicBool::new(false);

/// ด้านยาวสุดของภาพที่รับ (จุด) กันค่าเพี้ยนจองหน่วยความจำก้อนใหญ่
const MAX_SIDE: i32 = 2048;
/// หัวข้อมูล x y กว้าง สูง เป็น i32 แบบ little endian
const HEAD: usize = 16;

/// ภาพที่จะวาด ตำแหน่งเป็นจุดจริงของจอ เทียบมุมซ้ายบนของพื้นที่หน้าต่างโปรแกรม
#[derive(Debug, PartialEq)]
struct Pic {
    x: i32,
    y: i32,
    w: i32,
    h: i32,
    /// BGRA คูณความทึบแล้ว ตามที่ UpdateLayeredWindow ต้องการ
    bgra: Vec<u8>,
}

impl Pic {
    /// อ่านจากหัวข้อมูลตามด้วย RGBA ทีละแถว แบบที่ canvas ให้มา
    fn read(body: &[u8]) -> Option<Self> {
        let (head, rgba) = body.split_at_checked(HEAD)?;
        let mut nums = head
            .as_chunks::<4>()
            .0
            .iter()
            .map(|b| i32::from_le_bytes(*b));
        let (x, y, w, h) = (nums.next()?, nums.next()?, nums.next()?, nums.next()?);
        let side = 1..=MAX_SIDE;
        if !side.contains(&w) || !side.contains(&h) {
            return None;
        }
        let bytes = usize::try_from(w).ok()? * usize::try_from(h).ok()? * 4;
        (rgba.len() == bytes).then(|| Self {
            x,
            y,
            w,
            h,
            bgra: premultiplied(rgba),
        })
    }
}

impl TryFrom<Request<'_>> for Pic {
    type Error = &'static str;
    fn try_from(request: Request<'_>) -> Result<Self, Self::Error> {
        match request.body() {
            InvokeBody::Raw(body) => Self::read(body).ok_or("ข้อมูลภาพตัวอย่างไม่ครบ"),
            InvokeBody::Json(_) => Err("ภาพตัวอย่างต้องส่งมาเป็นไบต์"),
        }
    }
}

fn premultiplied(rgba: &[u8]) -> Vec<u8> {
    rgba.as_chunks::<4>()
        .0
        .iter()
        .flat_map(|&[r, g, b, a]| {
            // ปัดเศษแล้วไม่เกิน a จึงอยู่ใน u8 เสมอ
            let by = |c: u8| ((u16::from(c) * u16::from(a) + 127) / 255) as u8;
            [by(b), by(g), by(r), a]
        })
        .collect()
}

/// หน้าต่างที่ภาพหนังต้องอยู่ใต้ ไม่มีภาพตัวอย่างแสดงอยู่คือบนสุดตามปกติ
pub(super) fn above_film() -> HWND {
    if SHOWN.load(SeqCst) {
        WND.load(SeqCst) as HWND
    } else {
        HWND_TOP
    }
}

pub(super) fn hide() {
    if SHOWN.swap(false, SeqCst) {
        // SAFETY: หน้าต่างสร้างครั้งเดียวและอยู่จนปิดโปรแกรม
        unsafe { ShowWindow(WND.load(SeqCst) as HWND, SW_HIDE) };
    }
}

/// วาดภาพและย้ายหน้าต่างในคำสั่งเดียว · false คือ Windows ไม่รับ
fn paint(wnd: HWND, pic: &Pic) -> bool {
    let info = BITMAPINFO {
        bmiHeader: BITMAPINFOHEADER {
            biSize: size_of::<BITMAPINFOHEADER>() as u32,
            biWidth: pic.w,
            // ติดลบคือเรียงจากแถวบนลงล่าง
            biHeight: -pic.h,
            biPlanes: 1,
            biBitCount: 32,
            biCompression: BI_RGB,
            ..Default::default()
        },
        ..Default::default()
    };
    let at = POINT { x: pic.x, y: pic.y };
    let size = SIZE {
        cx: pic.w,
        cy: pic.h,
    };
    let from = POINT { x: 0, y: 0 };
    let blend = BLENDFUNCTION {
        BlendOp: AC_SRC_OVER as u8,
        BlendFlags: 0,
        SourceConstantAlpha: 255,
        AlphaFormat: AC_SRC_ALPHA as u8,
    };
    // SAFETY: bits ชี้ก้อนขนาดกว้างคูณสูงคูณ 4 เท่ากับ bgra ที่ Pic::read ตรวจแล้ว · ของ GDI ทุกชิ้นคืนก่อนออก
    unsafe {
        let dc = CreateCompatibleDC(std::ptr::null_mut());
        let mut bits = std::ptr::null_mut();
        let bmp = CreateDIBSection(
            dc,
            &info,
            DIB_RGB_COLORS,
            &mut bits,
            std::ptr::null_mut(),
            0,
        );
        let ok = !bmp.is_null() && !bits.is_null() && {
            std::ptr::copy_nonoverlapping(pic.bgra.as_ptr(), bits.cast(), pic.bgra.len());
            let old = SelectObject(dc, bmp as _);
            let done = UpdateLayeredWindow(
                wnd,
                std::ptr::null_mut(),
                &at,
                &size,
                dc,
                &from,
                0,
                &blend,
                ULW_ALPHA,
            );
            SelectObject(dc, old);
            done != 0
        };
        DeleteObject(bmp as _);
        DeleteDC(dc);
        ok
    }
}

/// หน้าต่างภาพตัวอย่าง สร้างครั้งแรกที่ใช้ อยู่ในหน้าต่างเดียวกับภาพหนัง
fn window() -> Result<HWND, String> {
    let made = WND.load(SeqCst);
    if made != 0 {
        return Ok(made as HWND);
    }
    let film = super::cur().ok_or("ยังไม่ได้เปิดหนัง")?;
    // SAFETY: หน้าต่างภาพหนังอยู่จนปิดโปรแกรม
    let parent = unsafe { GetParent(film.wnd as HWND) };
    let wnd = create_child(
        parent as isize,
        WS_EX_LAYERED | WS_EX_TRANSPARENT | WS_EX_NOACTIVATE,
    );
    if wnd == 0 {
        return Err("สร้างหน้าต่างภาพตัวอย่างไม่ได้".into());
    }
    WND.store(wnd, SeqCst);
    Ok(wnd as HWND)
}

/// แสดงภาพตัวอย่างตรงตำแหน่งที่ส่งมา · ไม่สำเร็จ หน้าจอกลับไปใช้วิธีเจาะช่อง
#[tauri::command]
pub fn mpv_peek(request: Request<'_>) -> Result<(), String> {
    let pic = Pic::try_from(request)?;
    let wnd = window()?;
    if !paint(wnd, &pic) {
        return Err("Windows ไม่รับภาพตัวอย่าง".into());
    }
    if !SHOWN.swap(true, SeqCst) {
        // SAFETY: wnd เพิ่งวาดสำเร็จ
        unsafe {
            SetWindowPos(
                wnd,
                HWND_TOP,
                0,
                0,
                0,
                0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW,
            )
        };
    }
    Ok(())
}

#[tauri::command]
pub fn mpv_peek_hide() {
    hide();
}

#[cfg(test)]
#[path = "peekwin_tests.rs"]
mod tests;
