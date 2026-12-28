//! โฟลเดอร์ที่เก็บท่อนข้างปลายทาง กับสมุดจด segments.json ที่อยู่ข้ามการปิดเครื่อง (BUGS ข้อ 1164)
//! ไม่ใช้ Scratch เพราะมันลบตัวเองเมื่องานจบ และไม่จดเป็นไฟล์ทำค้าง เพราะตัวกวาดตอนเปิดโปรแกรมจะลบให้
//! ชื่อขึ้นต้นด้วยจุดและลงท้าย .partial-เลข ชั้นวางกับตัวรับไฟล์ของคิวข้ามอยู่แล้ว ท่อนจึงไม่ไปโผล่เป็นหนัง
//! 🔴 ลบเฉพาะโฟลเดอร์ที่มีสมุดของเราและเลขเรื่องตรง ลบทีละไฟล์ตามรายการในสมุด มีไฟล์อื่นปนอยู่โฟลเดอร์กับไฟล์นั้นอยู่ต่อ
//! 🔴 ท่อนที่ทำต่อไม่ได้แล้วไม่ถูกลบ ย้ายไปโฟลเดอร์ข้าง ๆ ท้ายชื่อมี -1 -2 จนไฟล์ใหม่ผ่าน ทางลบมีทางเดียวคือ discard (AUDIT encode ข้อ 106)
//! 🔴 ท่อนเสร็จเมื่อเขียนจบ นับเฟรมครบ ลงดิสก์ เปลี่ยนชื่อ แล้วจึงจด ไฟดับก่อนจดคือยังไม่เสร็จ
use std::io::ErrorKind;
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};

use super::SegmentsKept;
use crate::app::outfile::is_away;
use crate::app::store::write_atomic;
use crate::app::tools::run_tool_timeout;
use crate::vencode::picture::Burn;
use crate::vencode::run::Work;
use crate::vencode::source::PROBE_TIMEOUT;
use crate::vencode::spec::EncodeJob;
use crate::vencode::text::size_of;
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
    let size = size_of(&tools.join("ffmpeg.exe"));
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
    /// จุดเสียของต้นฉบับที่เจอตอนถอดท่อนนี้
    flaws: u64,
    /// แรมสูงสุดตอนเข้ารหัสท่อนนี้ ไบต์
    ram: u64,
}

/// ท่อนที่เพิ่งเสร็จ
pub(super) struct Made {
    pub bytes: u64,
    pub flaws: u64,
    pub ram: u64,
    pub encoder: String,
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
    /// ต่อท่อนชุดนี้ไม่ผ่านมาแล้วครั้งหนึ่ง ทั้งที่ท่อนดีทุกท่อน
    stumbled: bool,
    /// เรื่องนี้แบ่งไม่ได้เพราะอะไร รู้หลังลงมือแล้ว
    barred: Option<String>,
    /// ชุดนี้ถูกเก็บไว้ข้าง ๆ เพราะอะไร
    aside: Option<String>,
    /// สมุดจริงเสีย ก้อนนี้สร้างจากชื่อไฟล์ที่เห็น รู้แค่ว่ามีท่อนไหนบ้าง
    #[serde(skip)]
    lost: bool,
    /// เวลาที่ใช้จนถึงท่อนล่าสุดที่เสร็จ รวมทุกรอบที่ทำ วินาที
    spent: f64,
    pieces: Vec<Piece>,
}

/// ท่อนหายไปได้ไม่เกินเท่านี้ก่อนถือว่าหมดแล้ว ทำพร้อมกันหลายท่อนเลขจึงไม่ต่อกัน
const MOST_GAP: usize = 16;

