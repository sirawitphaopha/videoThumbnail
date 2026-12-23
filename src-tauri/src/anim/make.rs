//! ทำไฟล์หนึ่งไฟล์จากม้วนพัก ลดให้พอดีขนาดที่จำกัด แล้วตรวจไฟล์ที่ได้ก่อนบอกว่าเสร็จ (BUGS ข้อ 1113)
//! การลองบนจอกับการทำจริงใช้ตัวนี้ตัวเดียวกัน ค่าเดียวกันจึงได้ไฟล์เดียวกัน
use std::path::PathBuf;

use super::makers::{Dial, Maker};
use super::measure::{Found, measure};
use super::press::{Bench, press};
use super::roll::Roll;
use super::sizing::Size;
use super::spec::{AnimSpec, Kind};
use super::squeeze::{Fit, Room, squeeze};
use super::{Miss, comma, kb};
use crate::app::outfile::{TempFile, scopeguard};
use crate::vencode::Ctx;
use crate::vencode::scratch::Scratch;

/// ลดความกว้างได้ถึงเท่านี้ เล็กกว่านี้ดูไม่รู้เรื่อง · ตั้งไว้แคบกว่านี้อยู่แล้วไม่ลดอีก
const LEAST_WIDTH: u32 = 160;

pub struct Order<'a> {
    pub spec: &'a AnimSpec,
    pub roll: &'a Roll,
    /// ขนาดที่ห้ามเกิน ไบต์
    pub limit: Option<u64>,
    /// ไฟล์เต็มใหญ่กว่าไฟล์นี้กี่เท่า การลองบางส่วนบอกเลขเป็นของไฟล์เต็ม
    pub scale: f64,
}

/// ไฟล์ที่ตรวจผ่านแล้ว ยังอยู่ในโฟลเดอร์ชั่วคราว
pub struct Piece {
    pub file: PathBuf,
    pub bytes: u64,
    pub found: Found,
    pub notes: Vec<String>,
    /// ไม่ได้ย้ายออกถูกลบเอง รอบที่ไม่ได้ใช้จึงไม่กินที่
    _spare: TempFile,
}

pub fn make(order: &Order, cx: &Ctx, scratch: &Scratch, done: &dyn Fn(f64)) -> Result<Piece, Miss> {
    let Order { spec, roll, .. } = order;
    let maker = Maker::of(spec, cx.tools);
    let (level, least) = maker.levels(spec);
    let start = Dial {
        level,
        width: roll.size.w,
    };
    let mut turn = 0;
    let mut one = |dial: Dial| {
        let share = share_of(turn, order.limit.is_some());
        turn += 1;
        let piece = attempt(order, maker, dial, turn, cx, scratch, &|v| done(share(v)))?;
        Ok((piece.bytes, piece))
    };
    let Some(limit) = order.limit else {
        return one(start).map(|(_, piece)| piece);
    };
    let room = Room {
        start,
        least: Dial {
            level: least,
            width: start.width.min(LEAST_WIDTH),
        },
    };
    match squeeze(room, limit, &mut one)? {
        Fit::Made(dial, mut piece) => {
            piece
                .notes
                .extend(reduced(maker, start, dial, limit, order.scale));
            Ok(piece)
        }
        Fit::Never { dial, bytes } => Err(Miss::Broken(format!(
            "ทำให้เล็กกว่า {} ไม่ได้ เล็กสุดที่ทำได้ {} ที่ความกว้าง {} จุด {} {} เลือกช่วงให้สั้นลงหรือลดเฟรมเรตแล้วเล็กลงได้อีก",
            kb(whole(limit, order.scale)),
            kb(whole(bytes, order.scale)),
            dial.width,
            maker.level_name(),
            dial.level
        ))),
    }
}

fn whole(bytes: u64, scale: f64) -> u64 {
    (bytes as f64 * scale).round() as u64
}

/// ความคืบหน้าของรอบนี้ในทั้งงาน · จำกัดขนาดไม่รู้ว่าต้องลองกี่รอบ แต่ละรอบจึงได้ครึ่งหนึ่งของที่เหลือ
fn share_of(turn: i32, limited: bool) -> impl Fn(f64) -> f64 {
    let left = if limited { 0.5_f64.powi(turn) } else { 1.0 };
    let each = if limited { 0.5 } else { 1.0 };
    move |v| 1.0 - left + left * each * v
}

fn attempt(
    order: &Order,
    maker: Maker,
    dial: Dial,
    turn: i32,
    cx: &Ctx,
    scratch: &Scratch,
    done: &dyn Fn(f64),
) -> Result<Piece, Miss> {
    let Order { spec, roll, .. } = order;
    let file = scratch.file(&format!("partial-{turn}.{}", spec.kind.ext()))?;
    let spare = scopeguard(file.clone());
    let machines = maker.machines(spec, roll, dial, &file);
    let count = machines.len() as f64;
    let mut fed = 0;
    for (i, machine) in machines.iter().enumerate() {
        let bench = Bench {
            tools: cx.tools,
            cwd: scratch.cwd(),
            stop: cx.stop,
            done: &|v| done((i as f64 + v) / count),
        };
        fed = press(&bench, roll, spec.play, machine)?;
    }
    let found = measure(spec.kind, &file, cx.tools)?;
    let bytes = std::fs::metadata(&file)
        .map_err(|e| format!("อ่านไฟล์ที่ได้ไม่ได้ {e}"))?
        .len();
    let size = roll.size.at_width(dial.width, spec.kind);
    let notes = verify(spec.kind, &found, size, fed, roll.rate.fps())?;
    done(1.0);
    Ok(Piece {
        file,
        bytes,
        found,
        notes,
        _spare: spare,
    })
}

