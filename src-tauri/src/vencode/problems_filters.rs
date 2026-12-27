//! ค่าปรับภาพที่ใช้ไม่ได้หรือควรรู้ก่อนเริ่ม ขอบ ซับที่ฝัง LUT โลโก้ เฟรมเรต และตัวกรอง (BUGS ข้อ 1074 · รายงานข้อ 7.4 8.2.3 18.6)
//! แยกจาก problems_picture.rs ที่ไล่เรื่องชนิดภาพ บิต และ HDR · field ชี้ช่องเดียวกับชื่อในค่าของงาน
use std::path::Path;

use super::args::VideoJob;
use super::burn;
use super::codecs::{chroma_label, chroma_step};
use super::filters::{NNEDI_WEIGHTS, Pace};
use super::picture::{Borders, Burn, PictureFilters};
use super::problems::{Found, fps_text};
use super::spec::EncodeJob;
use super::tracks::sub_label;

/// เล็กกว่านี้ตัวเข้ารหัสหลายตัวไม่ยอมเริ่ม
const LEAST_SIDE: u32 = 32;

pub(super) fn check_filters(f: &mut Found, job: &EncodeJob, v: &VideoJob) {
    check_crop(f, job, v);
    check_pad(f, v);
    check_scan(f, v);
    check_rate(f, v);
    check_depth(f, job, v);
    check_files(f, v);
    check_burn(f, job, v);
    check_fade(f, v);
}

/// ด้านที่ไม่ลงตัวกับช่องสี · จุดสีหนึ่งจุดใช้ร่วมกันสองหรือสี่จุดภาพ ตัดกลางช่องไม่ได้
fn odd_side(b: Borders, chroma: &str) -> Option<String> {
    let (across, down) = chroma_step(chroma);
    let (side, n, step) = [
        ("บน", b.top, down),
        ("ล่าง", b.bottom, down),
        ("ซ้าย", b.left, across),
        ("ขวา", b.right, across),
    ]
    .into_iter()
    .find(|(_, n, step)| n % step != 0)?;
    let (times, must) = if step == 4 {
        ("สี่", "หารด้วยสี่ลงตัว")
    } else {
        ("สอง", "เป็นเลขคู่")
    };
    Some(format!("ได้ทีละ{times}จุด ขอบ{side} {n} ต้อง{must}"))
}

fn check_crop(f: &mut Found, job: &EncodeJob, v: &VideoJob) {
    let picture = v.picture();
    let bent = picture.stretch();
    if bent.abs() >= 0.05 {
        let way = if bent > 0.0 {
            "กว้าง"
        } else {
            "แคบ"
        };
        f.tell(
            "picture.short",
            format!(
                "สัดส่วนภาพ{way}ขึ้น {:.2}% เพราะด้านของภาพต้องเป็นเลขคู่",
                bent.abs()
            ),
        );
    }
    let Some(crop) = job.crop.filter(|c| c.any()) else {
        return;
    };
    let whole = picture.whole();
    let left = (
        whole.w.saturating_sub(crop.across()),
        whole.h.saturating_sub(crop.down()),
    );
    if left.0 < LEAST_SIDE || left.1 < LEAST_SIDE {
        f.block(
            "crop",
            format!("ตัดขอบจนเหลือภาพ {} × {} เล็กเกินกว่าจะเข้ารหัส", left.0, left.1),
        );
        return;
    }
    let src = &v.src.video;
    if let Some(why) = odd_side(crop, &src.chroma) {
        f.block(
            "crop",
            format!("ภาพสีแบบ {} ตัด{why}", chroma_label(&src.chroma)),
        );
    }
    let woven = src.interlaced() && v.spec.picture.filters.scan.is_empty();
    if woven && !crop.top.is_multiple_of(4) {
        f.tell(
            "crop",
            "ภาพสลับเส้นที่ยังไม่ได้แก้ ขอบบนต้องหารด้วยสี่ลงตัว ไม่งั้นสีของสองครึ่งภาพสลับกัน",
        );
    }
}

