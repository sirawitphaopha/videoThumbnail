//! หาไฟล์ .idx กับ .sub จากไฟล์ที่เปิด แทร็ก VobSub ในหนัง และแยกออกเป็นคู่ไฟล์ด้วยเครื่องมือภายนอก
//! แยกจาก subtitle/vobsub.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R6 (BUGS ข้อ 977.6) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด
use super::*;

// ---------------------------------------------------------------- หาไฟล์ .idx กับ .sub จากไฟล์ที่เปิด

/// ไฟล์ .sub ที่เป็นซับรูปของ DVD (ขึ้นต้นด้วยหัวแพ็ก MPEG-PS) ไม่ใช่ซับข้อความแบบ MicroDVD
pub fn is_vobsub_file(sub: &Path) -> bool {
    use std::io::Read;
    let mut b = [0u8; 4];
    std::fs::File::open(sub)
        .and_then(|mut f| f.read_exact(&mut b))
        .is_ok()
        && b == [0, 0, 1, 0xBA]
}

/// คู่ .idx กับ .sub ของไฟล์ที่เปิด (เปิดไฟล์ไหนของคู่ก็ได้) · ไม่ใช่ VobSub คืน None
/// ไฟล์ .sub ที่ไม่มี .idx คู่ก็คืนคู่ ที่อยู่ .idx เป็นไฟล์ที่ไม่มีจริง ตัวอ่านใช้เวลาจาก PTS ใน .sub แทน (idx_or_sub · BUGS ข้อ 326.4)
pub fn pair_of(path: &Path) -> Option<(PathBuf, PathBuf)> {
    let ext = path.extension()?.to_string_lossy().to_lowercase();
    if ext != "idx" && ext != "sub" {
        return None;
    }
    let idx = path.with_extension("idx");
    let sub = path.with_extension("sub");
    (sub.is_file() && is_vobsub_file(&sub)).then_some((idx, sub))
}

/// ชนิดของสตรีมที่ ff กับความยาวไฟล์ (วินาที) จาก ffprobe
pub(crate) fn stream_codec(tools: &Path, file: &Path, ff: u64) -> (String, f64) {
    let args: Vec<OsString> = vec![
        "-v".into(),
        "error".into(),
        "-print_format".into(),
        "json".into(),
        "-show_streams".into(),
        "-show_format".into(),
        file.into(),
    ];
    let Ok(o) = run_tool_timeout(tools, "ffprobe", &args, Duration::from_secs(60)) else {
        return (String::new(), 0.0);
    };
    let j: serde_json::Value = serde_json::from_slice(&o.stdout).unwrap_or_default();
    let codec = j["streams"]
        .as_array()
        .and_then(|s| s.iter().find(|x| x["index"].as_u64() == Some(ff)))
        .and_then(|x| x["codec_name"].as_str())
        .unwrap_or("")
        .to_string();
    let dur = j["format"]["duration"]
        .as_str()
        .and_then(|v| v.parse().ok())
        .unwrap_or(0.0);
    (codec, dur)
}

/// สตรีมที่ ff ของไฟล์นี้เป็นซับ VobSub ไหม
pub fn is_vobsub_stream(tools: &Path, file: &Path, ff: u64) -> bool {
    stream_codec(tools, file, ff).0 == "dvd_subtitle"
}

// ตัวหยุดของการเปิดซับรูป กดยกเลิกในตัวดูซับรูปหรือหน้า OCR แล้วเครื่องมือที่อ่านหนังอยู่หยุดทันที (ผู้ช่วยตรวจทาน R23 · BUGS ข้อ 162.8)
// แยกตามไฟล์กับแทร็กแล้ว อยู่ subtitle/imgstop.rs (AUDIT-2026-12-12 ข้อ 22 · BUGS ข้อ 438.5)
/// ข้อความตอนยกเลิก หน้าจอเทียบคำนี้เพื่อขึ้นว่ายกเลิกแล้ว ไม่ใช่เปิดไม่ได้
pub const IMG_CANCELLED: &str = "ยกเลิกการเปิดซับรูปแล้ว";
pub fn img_stopped() -> bool {
    crate::subtitle::imgstop::stopped()
}

