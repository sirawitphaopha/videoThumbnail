//! เล่นวิดีโอคร่าว ๆ ในหน้าแก้ซับ แบบ Aegisub (พี่กันขอ 14 พ.ย. 2569 "ทำระบบเล่นวิดีโอแบบคร่าวๆมาใส่ก่อน ไม่งั้นเทสไม่ได้"
//! · "เเค่อ่านไฟล์ aegi ทำยังไง ไปดูมา" · "เราให้มันเล่นไฟล์ เหมือนเปิดหนังไง")
//! Aegisub (video_controller.cpp Play OnPlayTimer) สั่งตัวเล่นเสียงเล่นจากไฟล์หนังจนจบ แล้วตั้งนาฬิกาทุก 10 ms อ่านเฟรมที่ตรงเวลานั้นจากไฟล์มาขึ้นจอ
//! ของเราแบบเดียวกัน เสียงเล่นด้วยตัวเล่นเสียงเดิมของหน้าแก้ซับ (audioPlay.ts) ภาพอ่านจากไฟล์หนังต่อเนื่องด้วย ffmpeg ตั้งแต่เฟรมที่อยู่
//! ส่งทีละเฟรมเป็นภาพ JPEG แบบเดียวกับกรอบภาพตอนไม่เล่น (vid_frames) ผ่าน Channel หน้าจอขึ้นเฟรมที่ตรงกับเวลาของเสียง
//! ไม่สร้างไฟล์ ไม่แปลงหนังเป็นแบบอื่น ไม่แตะไฟล์หนัง · อ่านไฟล์ตามเวลาจริง (-readrate 1 ส่งล่วงหน้า 2 วินาทีแรก) ไม่ถอดทั้งเรื่องล่วงหน้า
//! หยุด เปลี่ยนตำแหน่ง เล่นใหม่ = รุ่นเปลี่ยน ffmpeg ตัวเดิมถูกปิด · ปิดโปรแกรมแล้ว ffmpeg ปิดตาม (kill_with_app)

use std::io::Read;
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::atomic::{AtomicU64, Ordering};

use tauri::AppHandle;
use tauri::ipc::{Channel, InvokeResponseBody};

use crate::app::last_words::{last_words, why};
use crate::app::tools::tools_dir;
use crate::grab::calc::full_filter;
use crate::grab::hdr::{ColorInfo, color_of, sdr_pre};
use crate::video::seek::{opening, runway};
use crate::video::vidframes::frames_filter;

/// รุ่นของการเล่น · เล่นใหม่หรือหยุดแล้วเพิ่มเลข ตัวที่รุ่นไม่ตรงปิดเอง
static GEN: AtomicU64 = AtomicU64::new(0);

/// แสงและสัดส่วนเดียวกับภาพตอนหยุด (frames_filter) ไม่งั้นกดเล่นแล้วหนัง HDR สีซีดและภาพ DVD แคบลง (BUGS ข้อ 1526)
/// แปลงแสงหลังย่อ ภาพ 4K จะได้ทันเวลาจริง
fn play_filter(color: &ColorInfo, h: u32) -> String {
    if !color.hdr {
        return frames_filter(color, h);
    }
    let light = sdr_pre(color);
    let light = light.trim_end_matches(',');
    format!("{},scale=-2:{h},{light}", full_filter())
}

/// คำสั่ง ffmpeg อ่านภาพต่อเนื่องจากเวลา ss (คิดแบบ seekOf ของหน้าจอ เฟรมแรกที่ได้คือเฟรมที่ขอ) สูง h จุด ทุกเฟรมตามไฟล์ (passthrough)
pub fn play_args(tools: &Path, movie: &str, ss: f64, h: u32) -> Vec<String> {
    let h = (h.clamp(90, 1080) / 2) * 2;
    let s = |x: &str| x.to_string();
    let (ss, film) = (ss.max(0.0), Path::new(movie));
    let back = runway(tools, film, ss);
    let mut args = vec![s("-v"), s("error"), s("-nostdin")];
    args.extend(opening(ss, back));
    args.extend([
        s("-readrate"),
        s("1"),
        s("-readrate_initial_burst"),
        // ส่วนที่เริ่มอ่านก่อนไม่ได้ขึ้นจอ ต้องผ่านไปทันทีไม่รอตามเวลาจริง
        format!("{:.0}", 2.0 + back.ceil()),
        s("-i"),
        s(movie),
        s("-map"),
        s("0:V:0"),
        s("-an"),
        s("-sn"),
        s("-dn"),
        s("-fps_mode"),
        s("passthrough"),
        s("-vf"),
        play_filter(&color_of(tools, film), h),
        s("-f"),
        s("image2pipe"),
        s("-c:v"),
        s("mjpeg"),
        s("-q:v"),
        s("5"),
        s("pipe:1"),
    ]);
    args
}