impl Book {
    /// สมุดเสีย ดูจากชื่อไฟล์ว่ามีท่อนไหน จะได้เก็บไว้และลบได้เมื่อไฟล์ใหม่ผ่าน ไม่เขียนทับเงียบ ๆ
    /// เอาเฉพาะชื่อที่เราตั้ง นับต่อจากท่อนแรก ไฟล์ของคนอื่นที่ชื่อเป็นเลขไม่โดน
    fn seen_in(dir: &Path, id: &str) -> Self {
        let names = std::fs::read_dir(dir).into_iter().flatten().flatten();
        let names: Vec<_> = names
            .map(|e| e.file_name().to_string_lossy().to_string())
            .collect();
        let first = |name: &&String| name.starts_with("0001.");
        let ext = names.iter().find(first).and_then(|n| n.rsplit('.').next());
        let mut pieces: Vec<Piece> = vec![];
        let ext = ext.unwrap_or_default();
        let mut last = 0;
        for n in 1.. {
            if ext.is_empty() || n > last + MOST_GAP {
                break;
            }
            let bytes = std::fs::metadata(dir.join(format!("{n:04}.{ext}"))).map(|m| m.len());
            if bytes.is_ok() || names.contains(&format!("{n:04}.partial.{ext}")) {
                last = n;
            }
            pieces.push(Piece {
                bytes: bytes.ok(),
                ..Piece::default()
            });
        }
        pieces.truncate(last);
        Self {
            version: VERSION,
            id: id.into(),
            ext: ext.into(),
            lost: true,
            pieces,
            ..Self::default()
        }
    }
}

/// ท่อนทั้งหมดของเรื่องหนึ่ง
pub(super) struct Parts {
    dir: PathBuf,
    book: Book,
    /// รอบนี้เริ่มเมื่อไหร่ กับเวลาที่รอบก่อน ๆ ใช้ไปแล้ว
    begun: Instant,
    before: f64,
}

/// โฟลเดอร์ของเรื่องนี้ · เลขเรื่องมาจากไฟล์คิว เอาเฉพาะตัวอักษรกับเลข ชี้ออกนอกโฟลเดอร์ปลายทางไม่ได้
fn folder(out: &Path, id: &str) -> PathBuf {
    let number = id.strip_prefix("enc-").unwrap_or(id);
    let safe: String = number.chars().filter(char::is_ascii_alphanumeric).collect();
    out.join(format!(".encode.partial-{safe}"))
}

/// โปรแกรมกันไวรัสถือไฟล์ที่เพิ่งเขียนต่ออีกชั่วครู่ · ไม่มีไฟล์ รอไปก็ไม่มี
fn patiently<T>(act: impl Fn() -> std::io::Result<T>) -> std::io::Result<T> {
    let mut last = act();
    for _ in 0..20 {
        if !matches!(&last, Err(e) if e.kind() != ErrorKind::NotFound) {
            break;
        }
        std::thread::sleep(Duration::from_millis(100));
        last = act();
    }
    last
}

/// โฟลเดอร์ของชุดที่ทำต่อไม่ได้แล้ว เก่าก่อน
fn asides(out: &Path, id: &str) -> Vec<PathBuf> {
    let main = folder(out, id);
    let stem = main.file_name().unwrap_or_default().to_string_lossy();
    let number = |e: std::fs::DirEntry| {
        let name = e.file_name().to_string_lossy().to_string();
        let n: u32 = name.strip_prefix(&*stem)?.strip_prefix('-')?.parse().ok()?;
        Some((n, e.path()))
    };
    let mut all: Vec<_> = std::fs::read_dir(out)
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(number)
        .collect();
    all.sort();
    all.into_iter().map(|(_, path)| path).collect()
}

/// ชุดเก่าที่เปิดสมุดได้ ใหม่สุดก่อน · เปิดไม่ได้ข้าม ยังอยู่ในโฟลเดอร์และ discard บอกเอง
pub(super) fn set_aside(out: &Path, id: &str) -> Vec<Parts> {
    let open = |dir| Parts::open_at(dir, id).ok().flatten();
    asides(out, id).into_iter().rev().filter_map(open).collect()
}

/// ท่อนที่เก็บไว้ของเรื่องนี้ · ชุดที่ทำต่อได้ก่อน ไม่มีจึงเป็นชุดเก่าล่าสุดพร้อมเหตุที่ทำต่อไม่ได้
/// ยังไม่มีท่อนไหนเสร็จ หรืออ่านสมุดไม่ได้ ได้ None ตอนเริ่มเรื่องจึงบอกเหตุ
pub fn kept(out: &Path, id: &str) -> Option<SegmentsKept> {
    let main = Parts::open(out, id).ok()?;
    let sets = main.into_iter().chain(set_aside(out, id));
    let mut sets = sets.map(|p| p.kept()).filter(|k| k.done > 0);
    let mut first = sets.next()?;
    first.old = sets.map(|k| k.bytes).sum();
    Some(first)
}

