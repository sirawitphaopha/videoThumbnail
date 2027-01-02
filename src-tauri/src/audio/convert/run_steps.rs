//! ขั้นย่อยของการแปลงหนึ่งไฟล์ ที่ว่าง วัดความดัง คำสั่งกับชื่อตัวแปลง รันตัวแปลง ตรวจไฟล์ใหม่ และย้ายชื่อ · แท็กกับรูปปกอยู่ run_tags.rs
//! แยกจาก convert ใน run.rs ตอนแยกฟังก์ชันที่ยาวเกิน 200 บรรทัด (BUGS ข้อ 980) · เนื้อโค้ดแต่ละขั้นเดิมทุกบรรทัด ต่างแค่รับค่าทาง Ctx กับพารามิเตอร์
use crate::app::finish::Trouble;
use std::cell::Cell;

use super::*;

/// ที่ว่าง (need_bytes) · ใส่ข้อมูลเพลงรอบสองคิดสองไฟล์ · ไม่พอคืนข้อผิดพลาด
pub(super) fn check_space(
    spec: &EncodeSpec,
    f: &AudioFile,
    secs: f64,
    dir: &Path,
    untouched: &str,
) -> Result<(), ApplyProblem> {
    let codec = spec.codec.as_str();
    let has_meta = !f.tags.is_empty() || f.cover.is_some();
    let mut ch = spec.channels.unwrap_or(f.channels).max(1);
    if codec == "mp3" {
        ch = ch.min(2);
    }
    if codec == "ac3" || codec == "eac3" {
        ch = ch.min(6);
    }
    let rate = spec.rate.unwrap_or(f.rate).max(8000);
    // ไบต์ต่อตัวอย่างตามที่ตัวแปลงได้รับจริง (depth.rs) · ต้นทาง 16 บิตที่แต่งเสียงได้ 24 บิต
    let mut sd = spec.clone();
    sd.src_rate = Some(f.rate);
    sd.src_float = f.float;
    let sd = encode::settled(&sd, Some(f.channels));
    let need = need_bytes(
        codec,
        secs,
        rate,
        ch,
        encode::depth::plan(&sd, f.bits).pipe as f64 / 8.0,
        has_meta,
    );
    let free = free_space(dir);
    if free < need {
        return Err(fail(
            Trouble::Space,
            format!("ที่ว่างในไดรฟ์ {} ไม่พอ", drive_letter(dir)),
            vec![
                format!("ต้องใช้ราว {} มีว่าง {}", fmt_gb(need), fmt_gb(free)),
                untouched.into(),
            ],
        ));
    }
    Ok(())
}

fn heard_of<'a>(req: &'a ConvReq, f: &AudioFile) -> encode::loud::Heard<'a> {
    encode::loud::Heard {
        src: &req.path,
        stream: f.stream,
        channels: Some(f.channels),
    }
}

/// ความดังมาตรฐาน วัดทั้งแทร็กก่อนหนึ่งรอบ · แทร็กเงียบคืนข้อความบอก
pub(super) fn measure_loud(
    c: &Ctx,
    spec_r: &mut EncodeSpec,
    req: &ConvReq,
    f: &AudioFile,
    secs: f64,
) -> Result<Option<String>, ApplyProblem> {
    let mut loud_note = None;
    let ph = "กำลังวัดความดังทั้งแทร็ก";
    (c.emit)(ph, 0.0, None);
    let r = encode::loud::measure(
        &encode::dir_for(c.encs, c.tools, "ffmpeg"),
        spec_r,
        heard_of(req, f),
        Some(secs),
        c.stop,
        &mut |p| (c.emit)(ph, p * 0.25, None),
    )
    .map_err(|e| {
        fail(
            Trouble::Tool,
            "วัดความดังไม่สำเร็จ",
            vec![e, c.untouched.into()],
        )
    })?;
    match r {
        encode::loud::Measure::Cancelled => {
            return Err(fail(
                Trouble::Cancelled,
                "หยุดแปลงแล้ว",
                vec!["ยังไม่ได้เขียนไฟล์ใหม่".into(), c.untouched.into()],
            ));
        }
        encode::loud::Measure::Silent => {
            spec_r.loudnorm = false;
            loud_note = Some("แทร็กนี้เงียบทั้งแทร็ก จึงไม่ได้ปรับความดัง".to_string());
        }
        encode::loud::Measure::Done(None) => {
            loud_note = Some("วัดความดังไม่ได้ ใช้ loudnorm แบบผ่านเดียวแทน".to_string())
        }
        encode::loud::Measure::Done(m) => spec_r.loud_measured = m,
    }
    Ok(loud_note)
}

