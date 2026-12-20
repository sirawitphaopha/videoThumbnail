//! วาดซับเป็นภาพด้วย ffmpeg (แบ่งจาก mod.rs BUGS ข้อ 850)

use super::*;

/// ffmpeg หนึ่งรอบ วาดซับที่เวลาที่ส่งมา · หนึ่งภาพได้สองภาพซ้อนบนล่าง คือซับบนพื้นดำทึบกับบนพื้นขาวทึบ (RGB) อ่านด้วย read_frame
/// ไม่ใช้โหมดพื้นโปร่งใสของตัวกรอง subtitles (alpha=1) เพราะคิดความโปร่งใสของสีโปร่งแสงผิด คูณซ้ำสองรอบ
/// (วัดแล้ว 14 พ.ย. 2569 เงาสี &H80 ทึบครึ่งเดียว ของจริงความทึบ 127 โหมดนี้ได้ 63 เงา ภาพเฟด ขอบเรืองแสงจึงจางกว่าตอนเล่น)
/// ส่วนการผสมลงพื้นทึบ ffmpeg ทำถูก ภาพบนพื้นดำคือสีคูณความโปร่งใสแล้ว และพื้นขาวลบพื้นดำบอกความโปร่งใส
pub(super) fn spawn_batch(
    tools: &Path,
    sub: &Path,
    fonts: Option<&Path>,
    w: u32,
    h: u32,
    times: &[i64],
) -> Result<(Child, ChildStdout), String> {
    let us: Vec<i64> = times.iter().map(|t| t * 1000).collect();
    spawn_pair(tools, sub, fonts, w, h, w, h, &us)
}

/// แบบเดียวกับ spawn_batch แต่วาดที่ขนาด w × h โดยบอก libass ว่าหนังจริงขนาด ow × oh (เส้นขอบกับเงาตอน ScaledBorderAndShadow ไม่ใช่ yes)
/// และเวลาเป็นไมโครวินาที · ภาพนิ่งของหน้าแก้ซับใช้ตัวนี้ด้วย (subshot.rs BUGS ข้อ 124)
#[allow(
    clippy::too_many_arguments,
    reason = "พารามิเตอร์แต่ละตัวเป็นค่าของขั้นตอนนี้โดยตรง รวมเป็นโครงสร้างแล้วอ่านยากกว่าและไม่มีที่อื่นใช้ร่วม (BUGS ข้อ 571.7)"
)]
pub(crate) fn spawn_pair(
    tools: &Path,
    sub: &Path,
    fonts: Option<&Path>,
    w: u32,
    h: u32,
    ow: u32,
    oh: u32,
    times_us: &[i64],
) -> Result<(Child, ChildStdout), String> {
    let times = times_us;
    // เวลาของภาพที่ N เป็นไมโครวินาที ผลรวม T × (N เท่ากับ i) · หน่วยเวลา AVTB ไม่ปัดเป็นวินาที (ภาพแหล่ง 1 ภาพต่อวินาทีปัด 4.5 วินาทีเป็น 4 บรรทัดที่เริ่ม 4.1 หาย)
    let expr = times
        .iter()
        .enumerate()
        .map(|(i, t)| format!("{}*eq(N,{i})", t.max(&0)))
        .collect::<Vec<_>>()
        .join("+");
    let s = crate::subtitle::subshot::subs_filter(sub, fonts, ow, oh, false);
    let fc = format!(
        "[0:v]settb=AVTB,setpts='{expr}',{s}[k];[1:v]settb=AVTB,setpts='{expr}',{s}[l];[k][l]vstack=inputs=2,format=rgb24[o]"
    );
    let n = times.len();
    let args: Vec<OsString> = vec![
        "-v".into(),
        "error".into(),
        "-nostdin".into(),
        "-f".into(),
        "lavfi".into(),
        "-i".into(),
        format!("color=c=black:s={w}x{h}:r=1:d={n},format=rgb24").into(),
        "-f".into(),
        "lavfi".into(),
        "-i".into(),
        format!("color=c=white:s={w}x{h}:r=1:d={n},format=rgb24").into(),
        "-filter_complex".into(),
        fc.into(),
        "-map".into(),
        "[o]".into(),
        "-frames:v".into(),
        n.to_string().into(),
        "-fps_mode".into(),
        "passthrough".into(),
        "-f".into(),
        "rawvideo".into(),
        "-pix_fmt".into(),
        "rgb24".into(),
        "-".into(),
    ];
    let mut child = tool_command(tools, "ffmpeg", &args)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("เปิด ffmpeg ไม่ได้ {e}"))?;
    // ปิดโปรแกรมระหว่างวาด ffmpeg ตายตาม (ผู้ช่วยตรวจทาน R18)
    crate::app::winutil::kill_with_app(&child);
    let out = child.stdout.take().ok_or("อ่านผลของ ffmpeg ไม่ได้")?;
    Ok((child, out))
}

/// ภาพคู่พื้นดำกับพื้นขาวจาก spawn_batch เป็น RGBA แบบคูณความโปร่งใส · สีคือภาพบนพื้นดำ ความโปร่งใสคือ 255 ลบ (ขาว − ดำ) เฉลี่ยสามช่องสี
pub fn pair_to_rgba(pair: &[u8], buf: &mut [u8]) {
    let n = buf.len() / 4;
    let (k, l) = pair.split_at(n * 3);
    for i in 0..n {
        let (b, wt) = (&k[i * 3..i * 3 + 3], &l[i * 3..i * 3 + 3]);
        let d: u32 = (0..3).map(|c| wt[c].saturating_sub(b[c]) as u32).sum();
        let a = 255 - ((d + 1) / 3).min(255) as u8;
        buf[i * 4] = b[0].min(a);
        buf[i * 4 + 1] = b[1].min(a);
        buf[i * 4 + 2] = b[2].min(a);
        buf[i * 4 + 3] = a;
    }
}

/// อ่านภาพถัดไปของ spawn_batch ลง buf (RGBA คูณความโปร่งใส ขนาด w × h × 4)
pub(super) fn read_frame(
    o: &mut ChildStdout,
    pair: &mut Vec<u8>,
    buf: &mut [u8],
) -> std::io::Result<()> {
    pair.resize(buf.len() / 4 * 6, 0);
    o.read_exact(pair)?;
    pair_to_rgba(pair, buf);
    Ok(())
}

pub(super) fn ffmpeg_err(child: &mut Child) -> String {
    let mut e = String::new();
    if let Some(mut s) = child.stderr.take() {
        let _ = s.read_to_string(&mut e);
    }
    let last = e
        .lines()
        .rev()
        .find(|l| !l.trim().is_empty())
        .unwrap_or("")
        .trim()
        .to_string();
    if last.is_empty() {
        "วาดซับไม่สำเร็จ".into()
    } else {
        format!("วาดซับไม่สำเร็จ {last}")
    }
}