/// ที่ที่ท่อนทุกชุดของเรื่องนี้กินอยู่ ไบต์
pub(super) fn held(out: &Path, id: &str) -> u64 {
    kept(out, id).map_or(0, |k| k.bytes + k.old)
}

/// ลบท่อนทุกชุดของเรื่องนี้ ไม่มีอยู่แล้วถือว่าสำเร็จ · ไดรฟ์ถอดออกอยู่หรือลบไม่ได้คืนเหตุผล ให้ลองใหม่วันหลัง
pub fn discard(out: &Path, id: &str) -> Result<(), String> {
    let dir = folder(out, id);
    if !dir.is_dir() && is_away(out) {
        return Err(format!("ไดรฟ์ที่เก็บท่อนไว้ไม่ได้ต่ออยู่ {}", dir.display()));
    }
    let all = asides(out, id).into_iter().chain([dir]);
    let tried: Vec<_> = all
        .filter(|dir| dir.is_dir())
        .map(|dir| discard_one(&dir, id))
        .collect();
    // ชุดหนึ่งลบไม่ได้ ชุดอื่นยังได้ที่คืน
    tried.into_iter().collect()
}

fn discard_one(dir: &Path, id: &str) -> Result<(), String> {
    match Parts::open_at(dir.to_path_buf(), id)? {
        Some(parts) => parts.remove(),
        // ปิดเครื่องระหว่างสร้างโฟลเดอร์กับเขียนสมุด ลบได้เฉพาะโฟลเดอร์ว่าง
        None => std::fs::remove_dir(dir)
            .map_err(|_| format!("ไม่พบสมุดจดท่อนของเรื่องนี้ จึงไม่ลบโฟลเดอร์ {}", dir.display())),
    }
}

/// ไฟล์ที่รวมจากท่อนของเรื่องนี้ตรวจไม่ผ่าน · ยังไม่ลบ ครั้งหน้าถอดดูทีละท่อนแล้วทำใหม่เฉพาะที่เสีย
pub fn doubt(out: &Path, id: &str) {
    if let Ok(Some(mut parts)) = Parts::open(out, id) {
        parts.book.doubt = true;
        // จดไม่ได้ ครั้งหน้าใช้ท่อนเดิมแล้วตรวจไม่ผ่านอีก ยังไม่มีไฟล์เสียหลุดออกไป
        let _ = parts.save();
    }
}

impl Parts {
    pub fn new(out: &Path, id: &str, w: &Work, basis: Basis, pieces: Vec<Piece>) -> Self {
        let book = Book {
            version: VERSION,
            id: id.into(),
            title: w.src.name.clone(),
            ext: w.video.stage_box().0.into(),
            basis,
            pieces,
            ..Book::default()
        };
        Self::of(folder(out, id), book)
    }

    fn of(dir: PathBuf, book: Book) -> Self {
        Self {
            dir,
            begun: Instant::now(),
            before: book.spent,
            book,
        }
    }

    /// สมุดของเรื่องนี้ที่ทำค้างไว้ · ไม่มี หรือเป็นของเรื่องอื่นได้ None
    /// 🔴 มีแต่เปิดอ่านไม่ได้คืนเหตุผล ห้ามถือว่าไม่มี ไม่งั้นเริ่มใหม่ทับท่อนที่ทำไว้ทั้งหมด
    pub fn open(out: &Path, id: &str) -> Result<Option<Self>, String> {
        Self::open_at(folder(out, id), id)
    }

    fn open_at(dir: PathBuf, id: &str) -> Result<Option<Self>, String> {
        let text = match patiently(|| std::fs::read(dir.join(BOOK))) {
            Ok(text) => text,
            Err(e) if e.kind() == ErrorKind::NotFound => return Ok(None),
            Err(e) => return Err(format!("อ่านสมุดจดท่อนใน {} ไม่ได้ {e}", dir.display())),
        };
        let book = serde_json::from_slice(&text).unwrap_or_else(|_| Book::seen_in(&dir, id));
        let ours = book.id == id && !book.pieces.is_empty();
        Ok(ours.then(|| Self::of(dir, book)))
    }

