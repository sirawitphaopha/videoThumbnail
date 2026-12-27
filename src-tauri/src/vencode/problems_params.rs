//! ค่าละเอียดของตัวเข้ารหัสที่ใช้ไม่ได้ ผิดช่วง ชนกัน หรือตั้งแล้วไม่มีผล (BUGS ข้อ 1075 · รายงานข้อ 10.3 15.3.3 15.3.4)
//! กติกาทั้งหมดอยู่ในข้อมูลช่อง (fields.rs) ที่นี่แค่เทียบ · field เขียน params.<ชื่อ> ชี้แถวในหน้าต่างตั้งค่าละเอียด
use super::codecs::Codec;
use super::exe::{self, Engine};
use super::fields::{InUse, Kind, Usable};
use super::problems::Found;
use super::spec::{EncodeJob, Problem};
use super::zones::has_zones;
use super::{codecs, params, parse, side_files};
use crate::vencode::choice::RateMode;
use crate::vencode::codecs::Lossless;

/// ค่าหนึ่งตัวมีปัญหา
enum Trouble {
    /// เริ่มไม่ได้
    Wrong(String),
    /// ตั้งแล้วไม่มีผล
    Idle(String),
}

pub(super) fn check_params(f: &mut Found, job: &EncodeJob, codec: &Codec) {
    let set = &job.spec.video;
    let now = InUse::of(codec, set);
    // เลือกตัวที่ใช้ไม่ได้ check_exe บอกไปแล้ว
    let engine = exe::chosen(codec, set).ok().flatten();
    for (name, value) in &set.params {
        let field = format!("params.{name}");
        match trouble(codec, engine.as_ref(), now.as_ref(), (name, value)) {
            Some(Trouble::Wrong(why)) => f.block(&field, format!("{name} {why}")),
            Some(Trouble::Idle(why)) => f.tell(&field, format!("{name} {why}")),
            None => {}
        }
    }
    if let Some(movie) = side_files::movie_in(set) {
        let why = format!("{movie} เป็นไฟล์หนังหรือไฟล์เสียง ตัวเข้ารหัสอาจเขียนทับ เอาออกก่อน");
        f.block("video.extra", why);
    }
    match &engine {
        Some(engine) => {
            if let Err(why) = exe::params::extra(engine, &set.extra) {
                f.block("video.extra", why);
            }
        }
        None => check_extra(f, job, codec, now.as_ref()),
    }
}

fn trouble(
    codec: &Codec,
    engine: Option<&Engine>,
    now: Option<&InUse>,
    (name, value): (&str, &str),
) -> Option<Trouble> {
    let banned = |why: &str| Some(Trouble::Wrong(format!("ใช้ไม่ได้ {why}")));
    let field = now.and_then(|n| n.field(name));
    if let Some(engine) = engine {
        // ตัวต้นฉบับรับค่าได้มากกว่าตัวที่แนบ เหตุที่ ffmpeg ส่งไม่ได้จึงไม่เกี่ยว
        if let Some(why) = exe::params::why_not(engine, name) {
            let owner = exe::owner(codec, name);
            return banned(&owner.map_or(why, |o| format!("มีเฉพาะใน {o}")));
        }
        if let Some(why) = exe::check::refuses(engine, now, name, value) {
            return Some(Trouble::Wrong(why));
        }
    } else if let Some(field) = field.filter(|f| f.usable != Usable::Yes) {
        // เหตุในข้อมูลช่องเขียนให้คนอ่าน บอกก่อนเหตุทางเทคนิคของการส่งค่า
        return if field.needs_exe() && exe::offered(codec) {
            Some(Trouble::Wrong("ใช้ไม่ได้กับตัวที่แนบ ต้องใช้ตัวต้นฉบับ".into()))
        } else {
            banned(&field.why)
        };
    } else if let Some(owner) = exe::owner(codec, name) {
        return banned(&format!("มีเฉพาะใน {owner}"));
    } else if let Some(why) = params::why_not(codec, name) {
        return banned(&why);
    }
    let (now, field) = (now?, field?);
    if !field.bind.is_empty() {
        return banned("โปรแกรมตั้งให้เองจากช่องอื่น");
    }
    if let Some(why) = field.bad(value) {
        return Some(Trouble::Wrong(why));
    }
    if field.kind == Kind::File
        && !field.is_word(value)
        && let Some(why) = side_files::trouble(field, value)
    {
        return Some(Trouble::Wrong(why));
    }
    if let Some(limit) = field.limit.as_ref().filter(|l| l.value == value)
        && now.number(&limit.name).is_some_and(|n| n > limit.max)
    {
        let (other, max) = (&limit.name, limit.max);
        return Some(Trouble::Wrong(format!(
            "เป็น {value} ได้เมื่อ {other} ไม่เกิน {max}"
        )));
    }
    let parent = now.off_because(field)?;
    Some(Trouble::Idle(format!("ไม่มีผล เพราะ {parent} ปิดอยู่")))
}

