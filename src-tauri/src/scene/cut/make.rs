//! ทำไฟล์ของฉากหนึ่งฉากจนตรวจผ่าน แล้วย้ายไปที่จริง (BUGS ข้อ 1112 · แผน encode ชั้น 2.5) · ไม่รู้จัก Tauri เทสเรียกเองได้
//! หยุดหรือล้มตรงไหนก็ไม่เหลือไฟล์ทำค้าง (vencode/scratch.rs) · ชื่อซ้ำต่อเลขให้ ไม่ทับของใคร
use std::path::{Path, PathBuf};

use super::check::check;
use super::copy::{self, Dress, Film};
use super::film::parts_of;
use super::{Slice, slice_of, source_of};
use crate::app::finish::free_name;
use crate::app::outfile::{drive_letter, fmt_gb, free_space};
use crate::cover::rename::{check_name, move_no_replace};
use crate::scene::saved::Span;
use crate::scene::shots::Miss;
use crate::vencode::Ctx;
use crate::vencode::scratch::Scratch;
use crate::vencode::source::SourceInfo;

#[derive(Debug)]
pub struct Made {
    pub file: PathBuf,
    pub bytes: u64,
    pub slice: Slice,
}

/// คัดลอกเป็นส่วนเท่านี้ของงาน ที่เหลือคือตรวจ
const COPYING: f64 = 0.85;

/// ตัดฉากของหนังเรื่องนี้ลงโฟลเดอร์ dir · done ได้ 0 ถึง 1
pub fn make(
    film: &str,
    span: &Span,
    (dir, name): (&Path, &str),
    cx: &Ctx,
    done: &dyn Fn(f64),
) -> Result<Made, Miss> {
    let path = Path::new(film);
    let made = (|| {
        let slice = slice_of(cx.tools, path, span)?;
        let info = source_of(cx.tools, film).map_err(Miss::Broken)?;
        let parts = parts_of(cx.tools, path).map_err(Miss::Broken)?;
        let film = Film {
            info: &info,
            parts: &parts,
        };
        room(dir, share(&info, &slice))?;
        let folder = Folder::open(dir)?;
        let scratch = Scratch::new(dir, name, cx.work).map_err(Miss::Broken)?;
        let at = (cx, &scratch, "partial-scene.mkv");
        let piece = copy::run(film, &slice, Dress::Full, at, &|v| done(v * COPYING))?;
        check(cx.tools, path, &slice, &piece)?;
        if (cx.stop)() {
            return Err(Miss::Stopped);
        }
        let file = settle(&piece, dir, name)?;
        folder.keep();
        Ok(Made {
            bytes: file.metadata().map_or(0, |m| m.len()),
            file,
            slice,
        })
    })();
    made.map_err(|miss| gone(miss, [path]))
        .inspect(|_| done(1.0))
}

/// ไฟล์หนังหายกลางทาง เครื่องมือบอกได้แค่ว่าอ่านไม่ได้ บอกสาเหตุจริงแทน
pub fn gone<'a>(miss: Miss, films: impl IntoIterator<Item = &'a Path>) -> Miss {
    let lost = films.into_iter().any(|film| !film.is_file());
    if lost && miss != Miss::Stopped {
        return Miss::Broken("อ่านไฟล์หนังต่อไม่ได้ ไฟล์อาจถูกย้ายหรือไดรฟ์ถูกถอด ไฟล์ที่ทำค้างลบแล้ว".into());
    }
    miss
}

/// ขนาดที่คาดของช่วงนี้ เทียบส่วนจากขนาดทั้งเรื่อง
pub fn share(info: &SourceInfo, slice: &Slice) -> u64 {
    if info.duration <= 0.0 {
        return 0;
    }
    let part = (slice.seconds() / info.duration).clamp(0.0, 1.0);
    (info.size as f64 * part) as u64
}

/// เผื่อช่วงที่ภาพเยอะกว่าทั้งเรื่องเฉลี่ย
const SPARE: f64 = 1.5;

pub fn room(dir: &Path, bytes: u64) -> Result<(), Miss> {
    let need = (bytes as f64 * SPARE) as u64;
    let free = free_space(dir);
    if free >= need {
        return Ok(());
    }
    Err(Miss::Broken(format!(
        "ที่ว่างในไดรฟ์ {} ไม่พอ ต้องใช้ราว {} มีว่าง {}",
        drive_letter(dir),
        fmt_gb(need),
        fmt_gb(free)
    )))
}

