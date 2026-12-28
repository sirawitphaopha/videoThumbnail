//! ไฟล์ที่ผู้ใช้ชี้เป็นตัวเข้ารหัสตัวไหน รุ่นอะไร มีค่าอะไรเพิ่มจากต้นฉบับ (BUGS ข้อ 1154)
//! 🔴 ไฟล์ที่มีหน้าต่างไม่รันเลย ดูจากหัวไฟล์ก่อน ผู้ใช้ชี้ผิดไฟล์แล้วโปรแกรมแปลกหน้าต้องไม่เด้งขึ้นจอ
//! เลขรุ่นถามด้วย --version ทุกตัว ยกเว้น aomenc ที่ไม่มีตัวเลือกนี้ รุ่นอยู่ใน --help
use std::ffi::OsString;
use std::io::{Read, Seek, SeekFrom};
use std::path::Path;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::time::{Duration, Instant};

use super::super::proc::{self, End, Log};
use super::super::{Ctx, fields};
use super::tongue::{CHATTER, Tongue, of};

/// ถามรุ่นกับ help ตอบในเสี้ยววินาทีทุกตัว นานกว่านี้คือค้าง
/// เผื่อไว้มากเพราะเครื่องที่งานอื่นใช้ซีพียูเต็ม โปรแกรมสั้น ๆ รอคิวเกินสิบวินาทีได้ (เจอตอนเทส) ผู้ใช้กดยกเลิกได้ตลอด
const PATIENCE: Duration = Duration::from_secs(60);
/// help ที่ยาวสุดราวหนึ่งพันบรรทัด พิมพ์มากกว่านี้มากคือไม่ใช่ตัวเข้ารหัส
const MOST_LINES: usize = 5000;

/// ตัวเข้ารหัสที่รู้จักแล้ว
#[derive(Clone, Debug, PartialEq)]
pub struct Identity {
    pub codec: &'static str,
    pub name: String,
    pub version: String,
    pub modded: bool,
    pub adds: Vec<String>,
    pub switches: Vec<String>,
}

/// ถามแล้วไม่ได้คำตอบที่ใช้ได้
#[derive(Debug, PartialEq)]
pub enum No {
    /// ผู้ใช้กดยกเลิก
    Stopped,
    Why(String),
}

impl From<String> for No {
    fn from(why: String) -> Self {
        Self::Why(why)
    }
}

pub fn file_name(path: &Path) -> String {
    path.file_name()
        .unwrap_or_default()
        .to_string_lossy()
        .to_string()
}

/// อ่านรุ่นอย่างเดียว ใช้ตอนเริ่มแปลง · dll ข้างตัวมันเปลี่ยนได้โดยที่ไฟล์ exe เหมือนเดิม
pub fn version(path: &Path, cx: &Ctx) -> Result<(&'static str, String, String), No> {
    let name = file_name(path);
    console_program(path).map_err(No::Why)?;
    let said = ask(path, "--version", cx, PATIENCE)?;
    if let Some(found) = who(&said) {
        return Ok(found);
    }
    if said.iter().any(|l| l.contains("vvencapp")) {
        return Err(No::Why(NO_H266.into()));
    }
    // aomenc กับ vpxenc ตอบเหมือนกันว่าไม่รู้จักตัวเลือกนี้
    if said.iter().any(|l| l.contains("Unrecognized option")) {
        let help = ask(path, "--help", cx, PATIENCE)?;
        if let Some(v) = help.iter().find_map(|l| l.split_once("AV1 Encoder v")) {
            return Ok(("aom", "aomenc".into(), first_word(v.1)));
        }
    }
    Err(No::Why(format!(
        "{name} ไม่ใช่ตัวเข้ารหัสที่โปรแกรมรู้จัก เพิ่มได้ x264 x265 SvtAv1EncApp aomenc และ rav1e"
    )))
}

pub const NO_H266: &str =
    "H.266 ใช้ได้เฉพาะตัวที่แนบมากับโปรแกรม เพราะไฟล์ที่ตัวต้นฉบับเขียนไม่มีเวลาของเฟรม รวมกับเสียงแล้วเฟรมหาย";

/// รู้ทุกอย่างที่ต้องจดลงรายชื่อ
pub fn identify(path: &Path, cx: &Ctx) -> Result<Identity, No> {
    let (codec, name, version) = version(path, cx)?;
    let tongue = of(codec).ok_or_else(|| No::Why(NO_H266.into()))?;
    let (adds, switches) = added(tongue, &ask(path, tongue.help, cx, PATIENCE)?);
    let modded = !adds.is_empty() || name.contains("Mod") || name.starts_with("SVT-AV1-");
    Ok(Identity {
        codec,
        name,
        version,
        modded,
        adds,
        switches,
    })
}

