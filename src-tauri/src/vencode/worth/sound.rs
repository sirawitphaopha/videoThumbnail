//! เสียงแทร็กหนึ่งกินบิตเรตราวเท่าไหร่ คิดจากชนิดกับจำนวนช่องที่คลังจดไว้ (BUGS ข้อ 1160 · แผน encode ชั้น 4.3)
//! คลังไม่ได้จดบิตเรตของเสียง · แปลงภาพใหม่แล้วเสียงยังอยู่เท่าเดิม คาดพลาดจึงไม่ทำให้ได้คืนเกินจริงมาก

/// kbps ต่อหนึ่งช่องเสียง ชื่อแบบ media/probe.rs audio_name
fn per_channel(codec: &str) -> f64 {
    match codec {
        "PCM" => 900.0,
        "TrueHD" => 600.0,
        "DTS-HD MA" | "FLAC" | "ALAC" => 500.0,
        "DTS" => 250.0,
        "MP2" => 120.0,
        "E-AC-3" | "MP3" => 100.0,
        "AC-3" => 90.0,
        "AAC" => 64.0,
        "Opus" => 56.0,
        _ => 96.0,
    }
}

/// 5.1 คือหกช่อง · แบบที่ไม่มีชื่อเรียกคลังจดเป็น 4 ช่อง
fn channels(layout: &str) -> Option<f64> {
    let number = layout.split(' ').next()?;
    let parts: Option<Vec<f64>> = number.split('.').map(|n| n.parse().ok()).collect();
    Some(parts?.iter().sum())
}

/// ไม่รู้จำนวนช่องคิดเป็นสองช่อง
pub fn kbps(codec: &str, layout: Option<&str>) -> f64 {
    per_channel(codec) * layout.and_then(channels).unwrap_or(2.0)
}

/// เสียงทั้งไฟล์จากข้อความย่อของชั้นไฟล์ที่แปลง เช่น 2 แทร็ก FLAC 5.1 ch (shelf/facts.rs) · ไม่ใช่รูปนี้คือไม่รู้
pub fn of_facts(text: &str) -> Option<f64> {
    if text == "ไม่มีเสียง" {
        return Some(0.0);
    }
    let (tracks, first) = match text.split_once(" แทร็ก ") {
        Some((count, first)) => (count.parse().ok()?, first),
        None => (1.0, text),
    };
    let (codec, layout) = first.trim_end_matches(" ch").rsplit_once(' ')?;
    channels(layout)?;
    Some(tracks * kbps(codec, Some(layout)))
}

#[cfg(test)]
#[path = "sound_tests.rs"]
mod tests;
