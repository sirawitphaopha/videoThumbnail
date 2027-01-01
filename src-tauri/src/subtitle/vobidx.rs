//! ตัวอ่านไฟล์ .idx ของ VobSub กับเวลาจาก PTS ในไฟล์ .sub เมื่อไม่มี .idx · แยกจาก vobsub.rs ตอนไฟล์ยาวเกิน 450 บรรทัด (BUGS ข้อ 326.4 · กฎแบ่งไฟล์ข้อ 173)
//! ส่วน .idx แปลจาก Idx.cs ของ Subtitle Edit (สัญญา MIT ข้อความเต็มอยู่หัว vobsub.rs) · ส่วน PTS เขียนเองตามแนวคิดของ crate vobsub

use super::vobsub::be16;
use std::path::Path;

/// ภาษาหนึ่งในไฟล์ .idx กับเวลาและตำแหน่งในไฟล์ .sub ของทุกภาพ
#[derive(Debug, Clone, Default, PartialEq)]
pub struct IdxLang {
    /// รหัสภาษาสองตัวจากบรรทัด id: เช่น ja en
    pub code: String,
    /// (เวลาเป็นวินาทีรวมดีเลย์แล้ว, ตำแหน่งในไฟล์ .sub)
    pub entries: Vec<(f64, u64)>,
    /// บรรทัด timestamp ที่อ่านไม่ออก
    pub unread: usize,
}

#[derive(Debug, Clone, Default, PartialEq)]
pub struct IdxFile {
    /// ขนาดจอจากบรรทัด size: · ไม่มีเป็น 0
    pub size: (u32, u32),
    /// สี 16 สีจากบรรทัด palette:
    pub palette: Vec<[u8; 3]>,
    pub langs: Vec<IdxLang>,
}

/// เวลาแบบ hh:mm:ss:ms ของไฟล์ .idx เป็นวินาที · ขึ้นต้นด้วย - คือติดลบ (ใช้กับบรรทัด delay:)
fn idx_time(s: &str) -> Option<f64> {
    let s = s.trim();
    let (neg, s) = s.strip_prefix('-').map_or((false, s), |r| (true, r));
    let p: Vec<f64> = s
        .split(':')
        .map(|x| x.trim().parse::<f64>())
        .collect::<Result<_, _>>()
        .ok()?;
    if p.len() != 4 {
        return None;
    }
    let v = p[0] * 3600.0 + p[1] * 60.0 + p[2] + p[3] / 1000.0;
    Some(if neg { -v } else { v })
}

/// อ่านไฟล์ .idx ตาม Idx.cs ของ Subtitle Edit · บรรทัด delay: เลื่อนเวลาของภาพที่ตามมาในภาษาเดียวกัน (ตามที่ VobSub ของ DVD เขียน)
pub fn parse_idx(text: &str) -> IdxFile {
    let mut f = IdxFile::default();
    let mut delay = 0.0;
    for line in text.lines() {
        let l = line.trim();
        let low = l.to_ascii_lowercase();
        if let Some(rest) = low.strip_prefix("timestamp:") {
            // timestamp: 00:00:01:401, filepos: 000000000
            let mut it = rest.split(',');
            let t = it.next().and_then(idx_time);
            let pos = it
                .next()
                .and_then(|p| p.trim().strip_prefix("filepos:"))
                .and_then(|h| u64::from_str_radix(h.trim(), 16).ok());
            if f.langs.is_empty() {
                f.langs.push(IdxLang::default());
            }
            if let Some(l) = f.langs.last_mut() {
                match (t, pos) {
                    (Some(t), Some(pos)) => l.entries.push(((t + delay).max(0.0), pos)),
                    _ => l.unread += 1,
                }
            }
        } else if let Some(rest) = low.strip_prefix("palette:") {
            f.palette = rest
                .split([',', ' '])
                .filter(|h| !h.is_empty())
                .filter_map(|h| {
                    let h = h.trim_start_matches('#');
                    let v = u32::from_str_radix(h, 16).ok()?;
                    Some([(v >> 16) as u8, (v >> 8) as u8, v as u8])
                })
                .collect();
        } else if let Some(rest) = low.strip_prefix("size:") {
            let p: Vec<u32> = rest
                .split(['x', ',', ' '])
                .filter_map(|x| x.trim().parse().ok())
                .collect();
            if p.len() >= 2 && p[0] > 0 && p[1] > 0 {
                f.size = (p[0], p[1]);
            }
        } else if let Some(rest) = low.strip_prefix("id:") {
            // id: en, index: 0 · เริ่มภาษาใหม่ ดีเลย์กลับเป็นศูนย์
            let code = rest.split(',').next().unwrap_or("").trim().to_string();
            // ไฟล์ที่มีเวลาก่อนบรรทัด id: แรก ให้ภาษาแรกรับไป ไม่สร้างภาษาว่างซ้อน
            if f.langs.len() == 1 && f.langs[0].code.is_empty() {
                f.langs[0].code = code;
            } else {
                f.langs.push(IdxLang {
                    code,
                    ..Default::default()
                });
            }
            delay = 0.0;
        } else if let Some(rest) = low.strip_prefix("delay:")
            && let Some(d) = idx_time(rest)
        {
            delay = d;
        }
    }
    f
}

