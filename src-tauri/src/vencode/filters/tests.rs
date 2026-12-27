//! ลำดับของกราฟกับข้อความของตัวกรองแต่ละตัว ไม่เรียกเครื่องมือ · ผลบนภาพจริงอยู่ real_tests.rs
use std::path::PathBuf;

use super::*;
use crate::vencode::picture::PictureFilters;
use crate::vencode::timing::Rational;

pub(super) fn movie(w: u32, h: u32) -> VideoTrack {
    VideoTrack {
        width: w,
        height: h,
        sar: "1:1".into(),
        chroma: "420".into(),
        pix_fmt: "yuv420p".into(),
        bits: 8,
        fps: 24.0,
        avg_fps: 24.0,
        peak_fps: 24.0,
        rate: Rational { num: 24, den: 1 },
        ..Default::default()
    }
}

pub(super) fn eight() -> Format {
    Format {
        bits: 8,
        chroma: "420".into(),
        pix: "yuv420p".into(),
    }
}

/// ค่าของ filters เป็น JSON แบบที่หน้าจอส่ง
pub(super) fn with(json: &str) -> PictureSpec {
    PictureSpec {
        filters: serde_json::from_str::<PictureFilters>(json).unwrap(),
        ..PictureSpec::default()
    }
}

pub(super) struct Shot {
    pub video: VideoSpec,
    pub spec: PictureSpec,
    pub crop: Option<Borders>,
    pub src: VideoTrack,
    pub format: Format,
    pub clock: Clock,
    pub art: Art,
}

impl Shot {
    pub fn of(spec: PictureSpec) -> Self {
        Self {
            video: VideoSpec::default(),
            spec,
            crop: None,
            src: movie(1920, 1080),
            format: eight(),
            clock: Clock {
                secs: 100.0,
                ..Clock::default()
            },
            art: Art::default(),
        }
    }
    pub fn picture(&self) -> Picture<'_> {
        Picture {
            video: &self.video,
            spec: &self.spec,
            crop: self.crop,
            burns: self.art != Art::default(),
            src: &self.src,
            format: &self.format,
        }
    }
    pub fn graph(&self) -> String {
        self.picture()
            .graph(self.clock, &self.art, &PathBuf::from("D:\\เครื่องมือ"))
    }
}

/// ตำแหน่งของแต่ละขั้นในกราฟต้องเรียงตามนี้ ทุกขั้นต้องมี
fn in_order(graph: &str, steps: &[&str]) {
    let mut rest = graph;
    for step in steps {
        let after = rest.split_once(step).map(|(_, after)| after);
        rest = after.unwrap_or_else(|| panic!("ไม่มี {step} หลังขั้นก่อนหน้า\n{graph}"));
    }
}

#[test]
fn every_step_sits_where_it_was_agreed() {
    let mut shot = Shot::of(with(
        r#"{ "scan": "deint", "deblock": 2, "dedup": true, "deshake": true, "deflicker": true, "noise": { "kind": "hqdn3d" },
             "chroma": 1, "rotate": 90, "flip": "h", "deband": 3, "sharpen": { "kind": "cas" }, "color": { "brightness": 5, "temperature": 20 },
             "lut": "C:\\สี\\a.cube", "fps": { "mode": "cfr", "value": "25" }, "logo": { "path": "D:\\l.png" }, "text": { "timecode": true },
             "fadeIn": 1, "fadeOut": 2, "pad": { "top": 10, "bottom": 10 } }"#,
    ));
    shot.spec.short = 720;
    shot.crop = Some(Borders {
        top: 138,
        bottom: 134,
        left: 6,
        right: 10,
    });
    shot.src.matrix = "bt709".into();
    in_order(
        &shot.graph(),
        &[
            "setpts=PTS-STARTPTS,",
            "bwdif=mode=send_frame:deint=all",
            "deblock=",
            "crop=1904:808:6:138",
            "mpdecimate",
            "deshake",
            "deflicker",
            "hqdn3d",
            "chromanr",
            "transpose=clock",
            "hflip",
            "scale=720:1696:flags=lanczos",
            "setsar=1",
            "format=yuv420p,deband",
            "cas=0.3",
            "lutyuv=",
            "colortemperature",
            "lut3d=file=C\\\\:/สี/a.cube",
            "fps=fps=25",
            "movie=filename=D\\\\:/l.png",
            "drawtext=",
            "fade=t=in",
            "fade=t=out",
            "pad=720:1716:0:10",
            "format=yuv420p",
        ],
    );
}

/// ภาพ HDR แปลงเป็นภาพธรรมดาหลังลดนอยส์ ก่อนหมุนและก่อนแตะสี
#[test]
fn hdr_is_converted_before_colour_work() {
    let mut shot = Shot::of(with(
        r#"{ "noise": { "kind": "hqdn3d" }, "rotate": 180, "color": { "contrast": 10 } }"#,
    ));
    shot.video.hdr = "sdr".into();
    shot.src.hdr = "hdr10".into();
    shot.src.transfer = "smpte2084".into();
    shot.src.bits = 10;
    in_order(
        &shot.graph(),
        &[
            "hqdn3d",
            "tonemap=",
            "hflip,vflip",
            "format=yuv420p,lutyuv=",
            "format=yuv420p",
        ],
    );
    assert!(shot.picture().light().is_empty(), "แปลงแล้วไม่ใช่ HDR");
}

