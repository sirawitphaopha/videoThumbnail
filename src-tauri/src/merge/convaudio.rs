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

/// แปลงเสียงทุกแทร็กที่ตั้งแปลง คืนรายการแทร็กใหม่ · แทร็กในหนังแบบเพิ่มคู่ เก็บแทร็กเดิมไว้ แทร็กใหม่ต่อท้ายแทร็กเดิม · แบบแทนที่และไฟล์ที่เพิ่ม ใช้แทร็กใหม่แทน
pub(crate) fn convert_audio(
    job: &ConvJob,
    tracks: Vec<Track>,
    movie_duration: Option<f64>,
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
                    &t.src,
                    t.ff.unwrap_or(t.tid),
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
            let mut nt = t.clone();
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
        Ok(list)
    }
}
