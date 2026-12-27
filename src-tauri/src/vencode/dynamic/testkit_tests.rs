//! หนังตัวอย่างที่มี Dolby Vision กับ HDR10+ สร้างเองทุกเฟรมค่าไม่ซ้ำกัน (BUGS ข้อ 1169)
//! ใส่ข้อมูลด้วยโค้ดในไฟล์นี้ แล้วให้ mkvmerge เขียนกล่อง ไม่ใช้ตัวใส่ของโปรแกรม ตัวใส่ผิดเทสจึงเห็น
//! 🔴 ไม่ใช่ไฟล์จากแผ่นหรือสตรีมมิงจริง
use std::path::{Path, PathBuf};

use dolby_vision::rpu::ConversionMode;
use dolby_vision::rpu::dovi_rpu::DoviRpu;
use dolby_vision::rpu::extension_metadata::blocks::{
    ExtMetadataBlock, ExtMetadataBlockLevel1, ExtMetadataBlockLevel5, ExtMetadataBlockLevel6,
};
use dolby_vision::rpu::generate::{GenerateConfig, GenerateProfile, ShotFrameEdit, VideoShot};
use dolby_vision::rpu::vdr_dm_data::CmVersion;
use hdr10plus::metadata::{
    BezierCurve, DistributionMaxRgb, Hdr10PlusMetadata, Hdr10PlusMetadataEncOpts,
};
use serde_json::Value;

use super::hevc::split_marked;
use crate::app::testkit::tools;
use crate::app::tools::{run_tool_timeout, tool_succeeded};
use crate::vencode::testkit::{PATIENCE, ffmpeg};

/// เฟรมต่อฉาก
pub const SCENE: usize = 12;
/// ความสว่างเฉลี่ยที่ Dolby Vision จดไว้ของเฟรมแรก เฟรมถัดไปบวกทีละหนึ่ง
pub const DV_FROM: u64 = 1000;
/// ของ HDR10+
pub const PLUS_FROM: u64 = 100;
/// ขอบดำบนกับล่างที่จดไว้ในหนังตัวอย่าง
pub const BARS: u16 = 24;

pub fn plus(i: usize) -> Vec<u8> {
    let scene = (i / SCENE) as u32;
    let peak = 2000 + scene * 1500;
    let share = [1u8, 5, 10, 25, 50, 75, 90, 95, 99];
    let meta = Hdr10PlusMetadata {
        profile: "B".into(),
        itu_t_t35_country_code: 0xb5,
        itu_t_t35_terminal_provider_code: 0x3c,
        itu_t_t35_terminal_provider_oriented_code: 1,
        application_identifier: 4,
        application_version: 1,
        num_windows: 1,
        targeted_system_display_maximum_luminance: 400,
        maxscl: [peak, peak - 100, peak - 200],
        average_maxrgb: PLUS_FROM as u32 + i as u32,
        num_distribution_maxrgb_percentiles: 9,
        distribution_maxrgb: (1u32..)
            .zip(share)
            .map(|(k, percentage)| DistributionMaxRgb {
                percentage,
                percentile: 100 * k + scene,
            })
            .collect(),
        tone_mapping_flag: true,
        bezier_curve: Some(BezierCurve {
            knee_point_x: 17,
            knee_point_y: 64,
            num_bezier_curve_anchors: 9,
            bezier_curve_anchors: vec![265, 666, 741, 800, 848, 887, 920, 945, 957],
        }),
        ..Default::default()
    };
    let opts = Hdr10PlusMetadataEncOpts {
        validate: true,
        with_country_code: true,
    };
    meta.encode_with_opts(&opts).unwrap()
}

