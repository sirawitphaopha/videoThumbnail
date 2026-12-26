//! โหลดโมเดลก้อนใหญ่ผ่าน curl ของ Windows (BUGS ข้อ 1231 · แบบเดียวกับ ocr/paddle_dl.rs)
//! โหลดลงโฟลเดอร์ .partial ข้างที่เก็บ หยุดหรือเน็ตหลุดแล้วโหลดต่อจากเดิมได้ · SHA-256 ตรงทุกไฟล์แล้วค่อยเปลี่ยนเป็นชื่อจริง
use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::time::Duration;

use sha2::{Digest, Sha256};

use super::models::{Model, Part};
use super::pipe::Tied;
use crate::app::javmeta::fetch_net::{DOH_URL, dns_failed};
use crate::app::tools::tool_command;
use crate::media::probe::hex;
use crate::scene::shots::drain;

const LOOK: Duration = Duration::from_millis(250);
/// ไฟล์ของ whisper.cpp ที่ตัวถอดคำใช้จริง ที่เหลือในชุดเป็นโปรแกรมอื่น
const ENGINE: [&str; 5] = [
    "Release/whisper-cli.exe",
    "Release/whisper.dll",
    "Release/ggml*.dll",
    "Release/cublas*.dll",
    "Release/cudart*.dll",
];

/// ทางออกเน็ตที่ผู้ใช้ตั้งไว้
#[derive(Default)]
pub struct Net {
    pub proxy: String,
}

pub fn system() -> PathBuf {
    let windows = std::env::var_os("SystemRoot").unwrap_or_else(|| "C:\\Windows".into());
    PathBuf::from(windows).join("System32")
}

pub fn partial(dest: &Path) -> PathBuf {
    dest.with_extension("partial")
}

/// share 0 ถึง 1 · over หยุดแล้วส่วนที่โหลดมาเก็บไว้
pub fn get(
    model: &Model,
    dest: &Path,
    net: &Net,
    over: &dyn Fn() -> bool,
    share: &dyn Fn(f64),
) -> Result<(), String> {
    let stage = partial(dest);
    std::fs::create_dir_all(&stage).map_err(|e| format!("สร้างโฟลเดอร์ชั่วคราวไม่ได้ {e}"))?;
    let total = model.size().max(1) as f64;
    let mut before = 0;
    for part in model.parts {
        let file = stage.join(part.name);
        let tell = |have: u64| share(((before + have) as f64 / total).min(0.99));
        one(part, &file, net, over, &tell)?;
        before += part.size;
    }
    if model.unpacked.is_some() {
        for part in model.parts {
            unpack(&stage, part.name)?;
        }
    }
    if !stage.join(model.main).is_file() {
        let _ = std::fs::remove_dir_all(&stage);
        return Err(format!("ไม่เจอ {} ในไฟล์ที่โหลดมา", model.main));
    }
    crate::cover::rename::move_no_replace(&stage, dest)
        .map_err(|problem| format!("ย้ายโมเดลเข้าที่เก็บไม่ได้ {}", problem.title))
}

fn length(file: &Path) -> u64 {
    std::fs::metadata(file).map_or(0, |facts| facts.len())
}

fn sha256(file: &Path) -> Result<String, String> {
    let mut file = std::fs::File::open(file).map_err(|e| format!("เปิดไฟล์ที่โหลดไม่ได้ {e}"))?;
    let mut sum = Sha256::new();
    std::io::copy(&mut file, &mut sum).map_err(|e| format!("อ่านไฟล์ที่โหลดไม่ได้ {e}"))?;
    Ok(hex(&sum.finalize()))
}

/// โหลดไฟล์เดียวจนครบและตรง
fn one(
    part: &Part,
    file: &Path,
    net: &Net,
    over: &dyn Fn() -> bool,
    tell: &dyn Fn(u64),
) -> Result<(), String> {
    if length(file) > part.size {
        // ยาวเกินคือไม่ใช่ไฟล์นี้ โหลดต่อไม่ได้
        std::fs::remove_file(file).map_err(|e| e.to_string())?;
    }
    if length(file) < part.size {
        match curl(part, file, net, over, tell, false) {
            Err(why) if net.proxy.trim().is_empty() && dns_failed(&why) => {
                curl(part, file, net, over, tell, true)
            }
            done => done,
        }
        .map_err(|why| explain(&why))?;
    }
    if sha256(file)?.eq_ignore_ascii_case(part.sha256) {
        return Ok(());
    }
    std::fs::remove_file(file).map_err(|e| e.to_string())?;
    Err("ไฟล์ที่โหลดมาไม่ตรงกับที่ตรวจไว้ ลบทิ้งแล้ว ลองโหลดใหม่อีกครั้ง".into())
}