fn check_pad(f: &mut Found, v: &VideoJob) {
    let pad = v.spec.picture.filters.pad;
    if let Some(why) = odd_side(pad, &v.format.chroma) {
        f.block(
            "picture.filters.pad",
            format!(
                "ไฟล์ใหม่ใช้สีแบบ {} เติมขอบ{why}",
                chroma_label(&v.format.chroma)
            ),
        );
    }
}

fn check_scan(f: &mut Found, v: &VideoJob) {
    let set = &v.spec.picture.filters;
    let src = &v.src.video;
    if set.scan.is_empty() {
        if src.interlaced() {
            f.tell(
                "picture.filters.scan",
                "ต้นฉบับเป็นภาพสลับเส้น ไฟล์ใหม่จะเก็บเส้นหวีไว้ในภาพ ควรแก้ภาพสลับเส้นก่อนเข้ารหัส",
            );
        }
        return;
    }
    if src.rotation.rem_euclid(180) == 90 {
        f.block(
            "picture.filters.scan",
            "ไฟล์ติดป้ายหมุนตั้งฉาก เส้นที่สลับกลายเป็นแนวตั้งก่อนถึงตัวกรอง แก้ภาพสลับเส้นไม่ได้",
        );
    }
    if set.scan == "deint" {
        if set.deint == "nnedi" && !v.src.tools.join(NNEDI_WEIGHTS).is_file() {
            f.block(
                "picture.filters.deint",
                "nnedi ต้องใช้ไฟล์ nnedi3_weights.bin ซึ่งไม่มีในโฟลเดอร์เครื่องมือของโปรแกรม เลือก bwdif แทน",
            );
        }
        return;
    }
    let film = [30_000.0 / 1001.0, 30.0]
        .iter()
        .any(|r| (src.fps - r).abs() < 0.05)
        || src.vfr;
    if !film {
        f.tell(
            "picture.filters.scan",
            format!(
                "คืนฟิล์มใช้กับต้นฉบับ 29.97 เฟรม เรื่องนี้ {} เฟรม จะเสียไปหนึ่งในห้าของเฟรมจริง",
                fps_text(src.fps)
            ),
        );
    }
}

fn check_rate(f: &mut Found, v: &VideoJob) {
    let set = &v.spec.picture.filters;
    let field = "picture.filters.fps";
    let before = without_rate(set, v);
    if !set.fps.mode.is_empty() {
        let Some(rate) = set.fps.rate() else {
            f.block(field, "ยังไม่ได้ใส่เฟรมเรต หรือเขียนไม่ถูก ใช้แบบ 24000/1001 หรือ 25");
            return;
        };
        let (new, old) = (rate.fps(), before.avg);
        // เพดานที่ไม่มีผลเพราะเรื่องช้ากว่าอยู่แล้ว กับเรื่องเฟรมเรตแปรผันที่แค่ทิ้งเฟรมเกิน ไม่ได้จัดเฟรมใหม่
        let capped = before.grid.is_some() && v.pace() != before;
        match set.fps.mode.as_str() {
            "smooth" if new <= old * 1.0005 => f.tell(
                field,
                format!("แทรกเฟรมต้องตั้งให้มากกว่าของเดิม {} เฟรม", fps_text(old)),
            ),
            "smooth" => f.tell(
                field,
                "แทรกเฟรมคิดภาพใหม่ทุกเฟรม ภาพ 1080p ทำได้ราวหนึ่งเฟรมต่อวินาทีบนเครื่องหกคอร์ ภาพขยับเร็วอาจบิดได้",
            ),
            "cfr" | "cap" if uneven(new, old) && (set.fps.mode == "cfr" || capped) => f.tell(
                field,
                format!(
                    "เฟรมเรตจาก {} เป็น {} หารกันไม่ลงตัว จะมีเฟรมซ้ำหรือหายเป็นจังหวะ ภาพเลื่อนจะกระตุก",
                    fps_text(old),
                    fps_text(new)
                ),
            ),
            _ => {}
        }
    }
    if set.dedup {
        let refilled = matches!(set.fps.mode.as_str(), "cfr" | "smooth");
        let gaps = v.codec.vfr && v.container.vfr;
        if refilled || !gaps {
            let who = if refilled {
                "เฟรมเรตคงที่"
            } else if v.codec.vfr {
                v.container.label
            } else {
                v.codec.label
            };
            f.tell(
                "picture.filters.dedup",
                format!("{who} ต้องมีเฟรมครบทุกช่อง เฟรมซ้ำที่ลบไปจะถูกเติมกลับ"),
            );
        }
    }
}

