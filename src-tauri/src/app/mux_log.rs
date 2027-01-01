//! บรรทัดที่ mkvmerge กับ ffmpeg พิมพ์ระหว่างทำไฟล์ใหม่ ความคืบหน้า ข้อผิดพลาด และคำเตือน · ใช้ทั้งงานรวมกับงานใส่โปสเตอร์ (BUGS ข้อ 1526)
//! เดิมคำเตือนถูกทิ้ง ต้นทางมีจุดเสียแล้วตัวรวมข้ามช่วงนั้นไป จอยังบอกว่าสำเร็จ และไฟล์เดิมลงถังขยะได้
use super::tool_reason::{is_time_note, short_paths};

/// เก็บคำเตือนไว้เท่านี้ ไฟล์เสียมาก ๆ เตือนได้เป็นพันบรรทัด
const KEEP: usize = 20;

#[derive(Debug, Default)]
pub struct MuxLog {
    errors: Vec<String>,
    warnings: Vec<String>,
    more: usize,
}

impl MuxLog {
    /// อ่านหนึ่งบรรทัด ได้ร้อยละเมื่อเป็นบรรทัดความคืบหน้า · total วินาทีทั้งเรื่อง ใช้กับ ffmpeg
    pub fn read(&mut self, line: &str, total: f64) -> Option<f64> {
        if let Some(pct) = line.strip_prefix("#GUI#progress ") {
            return pct.trim_end_matches('%').parse().ok();
        }
        if let Some(us) = line.strip_prefix("out_time_us=") {
            let us: f64 = us.parse().ok()?;
            return (total > 0.0).then(|| (us / 1e6 / total * 100.0).clamp(0.0, 100.0));
        }
        if line.starts_with("#GUI#error") || line.starts_with("Error:") {
            self.errors.push(line.to_string());
        } else if let Some(said) = line
            .strip_prefix("#GUI#warning ")
            .or_else(|| line.strip_prefix("Warning:"))
        {
            self.warn(said);
        }
        None
    }

    fn warn(&mut self, said: &str) {
        let said = short_paths(said.trim());
        if said.is_empty() || self.warnings.contains(&said) {
            return;
        }
        if self.warnings.len() < KEEP {
            self.warnings.push(said);
        } else {
            self.more += 1;
        }
    }

    /// สาเหตุที่ล้ม บรรทัดผิดพลาดแรก หรือบรรทัดแรกของช่องข้อผิดพลาด
    pub fn why_failed(&self, stderr: &str) -> String {
        let first = || stderr.lines().find(|l| !l.trim().is_empty());
        let why = self.errors.first().map(String::as_str).or_else(first);
        why.unwrap_or_default().chars().take(160).collect()
    }

    /// จบแล้วแต่มีคำเตือน ประโยคเดียวไว้ขึ้นจอ · ffmpeg ไม่มีรหัสจบแบบมีคำเตือน ดูจากช่องข้อผิดพลาดแทน
    pub fn warned(mut self, stderr: &str) -> Option<String> {
        let said = stderr.lines().map(str::trim);
        for line in said.filter(|l| !l.is_empty() && !is_time_note(l)) {
            self.warn(line);
        }
        let first = self.warnings.first()?;
        let first: String = first.chars().take(160).collect();
        Some(format!(
            "ตัวรวมไฟล์เตือน {} เรื่อง เปิดไฟล์ใหม่ดูก่อนลบไฟล์เดิม  {first}",
            self.warnings.len() + self.more
        ))
    }
}

/// มีคำเตือนแล้วไฟล์เดิมไม่ลงถังขยะ เก็บเข้าโฟลเดอร์ไฟล์เดิมแทน
pub fn original_after(asked: &str, warned: bool) -> &str {
    if warned && asked == "trash" {
        "keep"
    } else {
        asked
    }
}

#[cfg(test)]
#[path = "mux_log_tests.rs"]
mod tests;
