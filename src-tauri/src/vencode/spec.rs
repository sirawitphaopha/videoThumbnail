//! ค่าที่ตั้งของงาน encode (BUGS ข้อ 1068) · ชุดตั้งต้นหนึ่งชุดคือ EncodeSpec หนึ่งก้อน
//! หน้าจอ ไฟล์ชุดของผู้ใช้ คิว ข้อมูลการเข้ารหัส และตัวสร้างคำสั่ง ใช้ก้อนเดียวกันทั้งหมด · ชนิดฝั่งหน้าจออยู่ src/lib/api/vencode.ts ต้องตรงกันทุกช่อง
//! ช่องว่างหรือ 0 แปลว่าเท่าต้นฉบับหรือค่าตั้งต้นของตัวเข้ารหัส · ช่องใหม่มีค่าตั้งต้นเสมอ ไฟล์รุ่นเก่าเปิดได้
use std::collections::BTreeMap;
use std::path::Path;

use serde::{Deserialize, Serialize};

pub use super::choice::{Hdr, RateMode, SoundMode, ZoneMode};
pub use super::picture::{Borders, Burn, PictureSpec};
use super::proof;
use super::segment::SegmentRule;
use super::target::AimedCrf;
use crate::compare::score::ScoreKind;
use crate::scene::SceneJob;

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(default, rename_all = "camelCase")]
pub struct EncodeSpec {
    /// mkv mp4 mov webm ts m2ts avi mxf · raw = วิดีโอล้วน นามสกุลตามชนิดภาพ มีแค่วิดีโอ (รายงานข้อ 18.5.4)
    pub container: String,
    pub video: VideoSpec,
    pub picture: PictureSpec,
    /// กฎเสียงของชุด ใช้กับทุกแทร็กที่งานไม่ได้ตั้งเอง
    pub audio: AudioRule,
    pub subs: bool,
    pub chapters: bool,
    /// ฟอนต์กับไฟล์แนบอื่น
    pub fonts: bool,
    pub cover: bool,
    /// แบ่งไฟล์ที่ได้ไม่ให้เกินไฟล์ละกี่ MB (1 MB = 1,000,000 ไบต์) · 0 คือไฟล์เดียว · MKV เท่านั้น (split.rs)
    pub split_mb: u32,
}

impl Default for EncodeSpec {
    fn default() -> Self {
        Self {
            container: "mkv".into(),
            video: VideoSpec::default(),
            picture: PictureSpec::default(),
            audio: AudioRule::default(),
            subs: true,
            chapters: true,
            fonts: true,
            cover: true,
            split_mb: 0,
        }
    }
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(default, rename_all = "camelCase")]
pub struct VideoSpec {
    /// รหัสตัวเข้ารหัสในตาราง codecs.rs เช่น x264 x265 svt-av1 ffv1 hevc_nvenc · copy = ไม่เข้ารหัสใหม่
    pub encoder: String,
    pub rate: Rate,
    /// 0 = เท่าต้นฉบับ · 8 10 12
    pub bits: u8,
    /// ว่าง = เท่าต้นฉบับ · 420 422 444
    pub chroma: String,
    /// ค่าของตัวเข้ารหัสทีละตัว ชื่อตาม docs/research/encode/data รวม preset tune profile level · มีเฉพาะที่ต่างจากค่าตั้งต้น
    pub params: BTreeMap<String, String>,
    /// ค่าที่พิมพ์เพิ่มเอง ต่อท้ายคำสั่งของ ffmpeg
    pub extra: String,
    /// keep คงสีเดิม · sdr แปลงเป็นภาพธรรมดา (ข้อ 18.6.1)
    pub hdr: Hdr,
    /// บังคับเฟรมหลักตรงต้นบททุกบท (ข้อ 8.1.9)
    pub keys_at_chapters: bool,
    /// แก้ป้ายสีอย่างเดียว ไม่แปลงภาพ ช่องว่างคือตามต้นฉบับ (ข้อ 7.5.5)
    pub color: ColorTag,
    /// เลขของตัวเข้ารหัสต้นฉบับที่ผู้ใช้เพิ่มเอง (exe/) · ว่างคือตัวที่แนบใน ffmpeg
    pub exe: String,
    /// เครื่องเล่นปลายทางใน devices.json ใช้เตือนอย่างเดียว ไม่เปลี่ยนคำสั่ง · ว่างคือไม่เจาะจง (ข้อ 15.1.2)
    pub device: String,
}

