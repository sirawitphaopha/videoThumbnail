//! วิธีคุมคุณภาพเป็นอาร์กิวเมนต์ของ ffmpeg เลขคุณภาพ บิตเรต เพดาน และ lossless (BUGS ข้อ 1068 1075) · แยกจาก args.rs
use std::collections::BTreeMap;

use super::args::{VideoJob, words};
use super::codecs::{Codec, Quality};
use super::pieces::Line;
use super::spec::Rate;

impl VideoJob<'_> {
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

    /// ช่องที่กดแล้วไปถึงการเลือก lossless · ตัวที่ไม่มีช่องของตัวเองอยู่กับเลขคุณภาพ
    pub(super) fn lossless_field(&self) -> &'static str {
        match self.named("rate.lossless") {
            "" => "crf",
            name => name,
        }
    }

    /// ตัวเลือก -crf กับ -qp ของ ffmpeg เป็นจำนวนเต็ม เศษหายโดยไม่มีอะไรบอก (BUGS ข้อ 1100)
    /// สองตัวนี้รับเศษได้ทางช่องรวมของมันเอง ซึ่งทับเลขของ ffmpeg · ไม่มีเศษไม่ต้องส่งซ้ำ
    pub(super) fn fine_quality(&self) -> Option<(&'static str, String)> {
        let r = &self.spec.video.rate;
        let name = match self.codec.id {
            "svt-av1" => "crf",
            "vvenc" => "qp",
            _ => return None,
        };
        (r.mode == "crf" && r.crf.fract() != 0.0).then(|| (name, plain(r.crf)))
    }

    pub(super) fn rate_args(&self, kbps: u32, a: &mut Line) {
        let (codec, r) = (self.codec, &self.spec.video.rate);
        let ceiling = self.ceiling(kbps);
        // เพดานที่โปรแกรมใส่ให้เองไม่มีช่องให้กดไป
        let typed = |bind| if r.max_kbps > 0 { self.named(bind) } else { "" };
        // libvpx กับ libaom ในโหมดคุณภาพ เพดานคือ -b:v เอง ใส่ -maxrate แล้วไม่ยอมเริ่ม
        let own_cap =
            matches!(codec.quality, Quality::CrfFree | Quality::CrfCapped) && r.mode == "crf";
        match r.mode.as_str() {
            "crf" => match ceiling.filter(|_| own_cap) {
                Some((cap, _)) => {
                    a.from("crf", ["-crf".into(), plain(r.crf)]);
                    a.from(typed("rate.maxKbps"), ["-b:v".into(), format!("{cap}k")]);
                }
                None => a.from("crf", quality_args(codec.quality, &plain(r.crf))),
            },
            "bitrate" | "size" => {
                let mode = match codec.quality {
                    Quality::Nvenc => words("-rc vbr"),
                    Quality::Amf => words("-rc vbr_peak"),
                    _ => vec![],
                };
                a.from("bitrate", mode);
                a.from("bitrate", ["-b:v".into(), format!("{kbps}k")]);
            }
            "lossless" => a.from(
                self.lossless_field(),
                match codec.id {
                    "x264" => words("-qp 0"),
                    "vp9" => words("-lossless 1"),
                    _ => vec![],
                },
            ),
            _ => {}
        }
        if let Some((max, buffer)) = ceiling.filter(|_| !own_cap) {
            a.from(
                typed("rate.maxKbps"),
                ["-maxrate".into(), format!("{max}k")],
            );
            let field = if r.buf_kbps > 0 {
                typed("rate.bufKbps")
            } else {
                typed("rate.maxKbps")
            };
            a.from(field, ["-bufsize".into(), format!("{buffer}k")]);
        }
    }
}

/// เลขที่ไม่มีทศนิยมเขียนแบบไม่มีจุด
pub(super) fn plain(v: f64) -> String {
    if v.fract().abs() < 1e-9 {
        format!("{v:.0}")
    } else {
        format!("{v}")
    }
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
pub(super) fn amf_frames(codec: &Codec, r: &Rate, set: &mut BTreeMap<String, String>) {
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
#[path = "rate_tests.rs"]
mod tests;
