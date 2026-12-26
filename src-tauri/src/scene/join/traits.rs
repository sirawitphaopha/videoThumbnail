//! สิ่งที่ทุกฉากต้องตรงกันจึงต่อตรง ๆ ได้ (BUGS ข้อ 1112 · แผน encode ชั้น 2.5) · ลำดับในตารางคือลำดับที่บอกเหตุผล
//! ไฟล์หนึ่งมีค่าหัวของตัวเข้ารหัสได้ชุดเดียว ฉากที่ค่าหัวไม่ตรงต่อแล้วภาพแตกตั้งแต่รอยต่อ แม้ขนาดกับชนิดเท่ากัน
use super::super::cut::film::Parts;
use super::order::told;
use crate::vencode::source::{AudioTrack, SourceInfo, SubTrack};

const HEAD: &str = "ค่าหัวของตัวเข้ารหัส";

/// หนึ่งข้อ ชื่อกับค่าให้คนอ่าน
#[derive(Clone, Debug, PartialEq)]
struct Trait {
    name: String,
    /// ค่าที่เทียบ
    value: String,
    /// คนอ่านค่านี้ไม่รู้เรื่อง บอกแค่ว่าไม่ตรง
    blind: bool,
}

/// ทุกข้อของหนังหนึ่งไฟล์
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Traits(Vec<Trait>);

impl Traits {
    pub fn of(info: &SourceInfo, parts: &Parts) -> Self {
        let mut all = Self::default();
        let v = &info.video;
        let head = |stream: u64| parts.heads.get(&stream).cloned().unwrap_or_default();
        all.add("ชนิดภาพ", codec_name(&v.codec));
        all.add("โปรไฟล์", v.profile.clone());
        all.add("ขนาดภาพ", format!("{} × {}", v.width, v.height));
        all.add("สัดส่วนจุดภาพ", square(&v.sar));
        all.add("การหมุนภาพ", format!("{} องศา", v.rotation.rem_euclid(360)));
        all.add("ความละเอียดสี", chroma_name(&v.chroma));
        all.add(
            "เฟรมเรต",
            if v.vfr {
                "ไม่คงที่".into()
            } else {
                format!("{} fps", plain(v.fps))
            },
        );
        all.add("ความลึกสี", format!("{} บิต", v.bits));
        all.add("ป้ายสี", color_name(info));
        all.add("HDR", hdr_name(&v.hdr));
        all.hide(HEAD, head(v.stream));
        all.add("จำนวนแทร็กเสียง", info.audio.len().to_string());
        for (n, track) in info.audio.iter().enumerate() {
            let name = format!("เสียงแทร็กที่ {}", n + 1);
            all.speak(&name, &track.tag.lang);
            all.add(&name, sound_name(track));
            // 🔴 ตัวถอดเชื่อขนาดบล็อกในหัวของฉากแรก ฉากที่บล็อกใหญ่กว่าเงียบทั้งฉาก (AUDIT encode ข้อ 5)
            if let Some(sizes) = parts.blocks.get(&track.stream) {
                all.add(&format!("ขนาดบล็อกของ{name}"), block_name(*sizes));
            }
            // FLAC จดจำนวนตัวอย่างของทั้งไฟล์ไว้ในหัว Opus จดช่วงเงียบ ต่างกันได้โดยไม่มีผล
            if !matches!(track.codec.as_str(), "flac" | "opus") {
                all.hide(&format!("ค่าหัวของ{name}"), head(track.stream));
            }
        }
        all.add("จำนวนแทร็กซับ", info.subs.len().to_string());
        for (n, track) in info.subs.iter().enumerate() {
            let name = format!("ซับแทร็กที่ {}", n + 1);
            all.speak(&name, &track.tag.lang);
            all.add(&name, sub_name(track));
            // หัวของ ASS คือรูปแบบตัวหนังสือ ของ VobSub คือตารางสี ใช้ของฉากแรกกับฉากอื่นแล้วหน้าตาผิด
            all.hide(&format!("รูปแบบของ{name}"), head(track.stream));
        }
        all
    }

    /// ไม่รู้ภาษาไม่ใส่ ข้อที่อีกฉากไม่มีไม่ถูกเทียบ
    fn speak(&mut self, track: &str, lang: &str) {
        if let Some(lang) = told(lang) {
            self.add(&format!("ภาษาของ{track}"), lang.into());
        }
    }

    fn add(&mut self, name: &str, value: String) {
        self.0.push(Trait {
            name: name.into(),
            value,
            blind: false,
        });
    }

    fn hide(&mut self, name: &str, value: String) {
        self.0.push(Trait {
            name: name.into(),
            value,
            blind: true,
        });
    }

