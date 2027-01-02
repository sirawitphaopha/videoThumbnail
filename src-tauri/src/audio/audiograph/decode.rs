//! กราฟเสียง ถอดเสียงด้วย ffmpeg เป็นตัวเลขทีละช่อง
//! แยกจาก audiograph/mod.rs ตอนแบ่งไฟล์ทั้งโปรเจกต์ (BUGS ข้อ 153 ขั้น 12) ย้ายมาทั้งก้อน · ของที่ mod.rs กับไฟล์ข้างกันใช้ร่วม เติม pub(crate) เท่าที่ตัวคอมไพล์ต้องการ
use super::*;
use crate::app::lock::LockExt;

// ---------- ถอดเสียงด้วย ffmpeg ----------

pub(crate) struct Run {
    /// ข้อความผิดพลาดท้าย ๆ ไว้บอกตอนอ่านไม่ได้
    pub(crate) tail: Vec<String>,
    /// ความดังทุก 0.1 วินาที (เวลา, Momentary LUFS) และสรุป
    pub(crate) loud: Vec<(f64, f64)>,
    pub(crate) integrated: Option<f64>,
    pub(crate) lra: Option<f64>,
    pub(crate) true_peak: Option<f64>,
}

fn after_num(l: &str, key: &str) -> Option<f64> {
    let i = l.find(key)? + key.len();
    let s: String = l[i..]
        .trim_start()
        .chars()
        .take_while(|c| c.is_ascii_digit() || *c == '.' || *c == '-')
        .collect();
    s.parse().ok()
}

/// ส่วนของแทร็กที่จะถอด
#[derive(Default)]
pub(crate) struct Cut {
    pub(crate) track: usize,
    /// จำนวนช่องเสียง
    pub(crate) ch: usize,
    /// วินาทีที่เริ่ม ไม่ใส่คือต้นไฟล์
    pub(crate) start: Option<f64>,
    /// ความยาวเป็นวินาที ไม่ใส่คือจนจบ
    pub(crate) len: Option<f64>,
    /// ให้ ffmpeg วัดความดังด้วย
    pub(crate) loudness: bool,
}