    /// ย้ายไปอยู่ข้าง ๆ ให้ชุดใหม่ใช้ชื่อเดิม · จดเหตุก่อนย้าย ไฟดับระหว่างสองขั้นท่อนยังอยู่ครบ
    pub fn put_aside(mut self, out: &Path, why: &str) -> Result<(), String> {
        self.book.aside = Some(why.into());
        self.save()?;
        let main = folder(out, &self.book.id).display().to_string();
        let free = (1..1000_u32)
            .map(|n| PathBuf::from(format!("{main}-{n}")))
            .find(|to| !to.exists())
            .ok_or("เก็บท่อนชุดเก่าไว้ข้าง ๆ ไม่ได้ มีชุดเก่าเต็มแล้ว")?;
        self.rename(free)
    }

    /// กลับมาเป็นชุดที่ทำอยู่ ที่ชื่อเดิมต้องว่างแล้ว
    pub fn bring_back(mut self, out: &Path) -> Result<Self, String> {
        self.rename(folder(out, &self.book.id))?;
        self.take_up();
        self.save()?;
        Ok(self)
    }

    /// ใช้ชุดนี้ต่อ · ไฟดับระหว่างกำลังย้ายไปเก็บ ชุดที่ทำอยู่ยังมีเหตุค้าง
    pub fn take_up(&mut self) {
        self.book.aside = None;
    }

