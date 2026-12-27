//! คำสั่ง ffmpeg ของขั้นเข้ารหัสภาพ สร้างจากค่าที่ตั้งที่นี่ที่เดียว (BUGS ข้อ 1068)
//! คำสั่งที่หน้าจอแสดงคือคำสั่งที่รันจริง ลำดับคงที่ เทสเทียบเป็นข้อความได้ · ไฟล์ที่ได้มีแค่ภาพ เสียงกับซับรวมทีหลังใน mux.rs
//! ffmpeg รันในโฟลเดอร์ชั่วคราวของงาน ไฟล์สถิติจึงเป็นชื่อสั้นอังกฤษได้
//! ที่อยู่เต็มใช้ไม่ได้สองเหตุ x265 แบ่งค่าด้วย : ซึ่งชนกับ D: และ vvenc เปิดที่อยู่ภาษาไทยไม่ได้ (ลองแล้ว)
use super::chapters;
use super::codecs::{Codec, Format, Quality, find, making};
use super::containers::{self, Container};
use super::exe::{self, Engine};
use super::fields::typed_times;
use super::filters::{Art, Clock, Pace, Picture};
use super::pieces::{Line, Piece, mark};
use super::size::out_secs;
use super::source::SourceInfo;
use super::spec::{Borders, EncodeJob, EncodeSpec, Zone};
use super::timing::{Rational, Timing};
use super::view::Label;
use super::zones::ZONES;
use super::{dynamic, fields, params, rate};
use crate::vencode::choice::RateMode;
use crate::vencode::codecs::Lossless;

/// รอบหนึ่งของการเข้ารหัส
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Pass {
    Single,
    /// เลขที่ ffmpeg รับ 1 เก็บสถิติ 3 อ่านแล้วเขียนทับ 2 รอบสุดท้าย
    Of(u8),
}

impl Pass {
    /// ลำดับรอบของงาน
    pub fn plan(n: u8) -> Vec<Self> {
        match n {
            0 | 1 => vec![Self::Single],
            2 => vec![Self::Of(1), Self::Of(2)],
            _ => vec![Self::Of(1), Self::Of(3), Self::Of(2)],
        }
    }
    pub fn writes_video(self) -> bool {
        matches!(self, Self::Single | Self::Of(2))
    }
}

/// ชื่อไฟล์สถิติในโฟลเดอร์ชั่วคราว · มีคำว่า partial ให้ตัวกวาดตอนเปิดโปรแกรมรู้ว่าเป็นไฟล์ทำค้าง
pub const STATS: &str = "partial-pass";
pub const STATS_X265: &str = "partial-x265.log";

/// งานที่ไล่ค่าครบแล้ว พร้อมสร้างคำสั่ง · clock กับ art เป็นค่าประมาณจนกว่า setup.rs จะวัดและเตรียมของจริง
#[derive(Clone)]
pub struct VideoJob<'a> {
    pub src: &'a SourceInfo,
    pub spec: &'a EncodeSpec,
    pub cut: Option<[f64; 2]>,
    /// ท่อนหนึ่งของเรื่อง เอากี่เฟรมนับจากต้นช่วง (segment/) · ไม่มีคือเอาจนจบช่วง
    pub frames: Option<u64>,
    pub crop: Option<Borders>,
    pub burns: bool,
    /// ป้ายสามมิติกับ 360 องศาของไฟล์ใหม่
    pub view: Label,
    /// คุณภาพแยกช่วงเวลา (zones.rs)
    pub zones: &'a [Zone],
    /// เวลาจริงของทุกเฟรมในต้นฉบับ มีเฉพาะเมื่อต้องนับจริงถึงจะรู้ว่าช่วงเวลาตรงกับเฟรมไหน (setup.rs)
    pub frame_times: Vec<f64>,
    pub codec: &'static Codec,
    /// ตัวเข้ารหัสต้นฉบับที่ผู้ใช้เลือก ไม่มีคือตัวที่แนบ
    pub engine: Option<Engine>,
    pub container: &'static Container,
    pub format: Format,
    pub timing: Timing,
    pub clock: Clock,
    pub art: Art,
}

