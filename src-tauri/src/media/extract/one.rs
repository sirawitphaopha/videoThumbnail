//! แยกแทร็กทีละรายการ นามสกุลตาม codec ชื่อไฟล์ที่ว่าง หาแทร็กใน MKV VobSub ไฟล์ชั่วคราว
//! แยกจาก extract/mod.rs ตอนแบ่งไฟล์ทั้งโปรเจกต์ (BUGS ข้อ 153 ขั้น 12) ย้ายมาทั้งก้อน · ของที่ mod.rs กับไฟล์ข้างกันใช้ร่วม เติม pub(crate) เท่าที่ตัวคอมไพล์ต้องการ
use super::*;
use crate::app::lock::LockExt;

/// ภาพแบบสตรีมล้วน ไม่มีกล่องไฟล์ · หน้าเสียงและซับเลือกได้เฉพาะภาพ AVC (H.264) กับ HEVC (H.265)
pub fn is_raw_video(ext: &str) -> bool {
    matches!(ext, "h264" | "h265" | "hevc")
}

pub enum Done {
    /// ไฟล์ที่เครื่องมือเขียนจริง · ซับ VobSub ได้สองไฟล์ .idx กับ .sub ชิ้นอื่นได้ไฟล์เดียวตามชื่อที่ส่งไป
    Ok(Vec<PathBuf>),
    Cancelled,
}

/// ซับ VobSub ในไฟล์ MKV (BUGS ข้อ 150) · หน้าเสียงและซับตั้งนามสกุล sub ให้แทร็ก S_VOBSUB เท่านั้น (fileinfo.rs กับ ext_of_codec)
/// ไฟล์อื่นแยกด้วย ffmpeg เป็น Matroska ไฟล์เดียว (fix_ext_for_ffmpeg)
pub fn is_vobsub(src_mkv: bool, it: &Item) -> bool {
    src_mkv && it.kind == "text" && it.ext.eq_ignore_ascii_case("sub")
}

/// ไฟล์ที่ mkvextract เขียนจริงเมื่อส่งชื่อ p ให้แยก VobSub · มันเปลี่ยนนามสกุลท้ายของชื่อที่ส่งไปเป็น .idx กับ .sub เอง
/// ส่ง a.sub.partial ได้ a.sub.idx กับ a.sub.sub (ลองจริงกับ mkvextract ที่แนบมา 16 พ.ย. 2569) · .idx ก่อน .sub
pub fn vobsub_outputs(p: &Path) -> Vec<PathBuf> {
    vec![p.with_extension("idx"), p.with_extension("sub")]
}

/// ชื่อชั่วคราวที่ส่งให้เครื่องมือ · VobSub ใช้ <ชื่อ>.partial.sub จึงได้ <ชื่อ>.partial.idx กับ <ชื่อ>.partial.sub ที่ดูออกว่ายังไม่เสร็จ
/// ชิ้นอื่นใช้ <ชื่อ>.partial แบบเดิม
pub fn partial_of(target: &Path, vobsub: bool) -> PathBuf {
    PathBuf::from(format!(
        "{}.partial{}",
        target.to_string_lossy(),
        if vobsub { ".sub" } else { "" }
    ))
}

/// ข้อความที่เครื่องมือพิมพ์ เก็บไว้ 60 บรรทัดท้าย ใช้บอกสาเหตุตอนไม่สำเร็จ
fn keep_tail(buf: &std::sync::Mutex<Vec<String>>, text: &str) {
    let mut b = buf.lock_or_recover();
    b.extend(crate::app::tools::tool_lines(text));
    let n = b.len();
    if n > 60 {
        b.drain(..n - 60);
    }
}

