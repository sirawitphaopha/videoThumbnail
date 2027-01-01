//! Monkey's Audio (.ape) กับแท็ก APEv2 (แผนเสียงและซับ ขั้น 8 · หน้ากราฟเสียง แปลงเป็นคิว)
//! ชุด SDK ของ Monkey's Audio ไม่มีตัวแปลงแบบคำสั่ง มีแต่ MACDll64.dll · ตัว DLL รุ่น 13.46 ดึงจากตัวติดตั้งของผู้ทำ (ตัวในชุด SDK เป็นไฟล์เก่า 12.36 · vendor/README.md)
//! โปรแกรมเรียก DLL ตรง ffmpeg ถอดเสียงเป็น WAV ส่งทางท่อ อ่านหัว WAV เอาช่อง อัตราสุ่ม ความลึกบิต แล้วป้อนเสียงดิบเข้า c_APECompress_AddData
//! แท็ก APEv2 เขียนเองที่ท้ายไฟล์ ใช้กับ .ape .wv .tak (ทั้งสามชนิดเก็บแท็กแบบเดียวกัน) · DLL มีแค่ตัวเขียนแท็กแบบ ANSI ภาษาไทยเพี้ยน
#![allow(
    unsafe_code,
    reason = "เรียก Win32 หรือ DLL ภายนอกตรง ไฟล์นี้อยู่ในรายการ unsafe ของราวกั้น BUGS ข้อ 195.4"
)]

use std::cell::Cell;
use std::ffi::{OsStr, c_char, c_void};
use std::io::{BufRead, BufReader, Read};
use std::os::windows::ffi::OsStrExt;
use std::path::Path;
use std::process::Stdio;
use std::sync::mpsc;
use std::time::{Duration, Instant};

use crate::app::tools::tool_command;
use crate::audio::encode::{Done, Plan, finished};

// ---------------------------------------------------------------- MACDll64.dll

#[repr(C, packed)]
struct WaveFormatEx {
    tag: u16,
    channels: u16,
    rate: u32,
    avg_bytes: u32,
    block_align: u16,
    bits: u16,
    cb_size: u16,
}

use crate::app::winutil::RawProc;
type FnCreate = unsafe extern "system" fn(*mut i32) -> *mut c_void;
type FnStartW = unsafe extern "system" fn(
    *mut c_void,
    *const u16,
    *const WaveFormatEx,
    i64,
    i32,
    *const c_void,
    i64,
) -> i32;
type FnAddData = unsafe extern "system" fn(*mut c_void, *mut u8, i32) -> i64;
type FnFinish = unsafe extern "system" fn(*mut c_void, *mut u8, i64, i64) -> i32;
type FnDestroy = unsafe extern "system" fn(*mut c_void);
type FnThreads = unsafe extern "system" fn(*mut c_void, i32) -> i32;
type FnVersion = unsafe extern "system" fn() -> *const c_char;

struct Mac {
    lib: windows_sys::Win32::Foundation::HMODULE,
    create: FnCreate,
    start: FnStartW,
    add: FnAddData,
    finish: FnFinish,
    destroy: FnDestroy,
    threads: Option<FnThreads>,
}

impl Drop for Mac {
    fn drop(&mut self) {
        unsafe { windows_sys::Win32::Foundation::FreeLibrary(self.lib) };
    }
}

fn wide(p: &OsStr) -> Vec<u16> {
    p.encode_wide().chain(std::iter::once(0)).collect()
}

fn load_lib(dir: &Path) -> Result<windows_sys::Win32::Foundation::HMODULE, String> {
    use windows_sys::Win32::System::LibraryLoader::{
        LOAD_WITH_ALTERED_SEARCH_PATH, LoadLibraryExW,
    };
    let p = dir.join("MACDll64.dll");
    if !p.exists() {
        return Err("ไม่มี MACDll64.dll ในโฟลเดอร์เครื่องมือ".into());
    }
    let h = unsafe {
        LoadLibraryExW(
            wide(p.as_os_str()).as_ptr(),
            std::ptr::null_mut(),
            LOAD_WITH_ALTERED_SEARCH_PATH,
        )
    };
    if h.is_null() {
        return Err(format!(
            "เปิด MACDll64.dll ไม่ได้ {}",
            crate::app::tools::dll_reason("MACDll64.dll")
        ));
    }
    Ok(h)
}

fn sym(
    h: windows_sys::Win32::Foundation::HMODULE,
    name: &[u8],
) -> Option<unsafe extern "system" fn() -> isize> {
    unsafe { windows_sys::Win32::System::LibraryLoader::GetProcAddress(h, name.as_ptr()) }
}

