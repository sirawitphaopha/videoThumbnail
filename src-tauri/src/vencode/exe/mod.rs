//! ตัวเข้ารหัสต้นฉบับที่ผู้ใช้เพิ่มเอง x264 x265 SvtAv1EncApp aomenc rav1e ใช้แทนตัวที่อยู่ใน ffmpeg (BUGS ข้อ 1154 · แผน encode ชั้น 3.2 · รายงานข้อ 10.8 10.13)
//! ffmpeg ถอดกับกรองภาพแล้วส่งผ่านท่อ ตัวเข้ารหัสเขียนไฟล์ดิบ แล้วห่อกลับเป็นกล่องเดียวกับที่ ffmpeg จะเขียน ขั้นรวมเสียงกับตรวจผลจึงไม่รู้ว่าใช้ตัวไหน
//! 🔴 ท่อส่งแต่จุดภาพ ของที่หายระหว่างทางต้องใส่คืนเองทุกอย่าง ป้ายสี ข้อมูลจอ HDR10 (colors.rs) เวลาของเฟรม สัดส่วนจุดภาพ (wrap.rs) เฟรมเรต ชนิดสี (feed.rs)
//! 🔴 ไฟล์ exe รันเฉพาะเมื่อผู้ใช้กดเพิ่มหรือเลือกใช้เอง ไฟล์ที่เปลี่ยนไปหลังลองผ่านไม่รัน และไม่สลับไปใช้ตัวอื่นแทนเงียบ ๆ
//!
//! tongue.rs ตารางว่าแต่ละตัวเรียกค่าว่าอะไร ที่เดียวของทั้งโปรแกรม · params.rs ค่าละเอียด · feed.rs คำสั่งของ ffmpeg encode.rs คำสั่งของ exe
//! stage.rs เดินหนึ่งรอบ · pipe.rs สองโปรแกรมต่อท่อกัน said.rs อ่านที่มันพิมพ์ · wrap.rs ห่อไฟล์ดิบ
//! probe.rs รู้ว่าไฟล์เป็นตัวไหนรุ่นไหน · trial.rs ลองก่อนรับ · list.rs รายชื่อ · check.rs ข้อที่ขัดกัน · cmds.rs คำสั่งของหน้าจอ
use crate::app::finish::Trouble;
use std::sync::Mutex;

use serde::{Deserialize, Serialize};

use super::Ctx;
use super::args::VideoJob;
use super::codecs::Codec;
use super::spec::VideoSpec;
use crate::app::finish::{ApplyProblem, cancelled, fail};
use crate::app::lock::LockExt;
use tongue::Tongue;

pub(super) mod check;
pub mod cmds;
mod colors;
mod encode;
mod feed;
mod list;
pub(super) mod params;
mod pipe;
mod probe;
mod said;
pub(super) mod stage;
mod tongue;
mod trial;
mod wrap;

pub(super) use list::stamp;

/// ตัวเข้ารหัสหนึ่งไฟล์ที่ลองผ่านแล้ว เก็บในค่าตั้ง encode.exes
#[derive(Clone, Debug, Default, Serialize, Deserialize, PartialEq)]
#[serde(default, rename_all = "camelCase")]
pub struct EncoderExe {
    /// ไม่ซ้ำ ไม่ใช้เลขเก่าซ้ำแม้เอาออกไปแล้ว เรื่องในคิวที่เลือกตัวเก่าไว้จะได้ไม่กลายเป็นอีกตัว
    pub id: String,
    /// x264 x265 svt-av1 aom rav1e
    pub codec: String,
    pub path: String,
    pub name: String,
    pub version: String,
    /// ตัวที่คนนอกแก้เพิ่ม
    #[serde(rename = "mod")]
    pub modded: bool,
    /// ค่าที่มีเพิ่มจากต้นฉบับ อ่านจาก help
    pub adds: Vec<String>,
    /// ค่าใน adds ที่เป็นสวิตช์ เขียนชื่อเปล่าไม่มีค่าตาม
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub switches: Vec<String>,
    pub bytes: u64,
    /// เวลาแก้ไฟล์ มิลลิวินาที
    pub modified: u64,
    /// เวลาที่ลองผ่าน มิลลิวินาที ว่างคือยังไม่ผ่าน
    pub tried: String,
}

/// ตัวเข้ารหัสที่งานเลือก กับวิธีพูดกับมัน
#[derive(Clone, Debug)]
pub struct Engine {
    pub exe: EncoderExe,
    tongue: &'static Tongue,
}

/// ตัวเข้ารหัสแต่ละตัวใช้ได้ไหมตอนนี้
#[derive(Clone, Copy, Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum State {
    /// ตัวที่แนบมากับโปรแกรม
    Bundled,
    Ready,
    /// ไฟล์หาย
    Gone,
    /// ขนาดหรือเวลาแก้ไฟล์ไม่ตรงกับตอนที่ลองผ่าน
    Changed,
}

impl EncoderExe {
    /// ชื่อกับรุ่น จดไว้กับไฟล์ที่แปลง
    pub fn title(&self) -> String {
        format!("{} {}", self.name, self.version)
    }

