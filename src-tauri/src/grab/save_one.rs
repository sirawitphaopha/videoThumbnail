//! บันทึกหรือคัดลอกเฟรมทีละภาพ ภาพเต็มจากแคชหรือถอดใหม่ วางซับ แปลงชนิดไฟล์ และเขียนไฟล์ใหม่โดยไม่ทับของเดิม
//! แยกจาก grab_save ใน save.rs ตอนแยกฟังก์ชันที่ยาวเกิน 200 บรรทัด (BUGS ข้อ 980) · ลำดับขั้นและข้อความผิดพลาดเดิมทุกจุด
//! เดิมในลูปของ grab_save แต่ละภาพใส่ผลลงรายการแล้ว continue · ตอนนี้คืนผลของภาพนั้นแทน ภาพละหนึ่งผลเท่าเดิม
use super::*;
use crate::subtitle::subshot::{Canvas, SubPaint};

/// รายการภาพที่เจอในโฟลเดอร์หรือที่บันทึกรอบนี้ (เลขเฟรม ป้ายท้ายชื่อ ที่อยู่ไฟล์)
pub(super) type Frames = Vec<(u32, String, String)>;

/// ค่าที่ทุกภาพในรอบบันทึกใช้ร่วมกัน grab_save เตรียมครั้งเดียว
pub(super) struct One<'a> {
    pub(super) tools: &'a Path,
    pub(super) work: &'a Path,
    pub(super) cache_root: &'a Path,
    pub(super) movie: &'a Path,
    pub(super) dir: &'a Path,
    pub(super) stem: &'a str,
    pub(super) doc: Option<&'a SubDoc>,
    pub(super) bg: Option<&'a Vec<Option<String>>>,
    pub(super) fonts: Option<&'a Path>,
    pub(super) color: &'a crate::grab::hdr::ColorInfo,
    pub(super) pre: &'a str,
    pub(super) fmt: &'a str,
    pub(super) rich: bool,
    pub(super) enc: &'a FrameImg,
    pub(super) fi: &'a FrameImg,
    pub(super) req: &'a SaveReq,
    pub(super) hwnd: isize,
    pub(super) lang: Option<&'a str>,
    pub(super) key: &'a str,
    pub(super) recorded: &'a [SavedFrame],
    pub(super) copy: bool,
}

