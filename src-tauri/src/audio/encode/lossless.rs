//! คำสั่งของตัวแปลงแบบไม่เสียคุณภาพ FLAC ALAC WavPack Monkey's Audio TAK · build ใน mod.rs เรียก
//! แยกจาก mod.rs ตอนแก้ AUDIT 2026-12-12 ข้อ 51 52 (BUGS ข้อ 453.1 453.2 · build ยาวเกิน 200 บรรทัด) เนื้อโค้ดยกมาทั้งก้อน
//! ความลึกบิตตัดสินที่ depth.rs (16 24 หรือ 32 กับ dither) แล้วส่งเข้ามา

use super::depth::Depth;
use super::{EncodeSpec, Step, ff_head, ff_pipe_tail, fmt_num};

/// บอกตัวเข้ารหัสของ ffmpeg ว่าเก็บกี่บิต ตรงกับที่ depth.rs ตัดสินและที่บอกบนจอ · names ชื่อรูปแบบ 16 บิตกับ 32 บิตของตัวนั้น
/// ไม่บอกแล้วตัวเปลี่ยนอัตราสุ่มกับตัวลดช่องคงแบบ 16 บิตของต้นทาง จอบอก 24 บิตแต่ไฟล์ได้ 16 (BUGS ข้อ 1532)
fn keep_bits(a: &mut Vec<String>, pipe: u32, [short, long]: [&str; 2]) {
    let format = if pipe == 16 { short } else { long };
    a.extend(["-sample_fmt".into(), format.into()]);
}

/// ขั้นตอน ส่งทางท่อไหม คำอธิบายใต้คำสั่ง · ชนิดที่ไม่ใช่แบบไม่เสียคุณภาพคืน None ให้ build ทำต่อ
pub(super) fn steps(
    spec: &EncodeSpec,
    src: &str,
    stream: u64,
    out: &str,
    native: bool,
    depth: &Depth,
) -> Option<(Vec<Step>, bool, String)> {
    let (dither16, pipe) = (depth.dither16, depth.pipe);
    let pcm16 = pipe == 16;
    Some(match (spec.codec.as_str(), native) {
        ("flac", true) => {
            let mut ff = ff_head(src, stream, spec, dither16, None);
            ff_pipe_tail(&mut ff, pipe);
            let mut e = vec![
                "--silent".to_string(),
                "--ignore-chunk-sizes".into(),
                format!("-{}", fmt_num(spec.n("level", 8.0))),
                "-j".into(),
                fmt_num(spec.n("threads", 4.0)),
            ];
            let block = spec.n("block", 0.0);
            if block >= 16.0 {
                e.extend(["-b".into(), fmt_num(block)]);
            }
            if spec.on("verify", true) {
                e.push("-V".into());
            }
            e.extend(["-".into(), "-o".into(), out.into()]);
            (
                vec![
                    Step {
                        tool: "ffmpeg".into(),
                        args: ff,
                    },
                    Step {
                        tool: "flac".into(),
                        args: e,
                    },
                ],
                true,
                if dither16 {
                    "ลดเป็น 16 บิตที่ ffmpeg ก่อน ใส่ dither ให้".into()
                } else if pcm16 {
                    "ต้นทาง 16 บิต ffmpeg ส่งเสียงดิบ 16 บิตให้ flac ครบทุกบิต".into()
                } else {
                    format!(
                        "ffmpeg ส่งเสียงดิบ {pipe} บิตให้ flac{}",
                        if depth.altered || depth.cut24 || pipe == 32 {
                            ""
                        } else {
                            " ครบทุกบิต"
                        }
                    )
                },
            )
        }
        ("flac", false) => {
            let mut ff = ff_head(src, stream, spec, dither16, None);
            ff.extend([
                "-c:a".into(),
                "flac".into(),
                "-compression_level".into(),
                fmt_num(spec.n("level", 8.0)),
            ]);
            let block = spec.n("block", 0.0);
            if block >= 16.0 {
                ff.extend(["-frame_size".into(), fmt_num(block)]);
            }
            keep_bits(&mut ff, pipe, ["s16", "s32"]);
            ff.extend(["-n".into(), out.into()]);
            (
                vec![Step {
                    tool: "ffmpeg".into(),
                    args: ff,
                }],
                false,
                "FLAC ของ ffmpeg ไม่มีช่อง Threads กับ Verify".into(),
            )
        }
        // ALAC ด้วย refalac (ชุดเดียวกับ qaac ไม่ต้องใช้ไฟล์ของ Apple) · ไม่มีระดับการบีบ มีแค่โหมดเร็ว (พี่กันสั่ง 10 พ.ย. 2569)
        ("alac", true) => {
            let mut ff = ff_head(src, stream, spec, dither16, None);
            ff_pipe_tail(&mut ff, pipe);
            let mut e = vec!["--silent".to_string(), "--ignorelength".into()];
            if spec.s("speed", "Normal") == "Fast" {
                e.push("--fast".into());
            }
            e.extend(["-".into(), "-o".into(), out.into()]);
            (
                vec![
                    Step {
                        tool: "ffmpeg".into(),
                        args: ff,
                    },
                    Step {
                        tool: "refalac64".into(),
                        args: e,
                    },
                ],
                true,
                if dither16 {
                    "ลดเป็น 16 บิตที่ ffmpeg ก่อน ใส่ dither แล้วส่งให้ refalac".into()
                } else {
                    "ffmpeg ถอดเสียงส่งทางท่อให้ refalac บีบเป็น ALAC".into()
                },
            )
        }
        ("alac", false) => {
            let mut ff = ff_head(src, stream, spec, dither16, None);
            ff.extend(["-c:a".into(), "alac".into()]);
            if spec.s("speed", "Normal") == "Fast" {
                ff.extend(["-compression_level".into(), "1".into()]);
            }
            keep_bits(&mut ff, pipe, ["s16p", "s32p"]);
            ff.extend(["-n".into(), out.into()]);
            (
                vec![Step {
                    tool: "ffmpeg".into(),
                    args: ff,
                }],
                false,
                "ALAC ของ ffmpeg ผลเหมือนกัน ไฟล์ใหญ่กว่าเล็กน้อย".into(),
            )
        }
        // WavPack Monkey's Audio TAK แยกไป steps_more (BUGS ข้อ 980 ฟังก์ชันยาวเกิน 200 บรรทัด)
        _ => return steps_more(spec, src, stream, out, native, depth),
    })
}