/// คำสั่งที่แสดงในผล กับชื่อตัวแปลงพร้อมรุ่น
pub(super) fn cmd_and_tool(
    c: &Ctx,
    spec_r: &EncodeSpec,
    req: &ConvReq,
    f: &AudioFile,
    plan: &encode::Plan,
) -> (String, String) {
    let cmd = if spec_r.loud_measured.is_some() {
        format!(
            "{}\n{}",
            encode::loud::measure_text(spec_r, heard_of(req, f)),
            encode::text_of(&plan.steps)
        )
    } else {
        encode::text_of(&plan.steps)
    };
    let main_tool = plan
        .steps
        .get(1)
        .map_or_else(|| "ffmpeg".into(), |s| s.tool.clone());
    let tool = match c
        .encs
        .iter()
        .find(|e| e.name == main_tool)
        .and_then(|e| e.version.clone())
    {
        Some(v) if main_tool == "opusenc" => format!("opusenc {v}"),
        Some(v) if main_tool == "MACDll64" => format!("Monkey's Audio {v} (MACDll64.dll)"),
        Some(v) => format!("{main_tool} {v}"),
        None => main_tool.clone(),
    };
    (cmd, tool)
}

/// รันตัวแปลง เปอร์เซ็นต์เริ่มที่ base กว้าง span · secs ความยาวหลังเปลี่ยนความเร็ว · หยุดหรือล้มคืนข้อผิดพลาด · คืนหมายเหตุเมื่อต้นฉบับมีจุดเสีย กับความยาวเสียงที่ถอดได้จริง
pub(super) fn run_encode(
    c: &Ctx,
    plan: &encode::Plan,
    secs: f64,
    codec: &str,
    (base, span): (f64, f64),
) -> Result<(Option<String>, f64), ApplyProblem> {
    let heard = Cell::new(0.0);
    let phase = format!(
        "กำลังแปลงเป็น {}",
        match codec {
            "wv" => "WavPack".to_string(),
            "ape" => "Monkey's Audio".into(),
            c => c.to_uppercase(),
        }
    );
    (c.emit)(&phase, base, None);
    let t0 = Instant::now();
    let eta = |p: f64| {
        if p > 3.0 {
            Some(t0.elapsed().as_secs_f64() * (100.0 - p) / p)
        } else {
            None
        }
    };
    let r = encode::run_heard(
        &|n| encode::dir_for(c.encs, c.tools, n),
        plan,
        (Some(secs), &heard),
        c.stop,
        &mut |p| (c.emit)(&phase, base + p * span / 100.0, eta(p)),
    )
    .map_err(|e| fail(Trouble::Tool, "แปลงไม่สำเร็จ", vec![e, c.untouched.into()]))?;
    let note = match r {
        encode::Done::Ok => None,
        encode::Done::Flawed(flaws) => Some(format!(
            "เสียงต้นฉบับมีจุดที่ถอดไม่ได้ {} จุด ช่วงนั้นอาจเงียบหรือเพี้ยน จุดแรกคือ {}",
            flaws.count, flaws.first
        )),
        encode::Done::Cancelled => {
            return Err(fail(
                Trouble::Cancelled,
                "หยุดแปลงแล้ว",
                vec!["ไฟล์ที่ทำค้างถูกลบ".into(), c.untouched.into()],
            ));
        }
        encode::Done::Failed(m) => {
            return Err(fail(
                Trouble::Tool,
                "แปลงไม่สำเร็จ",
                vec![m, c.untouched.into()],
            ));
        }
    };
    if (c.stop)() {
        return Err(fail(
            Trouble::Cancelled,
            "หยุดแปลงแล้ว",
            vec!["ไฟล์ที่ทำค้างถูกลบ".into(), c.untouched.into()],
        ));
    }
    Ok((note, heard.get()))
}

