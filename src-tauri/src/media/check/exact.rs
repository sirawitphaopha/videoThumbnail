//! รอบสองของตรวจละเอียด ffprobe หาเวลาแม่น กดหยุดได้ · เรียงช่วงที่เสีย (BUGS ข้อ 601.8)
//! แยกจาก check/scan.rs 15 ธ.ค. 2569 ไฟล์เกิน 450 บรรทัด (BUGS ข้อ 173) เนื้อไม่แก้
use super::*;

/// รอบสอง ffprobe ถอดแบบเส้นเดียวเฉพาะช่วง from–to (นับจากต้นเรื่อง) · ข้อความผิดพลาดแปะมากับภาพที่ถอดตอนนั้น ได้เวลาแม่นทุกภาพ
/// offset = เวลาเริ่มของไฟล์ · ffprobe ใช้เวลาจริงในไฟล์ ช่วงที่สั่งบวก offset เวลาที่ได้ลบ offset (AUDIT 2026-12-12 ข้อ 46 · เดิมไฟล์ที่เริ่มที่ 10 วินาที บอกนาทีที่เสียคลาด 10 วินาที)
#[cfg(test)]
pub(crate) fn exact_pass(
    tools: &Path,
    path: &Path,
    from: f64,
    to: f64,
    offset: f64,
) -> Result<Vec<Hit>, String> {
    Ok(exact_pass_with(tools, path, from, to, offset, true, &|| false)?.unwrap_or_default())
}

/// รอบสองตามสวิตช์ CRC · กดหยุดได้ระหว่างรอ ffprobe คืน None (BUGS ข้อ 601.8 · เดิมรอ ffprobe ของช่วงนั้นจบก่อน นานได้ถึง 10 นาที)
pub(crate) fn exact_pass_with(
    tools: &Path,
    path: &Path,
    from: f64,
    to: f64,
    offset: f64,
    crc: bool,
    stop: &dyn Fn() -> bool,
) -> Result<Option<Vec<Hit>>, String> {
    let (a, b) = (from + offset, to + offset);
    let mut args: Vec<OsString> = vec![
        "-v".into(),
        "error".into(),
        "-read_intervals".into(),
        format!("{a:.3}%{b:.3}").into(),
        "-show_log".into(),
        "16".into(),
        "-show_entries".into(),
        "frame=media_type,best_effort_timestamp_time:log=context,level".into(),
        "-of".into(),
        "compact=p=0".into(),
        ERR_DETECT[0].into(),
        ERR_DETECT[1].into(),
        path.into(),
    ];
    drop_err_detect(&mut args, crc);
    let Some(out) = run_stoppable(tools, "ffprobe", &args, Duration::from_secs(600), stop)? else {
        return Ok(None);
    };
    // ffprobe เปิดไฟล์ไม่ได้ (ไดรฟ์หลุด) ได้ผลว่าง เดิมถือว่าไม่เจอแล้วใช้จุดคร่าวจากรอบแรกแทน (AUDIT ข้อ 29)
    if out.stdout.is_empty() && !crate::app::tools::tool_succeeded("ffprobe", &out.status) {
        return Err(IO_FAIL.into());
    }
    let mut hits = Vec::new();
    let (mut last_t, mut last_video) = (from, true);
    for l in String::from_utf8_lossy(&out.stdout).lines() {
        let (frame, t, video, errs) = parse_frame(l);
        if frame {
            if let Some(t) = t {
                last_t = rel_time(t, offset);
            }
            last_video = video;
        }
        for _ in 0..errs {
            hits.push(Hit {
                at: last_t,
                video: last_video,
            });
        }
    }
    Ok(Some(hits))
}

/// รันเครื่องมือ อ่านท่อผลทั้งสองพร้อมกัน เช็กปุ่มหยุดทุก 50 มิลลิวินาที · กดหยุดปิดงานแล้วคืน None · เกินเวลาคืนข้อความผิดพลาด
pub(crate) fn run_stoppable(
    tools: &Path,
    name: &str,
    args: &[OsString],
    timeout: Duration,
    stop: &dyn Fn() -> bool,
) -> Result<Option<std::process::Output>, String> {
    let mut child = crate::app::tools::tool_command(tools, name, args)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("เปิด {name} ไม่ได้: {e}"))?;
    crate::app::winutil::kill_with_app(&child);
    let (Some(mut o), Some(mut e)) = (child.stdout.take(), child.stderr.take()) else {
        let _ = child.kill();
        let _ = child.wait();
        return Err(format!("อ่านผลจาก {name} ไม่ได้"));
    };
    let ro = std::thread::spawn(move || {
        let mut b = Vec::new();
        let _ = o.read_to_end(&mut b);
        b
    });
    let re = std::thread::spawn(move || {
        let mut b = Vec::new();
        let _ = e.read_to_end(&mut b);
        b
    });
    let t0 = Instant::now();
    let status = loop {
        if let Some(st) = child.try_wait().map_err(|e| e.to_string())? {
            break st;
        }
        if stop() || t0.elapsed() > timeout {
            let _ = child.kill();
            let _ = child.wait();
            let _ = (ro.join(), re.join());
            if stop() {
                return Ok(None);
            }
            return Err(format!("{name} ไม่ตอบภายใน {} วินาที", timeout.as_secs()));
        }
        std::thread::sleep(Duration::from_millis(50));
    };
    Ok(Some(std::process::Output {
        status,
        stdout: ro.join().unwrap_or_default(),
        stderr: re.join().unwrap_or_default(),
    }))
}

/// เรียงช่วงที่เสียตามเวลา ช่วงขาดท้ายอยู่ท้ายสุด · หน้าจอใช้ช่วงแรกเป็นที่เปิดเล่นและที่แสดงบนชั้นวาง
/// (BUGS ข้อ 601.8 · เดิมจุดเสียจากตัวถอดมาก่อน CRC ของ Cluster ต่อท้าย เสียนาที 45 กับ CRC นาที 10 พาไปนาที 45 ก่อน)
pub(crate) fn sort_spans(spans: &mut [Value]) {
    let key = |v: &Value| {
        (
            v["tail"].as_bool().unwrap_or(false),
            v["from"].as_f64().unwrap_or(0.0),
        )
    };
    spans.sort_by(|a, b| {
        let (ka, kb) = (key(a), key(b));
        ka.0.cmp(&kb.0).then(ka.1.total_cmp(&kb.1))
    });
}
