//! หาช่วงที่เสียในคลิปของ Blu-ray ระหว่างคัดลอก (AUDIT encode ข้อ 38 · BUGS ข้อ 1242)
//! mkvmerge ข้ามช่วงที่อ่านไม่ออกเงียบ ๆ แล้วจบว่าสำเร็จ ลองทำคลิปเสียสี่แบบ มันเตือนแค่แบบเดียว ความยาวก็ยังครบ
//! ทุก 192 ไบต์ของคลิปต้องมี 0x47 ที่ตำแหน่งเดิม แผ่นมีรอยหรือตัวคัดลอกเติมศูนย์แทนที่อ่านไม่ได้ จังหวะนี้หาย
//! อ่านไปพร้อมกับ mkvmerge ที่ตำแหน่งใกล้กัน ข้อมูลอยู่ในแรมแล้ว แผ่นไม่ต้องหมุนซ้ำอีกรอบ
//! ก้อนที่หายไปทั้งก้อนพอดีจังหวะ ตัวนี้มองไม่เห็น
use crate::vencode::text::size_of;
use std::fs::File;
use std::io::{ErrorKind, Read, Seek, SeekFrom};
use std::path::PathBuf;

const PACKET: usize = 192;
/// อ่านครั้งละเท่านี้ ราวหนึ่ง MB
const CHUNK: usize = PACKET * 5461;
/// ช่วงเสียที่ห่างกันไม่เกินเท่านี้นับเป็นช่วงเดียว รอยเดียวกวาดหลายเซกเตอร์
const SAME: u64 = 2 << 20;

#[derive(Debug, Default, PartialEq)]
pub struct Holes {
    pub count: u64,
    /// ช่วงแรกอยู่ตรงไหน 0 ถึง 1 ของทุกคลิปรวมกัน
    pub first: f64,
}

/// clips เรียงตามที่เล่น · ถูกหยุดคืนเท่าที่เห็น
pub fn scan(clips: &[PathBuf], stop: &dyn Fn() -> bool) -> Holes {
    let size = |clip: &PathBuf| size_of(clip);
    let whole: u64 = clips.iter().map(size).sum();
    let mut holes = Holes::default();
    let (mut before, mut last) = (0, None);
    for clip in clips {
        let mut see = |at: u64| {
            let at = before + at;
            if last.is_none_or(|last| at > last + SAME) {
                if holes.count == 0 {
                    holes.first = at as f64 / whole.max(1) as f64;
                }
                holes.count += 1;
            }
            last = Some(at);
        };
        if !read(clip, &mut see, stop) {
            break;
        }
        before += size(clip);
    }
    holes
}

/// บอกตำแหน่งของทุกก้อนที่เสียในคลิปเดียว · เท็จคือถูกหยุด
fn read(clip: &PathBuf, see: &mut dyn FnMut(u64), stop: &dyn Fn() -> bool) -> bool {
    let Ok(mut file) = File::open(clip) else {
        see(0);
        return true;
    };
    let mut data = vec![0; CHUNK];
    let mut at = 0;
    loop {
        if stop() {
            return false;
        }
        let mut got = 0;
        while let Some(room) = data.get_mut(got..).filter(|room| !room.is_empty()) {
            match file.read(room) {
                Ok(0) => break,
                Ok(n) => got += n,
                Err(e) if e.kind() == ErrorKind::Interrupted => {}
                Err(_) => {
                    // แผ่นอ่านตรงนี้ไม่ได้ ข้ามไปก้อนถัดไป
                    see(at + got as u64);
                    got = CHUNK;
                    if file.seek(SeekFrom::Start(at + CHUNK as u64)).is_err() {
                        return true;
                    }
                }
            }
        }
        let packets = data.get(..got).unwrap_or_default().as_chunks::<PACKET>().0;
        for (i, _) in packets.iter().enumerate().filter(|(_, p)| p[4] != 0x47) {
            see(at + (i * PACKET) as u64);
        }
        if got < CHUNK {
            return true;
        }
        at += CHUNK as u64;
    }
}

#[cfg(test)]
#[path = "holes_tests.rs"]
mod tests;