/// ตัวเข้ารหัสกับกล่องของงาน หรือเหตุที่ไม่รู้จัก
pub fn known(spec: &EncodeSpec) -> Result<(&'static Codec, &'static Container), String> {
    let codec =
        find(&spec.video.encoder).ok_or_else(|| format!("ไม่รู้จักตัวเข้ารหัส {}", spec.video.encoder))?;
    let container = containers::find(&spec.container)
        .ok_or_else(|| format!("ไม่รู้จักกล่องไฟล์ {}", spec.container))?;
    Ok((codec, container))
}

impl<'a> VideoJob<'a> {
    pub fn new(job: &'a EncodeJob, src: &'a SourceInfo) -> Result<Self, String> {
        let (codec, container) = known(&job.spec)?;
        let format = if codec.is_copy() {
            Format {
                bits: src.video.bits,
                chroma: src.video.chroma.clone(),
                pix: src.video.pix_fmt.clone(),
            }
        } else {
            Format::resolve(codec, &job.spec.video, &src.video)?
        };
        let pace = Pace::of(&job.spec.picture.filters, &src.video);
        Ok(Self {
            timing: timing_of(codec, container, &pace),
            src,
            spec: &job.spec,
            cut: job.cut,
            frames: None,
            crop: job.crop,
            burns: job.burn.is_some(),
            view: Label::of(&job.view, src.video.view, container.id),
            zones: &job.zones,
            frame_times: vec![],
            codec,
            engine: exe::chosen(codec, &job.spec.video)?,
            container,
            format,
            clock: Clock {
                origin: job.cut.map_or(src.video.first - src.start, |c| c[0]),
                lead: 0.0,
                secs: out_secs(src, job.cut),
            },
            art: Art::default(),
        })
    }