impl VideoSpec {
    /// รูปแบบจุดภาพมาจากช่องไหนบนจอ · ตั้งแค่สีไม่ได้ตั้งบิต คือช่องสี
    pub fn format_field(&self) -> &'static str {
        if self.bits == 0 && !self.chroma.is_empty() {
            "chroma"
        } else {
            "bits"
        }
    }
}

impl Default for VideoSpec {
    fn default() -> Self {
        Self {
            encoder: "x265".into(),
            rate: Rate::default(),
            bits: 0,
            chroma: String::new(),
            params: BTreeMap::new(),
            extra: String::new(),
            hdr: Hdr::Keep,
            keys_at_chapters: false,
            color: ColorTag::default(),
            exe: String::new(),
            device: String::new(),
        }
    }
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(default, rename_all = "camelCase")]
pub struct Rate {
    /// crf ล็อกคุณภาพ · score ตั้งคะแนนแล้วหา crf ให้ · bitrate · size ตั้งขนาดไฟล์ปลายทาง · lossless · fixed ชนิดที่ขนาดมากับ profile เช่น ProRes
    pub mode: RateMode,
    /// crf ของซีพียู · cq หรือ qp ของการ์ดจอ · โหมด score คือเลขที่หาได้ครั้งล่าสุด
    pub crf: f64,
    /// คะแนนที่ตั้ง ใช้เฉพาะโหมด score
    #[serde(skip_serializing_if = "Option::is_none")]
    pub score: Option<ScoreAim>,
    pub kbps: u32,
    /// 1 ถึง 3 ใช้กับ bitrate และ size
    pub passes: u8,
    /// MB ของทั้งไฟล์ รวมเสียงกับซับ (1 MB = 1,000,000 ไบต์ ตามที่เว็บปลายทางนับ)
    pub size_mb: f64,
    /// เพดานบิตเรตกับ buffer (VBV) 0 = ไม่ตั้ง
    pub max_kbps: u32,
    pub buf_kbps: u32,
}

impl Default for Rate {
    fn default() -> Self {
        Self {
            mode: RateMode::Crf,
            crf: 20.0,
            score: None,
            kbps: 0,
            passes: 2,
            size_mb: 0.0,
            max_kbps: 0,
            buf_kbps: 0,
        }
    }
}

impl Rate {
    /// วิธีที่ตัวเข้ารหัสได้รับ · ตั้งคะแนนคือ crf ที่โปรแกรมหาให้ ตัวสร้างคำสั่งจึงไม่ต้องรู้จักอีกวิธี
    pub fn by(&self) -> RateMode {
        match &self.mode {
            RateMode::Score => RateMode::Crf,
            mode => mode.clone(),
        }
    }

    /// คะแนนที่ต้องหา crf ให้ · ไม่ได้ใช้วิธีนี้คือ None แม้เคยตั้งไว้
    pub fn aim(&self) -> Option<ScoreAim> {
        self.score.filter(|_| self.mode == RateMode::Score)
    }
}

/// คะแนนที่อยากได้ (แผน encode ชั้น 4.3)
#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct ScoreAim {
    pub kind: ScoreKind,
    pub value: f64,
}

impl Default for ScoreAim {
    fn default() -> Self {
        Self {
            kind: ScoreKind::Ssimulacra2,
            value: 85.0,
        }
    }
}

