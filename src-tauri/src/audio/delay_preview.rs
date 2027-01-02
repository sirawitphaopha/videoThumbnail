//! ภาพคลื่นเสียงสองไฟล์ให้เทียบด้วยตา และไฟล์ตัวอย่างที่เลื่อนเสียงแล้วให้ฟังก่อนบันทึก
//! แยกจาก audio/delay.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R7 (BUGS ข้อ 977.7) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด
use super::*;

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct View {
    /// ยอดคลื่นเสียงเดิมทีละคอลัมน์ 0–1 ช่วง [at, at + len]
    pub a: Vec<f32>,
    /// ยอดคลื่นเสียงใหม่ ช่วง [at − margin, at + len + margin] ยังไม่ใส่ดีเลย์
    pub b: Vec<f32>,
    /// คอลัมน์ต่อวินาที
    pub cps: f64,
    pub at: f64,
    pub len: f64,
    pub margin: f64,
}

pub(crate) fn peaks(x: &[f32], per: usize) -> Vec<f32> {
    let v: Vec<f32> = x
        .chunks(per.max(1))
        .map(|c| c.iter().fold(0f32, |m, &s| m.max(s.abs())))
        .collect();
    let top = v.iter().cloned().fold(1e-6f32, f32::max);
    v.iter()
        .map(|&p| (p / top * 1000.0).round() / 1000.0)
        .collect()
}