    /// ภาพของงานนี้กับทุกค่าที่ทำให้มันเปลี่ยน
    pub fn picture(&self) -> Picture<'_> {
        Picture {
            video: &self.spec.video,
            spec: &self.spec.picture,
            crop: self.crop,
            burns: self.burns,
            src: &self.src.video,
            format: &self.format,
        }
    }

    pub fn pace(&self) -> Pace {
        self.picture().pace()
    }

    pub fn graph(&self) -> String {
        let mut graph = self.picture().graph(self.clock, &self.art, &self.src.tools);
        if self.src.video.plus {
            // ตัวเข้ารหัสบางตัวใส่ให้เองบางตัวไม่ใส่ เอาออกก่อน แล้วใส่กลับเองทุกเฟรมเมื่อเลือกเก็บ (dynamic/)
            graph += ",sidedata=mode=delete:type=DYNAMIC_HDR_PLUS";
        }
        if self.view.replaces() {
            // ป้ายอยู่ที่กล่องที่เดียว x264 จดลงเนื้อภาพด้วยแล้ว ffmpeg ถอดไฟล์นั้นไม่ได้ และเอาป้ายออกแล้วยังเหลือในเนื้อ
            graph += ",sidedata=mode=delete:type=STEREO3D";
        }
        if self.hides_full_range() {
            graph += ",setparams=range=tv";
        }
        if self.frames.is_some() && self.clock.lead > 0.0 {
            // ตัวกรองนับเวลาต่อจากต้นเรื่องไปแล้ว ไฟล์ของท่อนต้องเริ่มที่ 0
            graph += ",setpts=PTS-STARTPTS";
        }
        graph
    }

    /// วิธีจัดเวลาเมื่อเพิ่งรู้ว่าเฟรมเรตไม่คงที่ · peak คือเฟรมต่อวินาทีของช่วงที่เร็วสุดในต้นฉบับ
    pub fn uneven(&self, peak: f64) -> Timing {
        let v = &self.src.video;
        let grown = self.pace().peak / v.peak_fps.max(v.avg_fps).max(1e-6);
        uneven_timing(self.codec, self.container, peak * grown)
    }

    /// รอบทั้งหมดของงาน เท่าที่ตัวเข้ารหัสทำได้ · crf กับ lossless รอบเดียวเสมอ
    /// ป้ายการแปลงแสงที่ไฟล์ใหม่ต้องมี ว่างคือต้นฉบับไม่ได้บอก
    pub fn transfer(&self) -> &str {
        let told = self.spec.video.color.transfer.as_str();
        if self.picture().makes_sdr() {
            "bt709"
        } else if told.is_empty() {
            &self.src.video.transfer
        } else {
            told
        }
    }

    pub fn plan(&self) -> Vec<Pass> {
        let r = &self.spec.video.rate;
        if matches!(r.mode, RateMode::Bitrate | RateMode::Size) {
            Pass::plan(r.passes.clamp(1, self.codec.passes))
        } else {
            vec![Pass::Single]
        }
    }

    /// กล่องของไฟล์ภาพชั่วคราว นามสกุลกับชื่อตัวเขียน
    /// ใช้กล่องเดียวกับปลายทาง เวลาเฟรมกับป้ายสีจะไม่ต้องผ่านกล่องอื่น · TS เริ่มเวลาที่ 1.4 วินาทีเอง จึงพักใน MP4
    pub fn stage_box(&self) -> (&'static str, &'static str) {
        match self.container.id {
            "raw" => self.raw(),
            "ts" | "m2ts" => ("mp4", "mp4"),
            // ใส่ข้อมูลความสว่างรายฉากกับป้ายสามมิติได้เฉพาะไฟล์พักแบบนี้ (dynamic/boxes.rs)
            _ if dynamic::plan::wanted(self).any() || self.view.pins() => ("mp4", "mp4"),
            _ => (self.container.ext, self.container.muxer),
        }
    }

    /// วิดีโอล้วน นามสกุลกับชื่อตัวเขียน · คัดลอกภาพใช้ชนิดของต้นฉบับ
    pub fn raw(&self) -> (&'static str, &'static str) {
        let kind = if self.codec.is_copy() {
            making(&self.src.video.codec).unwrap_or(self.codec)
        } else {
            self.codec
        };
        (kind.raw_ext, kind.raw_muxer)
    }

    /// H.265 ใน MP4 กับ MOV ติดป้าย hvc1 ไม่งั้นเครื่อง Apple ไม่เปิด
    pub fn apple_tag(&self) -> bool {
        let hevc =
            self.codec.codec == "hevc" || (self.codec.is_copy() && self.src.video.codec == "hevc");
        hevc && matches!(self.container.id, "mp4" | "mov")
    }

    /// FFV1 ใน ffmpeg รับแต่ภาพช่วงทีวี ภาพช่วงเต็มถูกบีบลงเงียบ ๆ แล้วไม่ใช่ lossless (ลองแล้ว)
    /// จึงบอกตัวเข้ารหัสว่าเป็นช่วงทีวีให้ค่าไม่ถูกแตะ แล้วติดป้ายช่วงเต็มคืนตอนรวม MKV
    pub fn hides_full_range(&self) -> bool {
        self.codec.id == "ffv1"
            && self.picture().turned_rgb().is_none()
            && self.src.video.range == "pc"
            && self.spec.video.color.range.is_empty()
    }

    /// อาร์กิวเมนต์ของรอบหนึ่ง พร้อมช่องบนจอที่แต่ละตัวมาจาก · kbps คือบิตเรตที่คิดแล้วของโหมด bitrate กับ size · out คือไฟล์ปลายทางของรอบสุดท้าย
    pub fn line(&self, pass: Pass, kbps: u32, out: &str) -> Line {
        let mut a = Line::default();
        a.own(head());
        a.own(self.input_args());
        a.own(self.map_args());
        a.own(words("-an -sn -dn -map_metadata -1 -map_chapters -1"));
        if let Some(frames) = self.frames {
            a.own(["-frames:v".into(), frames.to_string()]);
        }
        if self.codec.is_copy() {
            a.from("encoder", words("-c:v copy"));
            if !self.src.video.dv.is_empty() {
                // ไม่บอก ffmpeg จะไม่จดโปรไฟล์ Dolby Vision ในไฟล์พัก แล้วหายไปทั้งเรื่อง
                a.own(words("-strict unofficial"));
            }
        } else {
            self.encode_args(kbps, &mut a);
        }
        if let Pass::Of(n) = pass {
            if !self.codec.ways.stats.is_empty() {
                a.own([self.codec.ways.stats.into(), STATS_X265.into()]);
            }
            a.from("passes", ["-pass".into(), n.to_string()]);
            a.own(["-passlogfile".into(), STATS.into()]);
        }
        if pass.writes_video() {
            if self.apple_tag() {
                a.own(words("-tag:v hvc1"));
            }
            a.own(["-f".into(), self.stage_box().1.into(), out.into()]);
        } else {
            a.own(words("-f null -"));
        }
        a
    }

    /// ชื่อช่องของตัวเข้ารหัสนี้ที่คุมค่าหลัก เช่น rate.maxKbps คือ vbv-maxrate ของ x264 · ไม่มีช่องได้ว่าง
    pub(super) fn named(&self, bind: &str) -> &'static str {
        fields::of(self.codec.id)
            .and_then(|f| f.bound(bind))
            .map_or("", |f| f.name.as_str())
    }

    /// อ่านต้นทาง
    pub(super) fn input_args(&self) -> Vec<String> {
        let mut a = self.cut_args();
        a.extend(["-i".into(), self.src.path.clone()]);
        if let Some(subs) = &self.art.images {
            a.extend(subs.input.iter().cloned());
        }
        a
    }

    /// สตรีมภาพที่จะผ่าน -vf · กราฟแบบหลายสายหยิบสตรีมเอง
    pub(super) fn map_args(&self) -> Vec<String> {
        if self.art.images.is_none() {
            vec!["-map".into(), format!("0:{}", self.src.video.stream)]
        } else {
            vec![]
        }
    }

    /// กราฟตัวกรอง · ฝังซับภาพต้องอ่านสองสตรีม ซึ่ง -vf ทำไม่ได้
    pub(super) fn graph_args(&self, a: &mut Line) {
        if self.art.images.is_some() {
            return self.wide_graph_args("[done]", "[done]", a);
        }
        a.own(["-vf".into()]);
        a.shared(mark(&self.graph(), &self.graph_marks()));
    }

    /// กราฟแบบหลายสาย · tail ต่อท้ายกราฟ out คือสายที่ส่งออกถัดไป
    pub(super) fn wide_graph_args(&self, tail: &str, out: &str, a: &mut Line) {
        a.own(["-filter_complex".into()]);
        let whole = format!("[0:{}]{}{tail}", self.src.video.stream, self.graph());
        a.shared(mark(&whole, &self.graph_marks()));
        a.own(["-map".into(), out.into()]);
    }

    /// ส่วนของกราฟที่มาจากช่องในหน้าตั้งค่า การแปลง HDR กับป้ายสี
    fn graph_marks(&self) -> Vec<Piece> {
        let color = &self.spec.video.color;
        let tag = |key: &str, value: &str, bind: &str| {
            let text = if value.is_empty() {
                String::new()
            } else {
                format!("{key}={value}")
            };
            Piece::new(text, self.named(bind))
        };
        vec![
            Piece::new(self.picture().sdr_steps(), "hdr"),
            tag("color_primaries", &color.primaries, "color.primaries"),
            tag("color_trc", &color.transfer, "color.transfer"),
            tag("colorspace", &color.matrix, "color.matrix"),
            tag("range", &color.range, "color.range"),
        ]
    }

    fn encode_args(&self, kbps: u32, a: &mut Line) {
        let v = &self.spec.video;
        self.graph_args(a);
        a.own(self.timing.args());
        a.from("encoder", ["-c:v".into(), self.codec.lib.into()]);
        self.rate_args(kbps, a);
        a.from(
            v.format_field(),
            ["-pix_fmt".into(), self.format.pix.clone()],
        );
        self.param_args(a);
        a.own(self.key_args());
        // problems.rs ไล่แล้วว่าแยกคำได้ ถึงตรงนี้แยกไม่ได้จึงไม่ใส่
        a.from("extra", params::split_extra(&v.extra).unwrap_or_default());
    }

    fn param_args(&self, a: &mut Line) {
        let v = &self.spec.video;
        let exact = v.rate.mode == RateMode::Lossless;
        let mut set = v.params.clone();
        if let Some(profile) = self.codec.missing_profile(v, &self.format) {
            set.insert("profile".into(), profile.into());
        }
        let zones = self.zone_text();
        let fine = self.fine_quality();
        let mut more = vec![];
        if let Some((name, value)) = &fine {
            more.push((*name, value.as_str()));
        }
        if exact {
            if self.codec.ways.lossless == Lossless::Joined {
                more.push(("lossless", "1"));
            }
            // tune ของ NVENC คือช่องเดียวกับโหมด lossless
            if self.codec.quality == Quality::Nvenc {
                set.insert("tune".into(), "lossless".into());
            }
        } else if self.codec.quality == Quality::Amf {
            rate::amf_frames(self.codec, &v.rate, &mut set);
        }
        if !zones.is_empty() {
            more.push((ZONES, &zones));
        }
        // ค่าที่ไม่ใช่ของผู้ใช้มาจากการเลือก lossless หรือโปรแกรมเติมให้
        let field_of = |name: &str| {
            let typed = v.params.get(name);
            if name == ZONES || (typed.is_some() && typed == set.get(name)) {
                name.to_string()
            } else if fine.as_ref().is_some_and(|(n, _)| *n == name) {
                "crf".into()
            } else if exact {
                self.lossless_field().to_string()
            } else {
                String::new()
            }
        };
        params::add(a, self.codec, &set, &more, &field_of);
        if !self.src.video.dv.is_empty() && self.codec.ways.keeps_dolby {
            // ค่าตั้งต้นของ ffmpeg จะพยายามเก็บ Dolby Vision เอง ซึ่งต้องมี VBV และภาพขนาดเดิม · dynamic/ ใส่ให้หลังเข้ารหัสแทน
            a.own(words("-dolbyvision 0"));
        }
    }

    /// เฟรมหลักตรงต้นบท · เวลาในไฟล์ภาพชั่วคราวเริ่มที่เฟรมแรก
    fn key_args(&self) -> Vec<String> {
        if !self.spec.video.keys_at_chapters {
            return vec![];
        }
        let v = &self.src.video;
        let from = self.cut.map_or(v.first, |c| self.src.start + c[0]);
        let until = self.cut.map(|c| self.src.start + c[1]);
        let mut at = chapters::key_times(&self.src.chapter_starts, from, until, v.fps);
        // ffmpeg ใช้ตัวเลือกนี้ตัวหลังตัวเดียว จุดที่ตั้งเองในช่อง force-key-frames ต้องไปด้วยกัน
        let typed = self.spec.video.params.get("force-key-frames");
        at.extend(
            typed
                .into_iter()
                .flat_map(|t| typed_times(t).map(String::from)),
        );
        if at.is_empty() {
            vec![]
        } else {
            vec!["-force_key_frames".into(), at.join(",")]
        }
    }
}

