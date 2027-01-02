//! หาจุดเปลี่ยนฉาก (แบ่งจาก vidframes.rs BUGS ข้อ 850)

use super::*;

/// เวลาที่ scdet เจอ จากข้อความของ ffmpeg `lavfi.scd.score: 16.139, lavfi.scd.time: 4`
pub(super) fn scene_times(stderr: &str) -> Vec<f64> {
    stderr
        .lines()
        .filter_map(|l| {
            l.split("lavfi.scd.time:")
                .nth(1)?
                .trim()
                .split(|c: char| c.is_whitespace() || c == ',')
                .next()?
                .parse()
                .ok()
        })
        .collect()
}

/// เวลาจาก ffmpeg (นับจาก start_time ของไฟล์) เป็นเลขเฟรมที่ใกล้ที่สุด
pub(super) fn frame_near(t: &VidTable, sec: f64) -> u32 {
    let ms = sec * 1000.0 + t.start * 1000.0 - t.base as f64;
    let i = t.times.partition_point(|&x| (x as f64) < ms);
    if i == 0 {
        return 0;
    }
    if i >= t.times.len() {
        return (t.times.len() - 1) as u32;
    }
    if ms - t.times[i - 1] as f64 <= t.times[i] as f64 - ms {
        (i - 1) as u32
    } else {
        i as u32
    }
}

/// หาจุดเปลี่ยนฉาก · ถอดภาพทั้งเรื่องแบบย่อเล็ก on(วินาทีที่ถอดถึง) · คืนเลขเฟรมแรกของแต่ละฉาก
pub fn scenes(
    tools: &Path,
    t: &VidTable,
    movie: &Path,
    threshold: f64,
    stop: &dyn Fn() -> bool,
    on: &mut dyn FnMut(f64),
) -> Result<Option<Vec<u32>>, String> {
    let vf = format!("scale=320:-2,scdet=t={threshold}");
    let args: Vec<OsString> = vec![
        "-hide_banner".into(),
        "-nostdin".into(),
        "-nostats".into(),
        "-progress".into(),
        "pipe:1".into(),
        "-threads".into(),
        "4".into(),
        "-i".into(),
        movie.into(),
        "-map".into(),
        "0:V:0".into(),
        "-an".into(),
        "-sn".into(),
        "-dn".into(),
        "-vf".into(),
        vf.into(),
        "-f".into(),
        "null".into(),
        "-".into(),
    ];
    let mut on_line = |l: &str| {
        if let Some(us) = l
            .strip_prefix("out_time_us=")
            .and_then(|v| v.trim().parse::<i64>().ok())
        {
            on(us as f64 / 1e6);
        }
    };
    match crate::app::outfile::run_live(tools, "ffmpeg", &args, stop, &mut on_line)? {
        crate::app::outfile::Run::Cancelled => Ok(None),
        crate::app::outfile::Run::Done(st, err) => {
            if !tool_succeeded("ffmpeg", &st) {
                let why = explain_fail("ffmpeg", &tool_lines(&err), Some(&st));
                return Err(format!("หาจุดเปลี่ยนฉากไม่สำเร็จ {}", why.line()));
            }
            let mut v: Vec<u32> = scene_times(&err)
                .into_iter()
                .map(|s| frame_near(t, s))
                .collect();
            v.sort_unstable();
            v.dedup();
            Ok(Some(v))
        }
    }
}