/// ต่อจาก steps ชนิด WavPack Monkey's Audio TAK · แยกตอนแยกฟังก์ชันที่ยาวเกิน 200 บรรทัด (BUGS ข้อ 980) เนื้อโค้ดเดิม
fn steps_more(
    spec: &EncodeSpec,
    src: &str,
    stream: u64,
    out: &str,
    native: bool,
    depth: &Depth,
) -> Option<(Vec<Step>, bool, String)> {
    let (dither16, pipe) = (depth.dither16, depth.pipe);
    let pcm16 = pipe == 16;
    Some(match (spec.codec.as_str(), native) {
        ("wv", true) => {
            let mut ff = ff_head(src, stream, spec, dither16, None);
            ff_pipe_tail(&mut ff, pipe);
            let mut e = vec!["-q".to_string(), "-i".into()];
            match spec.s("mode", "Normal").as_str() {
                "Fast" => e.push("-f".into()),
                "High" => e.push("-h".into()),
                "Very High" => e.push("-hh".into()),
                _ => {}
            }
            let x = spec.n("extra", 0.0) as i64;
            if x > 0 {
                e.push(format!("-x{x}"));
            }
            if spec.on("verify", false) {
                e.push("-v".into());
            }
            e.extend(["-".into(), "-o".into(), out.into()]);
            (
                vec![
                    Step {
                        tool: "ffmpeg".into(),
                        args: ff,
                    },
                    Step {
                        tool: "wavpack".into(),
                        args: e,
                    },
                ],
                true,
                "ffmpeg ถอดเสียงส่งทางท่อให้ wavpack บีบ".into(),
            )
        }
        ("wv", false) => {
            let mut ff = ff_head(src, stream, spec, dither16, None);
            let cl = match spec.s("mode", "Normal").as_str() {
                "Fast" => 1,
                "High" => 3,
                "Very High" => 4,
                _ => 2,
            };
            ff.extend([
                "-c:a".into(),
                "wavpack".into(),
                "-compression_level".into(),
                cl.to_string(),
            ]);
            // ต้นทางเกิน 16 บิตให้ ffmpeg เลือกตามต้นทางเอง ตัวนี้เก็บ 32 บิตกับ float ได้ (depth.rs)
            if pcm16 || depth.src16 {
                keep_bits(&mut ff, pipe, ["s16p", "s32p"]);
            }
            if depth.src16 && !pcm16 {
                // ไม่บอกแล้วเก็บครบ 32 บิต ไฟล์ใหญ่ขึ้นเปล่า ๆ
                ff.extend(["-bits_per_raw_sample".into(), pipe.to_string()]);
            }
            ff.extend(["-n".into(), out.into()]);
            (
                vec![Step {
                    tool: "ffmpeg".into(),
                    args: ff,
                }],
                false,
                "WavPack ของ ffmpeg ไม่มี Hybrid กับ Verify".into(),
            )
        }
        // Monkey's Audio กับ TAK ใช้เฉพาะหน้าแปลงเสียง (ใส่ในไฟล์หนังไม่ได้) · ไม่มีตัวสำรองของ ffmpeg (ffmpeg อ่านได้อย่างเดียว เขียนไม่ได้)
        ("ape", _) => {
            let mut ff = ff_head(src, stream, spec, dither16, None);
            ff_pipe_tail(&mut ff, pipe);
            let threads = std::thread::available_parallelism().map_or(2, |n| n.get().min(8));
            let e = vec![
                "--level".to_string(),
                crate::audio::ape::level_of(&spec.s("level", "Normal")).to_string(),
                "--threads".into(),
                threads.to_string(),
                out.into(),
            ];
            (vec![Step { tool: "ffmpeg".into(), args: ff }, Step { tool: "MACDll64".into(), args: e }], true,
             "ffmpeg ถอดเสียงส่งทางท่อให้ MACDll64.dll (Monkey's Audio) บีบในโปรแกรม  ชุดของผู้ทำไม่มีตัวแปลงแบบคำสั่ง".into())
        }
        ("tak", _) => {
            let mut ff = ff_head(src, stream, spec, dither16, None);
            ff_pipe_tail(&mut ff, pipe);
            let ev = match spec.s("eval", "Normal").as_str() {
                "Extra" => "e",
                "Max" => "m",
                _ => "",
            };
            let e = vec![
                "-e".to_string(),
                format!("-p{}{ev}", fmt_num(spec.n("preset", 2.0))),
                "-ihs".into(),
                "-".into(),
                out.into(),
            ];
            (
                vec![
                    Step {
                        tool: "ffmpeg".into(),
                        args: ff,
                    },
                    Step {
                        tool: "Takc".into(),
                        args: e,
                    },
                ],
                true,
                "ffmpeg ถอดเสียงส่งทางท่อให้ Takc บีบ  Takc แตกจากชุด TAK 2.3.3 ที่แนบมา".into(),
            )
        }
        _ => return None,
    })
}