/// หัวไฟล์ต้นฉบับบอกความยาวไม่ตรงกับเสียงที่ถอดได้ · ไฟล์ .aac ดิบเดาจากบิตเรต ไฟล์ที่โหลดไม่ครบบอกความยาวเต็ม แยกกันไม่ออก จึงบอกตัวเลขทั้งคู่ (BUGS ข้อ 1526)
pub(in crate::audio::convert) fn length_note(
    f: &AudioFile,
    heard: f64,
    speedk: f64,
) -> Option<String> {
    let said = f.duration * speedk;
    let off = heard > 0.0 && said > 0.0 && (heard - said).abs() > (said * 0.01).max(1.0);
    (off && f.audio_only).then(|| {
        format!(
            "หัวไฟล์ต้นฉบับบอกว่ายาว {said:.1} วินาที เสียงที่ถอดได้จริงยาว {heard:.1} วินาที ถ้าเพลงจบก่อนเวลา ต้นฉบับอาจไม่ครบ"
        )
    })
}

/// ไฟล์เสียงล้วนจำเวลาเริ่มไม่ได้ เอากลับไปใส่หนังแล้วเสียงมาเร็ว · เกินเท่านี้ใส่ดีเลย์ในชื่อแบบที่หน้าเสียงและซับอ่านได้ (BUGS ข้อ 1526)
const LATE_MS: i64 = 5;

pub(in crate::audio::convert) fn delay_ms(f: &AudioFile, speedk: f64) -> Option<i64> {
    let ms = (f.late * speedk * 1000.0).round() as i64;
    (ms.abs() > LATE_MS).then_some(ms)
}

/// ตรวจไฟล์ใหม่ ชนิดตรง ความยาวตรงกับเสียงที่ถอดส่งให้ตัวแปลงจริง ไม่ใช่เลขในหัวไฟล์ต้นฉบับ
pub(super) fn verify_new(
    c: &Ctx,
    final_tmp: &Path,
    spec: &EncodeSpec,
    want: f64,
) -> Result<(), ApplyProblem> {
    (c.emit)("กำลังตรวจไฟล์ใหม่", 99.0, None);
    let g = probe(c.tools, final_tmp).map_err(|e| {
        fail(
            Trouble::Verify,
            "ไฟล์ใหม่อ่านไม่ได้",
            vec![e, "ลบไฟล์ใหม่แล้ว".into(), c.untouched.into()],
        )
    })?;
    if g.codec != spec.probe_codec() {
        return Err(fail(
            Trouble::Verify,
            "ไฟล์ใหม่ไม่ใช่ชนิดที่ตั้ง",
            vec![
                format!("ได้ {} แทน {}", g.codec, spec.probe_codec()),
                "ลบไฟล์ใหม่แล้ว".into(),
                c.untouched.into(),
            ],
        ));
    }
    if want > 0.0 && (g.duration - want).abs() > (want * 0.01).max(1.0) {
        return Err(fail(
            Trouble::Verify,
            "ไฟล์ใหม่ยาวไม่เท่าต้นฉบับ",
            vec![
                format!("ได้ {:.1} วินาที ควรได้ {:.1} วินาที", g.duration, want),
                "ลบไฟล์ใหม่แล้ว".into(),
                c.untouched.into(),
            ],
        ));
    }
    Ok(())
}

/// ย้ายชื่อแบบไม่เขียนทับ คืนที่อยู่ไฟล์ใหม่
pub(super) fn move_into(
    dir: &Path,
    stem: &str,
    ext: &str,
    final_tmp: &Path,
    untouched: &str,
) -> Result<PathBuf, ApplyProblem> {
    let mut dest = free_name(dir, Path::new(&format!("{stem}.{ext}")));
    if let Err(p) = crate::cover::rename::move_no_replace(final_tmp, &dest) {
        if p.kind == "duplicate" {
            dest = free_name(dir, Path::new(&format!("{stem}.{ext}")));
            crate::cover::rename::move_no_replace(final_tmp, &dest).map_err(|p| {
                fail(
                    Trouble::Other,
                    "ตั้งชื่อไฟล์ใหม่ไม่ได้",
                    vec![p.title, untouched.into()],
                )
            })?;
        } else {
            return Err(fail(
                Trouble::Other,
                "ตั้งชื่อไฟล์ใหม่ไม่ได้",
                vec![p.title, untouched.into()],
            ));
        }
    }
    Ok(dest)
}
