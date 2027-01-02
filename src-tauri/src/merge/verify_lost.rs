//! ของที่หายได้ทั้งที่จำนวนแทร็กกับความยาวถูก บทของหนัง บรรทัดซับ และดีเลย์ที่สั่ง (BUGS ข้อ 1534)
//! เดิมตัวตรวจหลังรวมไม่ดูสามอย่างนี้ แต่จอบอกว่าตรวจแล้ว
use super::*;

/// ซับเหลือน้อยกว่านี้ถึงนับว่าขาด ตัวรวมทิ้งบรรทัดว่างได้เอง ต้นทางกับไฟล์ใหม่จึงไม่เท่ากันเป๊ะ
const SUB_LEFT: f64 = 0.9;
/// เลื่อนน้อยกว่านี้ไม่ตรวจ เฟรมแรกของเสียงแต่ละชนิดคลาดกันได้
const DELAY_SEEN: f64 = 1.0;
const DELAY_SLACK: f64 = 0.5;

/// ข้อความละเรื่องที่หาย · ว่างคือครบ
pub(super) fn lost(tools: &Path, file: &Path, req: &MergeReq, tracks: &[Track]) -> Vec<String> {
    let kept: Vec<&Track> = tracks.iter().filter(|t| t.keep).collect();
    let Ok(ff) = ffprobe_json(tools, file) else {
        return vec![];
    };
    let made = film_streams(&ff);
    let starts = starts_of(tools, file, req.output, &made);
    let mut why: Vec<String> = chapters(tools, file, req).into_iter().collect();
    for (i, t) in kept.iter().enumerate() {
        let Some(new) = made.get(i) else { break };
        let n = i + 1;
        if t.kind == "subtitle"
            && let Some((got, want)) = cut_subtitle(tools, file, t, new)
        {
            why.push(format!("แทร็กที่ {n} ซับมี {got} บรรทัด ต้นทางมี {want} บรรทัด"));
        }
        let delay = t.delay as f64 / 1000.0;
        if delay >= DELAY_SEEN
            && let Some(start) = starts.get(i).copied().flatten()
            && start + DELAY_SLACK < delay
        {
            why.push(format!(
                "แทร็กที่ {n} {}เริ่มที่ {start:.2} วินาที ที่สั่งให้เลื่อนไป {delay:.2} วินาที",
                kind_word(&t.kind)
            ));
        }
    }
    why
}

/// บทในไฟล์ใหม่ไม่น้อยกว่าที่สั่ง · ไม่ได้แก้บทคือเท่าหนังเดิม
fn chapters(tools: &Path, file: &Path, req: &MergeReq) -> Option<String> {
    let count = |f: &Path| crate::media::chapters::read(tools, f).ok().map(|c| c.len());
    let want = match &req.chapters {
        Some(edited) => edited.len(),
        None => count(Path::new(&req.movie))?,
    };
    let got = count(file)?;
    (got < want).then(|| format!("บทของหนังมี {got} บท ต้องมี {want} บท"))
}

/// เวลาเริ่มของแต่ละแทร็ก · MKV ถาม mkvmerge เพราะ ffprobe บอกเวลาเริ่มของซับเป็นศูนย์เสมอ
fn starts_of(tools: &Path, file: &Path, output: Output, made: &[&Value]) -> Vec<Option<f64>> {
    if output == Output::Mp4 {
        let start = |s: &&Value| s["start_time"].as_str()?.parse().ok();
        return made.iter().map(start).collect();
    }
    let read = mkv_json(tools, file).unwrap_or_default();
    let all = read["tracks"].as_array().into_iter().flatten();
    all.map(|t| Some(t["properties"]["minimum_timestamp"].as_f64()? / 1e9))
        .collect()
}

/// จำนวนบรรทัดซับของไฟล์ใหม่กับต้นทาง เมื่อขาดจริง
/// จำนวนที่จดในหัวไฟล์อาจค้างจากไฟล์ก่อนตัด จึงใช้แค่หาตัวที่น่าสงสัย แล้วนับจริงทั้งสองไฟล์
fn cut_subtitle(tools: &Path, file: &Path, t: &Track, new: &Value) -> Option<(u64, u64)> {
    let few = |got: u64, want: u64| (got as f64) < want as f64 * SUB_LEFT;
    let number = |v: &Value| v.as_str()?.parse::<u64>().ok();
    let noted = number(&new["tags"]["NUMBER_OF_FRAMES"]).or_else(|| number(&new["nb_frames"]));
    match (noted, t.frames) {
        (Some(got), Some(want)) if !few(got, want) => return None,
        // ต้นทางไม่ได้จดไว้ นับจากหนังทั้งเรื่องช้า นับเฉพาะไฟล์ซับที่เพิ่ม
        (_, None) if t.in_movie => return None,
        _ => {}
    }
    let want = packets(tools, Path::new(&t.src), t.ff?)?;
    let got = packets(tools, file, new["index"].as_u64()?)?;
    few(got, want).then_some((got, want))
}

fn packets(tools: &Path, file: &Path, stream: u64) -> Option<u64> {
    let index = stream.to_string();
    let args = [
        OsStr::new("-v"),
        OsStr::new("error"),
        OsStr::new("-select_streams"),
        OsStr::new(&index),
        OsStr::new("-count_packets"),
        OsStr::new("-show_entries"),
        OsStr::new("stream=nb_read_packets"),
        OsStr::new("-of"),
        OsStr::new("csv=p=0"),
        file.as_os_str(),
    ];
    let out = run_tool_timeout(tools, "ffprobe", args, Duration::from_secs(600)).ok()?;
    let said = String::from_utf8_lossy(&out.stdout);
    said.lines()
        .find_map(|l| l.trim().trim_end_matches(',').parse().ok())
}

#[cfg(test)]
#[path = "verify_lost_tests.rs"]
mod tests;