/// จังหวะของเฟรมก่อนถึงช่องเฟรมเรต
fn without_rate(set: &PictureFilters, v: &VideoJob) -> Pace {
    let before = PictureFilters {
        fps: super::picture::FpsRule::default(),
        ..set.clone()
    };
    Pace::of(&before, &v.src.video)
}

/// เปลี่ยนแล้วภาพกระตุก · เป็นจำนวนเท่าลงตัวไม่กระตุก ต่างแค่ 24 กับ 23.976 ซ้ำหนึ่งเฟรมทุก 42 วินาที มองไม่เห็น
fn uneven(new: f64, old: f64) -> bool {
    let times = (new / old).max(old / new);
    old > 0.0 && (times - times.round()).abs() > 0.002
}

fn check_depth(f: &mut Found, job: &EncodeJob, v: &VideoJob) {
    let src = &v.src.video;
    let picture = v.picture();
    let kept_hdr = !picture.light().is_empty();
    if src.bits > 8 || kept_hdr {
        for name in picture.eight_bit_only() {
            // ชื่อที่ลงท้ายด้วยอังกฤษเว้นวรรคก่อนคำไทย
            let gap = if name.ends_with(|c: char| c.is_ascii()) {
                " "
            } else {
                ""
            };
            if kept_hdr {
                let other = if name.ends_with("NLMeans") {
                    "เลือก BM3D หรือ hqdn3d แทน"
                } else {
                    "ปิดตัวนี้"
                };
                f.block(
                    "picture.filters",
                    format!(
                        "{name}{gap}ทำได้แค่ 8 บิต ใช้กับภาพ HDR แล้วสีเป็นแถบ {other} หรือแปลงเป็นภาพธรรมดา"
                    ),
                );
            } else {
                f.tell(
                    "picture.filters",
                    format!(
                        "{name}{gap}ทำได้แค่ 8 บิต ต้นฉบับ {} บิต การไล่สีจะหยาบลง",
                        src.bits
                    ),
                );
            }
        }
    }
    let set = &v.spec.picture.filters;
    let paints = job.burn.is_some() || set.logo.is_some() || set.text.is_some();
    if paints && v.format.bits > 10 {
        f.tell(
            "picture.filters",
            "วาดซับ โลโก้ หรือข้อความทับภาพได้ละเอียดสุด 10 บิต",
        );
    }
    // วัดกับหนัง 1080p บนเครื่องหกคอร์ ถอดภาพเฉย ๆ ได้ 180 เฟรมต่อวินาที
    let slow = match set.noise.kind.as_str() {
        "bm3d" => Some(("BM3D", 4)),
        "nlmeans" => Some(("NLMeans", 2)),
        _ => None,
    };
    if let Some((name, fps)) = slow {
        f.tell(
            "picture.filters.noise",
            format!("{name} ช้ามาก ภาพ 1080p ทำได้ราว {fps} เฟรมต่อวินาทีบนเครื่องหกคอร์"),
        );
    }
}

fn extension(path: &str) -> String {
    let ext = Path::new(path.trim()).extension();
    ext.map(|e| e.to_string_lossy().to_lowercase())
        .unwrap_or_default()
}