#[derive(Clone, Debug, Default, Serialize, Deserialize, PartialEq)]
#[serde(default, rename_all = "camelCase")]
pub struct ColorTag {
    /// ชื่อแบบ ffmpeg เช่น bt709 bt2020 smpte2084 bt2020nc tv
    pub primaries: String,
    pub transfer: String,
    pub matrix: String,
    pub range: String,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(default, rename_all = "camelCase")]
pub struct AudioRule {
    /// copy คัดลอก · convert แปลง · none ไม่เอาเสียง
    pub mode: SoundMode,
    /// แปลงแล้วเก็บแทร็กเดิมไว้ด้วย ต่อท้ายแทร็กที่แปลง
    pub also_copy: bool,
    /// ค่าแปลงเสียงก้อนเดียวกับหน้าเสียงและซับ
    pub spec: crate::audio::encode::EncodeSpec,
}

impl Default for AudioRule {
    fn default() -> Self {
        Self {
            mode: SoundMode::Copy,
            also_copy: false,
            spec: crate::audio::encode::EncodeSpec::default(),
        }
    }
}

/// แทร็กที่เลือกของงานหนึ่ง · stream คือเลขสตรีมของ ffprobe ในไฟล์ต้นทาง
#[derive(Clone, Debug, Default, Serialize, Deserialize, PartialEq)]
#[serde(default, rename_all = "camelCase")]
pub struct TrackPick {
    pub stream: u64,
    pub keep: bool,
    /// เสียงเท่านั้น ไม่มี = ตามกฎของชุด
    pub audio: Option<AudioRule>,
    /// เลื่อนเวลาของแทร็กนี้ มิลลิวินาที บวกคือช้าลง
    #[serde(skip_serializing_if = "is_zero")]
    pub delay: i32,
    /// ซับเท่านั้น ป้าย forced ที่ตั้งเอง ไม่มี = ตามต้นฉบับ
    #[serde(skip_serializing_if = "Option::is_none")]
    pub forced: Option<bool>,
}

fn is_zero(delay: &i32) -> bool {
    *delay == 0
}

impl TrackPick {
    /// เลื่อนได้ไม่เกินสิบนาที ค่าที่เกินมาจากไฟล์ชุดที่แก้มือ
    pub fn shift(&self) -> f64 {
        f64::from(self.delay.clamp(-600_000, 600_000)) / 1000.0
    }
}

/// คุณภาพแยกของช่วงหนึ่ง (ข้อ 8.1.1) · to คือเวลาที่กลับเป็นคุณภาพปกติ เฟรมตรงนั้นไม่นับ
#[derive(Clone, Debug, Default, Serialize, Deserialize, PartialEq)]
#[serde(default, rename_all = "camelCase")]
pub struct Zone {
    /// วินาทีของต้นฉบับ นับจากต้นไฟล์แบบเดียวกับ cut
    pub from: f64,
    pub to: f64,
    /// qp ล็อก QP ของทุกเฟรม เลขชุดเดียวกับ crf · bitrate คูณบิตที่ควรได้
    pub mode: ZoneMode,
    pub value: f64,
}

