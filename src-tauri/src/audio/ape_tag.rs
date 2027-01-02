//! แท็ก APEv2 ของไฟล์ .ape ระดับการบีบ และหัวไฟล์ WAV ที่ส่งเข้าตัวบีบ · ส่วนนี้ไม่เรียก DLL
//! แยกจาก audio/ape.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R7 (BUGS ข้อ 977.7) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด · เป็นไฟล์พี่น้อง ไม่อยู่ใต้ป้าย unsafe ของ ape.rs
use std::io::Read;
use std::path::Path;

// ---------------------------------------------------------------- แท็ก APEv2

/// ข้อมูลหนึ่งช่องของแท็ก APEv2 · binary = รูปปก (ชื่อไฟล์ ตามด้วยศูนย์ ตามด้วยไบต์รูป)
pub struct ApeItem {
    pub key: String,
    pub value: Vec<u8>,
    pub binary: bool,
}

pub(super) fn tag_frame(size: u32, count: u32, header: bool) -> Vec<u8> {
    let mut b = Vec::with_capacity(32);
    b.extend_from_slice(b"APETAGEX");
    b.extend_from_slice(&2000u32.to_le_bytes());
    b.extend_from_slice(&size.to_le_bytes());
    b.extend_from_slice(&count.to_le_bytes());
    // บิต 31 มีหัวแท็ก · บิต 29 ตัวนี้คือหัว (ไม่ตั้ง = ตัวท้าย) · บิต 30 ไม่ตั้ง = มีตัวท้าย
    let flags: u32 = if header { 0xA000_0000 } else { 0x8000_0000 };
    b.extend_from_slice(&flags.to_le_bytes());
    b.extend_from_slice(&[0u8; 8]);
    b
}

/// ไบต์ของแท็ก APEv2 ทั้งก้อน (หัว ช่องข้อมูล ตัวท้าย) · ช่องเรียงจากเล็กไปใหญ่ตามที่สเปกแนะนำ รูปปกอยู่ท้าย
pub fn ape_tag(items: &[ApeItem]) -> Vec<u8> {
    let mut sorted: Vec<&ApeItem> = items
        .iter()
        .filter(|i| {
            i.key.len() >= 2 && i.key.len() <= 255 && i.key.is_ascii() && !i.value.is_empty()
        })
        .collect();
    sorted.sort_by_key(|i| (i.binary, i.value.len()));
    let mut body = Vec::new();
    for i in &sorted {
        body.extend_from_slice(&(i.value.len() as u32).to_le_bytes());
        let flags: u32 = if i.binary { 1 << 1 } else { 0 };
        body.extend_from_slice(&flags.to_le_bytes());
        body.extend_from_slice(i.key.as_bytes());
        body.push(0);
        body.extend_from_slice(&i.value);
    }
    let size = body.len() as u32 + 32;
    let mut out = tag_frame(size, sorted.len() as u32, true);
    out.extend_from_slice(&body);
    out.extend(tag_frame(size, sorted.len() as u32, false));
    out
}

/// ไฟล์ลงท้ายด้วยแท็ก APEv2 อยู่แล้วไหม (ตัวแปลงบางตัวเขียนแท็กเอง ไม่เขียนซ้อน)
pub fn has_ape_tag(p: &Path) -> bool {
    use std::io::{Seek, SeekFrom};
    let Ok(mut f) = std::fs::File::open(p) else {
        return false;
    };
    let mut b = [0u8; 32];
    if f.seek(SeekFrom::End(-32)).is_err() || f.read_exact(&mut b).is_err() {
        return false;
    }
    &b[..8] == b"APETAGEX"
}

/// ต่อแท็กท้ายไฟล์
pub fn append_tag(p: &Path, items: &[ApeItem]) -> Result<(), String> {
    if items.is_empty() {
        return Ok(());
    }
    at_end(p)
        .and_then(|(mut f, size)| write_or_undo(&mut f, &ape_tag(items), size))
        .map_err(|e| format!("เขียนข้อมูลเพลงไม่ได้: {e}"))
}