/// ภาพ JPEG ที่ครบแล้วในก้อนที่อ่านมา · คืนรายการภาพกับจำนวนไบต์ที่ใช้ไป (ที่เหลือคือภาพที่ยังมาไม่ครบ)
fn take_jpegs(b: &[u8]) -> (Vec<Vec<u8>>, usize) {
    let v = crate::video::vidframes::split_jpegs(b);
    let used = v
        .last()
        .map_or(0, |s| s.as_ptr() as usize + s.len() - b.as_ptr() as usize);
    (v.into_iter().map(<[u8]>::to_vec).collect(), used)
}

/// เล่นภาพตั้งแต่ ss วินาที · ส่งทีละเฟรม (ไบต์ JPEG) เข้า out ตามลำดับจนจบเรื่องหรือถูกหยุด
#[tauri::command]
pub async fn vid_play(
    app: AppHandle,
    movie: String,
    ss: f64,
    h: u32,
    out: Channel<InvokeResponseBody>,
) -> Result<(), String> {
    let tools = tools_dir(&app)?;
    let my = GEN.fetch_add(1, Ordering::SeqCst) + 1;
    tauri::async_runtime::spawn_blocking(move || {
        if !PathBuf::from(&movie).exists() {
            return Err("หาไฟล์หนังไม่เจอ ไดรฟ์อาจถอดออกอยู่".to_string());
        }
        // เล่นภาพทันที คืนความสำคัญปกติ ไม่ให้ภาพสะดุดตอนเครื่องมีงานอื่น (BUGS ข้อ 196.2)
        let mut child =
            crate::app::tools::tool_command(&tools, "ffmpeg", play_args(&tools, &movie, ss, h))
                .creation_flags(crate::app::tools::CREATE_NO_WINDOW)
                .stdout(Stdio::piped())
                .stderr(Stdio::piped())
                .spawn()
                .map_err(|e| format!("เรียก ffmpeg ไม่ได้: {e}"))?;
        crate::app::winutil::kill_with_app(&child);
        let said = child.stderr.take().map(last_words);
        let mut stdout = child.stdout.take().ok_or("อ่านภาพจาก ffmpeg ไม่ได้")?;
        let mut chunk = vec![0u8; 256 * 1024];
        let mut buf: Vec<u8> = Vec::new();
        let mut sent = 0usize;
        loop {
            if GEN.load(Ordering::SeqCst) != my {
                let _ = child.kill();
                let _ = child.wait();
                return Ok(());
            }
            let n = match stdout.read(&mut chunk) {
                Ok(0) | Err(_) => break,
                Ok(n) => n,
            };
            buf.extend_from_slice(&chunk[..n]);
            let (imgs, used) = take_jpegs(&buf);
            buf.drain(..used);
            for img in imgs {
                // หน้าจอปิดหรือโหลดใหม่ ส่งไม่ได้ ปิด ffmpeg
                if out.send(InvokeResponseBody::Raw(img)).is_err() {
                    let _ = child.kill();
                    let _ = child.wait();
                    return Ok(());
                }
                sent += 1;
            }
        }
        let status = child.wait().ok();
        if GEN.load(Ordering::SeqCst) == my && sent == 0 {
            let why = why(said, status.as_ref());
            return Err(format!("อ่านภาพจากไฟล์หนังไม่ได้ {why}"));
        }
        Ok(())
    })
    .await
    .map_err(|e| e.to_string())?
}

/// หยุดเล่น · ffmpeg ที่กำลังอ่านภาพปิดเองในก้อนถัดไป
#[tauri::command]
pub fn vid_play_stop() {
    GEN.fetch_add(1, Ordering::SeqCst);
}

#[cfg(test)]
#[path = "vidplay_tests.rs"]
mod tests;