/// อ่านท่อของเครื่องมือทีละบรรทัดจนหมด ใช้แรมแค่บรรทัดเดียว · ตัวอักษรที่ไม่ใช่ UTF-8 เปลี่ยนเป็นตัวแทน แล้วอ่านต่อ
/// ไม่ใช้ lines() ที่หยุดตรงบรรทัดเพี้ยน สาเหตุที่พิมพ์ต่อจากนั้นหาย (BUGS ข้อ 601.9.1)
pub(crate) fn each_line(pipe: impl std::io::Read, mut f: impl FnMut(&str)) {
    let mut r = BufReader::new(pipe);
    let mut buf = Vec::new();
    while r.read_until(b'\n', &mut buf).is_ok_and(|n| n > 0) {
        f(String::from_utf8_lossy(&buf).trim_end_matches(['\r', '\n']));
        buf.clear();
    }
}

/// แยกหนึ่งชิ้นลง partial · ความคืบหน้า 0–100 · stop = กดหยุด
/// ซับ VobSub ของ MKV ได้สองไฟล์ตาม vobsub_outputs(partial) · ไม่สำเร็จบอกสาเหตุเป็นประโยคไทยจากข้อความของเครื่องมือ (BUGS ข้อ 150)
pub fn extract_one(
    tools: &Path,
    file: &Path,
    it: &Item,
    partial: &Path,
    on: &dyn Fn(f64),
    stop: &dyn Fn() -> bool,
) -> Result<Done, ToolFail> {
    let mkv = file
        .extension()
        .map(|e| e.eq_ignore_ascii_case("mkv"))
        .unwrap_or(false);
    let mut outs = vec![partial.to_path_buf()];
    let mut ff_dur: Option<f64> = None;
    let (tool, args): (&str, Vec<OsString>) = if mkv {
        match it.kind.as_str() {
            // ภาพที่เลือกแบบสตรีมล้วน (.h264 .h265) ใช้ mkvextract แบบเดียวกับเสียงและซับ ได้สตรีมดิบที่ MKVToolNix กับโปรแกรมรวมไฟล์อื่นรับได้ (BUGS ข้อ 35 ต่อ)
            "video" if is_raw_video(&it.ext) => {
                let id = mkv_track_id(tools, file, "video", it.nth)?;
                let mut t = OsString::from(format!("{id}:"));
                t.push(partial.as_os_str());
                (
                    "mkvextract",
                    vec!["--gui-mode".into(), file.into(), "tracks".into(), t],
                )
            }
            "video" => {
                let id = mkv_track_id(tools, file, "video", it.nth)?;
                (
                    "mkvmerge",
                    vec![
                        "--gui-mode".into(),
                        "-o".into(),
                        partial.into(),
                        "-A".into(),
                        "-S".into(),
                        "-M".into(),
                        "-B".into(),
                        "--no-chapters".into(),
                        "-d".into(),
                        id.to_string().into(),
                        file.into(),
                    ],
                )
            }
            "menu" => (
                "mkvextract",
                vec![
                    "--gui-mode".into(),
                    file.into(),
                    "chapters".into(),
                    partial.into(),
                ],
            ),
            // แท็ก chapter แบบ OGM CUE sheet และเวลาของแต่ละเฟรม แบบ gMKVExtractGUI (BUGS ข้อ 130 · ชื่อโหมดตามซอร์ส MkvExtractModes.cs)
            "tags" => (
                "mkvextract",
                vec![
                    "--gui-mode".into(),
                    file.into(),
                    "tags".into(),
                    partial.into(),
                ],
            ),
            "ogm" => (
                "mkvextract",
                vec![
                    "--gui-mode".into(),
                    file.into(),
                    "chapters".into(),
                    "--simple".into(),
                    partial.into(),
                ],
            ),
            "cue" => (
                "mkvextract",
                vec![
                    "--gui-mode".into(),
                    file.into(),
                    "cuesheet".into(),
                    partial.into(),
                ],
            ),
            "timestamps" => {
                let id = mkv_track_id(tools, file, track_kind(it), it.nth)?;
                let mut t = OsString::from(format!("{id}:"));
                t.push(partial.as_os_str());
                (
                    "mkvextract",
                    vec!["--gui-mode".into(), file.into(), "timestamps_v2".into(), t],
                )
            }
            "attachment" => {
                let id = mkv_attachment_id(tools, file, it.nth)?;
                let mut t = OsString::from(format!("{id}:"));
                t.push(partial.as_os_str());
                (
                    "mkvextract",
                    vec!["--gui-mode".into(), file.into(), "attachments".into(), t],
                )
            }
            k => {
                let (id, codec) = mkv_track(tools, file, k, it.nth)?;
                // ดูจากชนิดแทร็กจริง ไม่พึ่งนามสกุลที่หน้าจอส่งมา
                if codec.eq_ignore_ascii_case("S_VOBSUB") {
                    outs = vobsub_outputs(partial);
                }
                let mut t = OsString::from(format!("{id}:"));
                t.push(partial.as_os_str());
                (
                    "mkvextract",
                    vec!["--gui-mode".into(), file.into(), "tracks".into(), t],
                )
            }
        }
    } else if matches!(it.kind.as_str(), "tags" | "ogm" | "cue" | "timestamps") {
        return Err("แยกชิ้นนี้ได้เฉพาะไฟล์ MKV".into());
    } else if it.kind == "menu" {
        // บทของ MP4 และไฟล์อื่น อ่านด้วย ffprobe แล้วเขียนเป็น Matroska XML แบบที่ mkvextract เขียน (AUDIT ข้อ 17)
        let chs = crate::media::chapters::read(tools, file)?;
        if chs.is_empty() {
            return Err("ไฟล์นี้ไม่มีบทของหนัง".into());
        }
        let dur = crate::media::probe::probe(tools, file)
            .ok()
            .and_then(|x| x.duration);
        std::fs::write(partial, crate::media::chapters::xml_text(&chs, dur))
            .map_err(|e| format!("เขียนไฟล์บทไม่ได้: {e}"))?;
        on(100.0);
        return Ok(Done::Ok(outs));
    } else {
        let (idx, codec) = ff_stream(tools, file, &it.kind, it.nth)?;
        // ความคืบหน้าจาก -progress pipe:1 คิดเทียบความยาวของไฟล์ (AUDIT ข้อ 98 · เดิมแถวขึ้นกำลังทำ 0% จนเสร็จ)
        ff_dur = crate::media::probe::probe(tools, file)
            .ok()
            .and_then(|x| x.duration)
            .filter(|d| *d > 0.0);
        let mut a = ff_head(file);
        a.extend(ff_out_args(idx, &codec, &it.ext, partial));
        ("ffmpeg", a)
    };
    run_job(tools, tool, &args, outs, ff_dur, on, stop)
}