/// เปิด ffmpeg ถอดแทร็ก แล้วป้อนตัวเลขทีละเฟรม (ทุกช่องของเวลาเดียวกัน) · stop คืน true = หยุด · คืน None ถ้าโดนหยุด
pub(crate) fn decode(
    tools: &Path,
    path: &Path,
    cut: &Cut,
    feed: &mut dyn FnMut(&[f32]),
    stop: &dyn Fn() -> bool,
) -> Result<Option<Run>, String> {
    let Cut {
        track,
        ch,
        start,
        len,
        loudness,
    } = *cut;
    let mut args: Vec<OsString> = vec![
        "-nostdin".into(),
        "-hide_banner".into(),
        "-nostats".into(),
        "-v".into(),
        (if loudness { "info" } else { "error" }).into(),
    ];
    // เวลาเริ่มกับความยาวส่งทศนิยม 6 หลัก (ไมโครวินาที) · เดิม 3 หลัก ซูมลึกแล้วภาพคลาดจากเวลาบนแกนได้ถึงครึ่งมิลลิวินาที
    // (เทียบกับเสียงที่ถอดแยกด้วย ffmpeg พบเลื่อน 18 ตัวอย่างที่ 44.1 kHz · พี่กันถาม 11 พ.ย. 2569 "มันคือกราฟเสียงจริงไหม ไม่ได้ใช่มโนเนอะ")
    // ต้นไฟล์ไม่ถึงสองวินาทีถอดแล้วตัดทิ้ง ไม่กระโดด ไฟล์อัดทีวีกระโดดแล้วได้เสียงว่าง (แบบ cut_args ของ subaudio.rs)
    let seek = start.map(|s| [OsString::from("-ss"), format!("{s:.6}").into()]);
    let early = start.is_some_and(|s| s < 2.0);
    if !early {
        args.extend(seek.clone().into_iter().flatten());
    }
    args.extend(["-i".into(), path.into()]);
    if early {
        args.extend(seek.into_iter().flatten());
    }
    if let Some(l) = len {
        args.extend(["-t".into(), format!("{l:.6}").into()]);
    }
    if loudness {
        args.extend([
            "-filter_complex".into(),
            format!("[0:a:{track}]asplit=2[p][l];[l]ebur128=peak=true[e]").into(),
            "-map".into(),
            "[p]".into(),
            "-f".into(),
            "f32le".into(),
            "-c:a".into(),
            "pcm_f32le".into(),
            "pipe:1".into(),
            "-map".into(),
            "[e]".into(),
            "-f".into(),
            "null".into(),
            "-".into(),
        ]);
    } else {
        args.extend([
            "-map".into(),
            format!("0:a:{track}").into(),
            "-f".into(),
            "f32le".into(),
            "-c:a".into(),
            "pcm_f32le".into(),
            "pipe:1".into(),
        ]);
    }
    let mut child = crate::app::tools::tool_command(tools, "ffmpeg", &args)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("เรียก ffmpeg ไม่ได้: {e}"))?;
    crate::app::winutil::kill_with_app(&child);
    let err = child.stderr.take().ok_or("อ่านผลของ ffmpeg ไม่ได้")?;
    let state = Arc::new(Mutex::new(Run {
        tail: Vec::new(),
        loud: Vec::new(),
        integrated: None,
        lra: None,
        true_peak: None,
    }));
    let st = state.clone();
    let reader = std::thread::spawn(move || {
        let mut summary = false;
        for l in BufReader::new(err).lines().map_while(Result::ok) {
            let mut g = st.lock_or_recover();
            if l.contains("Parsed_ebur128") && l.contains(" t:") {
                if let (Some(t), Some(m)) = (after_num(&l, " t:"), after_num(&l, " M:")) {
                    g.loud.push((t, m));
                }
                continue;
            }
            if l.contains("Summary:") {
                summary = true;
                continue;
            }
            let t = l.trim();
            if summary {
                if t.starts_with("I:") {
                    g.integrated = after_num(t, "I:");
                } else if t.starts_with("LRA:") {
                    g.lra = after_num(t, "LRA:");
                } else if t.starts_with("Peak:") {
                    g.true_peak = after_num(t, "Peak:");
                }
                continue;
            }
            if !t.is_empty() && !t.starts_with('[') || t.contains("rror") {
                g.tail.push(t.to_string());
                if g.tail.len() > 8 {
                    g.tail.remove(0);
                }
            }
        }
    });
    let mut out = child.stdout.take().ok_or("อ่านผลของ ffmpeg ไม่ได้")?;
    let mut buf = vec![0u8; 1 << 16];
    let mut carry: Vec<u8> = Vec::new();
    let frame_bytes = ch * 4;
    let mut frame = vec![0f32; ch];
    let mut stopped = false;
    let mut cut = false;
    loop {
        if stop() {
            stopped = true;
            let _ = child.kill();
            break;
        }
        let n = match out.read(&mut buf) {
            Ok(0) => break,
            Ok(n) => n,
            Err(_) => {
                cut = true;
                break;
            }
        };
        carry.extend_from_slice(&buf[..n]);
        let whole = carry.len() / frame_bytes * frame_bytes;
        for fb in carry[..whole].chunks_exact(frame_bytes) {
            for (i, s) in frame.iter_mut().enumerate() {
                *s = f32::from_le_bytes([fb[i * 4], fb[i * 4 + 1], fb[i * 4 + 2], fb[i * 4 + 3]]);
            }
            feed(&frame);
        }
        carry.drain(..whole);
    }
    let status = child.wait().map_err(|e| e.to_string())?;
    let _ = reader.join();
    if stopped {
        return Ok(None);
    }
    let run = std::mem::replace(
        &mut *state.lock_or_recover(),
        Run {
            tail: Vec::new(),
            loud: Vec::new(),
            integrated: None,
            lra: None,
            true_peak: None,
        },
    );
    whole(cut, &run.tail)?;
    if !tool_succeeded("ffmpeg", &status) && run.loud.is_empty() {
        return Err(format!(
            "ffmpeg อ่านเสียงไม่ได้  {}",
            crate::app::tools::explain_fail(
                "ffmpeg",
                &crate::app::tools::tool_lines(&run.tail.join("\n")),
                Some(&status)
            )
            .line()
        ));
    }
    Ok(Some(run))
}

/// ไดรฟ์หลุดกลางทาง ffmpeg ส่งเท่าที่อ่านได้แล้วจบว่าสำเร็จ · เดิมได้กราฟครึ่งเรื่องแล้วจำไว้ใช้ตลอด (BUGS ข้อ 1526)
/// cut ท่อของ ffmpeg ขาดก่อนจบ
pub(super) fn whole(cut: bool, tail: &[String]) -> Result<(), String> {
    if !cut && !crate::app::tools::torn(tail.iter().map(String::as_str)) {
        return Ok(());
    }
    Err("อ่านไฟล์ไม่จบ ไดรฟ์อาจหลุดหรือหลับไป ไฟล์อาจยังดีอยู่ เสียบไดรฟ์ให้แน่นแล้วลองใหม่".into())
}
