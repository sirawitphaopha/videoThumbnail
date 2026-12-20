//! หาจุดที่ภาพซับเปลี่ยน (แบ่งจาก mod.rs BUGS ข้อ 850)

use super::*;

/// ส่วนแท็ก {…} ของบรรทัด รวมเป็นข้อความเดียว ตัวพิมพ์เล็ก
pub(super) fn tags_of(text: &str) -> String {
    let mut out = String::new();
    let mut inside = false;
    for c in text.chars() {
        match c {
            '{' => inside = true,
            '}' => {
                inside = false;
                out.push(' ');
            }
            _ if inside => out.extend(c.to_lowercase()),
            _ => {}
        }
    }
    out
}

/// บรรทัดที่ภาพเปลี่ยนระหว่างบรรทัด ต้องวาดทุกเฟรม · \move \fad \fade \t คาราโอเกะ \k \kf \ko \K
pub fn animated(text: &str) -> bool {
    let t = tags_of(text);
    if ["\\move(", "\\fad(", "\\fade(", "\\t("]
        .iter()
        .any(|k| t.contains(k))
    {
        return true;
    }
    t.match_indices("\\k")
        .any(|(i, _)| t[i + 2..].starts_with(|c: char| c.is_ascii_digit() || c == 'f' || c == 'o'))
}

/// บรรทัดที่เคลื่อนไหวด้วย \fad(เข้า,ออก) อย่างเดียว คืน (เฟดเข้า, เฟดออก) ms · มีเอฟเฟกต์อื่นหรือ \fade แบบเจ็ดค่าได้ None (BUGS ข้อ 126)
pub fn fade_of(text: &str) -> Option<(i64, i64)> {
    let t = tags_of(text);
    if ["\\move(", "\\fade(", "\\t("].iter().any(|k| t.contains(k)) {
        return None;
    }
    if t.match_indices("\\k")
        .any(|(i, _)| t[i + 2..].starts_with(|c: char| c.is_ascii_digit() || c == 'f' || c == 'o'))
    {
        return None;
    }
    let i = t.find("\\fad(")?;
    let rest = &t[i + 5..];
    let args: Vec<i64> = rest[..rest.find(')')?]
        .split(',')
        .map(|s| s.trim().parse().ok())
        .collect::<Option<Vec<_>>>()?;
    (args.len() == 2).then_some((args[0].max(0), args[1].max(0)))
}

/// เวลาทุกจุดที่ภาพซับอาจเปลี่ยน ms เรียงไม่ซ้ำ · บรรทัดเคลื่อนไหวเพิ่มเวลาของทุกเฟรมในช่วงบรรทัด (เฟรมแรกที่เวลา 0)
pub fn change_points(doc: &SubDoc, frame_ms: f64) -> Vec<i64> {
    let mut p: Vec<i64> = vec![];
    for e in doc.events.iter().filter(|e| !e.comment && e.end > e.start) {
        p.push(e.start.max(0));
        p.push(e.end.max(0));
        if frame_ms > 0.0 && animated(&e.text) {
            let mut k = (e.start as f64 / frame_ms).ceil() as i64;
            loop {
                // ปัดลงแบบตัวเล่น (ตัวกรอง subtitles ของ ffmpeg กับ mpv ใช้เวลาเฟรมปัดลงเป็นมิลลิวินาที) ปัดใกล้สุดแล้วครึ่งหนึ่งของเฟรมเลยเวลาเฟรม ภาพขึ้นช้าหนึ่งเฟรม
                let t = (k as f64 * frame_ms).floor() as i64;
                if t >= e.end {
                    break;
                }
                if t > e.start {
                    p.push(t);
                }
                k += 1;
            }
        }
    }
    p.sort_unstable();
    p.dedup();
    p
}

/// มีบรรทัดที่ขึ้นอยู่ ณ เวลา t ไหม (เริ่มนับ จบไม่นับ แบบ libass)
pub(super) fn active_at(doc: &SubDoc, t: i64) -> bool {
    doc.events
        .iter()
        .any(|e| !e.comment && e.start <= t && t < e.end)
}
