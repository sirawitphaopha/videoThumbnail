//! คำสั่งฝั่ง ffmpeg ถอดกับกรองภาพแล้วส่งเข้าท่อเป็น yuv4mpeg พร้อมจดเวลาของเฟรมลงไฟล์ในคำสั่งเดียวกัน (BUGS ข้อ 1154)
//! ท่อไม่มีเวลาของเฟรม จึงแยกภาพหลังกราฟเป็นสองสาย สายหนึ่งเข้าท่อ อีกสายเขียนแค่เวลา ไม่คัดลอกจุดภาพ · จดจากสตรีมของต้นฉบับแทนไม่ได้ ตัวกรองเปลี่ยนจำนวนเฟรมแล้วจะไม่ตรง
//! 🔴 หัวท่อบอกเฟรมเรตที่ตัวเข้ารหัสใช้แบ่งบิต ไฟล์จากมือถือ ffmpeg เขียนเป็น 90000 เฟรมต่อวินาที จึงนับเฟรมใหม่ตามเฟรมเรตเฉลี่ยก่อนเข้าท่อ
use super::super::args::{Pass, VideoJob, head, words};
use super::super::pieces::Line;
use super::super::timing::{Rational, Timing};

/// เวลาของทุกเฟรม ไมโครวินาทีบรรทัดละเฟรม
pub const TIMES: &str = "partial-times.txt";

/// สองสายของกราฟ
const TO_PIPE: &str = "[pipe]";
const TO_CLOCK: &str = "[clock]";

impl VideoJob<'_> {
    /// ต้องจดเวลาไหม · เฟรมเรตที่ทำให้คงที่แล้วทุกเฟรมห่างเท่ากัน บอกเฟรมเรตตอนห่อพอ
    pub(super) fn needs_times(&self) -> bool {
        !matches!(self.timing, Timing::Constant(_))
    }

    /// อาร์กิวเมนต์ของ ffmpeg ในรอบหนึ่ง
    pub(in crate::vencode) fn feed_line(&self, pass: Pass) -> Line {
        let clock = pass.writes_video() && self.needs_times();
        let mut a = Line::default();
        // ช่องผลปกติคือท่อภาพ ความคืบหน้าจึงไปทางช่องข้อผิดพลาด
        a.own(head().into_iter().map(|w| match w.as_str() {
            "pipe:1" => "pipe:2".into(),
            _ => w,
        }));
        a.own(self.input_args());
        if self.is_plain(clock) {
            a.own(self.map_args());
        }
        a.own(words("-an -sn -dn -map_metadata -1 -map_chapters -1"));
        self.feed_graph(clock, &mut a);
        a.own(match self.timing {
            // เลขเฟรมที่นับใหม่ลงช่องพอดีอยู่แล้ว
            Timing::Exact => words("-fps_mode passthrough -enc_time_base filter"),
            other => other.args(),
        });
        let v = &self.spec.video;
        let format = if v.bits == 0 && !v.chroma.is_empty() {
            "chroma"
        } else {
            "bits"
        };
        a.from(format, ["-pix_fmt".into(), self.format.pix.clone()]);
        a.own(words("-f yuv4mpegpipe -strict -1 -"));
        if clock {
            a.own(["-map".into(), TO_CLOCK.into()]);
            a.own(self.timing.args());
            // คูณพันก่อนเขียน ไฟล์ชนิดนี้เก็บแค่มิลลิวินาที
            a.own(words(
                "-c:v wrapped_avframe -bsf:v setts=pts=PTS*1000:dts=PTS*1000 -f mkvtimestamp_v2",
            ));
            a.own([TIMES.into()]);
        }
        a
    }

    /// กราฟสายเดียวใช้ -vf ได้ ไม่ต้องนับเฟรมใหม่และไม่ต้องแยกสายจดเวลา
    fn is_plain(&self, clock: bool) -> bool {
        !clock && self.timing != Timing::Exact
    }

    fn feed_graph(&self, clock: bool, a: &mut Line) {
        let count = (self.timing == Timing::Exact).then(|| self.recount());
        let tail = match (clock, count) {
            (false, None) => return self.graph_args(a),
            (false, Some(count)) => format!(",{count}{TO_PIPE}"),
            (true, None) => format!(",split{TO_PIPE}{TO_CLOCK}"),
            (true, Some(count)) => format!(",split[raw]{TO_CLOCK};[raw]{count}{TO_PIPE}"),
        };
        self.wide_graph_args(&tail, TO_PIPE, a);
    }

    /// นับเฟรมใหม่ตั้งแต่ศูนย์ ห่างเท่ากันตามเฟรมเรตเฉลี่ย ให้หัวท่อบอกเฟรมเรตที่ใกล้จริง
    fn recount(&self) -> String {
        let Rational { num, den } = Rational::near(self.pace().avg);
        let (num, den) = if num > 0 && den > 0 {
            (num, den)
        } else {
            (25, 1)
        };
        format!("settb={den}/{num},setpts=N")
    }
}

#[cfg(test)]
#[path = "feed_tests.rs"]
mod tests;