/// ไฟล์ที่ตัวกรองต้องเปิด ยังอยู่และเป็นชนิดที่อ่านได้
fn file_ready(f: &mut Found, (field, what): (&str, &str), path: &str, kinds: &[&str]) {
    if path.trim().is_empty() {
        f.block(field, format!("ยังไม่ได้เลือก{what}"));
    } else if !Path::new(path.trim()).is_file() {
        f.block(field, format!("หา{what}ไม่เจอ {}", path.trim()));
    } else if !kinds.is_empty() && !kinds.contains(&extension(path).as_str()) {
        f.block(field, format!("{what}ใช้ได้เฉพาะ {}", kinds.join(" ")));
    }
}

fn check_files(f: &mut Found, v: &VideoJob) {
    let set = &v.spec.picture.filters;
    if !set.lut.trim().is_empty() {
        let field = "picture.filters.lut";
        file_ready(f, (field, "ไฟล์ LUT "), &set.lut, &["cube", "3dl"]);
        if !v.picture().light().is_empty() {
            f.tell(
                field,
                "LUT ส่วนใหญ่ทำมาสำหรับภาพธรรมดา ใส่กับภาพ HDR สีจะเพี้ยนถ้าไม่ใช่ LUT ของ HDR",
            );
        }
    }
    if let Some(logo) = &set.logo {
        let kinds = ["png", "jpg", "jpeg", "webp", "bmp", "gif", "tif", "tiff"];
        file_ready(f, ("picture.filters.logo", "ไฟล์โลโก้ "), &logo.path, &kinds);
    }
}

fn check_burn(f: &mut Found, job: &EncodeJob, v: &VideoJob) {
    let Some(which) = &job.burn else { return };
    match which {
        Burn::File { path } => {
            file_ready(f, ("burn", "ไฟล์ซับ "), path, &[]);
            if extension(path) == "idx" && !Path::new(path).with_extension("sub").is_file() {
                f.block("burn", "ซับ VobSub ต้องมีไฟล์ .sub ชื่อเดียวกันอยู่ข้าง .idx");
            }
        }
        Burn::Track { stream } => {
            let Some(track) = v.src.subs.iter().find(|s| s.stream == *stream) else {
                f.block("burn", "ไม่มีแทร็กซับที่เลือกไว้ในไฟล์นี้ เลือกใหม่");
                return;
            };
            if matches!(track.codec.as_str(), "dvb_teletext" | "eia_608") {
                f.block("burn", format!("{} ฝังลงภาพไม่ได้", sub_label(v.src, track)));
            }
            let both = super::tracks::resolve(job, v.src, v.container)
                .subs
                .iter()
                .any(|s| s.src.stream == *stream);
            if both {
                f.tell(
                    "burn",
                    "ซับที่ฝังยังอยู่เป็นแทร็กแยกในไฟล์ใหม่ด้วย เปิดซับตอนดูแล้วจะเห็นซ้อนกันสองชั้น",
                );
            }
        }
    }
    f.tell("burn", "ซับที่ฝังลงภาพแล้วปิดหรือเอาออกไม่ได้");
    let picture_subs = match which {
        Burn::File { path } => burn::is_image(path),
        Burn::Track { stream } => v.src.subs.iter().any(|s| s.stream == *stream && !s.text),
    };
    let smaller = picture_subs && v.picture().cut_away().is_some();
    if smaller {
        f.tell(
            "burn",
            "ซับภาพวาดไว้บนภาพเต็มรวมขอบดำ ตัดขอบแล้วซับจะเล็กลงตามภาพที่เหลือ",
        );
    }
}

fn check_fade(f: &mut Found, v: &VideoJob) {
    let set = &v.spec.picture.filters;
    let both = set.fade_in.max(0.0) + set.fade_out.max(0.0);
    let secs = super::size::out_secs(v.src, v.cut);
    if both > 0.0 && secs > 0.0 && both > secs {
        f.block(
            "picture.filters.fadeOut",
            format!("เข้าออกจอดำรวม {both:.1} วินาที ยาวกว่าไฟล์ใหม่ซึ่งยาว {secs:.1} วินาที"),
        );
    }
}

#[cfg(test)]
#[path = "problems_filters_tests.rs"]
mod tests;
