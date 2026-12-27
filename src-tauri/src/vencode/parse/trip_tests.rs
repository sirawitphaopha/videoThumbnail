//! ไปกลับ ตั้งค่าทุกตัวที่เลือกได้ → คำสั่ง → อ่านคำสั่ง ต้องได้ค่าเดิม ทุกตัวเข้ารหัส ไล่จากข้อมูลช่อง ไม่เรียก ffmpeg (BUGS ข้อ 1075)
use super::colors::{self, Tag};
use super::*;
use crate::vencode::cmds::preview;
use crate::vencode::fields::{self, Field, Kind, Usable};
use crate::vencode::spec::{EncodeJob, VideoSpec};
use crate::vencode::testkit::paper;
use crate::vencode::{presets, source::SourceInfo};

fn job(spec: &EncodeSpec) -> EncodeJob {
    EncodeJob {
        src: paper().path,
        spec: spec.clone(),
        ..EncodeJob::default()
    }
}

fn starting(encoder: &str) -> EncodeSpec {
    let mut spec = EncodeSpec::default();
    let codec = codecs::find(encoder).unwrap();
    spec.video.encoder = encoder.into();
    spec.video.rate.crf = codec.crf.default;
    if !codec.takes(&"crf".into()) {
        spec.video.rate.mode = codec.rates[0].clone();
    }
    if let Some(c) = codec.containers.iter().find(|c| **c == "mkv") {
        spec.container = (*c).into();
    }
    spec
}

/// ตั้ง → คำสั่ง → อ่านจากชุดเปล่า → คำสั่ง · คืนข้อที่ไม่ตรง
fn trip(spec: &EncodeSpec, src: &SourceInfo, what: &str) -> Option<String> {
    let text = match preview(&job(spec), src) {
        Ok(t) => t,
        Err(e) => return Some(format!("{what} สร้างคำสั่งไม่ได้ {e}")),
    };
    let mut fresh = EncodeSpec::default();
    // กล่องไฟล์กับการปรับภาพไม่ได้มาจากคำสั่ง
    fresh.container.clone_from(&spec.container);
    fresh.picture = spec.picture.clone();
    let p = parse(&text, fresh);
    let (a, b) = (&spec.video, &p.spec.video);
    let quality = |v: &VideoSpec| {
        let r = &v.rate;
        let number = match r.mode.as_str() {
            "crf" => r.crf,
            "bitrate" => f64::from(r.kbps) * 10.0 + f64::from(r.passes),
            _ => 0.0,
        };
        (r.mode.clone(), number.to_string(), r.max_kbps, r.buf_kbps)
    };
    let same = a.encoder == b.encoder
        && a.params == b.params
        && a.extra == b.extra
        && a.color == b.color
        && quality(a) == quality(b)
        && (a.bits == 0 || a.bits == b.bits)
        && (a.chroma.is_empty() || a.chroma == b.chroma);
    if !same {
        return Some(format!(
            "{what}\n  {text}\n  ตั้ง {a:?}\n  ได้ {b:?}\n  เหลือ {:?}",
            p.left
        ));
    }
    let again = preview(&job(&p.spec), src).unwrap_or_else(|e| e);
    (again != text).then(|| format!("{what} คำสั่งรอบสองไม่เหมือนเดิม\n  {text}\n  {again}"))
}

/// ตั้งแล้วคำสั่งเหมือนไม่ได้ตั้ง อ่านกลับจึงได้ว่าไม่ได้ตั้ง
fn leaves_no_trace(encoder: &str, name: &str, value: &str, src: &SourceInfo) -> bool {
    let mut spec = starting(encoder);
    let without = preview(&job(&spec), src);
    spec.video.params.insert(name.into(), value.into());
    preview(&job(&spec), src) == without
}

