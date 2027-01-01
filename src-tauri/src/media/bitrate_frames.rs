//! อ่านขนาดและชนิดของทุกเฟรมจาก ffprobe ทีละบรรทัด สำหรับกราฟบิตเรต
//! แยกจาก media/bitrate.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R5 (BUGS ข้อ 977.5) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด
use super::*;

/// บรรทัดของ ffprobe แบบ compact · คืน (เวลา, ไบต์, ชนิด)
/// แพ็กเก็ต `pts_time=1.234|dts_time=1.200|size=5120|flags=K__` ชนิดเป็น K หรือ _
/// เฟรม `best_effort_timestamp_time=1.234|pkt_dts_time=..|pkt_size=5120|pict_type=I` ชนิดเป็น I P B (ไม่รู้เป็น ?)
/// ใช้เวลาแสดงก่อน ไม่มีค่อยใช้เวลาถอด · ไม่มีเวลาหรือขนาด คืน None
pub fn parse_line(l: &str) -> Option<(f64, u64, char)> {
    let (mut pts, mut dts, mut size, mut typ) = (None, None, None, '_');
    for kv in l.trim().split('|') {
        let Some((k, v)) = kv.split_once('=') else {
            continue;
        };
        match k {
            "pts_time" | "best_effort_timestamp_time" => pts = pts.or(v.parse::<f64>().ok()),
            "dts_time" | "pkt_dts_time" => dts = v.parse::<f64>().ok(),
            "size" | "pkt_size" => size = v.parse::<u64>().ok(),
            "flags" => typ = if v.starts_with('K') { 'K' } else { '_' },
            "pict_type" => {
                typ = match v {
                    "I" => 'I',
                    "P" => 'P',
                    "B" => 'B',
                    _ => '?',
                }
            }
            _ => {}
        }
    }
    Some((pts.or(dts)?, size?, typ))
}

/// ผลที่อ่าน เรียงตามลำดับในไฟล์
/// keep = false เก็บเฉพาะก้อนที่ยังไม่ได้ส่ง ส่งแล้วล้างทิ้ง (ใช้ตอนส่งให้หน้าจอ) · total นับทุกเฟรมที่อ่านได้ · first = ลำดับของเฟรมแรกในก้อนนี้
/// exit_ok = ffprobe จบโดยไม่รายงานผิดพลาด (AUDIT ข้อ 118 ไฟล์เสียกลางทาง ffprobe หยุดส่งบรรทัด เดิมไม่ดูรหัสจบ หน้าจอเข้าใจว่าอ่านครบ)
#[derive(Default, Debug)]
pub struct Frames {
    pub t: Vec<f64>,
    pub s: Vec<u64>,
    pub k: String,
    pub read_to: f64,
    pub total: usize,
    pub first: usize,
    pub exit_ok: bool,
}

/// อ่านทั้งไฟล์ · sel ตัวเลือกแทร็กของ ffprobe (V:0 หรือ a:N) · frames = ถอดภาพเอาชนิดเฟรม (เฉพาะวิดีโอ)
/// on ถูกเรียกระหว่างอ่าน · stop() จริง = หยุด คืน None · แทร็กเสียงส่งชนิดเป็น _ ทุกแพ็กเก็ต เพราะเสียงไม่มีคีย์เฟรมแบบวิดีโอ
/// keep = false หลังเรียก on แล้วล้างก้อนที่ส่งไป ไม่เก็บทั้งไฟล์ซ้ำกับหน้าจอ (AUDIT ข้อ 119 · TrueHD หนังสองชั่วโมงราว 8 ล้านแพ็กเก็ต)
pub fn read_frames(
    tools: &Path,
    path: &Path,
    sel: &str,
    frames: bool,
    keep: bool,
    stop: &dyn Fn() -> bool,
    on: &mut dyn FnMut(&Frames),
) -> Result<Option<Frames>, String> {
    let audio = sel.starts_with('a');
    let frames = frames && !audio;
    let what = if frames {
        "frame=best_effort_timestamp_time,pkt_dts_time,pkt_size,pict_type"
    } else {
        "packet=pts_time,dts_time,size,flags"
    };
    let mut child = crate::app::tools::tool_command(
        tools,
        "ffprobe",
        [
            "-v".as_ref(),
            "error".as_ref(),
            "-select_streams".as_ref(),
            sel.as_ref(),
            "-show_entries".as_ref(),
            what.as_ref(),
            "-of".as_ref(),
            "compact=p=0".as_ref(),
            path.as_os_str(),
        ],
    )
    .stdout(Stdio::piped())
    .stderr(Stdio::piped())
    .spawn()
    .map_err(|e| format!("เรียก ffprobe ไม่ได้: {e}"))?;
    crate::app::winutil::kill_with_app(&child);
    let said = child.stderr.take().map(crate::scene::shots::drain);
    let out = child.stdout.take().ok_or("อ่านผลของ ffprobe ไม่ได้")?;
    let mut f = Frames::default();
    let mut last = Instant::now();
    for line in BufReader::new(out).lines() {
        if stop() {
            let _ = child.kill();
            let _ = child.wait();
            return Ok(None);
        }
        let Ok(line) = line else { break };
        if let Some((t, s, k)) = parse_line(&line) {
            f.t.push(t);
            f.s.push(s);
            f.k.push(if audio { '_' } else { k });
            f.total += 1;
            if t > f.read_to {
                f.read_to = t;
            }
        }
        if last.elapsed() >= Duration::from_millis(120) {
            on(&f);
            if !keep {
                drain(&mut f);
            }
            last = Instant::now();
        }
    }
    let status = child.wait().ok();
    f.exit_ok = status.is_some_and(|s| s.success());
    on(&f);
    if !keep {
        drain(&mut f);
    }
    if f.total == 0 {
        let what = if audio {
            "อ่านข้อมูลแทร็กเสียงไม่ได้"
        } else {
            "อ่านเฟรมวิดีโอไม่ได้"
        };
        let said = said.and_then(|s| s.join().ok()).unwrap_or_default();
        let lines = crate::app::tools::tool_lines(&String::from_utf8_lossy(&said));
        if lines.is_empty() {
            return Err(what.into());
        }
        let why = crate::app::tools::explain_fail("ffprobe", &lines, status.as_ref()).line();
        return Err(format!("{what} {why}"));
    }
    Ok(Some(f))
}

/// ล้างก้อนที่ส่งไปแล้ว · ลำดับของเฟรมแรกในก้อนถัดไปเท่ากับจำนวนที่อ่านแล้วทั้งหมด
pub(super) fn drain(f: &mut Frames) {
    f.t.clear();
    f.s.clear();
    f.k.clear();
    f.first = f.total;
}
