//! รายการเล่นของ Blu-ray (.mpls) เอาแค่ว่าเล่นคลิปไหนนานเท่าไร (BUGS ข้อ 1170)
//! แผ่นหนึ่งมีรายการเล่นได้หลายร้อย ถามเครื่องมือทีละไฟล์ช้า จึงอ่านเองก่อนแล้วถามเฉพาะเรื่องที่ยาวพอ
use std::path::Path;

/// คลิปหนึ่ง ชื่อห้าหลัก กับเวลาเข้าและออก นาฬิกา 45 kHz
#[derive(Clone, Debug, PartialEq, Eq, Hash)]
pub struct Clip {
    pub name: String,
    pub from: u32,
    pub to: u32,
}

fn number(data: &[u8], at: usize, bytes: usize) -> Option<usize> {
    let part = data.get(at..at.checked_add(bytes)?)?;
    Some(part.iter().fold(0, |n, b| (n << 8) | usize::from(*b)))
}

/// อ่านไม่ออกได้ None · ไฟล์จากแผ่นที่ขูดหรือคัดลอกมาไม่ครบมีจริง
pub fn parse(data: &[u8]) -> Option<Vec<Clip>> {
    if !data.starts_with(b"MPLS") {
        return None;
    }
    let list = number(data, 8, 4)?;
    let count = number(data, list.checked_add(6)?, 2)?;
    let mut at = list.checked_add(10)?;
    let mut clips = vec![];
    for _ in 0..count {
        let size = number(data, at, 2)?;
        let name = data.get(at + 2..at + 7)?;
        clips.push(Clip {
            name: String::from_utf8(name.to_vec()).ok()?,
            from: u32::try_from(number(data, at + 14, 4)?).ok()?,
            to: u32::try_from(number(data, at + 18, 4)?).ok()?,
        });
        at = at.checked_add(size)?.checked_add(2)?;
    }
    Some(clips)
}

pub fn seconds(clips: &[Clip]) -> f64 {
    let ticks: u64 = clips
        .iter()
        .map(|c| u64::from(c.to.saturating_sub(c.from)))
        .sum();
    ticks as f64 / 45_000.0
}

/// ทุกรายการเล่นที่อ่านออก เลขกับคลิป · เรียงตามเลข
pub fn all(root: &Path) -> Vec<(u32, Vec<Clip>)> {
    let files = std::fs::read_dir(root.join("BDMV").join("PLAYLIST"));
    let mut found: Vec<(u32, Vec<Clip>)> = files
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|f| {
            let path = f.path();
            let no = path.file_stem()?.to_string_lossy().parse().ok()?;
            Some((no, parse(&std::fs::read(&path).ok()?)?))
        })
        .collect();
    found.sort_by_key(|(no, _)| *no);
    found
}

#[cfg(test)]
#[path = "playlist_tests.rs"]
mod tests;