impl Mac {
    fn load(dir: &Path) -> Result<Mac, String> {
        let lib = load_lib(dir)?;
        let need = |n: &[u8]| {
            sym(lib, n).ok_or_else(|| {
                format!(
                    "MACDll64.dll ไม่มีคำสั่ง {}",
                    String::from_utf8_lossy(&n[..n.len() - 1])
                )
            })
        };
        // ชนิดฟังก์ชันตรงกับ Shared/MACDll.h ของชุด SDK 13.45 · บน 64 บิต __stdcall กับ extern "system" เป็นแบบเดียวกัน
        let m = unsafe {
            Mac {
                lib,
                create: std::mem::transmute::<RawProc, FnCreate>(need(b"c_APECompress_Create\0")?),
                start: std::mem::transmute::<RawProc, FnStartW>(need(b"c_APECompress_StartW\0")?),
                add: std::mem::transmute::<RawProc, FnAddData>(need(b"c_APECompress_AddData\0")?),
                finish: std::mem::transmute::<RawProc, FnFinish>(need(b"c_APECompress_Finish\0")?),
                destroy: std::mem::transmute::<RawProc, FnDestroy>(need(
                    b"c_APECompress_Destroy\0",
                )?),
                threads: sym(lib, b"c_APECompress_SetNumberOfThreads\0")
                    .map(|f| std::mem::transmute::<RawProc, FnThreads>(f)),
            }
        };
        Ok(m)
    }
}

/// รุ่นของ MACDll64.dll เช่น 13.45 · ไม่มีไฟล์หรือเปิดไม่ได้ = None
pub fn version(dir: &Path) -> Result<String, String> {
    let lib = load_lib(dir)?;
    let v = unsafe {
        let r = sym(lib, b"GetLibraryVersionString\0").map(|f| {
            let f = std::mem::transmute::<RawProc, FnVersion>(f);
            let p = f();
            if p.is_null() {
                String::new()
            } else {
                std::ffi::CStr::from_ptr(p).to_string_lossy().to_string()
            }
        });
        windows_sys::Win32::Foundation::FreeLibrary(lib);
        r
    };
    Ok(v.unwrap_or_default())
}

