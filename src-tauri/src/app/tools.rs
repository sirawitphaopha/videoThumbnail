//! เรียกเครื่องมือเบื้องหลัง mkvmerge mkvextract mkvpropedit ffmpeg ffprobe MediaInfo
//! เครื่องมืออยู่ในโฟลเดอร์ tools ที่แนบไปกับโปรแกรม (tauri.conf.json bundle.resources)
//! ตอนทดสอบด้วย tauri dev โฟลเดอร์นี้ถูกคัดลอกไปไว้ที่ target/debug/tools

use std::ffi::{OsStr, OsString};
use std::io::Read;
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::{Command, ExitStatus, Output, Stdio};
use std::time::{Duration, Instant};

use serde::Serialize;
use tauri::{AppHandle, Manager};

use crate::app::long_path::{audio_args, mkv_arg};
use crate::app::winutil::no_error_boxes;
use crate::app::{frameserver, twice_labelled};

/// ไม่ให้หน้าต่างดำของเครื่องมือเด้งขึ้นมาทุกครั้งที่เรียก
pub const CREATE_NO_WINDOW: u32 = 0x0800_0000;
/// ความสำคัญต่ำกว่าปกติ เครื่องมือยังใช้ซีพียูเต็มตอนเครื่องว่าง แต่หลีกให้หน้าจอกับโปรแกรมอื่นเมื่อมีงานแย่ง (BUGS ข้อ 196.2)
pub const BELOW_NORMAL_PRIORITY_CLASS: u32 = 0x0000_4000;

/// ชื่อเครื่องมือทั้ง 6 ตัว กับคำสั่งถามเลขรุ่น
pub const TOOLS: [(&str, &str); 6] = [
    ("mkvmerge", "--version"),
    ("mkvextract", "--version"),
    ("mkvpropedit", "--version"),
    ("ffmpeg", "-version"),
    ("ffprobe", "-version"),
    ("MediaInfo", "--Version"),
];

/// ตัวแปลงเสียงที่เปิดที่อยู่ยาวเกิน 259 ตัวเองไม่ได้ (BUGS ข้อ 1413.1) · ffmpeg ffprobe MediaInfo gifski เปิดได้เอง
const AUDIO_TOOLS: [&str; 7] = [
    "flac",
    "lame",
    "opusenc",
    "qaac64",
    "refalac64",
    "wavpack",
    "wvunpack",
];

/// เวลารอสูงสุดของคำสั่งสั้น เช่นถามเลขรุ่น · ครั้งแรกที่ Defender สแกน ffmpeg.exe 228 MB อาจช้าหลายวินาที
pub const SHORT_TIMEOUT: Duration = Duration::from_secs(30);

/// ชื่อไฟล์ชั่วคราวในโฟลเดอร์ tmp ที่กวาดทิ้งตอนเปิดโปรแกรม (งานที่โดนปิดกลางทางหรือไฟดับ) · lib.rs ใช้
/// att- ไฟล์แนบที่หน้า MediaInfo แยกออกมาอ่าน (AUDIT ข้อ 134 · เดิมไม่อยู่ในรายการ ปิดโปรแกรมกลางทางแล้วค้าง)
/// play- เสียงที่ lame กับ Takc ถอดทั้งไฟล์ไว้เล่นในหน้ากราฟ (BUGS ข้อ 164.3) ใช้ถึงปิดโปรแกรม เปิดใหม่กวาดทิ้ง
/// merge- ของงานรวมไฟล์ทุกชนิด เสียง ซับ บท รูปปก และปกที่ดึงออกมาเทียบตอนตรวจ · sizeprobe- ตัวลองแปลงหาขนาด
/// delay-preview- ไฟล์ลองฟังดีเลย์ (AUDIT 2026-12-12 ข้อ 54 · เดิมไม่อยู่ในรายการ ปิดโปรแกรมกลางงานแล้วค้างในไดรฟ์ C)
/// poster- ไฟล์ทำค้างของหน้าใส่โปสเตอร์ · verify- ปกที่ดึงออกมาเทียบตอนตรวจ · decode- ภาพที่ ffmpeg ถอดให้ตัวอ่านรูป (AUDIT 2026-12-12 ข้อ 44)
/// ภาพซับรูป subimg- เป็นของที่เก็บไว้ใช้ซ้ำ มีเพดานของมันเอง (subs/picture_shelf.rs)
pub const TMP_SWEEP: &[&str] = &[
    "merge-",
    "sizeprobe-",
    "delay-preview-",
    "poster-",
    "verify-",
    "decode-",
    "conv-cover-",
    "sub-",
    "att-",
    "play-",
    "cover-raw-",
    "tess-",
    "fontscan-",
    "ocrexp-",
    "imgconv-in-",
    "pgs-prev-",
    "pgs-super-",
    "seconv-",
    "fonts-making-",
];