fn first_word(text: &str) -> String {
    text.split_whitespace().next().unwrap_or("").to_string()
}

/// ชนิด ชื่อ และรุ่นจากที่ --version ตอบ
pub(super) fn who(said: &[String]) -> Option<(&'static str, String, String)> {
    // x265 [info]: HEVC encoder version 4.3+22 [Mod by Patman] กับ x264 0.165.3223 [Mod by Patman]
    let split = |text: &str| match text.split_once(" [") {
        Some((v, by)) => (
            v.trim().to_string(),
            format!(" {}", by.trim_end_matches(']').trim()),
        ),
        None => (text.trim().to_string(), String::new()),
    };
    said.iter().find_map(|line| {
        if let Some((_, rest)) = line.split_once("HEVC encoder version ") {
            let (v, by) = split(rest);
            return Some(("x265", format!("x265{by}"), v));
        }
        if let Some(rest) = line.strip_prefix("x264 0.") {
            let (v, by) = split(rest);
            return Some(("x264", format!("x264{by}"), format!("0.{v}")));
        }
        if let Some(rest) = line.strip_prefix("rav1e ") {
            return Some(("rav1e", "rav1e".into(), first_word(rest)));
        }
        let (name, rest) = line.split_once(" v")?;
        (name.starts_with("SVT-AV1") && !name.contains(' '))
            .then(|| ("svt-av1", name.to_string(), first_word(rest)))
    })
}

/// ค่าที่ help มีแต่ต้นฉบับไม่มี กับตัวไหนเป็นสวิตช์
pub(super) fn added(tongue: &Tongue, help: &[String]) -> (Vec<String>, Vec<String>) {
    let sheet = fields::of(tongue.codec);
    let known = |name: &str| {
        CHATTER.contains(&name)
            || tongue.usual.contains(&name)
            || sheet.is_some_and(|s| s.exact(name).is_some())
    };
    let (mut adds, mut switches) = (vec![], vec![]);
    for (name, switch) in help.iter().flat_map(|l| options(l)) {
        if known(&name) || adds.contains(&name) {
            continue;
        }
        if switch {
            switches.push(name.clone());
        }
        adds.push(name);
    }
    adds.sort();
    switches.sort();
    (adds, switches)
}

/// ชื่อค่าที่บรรทัดนี้ของ help แนะนำ กับเป็นสวิตช์ไหม เช่น `   --[no-]auto-aq    Automatically …`
/// ชื่อที่ถูกพูดถึงในคำอธิบายไม่นับ คำอธิบายห่างจากชื่ออย่างน้อยสองช่อง
fn options(line: &str) -> Vec<(String, bool)> {
    let indent = line.len() - line.trim_start().len();
    let line = line.trim_start();
    // ย่อหน้าลึกกว่านี้คือคำอธิบายที่ขึ้นบรรทัดใหม่ aomenc ย่อชื่อค่าไว้ลึกสุดที่ 12 ช่อง
    if indent > 16 || !line.starts_with('-') {
        return vec![];
    }
    let lead = line.split("  ").next().unwrap_or(line);
    lead.split([' ', ',', '/'])
        .filter_map(|w| {
            let long = w.strip_prefix("--")?;
            let pair = long
                .strip_prefix("[no-]")
                .or_else(|| long.strip_prefix("no-"));
            let name = pair.unwrap_or(long);
            // help ของ x265 เขียน --[no-]-hrd-concat ขีดเกินมาหนึ่งขีด
            let name = name.trim_start_matches('-').split(['=', '<', '[']).next()?;
            let plain = !name.is_empty()
                && name
                    .chars()
                    .all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_'));
            // --[no-]slices <integer> มีทั้งสองแบบ มีช่องให้ใส่ค่าคือไม่ใช่สวิตช์
            plain.then(|| (name.to_string(), pair.is_some() && !lead.contains('<')))
        })
        .collect()
}

