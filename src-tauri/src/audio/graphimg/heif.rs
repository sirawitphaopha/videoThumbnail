//! เรียก heif.dll ของ libheif ตัวจริงที่แนบในโฟลเดอร์เครื่องมือ เขียนไฟล์ HEIC · ย้ายจากโมดูลในไฟล์ graphimg/mod.rs มาเป็นไฟล์ของตัวเอง (BUGS ข้อ 977.7)
//! ส่วนเดียวของ graphimg ที่เรียก DLL ตรง ป้าย unsafe ย้ายตามมาอยู่ที่นี่ ไฟล์แม่ไม่ต้องติดป้ายครอบไฟล์ลูกทั้งหมด
#![allow(
    unsafe_code,
    reason = "เรียก Win32 หรือ DLL ภายนอกตรง ไฟล์นี้อยู่ในรายการ unsafe ของราวกั้น BUGS ข้อ 195.4"
)]
use std::ffi::{CStr, OsStr, c_char, c_int, c_void};
use std::os::windows::ffi::OsStrExt;
use std::path::Path;
use std::ptr::{null, null_mut};
use std::sync::OnceLock;

#[repr(C)]
#[derive(Clone, Copy)]
struct HeifError {
    code: c_int,
    subcode: c_int,
    message: *const c_char,
}
#[repr(C)]
struct Writer {
    api_version: c_int,
    write: unsafe extern "C" fn(*mut c_void, *const c_void, usize, *mut c_void) -> HeifError,
}

const COMPRESSION_HEVC: c_int = 1;
const COLORSPACE_RGB: c_int = 1;
const CHROMA_INTERLEAVED_RGB: c_int = 10;
/// heif_chroma_interleaved_RRGGBB_LE ค่าละ 16 bit ใช้ 10 bit ล่าง (ภาพ HDR ของหน้าเฟรม BUGS ข้อ 170.5 ④)
const CHROMA_INTERLEAVED_RRGGBB_LE: c_int = 14;
const CHANNEL_INTERLEAVED: c_int = 10;
/// heif_color_profile_nclx รุ่น 1 (heif_color.h) · libheif อ่านรหัสสามตัวกับ full_range ตอนเข้ารหัส ค่าพิกัดสีเป็นข้อมูลประกอบ
#[repr(C)]
struct Nclx {
    version: u8,
    primaries: c_int,
    transfer: c_int,
    matrix: c_int,
    full_range: u8,
    xy: [f32; 8],
}

// ชนิดคำสั่งของ libheif ตั้งชื่อไว้ให้ transmute เขียนชนิดต้นทางกับปลายทางครบ (clippy missing_transmute_annotations · BUGS ข้อ 500.4)
type HCtxAlloc = unsafe extern "C" fn() -> *mut c_void;
type HFree = unsafe extern "C" fn(*mut c_void);
type HGetEncoder = unsafe extern "C" fn(*mut c_void, c_int, *mut *mut c_void) -> HeifError;
type HSetQuality = unsafe extern "C" fn(*mut c_void, c_int) -> HeifError;
type HImageCreate = unsafe extern "C" fn(c_int, c_int, c_int, c_int, *mut *mut c_void) -> HeifError;
type HAddPlane = unsafe extern "C" fn(*mut c_void, c_int, c_int, c_int, c_int) -> HeifError;
type HGetPlane = unsafe extern "C" fn(*mut c_void, c_int, *mut c_int) -> *mut u8;
type HEncodeImage = unsafe extern "C" fn(
    *mut c_void,
    *const c_void,
    *mut c_void,
    *const c_void,
    *mut *mut c_void,
) -> HeifError;
type HWrite = unsafe extern "C" fn(*mut c_void, *const Writer, *mut c_void) -> HeifError;
type HNclxAlloc = unsafe extern "C" fn() -> *mut Nclx;
type HNclxFree = unsafe extern "C" fn(*mut Nclx);
type HSetNclx = unsafe extern "C" fn(*mut c_void, *const Nclx) -> HeifError;
struct Lib {
    ctx_alloc: HCtxAlloc,
    ctx_free: HFree,
    get_encoder: HGetEncoder,
    set_quality: HSetQuality,
    encoder_release: HFree,
    image_create: HImageCreate,
    add_plane: HAddPlane,
    get_plane: HGetPlane,
    image_release: HFree,
    encode_image: HEncodeImage,
    write: HWrite,
    nclx_alloc: HNclxAlloc,
    nclx_free: HNclxFree,
    set_nclx: HSetNclx,
}

