//! ตัวกรองทุกตัวกับ ffmpeg ที่แนบมาจริง รับภาพทุกชนิดโดยไม่ลดบิตเงียบ ๆ และผลเปลี่ยนไปในทางที่ควรเป็น (BUGS ข้อ 1074)
use std::path::Path;

use super::tests::{Shot, with};
use super::*;
use crate::app::testkit::{TempDir, tools};
use crate::app::tools::{run_tool_timeout, tool_succeeded};
use crate::vencode::codecs::{Codec, find};
use crate::vencode::testkit::{PATIENCE, try_all};

/// ภาพที่ได้ เรียงเฟรม จุดละสามไบต์
pub(super) struct Film {
    pub w: usize,
    pub h: usize,
    pub data: Vec<u8>,
}

impl Film {
    pub fn len(&self) -> usize {
        self.data.len() / (self.w * self.h * 3)
    }
    pub fn px(&self, frame: usize, x: usize, y: usize) -> [i32; 3] {
        let at = (frame * self.w * self.h + y * self.w + x) * 3;
        [0, 1, 2].map(|i| i32::from(self.data[at + i]))
    }
    /// ค่าเฉลี่ยของแต่ละสีในเฟรมหนึ่ง
    pub fn mean(&self, frame: usize) -> [f64; 3] {
        let size = self.w * self.h;
        let all = &self.data[frame * size * 3..(frame + 1) * size * 3];
        [0, 1, 2].map(|i| {
            all.iter()
                .skip(i)
                .step_by(3)
                .map(|v| f64::from(*v))
                .sum::<f64>()
                / size as f64
        })
    }
    pub fn light(&self, frame: usize) -> f64 {
        self.mean(frame).iter().sum::<f64>() / 3.0
    }
}

/// ผ่านกราฟแล้วแปลงเป็นสีบนจอ · source เป็นแหล่งภาพของ lavfi ขนาดกับชนิดภาพบอกใน shot.src
pub(super) fn render(source: &str, shot: &Shot) -> Film {
    render_with(source, shot, &tools())
}

/// extra คือโฟลเดอร์ที่ตัวกรองหาไฟล์ประกอบ
pub(super) fn render_with(source: &str, shot: &Shot, extra: &Path) -> Film {
    let size = shot.picture().size();
    let graph = shot.picture().graph(shot.clock, &shot.art, extra);
    let graph = format!("{graph},scale=in_color_matrix=bt709,format=rgb24");
    let input = format!(
        "{source},scale=out_color_matrix=bt709:out_range=tv,format={},setparams=colorspace=bt709:range=tv",
        shot.src.pix_fmt
    );
    let args = [
        "-v",
        "error",
        "-f",
        "lavfi",
        "-i",
        &input,
        "-vf",
        &graph,
        "-fps_mode",
        "vfr",
        "-f",
        "rawvideo",
        "-",
    ];
    let out = run_tool_timeout(&tools(), "ffmpeg", args, PATIENCE).unwrap();
    let said = String::from_utf8_lossy(&out.stderr);
    assert!(tool_succeeded("ffmpeg", &out.status), "{graph}\n{said}");
    let film = Film {
        w: size.w as usize,
        h: size.h as usize,
        data: out.stdout,
    };
    assert!(
        !film.data.is_empty() && film.data.len().is_multiple_of(film.w * film.h * 3),
        "ขนาดไม่ตรงกับที่คำนวณ {size:?} {graph}"
    );
    film
}

pub(super) fn shot(json: &str, (w, h): (u32, u32)) -> Shot {
    let mut s = Shot::of(with(json));
    (s.src.width, s.src.height) = (w, h);
    s.src.matrix = "bt709".into();
    s.src.range = "tv".into();
    s
}

const LUT: &str = "LUT_3D_SIZE 2\n1 1 1\n0 1 1\n1 0 1\n0 0 1\n1 1 0\n0 1 0\n1 0 0\n0 0 0\n";

/// ชื่อไฟล์ที่มีเครื่องหมายทุกแบบที่ ffmpeg ใช้เป็นคำสั่ง
const ODD_NAME: &str = "หนัง 'ไทย' [日本語], (วงเล็บ); 100% = ok #1";

