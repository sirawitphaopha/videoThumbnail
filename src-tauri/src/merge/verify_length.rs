//! ตรวจความยาวทีละแทร็กหลังรวม (BUGS ข้อ 1509 · รายงานตรวจรวมข้อ 166)
//! ความยาวของทั้งไฟล์คือแทร็กที่ยาวที่สุด เสียงแทร็กที่สองขาดกลางเรื่องแล้วทั้งไฟล์ยังยาวเท่าเดิม
use super::*;
use crate::app::streams::stated;
use crate::media::check::start_time;

/// ภาพ เสียง ซับ ตามลำดับในไฟล์ ไม่นับรูปปกที่ฝังเป็นสตรีม
pub(super) fn film_streams(ff: &Value) -> Vec<&Value> {
    let all = ff["streams"].as_array().into_iter().flatten();
    all.filter(|s| {
        matches!(
            s["codec_type"].as_str(),
            Some("video" | "audio" | "subtitle")
        ) && s["disposition"]["attached_pic"].as_i64() != Some(1)
    })
    .collect()
}

/// ขาดเกินนี้ถึงนับ เฟรมสุดท้ายของเสียงแต่ละชนิดยาวไม่เท่ากัน
const SLACK: f64 = 1.0;
/// ย้อนจากท้ายที่จดไว้เท่านี้แล้วอ่านถึงท้ายไฟล์
const LOOK_BACK: f64 = 30.0;

/// แทร็กที่จบก่อนต้นทาง ข้อความละแทร็ก
/// ความยาวที่จดในหัวไฟล์อาจค้างจากไฟล์ก่อนตัด จึงใช้แค่หาตัวที่น่าสงสัย แล้วดูเวลาจบจริงของทั้งสองไฟล์
/// ซับไม่ตรวจ บรรทัดสุดท้ายจบก่อนหนังเป็นปกติ (verify_lost.rs นับบรรทัดแทน)
/// whole ความยาวหนัง ใช้แทนเมื่อต้นทางไม่ได้จดความยาวรายแทร็ก เช่น TS VOB · เดิมข้ามเงียบ จอบอกว่าตรวจแล้ว (BUGS ข้อ 1534)
pub(super) fn cut_short(
    tools: &Path,
    file: &Path,
    kept: &[&Track],
    ff: &Value,
    whole: Option<f64>,
) -> Vec<String> {
    let made = film_streams(ff);
    let mut why = vec![];
    for (i, t) in kept
        .iter()
        .enumerate()
        .filter(|(_, t)| t.kind != "subtitle")
    {
        let lasts = t.duration.or(whole.filter(|_| t.in_movie));
        let Some((new, want, from)) = made.get(i).and_then(|s| Some((*s, lasts?, t.ff?))) else {
            continue;
        };
        if stated(new).is_none_or(|got| got + SLACK >= want) {
            continue;
        }
        let delay = t.delay as f64 / 1000.0;
        // เวลาในไฟล์อัดจากทีวีเริ่มที่หลักพันวินาทีได้ ตัวรวมเลื่อนให้เริ่มใกล้ศูนย์ เทียบเป็นเวลานับจากต้นเรื่อง
        // เดิมเทียบเวลาดิบ ไฟล์ใหม่ที่ครบถูกลบทิ้ง (BUGS ข้อ 1526)
        let starts = (
            start_time(tools, Path::new(&t.src)),
            start_time(tools, file),
        );
        // ถามเวลาเริ่มไม่ได้ เทียบไม่ได้ ไม่เอามาตัดสินว่าไฟล์ใหม่ขาด
        let (Some(old_start), Some(new_start)) = starts else {
            continue;
        };
        let Some(raw) = real_end(tools, Path::new(&t.src), from, old_start + want) else {
            continue;
        };
        let source_end = raw - old_start;
        let nth = new["index"].as_u64().unwrap_or(i as u64);
        // ไฟล์ใหม่ที่ไม่ถูกเลื่อน (MKV ที่เริ่มกลางเรื่องอยู่แล้ว) หักเท่าต้นทาง ไม่หักเกิน
        let kept_start = new_start.min(old_start).max(0.0);
        let new_end = real_end(tools, file, nth, kept_start + source_end + delay)
            .map_or(0.0, |end| end - kept_start);
        if new_end + SLACK < source_end + delay {
            why.push(format!(
                "แทร็กที่ {} {}จบที่ {new_end:.2} วินาที ต้นทางจบที่ {:.2} วินาที",
                i + 1,
                kind_word(&t.kind),
                source_end + delay
            ));
        }
    }
    why
}

/// ไฟล์ใหม่ต้องยาวถึงวินาทีไหน คิดจากแทร็กที่เก็บไว้ ไม่ใช่ทั้งไฟล์เดิม (BUGS ข้อ 1526)
/// เอาเสียงที่ยาวกว่าภาพออก เลื่อนให้มาเร็วขึ้น หรือเปลี่ยนความเร็ว ไฟล์ใหม่สั้นลงเป็นเรื่องถูก
/// ไม่มีคือบอกไม่ได้ ไม่เอามาตัดสิน
pub(super) fn should_last(tracks: &[Track], movie: Option<f64>) -> Option<f64> {
    let speed = |t: &Track| match t.convert.as_ref().and_then(|c| c.speed) {
        Some([from, to]) if from > 0.0 && to > 0.0 => from / to,
        _ => 1.0,
    };
    let as_it_was = tracks
        .iter()
        .all(|t| t.keep && t.delay >= 0 && speed(t) == 1.0);
    if as_it_was {
        return movie;
    }
    let film = tracks.iter().filter(|t| t.keep && t.kind != "subtitle");
    let ends: Option<Vec<f64>> = film
        .map(|t| Some(t.duration? * speed(t) + t.delay as f64 / 1000.0))
        .collect();
    let end = ends?.into_iter().reduce(f64::max)?;
    Some(movie.map_or(end, |whole| end.min(whole)))
}

/// เวลาจบของแพ็กเก็ตสุดท้ายในแทร็ก · อ่านจากก่อนถึงท้ายเล็กน้อย ไม่เจอเลยค่อยอ่านทั้งแทร็ก
fn real_end(tools: &Path, file: &Path, stream: u64, near: f64) -> Option<f64> {
    let last = |from: Option<f64>| {
        let mut args: Vec<OsString> = ["-v", "error", "-select_streams"].map(Into::into).into();
        args.push(stream.to_string().into());
        if let Some(from) = from {
            args.extend(["-read_intervals".into(), format!("{from:.3}%").into()]);
        }
        args.extend(
            [
                "-show_entries",
                "packet=pts_time,duration_time",
                "-of",
                "csv=p=0",
            ]
            .map(Into::into),
        );
        args.push(file.into());
        let out = run_tool_timeout(tools, "ffprobe", &args, Duration::from_secs(600)).ok()?;
        String::from_utf8_lossy(&out.stdout)
            .lines()
            .filter_map(|l| {
                let mut v = l.split(',').map(|x| x.trim().parse::<f64>().ok());
                Some(v.next()?? + v.next().flatten().unwrap_or(0.0))
            })
            .reduce(f64::max)
    };
    last(Some((near - LOOK_BACK).max(0.0))).or_else(|| last(None))
}

#[cfg(test)]
#[path = "verify_length_tests.rs"]
mod tests;
