//! โครงไฟล์ อ่านหัวไฟล์ MKV MP4 AVI FLV ว่าไฟล์ขาดท้ายไหม
//! แยกจาก check/mod.rs ตอนแบ่งไฟล์ทั้งโปรเจกต์ (BUGS ข้อ 153 ขั้น 12) ย้ายมาทั้งก้อน · ของที่ mod.rs กับไฟล์ข้างกันใช้ร่วม เติม pub(crate) เท่าที่ตัวคอมไพล์ต้องการ
use super::*;

// ---------- โครงไฟล์ ----------

#[derive(Debug, Clone, PartialEq)]
pub enum Structure {
    Complete,
    /// ขาดท้าย · หายไปกี่ไบต์ (รู้เมื่อหัวไฟล์บอกขนาดไว้)
    Truncated(Option<u64>),
    /// โครงไฟล์เสีย บอกเหตุผล
    Broken(String),
    /// ตัดสินจากโครงไม่ได้ บอกเหตุผล
    Unknown(&'static str),
}

/// เหตุที่ตรวจแบบเร็วบอกไม่ได้ว่าไฟล์ครบ · ต่อท้ายคำว่า "เพราะ" ในข้อความผล
const UNKNOWN_TS: &str = "ไฟล์ชนิดนี้ไม่ได้จดขนาดไว้ในหัวไฟล์";
const UNKNOWN_SIZE: &str = "หัวไฟล์ไม่ได้บอกขนาด";

pub(crate) fn ext_of(path: &Path) -> String {
    path.extension()
        .map(|e| e.to_string_lossy().to_lowercase())
        .unwrap_or_default()
}

/// ชนิดของไฟล์จากหัวไฟล์จริง ไม่ดูนามสกุล · ไม่รู้จักคืน None
fn sniff(f: &mut File) -> std::io::Result<Option<&'static str>> {
    let h = read_at(f, 0, 200)?;
    let has = |at: usize, word: &[u8]| h.get(at..at + word.len()) == Some(word);
    let boxed = [&b"ftyp"[..], b"moov", b"mdat", b"free", b"skip", b"wide"];
    Ok(if has(0, &[0x1A, 0x45, 0xDF, 0xA3]) {
        Some("mkv")
    } else if boxed.iter().any(|w| has(4, w)) {
        Some("mp4")
    } else if has(0, b"RIFF") && has(8, b"AVI ") {
        Some("avi")
    } else if has(0, b"FLV") {
        Some("flv")
    } else if has(0, &[0x47]) && has(188, &[0x47]) {
        Some("ts")
    } else if has(4, &[0x47]) && has(196, &[0x47]) {
        Some("m2ts")
    } else if has(0, &[0, 0, 1, 0xBA]) {
        Some("mpg")
    } else if has(0, &[0x30, 0x26, 0xB2, 0x75]) {
        Some("wmv")
    } else {
        None
    })
}

/// นามสกุลที่ข้างในเป็นแบบเดียวกัน ใช้ชื่อเดียว
fn family(ext: &str) -> &str {
    match ext {
        "webm" => "mkv",
        "mov" | "m4v" => "mp4",
        "mpeg" | "vob" => "mpg",
        x => x,
    }
}

/// ชนิดที่ใช้เลือกวิธีตรวจ มาจากเนื้อไฟล์ก่อน หัวไฟล์อ่านไม่รู้เรื่องค่อยใช้นามสกุล
/// เดิมดูนามสกุลอย่างเดียว MP4 ที่ชื่อลงท้าย .mkv ขึ้นว่าโครงไฟล์เสียทั้งที่เล่นได้ (BUGS ข้อ 1506 · รายงานตรวจรวมข้อ 125)
pub(crate) fn kind_of(path: &Path) -> String {
    let real = File::open(path)
        .and_then(|mut f| sniff(&mut f))
        .ok()
        .flatten();
    real.map_or_else(|| family(&ext_of(path)).to_string(), Into::into)
}

