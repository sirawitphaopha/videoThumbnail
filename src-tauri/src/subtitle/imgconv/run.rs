//! รันตัวแปลง ตามความคืบหน้า และตรวจไฟล์ที่ได้ (แบ่งจาก mod.rs BUGS ข้อ 850)

use super::*;

/// เวลารอเครื่องมือสูงสุด ซับทั้งเรื่องหลายพันภาพแปลงไม่ถึงนาที เผื่อไดรฟ์ช้า
pub(super) const LIMIT: Duration = Duration::from_secs(1800);

/// รันตัวแปลงจนจบ อ่านบรรทัดผลทีละบรรทัด บรรทัด Decoding frame n/m บอกความคืบหน้า · คืนบรรทัดผลทั้งหมด
pub(super) fn run(
    tools: &Path,
    cfg: &Path,
    engine: &str,
    args: &[OsString],
    progress: &dyn Fn(usize, usize),
    cancel: &dyn Fn() -> bool,
) -> Result<Vec<String>, String> {
    let (dir, name, label) = if engine == "seconv" {
        (tools.join("seconv"), "seconv", "Subtitle Edit")
    } else {
        (tools.join("bdsup2sub"), "bdsup2sub++", "BDSup2Sub++")
    };
    if !dir.join(format!("{name}.exe")).exists() {
        return Err(format!("ยังไม่มี {label} ในโฟลเดอร์เครื่องมือ"));
    }
    let mut cmd = tool_command(&dir, name, args);
    cmd.env("APPDATA", cfg)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    let mut child = cmd.spawn().map_err(|e| format!("เปิด {label} ไม่ได้ {e}"))?;
    crate::app::winutil::kill_with_app(&child);
    let out = child.stdout.take().ok_or("อ่านผลของตัวแปลงไม่ได้")?;
    let mut err = child.stderr.take().ok_or("อ่านผลของตัวแปลงไม่ได้")?;
    let (tx, rx) = std::sync::mpsc::channel::<String>();
    let reader = std::thread::spawn(move || {
        for l in crate::subtitle::vobsub::lossy_lines(out) {
            if tx.send(l).is_err() {
                break;
            }
        }
    });
    let err_reader = std::thread::spawn(move || {
        let mut s = vec![];
        let _ = err.read_to_end(&mut s);
        String::from_utf8_lossy(&s).into_owned()
    });
    let started = std::time::Instant::now();
    let mut log: Vec<String> = vec![];
    let status = loop {
        for l in rx.try_iter() {
            if let Some(rest) = l.trim().strip_prefix("Decoding frame ") {
                let nm = rest.split_whitespace().next().unwrap_or("");
                if let Some((n, m)) = nm.split_once('/')
                    && let (Ok(n), Ok(m)) = (n.parse(), m.parse())
                {
                    progress(n, m);
                }
            }
            log.push(l);
        }
        if cancel() || started.elapsed() > LIMIT {
            let _ = child.kill();
            let _ = child.wait();
            return Err(if cancel() {
                "stopped".into()
            } else {
                format!("{label} ทำงานนานเกินครึ่งชั่วโมง หยุดให้แล้ว")
            });
        }
        match child.try_wait() {
            Ok(Some(st)) => break st,
            Ok(None) => std::thread::sleep(Duration::from_millis(60)),
            Err(e) => return Err(format!("{label} ทำงานไม่สำเร็จ {e}")),
        }
    };
    let _ = reader.join();
    log.extend(rx.try_iter());
    let errs = err_reader.join().unwrap_or_default();
    if status.success() {
        return Ok(log);
    }
    // 0xC0000005 โปรแกรมพังตอนอ่านไฟล์ (เจอกับ VobSub ตัวอย่างของ ffmpeg)
    if status.code() == Some(0xC000_0005u32 as i32) {
        return Err(format!(
            "{label} อ่านซับนี้ไม่ได้และหยุดทำงาน{}",
            if engine == "seconv" {
                ""
            } else {
                " ลองเลือกตัวแปลง Subtitle Edit แทน"
            }
        ));
    }
    let why = errs
        .lines()
        .chain(log.iter().map(String::as_str))
        .map(str::trim)
        .rfind(|l| l.starts_with("ERROR") || l.contains("rror"))
        .or_else(|| {
            log.iter()
                .map(String::as_str)
                .map(str::trim)
                .rfind(|l| !l.is_empty())
        })
        .unwrap_or("")
        .to_string();
    Err(format!("{label} แปลงไม่สำเร็จ {why}").trim_end().to_string())
}

/// ขนาดภาพของซับภาพจาก ffprobe · อ่านไม่ได้ได้ None
pub(super) fn probe(tools: &Path, f: &Path) -> Option<(String, u32, u32)> {
    let o = run_tool_timeout(
        tools,
        "ffprobe",
        [
            "-v".as_ref(),
            "error".as_ref(),
            "-show_entries".as_ref(),
            "stream=codec_name,width,height".as_ref(),
            "-of".as_ref(),
            "csv=p=0".as_ref(),
            f.as_os_str(),
        ],
        Duration::from_secs(60),
    )
    .ok()?;
    let s = String::from_utf8_lossy(&o.stdout);
    let l = s.lines().next()?.trim().trim_end_matches(',');
    let mut it = l.split(',');
    let c = it.next()?.to_string();
    let w = it.next().and_then(|x| x.parse().ok()).unwrap_or(0);
    let h = it.next().and_then(|x| x.parse().ok()).unwrap_or(0);
    Some((c, w, h))
}
