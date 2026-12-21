//! ภาพคลื่นเสียงสองไฟล์ให้เทียบด้วยตา และไฟล์ตัวอย่างที่เลื่อนเสียงแล้วให้ฟังก่อนบันทึก
//! แยกจาก audio/delay.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R7 (BUGS ข้อ 977.7) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด
#![allow(
    clippy::unwrap_used,
    reason = "ของเดิมก่อนตั้งราวกั้น เก็บทีละไฟล์ จำนวนต่อไฟล์ห้ามเพิ่ม scripts/check-rust-guard.mjs BUGS ข้อ 195.4"
)]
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

pub(super) fn hms(t: f64) -> String {
    let t = t.max(0.0);
    format!(
        "{:02}:{:02}:{:06.3}",
        (t / 3600.0) as u64,
        ((t % 3600.0) / 60.0) as u64,
        t % 60.0
    )
}

/// อาร์กิวเมนต์ mkvmerge ของไฟล์ลองฟัง · ภาพจากหนังอย่างเดียว เสียงใหม่ใส่ดีเลย์ ตัดเฉพาะช่วง [at, at + len]
pub fn preview_args(
    movie: &Path,
    file: &Path,
    tid: u64,
    delay_ms: f64,
    at: f64,
    len: f64,
    out: &Path,
) -> Vec<OsString> {
    vec![
        "--ui-language".into(),
        "en".into(),
        "-q".into(),
        "-o".into(),
        out.into(),
        "--split".into(),
        format!("parts:{}-{}", hms(at), hms(at + len)).into(),
        "-A".into(),
        "-S".into(),
        "-B".into(),
        "-M".into(),
        "--no-chapters".into(),
        "--no-global-tags".into(),
        movie.into(),
        "-a".into(),
        tid.to_string().into(),
        "-D".into(),
        "-S".into(),
        "-B".into(),
        "-M".into(),
        "--no-chapters".into(),
        "--no-global-tags".into(),
        "--sync".into(),
        format!("{tid}:{}", delay_ms.round() as i64).into(),
        "--default-track-flag".into(),
        format!("{tid}:1").into(),
        file.into(),
    ]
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
    tid: u64,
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
    let args = preview_args(movie, file, tid, delay_ms, at, 20.0, &base);
    let o = run_tool_timeout(&tools, "mkvmerge", &args, Duration::from_secs(120))?;
    if !tool_succeeded("mkvmerge", &o.status) {
        return Err(format!(
            "ทำไฟล์ลองฟังไม่ได้  {}",
            String::from_utf8_lossy(&o.stdout)
                .lines()
                .rfind(|l| l.contains("Error"))
                .unwrap_or("")
        ));
    }
    // mkvmerge ตอนตัดช่วงเติมเลขลำดับท้ายชื่อ (-001)
    let stem = base.file_stem().unwrap().to_string_lossy().to_string();
    let made = std::fs::read_dir(&tmp)
        .ok()
        .and_then(|rd| {
            rd.flatten().map(|e| e.path()).find(|p| {
                p.file_name()
                    .is_some_and(|n| n.to_string_lossy().starts_with(&stem))
            })
        })
        .ok_or("ทำไฟล์ลองฟังไม่สำเร็จ หาไฟล์ที่ได้ไม่เจอ")?;
    let mut cmd = format!(
        "mkvmerge {}",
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