/// คำบอกว่านามสกุลไม่ตรงกับข้างใน ต่อท้ายผลตรวจ · ไฟล์ไม่เสีย แต่บางโปรแกรมเปิดไม่ได้จนกว่าจะแก้ชื่อ
pub(crate) fn wrong_name(path: &Path) -> Option<String> {
    let (ext, kind) = (ext_of(path), kind_of(path));
    (family(&ext) != kind)
        .then(|| format!("  นามสกุล .{ext} ไม่ตรงกับข้างในซึ่งเป็น {}", kind.to_uppercase()))
}

/// อ่านโครงไฟล์ตามชนิด · อ่านแค่หัวกับหัวกล่อง ไม่อ่านทั้งไฟล์
#[cfg(test)]
pub fn structure(path: &Path) -> Result<Structure, String> {
    let all = structure_with(path, true, &|_| {}, &|| false)?;
    all.ok_or_else(|| "หยุดเอง".into())
}

/// mkv = สวิตช์ตรวจโครง MKV ในหน้าตั้งค่า ส่งตรงเข้าฟังก์ชัน (BUGS ข้อ 601.8 · เดิมเป็นตัวแปรรวมทั้งโปรแกรม)
/// on 0 ถึง 100 · None คือกดหยุด · เดินโครงหนังใหญ่บนจานหมุนใช้เป็นนาที เดิมกดหยุดไม่ได้และแถบค้างที่ 0 (BUGS ข้อ 1526)
pub fn structure_with(
    path: &Path,
    mkv: bool,
    on: &dyn Fn(f64),
    stop: &dyn Fn() -> bool,
) -> Result<Option<Structure>, String> {
    let mut f = File::open(path).map_err(|e| format!("เปิดไฟล์ไม่ได้: {e}"))?;
    let size = f
        .metadata()
        .map_err(|e| format!("อ่านขนาดไฟล์ไม่ได้: {e}"))?
        .len();
    if size == 0 {
        return Ok(Some(Structure::Broken("ไฟล์ว่าง ขนาดศูนย์ไบต์".into())));
    }
    let r = match kind_of(path).as_str() {
        // โครงครบแล้วตรวจต่อแบบ mkvalidator CRC-32 ของชั้นที่ไม่ใช่ Cluster SeekHead Cues (AUDIT-2026-12-12 ข้อ 87 · mkvcheck.rs) ตรวจไม่ได้คงผลเดิม
        "mkv" => match ebml(&mut f, size) {
            Ok(s @ (Structure::Complete | Structure::Unknown(_))) if mkv => {
                match super::mkvcheck::check_with(path, false, on, stop) {
                    Ok(None) => return Ok(None),
                    Ok(Some(r)) => Ok(r.meta_problem().map_or(s, Structure::Broken)),
                    // ไดรฟ์หลุดไม่ใช่ไฟล์เสียและไม่ใช่โครงครบ
                    Err(why) if why.starts_with(IO_FAIL) => return Err(why),
                    Err(_) => Ok(s),
                }
            }
            other => other,
        },
        "mp4" => boxes(&mut f, size),
        "avi" => riff(&mut f, size),
        "flv" => flv(&mut f, size),
        _ => Ok(Structure::Unknown(UNKNOWN_TS)),
    };
    r.map(Some).map_err(|e| format!("อ่านโครงไฟล์ไม่ได้: {e}"))
}

fn read_at(f: &mut File, pos: u64, n: usize) -> std::io::Result<Vec<u8>> {
    f.seek(SeekFrom::Start(pos))?;
    let mut b = vec![0u8; n];
    let mut got = 0;
    while got < n {
        let k = f.read(&mut b[got..])?;
        if k == 0 {
            break;
        }
        got += k;
    }
    b.truncate(got);
    Ok(b)
}

/// ตัวเลขยาวแปรผันของ EBML · ตัวอ่านกลาง media/ebml.rs (BUGS ข้อ 601.9.2 ④)
#[cfg(test)]
pub(crate) use crate::media::ebml::vint;