/// รันเครื่องมือที่แยกไฟล์ อ่านความคืบหน้า กดหยุดฆ่างานแล้วลบไฟล์ที่ทำค้าง เช็กว่าได้ไฟล์ครบทุกไฟล์ใน outs
/// แยกจากท้าย extract_one ตอนทำแยกหลายแทร็กในการอ่านไฟล์รอบเดียว (AUDIT-2026-12-12 ข้อ 82 · BUGS ข้อ 482.7) เนื้อเดิม
pub(crate) fn run_job(
    tools: &Path,
    tool: &str,
    args: &[OsString],
    outs: Vec<PathBuf>,
    ff_dur: Option<f64>,
    on: &dyn Fn(f64),
    stop: &dyn Fn() -> bool,
) -> Result<Done, ToolFail> {
    // ข้อความผิดพลาดของ mkvextract แบบ --gui-mode ออกทาง stdout (#GUI#error) ของ ffmpeg ออกทาง stderr · เดิมทิ้ง stderr จึงบอกได้แค่รหัส (BUGS ข้อ 150)
    let mut child = tool_command(tools, tool, args)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("เรียก {tool} ไม่ได้: {e}"))?;
    crate::app::winutil::kill_with_app(&child);
    let (Some(out), Some(err)) = (child.stdout.take(), child.stderr.take()) else {
        let _ = child.kill();
        let _ = child.wait();
        return Err(format!("อ่านผลจาก {tool} ไม่ได้").into());
    };
    let msgs = std::sync::Arc::new(std::sync::Mutex::new(Vec::<String>::new()));
    let (tx, rx) = std::sync::mpsc::channel::<f64>();
    let m1 = msgs.clone();
    let is_ff = tool == "ffmpeg";
    let reader = std::thread::spawn(move || {
        each_line(out, |l| {
            if let Some(p) = l
                .strip_prefix("#GUI#progress ")
                .and_then(|v| v.trim_end_matches('%').parse::<f64>().ok())
            {
                let _ = tx.send(p);
            } else if is_ff {
                // stdout ของ ffmpeg มีแต่บรรทัดความคืบหน้า ข้อผิดพลาดออกทาง stderr
                if let Some(p) = ff_dur.and_then(|d| ff_progress(l, d)) {
                    let _ = tx.send(p);
                }
            } else {
                keep_tail(&m1, l);
            }
        });
    });
    let m2 = msgs.clone();
    let err_reader = std::thread::spawn(move || each_line(err, |l| keep_tail(&m2, l)));
    let clean = |outs: &[PathBuf]| {
        for p in outs {
            let _ = std::fs::remove_file(p);
        }
    };
    loop {
        while let Ok(p) = rx.try_recv() {
            on(p);
        }
        if stop() {
            let _ = child.kill();
            let _ = child.wait();
            let _ = reader.join();
            let _ = err_reader.join();
            clean(&outs);
            return Ok(Done::Cancelled);
        }
        if let Some(st) = child.try_wait().map_err(|e| e.to_string())? {
            let _ = reader.join();
            let _ = err_reader.join();
            let lines = msgs.lock_or_recover().clone();
            if !tool_succeeded(tool, &st) {
                clean(&outs);
                return Err(crate::app::tools::explain_fail(tool, &lines, Some(&st)));
            }
            // เครื่องมือจบปกติแต่ไม่ได้ไฟล์ครบ · เดิมขึ้น "แยกไม่สำเร็จ (รหัส 0)" ที่ขัดกันเอง
            if let Some(miss) = outs.iter().find(|p| !p.exists()) {
                let got: Vec<String> = outs
                    .iter()
                    .filter(|p| p.exists())
                    .filter_map(|p| p.file_name().map(|n| n.to_string_lossy().to_string()))
                    .collect();
                clean(&outs);
                let name = miss
                    .file_name()
                    .map(|n| n.to_string_lossy().to_string())
                    .unwrap_or_default();
                let mut f = crate::app::tools::explain_fail(tool, &lines, None);
                if f.why.ends_with("ไม่ได้ไฟล์ออกมา") {
                    f.why = format!("{tool} ทำงานจบแล้วแต่ไม่พบไฟล์ {name} ที่ควรได้");
                    if !got.is_empty() {
                        f.detail = Some(format!("ได้แค่ {}", got.join(" และ ")));
                    }
                }
                return Err(f);
            }
            on(100.0);
            return Ok(Done::Ok(outs));
        }
        std::thread::sleep(Duration::from_millis(80));
    }
}

/// บรรทัดของ ffmpeg -progress เป็นเปอร์เซ็นต์ · out_time_us เป็นไมโครวินาที (บางรุ่นเขียน out_time_ms เป็นไมโครวินาทีเหมือนกัน) · N/A ไม่นับ
/// ไม่เกิน 99.9 ร้อยเต็มส่งตอนได้ไฟล์ครบ (AUDIT ข้อ 98)
pub(crate) fn ff_progress(line: &str, dur: f64) -> Option<f64> {
    let v = line
        .strip_prefix("out_time_us=")
        .or_else(|| line.strip_prefix("out_time_ms="))?;
    let us = v.trim().parse::<f64>().ok()?;
    Some((us / 1e6 / dur * 100.0).clamp(0.0, 99.9))
}

/// นามสกุลกับชื่อไฟล์ปลายทาง (แยกไฟล์ BUGS ข้อ 977.5)
#[path = "one_names.rs"]
mod names;
pub use names::*;

/// หาแทร็กในไฟล์ (แยกไฟล์ BUGS ข้อ 977.5)
#[path = "one_tracks.rs"]
mod tracks;
pub(crate) use tracks::*;