    fn rename(&mut self, to: PathBuf) -> Result<(), String> {
        patiently(|| std::fs::rename(&self.dir, &to))
            .map_err(|e| format!("ย้ายท่อนที่เก็บไว้ไม่ได้ {} {e}", self.dir.display()))?;
        self.dir = to;
        Ok(())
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
    /// คำสั่งที่จดไว้กับไฟล์ใหม่ · ท่อนต่างกันแค่จุดเริ่มกับจำนวนเฟรม เก็บครบทุกคำสั่งแล้วรายการไฟล์ที่แปลงโตเรื่องละหลายสิบ KB (AUDIT encode ข้อ 89)
    pub fn commands(&self) -> Vec<String> {
        let Some((first, rest)) = self.book.pieces.split_first() else {
            return vec![];
        };
        let mut told = vec![first.command.clone()];
        if !rest.is_empty() {
            let each = rest
                .iter()
                .map(|p| format!("เริ่ม {:.3} วินาที {} เฟรม", p.from, p.frames));
            told.push(format!(
                "ท่อนที่เหลืออีก {} ท่อนใช้คำสั่งเดียวกัน เปลี่ยนแค่จุดเริ่มกับจำนวนเฟรม {}",
                rest.len(),
                each.collect::<Vec<_>>().join(", ")
            ));
        }
        told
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
    pub fn stumbled(&self) -> bool {
        self.book.stumbled
    }
    /// เวลาที่รอบก่อน ๆ ใช้ไปกับท่อนที่ยังใช้อยู่ วินาที (AUDIT encode ข้อ 40)
    pub fn before(&self) -> f64 {
        self.before
    }
    /// จุดเสียของต้นฉบับทุกท่อนรวมกัน
    pub fn flaws(&self) -> u64 {
        self.book.pieces.iter().map(|p| p.flaws).sum()
    }
    /// แรมของท่อนที่ใช้มากสุด
    pub fn ram(&self) -> u64 {
        self.book.pieces.iter().map(|p| p.ram).max().unwrap_or(0)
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
        if self.book.lost {
            Some("สมุดจดท่อนเสีย อ่านไม่ออกว่าท่อนไหนใช้ได้")
        } else if self.book.version != VERSION {
            Some("โปรแกรมรุ่นนี้แบ่งท่อนไม่เหมือนรุ่นที่ทำค้าง")
        } else if was.source != now.source {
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
            stale: self.stale(),
            old: 0,
        }
    }

    /// ทำต่อไม่ได้เพราะอะไร เท่าที่จดไว้
    fn stale(&self) -> Option<String> {
        let lost = self.book.lost.then(|| "สมุดจดท่อนเสีย".to_string());
        let barred = self.book.barred.as_ref();
        lost.or_else(|| self.book.aside.clone())
            .or_else(|| barred.map(|why| format!("เรื่องนี้แบ่งไม่ได้ {why}")))
    }

    /// ภาพทั้งเรื่องน่าจะกี่ไบต์ คิดจากท่อนที่เสร็จแล้ว
    pub fn whole_bytes(&self) -> Option<u64> {
        let done = self.book.pieces.iter().filter(|p| p.bytes.is_some());
        let frames: u64 = done.map(|p| p.frames).sum();
        let share = self.frames() as f64 / frames as f64;
        (frames > 0).then(|| (self.kept().bytes as f64 * share) as u64)
    }

    /// จดว่าท่อนนี้เสร็จ
    pub fn finish(&mut self, n: usize, made: Made) -> Result<(), String> {
        let piece = &mut self.book.pieces[n];
        (piece.bytes, piece.flaws, piece.ram) = (Some(made.bytes), made.flaws, made.ram);
        self.book.spent = self.before + self.begun.elapsed().as_secs_f64();
        if self.book.encoder.is_empty() {
            self.book.encoder = made.encoder;
        }
        self.save()
    }

    /// ท่อนที่จดว่าเสร็จแล้วแต่ไฟล์ไม่อยู่ ขนาดไม่ตรง หรือถอดดูแล้วเสีย ทำใหม่
    /// good ตอบ None คือถูกหยุดก่อนรู้ผล ท่อนนั้นอยู่ต่อ และครั้งหน้ายังต้องถอดดู
    pub fn drop_bad(&mut self, good: impl Fn(&Path, u64) -> Option<bool>) -> Result<(), String> {
        let mut all_seen = true;
        for n in 0..self.len() {
            let (file, piece) = (self.file(n), &self.book.pieces[n]);
            if piece.bytes.is_none() {
                continue;
            }
            let size = std::fs::metadata(&file).map(|m| m.len()).ok();
            let fine = if piece.bytes == size {
                good(&file, piece.frames)
            } else {
                Some(false)
            };
            all_seen &= fine.is_some();
            if fine == Some(false) {
                self.book.pieces[n].bytes = None;
                // ต่อไม่ผ่านเพราะท่อนนี้ ทำใหม่แล้วอาจต่อได้
                self.book.stumbled = false;
            }
        }
        self.book.doubt &= !all_seen;
        self.save()
    }

    /// ต่อท่อนไม่ผ่าน ครั้งหน้าถอดดูทุกท่อนก่อน ดีหมดแล้วยังต่อไม่ผ่านจึงเลิกแบ่ง
    pub fn stumble(&mut self) {
        (self.book.stumbled, self.book.doubt) = (true, true);
        // จดไม่ได้ก็แค่ลองต่อแบบเดิมอีกครั้ง
        let _ = self.save();
    }

    /// จำว่าเรื่องนี้แบ่งไม่ได้ · ท่อนที่ทำไปแล้วอยู่ต่อจนไฟล์ที่ทำรวดเดียวผ่าน (AUDIT encode ข้อ 106)
    pub fn bar(&mut self, why: &str) {
        self.book.barred = Some(why.into());
        // จดไม่ได้ก็แค่เสียเวลาลองแบ่งใหม่ครั้งหน้า
        let _ = self.save();
    }

    pub fn remove(&self) -> Result<(), String> {
        self.clear()
            .map_err(|e| format!("ลบท่อนที่เก็บไว้ไม่ได้ {} {e}", self.dir.display()))
    }

    /// ลบท่อนทุกไฟล์ก่อน สมุดหลังสุด หยุดกลางทางแล้วยังรู้ว่าโฟลเดอร์นี้เป็นของใคร
    fn clear(&self) -> std::io::Result<()> {
        let half = self.dir.join(BOOK).with_extension("json.tmp");
        let pieces = (0..self.len()).flat_map(|n| [self.file(n), self.draft(n)]);
        for file in pieces.chain([half]).filter(|f| f.exists()) {
            patiently(|| std::fs::remove_file(&file))?;
        }
        patiently(|| std::fs::remove_file(self.dir.join(BOOK)))?;
        let gone = patiently(|| std::fs::remove_dir(&self.dir));
        // เหลือไฟล์ที่ไม่ใช่ของเรา โฟลเดอร์อยู่ต่อ ของเราหมดแล้ว
        let others = std::fs::read_dir(&self.dir).is_ok_and(|mut left| left.next().is_some());
        if others { Ok(()) } else { gone }
    }
}

#[cfg(test)]
#[path = "keep_tests.rs"]
mod tests;