/// MKV WebM · หัว EBML ตามด้วย Segment ที่บอกขนาดเนื้อทั้งหมด · ขนาดพิเศษ (บิต 1 ทั้งหมด) แปลว่าไม่ระบุ ไม่ใช่ขาดท้าย
fn ebml(f: &mut File, size: u64) -> std::io::Result<Structure> {
    let b = read_at(f, 0, 16)?;
    let broken = |w: &str| Ok(Structure::Broken(w.into()));
    if b.len() < 16 || b[..4] != [0x1A, 0x45, 0xDF, 0xA3] {
        return broken("หัวไฟล์ไม่ใช่แบบ MKV");
    }
    // อ่านหัว Segment ที่ตำแหน่งจริงหลังหัว EBML ไม่อ่าน 256 ไบต์ตายตัว (BUGS ข้อ 601.8 · ตัวเดียวกับ mkvcheck)
    let (seg0, ss, unknown) = match super::mkvcheck::segment_at(f, size) {
        Ok(x) => x,
        Err(w) if w == "ไม่เจอ Segment" => return broken("ไม่เจอส่วนเนื้อหนังต่อจากหัวไฟล์"),
        Err(_) => return broken("หัวไฟล์เสีย"),
    };
    if unknown {
        return Ok(Structure::Unknown(UNKNOWN_SIZE));
    }
    let Some(need) = seg0.checked_add(ss) else {
        return broken("หัวไฟล์เสีย");
    };
    Ok(if size < need {
        Structure::Truncated(Some(need - size))
    } else {
        Structure::Complete
    })
}

/// MP4 MOV M4V · กล่องชั้นบนสุดต่อกันจนจบไฟล์ กล่องไหนยาวเลยท้ายไฟล์ = ขาดท้าย · ต้องมีสารบัญ moov
fn boxes(f: &mut File, size: u64) -> std::io::Result<Structure> {
    let (mut pos, mut moov) = (0u64, false);
    while pos < size {
        let h = read_at(f, pos, 16)?;
        if h.len() < 8 {
            return Ok(Structure::Truncated(None));
        }
        let mut len = u32::from_be_bytes([h[0], h[1], h[2], h[3]]) as u64;
        let kind = [h[4], h[5], h[6], h[7]];
        if len == 1 {
            if h.len() < 16 {
                return Ok(Structure::Truncated(None));
            }
            len = u64::from_be_bytes([h[8], h[9], h[10], h[11], h[12], h[13], h[14], h[15]]);
        } else if len == 0 {
            len = size - pos;
        }
        if len < 8 {
            return Ok(Structure::Broken(format!(
                "ขนาดกล่อง {} เพี้ยน",
                String::from_utf8_lossy(&kind)
            )));
        }
        if &kind == b"moov" {
            moov = true;
        }
        // ขนาดกล่องเพี้ยนจนบวกแล้วล้น นับว่าเสีย ไม่วนหรือได้ผลผิด (AUDIT 2026-12-12 ข้อ 50)
        let Some(end) = pos.checked_add(len) else {
            return Ok(Structure::Broken(format!(
                "ขนาดกล่อง {} เพี้ยน",
                String::from_utf8_lossy(&kind)
            )));
        };
        if end > size {
            return Ok(Structure::Truncated(Some(end - size)));
        }
        pos = end;
    }
    Ok(if moov {
        Structure::Complete
    } else {
        Structure::Broken("ไม่มีสารบัญของไฟล์ (moov) เล่นไม่ได้".into())
    })
}

/// ท้ายไฟล์ AVI มีของที่โปรแกรมอื่นเติมไว้ได้เท่านี้ไบต์ เกินนี้คือเนื้อหนังที่หัวไฟล์ไม่ได้นับ
const AVI_TAIL: u64 = 16 * 1024;