/// ของค้างจากงานที่โดนปิดกลางทาง · ไฟล์ที่เขียนไม่จบของแคชมีคำว่า .partial · -ปก. คือชื่อเดิมของรูปปกที่ดึงออกมา (BUGS ข้อ 1534)
pub fn is_leftover(name: &str) -> bool {
    TMP_SWEEP.iter().any(|p| name.starts_with(p))
        || name.contains(".partial")
        || name.contains("-ปก.")
}

/// ที่อยู่โฟลเดอร์เครื่องมือของโปรแกรมที่กำลังรัน
pub fn tools_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .resource_dir()
        .map_err(|e| format!("หาโฟลเดอร์ของโปรแกรมไม่เจอ: {e}"))?
        .join("tools");
    Ok(dunce::simplified(&dir).to_path_buf())
}

/// เตรียมคำสั่งของเครื่องมือหนึ่งตัว
/// ส่งที่อยู่ไฟล์แบบเต็มเสมอ (ชื่อที่ขึ้นต้นด้วย @ หรือ - เครื่องมือจะอ่านเป็นคำสั่ง · TECH-REVIEW ข้อ 9)
/// ไม่ตั้งโฟลเดอร์ทำงานเป็นโฟลเดอร์เครื่องมือ ไม่งั้นที่อยู่แบบสั้นที่ส่งพลาดไป จะไปเขียนไฟล์ลงโฟลเดอร์ติดตั้ง
/// (MediaInfo หา LIBCURL.DLL ข้างตัวมันเองได้อยู่แล้ว ไม่ต้องพึ่งโฟลเดอร์ทำงาน)
/// ชุด MKVToolNix เปิดที่อยู่ยาวเกิน 259 ตัวเองไม่ได้ เติมคำนำหน้าให้ตรงนี้ที่เดียว (BUGS ข้อ 856 · long_path.rs)
/// หนังสามมิติที่ ffmpeg ถอดไม่ได้ เติมคำสั่งช่วยให้ตรงนี้ที่เดียว (BUGS ข้อ 1170 · twice_labelled.rs)
/// สคริปต์ AviSynth กับ VapourSynth ต้องบอกชนิดก่อนชื่อไฟล์ เติมให้ตรงนี้เหมือนกัน (BUGS ข้อ 1175 · frameserver.rs)
/// รันความสำคัญต่ำกว่าปกติทุกตัว (BUGS ข้อ 196.2) · งานเล่นภาพหรือเสียงทันทีที่ต้องไม่สะดุด ตั้ง creation_flags(CREATE_NO_WINDOW) ทับคืนเป็นปกติเอง
pub fn tool_command<I, S>(dir: &Path, name: &str, args: I) -> Command
where
    I: IntoIterator<Item = S>,
    S: AsRef<OsStr>,
{
    no_error_boxes();
    let mut cmd = Command::new(dir.join(format!("{name}.exe")));
    if name.starts_with("mkv") {
        cmd.args(args.into_iter().map(|a| mkv_arg(a.as_ref())));
    } else if matches!(name, "ffmpeg" | "ffprobe") {
        let args = args.into_iter().map(|a| a.as_ref().to_os_string());
        let args = frameserver::named(name, &args.collect::<Vec<_>>());
        cmd.args(if name == "ffmpeg" {
            twice_labelled::tamed(args)
        } else {
            args
        });
    } else if AUDIO_TOOLS.contains(&name) {
        let args = args.into_iter().map(|a| a.as_ref().to_os_string());
        cmd.args(audio_args(name, &args.collect::<Vec<_>>()));
    } else {
        cmd.args(args);
    }
    cmd.stdin(Stdio::null())
        .creation_flags(CREATE_NO_WINDOW | BELOW_NORMAL_PRIORITY_CLASS);
    cmd
}

