//! ตรวจรอบแรกแบบคร่าว หาจุดเสียเร็ว ๆ ด้วย ffmpeg แบบข้ามเฟรม ชนิดการจบ ตำแหน่งไบต์ที่อ่านพัง
//! แยกจาก media/check/scan.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R5 (BUGS ข้อ 977.5) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด
use super::*;

/// ผลของรหัสจบ ffmpeg รอบแรก
#[derive(Debug, PartialEq, Eq)]
pub(crate) enum Exit {
    Unreadable,
    Died,
    Clean,
}

/// ไม่ได้ถอดเลย หรือล้มตั้งแต่ต้น = อ่านไม่ได้ · ถอดไปบ้างแล้วล้ม = ตายกลางทาง · จบปกติ = ปกติ
/// เดิมดูรหัสจบเฉพาะตอนยังไม่ได้ถอดสักวินาที ตายกลางเรื่องกับไฟล์ TS M2TS MPG VOB หรือไฟล์ที่ไม่รู้ความยาว ขึ้นเขียว ไม่พบที่เสีย
/// (AUDIT-2026-12-12 ข้อ 4 · BUGS ข้อ 449.1)
pub(crate) fn exit_kind(progressed: bool, last: f64, ok: bool) -> Exit {
    if !progressed || (last <= 0.0 && !ok) {
        Exit::Unreadable
    } else if !ok {
        Exit::Died
    } else {
        Exit::Clean
    }
}

/// อ่านไฟล์ไม่จบเพราะดิสก์หรือไฟล์ ไม่ใช่ไฟล์เสีย · ขึ้นว่าตรวจไม่ได้ ผลเดิมของเรื่องนั้นคงไว้
pub(crate) const IO_FAIL: &str =
    "อ่านไฟล์ไม่จบระหว่างตรวจ ไดรฟ์อาจหลุดหรือไฟล์ถูกย้าย ไฟล์อาจยังดีอยู่ เสียบไดรฟ์ให้แน่นแล้วตรวจใหม่";

/// รอบแรก ffmpeg ถอดทุกภาพแบบหลายเส้นทำงาน (เร็ว) · ความคืบหน้ากับข้อความผิดพลาดออกช่องเดียวกันตามลำดับ (-progress pipe:2)
/// เวลาของจุดเสียคือความคืบหน้าล่าสุดก่อนข้อความนั้น คลาดได้ไม่กี่วินาที รอบสองค่อยหาเวลาแม่น
/// ffprobe แบบหลายเส้นทำงานใช้แทนไม่ได้ ข้อความผิดพลาดไม่แปะกับภาพ (ลองแล้ว จับไม่ได้เลย)
/// ตำแหน่งไบต์ในข้อความผิดพลาดของตัวแยกไฟล์ เช่น "0x00 at pos 24464080 (0x1754ad0) invalid …"
pub(crate) fn byte_pos(line: &str) -> Option<u64> {
    let i = line.find("pos ")?;
    let num: String = line[i + 4..]
        .chars()
        .take_while(char::is_ascii_digit)
        .collect();
    num.parse().ok()
}

