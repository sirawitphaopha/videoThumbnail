//! ป้ายหนังสามมิติกับวิดีโอ 360 องศา เครื่องเล่นใช้ป้ายนี้รู้ว่าต้องแยกภาพสองตาหรือให้หันดูรอบตัว (BUGS ข้อ 1170 · รายงานข้อ 8.2.8)
//! ตามต้นฉบับเป็นค่าตั้งต้น ผู้ใช้ตั้งเองหรือเอาออกได้ · เปลี่ยนแค่ป้าย ไม่แตะภาพ
//! MKV ใส่ด้วย mkvmerge เก็บได้ครบ · MP4 กับ MOV เก็บลำดับตาขวาก่อนไม่ได้ · กล่องอื่นไม่มีที่จดที่เชื่อได้
use crate::app::finish::Trouble;
use serde::{Serialize, Serializer};
use serde_json::Value;

use super::dynamic::boxes::{Badge, Film};
use super::run::Work;
use super::video_stage::Picture;
use crate::app::finish::{ApplyProblem, fail};

/// ภาพสองตาวางยังไงในเฟรมเดียว
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Stereo {
    /// ซ้ายขวา ตาซ้ายก่อน
    Side,
    SideRight,
    /// บนล่าง ตาซ้ายอยู่บน
    Top,
    TopRight,
}

#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct View {
    pub stereo: Option<Stereo>,
    /// วิดีโอรอบตัวแบบ equirectangular กับมุมเริ่มต้น หัน เงย เอียง เป็นองศา
    pub around: Option<[f64; 3]>,
    /// มีป้ายแบบที่โปรแกรมไม่รู้จัก เช่นภาพลูกบาศก์ เก็บตามต้นฉบับได้อย่างเดียว
    pub other: bool,
}

/// ค่าในช่อง view ของงาน ว่างคือตามต้นฉบับ
const NAMES: [(&str, Option<Stereo>, bool); 8] = [
    ("none", None, false),
    ("sbs", Some(Stereo::Side), false),
    ("sbsr", Some(Stereo::SideRight), false),
    ("tab", Some(Stereo::Top), false),
    ("tabr", Some(Stereo::TopRight), false),
    ("360", None, true),
    ("360sbs", Some(Stereo::Side), true),
    ("360tab", Some(Stereo::Top), true),
];

impl View {
    pub fn is_empty(self) -> bool {
        self == Self::default()
    }

    /// ป้ายที่ผู้ใช้ตั้งเอง · ไม่รู้จักคือตามต้นฉบับ
    pub fn named(name: &str) -> Option<Self> {
        let (_, stereo, around) = NAMES.into_iter().find(|(n, ..)| *n == name)?;
        Some(Self {
            stereo,
            around: around.then_some([0.0; 3]),
            other: false,
        })
    }

    /// ชื่อที่หน้าจอใช้ ว่างคือไม่มีป้าย
    pub fn name(self) -> &'static str {
        if self.other {
            return "other";
        }
        NAMES
            .into_iter()
            .skip(1)
            .find(|(_, stereo, around)| *stereo == self.stereo && *around == self.around.is_some())
            .map_or(if self.is_empty() { "" } else { "other" }, |(n, ..)| n)
    }

    /// อ่านจากข้อมูลของแทร็กภาพที่ ffprobe บอก
    pub fn read(side: &[Value]) -> Self {
        let mut view = Self::default();
        for s in side {
            match s["side_data_type"].as_str().unwrap_or("") {
                "Stereo 3D" => {
                    let right = s["inverted"].as_i64() == Some(1);
                    view.stereo = match (s["type"].as_str().unwrap_or(""), right) {
                        ("side by side", false) => Some(Stereo::Side),
                        ("side by side", true) => Some(Stereo::SideRight),
                        ("top and bottom", false) => Some(Stereo::Top),
                        ("top and bottom", true) => Some(Stereo::TopRight),
                        ("2D" | "", _) => None,
                        _ => {
                            view.other = true;
                            None
                        }
                    };
                }
                "Spherical Mapping" if s["projection"] == "equirectangular" => {
                    let turn = |key: &str| s[key].as_f64().unwrap_or(0.0);
                    view.around = Some([turn("yaw"), turn("pitch"), turn("roll")]);
                }
                "Spherical Mapping" => view.other = true,
                _ => {}
            }
        }
        view
    }

    fn mkv_args(self) -> Vec<String> {
        let stereo = match self.stereo {
            None => "mono",
            Some(Stereo::Side) => "side_by_side_left_first",
            Some(Stereo::SideRight) => "side_by_side_right_first",
            Some(Stereo::Top) => "top_bottom_left_first",
            Some(Stereo::TopRight) => "top_bottom_right_first",
        };
        let mut args = vec!["--stereo-mode".into(), format!("0:{stereo}")];
        let kind = u8::from(self.around.is_some());
        args.extend(["--projection-type".into(), format!("0:{kind}")]);
        if let Some(turns) = self.around {
            for (key, turn) in ["yaw", "pitch", "roll"].into_iter().zip(turns) {
                args.extend([format!("--projection-pose-{key}"), format!("0:{turn}")]);
            }
        }
        args
    }

    /// มุมเริ่มต้นเดียวกัน · แต่ละกล่องปัดทศนิยมไม่เท่ากัน
    fn faces(self, other: Self) -> bool {
        let turns = self.around.into_iter().flatten();
        let mut pairs = turns.zip(other.around.into_iter().flatten());
        pairs.all(|(a, b)| (a - b).abs() < 0.01)
    }

    /// MP4 จดได้เฉพาะตาซ้ายก่อน
    pub fn fits_mp4(self) -> bool {
        !matches!(self.stereo, Some(Stereo::SideRight | Stereo::TopRight))
    }

    /// กล่อง st3d กับ sv3d ที่เติมในรายละเอียดของแทร็ก MP4
    pub fn mp4_boxes(self) -> Vec<u8> {
        let mut out = vec![];
        let layout = match self.stereo {
            Some(Stereo::Top) => 1,
            Some(Stereo::Side) => 2,
            _ => 0,
        };
        if layout > 0 {
            out.extend(boxed(*b"st3d", &[0, 0, 0, 0, layout]));
        }
        if let Some(turns) = self.around {
            // มุมเป็นทศนิยมแบบ 16.16
            let turns = turns.map(|t| ((t * 65536.0).round() as i32).to_be_bytes());
            let pose = [&[0; 4], turns.concat().as_slice()].concat();
            let whole = boxed(*b"equi", &[0; 20]);
            let proj = [boxed(*b"prhd", &pose), whole].concat();
            let parts = [boxed(*b"svhd", &[0; 5]), boxed(*b"proj", &proj)].concat();
            out.extend(boxed(*b"sv3d", &parts));
        }
        out
    }
}

