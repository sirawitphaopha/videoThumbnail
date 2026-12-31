//! ตรวจความยาวทีละแทร็กหลังรวม (BUGS ข้อ 1509 · รายงานตรวจรวมข้อ 166)
//! ความยาวของทั้งไฟล์คือแทร็กที่ยาวที่สุด เสียงแทร็กที่สองขาดกลางเรื่องแล้วทั้งไฟล์ยังยาวเท่าเดิม
use super::*;

/// ขาดเกินนี้ถึงนับ เฟรมสุดท้ายของเสียงแต่ละชนิดยาวไม่เท่ากัน
const SLACK: f64 = 1.0;
/// ย้อนจากท้ายที่จดไว้เท่านี้แล้วอ่านถึงท้ายไฟล์
const LOOK_BACK: f64 = 30.0;

/// แทร็กที่จบก่อนต้นทาง ข้อความละแทร็ก
/// ความยาวที่จดในหัวไฟล์อาจค้างจากไฟล์ก่อนตัด จึงใช้แค่หาตัวที่น่าสงสัย แล้วดูเวลาจบจริงของทั้งสองไฟล์
/// ซับไม่ตรวจ บรรทัดสุดท้ายจบก่อนหนังเป็นปกติ
pub(super) fn cut_short(tools: &Path, file: &Path, kept: &[&Track], ff: &Value) -> Vec<String> {
    let made: Vec<&Value> = ff["streams"]
        .as_array()
        .into_iter()
        .flatten()
        .filter(|s| {
            matches!(
                s["codec_type"].as_str(),
                Some("video" | "audio" | "subtitle")
            ) && s["disposition"]["attached_pic"].as_i64() != Some(1)
        })
        .collect();
    let mut why = vec![];
    for (i, t) in kept
        .iter()
        .enumerate()
        .filter(|(_, t)| t.kind != "subtitle")
    {
        let Some((new, want, from)) = made.get(i).and_then(|s| Some((*s, t.duration?, t.ff?)))
        else {
            continue;
        };
        if stated(new).is_none_or(|got| got + SLACK >= want) {
            continue;
        }
        let delay = t.delay as f64 / 1000.0;
        let Some(source_end) = real_end(tools, Path::new(&t.src), from, want) else {
            continue;
        };
        let nth = new["index"].as_u64().unwrap_or(i as u64);
        let new_end = real_end(tools, file, nth, source_end + delay).unwrap_or(0.0);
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

/// ความยาวที่จดไว้ในไฟล์
fn stated(s: &Value) -> Option<f64> {
    s["duration"]
        .as_str()
        .and_then(|d| d.parse().ok())
        .or_else(|| hms(s["tags"]["DURATION"].as_str()?))
}

fn hms(t: &str) -> Option<f64> {
    t.split(':').try_fold(0.0, |sum, part| {
        Some(sum * 60.0 + part.parse::<f64>().ok()?)
    })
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