/// ค่าที่ลองของช่องหนึ่ง ขอบทั้งสองด้าน ทุกตัวเลือก และคำพิเศษ
fn samples(f: &Field) -> Vec<String> {
    let number = |v: f64| format!("{v}");
    let mut all: Vec<String> = f.words.iter().map(|w| w.value.clone()).collect();
    match f.kind {
        Kind::Switch => all.extend([f.on.clone(), f.off.clone()]),
        Kind::Choice => {
            all.extend(f.choices.iter().map(|c| c.value.clone()));
            if f.many {
                all.push(format!("{},{}", f.choices[1].value, f.choices[2].value));
            }
        }
        Kind::Number => {
            let min = f.span.min.unwrap_or(0.0);
            all.extend([number(min), number(f.span.max.unwrap_or(min + 10.0))]);
        }
        Kind::Parts => {
            let edge = |pick: fn(&fields::Part) -> Option<f64>| {
                let each: Vec<String> = f.parts.iter().map(|p| number(pick(p).unwrap())).collect();
                each.join(&f.join)
            };
            all.extend([edge(|p| p.span.min), edge(|p| p.span.max)]);
        }
        Kind::Matrix => {
            let cells: Vec<String> = (1..=f.size).map(|n| n.to_string()).collect();
            all.push(cells.join(","));
        }
        // ข้อความอิสระ รวมตัวที่ ffmpeg ใช้แบ่งค่า
        Kind::Text => all.extend([
            "32:27".into(),
            "0,100,q=20/200,300,b=1.5".into(),
            "a\\b'c".into(),
        ]),
        Kind::Times => all.push("0,61.5".into()),
        Kind::File => all.push("D:\\ตาราง\\a b.txt".into()),
    }
    all
}

/// ช่องที่คุมค่าหลัก ตั้งทุกแบบที่ตัวเข้ารหัสรับ
fn main_specs(encoder: &str, bind: &str) -> Vec<EncodeSpec> {
    let codec = codecs::find(encoder).unwrap();
    let start = starting(encoder);
    let edit = |change: &dyn Fn(&mut VideoSpec)| {
        let mut s = start.clone();
        change(&mut s.video);
        s
    };
    let by_bitrate = |v: &mut VideoSpec, passes| {
        v.rate.mode = "bitrate".into();
        (v.rate.kbps, v.rate.passes) = (9000, passes);
    };
    match bind {
        "rate.crf" => [
            codec.crf.min,
            codec.crf.max,
            codec.crf.default - 1.0,
            codec.crf.default + codec.crf.step,
        ]
        .iter()
        .map(|crf| edit(&|v| v.rate.crf = *crf))
        .collect(),
        "rate.kbps" => vec![edit(&|v| by_bitrate(v, 1))],
        "rate.passes" => (1..=codec.passes)
            .map(|n| edit(&|v| by_bitrate(v, n)))
            .collect(),
        "rate.lossless" if codec.takes(&"lossless".into()) => {
            vec![edit(&|v| v.rate.mode = "lossless".into())]
        }
        "rate.maxKbps" | "rate.bufKbps" => codec
            .caps
            .iter()
            .filter(|m| **m != "size")
            .flat_map(|mode| {
                let own = *mode == "crf" && matches!(codec.id, "aom" | "vp9");
                [12_000, 24_000].map(|buf| {
                    edit(&|v| {
                        by_bitrate(v, 1);
                        v.rate.mode = mode.clone();
                        // เพดานของ libaom กับ libvpx ในโหมดคุณภาพไม่มี buffer
                        (v.rate.max_kbps, v.rate.buf_kbps) = (12_000, if own { 0 } else { buf });
                    })
                })
            })
            .collect(),
        "bits" => codec.bits.iter().map(|b| edit(&|v| v.bits = *b)).collect(),
        "chroma" => codec
            .chroma
            .iter()
            .map(|c| edit(&|v| v.chroma = (*c).into()))
            .collect(),
        _ => {
            let Some(tag) = Tag::of_bind(bind) else {
                return vec![];
            };
            ["bt709", "bt2020", "smpte2084", "bt2020nc", "tv", "pc"]
                .iter()
                .filter(|c| colors::color(tag, c) == Some(**c))
                .map(|c| {
                    edit(&|v| match tag {
                        Tag::Primaries => v.color.primaries = (*c).into(),
                        Tag::Transfer => v.color.transfer = (*c).into(),
                        Tag::Matrix => v.color.matrix = (*c).into(),
                        Tag::Range => v.color.range = (*c).into(),
                    })
                })
                .collect()
        }
    }
}