/// รันงานแปลงเป็น .ape · ขั้นแรก ffmpeg ส่ง WAV ทางท่อ · ขั้นที่สองเป็นของ DLL (args = --level N --threads N ไฟล์ปลายทาง)
/// กดหยุด ฆ่า ffmpeg ปิดตัวบีบโดยไม่จบไฟล์ ไฟล์ปลายทางที่ทำค้าง คนเรียกลบเอง
pub fn run(
    dir: &Path,
    ff_dir: &Path,
    plan: &Plan,
    (total_secs, heard): (Option<f64>, &Cell<f64>),
    stop: &dyn Fn() -> bool,
    progress: &mut dyn FnMut(f64),
) -> Result<Done, String> {
    let a = &plan.steps[1].args;
    let arg = |k: &str| {
        a.iter()
            .position(|x| x == k)
            .and_then(|i| a.get(i + 1))
            .and_then(|v| v.parse::<i32>().ok())
    };
    let level = arg("--level").unwrap_or(2000);
    let threads = arg("--threads").unwrap_or(1).max(1);
    let out = a.last().ok_or("ไม่มีไฟล์ปลายทาง")?.clone();
    let mac = Mac::load(dir)?;

    let mut ff = tool_command(
        ff_dir,
        &plan.steps[0].tool,
        plan.steps[0].args.iter().map(OsStr::new),
    )
    .stdout(Stdio::piped())
    .stderr(Stdio::piped())
    .spawn()
    .map_err(|e| format!("เรียก ffmpeg ไม่ได้: {e}"))?;
    crate::app::winutil::kill_with_app(&ff);
    let err = ff.stderr.take().ok_or("อ่านผลของ ffmpeg ไม่ได้")?;
    let (tx, rx) = mpsc::channel::<f64>();
    let reader = std::thread::spawn(move || {
        let mut other = String::new();
        for line in BufReader::new(err).split(b'\n').flatten() {
            let l = String::from_utf8_lossy(&line)
                .trim_end_matches('\r')
                .to_string();
            if let Some(us) = l
                .strip_prefix("out_time_us=")
                .and_then(|v| v.parse::<f64>().ok())
            {
                let _ = tx.send(us);
            } else if !l.contains('=') || l.starts_with('[') {
                other.push_str(&l);
                other.push('\n');
            }
        }
        other
    });
    let from_ff = ff.stdout.take().ok_or("อ่านผลของ ffmpeg ไม่ได้")?;
    let mut pipe = BufReader::with_capacity(1 << 20, from_ff);
    let kill = |ff: &mut std::process::Child| {
        let _ = ff.kill();
        let _ = ff.wait();
    };
    let (ch, rate, bits) = match read_wav_head(&mut pipe) {
        Ok(f) => f,
        Err(e) => {
            kill(&mut ff);
            let msg = reader.join().unwrap_or_default();
            // สาเหตุเป็นประโยคไทยจากข้อความของ ffmpeg (BUGS ข้อ 150)
            let lines = crate::app::tools::tool_lines(&msg);
            let Some(last) = lines.last() else {
                return Ok(Done::Failed(e));
            };
            let f = crate::app::tools::explain_fail("ffmpeg", &lines, None);
            // ยังไม่จบงาน คำว่าจบแล้วแต่ไม่ได้ไฟล์ไม่ตรง ใช้ข้อความของ ffmpeg แทน
            let why = if f.why.ends_with("ไม่ได้ไฟล์ออกมา") {
                format!(
                    "ซึ่งโปรแกรมแปลสาเหตุเป็นภาษาไทยไม่ได้ ({})",
                    crate::app::tools::short_paths(last)
                )
            } else {
                f.why
            };
            return Ok(Done::Failed(format!("ffmpeg ถอดเสียงไม่สำเร็จ {why}")));
        }
    };
    let align = ch as usize * bits as usize / 8;
    let wf = WaveFormatEx {
        tag: 1,
        channels: ch,
        rate,
        avg_bytes: rate * align as u32,
        block_align: align as u16,
        bits,
        cb_size: 0,
    };
    let mut code = 0i32;
    let h = unsafe { (mac.create)(&mut code) };
    if h.is_null() {
        kill(&mut ff);
        return Ok(Done::Failed(format!(
            "สร้างตัวบีบ Monkey's Audio ไม่ได้ {}",
            mac_reason(code)
        )));
    }
    let destroy = |h: *mut c_void| unsafe { (mac.destroy)(h) };
    if let Some(t) = mac.threads {
        unsafe { t(h, threads) };
    }
    let w = wide(OsStr::new(&out));
    // บอกขนาดเสียงสูงสุดล่วงหน้าจากความยาว (เผื่อ 15% กับความเร็วเสียงที่ยืดได้ถึงราว 4%) · ไม่รู้ความยาวใช้ -1 (APE_MAX_AUDIO_BYTES_UNKNOWN)
    // หัวไฟล์ SDK บอกว่าแบบไม่รู้ขนาดรับได้ถึง 2 GB (ผู้ช่วยตรวจขั้น 10 ข้อ 27) · -1 ตัวท้ายให้ตัวบีบสร้างหัว WAV เองตอนถอดกลับ
    let max_bytes: i64 = total_secs.filter(|t| *t > 0.0).map_or(-1, |t| {
        (t * 1.15 * rate as f64 * align as f64) as i64 + (16 << 20)
    });
    let r = unsafe { (mac.start)(h, w.as_ptr(), &wf, max_bytes, level, std::ptr::null(), -1) };
    if r != 0 {
        destroy(h);
        kill(&mut ff);
        return Ok(Done::Failed(format!(
            "เริ่มเขียนไฟล์ .ape ไม่ได้ {}",
            mac_reason(r)
        )));
    }

    let mut buf = vec![0u8; 1 << 20];
    let mut fill = 0usize;
    let mut last = Instant::now() - Duration::from_secs(1);
    loop {
        if stop() {
            destroy(h);
            kill(&mut ff);
            let _ = reader.join();
            return Ok(Done::Cancelled);
        }
        let n = match pipe.read(&mut buf[fill..]) {
            Ok(n) => n,
            Err(e) => {
                destroy(h);
                kill(&mut ff);
                let _ = reader.join();
                return Ok(Done::Failed(format!("อ่านเสียงจาก ffmpeg ไม่ได้: {e}")));
            }
        };
        if n == 0 {
            break;
        }
        fill += n;
        // ป้อนทีละจำนวนเต็มตัวอย่างเสียง เศษที่เหลือรอรอบหน้า
        let whole = fill / align * align;
        if whole > 0 {
            let r = unsafe { (mac.add)(h, buf.as_mut_ptr(), whole as i32) };
            if r != 0 {
                destroy(h);
                kill(&mut ff);
                let _ = reader.join();
                return Ok(Done::Failed(format!(
                    "Monkey's Audio บีบเสียงไม่สำเร็จ {}",
                    mac_reason(r)
                )));
            }
            buf.copy_within(whole..fill, 0);
            fill -= whole;
        }
        let mut us = None;
        while let Ok(v) = rx.try_recv() {
            heard.set(v / 1e6);
            us = Some(v);
        }
        if let (Some(us), Some(total)) = (us, total_secs)
            && total > 0.0
            && last.elapsed() >= Duration::from_millis(100)
        {
            last = Instant::now();
            progress((us / 1e6 / total * 100.0).clamp(0.0, 99.0));
        }
    }
    let st = ff.wait().map_err(|e| e.to_string())?;
    let msg = reader.join().unwrap_or_default();
    if let Some(us) = rx.try_iter().last() {
        heard.set(us / 1e6);
    }
    if !st.success() {
        destroy(h);
        return Ok(Done::Failed(format!(
            "ffmpeg ถอดเสียงไม่สำเร็จ {}",
            crate::app::tools::explain_fail(
                "ffmpeg",
                &crate::app::tools::tool_lines(&msg),
                Some(&st)
            )
            .line()
        )));
    }
    let r = unsafe { (mac.finish)(h, std::ptr::null_mut(), 0, 0) };
    destroy(h);
    if r != 0 {
        return Ok(Done::Failed(format!(
            "ปิดไฟล์ .ape ไม่สำเร็จ {}",
            mac_reason(r)
        )));
    }
    progress(100.0);
    Ok(finished(&msg))
}

