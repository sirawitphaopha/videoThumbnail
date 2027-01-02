//! แปลงหนึ่งไฟล์ของคิวแปลง ตรวจผล เทียบเสียงทุกบิต · แยกจาก convert.rs ตอนแปลงเป็นโฟลเดอร์ (AUDIT ข้อ 24 114 116 ไฟล์เดิม 589 บรรทัด ใกล้เพดาน 600) ย้ายมาทั้งก้อน
//! ขั้นย่อยแยกไป run_steps.rs ตอนแยกฟังก์ชันที่ยาวเกิน 200 บรรทัด (BUGS ข้อ 980)
use super::*;
use crate::app::finish::Trouble;
use crate::app::outfile::TempFile;
use crate::cover::rename::fit_stem;

/// ค่าที่ทุกขั้นของการแปลงไฟล์หนึ่งไฟล์ใช้ร่วม
struct Ctx<'a> {
    tools: &'a Path,
    encs: &'a [encode::EncoderInfo],
    stop: &'a dyn Fn() -> bool,
    emit: &'a dyn Fn(&str, f64, Option<f64>),
    untouched: &'a str,
}

pub(super) fn convert(
    app: &AppHandle,
    req: &ConvReq,
    jobs: &Arc<crate::app::jobs::Jobs>,
) -> Result<ConvResult, ApplyProblem> {
    let st = app.state::<ConvertState>();
    let stop = || st.cancel.load(Ordering::SeqCst) || jobs.cancelled();
    let emit = |phase: &str, percent: f64, eta: Option<f64>| {
        let _ = app.emit(
            "convert-progress",
            Progress {
                id: req.id.clone(),
                percent,
                eta,
                phase: phase.into(),
            },
        );
    };
    let t_start = Instant::now();
    let (tools, work) = tools_of(app).map_err(|e| fail(Trouble::Other, "แปลงไม่สำเร็จ", vec![e]))?;
    let src = PathBuf::from(&req.path);
    let name = src
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_default();
    let untouched = format!("ไฟล์เดิม {name} ไม่ถูกแตะ");
    if !src.exists() {
        return Err(fail(
            Trouble::Missing,
            "หาไฟล์ไม่เจอ",
            vec!["ไดรฟ์อาจถอดออกอยู่ หรือไฟล์ถูกย้ายไปแล้ว".into()],
        ));
    }
    let mut f = probe_track(&tools, &src, req.track).map_err(|e| {
        fail(
            Trouble::BadSource,
            "อ่านไฟล์เสียงไม่ได้",
            vec![e, untouched.clone()],
        )
    })?;
    let spec = &req.spec;
    let codec = spec.codec.as_str();
    let louder = louder(&encode::settled(spec, Some(f.channels)));
    let gain_note = louder.then(|| drop_old_gain(&mut f)).flatten();
    let dir = match &req.out_dir {
        Some(d) if !d.is_empty() => PathBuf::from(d),
        _ => src.parent().map(Path::to_path_buf).unwrap_or_default(),
    };
    if !dir.is_dir() {
        return Err(fail(
            Trouble::Other,
            "หาโฟลเดอร์ที่เก็บไม่เจอ",
            vec![dir.to_string_lossy().to_string(), untouched],
        ));
    }
    let ext = spec.ext();
    let stem = src
        .file_stem()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_default();
    // ชื่อยาวย่อให้พอดี ไฟล์ชั่วคราวต่อท้ายยาวกว่าจึงย่อมากกว่า ตัวแปลงเปิดที่อยู่ยาวเกินไม่ได้ (BUGS ข้อ 1377)
    let speedk = spec
        .speed
        .map_or(1.0, |[a, b]| if a > 0.0 && b > 0.0 { a / b } else { 1.0 });
    let late = delay_ms(&f, speedk);
    let tail = late.map_or_else(String::new, |ms| format!(" DELAY {ms}ms"));
    let room = tail.encode_utf16().count();
    let (stem, temp_stem) = (fit_stem(&dir, &stem, 12 + room), fit_stem(&dir, &stem, 32));
    let stem = stem + &tail;
    // ที่ว่าง (need_bytes) · ใส่ข้อมูลเพลงรอบสองคิดสองไฟล์
    let secs = f.duration * speedk;
    let lossless = matches!(codec, "flac" | "alac" | "wv" | "ape" | "tak");
    let has_meta = !f.tags.is_empty() || f.cover.is_some();
    check_space(spec, &f, secs, &dir, &untouched)?;

    let user = encode::user_dir(app)
        .map_err(|e| fail(Trouble::Other, "แปลงไม่สำเร็จ", vec![e, untouched.clone()]))?;
    let encs = encode::status(&tools, &user);
    let partial = dir.join(format!(
        "{temp_stem}.partial-{}.{ext}",
        crate::cover::poster_image::unique()
    ));
    let _g1 = scopeguard(partial.clone());
    // จดไว้ ไฟดับกลางทางแล้วตอนเปิดครั้งหน้าลบให้ (BUGS ข้อ 162.4)
    let _t1 = crate::app::inflight::track(&partial, None, crate::app::inflight::Kind::Temp)
        .map_err(|e| fail(Trouble::Other, "แปลงไม่สำเร็จ", vec![e, untouched.clone()]))?;
    let opus_native = codec == "opus" && (spec.encoder.is_empty() || spec.encoder == "native");
    let own_tag = matches!(codec, "wv" | "ape" | "tak");
    let ctx = Ctx {
        tools: &tools,
        encs: &encs,
        stop: &stop,
        emit: &emit,
        untouched: &untouched,
    };
    let cover = f.cover.as_ref().filter(|_| opus_native || own_tag);
    let (cover_file, _g2, cover_note) = cover_for_tags((&tools, &src), &work, cover);

    let mut spec_r = spec.clone();
    spec_r.src_rate = Some(f.rate);
    spec_r.src_float = f.float;
    // ความดังมาตรฐาน วัดทั้งแทร็กก่อนหนึ่งรอบ แล้วรอบแปลงปรับแบบเส้นตรง (BUGS ข้อ 438.4) · แถบความคืบหน้า รอบวัด 0 ถึง 25 รอบแปลง 25 ถึง 96
    let (base, span) = if spec_r.loudnorm {
        (25.0, 71.0)
    } else {
        (0.0, 96.0)
    };
    let loud_note = if spec_r.loudnorm {
        measure_loud(&ctx, &mut spec_r, req, &f, secs)?
    } else {
        None
    };
    let mut plan = encode::build(
        &spec_r,
        &req.path,
        f.stream,
        &partial.to_string_lossy(),
        Some(f.channels),
        f.bits,
    )
    .map_err(|e| {
        fail(
            Trouble::Tool,
            "ตั้งค่าแปลงเสียงไม่ถูก",
            vec![e, untouched.clone()],
        )
    })?;
    if louder && codec == "opus" && !opus_native {
        forget_gain(&mut plan.steps[0].args);
    }
    add_tag_args(&mut plan, &f, cover_file.as_ref(), own_tag, opus_native);
    let (cmd, tool) = cmd_and_tool(&ctx, &spec_r, req, &f, &plan);
    let (flaw_note, heard) = run_encode(&ctx, &plan, secs, codec, (base, span))?;

    // ข้อมูลเพลงกับปก
    emit("กำลังใส่ข้อมูลเพลง", 97.0, None);
    let late_note = late.map(|ms| {
        let way = if ms > 0 {
            "ช้ากว่า"
        } else {
            "ก่อน"
        };
        format!(
            "ในหนัง เสียงแทร็กนี้เริ่ม{way}ภาพ {} ms ใส่ไว้ในชื่อไฟล์แล้ว หน้าเสียงและซับอ่านค่านี้ให้เองตอนใส่กลับ",
            ms.abs()
        )
    });
    let mut notes: Vec<String> = loud_note
        .into_iter()
        .chain(flaw_note)
        .chain(late_note)
        .chain(gain_note)
        .chain(cover_note)
        .chain(length_note(&f, heard, speedk))
        .collect();
    let (tags_n, cover_ok, final_tmp, _g3) = add_meta(
        &ctx,
        &Meta {
            req,
            f: &f,
            codec,
            has_meta,
            partial: &partial,
            dir: &dir,
            stem: &temp_stem,
            ext,
            cover_file: cover_file.as_ref(),
            opus_native,
            own_tag,
            louder,
        },
        &mut notes,
    );

    let want = if heard > 0.0 { heard } else { secs };
    verify_new(&ctx, &final_tmp, spec, want)?;

    // เสียงเหมือนต้นฉบับทุกบิตไหม (BUGS ข้อ 121) · แปลงแบบไม่เสียคุณภาพแล้วถอดเสียงทั้งสองไฟล์มาเทียบ MD5
    let (same, same_note) = if lossless {
        emit("กำลังเทียบเสียงกับต้นฉบับ", 99.5, None);
        bit_exact(&tools, (&src, &f), &final_tmp, &spec_r, &stop)
    } else {
        (None, String::new())
    };

    // กดหยุดระหว่างใส่ข้อมูลเพลงหรือตรวจ ไม่ตั้งชื่อไฟล์ใหม่ (ผู้ช่วยตรวจขั้น 10 ข้อ 9)
    if stop() {
        return Err(fail(
            Trouble::Cancelled,
            "หยุดแปลงแล้ว",
            vec!["ไฟล์ที่ทำค้างถูกลบ".into(), untouched.clone()],
        ));
    }
    let dest = move_into(&dir, &stem, ext, &final_tmp, &untouched)?;
    let size = std::fs::metadata(&dest).map_or(0, |m| m.len());
    emit("เสร็จ", 100.0, Some(0.0));
    Ok(ConvResult {
        out: dest.to_string_lossy().into(),
        size,
        src_size: f.size,
        tags: tags_n,
        cover: cover_ok,
        notes,
        tool,
        cmd,
        secs: t_start.elapsed().as_secs_f64(),
        same,
        same_note,
    })
}

/// ขั้นย่อยของการแปลง (แยกไฟล์ BUGS ข้อ 980)
#[path = "run_steps.rs"]
mod steps;
use steps::*;
pub(super) use steps::{delay_ms, length_note};
use tags::*;
#[cfg(test)]
pub(super) use tags::{cover_for_tags, drop_old_gain, forget_gain, louder};
#[path = "run_tags.rs"]
mod tags;