/// ช่องพิมพ์ค่าเพิ่มเอง · ค่าที่ห้ามใช้ต้องหลุดมาทางนี้ไม่ได้ด้วย
fn check_extra(f: &mut Found, job: &EncodeJob, codec: &Codec, now: Option<&InUse>) {
    const FIELD: &str = "video.extra";
    let set = &job.spec.video;
    let words = match params::split_extra(&set.extra) {
        Ok(words) => words,
        Err(e) => return f.block(FIELD, e),
    };
    for pair in words.windows(2) {
        let [option, value] = pair else { continue };
        // ตัวเลือกของ ffmpeg เจาะจงสตรีมได้ เช่น -x265-params:v
        let Some(name) = option.strip_prefix('-').and_then(|o| o.split(':').next()) else {
            continue;
        };
        let own = codec.params_flag.and_then(|flag| flag.strip_prefix('-'));
        let joined = own == Some(name) || (name == "x264opts" && codec.id == "x264");
        // ตัวที่ไม่มีช่องรวม ชื่อค่าคือชื่อตัวเลือกของ ffmpeg ตรง ๆ
        let names = if joined {
            parse::joined_items(value)
                .into_iter()
                .map(|(name, _)| name)
                .collect()
        } else if own.is_none() {
            vec![name.to_string()]
        } else {
            vec![]
        };
        for name in names {
            if let Some(why) = forbidden(now, joined, &name) {
                f.block(FIELD, format!("{name} {why}"));
            }
        }
        // ffmpeg ใช้ช่องรวมตัวหลังตัวเดียว ค่าที่ตั้งไว้ทั้งหมดจะหายโดยไม่มีอะไรล้ม
        if own == Some(name) && fills_joined(job, codec) {
            f.block(
                FIELD,
                format!("{option} ที่พิมพ์เองจะทับค่าที่ตั้งไว้ในช่องอื่นทั้งหมด ตั้งในช่องของค่านั้น หรือใช้ปุ่มวางคำสั่งแทน"),
            );
        }
    }
}

/// ค่าที่ห้ามใช้หรือโปรแกรมจัดการเอง · x264 กับ x265 รับขีดล่างแทนขีดกลางด้วย
fn forbidden(now: Option<&InUse>, joined: bool, name: &str) -> Option<String> {
    let now = now?;
    let field = now
        .field(name)
        .or_else(|| now.field(&name.replace('_', "-")))?;
    match field.usable {
        Usable::Yes if field.writes => Some(side_files::WRITES_WHY.into()),
        Usable::Yes if joined && !field.bind.is_empty() => Some("โปรแกรมตั้งให้เองจากช่องอื่น".into()),
        Usable::Yes => None,
        _ => Some(format!("ใช้ไม่ได้ {}", field.why)),
    }
}

/// คำสั่งของงานนี้มีช่องรวมของตัวเข้ารหัสอยู่แล้ว
fn fills_joined(job: &EncodeJob, codec: &Codec) -> bool {
    let set = &job.spec.video;
    let exact = set.rate.mode == RateMode::Lossless && codec.ways.lossless == Lossless::Joined;
    exact
        || (!job.zones.is_empty() && has_zones(codec))
        || set.params.keys().any(|name| params::is_joined(codec, name))
}

/// การ์ด AMD ที่เปิด preanalysis ทำสองงานพร้อมกันแล้วค้างไม่ออก คิวจึงทำทีละเรื่อง บอกให้รู้ว่าทำไมไม่พร้อมกันตามที่ตั้ง
pub(super) fn crowded(job: &EncodeJob, jobs: u8) -> Option<Problem> {
    let set = &job.spec.video;
    let codec = codecs::find(&set.encoder).filter(|c| c.hardware == "AMD")?;
    let ahead = InUse::of(codec, set)?.get("preanalysis") == "1";
    (ahead && jobs > 1).then(|| Problem {
        field: "params.preanalysis".into(),
        block: false,
        text: format!(
            "ตั้งทำพร้อมกันไว้ {jobs} เรื่อง แต่การ์ดจอ {} ที่เปิด preanalysis ทำสองเรื่องพร้อมกันแล้วค้าง เรื่องที่ใช้การ์ดนี้จะทำทีละเรื่อง",
            codec.hardware
        ),
    })
}

#[cfg(test)]
#[path = "problems_params_tests.rs"]
mod tests;