/// คลื่นเสียงสองแทร็กไว้วาดซ้อน · เลื่อนเสียงใหม่บนจอได้ ±margin โดยไม่ต้องถอดใหม่
pub fn view(
    tools: &Path,
    (a_path, a_stream): (&Path, u64),
    (b_path, b_stream): (&Path, u64),
    (at, len): (f64, f64),
    margin: f64,
    speed: Option<[f64; 2]>,
    cols: usize,
) -> Result<View, String> {
    let s = speed.map_or(1.0, |p| p[1] / p[0]);
    let a = decode(tools, a_path, a_stream, at, len)?;
    let b = decode_b(tools, b_path, b_stream, at - margin, len + 2.0 * margin, s)?;
    let per = ((len * FS) as usize / cols.max(50)).max(1);
    Ok(View {
        a: peaks(&a, per),
        b: peaks(&b, per),
        cps: FS / per as f64,
        at,
        len,
        margin,
    })
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Preview {
    /// ไฟล์ลองฟังในโฟลเดอร์ชั่วคราว
    pub file: String,
    /// ชื่อโปรแกรมเล่น · ว่าง = โปรแกรมหลักของ Windows
    pub player: String,
    /// คำสั่งที่ใช้ทำไฟล์กับคำสั่งเปิด (แสดงในรุ่นทดสอบ)
    pub cmd: String,
    /// เปิดโปรแกรมเล่นแล้วไหม (รุ่นทดสอบสั่งไม่เปิดได้)
    pub opened: bool,
}

/// อาร์กิวเมนต์ ffmpeg ของไฟล์ลองฟัง · ภาพจากหนังอย่างเดียว เสียงใหม่เลื่อนตามดีเลย์ ตัดเฉพาะช่วง [at, at + len]
/// กระโดดไปช่วงนั้นเลยทั้งสองไฟล์ เดิมให้ mkvmerge ตัด ซึ่งอ่านตั้งแต่ต้นเรื่อง หนัง 10 GB ใช้ 48 วินาที หนัง 60 GB เกินเวลาทุกครั้ง (BUGS ข้อ 1526)
/// เวลานับตามที่จดในไฟล์ (-seek_timestamp) แบบเดียวกับ --sync ของ mkvmerge แทร็กที่เริ่มช้าอยู่แล้วจึงไม่คลาด
pub fn preview_args(
    movie: &Path,
    file: &Path,
    stream: u64,
    delay_ms: f64,
    at: f64,
    len: f64,
    out: &Path,
) -> Vec<OsString> {
    let late = delay_ms / 1000.0;
    // เสียงของวินาทีที่ at ในหนังอยู่ที่ at ลบดีเลย์ · ก่อนต้นไฟล์ไม่มีเสียงให้อ่าน เลื่อนจุดฟังออกไป
    let at = at.max(late).max(0.0);
    let from = |sec: f64| {
        let line = format!("-seek_timestamp 1 -ss {sec:.3} -t {len:.3} -i");
        crate::app::tools::words(&line)
    };
    let mut a = crate::app::tools::words("-v error -nostdin -y");
    a.extend(from(at));
    a.push(movie.into());
    a.extend(from(at - late));
    a.push(file.into());
    let line = format!("-map 0:V:0 -map 1:{stream} -c copy -f matroska");
    a.extend(crate::app::tools::words(&line));
    a.push(out.into());
    a
}

pub(super) fn quote(a: &OsString) -> String {
    let s = a.to_string_lossy();
    if s.contains([' ', '(', ')']) {
        format!("\"{s}\"")
    } else {
        s.to_string()
    }
}

/// ทำไฟล์ลองฟังแล้วเปิด · dry (เฉพาะรุ่นทดสอบ) ทำไฟล์แต่ไม่เปิดโปรแกรมเล่น คืนคำสั่งให้ตัวตรวจ
pub(super) fn make_preview(
    app: &AppHandle,
    movie: &Path,
    file: &Path,
    stream: u64,
    delay_ms: f64,
    at: f64,
    dry: bool,
) -> Result<Preview, String> {
    let tools = tools_dir(app)?;
    let tmp = app
        .path()
        .app_local_data_dir()
        .map_err(|e| e.to_string())?
        .join("tmp");
    std::fs::create_dir_all(&tmp).map_err(|e| e.to_string())?;
    // ไฟล์ลองฟังรอบก่อนลบทิ้ง ไม่ให้สะสมในโฟลเดอร์ชั่วคราว
    if let Ok(rd) = std::fs::read_dir(&tmp) {
        for e in rd.flatten() {
            if e.file_name()
                .to_string_lossy()
                .starts_with("delay-preview-")
            {
                let _ = std::fs::remove_file(e.path());
            }
        }
    }
    let base = tmp.join(format!(
        "delay-preview-{}.mkv",
        crate::cover::poster_image::unique()
    ));
    let args = preview_args(movie, file, stream, delay_ms, at, 20.0, &base);
    let o = run_tool_timeout(&tools, "ffmpeg", &args, Duration::from_secs(120))?;
    if !tool_succeeded("ffmpeg", &o.status) || !base.is_file() {
        let why = crate::app::tools::output_fail("ffmpeg", &o, true);
        return Err(format!("ทำไฟล์ลองฟังไม่ได้  {why}"));
    }
    let made = base;
    let mut cmd = format!(
        "ffmpeg {}",
        args.iter().map(quote).collect::<Vec<_>>().join(" ")
    );
    let player = crate::media::check::player_for(app, &made)?;
    let name = player
        .as_ref()
        .and_then(|p| p.file_stem())
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_default();
    if let Some(exe) = &player {
        cmd.push('\n');
        cmd.push_str(&quote(&exe.clone().into_os_string()));
        cmd.push(' ');
        cmd.push_str(&quote(&made.clone().into_os_string()));
    }
    let mut opened = false;
    if !dry {
        match &player {
            Some(exe) => {
                std::process::Command::new(exe)
                    .arg(&made)
                    .spawn()
                    .map_err(|e| format!("เปิดโปรแกรมเล่นหนังไม่ได้: {e}"))?;
            }
            None => {
                use tauri_plugin_opener::OpenerExt;
                app.opener()
                    .open_path(made.to_string_lossy().to_string(), None::<&str>)
                    .map_err(|e| format!("เปิดเล่นไม่ได้: {e}"))?;
            }
        }
        opened = true;
    }
    Ok(Preview {
        file: made.to_string_lossy().to_string(),
        player: name,
        cmd,
        opened,
    })
}
