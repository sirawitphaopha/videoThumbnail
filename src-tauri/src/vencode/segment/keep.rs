//! โฟลเดอร์ที่เก็บท่อนข้างปลายทาง กับสมุดจด segments.json ที่อยู่ข้ามการปิดเครื่อง (BUGS ข้อ 1164)
//! ไม่ใช้ Scratch เพราะมันลบตัวเองเมื่องานจบ และไม่จดเป็นไฟล์ทำค้าง เพราะตัวกวาดตอนเปิดโปรแกรมจะลบให้
//! ชื่อขึ้นต้นด้วยจุดและลงท้าย .partial-เลข ชั้นวางกับตัวรับไฟล์ของคิวข้ามอยู่แล้ว ท่อนจึงไม่ไปโผล่เป็นหนัง
//! 🔴 ลบเฉพาะโฟลเดอร์ที่มีสมุดของเราและเลขเรื่องตรง ลบทีละไฟล์ตามรายการในสมุด มีไฟล์อื่นปนอยู่โฟลเดอร์กับไฟล์นั้นอยู่ต่อ
//! 🔴 ท่อนเสร็จเมื่อเขียนจบ นับเฟรมครบ ลงดิสก์ เปลี่ยนชื่อ แล้วจึงจด ไฟดับก่อนจดคือยังไม่เสร็จ
use std::path::{Path, PathBuf};
use std::time::Duration;

use serde::{Deserialize, Serialize};

use super::SegmentsKept;
use crate::app::store::write_atomic;
use crate::app::tools::run_tool_timeout;
use crate::vencode::picture::Burn;
use crate::vencode::run::Work;
use crate::vencode::source::PROBE_TIMEOUT;
use crate::vencode::spec::EncodeJob;
use crate::video::vidframes::key_of;

const BOOK: &str = "segments.json";
/// เพิ่มเมื่อวิธีแบ่งหรือวิธีจดเปลี่ยน ท่อนของรุ่นเก่าไม่ถูกใช้ต่อ
const VERSION: u32 = 1;

/// ของนอกคำสั่งที่เปลี่ยนแล้วท่อนเก่าใช้ต่อกับท่อนใหม่ไม่ได้
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub(super) struct Basis {
    /// ที่อยู่ ขนาด และเวลาแก้ไฟล์ของต้นฉบับ
    source: String,
    /// ไฟล์อื่นที่ภาพใช้ ซับที่ฝัง โลโก้ ตารางสี
    files: Vec<String>,
    /// รุ่นกับขนาดของ ffmpeg ตัวเข้ารหัสทุกตัวอยู่ในไฟล์เดียวกัน
    tool: String,
}

impl Basis {
    pub fn of(w: &Work, job: &EncodeJob) -> Result<Self, String> {
        let filters = &job.spec.picture.filters;
        let burned = match &job.burn {
            Some(Burn::File { path }) => Some(path),
            _ => None,
        };
        let logo = filters.logo.as_ref().map(|l| &l.path);
        let used = burned.into_iter().chain(logo).chain([&filters.lut]);
        let files = used.filter(|p| !p.trim().is_empty());
        Ok(Self {
            source: key_of(Path::new(&w.src.path)),
            files: files.map(|p| key_of(Path::new(p.trim()))).collect(),
            tool: version_of(w.cx.tools)?,
        })
    }
}

