//! งานรวมไฟล์ แปลงชนิดเสียงก่อนรวม (ช่วงที่นานสุด) · ไฟล์ที่แปลงอยู่โฟลเดอร์ชั่วคราว รวมเสร็จแล้วลบเอง (guards)
//! แยกจาก merge/run.rs produce ตอนแก้ AUDIT 2026-12-12 ข้อ 52 (BUGS ข้อ 453.2 · produce ยาวเกิน 200 บรรทัด) เนื้อโค้ดยกมาทั้งก้อน
use super::*;
use crate::app::outfile::TempFile;
/// ตัวบอกความคืบหน้า (ขั้น เปอร์เซ็นต์ เวลาที่เหลือ ขั้นถัดไป) · ตั้งชื่อชนิดให้ clippy type_complexity (BUGS ข้อ 500)
pub(crate) type EmitFn<'a> = &'a dyn Fn(&str, f64, Option<f64>, Option<&str>);

/// ของงานรวมที่ตัวแปลงเสียงใช้ · รวมเป็นก้อนเดียว ไม่ต้องติดป้ายอนุญาตอาร์กิวเมนต์เยอะ
pub(crate) struct ConvJob<'a> {
    pub tools: &'a Path,
    pub work: &'a Path,
    pub stop: &'a dyn Fn() -> bool,
    pub emit: EmitFn<'a>,
    pub untouched: &'a str,
}

fn seconds(v: &Value) -> Option<f64> {
    v.as_str()?.parse().ok()
}

/// เวลาที่ไฟล์ใหม่นับเป็นศูนย์ เทียบเวลาในไฟล์ต้นทาง (วินาที)
#[derive(Clone, Copy, Default, Debug, PartialEq)]
struct Origin {
    /// จุดเริ่มถ้าใส่แทร็กเดิมทุกแทร็กโดยไม่แปลง
    base: f64,
    /// แทร็กที่เริ่มก่อนเพื่อนถูกแทนด้วยเสียงที่แปลง เครื่องมือรวมจะดึงแทร็กที่เหลือมาข้างหน้าเท่านี้ ต้องเลื่อนคืน
    pulled: f64,
}

fn start_of(probe: &Value, stream: u64) -> Option<f64> {
    let streams = probe["streams"].as_array()?;
    let s = streams
        .iter()
        .find(|s| s["index"].as_u64() == Some(stream))?;
    seconds(&s["start_time"])
}

/// kept แทร็กที่ใส่ไฟล์ใหม่ตรง ๆ · gone แทร็กที่ถูกแทนด้วยเสียงที่แปลง
/// จุดเริ่มต่างกันตามเครื่องมือกับชนิดไฟล์ (ลองกับไฟล์จริง 1 ม.ค. 2570 BUGS ข้อ 1518)
/// mkvmerge คงเวลาของ MKV ไว้ตามเดิม · MP4 นับจากแทร็กแรกที่ยังเก็บไว้ · ที่เหลือนับจากแทร็กแรกของไฟล์
/// ffmpeg นับจากแทร็กแรกของไฟล์ · ยกเว้น TS MPG OGM ที่เวลาในไฟล์ไม่ต่อเนื่องได้ นับจากแทร็กแรกที่ยังเก็บไว้
fn origin(probe: &Value, kept: &[u64], gone: &[u64], mp4_out: bool) -> Origin {
    let kind = probe["format"]["format_name"].as_str().unwrap_or("");
    let by_kept = if mp4_out {
        kind.contains("mpeg") || kind == "ogg"
    } else {
        kind.contains("mp4")
    };
    if by_kept {
        let first = |list: &[u64]| {
            list.iter()
                .filter_map(|i| start_of(probe, *i))
                .reduce(f64::min)
        };
        let (left, out) = (first(kept), first(gone));
        let base = left.into_iter().chain(out).reduce(f64::min).unwrap_or(0.0);
        return Origin {
            base,
            pulled: left.map_or(0.0, |l| l - base),
        };
    }
    let whole = || seconds(&probe["format"]["start_time"]).unwrap_or(0.0);
    Origin {
        base: if !mp4_out && kind.contains("matroska") {
            0.0
        } else {
            whole()
        },
        pulled: 0.0,
    }
}

/// ไฟล์เสียงที่แปลงแล้ว เครื่องมือรวมวางให้เริ่มที่วินาทีเท่าไหร่เอง · mkvmerge คงเวลาเริ่มของ Opus กับ MKA ที่เหลือวางที่ศูนย์ทั้งหมด
fn start_kept(tools: &Path, file: &Path, mp4_out: bool) -> Result<f64, String> {
    let keeps = file.extension().is_some_and(|e| e == "opus" || e == "mka");
    if mp4_out || !keeps {
        return Ok(0.0);
    }
    Ok(seconds(&ffprobe_json(tools, file)?["streams"][0]["start_time"]).unwrap_or(0.0))
}