pub(super) fn rough_pass(
    tools: &Path,
    path: &Path,
    total: Option<f64>,
    crc: bool,
    on: &dyn Fn(f64),
    stop: &dyn Fn() -> bool,
) -> Result<Option<Rough>, String> {
    let size = std::fs::metadata(path).map_or(0, |m| m.len());
    let mut args: Vec<OsString> = vec![
        "-nostdin".into(),
        "-hide_banner".into(),
        "-n".into(),
        "-v".into(),
        "error".into(),
        "-progress".into(),
        "pipe:2".into(),
        // 4 เธรด ไม่กินทั้ง 12 เธรดเป็นชั่วโมง · รายงาน 5 ครั้งต่อวินาทีจาก 20 เวลาคร่าวยังคลาดไม่กี่วินาที อยู่ในช่วงที่รอบสองหา (ก่อน 5 หลัง 15 วินาที) · BUGS ข้อ 196.2
        "-stats_period".into(),
        "0.2".into(),
        "-threads".into(),
        "4".into(),
        ERR_DETECT[0].into(),
        ERR_DETECT[1].into(),
        "-i".into(),
        path.into(),
        "-map".into(),
        "0:V?".into(),
        "-map".into(),
        "0:a?".into(),
        "-f".into(),
        "null".into(),
        "-".into(),
    ];
    drop_err_detect(&mut args, crc);
    let mut child = crate::app::tools::tool_command(tools, "ffmpeg", &args)
        .stdout(Stdio::null())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("เรียก ffmpeg ไม่ได้: {e}"))?;
    crate::app::winutil::kill_with_app(&child);
    // ราวกั้น BUGS ข้อ 195.4 · ตั้งท่อไว้แล้วจึงไม่ควรว่าง ว่างเมื่อไหร่ปิดงานแล้วบอกสาเหตุ (BUGS ข้อ 601.8)
    let Some(err) = child.stderr.take() else {
        let _ = child.kill();
        let _ = child.wait();
        return Err("อ่านข้อความจาก ffmpeg ไม่ได้".into());
    };
    let state = Arc::new(Mutex::new((Rough::default(), VecDeque::<String>::new())));
    let st = state.clone();
    let reader = std::thread::spawn(move || {
        // อ่านทีละบรรทัดแบบไม่หยุดตรงตัวอักษรเพี้ยน (BUGS ข้อ 601.8 · เดิม lines().map_while หยุดอ่าน เวลาที่ถอดถึงค้าง ไฟล์ดีอาจขึ้นว่าขาดท้าย)
        crate::media::extract::each_line(err, |l| {
            let l = l.to_string();
            let mut g = st.lock_or_recover();
            let (r, tail) = &mut *g;
            if let Some(us) = l
                .strip_prefix("out_time_us=")
                .and_then(|v| v.trim().parse::<f64>().ok())
            {
                r.last = r.last.max(us / 1_000_000.0);
                if !r.progressed && !r.hits.is_empty() {
                    r.early_until = Some(r.last);
                }
                r.progressed = true;
                return;
            }
            if io_error(&l) {
                if r.io.is_none() {
                    r.io = Some(l.trim().chars().take(160).collect());
                }
                return;
            }
            if let Some((video, audio)) = error_kind(&l) {
                // ตัวแยกไฟล์อ่านนำหน้าตัวถอดรหัสไปไกล ตอนเครื่องทำงานหนักนำได้หลายสิบวินาที (เทสเจอที่ 2.6 ทั้งที่เสียที่ 30)
                // ข้อความที่บอกตำแหน่งไบต์ คิดเวลาจากตำแหน่งเทียบขนาดไฟล์แทนความคืบหน้า รอบสองค่อยหาเวลาแม่น
                let at = match (video && audio, byte_pos(&l), total) {
                    (true, Some(pos), Some(d)) if size > 0 => pos as f64 / size as f64 * d,
                    _ => r.last,
                };
                if video {
                    r.hits.push(Hit { at, video: true });
                }
                if audio {
                    r.hits.push(Hit { at, video: false });
                }
                tail.push_back(l);
                if tail.len() > 20 {
                    tail.pop_front();
                }
            }
        });
    });
    let status = loop {
        if stop() {
            let _ = child.kill();
            let _ = child.wait();
            let _ = reader.join();
            return Ok(None);
        }
        if let Some(st) = child.try_wait().map_err(|e| e.to_string())? {
            break st;
        }
        if let Some(d) = total {
            let last = state.lock_or_recover().0.last;
            on((last / d * 100.0).min(100.0));
        }
        std::thread::sleep(Duration::from_millis(100));
    };
    let _ = reader.join();
    let (mut rough, tail) = std::mem::take(&mut *state.lock_or_recover());
    // สาเหตุเป็นประโยคไทย ไม่ใช่แค่รหัส (BUGS ข้อ 150)
    let why = || {
        crate::app::tools::explain_fail(
            "ffmpeg",
            &crate::app::tools::tool_lines(&tail.iter().cloned().collect::<Vec<_>>().join("\n")),
            Some(&status),
        )
        .line()
    };
    match exit_kind(
        rough.progressed,
        rough.last,
        crate::app::tools::tool_succeeded("ffmpeg", &status),
    ) {
        Exit::Unreadable => return Err(format!("ffmpeg อ่านภาพเสียงในไฟล์ไม่ได้เลย  {}", why())),
        Exit::Died => rough.died = Some(why()),
        Exit::Clean => {}
    }
    Ok(Some(rough))
}