// เปิดครั้งเดียวแล้วค้างไว้จนปิดโปรแกรม ไม่เปิดจนกว่าจะบันทึก HEIC ครั้งแรก · ถอด DLL ตัวเข้ารหัสออกระหว่างทำงานไม่ปลอดภัย
static LIB: OnceLock<Lib> = OnceLock::new();

fn lib(dir: &Path) -> Result<&'static Lib, String> {
    use windows_sys::Win32::System::LibraryLoader::{
        GetProcAddress, LOAD_WITH_ALTERED_SEARCH_PATH, LoadLibraryExW,
    };
    if let Some(l) = LIB.get() {
        return Ok(l);
    }
    let p = dir.join("heif.dll");
    if !p.exists() {
        return Err("ไม่มี heif.dll ในโฟลเดอร์เครื่องมือ".into());
    }
    let wide: Vec<u16> = OsStr::new(p.as_os_str())
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();
    // หาไฟล์ที่ heif.dll ต้องใช้ในโฟลเดอร์เดียวกันก่อน
    let h = unsafe { LoadLibraryExW(wide.as_ptr(), null_mut(), LOAD_WITH_ALTERED_SEARCH_PATH) };
    if h.is_null() {
        return Err(format!(
            "เปิด heif.dll ไม่ได้ {}",
            crate::app::tools::dll_reason("heif.dll")
        ));
    }
    let need = |n: &str| -> Result<*const (), String> {
        let z = format!("{n}\0");
        unsafe { GetProcAddress(h, z.as_ptr()) }
            .map(|f| f as *const ())
            .ok_or_else(|| format!("heif.dll ไม่มีคำสั่ง {n}"))
    };
    let l = unsafe {
        let init: unsafe extern "C" fn(*mut c_void) -> HeifError =
            std::mem::transmute(need("heif_init")?);
        check(init(null_mut()), "เริ่ม libheif")?;
        Lib {
            ctx_alloc: std::mem::transmute::<*const (), HCtxAlloc>(need("heif_context_alloc")?),
            ctx_free: std::mem::transmute::<*const (), HFree>(need("heif_context_free")?),
            get_encoder: std::mem::transmute::<*const (), HGetEncoder>(need(
                "heif_context_get_encoder_for_format",
            )?),
            set_quality: std::mem::transmute::<*const (), HSetQuality>(need(
                "heif_encoder_set_lossy_quality",
            )?),
            encoder_release: std::mem::transmute::<*const (), HFree>(need("heif_encoder_release")?),
            image_create: std::mem::transmute::<*const (), HImageCreate>(need(
                "heif_image_create",
            )?),
            add_plane: std::mem::transmute::<*const (), HAddPlane>(need("heif_image_add_plane")?),
            get_plane: std::mem::transmute::<*const (), HGetPlane>(need("heif_image_get_plane")?),
            image_release: std::mem::transmute::<*const (), HFree>(need("heif_image_release")?),
            encode_image: std::mem::transmute::<*const (), HEncodeImage>(need(
                "heif_context_encode_image",
            )?),
            write: std::mem::transmute::<*const (), HWrite>(need("heif_context_write")?),
            nclx_alloc: std::mem::transmute::<*const (), HNclxAlloc>(need(
                "heif_nclx_color_profile_alloc",
            )?),
            nclx_free: std::mem::transmute::<*const (), HNclxFree>(need(
                "heif_nclx_color_profile_free",
            )?),
            set_nclx: std::mem::transmute::<*const (), HSetNclx>(need(
                "heif_image_set_nclx_color_profile",
            )?),
        }
    };
    Ok(LIB.get_or_init(|| l))
}

/// ข้อความของ libheif อยู่ในกล่องของมัน ต้องอ่านก่อนคืนกล่อง
fn check(e: HeifError, what: &str) -> Result<(), String> {
    if e.code == 0 {
        return Ok(());
    }
    let msg = if e.message.is_null() {
        String::new()
    } else {
        unsafe { CStr::from_ptr(e.message) }
            .to_string_lossy()
            .into_owned()
    };
    Err(heif_fail(what, e.code, &msg))
}

