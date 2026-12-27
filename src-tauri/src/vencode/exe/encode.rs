//! คำสั่งฝั่ง exe สร้างจาก VideoSpec ก้อนเดียวกับที่สร้างคำสั่งของ ffmpeg (BUGS ข้อ 1154)
//! ลำดับ อ่านท่อ บิต คุณภาพ ค่าละเอียด ช่วงเวลา ป้ายสี เฟรมหลัก ค่าที่พิมพ์เพิ่ม รอบ ไฟล์ปลายทาง · ทุกชิ้นรู้ว่ามาจากช่องไหนบนจอ
use super::super::args::{Pass, VideoJob};
use super::super::fields::typed_times;
use super::super::pieces::Line;
use super::super::text::number_text;
use super::super::timing::{self, Timing};
use super::super::zones::ZONES;
use super::super::{chapters, grain};
use super::tongue::{Keys, say};
use super::{Engine, params};
use crate::vencode::choice::RateMode;

/// ไฟล์บอกเฟรมหลักของ x264 กับ x265 ในโฟลเดอร์ทำงาน
pub const KEY_FILE: &str = "partial-keys.txt";

impl VideoJob<'_> {
    /// คำสั่งของ exe ในรอบหนึ่ง · out คือชื่อไฟล์ดิบในโฟลเดอร์ทำงาน ไม่ใช่ที่อยู่เต็ม SVT-AV1 กับ aom เปิดที่อยู่ภาษาญี่ปุ่นไม่ได้
    pub(in crate::vencode) fn exe_line(
        &self,
        e: &Engine,
        pass: Pass,
        kbps: u32,
        out: &str,
    ) -> Line {
        let (t, v) = (e.tongue, &self.spec.video);
        let mut a = Line::default();
        a.own(say(t.input, ""));
        let format = |set: bool, field| if set { field } else { "" };
        a.from(
            format(v.bits > 0, "bits"),
            say(t.bits, &self.format.bits.to_string()),
        );
        a.from(
            format(!v.chroma.is_empty(), "chroma"),
            say(t.chroma, &self.format.chroma),
        );
        self.exe_rate(e, kbps, &mut a);
        let keys = self.key_frames().unwrap_or_default();
        for (name, value) in &v.params {
            // จุดที่ตั้งเองไปรวมกับต้นบทในตัวเลือกเดียว ตัวเข้ารหัสใช้ตัวหลังตัวเดียว
            if !(name == "force-key-frames" && t.keys == Keys::Frames && !keys.is_empty()) {
                let sent = if name == "force-key-frames" {
                    with_unit(value).into()
                } else {
                    grain::sent(value)
                };
                a.from(name, params::words(e, name, &sent));
            }
        }
        let zones = self.zone_text();
        if !zones.is_empty() {
            a.from(ZONES, [format!("--{ZONES}"), zones]);
        }
        self.color_words(e, &mut a);
        a.own(self.key_words(e, &keys));
        // check.rs ไล่แล้วว่าแยกคำได้ ถึงตรงนี้แยกไม่ได้จึงไม่ใส่
        a.from("extra", params::extra(e, &v.extra).unwrap_or_default());
        match pass {
            Pass::Single => a.own(say(t.one_pass, "")),
            Pass::Of(n) => a.from("passes", say(t.pass, &n.to_string())),
        }
        // รอบที่เก็บแค่สถิติไม่ต้องมีไฟล์
        let to = if pass.writes_video() { out } else { "NUL" };
        a.own(say(t.output, to));
        a
    }

    fn exe_rate(&self, e: &Engine, kbps: u32, a: &mut Line) {
        let (t, r) = (e.tongue, &self.spec.video.rate);
        let ceiling = self.ceiling(kbps);
        let typed = |bind| if r.max_kbps > 0 { self.named(bind) } else { "" };
        let by_quality = r.by() == RateMode::Crf;
        match r.by() {
            RateMode::Crf => {
                let capped = ceiling.is_some() && !t.crf_capped.is_empty();
                let how = if capped { t.crf_capped } else { t.crf };
                a.from("crf", say(how, &number_text(r.crf)));
            }
            RateMode::Bitrate | RateMode::Size => a.from("bitrate", say(t.kbps, &kbps.to_string())),
            RateMode::Lossless => return a.from(self.lossless_field(), say(t.lossless, "")),
            _ => return,
        }
        let Some((max, buffer)) = ceiling else { return };
        let cap = t.ceiling[usize::from(!by_quality)];
        a.from(typed("rate.maxKbps"), say(cap, &max.to_string()));
        if t.codec == "aom" && !by_quality {
            // libaom ไม่มีเพดานเป็น kbps คิดเป็นร้อยละของค่าเฉลี่ยกับมิลลิวินาที แบบเดียวกับที่ ffmpeg แปลงให้
            let share = u64::from(max) * 100 / u64::from(kbps.max(1));
            let millis = u64::from(buffer) * 1000 / u64::from(kbps.max(1));
            a.from(typed("rate.maxKbps"), [format!("--maxsection-pct={share}")]);
            a.from(typed("rate.bufKbps"), [format!("--buf-sz={millis}")]);
        } else {
            a.from(typed("rate.bufKbps"), say(t.buffer, &buffer.to_string()));
        }
    }

    /// เฟรมของไฟล์ใหม่ที่ต้องเป็นเฟรมหลักเพราะตรงต้นบท · ไม่ได้ขอได้รายการว่าง เฟรมเรตไม่คงที่นับล่วงหน้าไม่ได้ได้ None
    pub(super) fn key_frames(&self) -> Option<Vec<u64>> {
        if !self.spec.video.keys_at_chapters {
            return Some(vec![]);
        }
        let v = &self.src.video;
        let pace = self.pace();
        let fps = match self.timing {
            Timing::Constant(rate) => rate.fps(),
            Timing::Grid if pace.full => pace.grid?.fps(),
            _ => return None,
        };
        let from = self.cut.map_or(v.first, |c| self.src.start + c[0]);
        let until = self.cut.map(|c| self.src.start + c[1]);
        let times = chapters::key_times(&self.src.chapter_starts, from, until, v.fps);
        let mut at: Vec<u64> = times
            .iter()
            .filter_map(|t| t.parse().ok())
            .map(|t| timing::frame_at(t, fps))
            .collect();
        at.dedup();
        Some(at)
    }

    fn key_words(&self, e: &Engine, keys: &[u64]) -> Vec<String> {
        if keys.is_empty() {
            return vec![];
        }
        match e.tongue.keys {
            Keys::File => vec!["--qpfile".into(), KEY_FILE.into()],
            Keys::Frames => {
                let typed = self.spec.video.params.get("force-key-frames");
                let all: Vec<String> = keys
                    .iter()
                    .map(|n| format!("{n}f"))
                    .chain(typed.map(|t| with_unit(t)))
                    .collect();
                vec!["--force-key-frames".into(), all.join(",")]
            }
            Keys::No => vec![],
        }
    }
}

/// เวลาที่พิมพ์ไว้เป็นแบบที่ตัวต้นฉบับอ่าน 61.5s · ไม่มีหน่วยมันนับเป็นเลขเฟรม
fn with_unit(times: &str) -> String {
    let all: Vec<String> = typed_times(times).map(|t| format!("{t}s")).collect();
    all.join(",")
}

/// เนื้อไฟล์บอกเฟรมหลัก บรรทัดละเฟรม · I คือเฟรมหลักที่เริ่มเล่นจากตรงนั้นได้
pub(super) fn key_file(keys: &[u64]) -> String {
    keys.iter().map(|n| format!("{n} I\n")).collect()
}

#[cfg(test)]
#[path = "encode_tests.rs"]
mod tests;