    /// ดูแค่ขนาดกับเวลาแก้ไฟล์ ไม่รัน · ใช้ไม่ได้มีเหตุผลเป็นประโยค
    pub fn state(&self) -> (State, String) {
        let name = &self.name;
        match list::stamp(self.path.as_ref()) {
            None => (
                State::Gone,
                format!(
                    "หาไฟล์ของ {name} ไม่เจอ {} ย้ายไฟล์กลับที่เดิม หรือเลือกตัวอื่น",
                    self.path
                ),
            ),
            Some(now) if now != (self.bytes, self.modified) => (
                State::Changed,
                format!("ไฟล์ของ {name} เปลี่ยนไปหลังลองครั้งก่อน ต้องลองใหม่ในหน้าตั้งค่าก่อนใช้"),
            ),
            Some(_) => (State::Ready, String::new()),
        }
    }

    /// เหตุที่ยังรันตัวนี้ไม่ได้
    pub fn trouble(&self) -> Option<String> {
        let (state, why) = self.state();
        (state != State::Ready).then_some(why)
    }

    pub fn adds(&self, name: &str) -> bool {
        self.adds.iter().any(|a| a == name)
    }
}

/// รายชื่อในค่าตั้งตอนนี้ · app/store.rs กับ app/boot.rs ส่งมาทุกครั้งที่ค่าตั้งเปลี่ยน ตัวสร้างคำสั่งไม่รู้จักที่เก็บค่าตั้ง
static KNOWN: Mutex<Vec<EncoderExe>> = Mutex::new(vec![]);

pub fn keep(list: &[EncoderExe]) {
    *KNOWN.lock_or_recover() = list.to_vec();
}

/// ตัวที่งานเลือก ไม่มีคือตัวที่แนบ · เลือกไว้แต่ใช้กับงานนี้ไม่ได้เป็นข้อผิดพลาด ห้ามถอยไปใช้ตัวที่แนบเอง
pub fn chosen(codec: &Codec, video: &VideoSpec) -> Result<Option<Engine>, String> {
    if video.exe.is_empty() || codec.is_copy() {
        return Ok(None);
    }
    let known = KNOWN.lock_or_recover();
    let exe = known
        .iter()
        .find(|e| e.id == video.exe)
        .ok_or("ตัวเข้ารหัสที่เลือกไว้ไม่อยู่ในรายชื่อแล้ว เลือกตัวอื่น หรือเพิ่มกลับในหน้าตั้งค่า")?;
    match tongue::of(codec.id) {
        Some(tongue) if exe.codec == codec.id => Ok(Some(Engine {
            exe: exe.clone(),
            tongue,
        })),
        _ => Err(format!("{} ใช้เข้ารหัสแบบ {} ไม่ได้", exe.name, codec.label)),
    }
}

/// ชนิดภาพนี้มีตัวต้นฉบับให้เพิ่มไหม · การ์ดจอกับ H.266 ไม่มี
pub fn offered(codec: &Codec) -> bool {
    tongue::of(codec.id).is_some()
}

/// ตัวในรายชื่อที่มีค่าชื่อนี้เพิ่มจากต้นฉบับ
pub fn owner(codec: &Codec, name: &str) -> Option<String> {
    let known = KNOWN.lock_or_recover();
    let mut same = known.iter().filter(|e| e.codec == codec.id);
    same.find(|e| e.adds(name)).map(|e| e.name.clone())
}

/// ก่อนเริ่มแปลง ไฟล์กับรุ่นต้องตรงกับที่ลองผ่าน · dll ข้างตัวเปลี่ยนได้โดยที่ไฟล์ exe เหมือนเดิมทุกไบต์
pub fn confirm(v: &VideoJob, cx: &Ctx, untouched: &str) -> Result<(), ApplyProblem> {
    let Some(Engine { exe, .. }) = &v.engine else {
        return Ok(());
    };
    let bad = |why: String| {
        let title = "ตัวเข้ารหัสที่เลือกใช้ไม่ได้";
        fail(Trouble::Settings, title, vec![why, untouched.into()])
    };
    if let Some(why) = exe.trouble() {
        return Err(bad(why));
    }
    match probe::version(exe.path.as_ref(), cx) {
        Ok((_, _, now)) if now == exe.version => Ok(()),
        Ok((_, _, now)) => Err(bad(format!(
            "{} เปลี่ยนเป็นรุ่น {now} จากที่ลองไว้ {} ลองใหม่ในหน้าตั้งค่าก่อนใช้",
            exe.name, exe.version
        ))),
        Err(probe::No::Why(why)) => Err(bad(why)),
        Err(probe::No::Stopped) => Err(cancelled(untouched, None)),
    }
}

#[cfg(test)]
mod broken_tests;
#[cfg(test)]
mod end_tests;
#[cfg(test)]
mod paste_tests;
#[cfg(test)]
mod rewrap_tests;
#[cfg(test)]
#[path = "testkit_tests.rs"]
pub(super) mod testkit;
#[cfg(test)]
pub(super) mod tests;
