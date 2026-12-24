//! ลองเข้ารหัสภาพทดสอบก่อนรับ exe เข้ารายชื่อ 8 กับ 10 บิต นับเฟรมที่ออกมา (BUGS ข้อ 1154 · แผน encode ชั้น 3.2 · รายงานข้อ 10.11.8)
//! เดินทางเดียวกับตอนแปลงจริงทุกขั้น ท่อ คำสั่ง และตัวนับ ตัวที่ผ่านที่นี่จึงไม่ไปล้มกลางคิวเพราะใช้ท่อไม่ได้
use std::path::Path;
use std::time::{Duration, Instant};

use super::super::proc::End;
use super::super::scratch::Scratch;
use super::super::source::PROBE_TIMEOUT;
use super::super::{Ctx, Step};
use super::EncoderExe;
use super::pipe::{self, Pipe};
use super::probe::No;
use super::tongue::{Tongue, say};
use crate::app::tools::{run_tool_timeout, tool_succeeded};

/// เฟรมของภาพทดสอบ
const FRAMES: u64 = 24;
/// ภาพเล็กหนึ่งวินาทีเสร็จในไม่กี่วินาทีแม้กับตัวที่ช้าสุด นานกว่านี้คือค้าง · เผื่อเครื่องที่งานอื่นใช้ซีพียูเต็มเหมือน probe.rs
const PATIENCE: Duration = Duration::from_secs(180);

/// ลองทั้งสองบิต ผ่านคือได้ครบทุกเฟรมทั้งคู่
pub fn try_out(exe: &EncoderExe, tongue: &Tongue, cx: &Ctx) -> Result<(), No> {
    let scratch = Scratch::new(cx.work, "exe", cx.work)?;
    for (bits, pct) in [(8, 40.0), (10, 75.0)] {
        (cx.emit)(Step {
            phase: format!("กำลังลองเข้ารหัสภาพ {bits} บิตด้วย {}", exe.name),
            pct,
            ..Step::default()
        });
        one(exe, tongue, cx, &scratch, bits)?;
    }
    Ok(())
}

fn one(exe: &EncoderExe, tongue: &Tongue, cx: &Ctx, scratch: &Scratch, bits: u8) -> Result<(), No> {
    let raw = format!("partial-try{bits}.{}", tongue.ext);
    let file = scratch.side(&raw)?;
    let started = Instant::now();
    let stop = || (cx.stop)() || started.elapsed() > PATIENCE;
    let limited = Ctx { stop: &stop, ..*cx };
    let pipe = Pipe {
        exe,
        feed: &picture(bits),
        encode: &order(tongue, bits, &raw),
    };
    let (end, _) = pipe::run(&limited, scratch.cwd(), &pipe, &mut |_| {})?;
    match end {
        End::Cancelled if (cx.stop)() => return Err(No::Stopped),
        End::Cancelled => {
            return Err(No::Why(format!(
                "ลองเข้ารหัสภาพ {bits} บิตด้วย {} แล้วค้าง ไม่เสร็จใน {} วินาที",
                exe.name,
                PATIENCE.as_secs()
            )));
        }
        End::Failed(f) => {
            return Err(No::Why(format!("เข้ารหัสภาพ {bits} บิตไม่ได้ {}", f.line())));
        }
        End::Done(_) => {}
    }
    let got = count(cx.tools, &file)?;
    if got == FRAMES {
        return Ok(());
    }
    Err(No::Why(format!(
        "ลองเข้ารหัสภาพ {bits} บิต {FRAMES} เฟรม ได้ออกมา {got} เฟรม จึงใช้ตัวนี้ไม่ได้"
    )))
}

/// ภาพทดสอบที่ ffmpeg วาดเอง ไม่ต้องมีไฟล์
fn picture(bits: u8) -> Vec<String> {
    let pix = if bits > 8 { "yuv420p10le" } else { "yuv420p" };
    let text = format!(
        "-hide_banner -nostdin -nostats -loglevel level+info -progress pipe:2 -f lavfi \
         -i testsrc2=s=320x192:r=24 -frames:v {FRAMES} -pix_fmt {pix} -f yuv4mpegpipe -strict -1 -"
    );
    text.split_whitespace().map(String::from).collect()
}

/// คำสั่งสั้นสุดที่ตัวนี้ทำงานได้ ด้วยความเร็วสุด
fn order(t: &Tongue, bits: u8, out: &str) -> Vec<String> {
    [
        say(t.input, ""),
        say(t.quick, ""),
        say(t.bits, &bits.to_string()),
        say(t.chroma, "420"),
        say(t.one_pass, ""),
        say(t.output, out),
    ]
    .concat()
}

/// เฟรมที่ถอดได้จริงจากไฟล์ดิบ
fn count(tools: &Path, file: &Path) -> Result<u64, String> {
    let args = [
        "-v".as_ref(),
        "error".as_ref(),
        "-count_frames".as_ref(),
        "-select_streams".as_ref(),
        "v:0".as_ref(),
        "-show_entries".as_ref(),
        "stream=nb_read_frames".as_ref(),
        "-of".as_ref(),
        "csv=p=0".as_ref(),
        file.as_os_str(),
    ];
    let out = run_tool_timeout(tools, "ffprobe", args, PROBE_TIMEOUT)?;
    // ไฟล์ที่ถอดไม่ได้เลยนับเป็นศูนย์เฟรม ผู้เรียกบอกเหตุเอง
    if !tool_succeeded("ffprobe", &out.status) {
        return Ok(0);
    }
    let text = String::from_utf8_lossy(&out.stdout);
    Ok(text
        .trim()
        .trim_end_matches(',')
        .parse()
        .unwrap_or_default())
}

#[cfg(test)]
#[path = "trial_tests.rs"]
mod tests;