/// เวลากับตำแหน่งของทุกภาพจาก PTS ในไฟล์ .sub เอง ใช้ตอนไม่มีไฟล์ .idx หรือ .idx ไม่มีเวลาสักบรรทัด (BUGS ข้อ 326.4 พี่กันสั่ง "ทำเลยทั้งหมด")
/// แนวคิดจาก crate vobsub ที่อ่านเวลาจากหัว PES · แพ็กแรกของแต่ละภาพมี PTS แพ็กต่อ ๆ ไปไม่มี · แยกภาษาตามสตรีมย่อย 0x20 ถึง 0x3F
/// ไม่มีจานสีกับขนาดจอ ใช้สีขาวดำเทาตาม spu_rgba และเดาขนาดจอใน read แบบไฟล์ .idx ที่ไม่มีบรรทัด size
pub fn idx_from_sub(sub: &[u8]) -> IdxFile {
    let mut langs: Vec<(u8, IdxLang)> = vec![];
    let mut p = 0usize;
    let mut pack: Option<usize> = None;
    while p + 9 < sub.len() {
        if sub[p..p + 4] == [0, 0, 1, 0xBA] {
            pack = Some(p);
            p += if sub[p + 4] & 0xC0 == 0x40 {
                14 + (sub.get(p + 13).copied().unwrap_or(0) & 7) as usize
            } else {
                12
            };
            continue;
        }
        if sub[p..p + 3] != [0, 0, 1] {
            p += 1;
            continue;
        }
        let code = sub[p + 3];
        if code == 0xB9 {
            p += 4;
            continue;
        }
        let len = be16(sub, p + 4);
        if code == 0xBD && sub[p + 7] & 0x80 != 0 {
            let hdr = sub[p + 8] as usize;
            if let (Some(b), Some(&id)) = (sub.get(p + 9..p + 14), sub.get(p + 9 + hdr))
                && (0x20..=0x3F).contains(&id)
            {
                let pts = ((u64::from(b[0]) >> 1 & 7) << 30)
                    | (u64::from(b[1]) << 22)
                    | ((u64::from(b[2]) >> 1) << 15)
                    | (u64::from(b[3]) << 7)
                    | (u64::from(b[4]) >> 1);
                let t = pts as f64 / 90_000.0;
                let at = pack.filter(|&k| k < p).unwrap_or(p) as u64;
                let lang = match langs.iter().position(|(s, _)| *s == id) {
                    Some(k) => k,
                    None => {
                        langs.push((
                            id,
                            IdxLang {
                                code: format!("{}", id - 0x20),
                                entries: vec![],
                                unread: 0,
                            },
                        ));
                        langs.len() - 1
                    }
                };
                let e = &mut langs[lang].1.entries;
                // ภาพเดียวที่ใส่ PTS ซ้ำทุกแพ็ก นับครั้งเดียว
                if e.last().is_none_or(|&(last, _)| (last - t).abs() > 1e-6) {
                    e.push((t, at));
                }
            }
        }
        p += 6 + len;
    }
    langs.sort_by_key(|(s, _)| *s);
    IdxFile {
        size: (0, 0),
        palette: vec![],
        langs: langs.into_iter().map(|(_, l)| l).collect(),
    }
}

/// อ่าน .idx ถ้ามีและมีเวลา · ไม่มีไฟล์ อ่านไม่ได้ หรือไม่มีเวลาสักบรรทัด ใช้เวลาจาก PTS ในไฟล์ .sub (BUGS ข้อ 326.4)
/// decode แปลงไบต์ของ .idx เป็นข้อความ (subs.rs decode_text) ส่งเข้ามาไม่ให้ไฟล์นี้ผูกกับตัวอ่านซับข้อความ
pub fn idx_or_sub(idx: &Path, sub: &[u8], decode: impl Fn(&[u8]) -> String) -> IdxFile {
    let f = std::fs::read(idx)
        .ok()
        .map(|t| parse_idx(&decode(&t)))
        .unwrap_or_default();
    if f.langs.iter().any(|l| !l.entries.is_empty()) {
        return f;
    }
    let mut g = idx_from_sub(sub);
    // .idx ที่มีแต่จานสีกับขนาดจอ เก็บไว้ใช้คู่กับเวลาจาก .sub
    if g.palette.is_empty() {
        g.palette = f.palette;
    }
    if g.size == (0, 0) {
        g.size = f.size;
    }
    g
}