/// รหัสของ libheif เป็นประโยคไทย (BUGS ข้อ 150) เดิมขึ้น "(รหัส 2.100)" · ตาราง heif_error_code จาก heif_error.h ใน libheif 1.23.7 (vendor/heif) · ข้อความของ libheif ไว้ท้ายในวงเล็บ
pub(super) fn heif_fail(what: &str, code: c_int, msg: &str) -> String {
    let why = match code {
        1 => "หาไฟล์ต้นทางไม่เจอ",
        2 => "ข้อมูลภาพผิดรูปแบบ",
        3 | 4 => "libheif ไม่รองรับชนิดหรือความสามารถนี้",
        6 => "หน่วยความจำของเครื่องไม่พอ",
        7 | 8 | 11 => "ตัวแปลงภาพของ libheif ทำงานไม่ได้ ลองติดตั้งโปรแกรมใหม่",
        9 => "บีบภาพเป็น HEIC ไม่สำเร็จ",
        12 => "งานถูกยกเลิก",
        _ => "libheif ตอบว่าทำไม่ได้",
    };
    if msg.is_empty() {
        format!("{what} ไม่สำเร็จ {why}")
    } else {
        format!("{what} ไม่สำเร็จ {why} ({msg})")
    }
}

unsafe extern "C" fn collect(
    _ctx: *mut c_void,
    data: *const c_void,
    size: usize,
    out: *mut c_void,
) -> HeifError {
    unsafe {
        (&mut *(out as *mut Vec<u8>))
            .extend_from_slice(std::slice::from_raw_parts(data as *const u8, size))
    };
    HeifError {
        code: 0,
        subcode: 0,
        message: c"Success".as_ptr(),
    }
}

fn run(
    l: &Lib,
    ctx: *mut c_void,
    enc: &mut *mut c_void,
    img: &mut *mut c_void,
    rgb: &[u8],
    (w, h): (u32, u32),
    quality: i32,
) -> Result<Vec<u8>, String> {
    let mut out: Vec<u8> = Vec::new();
    unsafe {
        check(
            (l.get_encoder)(ctx, COMPRESSION_HEVC, enc),
            "เปิดตัวเข้ารหัส x265",
        )?;
        check((l.set_quality)(*enc, quality), "ตั้งคุณภาพ")?;
        check(
            (l.image_create)(
                w as c_int,
                h as c_int,
                COLORSPACE_RGB,
                CHROMA_INTERLEAVED_RGB,
                img,
            ),
            "เตรียมรูป",
        )?;
        check(
            (l.add_plane)(*img, CHANNEL_INTERLEAVED, w as c_int, h as c_int, 8),
            "เตรียมพื้นที่รูป",
        )?;
        let mut stride: c_int = 0;
        let plane = (l.get_plane)(*img, CHANNEL_INTERLEAVED, &mut stride);
        if plane.is_null() {
            return Err("เตรียมพื้นที่รูปไม่สำเร็จ".into());
        }
        let row = w as usize * 3;
        for y in 0..h as usize {
            std::ptr::copy_nonoverlapping(
                rgb[y * row..].as_ptr(),
                plane.add(y * stride as usize),
                row,
            );
        }
        check(
            (l.encode_image)(ctx, *img as *const c_void, *enc, null(), null_mut()),
            "เข้ารหัส HEIC",
        )?;
        let writer = Writer {
            api_version: 1,
            write: collect,
        };
        check(
            (l.write)(ctx, &writer, &mut out as *mut Vec<u8> as *mut c_void),
            "เขียนไฟล์ HEIC",
        )?;
    }
    Ok(out)
}