/// RPU ของทุกเฟรม · kind คือ 5 81 84 กับ 7mel 7fel ของแผ่น
pub fn rpus(kind: &str, frames: usize) -> Vec<DoviRpu> {
    let l1 = |i: usize| {
        ExtMetadataBlock::Level1(ExtMetadataBlockLevel1 {
            min_pq: 0,
            // มาตรา PQ มีแค่ 4095 หนังตัวอย่างยาวแล้วคงไว้ที่เพดาน
            max_pq: (2400 + 300 * (i / SCENE) as u16).min(4000),
            avg_pq: DV_FROM as u16 + i as u16,
        })
    };
    let shots = (0..frames)
        .step_by(SCENE)
        .map(|start| {
            let duration = SCENE.min(frames - start);
            VideoShot {
                id: start.to_string(),
                start,
                duration,
                metadata_blocks: vec![l1(start)],
                frame_edits: (0..duration)
                    .map(|k| ShotFrameEdit {
                        edit_offset: k,
                        metadata_blocks: vec![l1(start + k)],
                    })
                    .collect(),
            }
        })
        .collect();
    let mut all = GenerateConfig {
        cm_version: CmVersion::V40,
        profile: match kind {
            "5" => GenerateProfile::Profile5,
            "84" => GenerateProfile::Profile84,
            _ => GenerateProfile::Profile81,
        },
        long_play_mode: false,
        length: frames,
        source_min_pq: Some(7),
        source_max_pq: Some(3079),
        l1_avg_pq_cm_version: None,
        level5: ExtMetadataBlockLevel5::from_offsets(0, 0, BARS, BARS),
        level6: Some(ExtMetadataBlockLevel6 {
            max_display_mastering_luminance: 1000,
            min_display_mastering_luminance: 1,
            max_content_light_level: 1000,
            max_frame_average_light_level: 400,
        }),
        level254: None,
        default_metadata_blocks: vec![],
        shots,
    }
    .generate_rpu_list()
    .unwrap();
    // ffprobe ไม่พิมพ์ความสว่างรายฉาก (L1) เผาเลขเฟรมไว้ในช่องที่มันพิมพ์ให้ด้วย อ่านกลับทีละเฟรมได้โดยไม่พึ่งโค้ดของเราเอง
    for (i, rpu) in all.iter_mut().enumerate() {
        rpu.vdr_dm_data.as_mut().unwrap().source_max_pq = DV_FROM as u16 + i as u16;
    }
    if kind.starts_with('7') {
        for rpu in &mut all {
            rpu.convert_with_mode(ConversionMode::ToMel).unwrap();
            if kind == "7fel" {
                let map = rpu.rpu_data_mapping.as_mut().unwrap();
                map.nlq.as_mut().unwrap().nlq_offset = [512; 3];
            }
        }
    }
    all
}

/// หนังตัวอย่างที่จะสร้าง
#[derive(Clone, Copy)]
pub struct Sample {
    /// ว่างคือไม่มี Dolby Vision
    pub dv: &'static str,
    pub plus: bool,
    pub frames: usize,
    /// เฟรมที่ไม่มีข้อมูล จาก ถึง
    pub hole: [usize; 2],
    /// เฟรมเก็บสลับลำดับแบบหนังจริง ไม่ใช้คู่กับ hole
    pub b_frames: bool,
}

impl Default for Sample {
    fn default() -> Self {
        Self {
            dv: "81",
            plus: true,
            frames: 48,
            hole: [0, 0],
            b_frames: false,
        }
    }
}

/// เฟรมที่เก็บเป็นลำดับที่ n ขึ้นจอเป็นลำดับที่เท่าไหร่ · mkvmerge อ่านจากในภาพเอง
fn shown_order(base: &Path) -> Vec<usize> {
    let plain = base.with_extension("order.mkv");
    let run = |tool: &str, args: &[&str]| {
        let out = run_tool_timeout(&tools(), tool, args, PATIENCE).unwrap();
        assert!(tool_succeeded(tool, &out.status), "{out:?}");
        String::from_utf8(out.stdout).unwrap()
    };
    let (from, to) = (base.to_string_lossy(), plain.to_string_lossy());
    run(
        "mkvmerge",
        &["-q", "--default-duration", "0:24fps", "-o", &to, &from],
    );
    let said = run(
        "ffprobe",
        &[
            "-v",
            "error",
            "-show_entries",
            "packet=pts_time",
            "-of",
            "csv=p=0",
            &to,
        ],
    );
    std::fs::remove_file(&plain).unwrap();
    let times: Vec<f64> = said
        .lines()
        .filter_map(|l| l.trim_end_matches(',').parse().ok())
        .collect();
    let before = |at: &f64| times.iter().filter(|t| *t < at).count();
    times.iter().map(before).collect()
}