#[test]
fn every_value_survives_the_trip() {
    let src = paper();
    let (mut tried, mut bad, mut silent) = (0, vec![], vec![]);
    for codec in codecs::table().codecs {
        let Some(sheet) = fields::of(codec.id) else {
            continue;
        };
        for f in sheet.fields.iter().filter(|f| f.usable == Usable::Yes) {
            for spec in main_specs(codec.id, &f.bind) {
                tried += 1;
                bad.extend(trip(&spec, &src, &format!("{} {}", codec.id, f.name)));
            }
            if !f.bind.is_empty() {
                continue;
            }
            for value in samples(f) {
                tried += 1;
                let what = format!("{} {}={value}", codec.id, f.name);
                let mut spec = starting(codec.id);
                spec.video.params.insert(f.name.clone(), value.clone());
                if f.kind == Kind::File && !f.is_word(&value) {
                    // ที่อยู่ไฟล์จากคำสั่งที่วาง ต้องไม่ลงช่อง
                    let text = preview(&job(&spec), &src).unwrap();
                    let p = parse(&text, starting(codec.id));
                    if !p.spec.video.params.is_empty() || !p.spec.video.extra.is_empty() {
                        bad.push(format!("{what} ที่อยู่ไฟล์หลุดลงช่อง"));
                    }
                    continue;
                }
                if leaves_no_trace(codec.id, &f.name, &value, &src) {
                    silent.push(what);
                } else {
                    bad.extend(trip(&spec, &src, &what));
                }
            }
        }
    }
    // -fastfirstpass ใส่เฉพาะตอนเปิด ปิดคือค่าตั้งต้นอยู่แล้ว
    assert_eq!(silent, ["x264 slow-firstpass=0"]);
    assert!(tried > 3000, "ลองแค่ {tried} ค่า");
    assert!(
        bad.is_empty(),
        "ไม่ตรง {} จาก {tried} ค่า\n{}",
        bad.len(),
        bad.iter().take(25).cloned().collect::<Vec<_>>().join("\n")
    );
}

/// ตั้งทุกช่องพร้อมกัน ค่าไม่ปนกัน
#[test]
fn all_values_at_once_survive_the_trip() {
    let src = paper();
    for codec in codecs::table().codecs {
        let Some(sheet) = fields::of(codec.id) else {
            continue;
        };
        for last in [false, true] {
            let mut spec = starting(codec.id);
            for f in &sheet.fields {
                if f.usable == Usable::Yes && f.bind.is_empty() && f.kind != Kind::File {
                    let mut all = samples(f);
                    let value = if last { all.pop() } else { Some(all.remove(0)) }.unwrap();
                    if !leaves_no_trace(codec.id, &f.name, &value, &src) {
                        spec.video.params.insert(f.name.clone(), value);
                    }
                }
            }
            let what = format!("{} ทุกช่อง", codec.id);
            assert_eq!(trip(&spec, &src, &what), None);
        }
    }
}

/// ชุดตั้งต้นทุกชุดกับตัวเข้ารหัสที่ไม่มีค่าละเอียด
#[test]
fn every_preset_survives_the_trip() {
    let src = paper();
    let mut bad = vec![];
    for preset in presets::all().unwrap() {
        let mut spec = preset.spec.clone();
        if spec.video.encoder == "copy" {
            continue;
        }
        if spec.video.rate.mode == "size" {
            // คำสั่งบอกแค่บิตเรตที่คิดแล้ว ไม่ได้บอกว่ามาจากขนาดไฟล์
            spec.video.rate.mode = "bitrate".into();
            spec.video.rate.kbps = 9000;
        }
        bad.extend(trip(&spec, &src, &preset.id));
    }
    assert!(bad.is_empty(), "{}", bad.join("\n"));
}