/// งานหนึ่งงานในคิว
#[derive(Clone, Debug, Default, Serialize, Deserialize, PartialEq)]
#[serde(default, rename_all = "camelCase")]
pub struct EncodeJob {
    pub src: String,
    pub out_dir: String,
    /// ชื่อไฟล์ไม่รวมนามสกุล ว่าง = ชื่อเดียวกับต้นทาง · ชื่อชนต่อท้าย (2) เอง
    pub name: String,
    pub spec: EncodeSpec,
    /// ว่าง = เอาทุกแทร็กตามกฎของชุด
    pub tracks: Vec<TrackPick>,
    /// ช่วงที่ตัด วินาทีเริ่มกับวินาทีจบ (ไม่รวมเฟรมที่จบ) ไม่มี = ทั้งเรื่อง
    pub cut: Option<[f64; 2]>,
    /// ขอบที่ตัด จุดภาพของต้นฉบับหลังหมุนตามป้ายในไฟล์ · แต่ละเรื่องขอบไม่เท่ากัน จึงไม่ไปกับชุด (ข้อ 18.6.4)
    pub crop: Option<Borders>,
    /// ซับที่ฝังลงภาพ
    pub burn: Option<Burn>,
    /// ป้ายสามมิติหรือ 360 องศาที่ตั้งเอง ชื่อตาม view.rs ว่างคือตามต้นฉบับ
    #[serde(skip_serializing_if = "String::is_empty")]
    pub view: String,
    /// คุณภาพแยกช่วงเวลา · แต่ละเรื่องเวลาไม่ตรงกัน จึงไม่ไปกับชุด
    pub zones: Vec<Zone>,
    /// แบ่งหนังเป็นท่อนไหม เป็นเรื่องของเครื่องกับเวลา ไม่เกี่ยวกับภาพ จึงไม่ไปกับชุด
    pub segments: SegmentRule,
    /// งานจากหน้าฉาก ตัดฉากเดียวหรือรวมหลายฉาก (scene/order.rs) · ไม่มีคือแปลงหนังตามปกติ
    #[serde(skip_serializing_if = "Option::is_none")]
    pub scene: Option<SceneJob>,
}

impl EncodeJob {
    /// ตั้งคะแนนไว้ ต้องหา crf ก่อนแปลงหรือคาดขนาด
    pub fn aims(&self) -> bool {
        self.spec.video.rate.mode == RateMode::Score
    }

    /// งานเดิมด้วยค่าเดิม ผลที่ลองไว้ยังใช้ได้ · ชื่อ โฟลเดอร์ปลายทาง และการแบ่งท่อนไม่เกี่ยวกับภาพ
    pub fn same_work(&self, other: &Self) -> bool {
        let named = Self {
            name: other.name.clone(),
            out_dir: other.out_dir.clone(),
            segments: other.segments,
            ..self.clone()
        };
        named == *other
    }

    /// ได้ไฟล์ภาพเดียวกัน ท่อนที่ทำไว้ยังใช้ต่อได้ · เสียงกับซับที่ไม่ได้ฝังทำใหม่ทุกครั้งอยู่แล้ว
    pub fn same_picture(&self, other: &Self) -> bool {
        let film = |j: &Self| {
            (
                j.cut,
                j.crop,
                j.burn.clone(),
                j.zones.clone(),
                j.view.clone(),
            )
        };
        let (a, b) = (&self.spec, &other.spec);
        (&a.video, &a.picture, &a.container) == (&b.video, &b.picture, &b.container)
            && film(self) == film(other)
    }

    /// แปลงหนังทั้งเรื่อง ไม่ใช่แค่ช่วงหนึ่ง หลายฉากรวมกัน หรือสคริปต์ · ไม่ใช่แล้วไฟล์ใหม่แทนต้นฉบับไม่ได้
    pub fn whole_film(&self) -> bool {
        let script = crate::app::frameserver::is_script(Path::new(&self.src));
        self.cut.is_none() && self.scene.is_none() && !script
    }

    /// หนังทุกไฟล์ที่งานนี้ต้องอ่าน รวมหลายฉากใช้หนังหลายเรื่อง
    pub fn reads(&self) -> impl Iterator<Item = &str> {
        let parts = match &self.scene {
            Some(SceneJob::Join(join)) => join.parts.as_slice(),
            _ => &[],
        };
        std::iter::once(self.src.as_str()).chain(parts.iter().map(|p| p.src.as_str()))
    }

    /// ไฟล์ชุดเดียวกับ reads ไว้แก้ที่อยู่ตอนไฟล์ย้าย
    pub fn reads_mut(&mut self) -> impl Iterator<Item = &mut String> {
        let parts = match &mut self.scene {
            Some(SceneJob::Join(join)) => join.parts.as_mut_slice(),
            _ => &mut [],
        };
        std::iter::once(&mut self.src).chain(parts.iter_mut().map(|p| &mut p.src))
    }

