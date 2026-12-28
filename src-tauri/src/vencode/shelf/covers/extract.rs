//! ดึงปกขนาดเต็มออกจากไฟล์หนัง ไบต์เดิมทุกไบต์ ไม่บีบใหม่ (BUGS ข้อ 1105) · อ่านไฟล์หนังอย่างเดียว ไฟล์ที่เขียนอยู่ในโฟลเดอร์ปกเต็มทั้งหมด
//! เลือกปกด้วยตัวเดียวกับชั้นวาง (media/probe.rs) MKV ดึงไฟล์แนบ MP4 ดึงสตรีมภาพปก
use std::ffi::OsString;
use std::path::Path;

use sha2::{Digest, Sha256};

use super::super::super::Ctx;
use super::super::super::proc::{self, End};
use super::KeptCover;
use crate::app::outfile::scopeguard;
use crate::app::tools::words;
use crate::cover::poster_image::unique;
use crate::media::probe::{self, CoverSource, hex};

/// นามสกุลของรูปที่ยังดึงไม่เสร็จ
pub const PART: &str = "part";

pub enum Pulled {
    Covers(Vec<KeptCover>),
    /// มีงานอื่นมา หยุดกลางทาง
    Stopped,
}

/// เครื่องมือหนึ่งรอบ คืนข้อความที่พิมพ์ · ถูกสั่งหยุดได้ None
fn ask(cx: &Ctx, tool: &str, args: &[OsString]) -> Result<Option<String>, String> {
    let mut text = String::new();
    let end = proc::run(cx, cx.work, tool, args, &mut |line| {
        text.push_str(line);
        text.push('\n');
    })?;
    match end {
        // หนังมีจุดเสียไม่เกี่ยวกับปก ปกที่ดึงไม่ได้ไม่มีไฟล์ให้เก็บ
        End::Clean(_) | End::Flawed(_) => Ok(Some(text)),
        End::Failed(why) => Err(why.line()),
        End::Cancelled => Ok(None),
    }
}

/// ปกทุกใบของหนังเรื่องนี้ · cx.work คือโฟลเดอร์ปกเต็ม
pub fn pull(cx: &Ctx, film: &Path) -> Result<Pulled, String> {
    let mut args = words("-v error -print_format json -show_format -show_streams");
    args.push(film.into());
    let Some(text) = ask(cx, "ffprobe", &args)? else {
        return Ok(Pulled::Stopped);
    };
    let read = serde_json::from_str(&text).map_err(|e| format!("อ่านผลของ ffprobe ไม่ได้ {e}"))?;
    let seen = probe::parse(&read);
    let mut covers = vec![];
    for source in [seen.cover, seen.cover_land].into_iter().flatten() {
        let raw = cx.work.join(format!("{}.{PART}", unique()));
        let _sweep = scopeguard(raw.clone());
        let done = match source {
            CoverSource::Attachment { name } => attachment(cx, film, &name, &raw)?,
            CoverSource::AttachedPic { index, .. } => stream(cx, film, index, &raw)?,
        };
        if done.is_none() {
            return Ok(Pulled::Stopped);
        }
        covers.push(place(&raw, cx.work)?);
    }
    Ok(Pulled::Covers(covers))
}

fn attachment(cx: &Ctx, film: &Path, name: &str, to: &Path) -> Result<Option<()>, String> {
    let Some(text) = ask(cx, "mkvmerge", &["-J".into(), film.into()])? else {
        return Ok(None);
    };
    let read: serde_json::Value =
        serde_json::from_str(&text).map_err(|e| format!("อ่านรายการไฟล์แนบไม่ได้ {e}"))?;
    let mut all = read["attachments"].as_array().into_iter().flatten();
    let id = all
        .find(|a| a["file_name"].as_str() == Some(name))
        .and_then(|a| a["id"].as_u64())
        .ok_or_else(|| format!("หาไฟล์แนบ {name} ในไฟล์ไม่เจอ"))?;
    let mut target = OsString::from(format!("{id}:"));
    target.push(to);
    let done = ask(
        cx,
        "mkvextract",
        &[film.into(), "attachments".into(), target],
    )?;
    Ok(done.map(|_| ()))
}

fn stream(cx: &Ctx, film: &Path, index: u64, to: &Path) -> Result<Option<()>, String> {
    let mut args = words("-hide_banner -nostdin -v error -y -i");
    args.push(film.into());
    // image2pipe เขียนรูปลงไฟล์ตรง ๆ · image2 อ่าน % ในชื่อโฟลเดอร์เป็นเลขลำดับภาพ
    args.extend(words(&format!(
        "-map 0:{index} -c copy -frames:v 1 -f image2pipe"
    )));
    args.push(to.into());
    Ok(ask(cx, "ffmpeg", &args)?.map(|_| ()))
}

/// ย้ายรูปที่ดึงแล้วเข้าชื่อตามลายนิ้วมือ · มีอยู่แล้วไม่เก็บซ้ำ · รูปที่เปิดไม่ได้ไม่เก็บ
fn place(raw: &Path, dir: &Path) -> Result<KeptCover, String> {
    let bytes = std::fs::read(raw).map_err(|e| format!("อ่านปกที่ดึงออกมาไม่ได้ {e}"))?;
    let broken = |e: image::ImageError| format!("ปกที่ฝังในไฟล์เสียหรือไม่ใช่ไฟล์รูป {e}");
    let read = image::ImageReader::new(std::io::Cursor::new(&bytes))
        .with_guessed_format()
        .map_err(|e| broken(e.into()))?;
    let kind = read.format().and_then(|f| f.extensions_str().first());
    let kind = kind.ok_or("ปกที่ฝังในไฟล์เสียหรือไม่ใช่ไฟล์รูป")?;
    let (width, height) = read.into_dimensions().map_err(broken)?;
    let file = format!("{}.{kind}", hex(&Sha256::digest(&bytes)));
    let home = dir.join(&file);
    if !home.exists() {
        std::fs::rename(raw, &home).map_err(|e| format!("เก็บปกขนาดเต็มไม่ได้ {e}"))?;
    }
    Ok(KeptCover {
        file,
        aspect: width as f32 / height.max(1) as f32,
    })
}