/// ทีละบรรทัดโดยไม่หยุดเมื่อเจอไบต์ที่ไม่ใช่ UTF-8
pub(crate) fn lossy_lines(out: impl std::io::Read) -> impl Iterator<Item = String> {
    let lines = BufReader::new(out).split(b'\n').map_while(Result::ok);
    lines.map(|l| {
        String::from_utf8_lossy(&l)
            .trim_end_matches('\r')
            .to_string()
    })
}

/// รันเครื่องมือแล้วอ่านความคืบหน้าทีละบรรทัด · mkvextract แบบ --gui-mode บอก #GUI#progress N%
/// ffmpeg แบบ -progress pipe:1 บอก out_time_us เทียบกับความยาวไฟล์ · คืนบรรทัดผิดพลาดท้าย ๆ ไว้บอกสาเหตุ
pub(crate) fn run_progress(
    tools: &Path,
    tool: &str,
    args: &[OsString],
    dur: f64,
    on: &dyn Fn(f64),
) -> Result<(bool, Vec<String>, String), String> {
    let mut child = tool_command(tools, tool, args)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("เรียก {tool} ไม่ได้: {e}"))?;
    crate::app::winutil::kill_with_app(&child);
    let err = child.stderr.take().ok_or("อ่านผลของเครื่องมือไม่ได้")?;
    let out = child.stdout.take().ok_or("อ่านผลของเครื่องมือไม่ได้")?;
    let err_t = std::thread::spawn(move || {
        // ชื่อเรื่องในไฟล์เก่าเป็นรหัสไทยหรือญี่ปุ่นแบบเก่าได้ อ่านเป็นไบต์ ไม่งั้นข้อความทั้งก้อนหาย (BUGS ข้อ 1526)
        let mut s = vec![];
        let _ = std::io::Read::read_to_end(&mut BufReader::new(err), &mut s);
        String::from_utf8_lossy(&s).into_owned()
    });
    let mut tail: Vec<String> = Vec::new();
    // ffmpeg แบบ -progress กับ mkvextract แบบ --gui-mode พิมพ์บรรทัดความคืบหน้าทุกครึ่งวินาทีโดยประมาณ จึงเช็กตัวหยุดทุกบรรทัดได้ทัน
    for l in lossy_lines(out) {
        if img_stopped() {
            let _ = child.kill();
            let _ = child.wait();
            let _ = err_t.join();
            return Err(IMG_CANCELLED.into());
        }
        if let Some(p) = l
            .strip_prefix("#GUI#progress ")
            .and_then(|v| v.trim().trim_end_matches('%').parse::<f64>().ok())
        {
            on(p.clamp(0.0, 100.0));
        } else if let Some(us) = l
            .strip_prefix("out_time_us=")
            .and_then(|v| v.trim().parse::<f64>().ok())
        {
            if dur > 0.0 {
                on((us / 1e6 / dur * 100.0).clamp(0.0, 100.0));
            }
        } else if l.starts_with("#GUI#error") || l.starts_with("#GUI#warning") {
            tail.push(l);
        }
    }
    let st = child.wait().map_err(|e| e.to_string())?;
    let errs = err_t.join().unwrap_or_default();
    if img_stopped() {
        return Err(IMG_CANCELLED.into());
    }
    tail.extend(
        errs.lines()
            .filter(|l| !l.trim().is_empty() && !l.contains("Parsed_showinfo"))
            .map(str::to_string),
    );
    if tail.len() > 6 {
        tail.drain(..tail.len() - 6);
    }
    Ok((tool_succeeded(tool, &st), tail, errs))
}

/// เหตุผลเป็นภาษาคนจากบรรทัดผิดพลาดของเครื่องมือ
pub(super) fn why(tool: &str, tail: &[String]) -> String {
    crate::app::tools::explain_fail(tool, tail, None).line()
}