    /// ความยาวของช่วงที่เอามา ไม่มีคือทั้งเรื่อง
    pub fn seconds(&self) -> Option<f64> {
        match (&self.scene, self.cut) {
            (Some(SceneJob::Join(join)), _) => Some(join.parts.iter().map(|p| p.to - p.from).sum()),
            (_, cut) => cut.map(|[from, to]| to - from),
        }
    }
}

/// ไฟล์ที่สองเป็นต้นไปของเรื่องที่แบ่งไฟล์
#[derive(Clone, Debug, Default, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct MadeFile {
    pub path: String,
    pub size: u64,
}

/// ไฟล์ที่แปลงเสร็จและตรวจผ่านแล้ว
#[derive(Clone, Debug, Default, Serialize, Deserialize, PartialEq)]
#[serde(default, rename_all = "camelCase")]
pub struct EncodeResult {
    /// แบ่งไฟล์แล้วคือไฟล์แรก ขนาดก็ของไฟล์แรก ที่เหลืออยู่ rest
    pub path: String,
    pub size: u64,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub rest: Vec<MadeFile>,
    pub src_size: u64,
    pub duration: f64,
    pub frames: u64,
    /// ต้นฉบับมีจุดเสียตอนถอดภาพ ไฟล์ใหม่มีภาพแตกหรือหายตรงนั้น · คัดลอกภาพมาทั้งดุ้นไม่นับ เสียเท่าต้นฉบับ
    pub damaged: bool,
    /// เวลาที่ใช้ วินาที · เรื่องที่หยุดแล้วทำต่อ รวมทุกรอบ
    pub took: f64,
    /// แรมสูงสุดของตัวเข้ารหัส ไบต์ (AUDIT encode ข้อ 107) · แบ่งท่อนแล้วคือท่อนที่ใช้มากสุด
    /// ศูนย์คือไม่รู้ เรื่องที่แปลงก่อนมีช่องนี้ คัดลอกภาพ หรือใช้ตัวเข้ารหัสที่ผู้ใช้ใส่เอง
    pub ram: u64,
    /// คำสั่งที่รันจริงทุกขั้น บรรทัดละขั้น
    pub commands: Vec<String>,
    /// ตัวเข้ารหัสกับรุ่น ตามที่ตัวเข้ารหัสบอกเอง
    pub encoder: String,
    /// ข้อความภาษาไทยที่ควรบอกผู้ใช้ เช่น ใหญ่กว่าเดิม
    pub notes: Vec<String>,
    /// crf ที่หาให้กับคะแนนของฉากที่ลอง ไม่ใช่คะแนนที่วัดทั้งไฟล์ · ไม่ได้ตั้งคะแนนคือ None
    #[serde(skip_serializing_if = "Option::is_none")]
    pub found: Option<AimedCrf>,
    /// เทียบกับต้นฉบับทีละแทร็ก (proof.rs) · เรื่องที่แปลงก่อนมีใบตรวจ ตัดฉาก หรือรวมหลายฉากไม่มี
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub proof: Vec<proof::Row>,
}

impl EncodeResult {
    /// ทุกไฟล์กับขนาด เรียงตามเรื่อง
    pub fn files(&self) -> impl Iterator<Item = (&Path, u64)> {
        let rest = self.rest.iter().map(|f| (Path::new(&f.path), f.size));
        std::iter::once((Path::new(&self.path), self.size)).chain(rest)
    }

    /// ขนาดรวมทุกไฟล์
    pub fn total(&self) -> u64 {
        self.files().map(|(_, size)| size).sum()
    }
}

/// ค่าที่ใช้ด้วยกันไม่ได้ หรือควรเตือนก่อนเริ่ม · field ชี้ช่องบนหน้าจอ เช่น container video.bits rate.crf
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Problem {
    pub field: String,
    /// true = เริ่มไม่ได้จนกว่าจะแก้
    pub block: bool,
    pub text: String,
}
