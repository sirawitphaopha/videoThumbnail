//! ชิ้นงานที่ทำเสร็จแล้วของเรื่องที่ยังทำไม่จบ (BUGS ข้อ 1231) · ต่อท้ายไฟล์ทีละบรรทัด ปิดโปรแกรมหรือไฟดับเมื่อไหร่ ชิ้นที่เสร็จแล้วยังอยู่
//! บรรทัดแรกบอกว่าเป็นของไฟล์หนังไหนกับโมเดลรุ่นไหน ไม่ตรงแล้วเริ่มใหม่ ผลของสองรุ่นไม่ปนกัน
use std::fs::{File, OpenOptions};
use std::io::{ErrorKind, Seek, SeekFrom, Write};
use std::path::Path;

use serde::Serialize;
use serde::de::DeserializeOwned;

pub struct Pieces<T> {
    file: File,
    pub done: Vec<T>,
}

fn failed(e: &std::io::Error) -> String {
    format!("จดผลที่ทำเสร็จแล้วไม่ได้ {e}")
}

impl<T: Serialize + DeserializeOwned> Pieces<T> {
    /// path ไฟล์ของขั้นนี้ · mine ของใคร ทำด้วยอะไร
    pub fn open(path: &Path, mine: &str) -> Result<Self, String> {
        let text = match std::fs::read(path) {
            Ok(bytes) => bytes,
            Err(e) if e.kind() == ErrorKind::NotFound => vec![],
            Err(e) => return Err(format!("อ่านผลที่ทำค้างไว้ไม่ได้ {e}")),
        };
        let mut lines = text.split_inclusive(|byte| *byte == b'\n');
        let head = format!("{}\n", serde_json::Value::from(mine));
        let ours = lines.next() == Some(head.as_bytes());
        let (mut done, mut good) = (vec![], 0);
        if ours {
            good = head.len();
            // บรรทัดท้ายที่เขียนไม่ทันจบไม่มีตัวขึ้นบรรทัดใหม่
            for line in lines.take_while(|line| line.ends_with(b"\n")) {
                let Ok(piece) = serde_json::from_slice(line) else {
                    break;
                };
                done.push(piece);
                good += line.len();
            }
        }
        if let Some(folder) = path.parent() {
            std::fs::create_dir_all(folder).map_err(|e| failed(&e))?;
        }
        let mut options = OpenOptions::new();
        let mut file = options
            .create(true)
            .truncate(false)
            .write(true)
            .open(path)
            .map_err(|e| failed(&e))?;
        file.set_len(good as u64).map_err(|e| failed(&e))?;
        file.seek(SeekFrom::End(0)).map_err(|e| failed(&e))?;
        if !ours {
            file.write_all(head.as_bytes()).map_err(|e| failed(&e))?;
        }
        Ok(Self { file, done })
    }

    pub fn push(&mut self, piece: T) -> Result<(), String> {
        let mut line = serde_json::to_vec(&piece).map_err(|e| e.to_string())?;
        line.push(b'\n');
        self.file.write_all(&line).map_err(|e| failed(&e))?;
        self.done.push(piece);
        Ok(())
    }
}

#[cfg(test)]
#[path = "work_tests.rs"]
mod tests;