/// ที่อยู่ไฟล์กับข้อความต้องผ่านการถอดสองชั้นของ ffmpeg (ลองกับของจริงอยู่ real_tests.rs)
#[test]
fn special_letters_are_escaped_twice() {
    assert_eq!(path_value("D:\\ก ข\\a.ass"), "D\\\\:/ก ข/a.ass");
    assert_eq!(escape("it's [a],b;c"), "it\\\\\\'s \\[a\\]\\,b\\;c");
    assert_eq!(escape("%{pts:hms}"), "%{pts\\\\:hms}");
}

/// ภาพตัวอย่างกับการลองคาดขนาดเริ่มกลางเรื่อง ต่างจากงานจริงแค่ก้าวแรก
#[test]
fn starting_midway_only_changes_the_clock() {
    let mut shot = Shot::of(with(
        r#"{ "fadeOut": 2, "fps": { "mode": "cfr", "value": "25" } }"#,
    ));
    let whole = shot.graph();
    shot.clock.lead = 41.7;
    let part = shot.graph();
    let rest = |g: &str| g.split_once(',').unwrap().1.to_string();
    assert_eq!(rest(&whole), rest(&part));
    assert!(
        part.starts_with("setpts=round(PTS-STARTPTS+41.700000/TB),"),
        "{part}"
    );
}

/// ไฟล์ที่ไม่ติดป้ายตารางสี ติดให้เฉพาะระหว่างแตะสี แล้วเอาออก ไฟล์ใหม่ไม่มีป้ายที่ต้นฉบับไม่มี
#[test]
fn a_guessed_matrix_never_leaves_the_graph() {
    let mut shot = Shot::of(with(r#"{ "color": { "temperature": 20 } }"#));
    let g = shot.graph();
    in_order(
        &g,
        &[
            "setparams=colorspace=bt709",
            "colortemperature",
            "setparams=colorspace=unknown",
        ],
    );
    shot.src.width = 720;
    shot.src.height = 480;
    assert!(
        shot.graph().contains("setparams=colorspace=smpte170m"),
        "ภาพ SD ใช้ตารางของทีวีเดิม"
    );
    shot.src.matrix = "bt709".into();
    assert!(!shot.graph().contains("setparams"), "ติดป้ายแล้วไม่ต้องเดา");
    shot.spec = PictureSpec::default();
    shot.src.matrix = String::new();
    assert!(!shot.graph().contains("setparams"), "ไม่ได้แตะสี ไม่ต้องติดอะไร");
}

/// 🔴 RGB ต้องบอกตารางสีก่อนตัวกรองอื่น ไม่บอกแล้ว ffmpeg ใช้ BT.601 กับภาพ HD (AUDIT encode ข้อ 68)
#[test]
fn rgb_turns_into_a_known_matrix_first() {
    let mut shot = Shot::of(with(r#"{ "color": { "temperature": 20 } }"#));
    shot.src.chroma = "rgb".into();
    shot.src.matrix = "gbr".into();
    shot.src.range = "pc".into();
    let turn =
        |m: &str, r: &str| format!("scale=out_color_matrix={m}:out_range={r},format=yuv444p");
    in_order(
        &shot.graph(),
        &[
            "setpts",
            &turn("bt709", "tv"),
            "colortemperature",
            "format=yuv420p",
        ],
    );
    shot.src.matrix.clear();
    assert!(
        !shot.graph().contains("colorspace=unknown"),
        "ป้ายต้องอยู่ถึงไฟล์"
    );
    (shot.src.width, shot.src.height) = (640, 360);
    assert!(shot.graph().contains(&turn("bt470bg", "tv")), "ภาพ SD");
    shot.video.color.matrix = "bt709".into();
    shot.video.color.range = "pc".into();
    assert!(shot.graph().contains(&turn("bt709", "pc")), "ตามป้ายที่ตั้งเอง");
    shot.src.transfer = "smpte2084".into();
    shot.src.hdr = "hdr10".into();
    shot.video.color = Default::default();
    assert!(shot.graph().contains(&turn("bt2020nc", "tv")));
    shot.format.chroma = "rgb".into();
    shot.format.pix = "gbrp".into();
    assert!(
        !shot.graph().contains("out_color_matrix"),
        "เก็บเป็น RGB ไม่ต้องแปลง"
    );
}

/// ภาพ 8 บิตที่เก็บเป็น 10 บิต ยกบิตก่อนเกลี่ยสี ไม่งั้นแถบสียังเป็นขั้น
#[test]
fn deband_works_at_the_depth_it_will_be_stored() {
    let mut shot = Shot::of(with(r#"{ "deband": 3 }"#));
    shot.src.matrix = "bt709".into();
    shot.format = Format {
        bits: 10,
        chroma: "420".into(),
        pix: "yuv420p10le".into(),
    };
    assert!(
        shot.graph().contains("format=yuv420p10le,deband="),
        "{}",
        shot.graph()
    );
}

/// ตัวที่ทำได้แค่ 8 บิตอยู่หลังแปลง HDR ไม่งั้นภาพ HDR เหลือ 8 บิตก่อนแล้วค่อยยืดกลับ สีเป็นแถบ (BUGS ข้อ 1235)
#[test]
fn eight_bit_steps_come_after_the_hdr_conversion() {
    let mut shot = Shot::of(with(
        r#"{ "noise": { "kind": "nlmeans" }, "deshake": true, "deflicker": true, "rotate": 180 }"#,
    ));
    let plain = ["deshake", "deflicker", "nlmeans", "hflip"];
    in_order(&shot.graph(), &plain);
    shot.video.hdr = "sdr".into();
    shot.src.hdr = "hdr10".into();
    shot.src.transfer = "smpte2084".into();
    shot.src.bits = 10;
    in_order(
        &shot.graph(),
        &["deflicker", "tonemap=", "deshake", "nlmeans", "hflip"],
    );
}