/// รันเครื่องมือหนึ่งตัวจนจบ รับผลทั้งหมดกลับมา · ไม่มีเวลาหมด ใช้ในเทสกับคำสั่งที่รู้ว่าจบเร็ว
#[cfg(test)]
pub fn run_tool<I, S>(dir: &Path, name: &str, args: I) -> std::io::Result<Output>
where
    I: IntoIterator<Item = S>,
    S: AsRef<OsStr>,
{
    tool_command(dir, name, args).output()
}

const NO_ANSWER: &str = "ไม่ตอบภายใน";

/// ข้อผิดพลาดนี้คือเครื่องมือไม่ตอบในเวลา เครื่องทำงานหนักหรือไดรฟ์หลับอยู่ ลองใหม่ได้ ไม่ใช่ไฟล์เสีย (BUGS ข้อ 1109)
pub fn timed_out(why: &str) -> bool {
    why.contains(NO_ANSWER)
}

/// อ่านไฟล์ต่อไม่ได้กลางทาง เช่น ไดรฟ์หลุด · ffmpeg ส่งเท่าที่อ่านได้แล้วบอกว่าสำเร็จ รู้จากข้อความได้ทางเดียว
/// เนื้อไฟล์เสียเองไม่นับ อ่านกี่ครั้งก็ได้เท่าเดิม
pub fn torn<'a>(log: impl IntoIterator<Item = &'a str>) -> bool {
    log.into_iter()
        .any(|line| line.contains("Error during demuxing") && !line.contains("Invalid data"))
}

/// ตัดคำสั่งที่เขียนเป็นบรรทัดเดียวเป็นคำ · ที่อยู่ไฟล์ใส่เองทีหลัง มีช่องว่างได้
pub fn words(line: &str) -> Vec<OsString> {
    line.split_whitespace().map(OsString::from).collect()
}

/// รันเครื่องมือแล้วรอไม่เกิน `timeout` · เกินเวลาตัดทิ้ง ไม่ให้หน้าจอค้าง "กำลังเช็ก…" ตลอดไป
/// (เช่นไฟล์อยู่บนไดรฟ์ USB หรือเครือข่ายที่หลุด) · อ่านท่อผลทั้งสองพร้อมกัน ท่อเต็มแล้วเครื่องมือจะไม่ค้าง
pub fn run_tool_timeout<I, S>(
    dir: &Path,
    name: &str,
    args: I,
    timeout: Duration,
) -> Result<Output, String>
where
    I: IntoIterator<Item = S>,
    S: AsRef<OsStr>,
{
    run_command_timeout(tool_command(dir, name, args), name, timeout)
}