/// จุดเริ่มของทุกไฟล์ต้นทางที่มีเสียงให้แปลง กับผลอ่านไฟล์นั้น
fn origins(
    tools: &Path,
    tracks: &[Track],
    mp4_out: bool,
) -> Result<HashMap<String, (Value, Origin)>, String> {
    let converts = |t: &Track| t.keep && t.kind == "audio" && t.convert.is_some();
    let replaced = |t: &Track| converts(t) && !(t.in_movie && t.pair);
    let mut out = HashMap::new();
    for t in tracks.iter().filter(|t| converts(t)) {
        if out.contains_key(&t.src) {
            continue;
        }
        let of = |pick: &dyn Fn(&Track) -> bool| -> Vec<u64> {
            let mine = tracks.iter().filter(|x| x.src == t.src && x.keep);
            mine.filter(|x| pick(x)).filter_map(|x| x.ff).collect()
        };
        let probe = ffprobe_json(tools, Path::new(&t.src))?;
        let o = origin(&probe, &of(&|x| !replaced(x)), &of(&replaced), mp4_out);
        out.insert(t.src.clone(), (probe, o));
    }
    Ok(out)
}

/// แปลงเสียงทุกแทร็กที่ตั้งแปลง คืนรายการแทร็กใหม่ · แทร็กในหนังแบบเพิ่มคู่ เก็บแทร็กเดิมไว้ แทร็กใหม่ต่อท้ายแทร็กเดิม · แบบแทนที่และไฟล์ที่เพิ่ม ใช้แทร็กใหม่แทน
pub(crate) fn convert_audio(
    job: &ConvJob,
    tracks: Vec<Track>,
    movie_duration: Option<f64>,
    mp4_out: bool,
    notes: &mut Vec<String>,
    guards: &mut Vec<TempFile>,
) -> Result<Vec<Track>, ApplyProblem> {
    let ConvJob {
        tools,
        work,
        stop,
        emit,
        untouched,
    } = *job;
    // แปลงชนิดเสียงก่อนรวม (ช่วงที่นานสุด) · ไฟล์ที่แปลงอยู่โฟลเดอร์ชั่วคราว รวมเสร็จแล้วลบเอง
    // แทร็กในหนังแบบเพิ่มคู่ เก็บแทร็กเดิมไว้ แทร็กใหม่ต่อท้ายแทร็กเดิม · แบบแทนที่และไฟล์ที่เพิ่ม ใช้แทร็กใหม่แทน
    let total_conv = tracks
        .iter()
        .filter(|t| t.keep && t.kind == "audio" && t.convert.is_some())
        .count();
    if total_conv == 0 {
        return Ok(tracks);
    }
    {
        // ตัวแปลงที่ใส่เองในโฟลเดอร์ตัวแปลง (qaac fdkaac หรือรุ่นใหม่กว่า) · ไม่มีโฟลเดอร์ก็ใช้ตัวที่แนบมา
        let user = std::env::var_os("LOCALAPPDATA")
            .map(|d| {
                PathBuf::from(d)
                    .join(crate::app::rename::NEW_NAME)
                    .join(crate::app::rename::ENC_DIR)
            })
            .unwrap_or_default();
        let encs = crate::audio::encode::status(tools, &user);
        let mut n = 0;
        let mut list = vec![];
        let origins = origins(tools, &tracks, mp4_out)
            .map_err(|e| fail("tool", "อ่านเวลาเริ่มของเสียงไม่ได้", vec![e, untouched.into()]))?;
        for t in tracks {
            let Some(spec) = t.convert.clone().filter(|_| t.keep && t.kind == "audio") else {
                list.push(t);
                continue;
            };
            n += 1;
            let out = work.join(format!(
                "merge-conv-{}.{}",
                crate::cover::poster_image::unique(),
                spec.ext()
            ));
            let mut spec = spec;
            spec.src_rate = t.rate.map(|r| r as u32);
            spec.src_float = t.codec.starts_with("pcm_f");
            // ความดังมาตรฐาน วัดทั้งแทร็กก่อนหนึ่งรอบ รอบแปลงปรับแบบเส้นตรง (BUGS ข้อ 438.4)
            if spec.loudnorm {
                let ph = format!("กำลังวัดความดังเสียง {} จาก {total_conv}", n);
                emit(&ph, 0.0, None, Some("แปลงเสียง"));
                let sk = spec
                    .speed
                    .map_or(1.0, |[a, b]| if a > 0.0 && b > 0.0 { a / b } else { 1.0 });
                let r = crate::audio::encode::loud::measure(
                    &crate::audio::encode::dir_for(&encs, tools, "ffmpeg"),
                    &spec,
                    crate::audio::encode::loud::Heard {
                        src: &t.src,
                        stream: t.ff.unwrap_or(t.tid),
                        channels: t.channels.map(|c| c as u32),
                    },
                    t.duration.or(movie_duration).map(|d| d * sk),
                    stop,
                    &mut |p| emit(&ph, p, None, Some("แปลงเสียง")),
                )
                .map_err(|e| fail("tool", "วัดความดังไม่สำเร็จ", vec![e, untouched.into()]))?;
                match r {
                    crate::audio::encode::loud::Measure::Cancelled => {
                        return Err(cancelled(untouched, None));
                    }
                    crate::audio::encode::loud::Measure::Silent => {
                        spec.loudnorm = false;
                        notes.push(format!("เสียง {n} เงียบทั้งแทร็ก จึงไม่ได้ปรับความดัง"));
                    }
                    crate::audio::encode::loud::Measure::Done(None) => {
                        notes.push(format!("เสียง {n} วัดความดังไม่ได้ ใช้ loudnorm แบบผ่านเดียวแทน"))
                    }
                    crate::audio::encode::loud::Measure::Done(m) => spec.loud_measured = m,
                }
            }
            let plan = crate::audio::encode::build(
                &spec,
                &t.src,
                t.ff.unwrap_or(t.tid),
                &out.to_string_lossy(),
                t.channels.map(|c| c as u32),
                t.bits.map(|b| b as u32),
            )
            .map_err(|e| fail("tool", "ตั้งค่าแปลงเสียงไม่ถูก", vec![e, untouched.into()]))?;
            let ft = spec.codec.to_uppercase();
            let phase = format!("กำลังแปลงเสียง {n} จาก {total_conv} เป็น {ft}");
            let next = if n < total_conv {
                "แปลงเสียงถัดไป"
            } else {
                "รวมเข้าไฟล์ใหม่"
            };
            emit(&phase, 0.0, None, Some(next));
            let t0 = Instant::now();
            guards.push(scopeguard(out.clone()));
            let r = crate::audio::encode::run(
                &|name| crate::audio::encode::dir_for(&encs, tools, name),
                &plan,
                t.duration.or(movie_duration),
                stop,
                &mut |p| emit(&phase, p, eta(t0, p), Some(next)),
            )
            .map_err(|e| fail("tool", "แปลงเสียงไม่สำเร็จ", vec![e, untouched.into()]))?;
            match r {
                crate::audio::encode::Done::Ok => {}
                crate::audio::encode::Done::Flawed(flaws) => notes.push(format!(
                    "เสียง {n} ของต้นฉบับมีจุดที่ถอดไม่ได้ {} จุด ช่วงนั้นอาจเงียบหรือเพี้ยน จุดแรกคือ {}",
                    flaws.count, flaws.first
                )),
                crate::audio::encode::Done::Cancelled => return Err(cancelled(untouched, None)),
                crate::audio::encode::Done::Failed(m) => {
                    return Err(fail("tool", "แปลงเสียงไม่สำเร็จ", vec![m, untouched.into()]));
                }
            }
            // ไฟล์ที่แปลงแล้วไม่มีเวลาเริ่มของแทร็กเดิมติดมา เดิมเสียงที่เริ่มช้ากว่าภาพมาเริ่มพร้อมภาพ เหลื่อมทั้งเรื่องโดยตัวตรวจไม่เห็น (BUGS ข้อ 1518)
            let stretch = spec
                .speed
                .map_or(1.0, |[a, b]| if a > 0.0 && b > 0.0 { a / b } else { 1.0 });
            let gap = origins.get(&t.src).map_or(0.0, |(probe, o)| {
                start_of(probe, t.ff.unwrap_or(t.tid)).map_or(0.0, |own| own - o.base)
            });
            let kept = start_kept(tools, &out, mp4_out)
                .map_err(|e| fail("tool", "อ่านเวลาเริ่มของเสียงไม่ได้", vec![e, untouched.into()]))?;
            let shift = gap * stretch - kept;
            let mut nt = t.clone();
            nt.delay += (shift * 1000.0).round() as i64;
            nt.src = out.to_string_lossy().to_string();
            nt.tid = 0;
            nt.ff = Some(0);
            nt.codec = spec.probe_codec().to_string();
            let (fit, why) = mp4_fit("audio", &nt.codec);
            nt.mp4 = fit.into();
            nt.why = why;
            nt.in_movie = false;
            nt.convert = None;
            nt.charset = None;
            if t.in_movie && t.pair {
                nt.default = false;
                nt.name = if t.conv_name.trim().is_empty() {
                    format!("{} {ft}", t.name).trim().to_string()
                } else {
                    t.conv_name.clone()
                };
                let mut old = t;
                old.convert = None;
                list.push(old);
                notes.push(format!("แปลงเสียงเป็น {ft} เพิ่มคู่กับแทร็กเดิม"));
            } else {
                notes.push(format!("แปลงเสียงเป็น {ft}"));
            }
            list.push(nt);
        }
        for t in &mut list {
            if let Some((_, o)) = origins.get(&t.src) {
                t.hold = (o.pulled * 1000.0).round() as i64;
            }
        }
        Ok(list)
    }
}