    /// ทุกข้อที่ไม่ตรงกับฉากแรก · จำนวนแทร็กไม่เท่ากันแล้วข้อของแทร็กที่ขาดไม่ต้องบอกซ้ำ
    pub fn differ(&self, first: &Self) -> Vec<String> {
        let mut why = vec![];
        for own in &self.0 {
            let Some(theirs) = first.0.iter().find(|t| t.name == own.name) else {
                continue;
            };
            // ข้อก่อนหน้าทุกข้อเป็นเรื่องภาพ ต่างกันแล้วค่าหัวต่างกันแน่นอน บอกแต่ต้นเหตุ
            let known = own.name == HEAD && !why.is_empty();
            if own.value == theirs.value || known {
                continue;
            }
            // ชื่อที่ลงท้ายด้วยเลขหรืออังกฤษเว้นวรรคก่อนคำไทย
            let latin = own.name.ends_with(|c: char| c.is_ascii_alphanumeric());
            let gap = if latin { " " } else { "" };
            let name = &own.name;
            why.push(if own.blind {
                format!("{name}{gap}ไม่ตรงกับฉากแรก")
            } else {
                format!("{name}{gap}เป็น {} ฉากแรกเป็น {}", own.value, theirs.value)
            });
        }
        why
    }
}

fn codec_name(codec: &str) -> String {
    match codec {
        "h264" => "H.264".into(),
        "hevc" => "H.265".into(),
        "vvc" => "H.266".into(),
        "av1" => "AV1".into(),
        "vp9" => "VP9".into(),
        "mpeg2video" => "MPEG-2".into(),
        other => other.to_uppercase(),
    }
}

/// ไฟล์ที่ไม่บอกคือจุดภาพสี่เหลี่ยมจัตุรัส
fn square(sar: &str) -> String {
    match sar {
        "" | "0:1" => "1:1".into(),
        sar => sar.into(),
    }
}

fn chroma_name(chroma: &str) -> String {
    match chroma {
        "420" => "4:2:0".into(),
        "422" => "4:2:2".into(),
        "444" => "4:4:4".into(),
        other => other.into(),
    }
}

fn color_name(info: &SourceInfo) -> String {
    let v = &info.video;
    let full = if v.range == "pc" { " Full range" } else { "" };
    let named = match (v.primaries.as_str(), v.transfer.as_str(), v.matrix.as_str()) {
        ("bt709", "bt709", "bt709") => "BT.709".to_string(),
        ("bt2020", "smpte2084", "bt2020nc") => "BT.2020 PQ".into(),
        ("bt2020", "arib-std-b67", "bt2020nc") => "BT.2020 HLG".into(),
        ("", "", "") => "ไม่ได้ระบุ".into(),
        (primaries, transfer, matrix) => {
            let or = |text: &str| {
                if text.is_empty() {
                    "ไม่ระบุ"
                } else {
                    text
                }
                .to_string()
            };
            [primaries, transfer, matrix].map(or).join(" ")
        }
    };
    format!("{named}{full}")
}

fn hdr_name(hdr: &str) -> String {
    match hdr {
        "" => "ไม่มี",
        "hdr10" => "HDR10",
        "hdr10plus" => "HDR10+",
        "hlg" => "HLG",
        "pq" => "PQ",
        "dv" => "Dolby Vision",
        other => other,
    }
    .into()
}

fn sound_name(track: &AudioTrack) -> String {
    let codec = match track.codec.as_str() {
        "ac3" => "AC-3".into(),
        "eac3" => "E-AC-3".into(),
        "truehd" => "TrueHD".into(),
        "opus" => "Opus".into(),
        "vorbis" => "Vorbis".into(),
        other => other.to_uppercase(),
    };
    let speakers = match track.channels {
        1 => "1.0".to_string(),
        2 => "2.0".into(),
        6 => "5.1".into(),
        8 => "7.1".into(),
        n => format!("{n} ch"),
    };
    let bits = track
        .bits
        .map_or(String::new(), |bits| format!(" {bits} บิต"));
    format!("{codec} {speakers} {} Hz{bits}", track.rate)
}

fn block_name([least, most]: [u16; 2]) -> String {
    if least == most {
        most.to_string()
    } else {
        format!("{least} ถึง {most}")
    }
}

fn sub_name(track: &SubTrack) -> String {
    match track.codec.as_str() {
        "hdmv_pgs_subtitle" => "PGS".into(),
        "dvd_subtitle" => "VobSub".into(),
        "dvb_subtitle" => "DVB".into(),
        "subrip" => "SRT".into(),
        "mov_text" => "ซับของ MP4".into(),
        other => other.to_uppercase(),
    }
}

/// 23.976 ไม่มีศูนย์ท้าย
fn plain(value: f64) -> String {
    let text = format!("{value:.3}");
    text.trim_end_matches('0').trim_end_matches('.').into()
}

#[cfg(test)]
#[path = "traits_tests.rs"]
mod tests;