/// ไม่ดูเวลาแก้ไฟล์ ลงโปรแกรมทับรุ่นเดิมแล้วท่อนที่ค้างยังทำต่อได้
fn version_of(tools: &Path) -> Result<String, String> {
    let said = run_tool_timeout(tools, "ffmpeg", ["-version"], PROBE_TIMEOUT)?;
    let said = String::from_utf8_lossy(&said.stdout);
    let line = said.lines().next().unwrap_or_default();
    let size = std::fs::metadata(tools.join("ffmpeg.exe")).map_or(0, |m| m.len());
    Ok(format!("{line} {size}"))
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub(super) struct Piece {
    /// เวลาของเฟรมแรก วินาทีนับจากต้นไฟล์
    pub from: f64,
    pub frames: u64,
    command: String,
    /// ขนาดของท่อนที่เสร็จ ไม่มีคือยังไม่เสร็จ
    bytes: Option<u64>,
}

impl Piece {
    pub fn new(from: f64, frames: u64) -> Self {
        Self {
            from,
            frames,
            ..Self::default()
        }
    }
}

#[derive(Debug, Default, Serialize, Deserialize)]
#[serde(default)]
struct Book {
    version: u32,
    /// เลขเรื่องในคิว
    id: String,
    /// ชื่อไฟล์ต้นฉบับ คนที่เปิดเจอโฟลเดอร์จะได้รู้ว่าเป็นของเรื่องไหน
    title: String,
    /// นามสกุลของท่อน
    ext: String,
    basis: Basis,
    /// ชื่อกับรุ่นตามที่ตัวเข้ารหัสบอก
    encoder: String,
    /// ไฟล์ที่รวมจากท่อนชุดนี้ตรวจไม่ผ่าน ครั้งหน้าต้องถอดดูทีละท่อนก่อนใช้
    doubt: bool,
    /// เรื่องนี้แบ่งไม่ได้เพราะอะไร รู้หลังลงมือแล้ว
    barred: Option<String>,
    pieces: Vec<Piece>,
}

/// ท่อนทั้งหมดของเรื่องหนึ่ง
pub(super) struct Parts {
    dir: PathBuf,
    book: Book,
}

/// โฟลเดอร์ของเรื่องนี้ · เลขเรื่องมาจากไฟล์คิว เอาเฉพาะตัวอักษรกับเลข ชี้ออกนอกโฟลเดอร์ปลายทางไม่ได้
fn folder(out: &Path, id: &str) -> PathBuf {
    let number = id.strip_prefix("enc-").unwrap_or(id);
    let safe: String = number.chars().filter(char::is_ascii_alphanumeric).collect();
    out.join(format!(".encode.partial-{safe}"))
}

/// ไดรฟ์หรือเครื่องที่แชร์โฟลเดอร์ไม่ได้ต่ออยู่
pub fn is_away(path: &Path) -> bool {
    path.ancestors().last().is_some_and(|root| !root.exists())
}

/// โปรแกรมกันไวรัสถือไฟล์ที่เพิ่งเขียนต่ออีกชั่วครู่
fn patiently(act: impl Fn() -> std::io::Result<()>) -> std::io::Result<()> {
    let mut last = act();
    for _ in 0..20 {
        if last.is_ok() {
            break;
        }
        std::thread::sleep(Duration::from_millis(100));
        last = act();
    }
    last
}

/// ท่อนที่เก็บไว้ทำต่อของเรื่องนี้ · ยังไม่มีท่อนไหนเสร็จได้ None
pub fn kept(out: &Path, id: &str) -> Option<SegmentsKept> {
    let parts = Parts::open(out, id)?;
    Some(parts.kept()).filter(|k| k.done > 0)
}

/// ลบท่อนของเรื่องนี้ ไม่มีอยู่แล้วถือว่าสำเร็จ · ไดรฟ์ถอดออกอยู่หรือลบไม่ได้คืนเหตุผล ให้ลองใหม่วันหลัง
pub fn discard(out: &Path, id: &str) -> Result<(), String> {
    let dir = folder(out, id);
    if !dir.is_dir() {
        return if is_away(out) {
            Err(format!("ไดรฟ์ที่เก็บท่อนไว้ไม่ได้ต่ออยู่ {}", dir.display()))
        } else {
            Ok(())
        };
    }
    match Parts::open(out, id) {
        Some(parts) => parts.remove(),
        // ปิดเครื่องระหว่างสร้างโฟลเดอร์กับเขียนสมุด ลบได้เฉพาะโฟลเดอร์ว่าง
        None => std::fs::remove_dir(&dir)
            .map_err(|_| format!("ไม่พบสมุดจดท่อนของเรื่องนี้ จึงไม่ลบโฟลเดอร์ {}", dir.display())),
    }
}

/// ไฟล์ที่รวมจากท่อนของเรื่องนี้ตรวจไม่ผ่าน · ยังไม่ลบ ครั้งหน้าถอดดูทีละท่อนแล้วทำใหม่เฉพาะที่เสีย
pub fn doubt(out: &Path, id: &str) {
    if let Some(mut parts) = Parts::open(out, id) {
        parts.book.doubt = true;
        // จดไม่ได้ ครั้งหน้าใช้ท่อนเดิมแล้วตรวจไม่ผ่านอีก ยังไม่มีไฟล์เสียหลุดออกไป
        let _ = parts.save();
    }
}

impl Parts {
    pub fn new(out: &Path, id: &str, w: &Work, basis: Basis, pieces: Vec<Piece>) -> Self {
        Self {
            dir: folder(out, id),
            book: Book {
                version: VERSION,
                id: id.into(),
                title: w.src.name.clone(),
                ext: w.video.stage_box().0.into(),
                basis,
                pieces,
                ..Book::default()
            },
        }
    }

    /// สมุดของเรื่องนี้ที่ทำค้างไว้ · ไม่มี อ่านไม่ได้ หรือเป็นของเรื่องอื่นได้ None
    pub fn open(out: &Path, id: &str) -> Option<Self> {
        let dir = folder(out, id);
        let book: Book = serde_json::from_slice(&std::fs::read(dir.join(BOOK)).ok()?).ok()?;
        let ours = book.id == id && book.version == VERSION && !book.pieces.is_empty();
        ours.then_some(Self { dir, book })
    }

    /// สร้างโฟลเดอร์แล้วเขียนสมุดก่อนลงมือท่อนแรก ไฟดับตรงไหนก็ยังรู้ว่าโฟลเดอร์นี้เป็นของเรื่องไหน
    pub fn begin(&mut self, commands: Vec<String>) -> Result<(), String> {
        for (piece, command) in self.book.pieces.iter_mut().zip(commands) {
            piece.command = command;
        }
        std::fs::create_dir_all(&self.dir).map_err(|e| format!("สร้างโฟลเดอร์เก็บท่อนไม่ได้ {e}"))?;
        self.save()
    }

    fn save(&self) -> Result<(), String> {
        let text = serde_json::to_vec_pretty(&self.book).map_err(|e| e.to_string())?;
        write_atomic(&self.dir.join(BOOK), &text, false).map_err(|e| format!("จดท่อนที่เสร็จไม่ได้ {e}"))
    }

    pub fn len(&self) -> usize {
        self.book.pieces.len()
    }
    pub fn piece(&self, n: usize) -> &Piece {
        &self.book.pieces[n]
    }
    pub fn command(&self, n: usize) -> &str {
        &self.piece(n).command
    }
    pub fn commands(&self) -> impl Iterator<Item = String> + '_ {
        self.book.pieces.iter().map(|p| p.command.clone())
    }
    pub fn encoder(&self) -> &str {
        &self.book.encoder
    }
    pub fn barred(&self) -> Option<&str> {
        self.book.barred.as_deref()
    }
    pub fn in_doubt(&self) -> bool {
        self.book.doubt
    }
    pub fn frames(&self) -> u64 {
        self.book.pieces.iter().map(|p| p.frames).sum()
    }
    pub fn is_done(&self, n: usize) -> bool {
        self.piece(n).bytes.is_some()
    }
    /// ท่อนแรกที่ยังไม่เสร็จ
    pub fn next(&self) -> Option<usize> {
        (0..self.len()).find(|n| !self.is_done(*n))
    }

    /// เวลาเริ่มของท่อนนี้กับท่อนถัดไป
    pub fn span(&self, n: usize, fps: f64) -> [f64; 2] {
        let piece = self.piece(n);
        let next = self.book.pieces.get(n + 1);
        let end = || piece.from + piece.frames as f64 / fps.max(1.0);
        [piece.from, next.map_or_else(end, |next| next.from)]
    }

    pub fn seconds(&self, fps: f64) -> f64 {
        let last = self.len().saturating_sub(1);
        self.span(last, fps)[1] - self.span(0, fps)[0]
    }

    fn named(&self, n: usize, kind: &str) -> PathBuf {
        self.dir
            .join(format!("{:04}{kind}.{}", n + 1, self.book.ext))
    }
    pub fn file(&self, n: usize) -> PathBuf {
        self.named(n, "")
    }
    /// ท่อนที่กำลังเขียน
    pub fn draft(&self, n: usize) -> PathBuf {
        self.named(n, ".partial")
    }
    /// ตัดที่อยู่ของโฟลเดอร์ออกจากคำสั่ง
    pub fn readable(&self, text: &str) -> String {
        text.replace(&format!("{}\\", self.dir.display()), "")
    }

    /// ของนอกคำสั่งที่เปลี่ยนไปจากตอนที่ทำค้าง
    pub fn differs(&self, now: &Basis) -> Option<&'static str> {
        let was = &self.book.basis;
        if was.source != now.source {
            Some("ไฟล์ต้นฉบับเปลี่ยนไปจากตอนที่ทำค้าง")
        } else if was.tool != now.tool {
            Some("ตัวเข้ารหัสเป็นคนละรุ่นกับตอนที่ทำค้าง")
        } else if was.files != now.files {
            Some("ไฟล์ซับ โลโก้ หรือตารางสีที่ใช้เปลี่ยนไปจากตอนที่ทำค้าง")
        } else {
            None
        }
    }

    pub fn kept(&self) -> SegmentsKept {
        let done = self.book.pieces.iter().filter_map(|p| p.bytes);
        SegmentsKept {
            done: done.clone().count(),
            total: self.len(),
            next: self.next().map(|n| n + 1),
            bytes: done.sum(),
        }
    }

    /// จดว่าท่อนนี้เสร็จ
    pub fn finish(&mut self, n: usize, bytes: u64, encoder: String) -> Result<(), String> {
        self.book.pieces[n].bytes = Some(bytes);
        if self.book.encoder.is_empty() {
            self.book.encoder = encoder;
        }
        self.save()
    }

    /// ท่อนที่จดว่าเสร็จแล้วแต่ไฟล์ไม่อยู่ ขนาดไม่ตรง หรือถอดดูแล้วเสีย ทำใหม่
    pub fn drop_bad(&mut self, good: impl Fn(&Path, u64) -> bool) -> Result<(), String> {
        for n in 0..self.len() {
            let (file, piece) = (self.file(n), &self.book.pieces[n]);
            let size = std::fs::metadata(&file).map(|m| m.len()).ok();
            if piece.bytes.is_some() && (piece.bytes != size || !good(&file, piece.frames)) {
                self.book.pieces[n].bytes = None;
            }
        }
        self.book.doubt = false;
        self.save()
    }

    /// จำว่าเรื่องนี้แบ่งไม่ได้ เหลือแค่สมุด ท่อนที่ทำไปแล้วไม่ได้ใช้อีก
    pub fn bar(&mut self, why: &str) {
        self.book.barred = Some(why.into());
        for piece in &mut self.book.pieces {
            piece.bytes = None;
        }
        // จดหรือลบไม่ได้ก็แค่เสียเวลาลองแบ่งใหม่ครั้งหน้า
        if self.save().is_ok() {
            let _ = self.clear(false);
        }
    }

    pub fn remove(&self) -> Result<(), String> {
        self.clear(true)
            .map_err(|e| format!("ลบท่อนที่เก็บไว้ไม่ได้ {} {e}", self.dir.display()))
    }

    /// ลบท่อนทุกไฟล์ก่อน สมุดหลังสุด หยุดกลางทางแล้วยังรู้ว่าโฟลเดอร์นี้เป็นของใคร
    fn clear(&self, whole: bool) -> std::io::Result<()> {
        let half = self.dir.join(BOOK).with_extension("json.tmp");
        let pieces = (0..self.len()).flat_map(|n| [self.file(n), self.draft(n)]);
        for file in pieces.chain([half]).filter(|f| f.exists()) {
            patiently(|| std::fs::remove_file(&file))?;
        }
        if whole {
            patiently(|| std::fs::remove_file(self.dir.join(BOOK)))?;
            let gone = patiently(|| std::fs::remove_dir(&self.dir));
            // เหลือไฟล์ที่ไม่ใช่ของเรา โฟลเดอร์อยู่ต่อ ของเราหมดแล้ว
            let others = std::fs::read_dir(&self.dir).is_ok_and(|mut left| left.next().is_some());
            return if others { Ok(()) } else { gone };
        }
        Ok(())
    }
}

#[cfg(test)]
#[path = "keep_tests.rs"]
mod tests;