/// แบบเดียวกับ run_tool_timeout แต่รับคำสั่งที่ตั้งค่าเพิ่มแล้ว เช่นตัวแปรสภาพแวดล้อม (Tesseract จำกัดเธรด AUDIT 2026-12-12 ข้อ 69)
pub fn run_command_timeout(
    mut cmd: Command,
    name: &str,
    timeout: Duration,
) -> Result<Output, String> {
    let mut child = cmd
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("เปิด {name} ไม่ได้: {e}"))?;
    // โปรแกรมปิดหรือพังเมื่อไหร่ เครื่องมือตายตาม ไม่ค้างถือไฟล์ (TECH-REVIEW ข้อ 9)
    crate::app::winutil::kill_with_app(&child);
    // ราวกั้น BUGS ข้อ 195.4 เดิม expect ล้มทั้งโปรแกรม · ท่อตั้งเป็น piped ข้างบนแล้วจึงไม่ควรว่าง ว่างเมื่อไหร่ส่งข้อความกลับแทน
    let mut out_pipe = child
        .stdout
        .take()
        .ok_or_else(|| format!("อ่านผลจาก {name} ไม่ได้"))?;
    let mut err_pipe = child
        .stderr
        .take()
        .ok_or_else(|| format!("อ่านข้อผิดพลาดจาก {name} ไม่ได้"))?;
    let out_reader = std::thread::spawn(move || {
        let mut b = Vec::new();
        let _ = out_pipe.read_to_end(&mut b);
        b
    });
    let err_reader = std::thread::spawn(move || {
        let mut b = Vec::new();
        let _ = err_pipe.read_to_end(&mut b);
        b
    });
    let start = Instant::now();
    let status = loop {
        match child.try_wait().map_err(|e| e.to_string())? {
            Some(s) => break s,
            None if start.elapsed() > timeout => {
                let _ = child.kill();
                let _ = child.wait();
                return Err(format!("{name} {NO_ANSWER} {} วินาที", timeout.as_secs()));
            }
            None => std::thread::sleep(Duration::from_millis(30)),
        }
    };
    Ok(Output {
        status,
        stdout: out_reader.join().unwrap_or_default(),
        stderr: err_reader.join().unwrap_or_default(),
    })
}

/// เครื่องมือตอบว่าทำสำเร็จไหม · แต่ละตัวใช้รหัสจบงานต่างกัน (TECH-REVIEW ข้อ 2)
/// MKVToolNix 0 = สำเร็จ · 1 = สำเร็จแต่มีคำเตือน · 2 = พัง
/// ffmpeg ffprobe MediaInfo 0 = สำเร็จ · อย่างอื่น = พัง
/// ห้ามตีรหัส 1 ของ MKVToolNix ว่าพังแล้วย้อนงาน ไม่งั้นจะลบไฟล์ที่เพิ่งเขียนสำเร็จ
pub fn tool_succeeded(name: &str, status: &ExitStatus) -> bool {
    match status.code() {
        Some(0) => true,
        Some(1) => name.starts_with("mkv"),
        _ => false,
    }
}

// แปลข้อผิดพลาดเป็นประโยคไทยอยู่ tool_reason.rs ส่งต่อชื่อเดิมให้ผู้เรียกทุกที่ (BUGS ข้อ 840.1)
pub use crate::app::tool_reason::*;

/// บรรทัดแรกที่ไม่ว่างของผลลัพธ์
fn first_line(bytes: &[u8]) -> String {
    String::from_utf8_lossy(bytes)
        .lines()
        .map(str::trim)
        .find(|l| !l.is_empty())
        .unwrap_or("")
        .to_string()
}

#[derive(Serialize, Clone, Debug)]
pub struct ToolCheck {
    pub name: String,
    pub ok: bool,
    pub version: String,
}

