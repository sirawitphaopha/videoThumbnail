//! เดินในไฟล์ MKV ทีละชั้น อ่านเฉพาะหัวชั้น เนื้อที่ไม่ใช้ข้ามไปโดยไม่อ่าน (BUGS ข้อ 1112 แผน encode ชั้น 2.6)
//! เลขของ EBML แปลงด้วยตัวกลาง media/ebml.rs
use std::io::{BufReader, Read};
use std::path::Path;

use super::Res;
use crate::media::ebml;

/// หัวของชั้นหนึ่ง
pub struct Item {
    pub id: u32,
    /// หัวชั้นเริ่มที่ไหนในไฟล์
    pub at: u64,
    /// เนื้อเริ่มที่ไหน
    pub start: u64,
    /// ไม่มีคือไฟล์ไม่บอกขนาด (อัดสด)
    size: Option<u64>,
}

impl Item {
    pub fn end(&self) -> Option<u64> {
        self.start.checked_add(self.size?)
    }
}

pub struct File {
    from: BufReader<std::fs::File>,
    pub pos: u64,
    pub len: u64,
}

impl File {
    pub fn open(path: &Path) -> Res<Self> {
        let file = std::fs::File::open(path).map_err(|e| format!("เปิดไฟล์หนังไม่ได้ {e}"))?;
        let len = file.metadata().map_err(|e| e.to_string())?.len();
        Ok(Self {
            from: BufReader::new(file),
            pos: 0,
            len,
        })
    }

    /// ที่ใกล้กันอยู่ในบัฟเฟอร์แล้ว ไม่อ่านดิสก์ใหม่
    pub fn seek(&mut self, to: u64) -> Res<()> {
        let step = i64::try_from(i128::from(to) - i128::from(self.pos));
        let step = step.map_err(|_| "ที่อยู่ในไฟล์เสีย")?;
        self.from.seek_relative(step).map_err(|e| broken(&e))?;
        self.pos = to;
        Ok(())
    }

    fn fill(&mut self, to: &mut [u8]) -> Res<()> {
        self.from.read_exact(to).map_err(|e| broken(&e))?;
        self.pos += to.len() as u64;
        Ok(())
    }

    /// หัวของชั้นที่อยู่ตรงนี้ แล้วเลื่อนไปต้นเนื้อ
    pub fn item(&mut self) -> Res<Item> {
        const BAD: &str = "โครงไฟล์ MKV เสีย";
        let at = self.pos;
        let mut head = [0u8; 12];
        self.fill(&mut head[..1])?;
        let id = ebml::id_len(head[0]);
        if id > 4 {
            return Err(BAD.into());
        }
        self.fill(&mut head[1..=id])?;
        let size = ebml::vint_len(head[id]);
        if size > 8 {
            return Err(BAD.into());
        }
        self.fill(&mut head[id + 1..id + size])?;
        let (name, _) = ebml::id(&head, 0).ok_or(BAD)?;
        let (long, _, unknown) = ebml::vint(&head, id).ok_or(BAD)?;
        Ok(Item {
            id: name,
            at,
            start: self.pos,
            size: (!unknown).then_some(long),
        })
    }

    fn room(&self, item: &Item) -> Res<u64> {
        let end = item.end().filter(|end| *end <= self.len);
        Ok(end.ok_or("ไฟล์ MKV ขาดกลางทาง")? - item.start)
    }

    pub fn skip(&mut self, item: &Item) -> Res<()> {
        let size = self.room(item)?;
        self.seek(item.start + size)
    }

    /// เนื้อทั้งก้อน แล้วเลื่อนไปท้ายก้อน
    pub fn body(&mut self, item: &Item, most: u64) -> Res<Vec<u8>> {
        let size = self.room(item)?;
        if size > most {
            return Err("ก้อนข้อมูลใหญ่ผิดปกติ".into());
        }
        self.seek(item.start)?;
        let mut body = vec![0; size as usize];
        self.fill(&mut body)?;
        Ok(body)
    }

    /// ต้นเนื้อไม่เกิน most ไบต์
    pub fn peek(&mut self, item: &Item, most: u64) -> Res<Vec<u8>> {
        let mut head = vec![0; self.room(item)?.min(most) as usize];
        self.fill(&mut head)?;
        Ok(head)
    }
}

fn broken(e: &std::io::Error) -> String {
    format!("อ่านไฟล์หนังไม่ได้ {e}")
}

/// ชั้นลูกของก้อนที่อ่านมาแล้ว · เจอที่เสียหยุดแค่นั้น
pub fn kids(mut rest: &[u8]) -> impl Iterator<Item = (u32, &[u8])> {
    std::iter::from_fn(move || {
        let (id, a) = ebml::id(rest, 0)?;
        let (size, b, unknown) = ebml::vint(rest, a)?;
        let size = usize::try_from(size).ok().filter(|_| !unknown)?;
        let (body, next) = rest.get(a + b..)?.split_at_checked(size)?;
        rest = next;
        Some((id, body))
    })
}