/// ถามหนึ่งครั้ง ได้ทุกบรรทัดที่พิมพ์ · จบด้วยรหัสไหนก็อ่าน help ของ x265 จบด้วยรหัส 1
fn ask(path: &Path, option: &str, cx: &Ctx, patience: Duration) -> Result<Vec<String>, No> {
    let name = file_name(path);
    let started = Instant::now();
    let late = || started.elapsed() > patience;
    let heard = AtomicUsize::new(0);
    let endless = || heard.load(Ordering::Relaxed) > MOST_LINES;
    let stop = || (cx.stop)() || late() || endless();
    let dir = path.parent().unwrap_or(path);
    let stem = path.file_stem().unwrap_or_default().to_string_lossy();
    let mut said = vec![];
    let limited = Ctx {
        tools: dir,
        stop: &stop,
        ..*cx
    };
    let end = proc::run(&limited, dir, &stem, &[OsString::from(option)], &mut |l| {
        if heard.fetch_add(1, Ordering::Relaxed) < MOST_LINES {
            said.push(l.trim_end().to_string());
        }
    })
    .map_err(No::Why)?;
    let log: Log = match end {
        End::Cancelled if (cx.stop)() => return Err(No::Stopped),
        End::Cancelled if endless() => {
            return Err(No::Why(format!("{name} พิมพ์ข้อความไม่หยุด จึงไม่ใช่ตัวเข้ารหัส")));
        }
        End::Cancelled => {
            return Err(No::Why(format!(
                "{name} ไม่ตอบภายใน {} วินาที จึงใช้ไม่ได้",
                patience.as_secs()
            )));
        }
        // ถามวิธีใช้ ตัวเข้ารหัสบางตัวตอบทางช่องข้อผิดพลาด
        End::Clean(log) | End::Flawed(log) => log,
        End::Failed(f) => {
            if let Some(why) = f.code.and_then(|c| never_started(&name, c)) {
                return Err(No::Why(why));
            }
            said.extend(f.lines);
            return Ok(said);
        }
    };
    said.extend(log.lines().cloned());
    Ok(said)
}

/// รหัสที่ Windows ตอบเมื่อโปรแกรมเปิดไม่ขึ้นเลย
pub(super) fn never_started(name: &str, code: i32) -> Option<String> {
    Some(match code as u32 {
        0xC000_0135 => {
            format!("เปิด {name} ไม่ได้ เพราะขาดไฟล์ dll ที่ตัวนี้ต้องใช้ วางไฟล์ให้ครบข้าง {name} แล้วเพิ่มใหม่")
        }
        0xC000_0139 | 0xC000_0138 => {
            format!("เปิด {name} ไม่ได้ เพราะไฟล์ dll ข้างตัวเป็นคนละรุ่นกัน วางชุดที่มาด้วยกันแล้วเพิ่มใหม่")
        }
        0xC000_001D => format!("{name} ใช้คำสั่งที่ซีพียูเครื่องนี้ไม่มี หารุ่นที่ทำมาสำหรับซีพียูทั่วไป"),
        0xC000_0005 => format!("{name} ล้มทันทีที่เปิด ไฟล์อาจเสียหรือโหลดมาไม่ครบ"),
        _ => return None,
    })
}

/// หัวไฟล์ PE บอกว่าเป็นโปรแกรมแบบข้อความ · ตัวเข้ารหัสทุกตัวเป็นแบบนี้
fn console_program(path: &Path) -> Result<(), String> {
    let name = file_name(path);
    if !path.is_file() {
        return Err(format!("หาไฟล์ {name} ไม่เจอ"));
    }
    let named = path
        .extension()
        .is_some_and(|e| e.eq_ignore_ascii_case("exe"));
    // อ่านหัวไฟล์ไม่ถึงคือไฟล์สั้นเกินกว่าจะเป็นโปรแกรม
    match pe_head(path).ok().flatten().filter(|_| named) {
        // 3 คือโปรแกรมแบบข้อความ
        Some(3) => Ok(()),
        Some(_) => Err(format!(
            "{name} เป็นโปรแกรมที่มีหน้าต่าง ไม่ใช่ตัวเข้ารหัส เพิ่มได้ x264 x265 SvtAv1EncApp aomenc และ rav1e"
        )),
        None => Err(format!(
            "{name} ไม่ใช่ไฟล์โปรแกรมของ Windows เลือกไฟล์ที่ลงท้ายด้วย .exe"
        )),
    }
}

/// ชนิดของโปรแกรมในหัวไฟล์ ไม่ใช่ไฟล์โปรแกรมได้ None
fn pe_head(path: &Path) -> std::io::Result<Option<u16>> {
    let mut file = std::fs::File::open(path)?;
    let mut at = |from: u64, n: usize| -> std::io::Result<Vec<u8>> {
        let mut bytes = vec![0; n];
        file.seek(SeekFrom::Start(from))?;
        file.read_exact(&mut bytes)?;
        Ok(bytes)
    };
    if at(0, 2)? != b"MZ" {
        return Ok(None);
    }
    let pe = at(0x3C, 4)?
        .iter()
        .rev()
        .fold(0u64, |n, b| (n << 8) | u64::from(*b));
    if at(pe, 4)? != b"PE\0\0" {
        return Ok(None);
    }
    // หัว COFF 20 ไบต์ ช่องนี้อยู่ที่ 68 ของหัวถัดไปทั้ง 32 และ 64 บิต
    let kind = at(pe + 24 + 68, 2)?;
    Ok(kind
        .first()
        .zip(kind.get(1))
        .map(|(a, b)| u16::from_le_bytes([*a, *b])))
}

#[cfg(test)]
#[path = "probe_tests.rs"]
mod tests;