impl<'a> One<'a> {
    /// ซับของภาพนี้ที่ขนาด w × h
    pub(super) fn paint(&self, doc: &'a SubDoc, it: &SaveItem, w: u32, h: u32) -> SubPaint<'a> {
        SubPaint {
            tools: self.tools,
            work: self.work,
            doc,
            fonts: self.fonts,
            t_ms: it.t_sub,
            size: Canvas {
                w,
                h,
                ow: self.req.ow,
                oh: self.req.oh,
            },
        }
    }
}

/// บันทึกหรือคัดลอกเฟรมหนึ่งภาพ คืนผลของภาพนั้น · ใส่คลิปบอร์ดไม่ได้คืน Err หยุดทั้งรอบเหมือนเดิม
pub(super) fn save_one(
    c: &One,
    i: usize,
    it: &SaveItem,
    found: &mut Frames,
    saved: &mut Frames,
) -> Result<SaveOut, String> {
    let fail = |e: String| SaveOut {
        n: it.n,
        status: "failed".into(),
        path: None,
        w: 0,
        h: 0,
        error: Some(e),
    };
    let mut tag = String::new();
    if !c.copy {
        // นับว่ามีแล้วเฉพาะไฟล์นามสกุลเดียวกัน บันทึกซ้ำเป็นชนิดอื่นได้ (AUDIT-2026-12-12 ข้อ 20 · BUGS ข้อ 443.4)
        match pick_tag(
            it.n,
            c.lang,
            c.key,
            &same_ext(found, out_ext(c.fmt, c.rich, c.fi.png16)),
            c.recorded,
        ) {
            Ok(t) => tag = t,
            Err(p) => {
                return Ok(SaveOut {
                    n: it.n,
                    status: "exists".into(),
                    path: Some(p),
                    w: 0,
                    h: 0,
                    error: None,
                });
            }
        }
    }
    let ov_png = match sub_picture(c.bg.and_then(|v| v.get(i)).and_then(Option::as_deref), it) {
        Ok(png) => png,
        Err(e) => return Ok(fail(e)),
    };
    // HDR หรือ 10 บิต ถอดใหม่จากไฟล์หนังเป็น 16 bit (แคชเป็นภาพธรรมดาที่แปลงแสงแล้ว) วางซับแบบแปลงสี แล้วเป็น HEIC 10 bit (BUGS ข้อ 170.5 ④)
    if c.rich {
        return Ok(save_rich_one(c, it, ov_png.as_deref(), tag, found, saved));
    }
    // แคชต้องอยู่ในโฟลเดอร์แคชของโปรแกรมเท่านั้น
    let cached = it
        .cache
        .as_deref()
        .map(PathBuf::from)
        .filter(|p| cache_ok(c.cache_root, p))
        .and_then(|p| std::fs::read(p).ok());
    let base = match cached {
        Some(b) => b,
        None => match frame_png(c.tools, c.movie, it.ss, c.pre) {
            Ok(b) => b,
            Err(e) => return Ok(fail(e)),
        },
    };
    let png = match (c.doc, ov_png, it.ov) {
        (_, Some(sub), Some(g)) => overlay_sub(&base, &sub, g),
        (Some(d), _, _) => image::load_from_memory(&base)
            .map_err(|e| format!("อ่านภาพเฟรมไม่ได้ {e}"))
            .and_then(|im| {
                crate::subtitle::subshot::subs_on_png(
                    &c.paint(d, it, im.width(), im.height()),
                    &base,
                )
            }),
        _ => Ok(base),
    };
    let png = match png {
        Ok(p) => p,
        Err(e) => return Ok(fail(e)),
    };
    let img = match image::load_from_memory_with_format(&png, image::ImageFormat::Png) {
        Ok(i) => i,
        Err(e) => return Ok(fail(format!("อ่านภาพที่วาดไม่ได้ {e}"))),
    };
    let (w, h) = (img.width(), img.height());
    if c.copy {
        if !c.req.dry {
            crate::app::winutil::clipboard_image(c.hwnd, &png, &img.to_rgba8())?;
        }
        return Ok(SaveOut {
            n: it.n,
            status: "copied".into(),
            path: None,
            w,
            h,
            error: None,
        });
    }
    let (data, ext) = match encode_frame(c, png) {
        Ok(x) => x,
        Err(e) => return Ok(fail(e)),
    };
    Ok(match write_frame(c, it, &tag, ext, &data) {
        Ok(p) => saved_out(it, tag, &p, (w, h), found, saved),
        Err(e) => fail(e),
    })
}

/// ภาพซับรูปที่หน้าจอส่งมากับเฟรมนี้ · None คือเวลานั้นไม่มีซับขึ้น · มาไม่ครบคู่กับตำแหน่งหรือแกะไม่ออกเป็นข้อผิดพลาด
/// เดิมบันทึกภาพเปล่าแล้วตั้งชื่อว่ามีซับ (BUGS ข้อ 1534)
fn sub_picture(sent: Option<&str>, it: &SaveItem) -> Result<Option<Vec<u8>>, String> {
    match (sent, it.ov) {
        (None, None) => Ok(None),
        (Some(data), Some(_)) => {
            let raw = data.split(',').next_back().unwrap_or("");
            crate::audio::audiograph::unb64(raw)
                .map(Some)
                .map_err(|e| format!("อ่านภาพซับของเฟรมนี้ไม่ได้ ยังไม่ได้บันทึก {e}"))
        }
        _ => Err("ภาพซับของเฟรมนี้มาไม่ครบ ยังไม่ได้บันทึก ลองใหม่อีกครั้ง".into()),
    }
}

/// ภาพ HDR หรือ 10 บิต ถอดใหม่เป็น 16 bit วางซับแบบแปลงสี แล้วเขียนไฟล์
fn save_rich_one(
    c: &One,
    it: &SaveItem,
    ov_png: Option<&[u8]>,
    tag: String,
    found: &mut Frames,
    saved: &mut Frames,
) -> SaveOut {
    let fail = |e: String| SaveOut {
        n: it.n,
        status: "failed".into(),
        path: None,
        w: 0,
        h: 0,
        error: Some(e),
    };
    let rext = out_ext(c.fmt, true, c.fi.png16);
    match save_rich(c, it, ov_png, rext) {
        Ok((data, w, h)) => match write_frame(c, it, &tag, rext, &data) {
            Ok(p) => saved_out(it, tag, &p, (w, h), found, saved),
            Err(e) => fail(e),
        },
        Err(e) => fail(e),
    }
}

/// แปลงภาพเป็นชนิดไฟล์ที่ตั้งไว้ คืนข้อมูลกับนามสกุล
/// HEIC ใช้ตัวเข้ารหัส libheif (เดิมส่งเข้า encode_image ที่ไม่รู้จัก HEIC ได้ข้อมูล PNG ในไฟล์ชื่อ .heic BUGS ข้อ 170.5)
fn encode_frame<'a>(c: &One<'a>, png: Vec<u8>) -> Result<(Vec<u8>, &'a str), String> {
    Ok(match c.fmt {
        // บีบ PNG ตามค่าตั้ง บีบไม่สำเร็จใช้ไฟล์เดิม ไม่ทำให้บันทึกล้ม (BUGS ข้อ 309)
        "png" => (
            if c.fi.png_optimize {
                crate::grab::pngopt::optimize(&png)
            } else {
                png
            },
            "png",
        ),
        "heic" => (
            crate::audio::graphimg::encode_heic(c.tools, &png, &c.enc.graph_img())?.0,
            "heic",
        ),
        f => (
            crate::audio::graphimg::encode_image(&png, &c.enc.graph_img())?.0,
            if f == "jpg" {
                "jpg"
            } else if f == "tiff" {
                "tif"
            } else {
                f
            },
        ),
    })
}