/// ไฟล์ที่ได้ต้องตรงกับที่ตั้ง ขนาดภาพ จำนวนเฟรม และความยาว · คืนเรื่องที่ควรบอกผู้ใช้
/// เครื่องมือรวมเฟรมที่เหมือนกันติดกันเป็นเฟรมเดียวที่แสดงนานขึ้น จำนวนเฟรมจึงน้อยลงได้ แต่ความยาวต้องเท่าเดิม
fn verify(
    kind: Kind,
    found: &Found,
    size: Size,
    fed: u64,
    fps: f64,
) -> Result<Vec<String>, String> {
    let wrong = |what: String| Err(format!("ไฟล์ {} ที่ได้ไม่ตรงกับที่ตั้ง {what}", kind.label()));
    if found.size != size {
        return wrong(format!(
            "ภาพ {} × {} ต้องเป็น {} × {}",
            found.size.w, found.size.h, size.w, size.h
        ));
    }
    // SVT-AV1 ไม่รวมเฟรมที่เหมือนกัน ได้ไม่ครบคือไฟล์ขาด
    if found.frames > fed || (kind == Kind::Avif && found.frames < fed) {
        return wrong(format!(
            "มี {} เฟรม ต้องเป็น {}",
            comma(found.frames),
            comma(fed)
        ));
    }
    if fed == 1 {
        return Ok(vec![]);
    }
    // WebP ที่ภาพแทบไม่ขยับถูกเก็บเป็นภาพนิ่งซึ่งไม่มีเวลา ชนิดอื่นยังจดเวลาไว้
    if kind == Kind::Webp && found.frames == 1 && found.seconds == 0.0 {
        return Ok(vec!["ภาพในช่วงนี้แทบไม่ขยับ ไฟล์ที่ได้จึงเป็นภาพนิ่ง".into()]);
    }
    let seconds = fed as f64 / fps;
    // เวลาในไฟล์ปัดเป็นหนึ่งในร้อยวินาทีหรือมิลลิวินาที เฟรมสุดท้ายจึงคลาดได้ไม่เกินหนึ่งเฟรม
    if (found.seconds - seconds).abs() > 1.0 / fps + 0.02 {
        return wrong(format!("ยาว {:.2} วินาที ต้องเป็น {seconds:.2}", found.seconds));
    }
    Ok(if found.frames < fed {
        vec![format!(
            "เฟรมที่เหมือนกันติดกันถูกรวมเป็นเฟรมเดียว เหลือ {} จาก {} เฟรม ความยาวเท่าเดิม",
            comma(found.frames),
            comma(fed)
        )]
    } else {
        vec![]
    })
}

/// บอกว่าลดอะไรไปเท่าไหร่
fn reduced(maker: Maker, from: Dial, to: Dial, limit: u64, scale: f64) -> Option<String> {
    let mut cut = vec![];
    if to.level < from.level {
        cut.push(format!(
            "ลด{}จาก {} เหลือ {}",
            maker.level_name(),
            from.level,
            to.level
        ));
    }
    if to.width < from.width {
        cut.push(format!(
            "ลดความกว้างจาก {} เหลือ {} จุด",
            comma(from.width.into()),
            comma(to.width.into())
        ));
    }
    let limit = kb(whole(limit, scale));
    (!cut.is_empty()).then(|| format!("{} ให้ไฟล์ไม่เกิน {limit}", cut.join(" และ")))
}

/// เรื่องที่รู้ตั้งแต่ก่อนทำ ค่าที่ตั้งไว้ทำตามตรง ๆ ไม่ได้
pub fn remarks(spec: &AnimSpec, size: Size, cx: &Ctx) -> Vec<String> {
    let mut notes = vec![];
    if size.w < spec.width {
        let why = if spec.width - size.w == 1 && spec.kind.needs_even() {
            format!("{} ต้องใช้ความกว้างเป็นเลขคู่", spec.kind.label())
        } else {
            "ภาพต้นฉบับหลังปรับแล้วกว้างเท่านี้".into()
        };
        notes.push(format!("ภาพกว้าง {} จุด {why}", comma(size.w.into())));
    }
    let asked = spec.kind == Kind::Gif && !super::makers::wants_palette(spec);
    if asked && Maker::of(spec, cx.tools) == Maker::Palette {
        notes.push("ไม่พบ gifski ในโปรแกรม จึงทำด้วย ffmpeg แทน".into());
    }
    notes
}

#[cfg(test)]
#[path = "make_part_tests.rs"]
mod tests;
