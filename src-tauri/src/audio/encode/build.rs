//! แปลงค่าในการ์ดเป็นขั้นตอนคำสั่งทีละตัว ffmpeg ตัวเข้ารหัส และตัวรวมแท็ก
//! แยกจาก audio/encode/mod.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R7 (BUGS ข้อ 977.7) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด
use super::*;

/// ค่าในการ์ดหลังปรับตามที่ต้นทางกับชนิดไฟล์รับได้ · รอบวัดความดังกับรอบแปลงต้องใช้ชุดเดียวกัน (BUGS ข้อ 1525)
pub fn settled(spec: &EncodeSpec, src_channels: Option<u32>) -> EncodeSpec {
    // ลดช่องได้ ไม่เพิ่ม · ตั้งทีเดียวทั้งคิวลดเป็น 2.0 แล้วไฟล์ช่องเดียวเคยกลายเป็นสเตอริโอปลอม (ผู้ช่วยตรวจขั้น 10 ข้อ 18)
    let mut capped = spec.clone();
    if let (Some(c), Some(sc)) = (capped.channels, src_channels)
        && c >= sc
    {
        capped.channels = None;
    }
    // TAK เก็บได้สูงสุด 6 ช่อง (ข้อ 30)
    if capped.codec == "tak" && capped.channels.unwrap_or(src_channels.unwrap_or(2)) > 6 {
        capped.channels = Some(6);
    }
    // qaac แบบ HE-AAC รับเสียงเกิน 48 kHz ไม่ได้ ได้ไฟล์ว่าง 0 ไบต์ (ลองจริง 11 พ.ย. 2569 ต้นทาง 96 กับ 88.2 kHz ฟ้อง AudioSampleEntry: 32 bit sample rate is not supported)
    // แบบ AAC-LC ลดเป็น 48 kHz เองอยู่แล้ว · ให้ ffmpeg ลดเป็น 48 kHz ก่อนส่ง ได้ผลเท่ากับ AAC-LC (--rate auto ยังล้มที่ 80 kbps ขึ้นไป และลดอัตราสุ่มเองตามบิตเรต)
    let he = capped.codec == "aac"
        && capped.encoder == "qaac"
        && capped.s("profile", "AAC-LC") != "AAC-LC"
        && capped.s("mode", "TVBR") != "TVBR";
    if he && capped.rate.or(capped.src_rate).is_some_and(|r| r > 48000) {
        capped.rate = Some(48000);
    }
    // ALAC สูงสุด 8 ช่อง · 8 ช่องติดป้าย 7.1(wide)
    if capped.codec == "alac" && capped.channels.unwrap_or(src_channels.unwrap_or(2)) > 8 {
        capped.channels = Some(8);
    }
    capped.wide71 =
        capped.codec == "alac" && capped.channels.unwrap_or(src_channels.unwrap_or(2)) == 8;
    capped.src_channels = src_channels;
    capped
}

/// ชนิดนี้เก็บได้กี่ช่อง ไม่มีคือเก็บได้ทุกช่องของต้นทาง · MP3 เก็บได้สูงสุด 2 ช่อง AC-3 กับ E-AC-3 6 ช่อง
pub(super) fn channels_cap(spec: &EncodeSpec, src_channels: Option<u32>) -> Option<u32> {
    let most = match spec.codec.as_str() {
        "mp3" if spec.s("stereo", "Joint stereo") == "Mono" => 1,
        "mp3" => 2,
        "ac3" | "eac3" => 6,
        _ => return None,
    };
    Some(most.min(src_channels.unwrap_or(most.max(2)).max(1)))
}

/// แปลงค่าในการ์ดเป็นขั้นตอนจริง · out = ไฟล์ปลายทางในโฟลเดอร์ชั่วคราว · src_channels = ช่องของต้นทาง (MP3 รับได้ 2 ช่อง)
/// src_bits = ความลึกบิตของต้นทาง (ffprobe) · ต้นทาง 16 บิตแปลงแบบไม่เสียคุณภาพตามต้นฉบับ ได้ 16 บิต ไม่ขยายเป็น 24
pub fn build(
    spec: &EncodeSpec,
    src: &str,
    stream: u64,
    out: &str,
    src_channels: Option<u32>,
    src_bits: Option<u32>,
) -> Result<Plan, String> {
    let spec = &settled(spec, src_channels);
    // ความลึกบิต ใส่ dither เฉพาะตอนลดบิตจริง · ต้นทาง 16 บิตที่แต่งเสียงแล้วส่ง 24 บิต · ต้นทาง 32 บิตส่ง 32 หรือบอกว่าลดเป็น 24 (depth.rs)
    let depth = depth::plan(spec, src_bits);
    let native = depth::native(spec);
    // FLAC ALAC WavPack Monkey's Audio TAK อยู่ lossless.rs (แยกตอนแก้ AUDIT 2026-12-12 ข้อ 51 52 · build ยาวเกิน 200 บรรทัด)
    let (steps, piped, note): (Vec<Step>, bool, String) =
        if let Some(x) = lossless::steps(spec, src, stream, out, native, &depth) {
            x
        } else {
            lossy(spec, src, stream, out, native, src_channels)?
        };
    let note = match depth::note(&depth, src_bits, spec.src_float) {
        Some(d) => format!("{note}  {d}"),
        None => note,
    };
    let text = text_of(&steps);
    Ok(Plan {
        steps,
        piped,
        text,
        note,
    })
}