/// เปิดไฟล์ไว้ที่ท้าย พร้อมขนาดก่อนเขียน · เปิดแบบต่อท้ายอย่างเดียวไม่ได้ Windows ไม่ให้ไฟล์แบบนั้นตัดกลับ
fn at_end(p: &Path) -> std::io::Result<(std::fs::File, u64)> {
    use std::io::{Seek, SeekFrom};
    let mut f = std::fs::File::options().write(true).open(p)?;
    let size = f.seek(SeekFrom::End(0))?;
    Ok((f, size))
}

/// ล้มกลางทาง ตัดไฟล์กลับเป็นขนาดเดิม ไม่เหลือแท็กครึ่งก้อนท้ายเพลง (BUGS ข้อ 1534)
fn write_or_undo(
    f: &mut (impl std::io::Write + Cut),
    tag: &[u8],
    size: u64,
) -> std::io::Result<()> {
    f.write_all(tag).inspect_err(|_| {
        if let Err(e) = f.cut(size) {
            crate::app::actlog::note("ตัดข้อมูลเพลงที่เขียนไม่ครบทิ้งไม่ได้", &e.to_string());
        }
    })
}

/// ไฟล์ที่ตัดท้ายได้ · เทสใช้ของปลอมที่เขียนได้ครึ่งเดียว
trait Cut {
    fn cut(&self, size: u64) -> std::io::Result<()>;
}

impl Cut for std::fs::File {
    fn cut(&self, size: u64) -> std::io::Result<()> {
        self.set_len(size)
    }
}

#[cfg(test)]
#[path = "ape_tag_tests.rs"]
mod tests;

/// ระดับการบีบของการ์ด Compression level เป็นค่าของ SDK (1000 ถึง 5000)
pub fn level_of(label: &str) -> i32 {
    match label {
        "Fast" => 1000,
        "High" => 3000,
        "Extra High" => 4000,
        "Insane" => 5000,
        _ => 2000,
    }
}

/// อ่านหัว WAV ที่ ffmpeg ส่งทางท่อ · คืน (ช่อง อัตราสุ่ม บิต) · ข้ามก้อนอื่น (LIST) จนถึงก้อน data
/// ขนาดก้อน data จากท่อไม่น่าเชื่อ (ffmpeg เขียนกลับไม่ได้) อ่านเสียงจนท่อหมดแทน
pub fn read_wav_head(r: &mut dyn Read) -> Result<(u16, u32, u16), String> {
    let mut riff = [0u8; 12];
    r.read_exact(&mut riff)
        .map_err(|_| "ffmpeg ไม่ได้ส่งเสียงออกมา".to_string())?;
    if &riff[..4] != b"RIFF" || &riff[8..12] != b"WAVE" {
        return Err("เสียงที่ ffmpeg ส่งมาไม่ใช่ WAV".into());
    }
    let mut fmt: Option<(u16, u32, u16)> = None;
    loop {
        let mut h = [0u8; 8];
        r.read_exact(&mut h)
            .map_err(|_| "หัว WAV ไม่ครบ".to_string())?;
        let size = u32::from_le_bytes([h[4], h[5], h[6], h[7]]) as usize;
        match &h[..4] {
            b"data" => break,
            b"fmt " => {
                let mut b = vec![0u8; size + (size & 1)];
                r.read_exact(&mut b)
                    .map_err(|_| "หัว WAV ไม่ครบ".to_string())?;
                if b.len() < 16 {
                    return Err("หัว WAV ไม่ครบ".into());
                }
                fmt = Some((
                    u16::from_le_bytes([b[2], b[3]]),
                    u32::from_le_bytes([b[4], b[5], b[6], b[7]]),
                    u16::from_le_bytes([b[14], b[15]]),
                ));
            }
            _ => {
                let mut left = size + (size & 1);
                let mut sink = [0u8; 4096];
                while left > 0 {
                    let n = left.min(sink.len());
                    r.read_exact(&mut sink[..n])
                        .map_err(|_| "หัว WAV ไม่ครบ".to_string())?;
                    left -= n;
                }
            }
        }
    }
    let f = fmt.ok_or("หัว WAV ไม่มีข้อมูลช่องเสียง")?;
    if f.0 == 0 || f.1 == 0 || !matches!(f.2, 8 | 16 | 24 | 32) {
        return Err(format!(
            "รูปแบบเสียงที่ Monkey's Audio ไม่รับ ({} ช่อง {} Hz {} บิต)",
            f.0, f.1, f.2
        ));
    }
    Ok(f)
}