/// สร้างโฟลเดอร์เก็บภาพแล้วเขียนไฟล์ใหม่ คืนที่อยู่ไฟล์
fn write_frame(
    c: &One,
    it: &SaveItem,
    tag: &str,
    ext: &str,
    data: &[u8],
) -> Result<PathBuf, String> {
    std::fs::create_dir_all(c.dir).map_err(|e| format!("สร้างโฟลเดอร์เก็บภาพไม่ได้ {e}"))?;
    let p = c.dir.join(calc::frame_name(c.stem, it.ms, it.n, tag, ext));
    if write_new(&p, data)? {
        return Ok(p);
    }
    Err("มีไฟล์ชื่อนี้อยู่แล้ว ไม่ได้เขียนทับ".into())
}

/// จดภาพที่บันทึกแล้วลงรายการของรอบนี้ คืนผลว่าบันทึกแล้ว
fn saved_out(
    it: &SaveItem,
    tag: String,
    p: &Path,
    (w, h): (u32, u32),
    found: &mut Frames,
    saved: &mut Frames,
) -> SaveOut {
    found.push((it.n, tag.clone(), p.to_string_lossy().to_string()));
    saved.push((it.n, tag, p.to_string_lossy().to_string()));
    SaveOut {
        n: it.n,
        status: "saved".into(),
        path: Some(p.to_string_lossy().to_string()),
        w,
        h,
        error: None,
    }
}

#[cfg(test)]
#[path = "save_one_tests.rs"]
mod tests;