/// รหัสผิดพลาดของ MACDll64 เป็นประโยคไทย (BUGS ข้อ 150) · ตาราง APE_ERROR_* จาก Shared/All.h ใน MAC_1346_SDK.zip (vendor/monkeys-audio)
fn mac_reason(code: impl Into<i64>) -> String {
    let code: i64 = code.into();
    match code {
        1000 => "อ่านเสียงต้นทางไม่ได้".into(),
        1001 => "เขียนไฟล์ .ape ไม่ได้ ไดรฟ์อาจเต็ม หลุด หรือเขียนไม่ได้".into(),
        1002 => "เสียงต้นทางเสียหรือเป็นชนิดที่ Monkey's Audio ไม่รับ".into(),
        1003 => "สร้างไฟล์ปลายทางไม่ได้ ที่เก็บอาจเขียนไม่ได้".into(),
        1004 => "เสียงยาวหรือใหญ่เกินที่ Monkey's Audio รับ".into(),
        1005 => "Monkey's Audio ไม่รับความลึกบิตนี้".into(),
        1006 => "Monkey's Audio ไม่รับอัตราสุ่มนี้".into(),
        1007 => "Monkey's Audio ไม่รับจำนวนช่องเสียงนี้".into(),
        1008 => "เสียงสั้นเกินไป".into(),
        1009 | 1010 => "ข้อมูลเสียงเสีย ถอดหรือตรวจค่าไม่ผ่าน".into(),
        1012 | 5000 => "ค่าที่ตั้งให้ตัวบีบไม่ถูกต้อง".into(),
        1013 | 1014 => "Monkey's Audio ไม่รองรับชนิดหรือรุ่นของไฟล์นี้".into(),
        1015 => "ไฟล์ถูกเปิดอยู่ในโปรแกรมอื่น".into(),
        1016 => "Windows ไม่ให้เขียนไฟล์ที่นี่ ต้องใช้สิทธิ์ผู้ดูแล".into(),
        2000 => "หน่วยความจำของเครื่องไม่พอ".into(),
        3000..=3002 => "โหลดไฟล์ DLL ของ Monkey's Audio ไม่ได้ ลองติดตั้งโปรแกรมใหม่".into(),
        4000 => "งานถูกหยุดกลางคัน".into(),
        6000 => "เสียงยาวกว่าที่บอกตัวบีบไว้ล่วงหน้า".into(),
        c => format!("ซึ่ง Monkey's Audio ตอบรหัส {c} ที่ไม่มีคำอธิบาย"),
    }
}

#[cfg(test)]
#[path = "ape_tests.rs"]
mod tests;

// แท็ก APEv2 กับหัวไฟล์ WAV แยกไป ape_tag.rs (BUGS ข้อ 977.7)
pub use super::ape_tag::*;