/// เวลาไม่เท่ากันแบบคลิปมือถือ times คือวินาทีของแต่ละเฟรม
pub fn with_times(film: &Path, times: &[f64]) -> PathBuf {
    let list = film.with_extension("txt");
    let lines: Vec<String> = times.iter().map(|t| format!("{:.3}", t * 1000.0)).collect();
    std::fs::write(
        &list,
        format!("# timestamp format v2\n{}\n", lines.join("\n")),
    )
    .unwrap();
    let out = film.with_extension("vfr.mkv");
    let args = [
        "-q".to_string(),
        "--timestamps".into(),
        format!("0:{}", list.display()),
        "-o".into(),
        out.display().to_string(),
        film.display().to_string(),
    ];
    let made = run_tool_timeout(&tools(), "mkvmerge", args, PATIENCE).unwrap();
    assert!(tool_succeeded("mkvmerge", &made.status), "{made:?}");
    out
}

/// สร้างไฟล์ MKV · ปกติภาพพื้นไม่มีเฟรมอ้างไปข้างหน้า ลำดับที่เก็บจึงเป็นลำดับที่ขึ้นจอ
pub fn film(dir: &Path, name: &str, s: Sample) -> PathBuf {
    let tags = match s.dv {
        "5" => "range=pc".to_string(),
        "84" => "color_primaries=bt2020:color_trc=arib-std-b67:colorspace=bt2020nc:range=tv".into(),
        _ => "color_primaries=bt2020:color_trc=smpte2084:colorspace=bt2020nc:range=tv".into(),
    };
    let base = dir.join(format!("{name}.base.hevc"));
    ffmpeg(
        &format!(
            "-f lavfi -i testsrc2=s=640x360:r=24:d={} -vf format=yuv420p10le,setparams={tags} \
             -c:v libx265 -preset ultrafast -x265-params log-level=error:bframes={}:b-adapt=0:keyint=24:repeat-headers=1:aud=1 -f hevc",
            s.frames as f64 / 24.0,
            if s.b_frames { 3 } else { 0 }
        ),
        &[],
        &base,
    );
    let order: Vec<usize> = if s.b_frames {
        shown_order(&base)
    } else {
        (0..s.frames).collect()
    };
    assert_eq!(order.is_sorted(), !s.b_frames, "ต้องสลับลำดับเมื่อขอเท่านั้น");
    let data = std::fs::read(&base).unwrap();
    let rpus = if s.dv.is_empty() {
        vec![]
    } else {
        rpus(s.dv, s.frames)
    };
    let mut out = vec![];
    let mut put = |nal: &[u8]| {
        out.extend([0, 0, 0, 1]);
        out.extend(nal);
    };
    let kind = |nal: &[u8]| (nal[0] >> 1) & 0x3f;
    let units = split_marked(&data);
    let mut frame = 0;
    for (i, nal) in units.iter().enumerate() {
        let here = !(s.hole[0]..s.hole[1]).contains(&frame);
        let opens = kind(nal) < 32 && nal[2] & 0x80 != 0;
        if opens && s.plus && here {
            put(&sei(&plus(order[frame])));
        }
        put(nal);
        let closes = kind(nal) < 32
            && units
                .get(i + 1)
                .is_none_or(|next| kind(next) >= 32 || next[2] & 0x80 != 0);
        if !closes {
            continue;
        }
        if s.dv.starts_with('7') {
            // ชั้นเสริมปลอม ดูแค่ว่าถูกตัดออก
            put(&[63 << 1, 1, 0x26, 1, 0xaf, 0x11, 0x22]);
        }
        if let Some(rpu) = order.get(frame).and_then(|n| rpus.get(*n)).filter(|_| here) {
            put(&rpu.write_hevc_unspec62_nalu().unwrap());
        }
        frame += 1;
    }
    assert_eq!(frame, s.frames, "นับเฟรมของภาพพื้นผิด");
    let full = dir.join(format!("{name}.hevc"));
    std::fs::write(&full, out).unwrap();
    let film = dir.join(format!("{name}.mkv"));
    let args = [
        "-q",
        "--default-duration",
        "0:24fps",
        "-o",
        &film.to_string_lossy(),
        &full.to_string_lossy(),
    ];
    let made = run_tool_timeout(&tools(), "mkvmerge", args, PATIENCE).unwrap();
    let said = String::from_utf8_lossy(&made.stdout).to_string();
    assert!(tool_succeeded("mkvmerge", &made.status), "{said}");
    for done in [base, full] {
        std::fs::remove_file(done).unwrap();
    }
    film
}