/// libopus ไม่รับผังช่องแบบแผ่น 5.1(side) ที่ AC-3 กับ DTS ใช้ · ติดป้ายเป็นผังที่รับ เสียงแต่ละช่องเท่าเดิม (BUGS ข้อ 1526)
fn opus_layout(ff: &mut Vec<String>) {
    let fit = "aformat=channel_layouts=7.1|6.1|5.1|5.0|quad|3.0|stereo|mono";
    match ff.iter().position(|a| a == "-af") {
        Some(at) => ff[at + 1] = format!("{},{fit}", ff[at + 1]),
        None => ff.extend(["-af".into(), fit.into()]),
    }
}

/// ชนิดที่เสียคุณภาพ Opus กับ MP3 ทั้งตัวเข้ารหัสของผู้ทำและของ ffmpeg · ชนิดอื่นส่งต่อ lossy_more
/// แยกจาก build ตอนแยกฟังก์ชันที่ยาวเกิน 200 บรรทัด (BUGS ข้อ 980) เนื้อโค้ดของแต่ละชนิดเดิมทุกบรรทัด
fn lossy(
    spec: &EncodeSpec,
    src: &str,
    stream: u64,
    out: &str,
    native: bool,
    src_channels: Option<u32>,
) -> Result<(Vec<Step>, bool, String), String> {
    Ok(match (spec.codec.as_str(), native, spec.encoder.as_str()) {
        ("opus", true, _) => {
            let mut ff = ff_head(src, stream, spec, false, None);
            ff_pipe_tail(&mut ff, 24);
            let mode = match spec.s("mode", "VBR").as_str() {
                "Constrained VBR" => "--cvbr",
                "Hard CBR" => "--hard-cbr",
                _ => "--vbr",
            };
            let mut e = vec![
                "--quiet".to_string(),
                "--ignorelength".into(),
                "--bitrate".into(),
                fmt_num(spec.n("bitrate", 160.0)),
                mode.into(),
                "--comp".into(),
                fmt_num(spec.n("comp", 10.0)),
                "--framesize".into(),
                fmt_num(spec.n("framesize", 20.0)),
            ];
            match spec.s("tune", "Auto").as_str() {
                "Music" => e.push("--music".into()),
                "Speech" => e.push("--speech".into()),
                _ => {}
            }
            e.extend(["-".into(), out.into()]);
            (
                vec![
                    Step {
                        tool: "ffmpeg".into(),
                        args: ff,
                    },
                    Step {
                        tool: "opusenc".into(),
                        args: e,
                    },
                ],
                true,
                "ffmpeg ถอดเสียงเป็นเสียงดิบ ส่งทางท่อให้ opusenc บีบ".into(),
            )
        }
        ("opus", false, _) => {
            let mut ff = ff_head(src, stream, spec, false, None);
            opus_layout(&mut ff);
            let vbr = match spec.s("mode", "VBR").as_str() {
                "Constrained VBR" => "constrained",
                "Hard CBR" => "off",
                _ => "on",
            };
            ff.extend([
                "-c:a".into(),
                "libopus".into(),
                "-b:a".into(),
                format!("{}k", fmt_num(spec.n("bitrate", 160.0))),
                "-vbr".into(),
                vbr.into(),
                "-compression_level".into(),
                fmt_num(spec.n("comp", 10.0)),
                "-frame_duration".into(),
                fmt_num(spec.n("framesize", 20.0)),
            ]);
            match spec.s("tune", "Auto").as_str() {
                "Music" => ff.extend(["-application".into(), "audio".into()]),
                "Speech" => ff.extend(["-application".into(), "voip".into()]),
                _ => {}
            }
            ff.extend(["-n".into(), out.into()]);
            (
                vec![Step {
                    tool: "ffmpeg".into(),
                    args: ff,
                }],
                false,
                "ffmpeg ถอดและบีบในคำสั่งเดียว ใช้ libopus ข้างใน".into(),
            )
        }
        ("mp3", true, _) => {
            let mut ff = ff_head(src, stream, spec, false, channels_cap(spec, src_channels));
            // lame รับเสียงดิบ 16 บิต
            ff.extend([
                "-c:a".into(),
                "pcm_s16le".into(),
                "-f".into(),
                "wav".into(),
                "-".into(),
            ]);
            let mut e = vec!["--quiet".to_string()];
            match spec.s("mode", "VBR").as_str() {
                "ABR" => e.extend(["--abr".into(), fmt_num(spec.n("bitrate", 192.0))]),
                "CBR" => e.extend([
                    "-b".into(),
                    fmt_num(spec.n("bitrate", 192.0)),
                    "--cbr".into(),
                ]),
                _ => e.extend(["-V".into(), fmt_num(spec.n("vbrq", 2.0))]),
            }
            let st = match spec.s("stereo", "Joint stereo").as_str() {
                "Stereo" => "s",
                "Mono" => "m",
                _ => "j",
            };
            e.extend([
                "-q".into(),
                fmt_num(spec.n("quality", 2.0)),
                "-m".into(),
                st.into(),
            ]);
            // lame รับ Lowpass เป็น kHz
            if let Some(hz) = lowpass_hz(spec) {
                e.extend(["--lowpass".into(), fmt_num(hz / 1000.0)]);
            }
            e.extend(["-".into(), out.into()]);
            (
                vec![
                    Step {
                        tool: "ffmpeg".into(),
                        args: ff,
                    },
                    Step {
                        tool: "lame".into(),
                        args: e,
                    },
                ],
                true,
                "MP3 เก็บได้สูงสุด 2 ช่อง ffmpeg รวมช่องก่อน แล้วส่งเสียงดิบให้ lame".into(),
            )
        }
        ("mp3", false, _) => {
            let mut ff = ff_head(src, stream, spec, false, channels_cap(spec, src_channels));
            ff.extend(["-c:a".into(), "libmp3lame".into()]);
            match spec.s("mode", "VBR").as_str() {
                "ABR" => ff.extend([
                    "-abr".into(),
                    "1".into(),
                    "-b:a".into(),
                    format!("{}k", fmt_num(spec.n("bitrate", 192.0))),
                ]),
                "CBR" => ff.extend([
                    "-b:a".into(),
                    format!("{}k", fmt_num(spec.n("bitrate", 192.0))),
                ]),
                _ => ff.extend(["-q:a".into(), fmt_num(spec.n("vbrq", 2.0))]),
            }
            ff.extend([
                "-compression_level".into(),
                fmt_num(spec.n("quality", 2.0)),
                "-joint_stereo".into(),
                if spec.s("stereo", "Joint stereo") == "Joint stereo" {
                    "1".into()
                } else {
                    "0".into()
                },
            ]);
            if let Some(hz) = lowpass_hz(spec) {
                ff.extend(["-cutoff".into(), fmt_num(hz)]);
            }
            ff.extend(["-n".into(), out.into()]);
            (
                vec![Step {
                    tool: "ffmpeg".into(),
                    args: ff,
                }],
                false,
                "ffmpeg ใช้ LAME ข้างใน ค่าเหมือนตัวต้นฉบับ".into(),
            )
        }
        _ => return lossy_more(spec, src, stream, out, native, src_channels),
    })
}