/// โฟลเดอร์ปลายทาง สร้างเองแล้วไม่ได้ไฟล์ไม่ทิ้งโฟลเดอร์ว่างไว้
pub struct Folder<'a> {
    dir: &'a Path,
    fresh: bool,
}

impl<'a> Folder<'a> {
    pub fn open(dir: &'a Path) -> Result<Self, Miss> {
        let fresh = !dir.exists();
        std::fs::create_dir_all(dir)
            .map_err(|e| Miss::Broken(format!("สร้างโฟลเดอร์เก็บไฟล์ {} ไม่ได้ {e}", dir.display())))?;
        Ok(Self { dir, fresh })
    }
    pub fn keep(mut self) {
        self.fresh = false;
    }
}

impl Drop for Folder<'_> {
    fn drop(&mut self) {
        if self.fresh {
            // ลบได้เฉพาะโฟลเดอร์ว่าง
            let _ = std::fs::remove_dir(self.dir);
        }
    }
}

/// ย้ายไฟล์ที่ตรวจแล้วเป็นชื่อจริง สองงานเสร็จพร้อมกันได้คนละชื่อ
pub fn settle(made: &Path, dir: &Path, name: &str) -> Result<PathBuf, Miss> {
    let wanted = PathBuf::from(format!("{name}.mkv"));
    for _ in 0..20 {
        let to = free_name(dir, &wanted);
        match move_no_replace(made, &to) {
            Ok(()) => return Ok(to),
            Err(p) if p.kind == "duplicate" => {}
            Err(p) => {
                return Err(Miss::Broken(format!("ตั้งชื่อไฟล์ใหม่ไม่ได้ {}", p.title)));
            }
        }
    }
    Err(Miss::Broken("ตั้งชื่อไฟล์ใหม่ไม่ได้ มีไฟล์ชื่อนี้เกิดขึ้นตลอด".into()))
}

/// ที่อยู่ยาวกว่านี้หลายโปรแกรมเปิดไม่ได้ เผื่อเลขต่อท้ายกับนามสกุลไว้แล้ว
const LONG_PATH: usize = 245;
/// ชื่อสั้นกว่านี้ไม่รู้ว่าเป็นเรื่องอะไร
const SHORT_NAME: usize = 40;

/// ชื่อไฟล์จากชื่อเรื่องกับชื่อฉาก กฎเดียวกับ safeName ของหน้าจอ (src/lib/scene/animSpec.ts) · ยาวเกินตัดท้าย
pub fn file_stem(dir: &Path, words: &str) -> String {
    let units = |text: &str| text.encode_utf16().count();
    let most = LONG_PATH
        .saturating_sub(units(&dir.to_string_lossy()))
        .max(SHORT_NAME);
    let banned = |c: char| r#"\/:*?"<>|"#.contains(c) || c.is_control();
    let clean = words.replace(banned, " ");
    let mut name = String::new();
    for c in clean
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .chars()
    {
        if units(&name) + c.len_utf16() > most {
            break;
        }
        name.push(c);
    }
    let name = name.trim_end_matches(['.', ' ']);
    if name.is_empty() { "ฉาก" } else { name }.to_string()
}

/// ชื่อที่ผู้ใช้พิมพ์เอง ผิดกฎของ Windows บอกเหตุผล ไม่แก้ให้เงียบ ๆ
pub fn typed_name(dir: &Path, name: &str) -> Result<String, String> {
    let name = name.trim();
    if name.is_empty() {
        return Err("ยังไม่ได้ตั้งชื่อไฟล์".into());
    }
    // เทียบกับชื่อที่ไม่มีจริง ชื่อซ้ำไม่นับเป็นข้อผิด เพราะต่อเลขให้เอง
    check_name(&dir.join("partial-none.partial-none"), name).map_err(|p| {
        let all = [Some(p.title), p.detail];
        all.into_iter().flatten().collect::<Vec<_>>().join(" ")
    })?;
    Ok(name.into())
}

#[cfg(test)]
#[path = "make_tests.rs"]
mod tests;