/// SEI ที่มี HDR10+ ก้อนเดียว เขียนเองไม่ใช้ของ hevc.rs
fn sei(text: &[u8]) -> Vec<u8> {
    let mut body = vec![4, text.len() as u8];
    body.extend(text);
    body.push(0x80);
    dolby_vision::utils::add_start_code_emulation_prevention_3_byte(&mut body);
    [&[39 << 1, 1], body.as_slice()].concat()
}

/// ค่าที่ ffmpeg ถอดได้ของทุกเฟรม เรียงตามที่ขึ้นจอ · ตัวถอดของ ffmpeg ไม่ใช่ตัวอ่านของโปรแกรม
#[derive(Debug, Default, PartialEq)]
pub struct Seen {
    pub frames: usize,
    /// ความสว่างเฉลี่ยของ Dolby Vision เฟรมไหนไม่มีข้อมูลได้ None
    pub dv: Vec<Option<u64>>,
    pub plus: Vec<Option<u64>>,
}

pub fn seen(file: &Path) -> Seen {
    let args = [
        "-v",
        "error",
        "-select_streams",
        "V:0",
        "-show_frames",
        "-show_entries",
        "frame=pts_time:frame_side_data",
        "-of",
        "json",
        &file.to_string_lossy(),
    ];
    let out = run_tool_timeout(&tools(), "ffprobe", args, PATIENCE).unwrap();
    let j: Value = serde_json::from_slice(&out.stdout).unwrap();
    let mut all = Seen::default();
    for f in j["frames"].as_array().unwrap() {
        let text = f["side_data_list"].to_string();
        let value = |key: &str| {
            let after = text.split_once(&format!("\"{key}\":"))?.1;
            let digits: String = after
                .trim_start_matches('"')
                .chars()
                .take_while(char::is_ascii_digit)
                .collect();
            digits.parse().ok()
        };
        all.frames += 1;
        all.dv.push(value("source_max_pq"));
        all.plus.push(value("average_maxrgb"));
    }
    all
}

/// ทุกเฟรมมีค่าไล่ทีละหนึ่งจากค่านี้
pub fn rising(from: u64, frames: usize) -> Vec<Option<u64>> {
    (from..).take(frames).map(Some).collect()
}

/// ข้อมูล Dolby Vision ในหัวไฟล์ โปรไฟล์ แบบภาพพื้น ชั้นเสริม และป้ายของแทร็ก
pub fn header(file: &Path) -> (String, bool, String) {
    let args = [
        "-v",
        "error",
        "-select_streams",
        "V:0",
        "-show_entries",
        "stream=codec_tag_string:stream_side_data",
        "-of",
        "json",
        &file.to_string_lossy(),
    ];
    let out = run_tool_timeout(&tools(), "ffprobe", args, PATIENCE).unwrap();
    let j: Value = serde_json::from_slice(&out.stdout).unwrap();
    let st = &j["streams"][0];
    let tag = st["codec_tag_string"].as_str().unwrap_or("").to_string();
    let none = vec![];
    let side = st["side_data_list"].as_array().unwrap_or(&none);
    let Some(dv) = side.iter().find(|s| !s["dv_profile"].is_null()) else {
        return (String::new(), false, tag);
    };
    (
        format!(
            "{}.{}",
            dv["dv_profile"], dv["dv_bl_signal_compatibility_id"]
        ),
        dv["el_present_flag"] == 1,
        tag,
    )
}