/// ทุกตัวกรองกับภาพทุกชนิด ต้องไม่ล้ม และภาพ 10 บิตต้องไม่ถูกลดเหลือ 8 โดยไม่ได้บอก
#[test]
fn every_filter_takes_every_format() {
    let dir = TempDir::new("venc-fmt");
    let lut = dir.path().join("a.cube");
    let logo = dir.path().join("a.png");
    std::fs::write(&lut, LUT).unwrap();
    image::RgbaImage::from_pixel(40, 20, image::Rgba([200, 30, 30, 128]))
        .save(&logo)
        .unwrap();
    let as_json = |p: &Path| serde_json::to_string(&p.to_string_lossy()).unwrap();
    let mut list: Vec<String> = [
        r#"{ "scan": "deint" }"#,
        r#"{ "scan": "deint", "double": true, "onlyMarked": true }"#,
        r#"{ "scan": "deint", "deint": "yadif", "double": true }"#,
        r#"{ "scan": "ivtc" }"#,
        r#"{ "scan": "ivtcAnime", "deint": "yadif" }"#,
        r#"{ "noise": { "kind": "hqdn3d", "level": 3 } }"#,
        r#"{ "noise": { "kind": "nlmeans", "level": 3 } }"#,
        r#"{ "noise": { "kind": "bm3d", "level": 3 } }"#,
        r#"{ "deband": 3, "deblock": 3, "chroma": 3 }"#,
        r#"{ "deblock": 1, "sharpen": { "kind": "unsharp" } }"#,
        r#"{ "sharpen": { "kind": "cas" } }"#,
        r#"{ "color": { "brightness": 10, "contrast": -10, "saturation": 20, "gamma": 5 } }"#,
        r#"{ "color": { "temperature": -30, "shadows": [5, 0, 0], "mids": [0, 5, 0], "highs": [0, 0, 5] } }"#,
        r#"{ "color": { "gray": true } }"#,
        r#"{ "rotate": 90, "flip": "v" }"#,
        r#"{ "rotate": 180 }"#,
        r#"{ "rotate": 270, "flip": "h" }"#,
        r#"{ "pad": { "top": 10, "bottom": 4, "left": 2, "right": 6 } }"#,
        r#"{ "fadeIn": 0.2, "fadeOut": 0.2 }"#,
        r#"{ "fps": { "mode": "cfr", "value": "25" } }"#,
        r#"{ "fps": { "mode": "cap", "value": "12" } }"#,
        r#"{ "fps": { "mode": "smooth", "value": "60" } }"#,
        r#"{ "dedup": true, "deflicker": true }"#,
        r#"{ "deshake": true }"#,
        r#"{ "text": { "timecode": true, "corner": "br" } }"#,
    ]
    .map(String::from)
    .to_vec();
    list.push(format!(r#"{{ "lut": {} }}"#, as_json(&lut)));
    list.push("แนวตั้งพื้นเบลอ".into());
    list.push(format!(
        r#"{{ "logo": {{ "path": {}, "corner": "tr", "size": 20, "alpha": 0.5 }} }}"#,
        as_json(&logo)
    ));
    let kinds = [
        ("420", 8),
        ("420", 10),
        ("422", 8),
        ("422", 10),
        ("444", 8),
        ("444", 10),
    ];
    let all: Vec<(&String, &str, u8)> = list
        .iter()
        .flat_map(|json| kinds.map(|(chroma, bits)| (json, chroma, bits)))
        .collect();
    let bad = try_all(&all, |(json, chroma, bits)| one_format(json, chroma, *bits));
    assert!(
        bad.is_empty(),
        "{} จาก {}\n{}",
        bad.len(),
        all.len(),
        bad.join("\n")
    );
}

fn one_format(json: &str, chroma: &str, bits: u8) -> Result<(), String> {
    let blur = json == "แนวตั้งพื้นเบลอ";
    let mut s = shot(if blur { "{}" } else { json }, (160, 96));
    if blur {
        (s.spec.aspect, s.spec.aspect_fit) = ("9:16".into(), "blur".into());
    }
    let x265: &Codec = find("x265").unwrap();
    s.src.chroma = chroma.into();
    s.src.bits = bits;
    s.src.pix_fmt = planar(bits, chroma);
    s.format = Format::resolve(x265, &s.video, &s.src).unwrap();
    s.clock.secs = 0.5;
    let graph = s.picture().graph(s.clock, &s.art, &tools());
    let input = format!("testsrc2=s=160x96:r=24:d=0.5,format={}", s.src.pix_fmt);
    let args = [
        "-v", "verbose", "-f", "lavfi", "-i", &input, "-vf", &graph, "-f", "null", "-",
    ];
    let out = run_tool_timeout(&tools(), "ffmpeg", args, PATIENCE).unwrap();
    let said = String::from_utf8_lossy(&out.stderr);
    let tell = |why: &str| Err(format!("{json} {chroma} {bits} {why}\n{graph}"));
    if !tool_succeeded("ffmpeg", &out.status) {
        let last: Vec<&str> = said
            .lines()
            .filter(|l| l.contains("rror"))
            .take(3)
            .collect();
        return tell(&last.join(" / "));
    }
    // ตัวแปลงที่ ffmpeg ใส่ให้เอง บอกชนิดภาพก่อนกับหลัง
    let deep = |fmt: &str| {
        ["10", "12", "16", "p010", "x2", "xv30"]
            .iter()
            .any(|d| fmt.contains(d))
    };
    let squeezed = said
        .lines()
        .filter(|l| l.contains("[auto_scale_") && l.contains("->"))
        .filter_map(|l| {
            let mut kinds = l
                .split("fmt:")
                .skip(1)
                .map(|p| p.split(' ').next().unwrap_or(""));
            Some((kinds.next()?.to_string(), kinds.next()?.to_string()))
        })
        .find(|(from, to)| deep(from) && !deep(to));
    let told = !s.picture().eight_bit_only().is_empty();
    // ตัวที่ดูจากสำเนา 8 บิตแล้วคืนภาพจริง แปลงสำเนาเองด้วย format=
    let copy = graph.contains("[guide]format=") || graph.contains("[less]format=");
    match squeezed {
        Some((from, to)) if !told && !copy => tell(&format!("ลดบิตเงียบ {from} เป็น {to}")),
        _ => Ok(()),
    }
}

/// ภาพสี่มุมคนละสี ดูได้ว่าหมุน กลับด้าน และตัดไปทางไหน
const CORNERS: &str = "color=red:s=64x48:r=24:d=0.1[a];color=lime:s=64x48:r=24:d=0.1[b];color=blue:s=64x48:r=24:d=0.1[c];color=white:s=64x48:r=24:d=0.1[d];[a][b]hstack[t];[c][d]hstack[u];[t][u]vstack";

/// สีของจุดกลางแต่ละส่วน บนซ้าย บนขวา ล่างซ้าย ล่างขวา · R G B และ W คือขาว
fn corners(film: &Film) -> String {
    let name = |[r, g, b]: [i32; 3]| match (r > 128, g > 128, b > 128) {
        (true, true, true) => 'W',
        (true, false, false) => 'R',
        (false, true, false) => 'G',
        (false, false, true) => 'B',
        _ => '?',
    };
    let (x, y) = (film.w / 4, film.h / 4);
    [(x, y), (3 * x, y), (x, 3 * y), (3 * x, 3 * y)]
        .map(|(x, y)| name(film.px(0, x, y)))
        .iter()
        .collect()
}

#[test]
fn turning_and_flipping_move_the_picture() {
    let seen = |json: &str| {
        let film = render(CORNERS, &shot(json, (128, 96)));
        (corners(&film), film.w, film.h)
    };
    assert_eq!(seen("{}"), ("RGBW".into(), 128, 96));
    assert_eq!(seen(r#"{ "rotate": 90 }"#), ("BRWG".into(), 96, 128));
    assert_eq!(seen(r#"{ "rotate": 180 }"#), ("WBGR".into(), 128, 96));
    assert_eq!(seen(r#"{ "rotate": 270 }"#), ("GWRB".into(), 96, 128));
    assert_eq!(seen(r#"{ "flip": "h" }"#), ("GRWB".into(), 128, 96));
    assert_eq!(seen(r#"{ "flip": "v" }"#), ("BWRG".into(), 128, 96));
    assert_eq!(
        seen(r#"{ "rotate": 90, "flip": "h" }"#),
        ("RBGW".into(), 96, 128),
        "หมุนก่อนกลับด้าน"
    );
}

/// ตัดขอบแล้วมุมภาพคือจุดเดิมที่ขยับมา เติมขอบแล้วขอบดำสนิท
#[test]
fn cropping_shifts_pixels_and_padding_adds_black() {
    let source = "testsrc2=s=128x96:r=24:d=0.1";
    let whole = render(source, &shot("{}", (128, 96)));
    let mut cut = shot("{}", (128, 96));
    cut.crop = Some(Borders {
        top: 10,
        bottom: 6,
        left: 4,
        right: 20,
    });
    let part = render(source, &cut);
    assert_eq!((part.w, part.h), (104, 80));
    for (x, y) in [(0, 0), (103, 0), (0, 79), (103, 79), (50, 40)] {
        assert_eq!(part.px(0, x, y), whole.px(0, x + 4, y + 10), "{x} {y}");
    }
    let padded = render(
        source,
        &shot(
            r#"{ "pad": { "top": 8, "bottom": 2, "left": 6, "right": 0 } }"#,
            (128, 96),
        ),
    );
    assert_eq!((padded.w, padded.h), (134, 106));
    assert_eq!(padded.px(0, 3, 50), [0, 0, 0]);
    assert_eq!(padded.px(0, 60, 105), [0, 0, 0]);
    assert_eq!(padded.px(0, 6 + 50, 8 + 40), whole.px(0, 50, 40));
}

/// ไฟล์ LUT กับโลโก้ชื่อที่มีเครื่องหมายทุกแบบต้องเปิดได้ และมีผลจริง
#[test]
fn luts_and_logos_open_with_any_name() {
    let dir = TempDir::new("venc-ชื่อ");
    let place = dir.path().join(ODD_NAME);
    std::fs::create_dir_all(&place).unwrap();
    let json = |p: &Path| serde_json::to_string(&p.to_string_lossy()).unwrap();
    let lut = place.join("กลับสี 'x', [y];.cube");
    std::fs::write(&lut, LUT).unwrap();
    let source = "color=0x404040:s=320x180:r=24:d=0.1";
    let flipped = render(
        source,
        &shot(&format!(r#"{{ "lut": {} }}"#, json(&lut)), (320, 180)),
    );
    assert!(
        (flipped.light(0) - 191.0).abs() < 3.0,
        "{}",
        flipped.light(0)
    );
    let logo = place.join("โลโก้ 'a',[b];c%.png");
    image::RgbaImage::from_pixel(40, 20, image::Rgba([255, 0, 0, 255]))
        .save(&logo)
        .unwrap();
    let with_logo = |corner: &str, alpha: f64| {
        let set = format!(
            r#"{{ "logo": {{ "path": {}, "corner": "{corner}", "size": 25, "alpha": {alpha} }} }}"#,
            json(&logo)
        );
        render(source, &shot(&set, (320, 180)))
    };
    // กว้างหนึ่งในสี่ของภาพคือ 80 สูง 40 เว้นขอบ 5
    let film = with_logo("tl", 1.0);
    let plain = render(source, &shot("{}", (320, 180)));
    assert_eq!(film.len(), plain.len(), "วางโลโก้แล้วจำนวนเฟรมต้องเท่าเดิม");
    let [r, g, b] = film.px(1, 10, 10);
    assert!(r > 245 && g < 12 && b < 12, "สีโลโก้เพี้ยน {r} {g} {b}");
    assert_eq!(film.px(0, 100, 10), plain.px(0, 100, 10));
    assert_eq!(film.px(0, 10, 55), plain.px(0, 10, 55), "สัดส่วนโลโก้ผิด");
    assert!(with_logo("br", 1.0).px(0, 300, 160)[0] > 245);
    assert!(with_logo("center", 1.0).px(0, 160, 90)[0] > 245);
    let half = with_logo("tr", 0.5).px(0, 300, 20)[0];
    assert!((half - 160).abs() < 5, "ใสครึ่งหนึ่ง {half}");
}