/// ไฟล์ .idx กับ .sub ของซับ VobSub ในหนัง · ส่วนที่ใช้เวลานานคืออ่านไฟล์หนังทั้งไฟล์ รายงานความคืบหน้า 0–100
/// MKV ใช้ mkvextract ตรง ถ้าแทร็กที่ตรงเลข ff เป็น VobSub (MKV เลขสตรีมของ ffmpeg เรียงเท่าเลขแทร็กของ mkvmerge)
/// ไฟล์อื่นให้ ffmpeg ลอกแทร็กนั้นลง MKV ชั่วคราวก่อน (คืบหน้าครึ่งแรก) แล้ว mkvextract (ครึ่งหลัง)
pub fn extract_pair(
    tools: &Path,
    dir: &Path,
    file: &Path,
    ff: u64,
    on: &dyn Fn(f64),
) -> Result<(PathBuf, PathBuf), String> {
    let base = dir.join("track.sub");
    let (idx, sub) = (dir.join("track.idx"), dir.join("track.sub"));
    let mkv_tid = |src: &Path, id: u64| -> bool {
        let args: Vec<OsString> = vec!["-J".into(), src.into()];
        run_tool_timeout(tools, "mkvmerge", &args, Duration::from_secs(60))
            .ok()
            .and_then(|o| serde_json::from_slice::<serde_json::Value>(&o.stdout).ok())
            .and_then(|j| {
                j["tracks"]
                    .as_array()
                    .and_then(|t| t.iter().find(|x| x["id"].as_u64() == Some(id)))
                    .and_then(|x| {
                        x["properties"]["codec_id"]
                            .as_str()
                            .map(|c| c == "S_VOBSUB")
                    })
            })
            .unwrap_or(false)
    };
    let mkvx = |src: &Path, id: u64, on: &dyn Fn(f64)| -> Result<(), String> {
        let args: Vec<OsString> = vec![
            "--gui-mode".into(),
            src.into(),
            "tracks".into(),
            format!("{id}:{}", base.display()).into(),
        ];
        let (ok, tail, _) = run_progress(tools, "mkvextract", &args, 0.0, on)?;
        // mkvextract เขียน VobSub เป็นสองไฟล์ เปลี่ยนนามสกุลของชื่อที่ส่งไปเอง (BUGS ข้อ 150) · ส่ง track.sub ได้ track.idx กับ track.sub
        if !ok || !idx.is_file() || !sub.is_file() {
            return Err(format!(
                "ดึงซับ VobSub จากหนังไม่สำเร็จ {}",
                why("mkvextract", &tail)
            ));
        }
        Ok(())
    };
    let is_mkv = matches!(
        file.extension()
            .map(|e| e.to_string_lossy().to_lowercase())
            .as_deref(),
        Some("mkv" | "mks" | "mka" | "mk3d" | "webm")
    );
    if is_mkv && mkv_tid(file, ff) {
        mkvx(file, ff, on)?;
        return Ok((idx, sub));
    }
    let (_, dur) = stream_codec(tools, file, ff);
    let tmp = dir.join("track.mks");
    let args: Vec<OsString> = vec![
        "-v".into(),
        "error".into(),
        "-nostdin".into(),
        "-nostats".into(),
        "-y".into(),
        "-progress".into(),
        "pipe:1".into(),
        "-copyts".into(),
        "-i".into(),
        file.into(),
        "-map".into(),
        format!("0:{ff}").into(),
        "-c".into(),
        "copy".into(),
        "-f".into(),
        "matroska".into(),
        tmp.clone().into(),
    ];
    let (ok, tail, _) = run_progress(tools, "ffmpeg", &args, dur, &|p| on(p * 0.5))?;
    if !ok || !tmp.is_file() {
        let _ = std::fs::remove_file(&tmp);
        return Err(format!(
            "ลอกซับ VobSub จากไฟล์ไม่สำเร็จ {}",
            why("ffmpeg", &tail)
        ));
    }
    let r = mkvx(&tmp, 0, &|p| on(50.0 + p * 0.5));
    let _ = std::fs::remove_file(&tmp);
    r.map(|_| (idx, sub))
}