/// ต่อจาก lossy ชนิด AC-3 E-AC-3 และ AAC ทั้ง qaac fdkaac และของ ffmpeg · ชนิดที่ยังไม่รองรับคืนข้อผิดพลาด
/// แยกจาก build ตอนแยกฟังก์ชันที่ยาวเกิน 200 บรรทัด (BUGS ข้อ 980) เนื้อโค้ดของแต่ละชนิดเดิมทุกบรรทัด
fn lossy_more(
    spec: &EncodeSpec,
    src: &str,
    stream: u64,
    out: &str,
    native: bool,
    src_channels: Option<u32>,
) -> Result<(Vec<Step>, bool, String), String> {
    Ok(match (spec.codec.as_str(), native, spec.encoder.as_str()) {
        ("ac3" | "eac3", _, _) => {
            let mut ff = ff_head(src, stream, spec, false, channels_cap(spec, src_channels));
            let cm = match spec.s("cmix", "−4.5 dB").as_str() {
                "−3 dB" => "0.707",
                "−6 dB" => "0.500",
                _ => "0.595",
            };
            let sm = match spec.s("smix", "−6 dB").as_str() {
                "−3 dB" => "0.707",
                "Off" => "0.000",
                _ => "0.500",
            };
            let rt = match spec.s("room", "Not indicated").as_str() {
                "Large" => "large",
                "Small" => "small",
                _ => "notindicated",
            };
            ff.extend([
                "-c:a".into(),
                spec.codec.clone(),
                "-b:a".into(),
                format!("{}k", fmt_num(spec.n("bitrate", 640.0))),
                "-dialnorm".into(),
                fmt_num(spec.n("dialnorm", -31.0)),
                "-center_mixlev".into(),
                cm.into(),
                "-surround_mixlev".into(),
                sm.into(),
            ]);
            // ffmpeg ตั้งชนิดห้องได้เฉพาะคู่กับระดับเสียงห้อง (ลองแล้วขึ้น mixing_level must be set if room_type is set) · ไม่ระบุห้อง ไม่ส่งทั้งคู่
            if rt != "notindicated" {
                ff.extend([
                    "-mixing_level".into(),
                    "105".into(),
                    "-room_type".into(),
                    rt.into(),
                ]);
            }
            ff.extend(["-n".into(), out.into()]);
            (
                vec![Step {
                    tool: "ffmpeg".into(),
                    args: ff,
                }],
                false,
                format!(
                    "{} ไม่มีตัวต้นฉบับ ffmpeg บีบเอง",
                    if spec.codec == "ac3" {
                        "AC-3"
                    } else {
                        "E-AC-3"
                    }
                ),
            )
        }
        ("aac", _, "qaac") => {
            let mut ff = ff_head(src, stream, spec, false, None);
            ff_pipe_tail(&mut ff, 24);
            let mut e = vec!["--silent".to_string(), "--ignorelength".into()];
            match spec.s("mode", "TVBR").as_str() {
                "CVBR" => e.extend(["--cvbr".into(), fmt_num(spec.n("bitrate", 256.0))]),
                "ABR" => e.extend(["--abr".into(), fmt_num(spec.n("bitrate", 256.0))]),
                "CBR" => e.extend(["--cbr".into(), fmt_num(spec.n("bitrate", 256.0))]),
                _ => e.extend(["--tvbr".into(), fmt_num(spec.n("tvbr", 91.0))]),
            }
            if spec.s("profile", "AAC-LC") != "AAC-LC" && spec.s("mode", "TVBR") != "TVBR" {
                e.push("--he".into());
            }
            e.extend(["--quality".into(), fmt_num(spec.n("quality", 2.0))]);
            if let Some(hz) = lowpass_hz(spec) {
                e.extend(["--lowpass".into(), fmt_num(hz)]);
            }
            e.extend(["-".into(), "-o".into(), out.into()]);
            (
                vec![
                    Step {
                        tool: "ffmpeg".into(),
                        args: ff,
                    },
                    Step {
                        tool: "qaac64".into(),
                        args: e,
                    },
                ],
                true,
                "ffmpeg ถอดเสียงส่งทางท่อให้ qaac บีบด้วยตัวของ Apple".into(),
            )
        }
        ("aac", _, "fdkaac") => {
            let mut ff = ff_head(src, stream, spec, false, None);
            ff_pipe_tail(&mut ff, 24);
            let mut e = vec!["--silent".to_string(), "--ignorelength".into()];
            match spec.s("mode", "VBR").as_str() {
                "CBR" => e.extend(["-b".into(), fmt_num(spec.n("bitrate", 256.0))]),
                _ => e.extend(["-m".into(), fmt_num(spec.n("vbr", 5.0))]),
            }
            if spec.s("profile", "AAC-LC") != "AAC-LC" {
                e.extend(["-p".into(), "5".into()]);
            }
            if let Some(hz) = lowpass_hz(spec) {
                e.extend(["-w".into(), fmt_num(hz)]);
            }
            e.extend(["-o".into(), out.into(), "-".into()]);
            (
                vec![
                    Step {
                        tool: "ffmpeg".into(),
                        args: ff,
                    },
                    Step {
                        tool: "fdkaac".into(),
                        args: e,
                    },
                ],
                true,
                "ffmpeg ถอดเสียงส่งทางท่อให้ fdkaac บีบด้วยตัวของ Fraunhofer".into(),
            )
        }
        ("aac", _, _) => {
            // AAC ของ ffmpeg ไม่มี TVBR ใช้บิตเรตเฉลี่ย
            let mut ff = ff_head(src, stream, spec, false, None);
            ff.extend([
                "-c:a".into(),
                "aac".into(),
                "-b:a".into(),
                format!("{}k", fmt_num(spec.n("bitrate", 256.0))),
            ]);
            if let Some(hz) = lowpass_hz(spec) {
                ff.extend(["-cutoff".into(), fmt_num(hz)]);
            }
            ff.extend(["-n".into(), out.into()]);
            (
                vec![Step {
                    tool: "ffmpeg".into(),
                    args: ff,
                }],
                false,
                "AAC ของ ffmpeg ไม่มี TVBR ใช้บิตเรตเฉลี่ย".into(),
            )
        }
        (c, _, _) => return Err(format!("ยังแปลงเป็นชนิด {c} ไม่ได้")),
    })
}