const STOPPED: &str = "หยุดโหลดแล้ว";

/// ล้มแล้วคืนข้อความดิบของ curl
fn curl(
    part: &Part,
    file: &Path,
    net: &Net,
    over: &dyn Fn() -> bool,
    tell: &dyn Fn(u64),
    ask_cloudflare: bool,
) -> Result<(), String> {
    // ความเร็วต่ำกว่าหนึ่งกิโลไบต์นานหนึ่งนาทีคือหลุด · ลองใหม่เองสามครั้งโดยต่อจากเดิม
    let words = "-sSLf --connect-timeout 30 --speed-limit 1024 --speed-time 60 --retry 3 --retry-delay 2 -A Medikammer -C - -o";
    let mut args: Vec<OsString> = words.split(' ').map(OsString::from).collect();
    args.push(file.into());
    if !net.proxy.trim().is_empty() {
        args.extend(["--proxy".into(), net.proxy.trim().into()]);
    }
    if ask_cloudflare {
        args.extend(["--doh-url".into(), DOH_URL.into()]);
    }
    args.push(part.url.into());
    let mut command = tool_command(&system(), "curl", args);
    command.stdout(Stdio::null()).stderr(Stdio::piped());
    let mut child = Tied::start(&mut command)?;
    let log = child.0.stderr.take().map(drain);
    let status = loop {
        if over() {
            return Err(STOPPED.into());
        }
        if let Some(status) = child.0.try_wait().map_err(|e| e.to_string())? {
            break status;
        }
        tell(length(file));
        std::thread::sleep(LOOK);
    };
    if status.success() {
        return Ok(());
    }
    let log = log.and_then(|log| log.join().ok()).unwrap_or_default();
    let said = String::from_utf8_lossy(&log).trim().to_string();
    let code = status.code().unwrap_or_default();
    Err(format!("{said} (curl {code})"))
}

fn explain(why: &str) -> String {
    let code = |n: u32| why.ends_with(&format!("(curl {n})"));
    if why == STOPPED {
        STOPPED.into()
    } else if [5, 6, 7, 28, 35, 52, 55, 56, 18].into_iter().any(code) {
        "ต่อเน็ตไม่ได้หรือเน็ตหลุดกลางทาง ส่วนที่โหลดมาแล้วเก็บไว้ กดโหลดอีกครั้งเพื่อโหลดต่อ".into()
    } else if code(22) {
        format!("เว็บต้นทางไม่ให้โหลดไฟล์นี้ {why}")
    } else if code(23) {
        "เขียนไฟล์ไม่ได้ ไดรฟ์อาจเต็ม".into()
    } else {
        why.into()
    }
}

/// แตกเฉพาะไฟล์ที่ใช้ แล้วลบไฟล์ zip
fn unpack(stage: &Path, name: &str) -> Result<(), String> {
    let zip = stage.join(name);
    let mut args: Vec<OsString> = vec!["-xf".into(), zip.clone().into(), "-C".into()];
    args.push(stage.into());
    args.extend(["--strip-components".into(), "1".into()]);
    // ชุดที่ไม่ใช้การ์ดจอไม่มีไฟล์ของ CUDA ขอชื่อที่ไม่มีแล้ว tar นับว่าล้ม
    let inside = tool_command(&system(), "tar", ["-tf".into(), OsString::from(&zip)])
        .output()
        .map_err(|e| format!("เปิดไฟล์ zip ไม่ได้ {e}"))?;
    let inside = String::from_utf8_lossy(&inside.stdout).to_lowercase();
    let there = |pattern: &&str| {
        let stem = pattern.split('*').next().unwrap_or_default().to_lowercase();
        inside.lines().any(|line| line.trim().starts_with(&stem))
    };
    args.extend(ENGINE.iter().filter(|p| there(p)).map(OsString::from));
    let out = tool_command(&system(), "tar", args)
        .output()
        .map_err(|e| format!("แตกไฟล์ zip ไม่ได้ {e}"))?;
    if !out.status.success() {
        let said = String::from_utf8_lossy(&out.stderr).trim().to_string();
        return Err(format!("แตกไฟล์ zip ไม่ได้ {said}"));
    }
    std::fs::remove_file(&zip).map_err(|e| e.to_string())
}

#[cfg(test)]
#[path = "fetch_tests.rs"]
mod tests;