/// เช็กว่าเครื่องมือทั้ง 6 ตัวพร้อมใช้ไหม พร้อมเลขรุ่น
pub fn check_all(dir: &Path) -> Vec<ToolCheck> {
    TOOLS
        .iter()
        .map(
            |(name, arg)| match run_tool_timeout(dir, name, [arg], SHORT_TIMEOUT) {
                Ok(out) if tool_succeeded(name, &out.status) => {
                    let mut version = first_line(&out.stdout);
                    // MediaInfo พิมพ์ชื่อโปรแกรมบรรทัดแรก เลขรุ่นอยู่บรรทัดถัดไป
                    if *name == "MediaInfo" {
                        version = String::from_utf8_lossy(&out.stdout)
                            .lines()
                            .map(str::trim)
                            .filter(|l| !l.is_empty())
                            .collect::<Vec<_>>()
                            .join(" ");
                    }
                    ToolCheck {
                        name: name.to_string(),
                        ok: true,
                        version,
                    }
                }
                Ok(out) => ToolCheck {
                    name: name.to_string(),
                    ok: false,
                    version: output_fail(name, &out, true),
                },
                Err(e) => ToolCheck {
                    name: name.to_string(),
                    ok: false,
                    version: e,
                },
            },
        )
        .collect()
}

#[tauri::command]
pub async fn check_tools(app: AppHandle) -> Result<Vec<ToolCheck>, String> {
    let dir = tools_dir(&app)?;
    tauri::async_runtime::spawn_blocking(move || check_all(&dir))
        .await
        .map_err(|e| e.to_string())
}

/// ลง Icaros แล้วหรือยัง · ดูไฟล์ IcarosConfig.exe ในโฟลเดอร์ติดตั้งมาตรฐาน (Program Files ทั้งสองแบบ)
/// Icaros ทำให้ Windows โชว์โปสเตอร์ใน MKV เป็นไอคอนไฟล์ ไม่ลงก็ใช้โปรแกรมนี้ได้ครบ (สเปกข้อ 9 · ข้อ 10)
pub fn icaros_installed() -> bool {
    ["ProgramFiles", "ProgramW6432", "ProgramFiles(x86)"]
        .iter()
        .filter_map(std::env::var_os)
        .any(|d| {
            Path::new(&d)
                .join("Icaros")
                .join("IcarosConfig.exe")
                .exists()
        })
}

#[tauri::command]
pub fn check_icaros() -> bool {
    icaros_installed()
}

/// เปิดหน้าเว็บของผู้พัฒนา Icaros ในเบราว์เซอร์หลัก · ที่อยู่ตายตัว หน้าจอส่งที่อยู่อื่นมาเปิดไม่ได้
#[tauri::command]
pub fn open_icaros_page(app: AppHandle) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt;
    app.opener()
        .open_url("https://github.com/Xanashi/Icaros", None::<&str>)
        .map_err(|e| format!("เปิดหน้าเว็บไม่ได้: {e}"))
}

/// ผล JSON ของ mkvmerge -J หรือ ffprobe · อ่านไฟล์ไม่ได้บอกสาเหตุเป็นประโยคไทย (BUGS ข้อ 150) เดิมขึ้นข้อความภาษาอังกฤษของตัวอ่าน JSON
/// เปิดไฟล์ไม่ได้ ffprobe ตอบก้อนว่างกับรหัส 1 อ่าน JSON เองแล้วจะได้ว่าไฟล์นี้ไม่มีอะไรเลย ต้องผ่านตัวนี้ทุกที่ (BUGS ข้อ 1526)
/// mkvmerge บอกปัญหาในช่อง errors ของ JSON ส่วน ffprobe บอกทาง stderr
pub fn tool_json(tool: &str, out: &Output) -> Result<serde_json::Value, String> {
    let j: Option<serde_json::Value> = serde_json::from_slice(&out.stdout).ok();
    let mut lines: Vec<String> = j
        .as_ref()
        .and_then(|j| j["errors"].as_array())
        .map(|a| {
            a.iter()
                .filter_map(|e| e.as_str().map(String::from))
                .collect()
        })
        .unwrap_or_default();
    match j {
        Some(j) if tool_succeeded(tool, &out.status) && lines.is_empty() => Ok(j),
        _ => {
            lines.extend(tool_lines(&String::from_utf8_lossy(&out.stderr)));
            Err(explain_fail(tool, &lines, Some(&out.status)).line())
        }
    }
}

#[cfg(test)]
#[path = "tools_tests.rs"]
mod tests;