/// AVI · ก้อน RIFF ต่อกัน (ก้อนแรก AVI ก้อนต่อไป AVIX สำหรับไฟล์ใหญ่) ก้อนไหนยาวเลยท้ายไฟล์ = ขาดท้าย
/// โปรแกรมอัดเขียนขนาดจริงตอนปิดไฟล์ ดับกลางทางขนาดยังเป็นศูนย์ บอกไม่ได้ว่าครบไหม · เดิมขึ้นว่าโครงไฟล์ครบ (BUGS ข้อ 1532)
fn riff(f: &mut File, size: u64) -> std::io::Result<Structure> {
    let (mut pos, mut first) = (0u64, true);
    while pos + 12 <= size {
        let h = read_at(f, pos, 12)?;
        // อ่านได้ไม่ครบ (ไฟล์หดระหว่างตรวจ) นับว่าขาดท้าย ไม่ล้ม แบบตัวอ่าน MP4 (BUGS ข้อ 601.8)
        if h.len() < 12 {
            return Ok(Structure::Truncated(None));
        }
        if &h[0..4] != b"RIFF" {
            if first {
                return Ok(Structure::Broken("หัวไฟล์ไม่ใช่แบบ AVI".into()));
            }
            break;
        }
        if first && &h[8..12] != b"AVI " {
            return Ok(Structure::Broken("หัวไฟล์ไม่ใช่แบบ AVI".into()));
        }
        let len = u32::from_le_bytes([h[4], h[5], h[6], h[7]]) as u64;
        if len == 0 {
            return Ok(Structure::Unknown(UNKNOWN_SIZE));
        }
        let end = pos + 8 + len + (len & 1);
        // ก้อนสุดท้ายยาวคี่ บางโปรแกรมไม่เติมไบต์ปิดท้าย ไม่นับว่าขาด
        if end > size && !(len & 1 == 1 && end == size + 1) {
            return Ok(Structure::Truncated(Some(end - size)));
        }
        pos = end;
        first = false;
    }
    Ok(if first {
        Structure::Broken("ไฟล์สั้นผิดปกติ".into())
    } else if size.saturating_sub(pos) > AVI_TAIL {
        Structure::Unknown(UNKNOWN_SIZE)
    } else {
        Structure::Complete
    })
}

/// FLV · 4 ไบต์ท้ายไฟล์บอกความยาวก้อนสุดท้าย ย้อนไปต้องเจอหัวก้อนภาพ เสียง หรือข้อมูล ไม่เจอ = ท้ายไฟล์ไม่ครบ
fn flv(f: &mut File, size: u64) -> std::io::Result<Structure> {
    let h = read_at(f, 0, 9)?;
    if h.len() < 9 || &h[0..3] != b"FLV" {
        return Ok(Structure::Broken("หัวไฟล์ไม่ใช่แบบ FLV".into()));
    }
    if size < 9 + 4 + 15 {
        return Ok(Structure::Truncated(None));
    }
    let t = read_at(f, size - 4, 4)?;
    if t.len() < 4 {
        return Ok(Structure::Truncated(None));
    }
    let prev = u32::from_be_bytes([t[0], t[1], t[2], t[3]]) as u64;
    if prev == 0 || prev + 4 + 13 > size {
        return Ok(Structure::Truncated(None));
    }
    let ty = read_at(f, size - 4 - prev, 1)?
        .first()
        .map_or(0, |b| b & 0x1F);
    Ok(if [8, 9, 18].contains(&ty) {
        Structure::Complete
    } else {
        Structure::Truncated(None)
    })
}

pub(crate) fn truncated_text(missing: Option<u64>) -> String {
    match missing {
        Some(n) => format!(
            "ไฟล์ขาดท้าย หายไปราว {} จากขนาดที่หัวไฟล์บอก  ไฟล์น่าจะโหลดมาไม่ครบ",
            human(n)
        ),
        None => "ไฟล์ขาดท้ายเพราะท้ายไฟล์ไม่ครบ  ไฟล์น่าจะโหลดมาไม่ครบ".into(),
    }
}
