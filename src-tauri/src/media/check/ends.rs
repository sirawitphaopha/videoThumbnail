//! ภาพกับเสียงของหนังควรจบที่วินาทีไหน · ความยาวในหัวไฟล์รวมซับที่อยู่เลยภาพ และบางโปรแกรมนับรวมเวลาเริ่ม (BUGS ข้อ 1525)
//! ถามเฉพาะตอนที่ถอดได้สั้นกว่าหัวไฟล์ ผลของไฟล์นี้จึงลบล้างคำว่าขาดท้ายได้อย่างเดียว ไม่ทำให้หนังเรื่องไหนขึ้นเสียเพิ่ม
use super::*;

/// สิ่งที่ ffprobe บอก วินาทีทั้งหมดนับจากต้นเรื่อง
#[derive(Debug, Default, PartialEq)]
pub(super) struct Ends {
    /// ทั้งไฟล์ตามหัวไฟล์
    whole: f64,
    /// แทร็กภาพกับเสียงที่ยาวสุด ไม่มีคือมีแทร็กที่ไฟล์ไม่ได้บอก
    film: Option<f64>,
    /// แทร็กซับที่ยาวสุดเท่าที่ไฟล์บอก
    subs: f64,
    has_subs: bool,
}

/// แท็ก DURATION ของ MKV แบบ 01:59:58.123000000
fn clock(text: &str) -> Option<f64> {
    let mut parts = text.trim().splitn(3, ':');
    let mut next = || parts.next()?.parse::<f64>().ok();
    let (h, m, s) = (next()?, next()?, next()?);
    Some(h * 3600.0 + m * 60.0 + s).filter(|t| t.is_finite())
}

impl Ends {
    fn read(said: &Value) -> Option<Self> {
        let number = |v: &Value| v.as_str()?.parse::<f64>().ok().filter(|n| n.is_finite());
        let format = &said["format"];
        let start = number(&format["start_time"]).unwrap_or(0.0);
        let total = number(&format["duration"])?;
        let mkv = format["format_name"]
            .as_str()
            .is_some_and(|name| name.contains("matroska"));
        // ffmpeg เขียนเวลาท้ายสุดนับจากศูนย์ mkvmerge เขียนความยาวจริง
        let by_ffmpeg = ["encoder", "ENCODER"]
            .iter()
            .filter_map(|tag| format["tags"][*tag].as_str())
            .any(|app| app.starts_with("Lavf"));
        let mut ends = Self {
            whole: if mkv && by_ffmpeg {
                total - start
            } else {
                total
            },
            film: Some(0.0),
            ..Self::default()
        };
        for stream in said["streams"].as_array()? {
            let own = number(&stream["start_time"]).unwrap_or(start);
            let tags = &stream["tags"];
            let tag = tags["DURATION"].as_str().and_then(clock);
            let end = match (mkv, tag) {
                (true, Some(long)) if tags["_STATISTICS_TAGS"].is_string() => {
                    Some(own + long - start)
                }
                (true, Some(last)) => Some(last - start),
                (true, None) => None,
                (false, _) => number(&stream["duration"]).map(|long| own + long - start),
            };
            match stream["codec_type"].as_str() {
                Some("video") if stream["disposition"]["attached_pic"] == 1 => {}
                Some("video" | "audio") => {
                    ends.film = ends.film.zip(end).map(|(a, b)| a.max(b));
                }
                Some("subtitle") => {
                    ends.has_subs = true;
                    ends.subs = ends.subs.max(end.unwrap_or(0.0));
                }
                _ => {}
            }
        }
        ends.film = ends.film.filter(|end| *end > 0.0);
        Some(ends)
    }

    /// ไฟล์บอกความยาวของภาพกับเสียงเอง และเชื่อได้ เพราะแทร็กที่ยาวสุดอธิบายความยาวทั้งไฟล์ได้
    /// แท็กที่คัดลอกมาจากไฟล์อื่นไม่ตรงกับหัวไฟล์ ไม่เชื่อ
    fn told(&self) -> Option<f64> {
        let film = self.film?;
        ((film.max(self.subs) - self.whole).abs() <= TAIL_TOLERANCE).then_some(film)
    }

    /// ถอดได้ถึง reached ขาดไหม คืนความยาวที่ควรได้ · last_sub ถามเมื่อไฟล์ไม่ได้บอกความยาวของภาพกับเสียง
    fn judge(&self, reached: f64, last_sub: impl FnOnce() -> Option<f64>) -> Option<f64> {
        let near = |end: f64| reached >= end - TAIL_TOLERANCE;
        if let Some(film) = self.told() {
            return (!near(film)).then_some(film);
        }
        if near(self.whole) {
            return None;
        }
        // ไฟล์รุ่นเก่าไม่มีแท็กความยาว ดูจากซับทุกบรรทัด ยาวถึงท้ายไฟล์จริงคือซับเป็นตัวที่ยาว
        let by_subs =
            self.has_subs && last_sub().is_some_and(|end| end >= self.whole - TAIL_TOLERANCE);
        (!by_subs).then_some(self.whole)
    }
}

/// ความยาวที่ภาพกับเสียงควรไปถึง · None คือไฟล์ไม่ขาดท้าย แค่มีซับอยู่เลยภาพ
/// ถามไม่ได้หรือไม่มีหลักฐานว่ายาวเพราะอย่างอื่น ใช้ความยาวในหัวไฟล์เหมือนเดิม
pub(super) fn should_reach(
    tools: &Path,
    path: &Path,
    total: f64,
    reached: f64,
    stop: &dyn Fn() -> bool,
) -> Option<f64> {
    let ends = ask(tools, path, &["-show_format", "-show_streams"], stop)
        .and_then(|said| Ends::read(&said));
    match ends {
        Some(ends) => ends.judge(reached, || last_sub(tools, path, stop)),
        None => Some(total),
    }
}

fn ask(tools: &Path, path: &Path, what: &[&str], stop: &dyn Fn() -> bool) -> Option<Value> {
    let mut args: Vec<OsString> = ["-v", "error", "-of", "json"]
        .iter()
        .chain(what)
        .map(Into::into)
        .collect();
    args.push(path.into());
    // อ่านซับต้องผ่านทั้งไฟล์ หนังหลายสิบ GB บนจานหมุนใช้หลายนาที
    let out = run_stoppable(tools, "ffprobe", &args, Duration::from_secs(1800), stop);
    serde_json::from_slice(&out.ok()??.stdout).ok()
}

/// ซับบรรทัดที่จบช้าสุด นับจากต้นเรื่อง
fn last_sub(tools: &Path, path: &Path, stop: &dyn Fn() -> bool) -> Option<f64> {
    let what = [
        "-select_streams",
        "s",
        "-show_entries",
        "packet=pts_time,duration_time:format=start_time",
    ];
    let said = ask(tools, path, &what, stop)?;
    let number = |v: &Value| v.as_str().and_then(|n| n.parse::<f64>().ok());
    let start = number(&said["format"]["start_time"]).unwrap_or(0.0);
    let ends = said["packets"].as_array()?.iter().filter_map(|packet| {
        Some(number(&packet["pts_time"])? + number(&packet["duration_time"]).unwrap_or(0.0))
    });
    ends.max_by(f64::total_cmp).map(|end| end - start)
}

#[cfg(test)]
#[path = "ends_tests.rs"]
mod tests;