/// รูป RGB ค่าละ 10 bit (0 ถึง 1023) พร้อมรหัสสี CICP (สี การแปลงแสง เมทริกซ์ ช่วงเต็ม) คืนไฟล์ HEIC 10 bit ที่จอ HDR อ่านสีได้ (BUGS ข้อ 170.5 ④)
pub fn encode10(
    dir: &Path,
    rgb10: &[u16],
    w: u32,
    h: u32,
    quality: i32,
    cicp: (u8, u8, u8, bool),
) -> Result<Vec<u8>, String> {
    if rgb10.len() != w as usize * h as usize * 3 {
        return Err("ขนาดข้อมูลรูปไม่ตรงกับความกว้างและความสูง".into());
    }
    let l = lib(dir)?;
    let mut out: Vec<u8> = Vec::new();
    unsafe {
        let ctx = (l.ctx_alloc)();
        if ctx.is_null() {
            return Err("เปิด libheif ไม่สำเร็จ".into());
        }
        let (mut enc, mut img) = (null_mut(), null_mut());
        let nclx = (l.nclx_alloc)();
        let r = (|| -> Result<(), String> {
            if nclx.is_null() {
                return Err("เตรียมข้อมูลสีไม่สำเร็จ".into());
            }
            (*nclx).primaries = cicp.0 as c_int;
            (*nclx).transfer = cicp.1 as c_int;
            (*nclx).matrix = cicp.2 as c_int;
            (*nclx).full_range = cicp.3 as u8;
            check(
                (l.get_encoder)(ctx, COMPRESSION_HEVC, &mut enc),
                "เปิดตัวเข้ารหัส x265",
            )?;
            check((l.set_quality)(enc, quality), "ตั้งคุณภาพ")?;
            check(
                (l.image_create)(
                    w as c_int,
                    h as c_int,
                    COLORSPACE_RGB,
                    CHROMA_INTERLEAVED_RRGGBB_LE,
                    &mut img,
                ),
                "เตรียมรูป",
            )?;
            check(
                (l.add_plane)(img, CHANNEL_INTERLEAVED, w as c_int, h as c_int, 10),
                "เตรียมพื้นที่รูป",
            )?;
            check((l.set_nclx)(img, nclx), "ใส่ข้อมูลสี HDR")?;
            let mut stride: c_int = 0;
            let plane = (l.get_plane)(img, CHANNEL_INTERLEAVED, &mut stride);
            if plane.is_null() {
                return Err("เตรียมพื้นที่รูปไม่สำเร็จ".into());
            }
            let row = w as usize * 3;
            for y in 0..h as usize {
                let dst = plane.add(y * stride as usize);
                for (i, v) in rgb10[y * row..(y + 1) * row].iter().enumerate() {
                    let b = v.min(&1023).to_le_bytes();
                    *dst.add(i * 2) = b[0];
                    *dst.add(i * 2 + 1) = b[1];
                }
            }
            check(
                (l.encode_image)(ctx, img as *const c_void, enc, null(), null_mut()),
                "เข้ารหัส HEIC",
            )?;
            let writer = Writer {
                api_version: 1,
                write: collect,
            };
            check(
                (l.write)(ctx, &writer, &mut out as *mut Vec<u8> as *mut c_void),
                "เขียนไฟล์ HEIC",
            )
        })();
        if !nclx.is_null() {
            (l.nclx_free)(nclx);
        }
        if !img.is_null() {
            (l.image_release)(img);
        }
        if !enc.is_null() {
            (l.encoder_release)(enc);
        }
        (l.ctx_free)(ctx);
        r?;
    }
    Ok(out)
}

/// รับรูป RGB 8 bit คืนไฟล์ HEIC ทั้งไฟล์ · libheif แปลงเป็น YCbCr 4:2:0 กับจัดการด้านคี่เอง
pub fn encode(dir: &Path, rgb: &[u8], w: u32, h: u32, quality: i32) -> Result<Vec<u8>, String> {
    if rgb.len() != w as usize * h as usize * 3 {
        return Err("ขนาดข้อมูลรูปไม่ตรงกับความกว้างและความสูง".into());
    }
    let l = lib(dir)?;
    unsafe {
        let ctx = (l.ctx_alloc)();
        if ctx.is_null() {
            return Err("เปิด libheif ไม่สำเร็จ".into());
        }
        let (mut enc, mut img) = (null_mut(), null_mut());
        let r = run(l, ctx, &mut enc, &mut img, rgb, (w, h), quality);
        if !img.is_null() {
            (l.image_release)(img);
        }
        if !enc.is_null() {
            (l.encoder_release)(enc);
        }
        (l.ctx_free)(ctx);
        r
    }
}
