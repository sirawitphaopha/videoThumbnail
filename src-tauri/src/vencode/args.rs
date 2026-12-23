//! คำสั่ง ffmpeg ของขั้นเข้ารหัสภาพ สร้างจากค่าที่ตั้งที่นี่ที่เดียว (BUGS ข้อ 1068)
//! คำสั่งที่หน้าจอแสดงคือคำสั่งที่รันจริง ลำดับคงที่ เทสเทียบเป็นข้อความได้ · ไฟล์ที่ได้มีแค่ภาพ เสียงกับซับรวมทีหลังใน mux.rs
//! ffmpeg รันในโฟลเดอร์ชั่วคราวของงาน ไฟล์สถิติจึงเป็นชื่อสั้นอังกฤษได้
//! ที่อยู่เต็มใช้ไม่ได้สองเหตุ x265 แบ่งค่าด้วย : ซึ่งชนกับ D: และ vvenc เปิดที่อยู่ภาษาไทยไม่ได้ (ลองแล้ว)
use super::chapters;
use super::codecs::{Codec, Format, Quality, find, making};
use super::containers::{self, Container};
use super::filters::{Art, Clock, Pace, Picture};
use super::params;
use super::size::out_secs;
use super::source::SourceInfo;
use super::spec::{Borders, EncodeJob, EncodeSpec, Rate, VideoSpec};
use super::timing::{Rational, Timing, cut_args};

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
    pub crop: Option<Borders>,
    pub burns: bool,
    pub codec: &'static Codec,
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
            crop: job.crop,
            burns: job.burn.is_some(),
            codec,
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
        let graph = self.picture().graph(self.clock, &self.art, &self.src.tools);
        if self.hides_full_range() {
            graph + ",setparams=range=tv"
        } else {
            graph
        }
    }

    /// วิธีจัดเวลาเมื่อเพิ่งรู้ว่าเฟรมเรตไม่คงที่ · peak คือเฟรมต่อวินาทีของช่วงที่เร็วสุดในต้นฉบับ
    pub fn uneven(&self, peak: f64) -> Timing {
        let v = &self.src.video;
        let grown = self.pace().peak / v.peak_fps.max(v.avg_fps).max(1e-6);
        uneven_timing(self.codec, self.container, peak * grown)
    }

    /// รอบทั้งหมดของงาน เท่าที่ตัวเข้ารหัสทำได้ · crf กับ lossless รอบเดียวเสมอ
    pub fn plan(&self) -> Vec<Pass> {
        let r = &self.spec.video.rate;
        if matches!(r.mode.as_str(), "bitrate" | "size") {
            Pass::plan(r.passes.clamp(1, self.codec.passes))
        } else {
            vec![Pass::Single]
        }
    }

    /// เพดานบิตเรตกับ buffer · ผู้ใช้ไม่ได้ตั้งและบิตน้อยมาก ใส่ให้ x264 เองที่สองเท่าของค่าเฉลี่ย
    /// รอบแรกของ x264 มองข้ามเกรนเพราะบิตไม่พอ รอบสองจึงเทบิตเกือบทั้งเรื่องให้ฉากเกรนฉากเดียว ฉากที่เหลือเป็นสีเทาทั้งจอ
    /// (เจอกับชุด 10 MB) มีเพดานแล้วทุกฉากดีขึ้น รวมฉากเกรนเอง · x265 แบ่งถูกอยู่แล้ว เพิ่มรอบไม่ช่วยแน่นอน (ลองแล้วทั้งสองอย่าง)
    pub fn ceiling(&self, kbps: u32) -> Option<(u32, u32)> {
        let r = &self.spec.video.rate;
        if r.max_kbps > 0 {
            let buffer = if r.buf_kbps > 0 {
                r.buf_kbps
            } else {
                r.max_kbps
            };
            return self
                .codec
                .caps
                .contains(&r.mode.as_str())
                .then_some((r.max_kbps, buffer));
        }
        let guard = self.codec.id == "x264" && self.plan().len() > 1 && self.starved(kbps);
        guard.then_some((kbps * 2, kbps * 4))
    }

    /// บิตต่อจุดภาพต่ำจนการแบ่งบิตเชื่อไม่ได้ · ที่ 1080p 24 เฟรมคือต่ำกว่าราว 5,000 kbps
    fn starved(&self, kbps: u32) -> bool {
        let size = self.picture().size();
        let pixels = f64::from(size.w) * f64::from(size.h) * self.pace().avg.max(1.0);
        f64::from(kbps) * 1000.0 / pixels.max(1.0) < 0.1
    }

    /// กล่องของไฟล์ภาพชั่วคราว นามสกุลกับชื่อตัวเขียน
    /// ใช้กล่องเดียวกับปลายทาง เวลาเฟรมกับป้ายสีจะไม่ต้องผ่านกล่องอื่น · TS เริ่มเวลาที่ 1.4 วินาทีเอง จึงพักใน MP4
    pub fn stage_box(&self) -> (&'static str, &'static str) {
        match self.container.id {
            "raw" => self.raw(),
            "ts" | "m2ts" => ("mp4", "mp4"),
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
            && self.src.video.range == "pc"
            && self.spec.video.color.range.is_empty()
    }

    /// อาร์กิวเมนต์ของรอบหนึ่ง · kbps คือบิตเรตที่คิดแล้วของโหมด bitrate กับ size · out คือไฟล์ปลายทางของรอบสุดท้าย
    pub fn args(&self, pass: Pass, kbps: u32, out: &str) -> Vec<String> {
        let mut a = head();
        a.extend(self.input_args());
        a.extend(words("-an -sn -dn -map_metadata -1 -map_chapters -1"));
        if self.codec.is_copy() {
            a.extend(words("-c:v copy"));
        } else {
            a.extend(self.encode_args(kbps));
        }
        if let Pass::Of(n) = pass {
            if self.codec.id == "x265" {
                a.extend(["-x265-stats".into(), STATS_X265.into()]);
            }
            a.extend([
                "-pass".into(),
                n.to_string(),
                "-passlogfile".into(),
                STATS.into(),
            ]);
        }
        a.push("-f".into());
        if pass.writes_video() {
            if self.apple_tag() {
                let at = a.len() - 1;
                a.splice(at..at, words("-tag:v hvc1"));
            }
            a.extend([self.stage_box().1.into(), out.into()]);
        } else {
            a.extend(words("null -"));
        }
        a
    }

    /// อ่านต้นทาง
    fn input_args(&self) -> Vec<String> {
        let mut a = vec![];
        if let Some(cut) = self.cut {
            a.extend(cut_args(cut, self.src.video.fps));
        }
        a.extend(["-i".into(), self.src.path.clone()]);
        if let Some(subs) = &self.art.images {
            a.extend(subs.input.iter().cloned());
        } else {
            a.extend(["-map".into(), format!("0:{}", self.src.video.stream)]);
        }
        a
    }

    /// กราฟตัวกรอง · ฝังซับภาพต้องอ่านสองสตรีม ซึ่ง -vf ทำไม่ได้
    fn graph_args(&self) -> Vec<String> {
        let graph = self.graph();
        if self.art.images.is_none() {
            return vec!["-vf".into(), graph];
        }
        vec![
            "-filter_complex".into(),
            format!("[0:{}]{graph}[done]", self.src.video.stream),
            "-map".into(),
            "[done]".into(),
        ]
    }

    fn encode_args(&self, kbps: u32) -> Vec<String> {
        let v = &self.spec.video;
        let mut a = self.graph_args();
        a.extend(self.timing.args());
        a.extend(["-c:v".into(), self.codec.lib.into()]);
        a.extend(rate_args(self.codec, v, kbps, self.ceiling(kbps)));
        a.extend(["-pix_fmt".into(), self.format.pix.clone()]);
        a.extend(self.param_args());
        a.extend(self.key_args());
        // problems.rs ไล่แล้วว่าแยกคำได้ ถึงตรงนี้แยกไม่ได้จึงไม่ใส่
        a.extend(params::split_extra(&v.extra).unwrap_or_default());
        a
    }

    fn param_args(&self) -> Vec<String> {
        let v = &self.spec.video;
        let exact = v.rate.mode == "lossless";
        let mut set = v.params.clone();
        let mut more = vec![];
        if exact {
            match self.codec.id {
                "x265" | "svt-av1" => more.push(("lossless", "1")),
                // tune ของ NVENC คือช่องเดียวกับโหมด lossless
                _ if self.codec.quality == Quality::Nvenc => {
                    set.insert("tune".into(), "lossless".into());
                }
                _ => {}
            }
        } else if self.codec.quality == Quality::Amf {
            amf_frames(self.codec, &v.rate, &mut set);
        }
        let mut a = params::args(self.codec, &set, &more);
        if !self.src.video.dv.is_empty() && matches!(self.codec.id, "x265" | "svt-av1" | "aom") {
            // ค่าตั้งต้นของ ffmpeg จะพยายามเก็บ Dolby Vision เอง ซึ่งต้องมี VBV และภาพขนาดเดิม · ทำจริงในชั้น 5.2
            a.extend(words("-dolbyvision 0"));
        }
        a
    }

    /// เฟรมหลักตรงต้นบท · เวลาในไฟล์ภาพชั่วคราวเริ่มที่เฟรมแรก
    fn key_args(&self) -> Vec<String> {
        if !self.spec.video.keys_at_chapters {
            return vec![];
        }
        let v = &self.src.video;
        let from = self.cut.map_or(v.first, |c| self.src.start + c[0]);
        let until = self.cut.map(|c| self.src.start + c[1]);
        let at = chapters::key_times(&self.src.chapter_starts, from, until, v.fps);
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

pub(super) fn words(s: &str) -> Vec<String> {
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

/// เลขที่ไม่มีทศนิยมเขียนแบบไม่มีจุด
fn plain(v: f64) -> String {
    if v.fract().abs() < 1e-9 {
        format!("{v:.0}")
    } else {
        format!("{v}")
    }
}

fn rate_args(codec: &Codec, v: &VideoSpec, kbps: u32, ceiling: Option<(u32, u32)>) -> Vec<String> {
    let r = &v.rate;
    // libvpx กับ libaom ในโหมดคุณภาพ เพดานคือ -b:v เอง ใส่ -maxrate แล้วไม่ยอมเริ่ม
    let own_cap = matches!(codec.quality, Quality::CrfFree | Quality::CrfCapped) && r.mode == "crf";
    let mut a = match r.mode.as_str() {
        "crf" if own_cap && ceiling.is_some() => {
            let cap = ceiling.map_or(0, |c| c.0);
            vec![
                "-crf".into(),
                plain(r.crf),
                "-b:v".into(),
                format!("{cap}k"),
            ]
        }
        "crf" => quality_args(codec.quality, &plain(r.crf)),
        "bitrate" | "size" => {
            let target = vec!["-b:v".into(), format!("{kbps}k")];
            let mode = match codec.quality {
                Quality::Nvenc => words("-rc vbr"),
                Quality::Amf => words("-rc vbr_peak"),
                _ => vec![],
            };
            [mode, target].concat()
        }
        "lossless" => match codec.id {
            "x264" => words("-qp 0"),
            "vp9" => words("-lossless 1"),
            _ => vec![],
        },
        _ => vec![],
    };
    if let Some((max, buffer)) = ceiling.filter(|_| !own_cap) {
        a.extend(["-maxrate".into(), format!("{max}k")]);
        a.extend(["-bufsize".into(), format!("{buffer}k")]);
    }
    a
}

fn quality_args(q: Quality, n: &str) -> Vec<String> {
    match q {
        Quality::None => vec![],
        Quality::Crf => vec!["-crf".into(), n.into()],
        Quality::CrfFree => vec!["-crf".into(), n.into(), "-b:v".into(), "0".into()],
        Quality::CrfCapped => vec!["-crf".into(), n.into(), "-b:v".into(), "100M".into()],
        Quality::Qp => vec!["-qp".into(), n.into()],
        Quality::QScale => vec!["-q:v".into(), n.into()],
        Quality::Nvenc => [words("-rc vbr -cq"), vec![n.into()], words("-b:v 0")].concat(),
        Quality::Amf => [words("-rc cqp -qp_i"), vec![n.into()]].concat(),
        Quality::Qsv => vec!["-global_quality".into(), n.into()],
    }
}

/// AMF ตั้ง QP แยกเฟรม P กับ B ไม่ตั้งแล้วใช้ค่าของไดรเวอร์ที่ไม่เกี่ยวกับ QP ของเฟรม I · ห่างสองขั้นตามชุดตั้งต้น
fn amf_frames(codec: &Codec, r: &Rate, set: &mut std::collections::BTreeMap<String, String>) {
    if r.mode != "crf" {
        return;
    }
    set.entry("qp_p".into())
        .or_insert_with(|| plain((r.crf + 2.0).min(codec.crf.max)));
    if codec.id == "h264_amf" {
        set.entry("qp_b".into())
            .or_insert_with(|| plain((r.crf + 4.0).min(codec.crf.max)));
    }
}

#[cfg(test)]
#[path = "args_tests.rs"]
mod tests;
