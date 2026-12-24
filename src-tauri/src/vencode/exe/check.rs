//! ข้อที่ขัดกันก่อนเริ่มของเรื่องที่เลือก exe (BUGS ข้อ 1154) · ค่าละเอียดไล่ใน problems_params.rs ที่เดียวกับตัวที่แนบ
use std::path::Path;

use super::super::codecs::Codec;
use super::super::fields::InUse;
use super::super::problems::Found;
use super::super::spec::EncodeJob;
use super::super::{args::VideoJob, fields};
use super::tongue::Keys;
use super::{Engine, chosen, params};

/// ตัวที่เลือกใช้ได้ไหม · ใช้ไม่ได้ได้ None พร้อมเหตุผลแล้ว ข้ออื่นไม่ต้องไล่ต่อ
pub fn check_exe(f: &mut Found, job: &EncodeJob, codec: &Codec) -> bool {
    match chosen(codec, &job.spec.video) {
        Err(why) => f.block("video.exe", why),
        Ok(Some(e)) => match e.exe.trouble() {
            Some(why) => f.block("video.exe", why),
            None => return true,
        },
        Ok(None) => return true,
    }
    false
}

/// เฟรมหลักตรงต้นบท ทำได้ไหมกับตัวนี้
pub fn check_keys(f: &mut Found, v: &VideoJob) {
    const FIELD: &str = "video.keysAtChapters";
    let Some(e) = &v.engine else { return };
    if !v.spec.video.keys_at_chapters {
        return;
    }
    let name = &e.exe.name;
    if e.tongue.keys == Keys::No {
        f.block(FIELD, format!("{name} บังคับเฟรมหลักตรงต้นบทไม่ได้ ใช้ตัวที่แนบแทน"));
    } else if v.key_frames().is_none() {
        f.block(
            FIELD,
            format!("{name} ต้องรู้เลขเฟรมของต้นบทล่วงหน้า ซึ่งเรื่องนี้เฟรมเรตไม่คงที่ ใช้ตัวที่แนบแทน"),
        );
    } else if v.spec.video.params.contains_key("qpfile") {
        f.block(
            "params.qpfile",
            "qpfile ใช้พร้อมกับเฟรมหลักตรงต้นบทไม่ได้ เพราะใช้ช่องเดียวกัน",
        );
    }
}

/// ค่าที่ตัวนี้รับชื่อได้ แต่ทำตามที่ขอไม่ได้ · บอกก่อนเริ่ม ไม่ปล่อยให้หายเงียบ
pub fn refuses(e: &Engine, now: Option<&InUse>, name: &str, value: &str) -> Option<String> {
    let usual = now.and_then(|n| n.usual(name));
    if params::dropped(e, name, value, usual) {
        return Some(format!(
            "เป็น {value} ไม่ได้กับ {} ซึ่งไม่มีคำสั่งแบบนั้น คืนค่านี้ หรือใช้ตัวที่แนบ",
            e.exe.name
        ));
    }
    // สองตัวนี้เปิดไฟล์ด้วยชื่อแบบเก่าของ Windows (ลองแล้วกับที่อยู่ภาษาญี่ปุ่น)
    let file = fields::of(&e.exe.codec)
        .and_then(|f| f.exact(name))
        .is_some_and(|f| f.kind == fields::Kind::File);
    let old = matches!(e.exe.codec.as_str(), "svt-av1" | "aom");
    (file && old && !value.is_ascii() && Path::new(value.trim()).is_file()).then(|| {
        format!(
            "{} เปิดไฟล์ที่ที่อยู่มีภาษาอื่นนอกจากอังกฤษไม่ได้ ย้ายไปโฟลเดอร์ชื่ออังกฤษก่อน",
            e.exe.name
        )
    })
}

#[cfg(test)]
#[path = "check_tests.rs"]
mod tests;