/// หน้าจอใช้แค่ชื่อ
impl Serialize for View {
    fn serialize<S: Serializer>(&self, to: S) -> Result<S::Ok, S::Error> {
        to.serialize_str(self.name())
    }
}

/// กล่องไฟล์ที่จดป้ายได้
pub fn has_room(container: &str) -> bool {
    matches!(container, "mkv" | "mp4" | "mov")
}

/// ป้ายที่ไฟล์ใหม่จะมี
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Label {
    pub view: View,
    /// ต้องเขียนเอง ไม่ใช่ปล่อยให้ติดไปกับภาพ · เขียนทุกครั้งที่ต้นฉบับหรือไฟล์ใหม่มีป้าย ตัวเข้ารหัสบางตัวทำป้ายหายระหว่างทาง
    writes: bool,
    mp4: bool,
}

impl Label {
    pub fn of(set: &str, src: View, container: &str) -> Self {
        let own = View::named(set);
        let mp4 = matches!(container, "mp4" | "mov");
        let mut view = own.unwrap_or(src);
        if mp4 && !view.fits_mp4() {
            view.stereo = None;
        }
        if !has_room(container) {
            view = View::default();
        }
        // ป้ายที่ไม่รู้จักเขียนเองไม่ได้ ปล่อยให้ติดไปกับภาพ
        let known = !view.other;
        Self {
            view,
            writes: known && has_room(container) && !(view.is_empty() && src.is_empty()),
            mp4,
        }
    }

    pub fn any(self) -> bool {
        !self.view.is_empty()
    }

    /// เขียนป้ายที่กล่องเอง ป้ายที่ติดมากับภาพใช้ไม่ได้แล้ว
    pub fn replaces(self) -> bool {
        self.writes
    }

    /// ต้องเปลี่ยนป้ายในไฟล์พัก MP4
    pub fn pins(self) -> bool {
        self.writes && self.mp4
    }

    /// คำสั่งของ mkvmerge สำหรับแทร็กภาพ เขียนทั้งสองป้ายเสมอ ป้ายเดิมที่ติดมากับไฟล์พักจึงไม่ค้าง
    pub fn mkv_args(self) -> Vec<String> {
        if self.writes && !self.mp4 {
            self.view.mkv_args()
        } else {
            vec![]
        }
    }

    /// ป้ายที่ไม่ได้ติดไปจริง
    pub fn missing(self, made: View) -> Option<&'static str> {
        let want = self.view;
        if want.stereo != made.stereo || want.around.is_some() != made.around.is_some() {
            Some("ป้ายสามมิติหรือ 360 องศาไม่ติดไปไฟล์ใหม่ เครื่องเล่นจะเห็นเป็นภาพธรรมดา")
        } else if !want.faces(made) {
            Some("มุมเริ่มต้นของวิดีโอ 360 องศาไม่ติดไป ไฟล์ใหม่เริ่มที่ด้านหน้า · MKV เก็บมุมได้")
        } else {
            None
        }
    }
}

/// เปลี่ยนป้ายในไฟล์พัก MP4 ก่อนรวมไฟล์ เนื้อของทุกเฟรมคงเดิม
pub fn pin(w: &Work, picture: Picture) -> Result<Picture, ApplyProblem> {
    if !w.video.view.pins() {
        return Ok(picture);
    }
    let bad = |e: String| {
        let title = "ใส่ป้ายสามมิติหรือ 360 องศาไม่สำเร็จ";
        fail(Trouble::Tool, title, vec![e, w.untouched.into()])
    };
    let to = w.scratch.file("partial-view.mp4").map_err(bad)?;
    let badge = Badge {
        boxes: &w.video.view.view.mp4_boxes(),
        instead: &[*b"st3d", *b"sv3d"],
    };
    let same = &mut |_: usize, old: &[u8]| Ok(old.to_vec());
    let made = Film::open(&picture.path)
        .and_then(|film| film.rewrite(&to, Some(&badge), same, &mut |_| !(w.cx.stop)()));
    if !made.map_err(bad)? {
        return Err(w.stopped());
    }
    let _ = std::fs::remove_file(&picture.path);
    Ok(Picture {
        path: to,
        ..picture
    })
}

fn boxed(name: [u8; 4], body: &[u8]) -> Vec<u8> {
    let size = (body.len() as u32 + 8).to_be_bytes();
    [&size, &name, body].concat()
}

#[cfg(test)]
#[path = "view_tests.rs"]
mod tests;
