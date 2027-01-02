//! แปลงค่าของ element เป็นข้อความ เวลา วันที่ ตัวเลข และข้อมูลบล็อก
//! แยกจาก media/mkvtree.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R5 (BUGS ข้อ 977.5) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด
use super::*;

/// เวลานาโนวินาทีเป็น ชั่วโมง:นาที:วินาที.มิลลิวินาที
pub fn ns_time(ns: u64) -> String {
    let ms = ns / 1_000_000;
    format!(
        "{}:{:02}:{:02}.{:03}",
        ms / 3_600_000,
        ms / 60_000 % 60,
        ms / 1000 % 60,
        ms % 1000
    )
}

/// วันที่ของ DateUTC (นาโนวินาทีนับจาก 2001-01-01 UTC) แบบ 2026-11-15 08:30:00 UTC
pub(super) fn date_text(ns: i64) -> String {
    let secs = 978_307_200i64 + ns.div_euclid(1_000_000_000);
    let days = secs.div_euclid(86_400);
    let rem = secs.rem_euclid(86_400);
    // วันที่จากจำนวนวันนับจาก 1970 (วิธี civil_from_days ของ Howard Hinnant)
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = yoe + era * 400 + if m <= 2 { 1 } else { 0 };
    format!(
        "{y:04}-{m:02}-{d:02} {:02}:{:02}:{:02} UTC",
        rem / 3600,
        rem / 60 % 60,
        rem % 60
    )
}

pub(super) fn uint(b: &[u8]) -> u64 {
    crate::media::ebml::uint(b)
}
pub(super) fn int(b: &[u8]) -> i64 {
    if b.is_empty() {
        0
    } else {
        let u = uint(b);
        let bits = 64 - 8 * b.len() as u32;
        ((u << bits) as i64) >> bits
    }
}
pub(super) fn n_text(n: u64) -> String {
    let s = n.to_string();
    let mut out = String::new();
    for (i, c) in s.chars().enumerate() {
        if i > 0 && (s.len() - i).is_multiple_of(3) {
            out.push(',');
        }
        out.push(c);
    }
    out
}

/// ค่าของชั้นเป็นข้อความที่อ่านได้ · บางชั้นแปลงหน่วยให้ เช่นเวลา ชนิดแทร็ก
pub(super) fn value_of(r: &mut Reader, name: &str, t: T, size: u64) -> Option<String> {
    use T::*;
    if matches!(t, B) {
        return Some(match name {
            "SeekID" => {
                let b = r.bytes(size.min(4))?;
                let id = uint(&b) as u32;
                element(id).map_or_else(|| format!("0x{id:X}"), |e| e.0.to_string())
            }
            "SimpleBlock" | "Block" => {
                let b = r.bytes(size.min(16))?;
                block_text(&b, name == "SimpleBlock")
                    .unwrap_or_else(|| format!("{} ไบต์", n_text(size)))
            }
            "SegmentUUID" => {
                let b = r.bytes(size.min(16))?;
                b.iter().map(|x| format!("{x:02x}")).collect()
            }
            _ => format!("{} ไบต์", n_text(size)),
        });
    }
    // ตัวเลขกับวันที่ยาวไม่เกิน 8 ไบต์ตามมาตรฐาน ยาวกว่านั้นคือไฟล์เพี้ยน คิดค่าไม่ได้ (BUGS ข้อ 1534)
    if size > 4096 || size > 8 && !matches!(t, S) {
        return Some(format!("{} ไบต์", n_text(size)));
    }
    let b = r.bytes(size)?;
    Some(match t {
        U => {
            let v = uint(&b);
            match name {
                "TrackType" => format!(
                    "{v} {}",
                    match v {
                        1 => "video",
                        2 => "audio",
                        3 => "complex",
                        16 => "logo",
                        17 => "subtitle",
                        18 => "buttons",
                        32 => "control",
                        33 => "metadata",
                        _ => "",
                    }
                )
                .trim()
                .to_string(),
                "TimestampScale" => {
                    r.scale = v.max(1);
                    format!("{} ns", n_text(v))
                }
                "ChapterTimeStart" | "ChapterTimeEnd" => ns_time(v),
                "DefaultDuration" => format!(
                    "{} ns ({:.3} ต่อวินาที)",
                    n_text(v),
                    if v > 0 { 1e9 / v as f64 } else { 0.0 }
                ),
                "CueTime" | "Timestamp" => {
                    format!("{} ({})", n_text(v), ns_time(v.saturating_mul(r.scale)))
                }
                "CodecDelay" | "SeekPreRoll" => format!("{} ns", n_text(v)),
                "TrackUID" | "ChapterUID" | "EditionUID" | "FileUID" | "TagTrackUID"
                | "TagChapterUID" | "TagEditionUID" | "TagAttachmentUID" => v.to_string(),
                _ => n_text(v),
            }
        }
        I => int(&b).to_string(),
        F => {
            let f = match b.len() {
                4 => f32::from_be_bytes(b[..4].try_into().ok()?) as f64,
                8 => f64::from_be_bytes(b[..8].try_into().ok()?),
                _ => 0.0,
            };
            if name == "Duration" {
                format!("{f} ({})", ns_time((f * r.scale as f64) as u64))
            } else {
                format!("{f}")
            }
        }
        S => {
            let s = String::from_utf8_lossy(&b)
                .trim_end_matches('\0')
                .to_string();
            if s.chars().count() > 200 {
                format!("{}…", s.chars().take(200).collect::<String>())
            } else {
                s
            }
        }
        D => date_text(int(&b)),
        _ => String::new(),
    })
}

/// หัวของก้อนข้อมูล แทร็กไหน เวลาห่างจากเวลาของ Cluster กี่หน่วย และเป็น keyframe ไหม
pub(super) fn block_text(b: &[u8], simple: bool) -> Option<String> {
    let (track, n, _) = crate::media::ebml::vint(b, 0)?;
    if b.len() < n + 3 {
        return None;
    }
    let rel = i16::from_be_bytes([b[n], b[n + 1]]);
    let key = simple && b[n + 2] & 0x80 != 0;
    Some(format!(
        "แทร็ก {track} เวลา {rel:+}{}",
        if key { " keyframe" } else { "" }
    ))
}