/// หัวคำสั่งทุกขั้น · -n ไม่เขียนทับไฟล์ใด · บอกระดับหน้าทุกบรรทัด ใช้แยกข้อผิดพลาดจริงออกจากคำอธิบาย
pub fn head() -> Vec<String> {
    words("-hide_banner -nostdin -nostats -loglevel level+info -progress pipe:1 -n")
}

/// ตัดคำสั่งเป็นคำ ต่อกับส่วนที่ต้องแสดงบนจอเป็นข้อความได้ · คำสั่งที่ไม่ต้องแสดงใช้ app/tools.rs words
pub(crate) fn words(s: &str) -> Vec<String> {
    s.split(' ').map(String::from).collect()
}

/// เฟรมเรตไม่คงที่ คงเวลาเดิมถ้าทั้งตัวเข้ารหัสและกล่องเก็บได้
fn uneven_timing(codec: &Codec, container: &Container, peak: f64) -> Timing {
    if codec.vfr && container.vfr {
        Timing::Exact
    } else {
        Timing::Constant(Rational::constant_for(peak))
    }
}

fn timing_of(codec: &Codec, container: &Container, pace: &Pace) -> Timing {
    let gaps = codec.vfr && container.vfr;
    match pace.grid {
        None => uneven_timing(codec, container, pace.peak),
        // เก็บช่องว่างกลางเรื่องไม่ได้ ต้องเติมเฟรมซ้ำให้ภาพตรงเสียง
        Some(rate) if matches!(container.id, "avi" | "mxf") => Timing::Constant(rate),
        Some(rate) if !pace.full && !gaps => Timing::Constant(rate),
        Some(_) => Timing::Grid,
    }
}

#[cfg(test)]
#[path = "args_tests.rs"]
mod tests;
