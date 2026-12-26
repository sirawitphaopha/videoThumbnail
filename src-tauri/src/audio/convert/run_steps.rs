//! ขั้นย่อยของการแปลงหนึ่งไฟล์ ที่ว่าง รูปปกสำหรับแท็ก วัดความดัง อาร์กิวเมนต์แท็ก คำสั่งกับชื่อตัวแปลง รันตัวแปลง ใส่ข้อมูลเพลง ตรวจไฟล์ใหม่ และย้ายชื่อ
//! แยกจาก convert ใน run.rs ตอนแยกฟังก์ชันที่ยาวเกิน 200 บรรทัด (BUGS ข้อ 980) · เนื้อโค้ดแต่ละขั้นเดิมทุกบรรทัด ต่างแค่รับค่าทาง Ctx กับพารามิเตอร์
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
    sd.src_float = f.codec.starts_with("pcm_f");
    if sd.channels.is_some_and(|c| c >= f.channels) {
        sd.channels = None;
    }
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
            "space",
            format!("ที่ว่างในไดรฟ์ {} ไม่พอ", drive_letter(dir)),
            vec![
                format!("ต้องใช้ราว {} มีว่าง {}", fmt_gb(need), fmt_gb(free)),
                untouched.into(),
            ],
        ));
    }
    Ok(())
}

/// รูปปกสำหรับ opusenc กับแท็ก APEv2 ดึงลงโฟลเดอร์ชั่วคราว · คืนไฟล์ ข้อมูล และตัวลบไฟล์
pub(super) fn cover_for_tags(
    c: &Ctx,
    src: &Path,
    work: &Path,
    f: &AudioFile,
    want: bool,
) -> (Option<(PathBuf, Vec<u8>)>, Option<TempFile>) {
    let mut cover_file: Option<(PathBuf, Vec<u8>)> = None;
    let mut g2 = None;
    if let Some(cv) = &f.cover
        && want
        && let Ok(b) = cover_bytes(c.tools, src, cv.stream)
    {
        let p = work.join(format!(
            "conv-cover-{}.{}",
            crate::cover::poster_image::unique(),
            cover_ext(&cv.codec)
        ));
        if std::fs::write(&p, &b).is_ok() {
            g2 = Some(scopeguard(p.clone()));
            cover_file = Some((p, b));
        }
    }
    (cover_file, g2)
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
        &req.path,
        f.stream,
        Some(secs),
        c.stop,
        &mut |p| (c.emit)(ph, p * 0.25, None),
    )
    .map_err(|e| fail("tool", "วัดความดังไม่สำเร็จ", vec![e, c.untouched.into()]))?;
    match r {
        encode::loud::Measure::Cancelled => {
            return Err(fail(
                "cancelled",
                "หยุดแปลงแล้ว",
                vec!["ยังไม่ได้เขียนไฟล์ใหม่".into(), c.untouched.into()],
            ));
        }
        encode::loud::Measure::Done(None) => {
            loud_note = Some("แทร็กนี้เงียบ วัดความดังไม่ได้ ใช้ loudnorm แบบผ่านเดียวแทน".to_string())
        }
        encode::loud::Measure::Done(m) => spec_r.loud_measured = m,
    }
    Ok(loud_note)
}

/// ชนิดที่โปรแกรมใส่ข้อมูลเพลงเอง ให้ ffmpeg ไม่ส่งข้อมูลเพลง · Opus ส่งแท็กกับรูปปกให้ opusenc
pub(super) fn add_tag_args(
    plan: &mut encode::Plan,
    f: &AudioFile,
    cover_file: Option<&(PathBuf, Vec<u8>)>,
    own_tag: bool,
    opus_native: bool,
) {
    if own_tag || opus_native {
        insert_before(
            &mut plan.steps[0].args,
            "-vn",
            vec!["-map_metadata".into(), "-1".into()],
        );
    }
    if opus_native && plan.steps.len() > 1 {
        let mut add = vec![];
        for t in &f.tags {
            add.extend([
                "--comment".to_string(),
                format!("{}={}", vorbis_key(&t.key), t.value),
            ]);
        }
        if let Some((p, _)) = cover_file {
            add.extend(["--picture".to_string(), p.to_string_lossy().to_string()]);
        }
        insert_before(&mut plan.steps[1].args, "-", add);
    }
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
            encode::loud::measure_text(spec_r, &req.path, f.stream),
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

/// รันตัวแปลง เปอร์เซ็นต์เริ่มที่ base กว้าง span · หยุดหรือล้มคืนข้อผิดพลาด · คืนหมายเหตุเมื่อต้นฉบับมีจุดเสีย
pub(super) fn run_encode(
    c: &Ctx,
    plan: &encode::Plan,
    f: &AudioFile,
    codec: &str,
    (base, span): (f64, f64),
) -> Result<Option<String>, ApplyProblem> {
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
    let r = encode::run(
        &|n| encode::dir_for(c.encs, c.tools, n),
        plan,
        Some(f.duration),
        c.stop,
        &mut |p| (c.emit)(&phase, base + p * span / 100.0, eta(p)),
    )
    .map_err(|e| fail("tool", "แปลงไม่สำเร็จ", vec![e, c.untouched.into()]))?;
    let note = match r {
        encode::Done::Ok => None,
        encode::Done::Flawed(flaws) => Some(format!(
            "เสียงต้นฉบับมีจุดที่ถอดไม่ได้ {} จุด ช่วงนั้นอาจเงียบหรือเพี้ยน จุดแรกคือ {}",
            flaws.count, flaws.first
        )),
        encode::Done::Cancelled => {
            return Err(fail(
                "cancelled",
                "หยุดแปลงแล้ว",
                vec!["ไฟล์ที่ทำค้างถูกลบ".into(), c.untouched.into()],
            ));
        }
        encode::Done::Failed(m) => {
            return Err(fail("tool", "แปลงไม่สำเร็จ", vec![m, c.untouched.into()]));
        }
    };
    if (c.stop)() {
        return Err(fail(
            "cancelled",
            "หยุดแปลงแล้ว",
            vec!["ไฟล์ที่ทำค้างถูกลบ".into(), c.untouched.into()],
        ));
    }
    Ok(note)
}

/// ข้อมูลเพลงที่ใส่ลงไฟล์ใหม่
pub(super) struct Meta<'a> {
    pub(super) req: &'a ConvReq,
    pub(super) f: &'a AudioFile,
    pub(super) codec: &'a str,
    pub(super) has_meta: bool,
    pub(super) partial: &'a Path,
    pub(super) dir: &'a Path,
    pub(super) stem: &'a str,
    pub(super) ext: &'a str,
    pub(super) cover_file: Option<&'a (PathBuf, Vec<u8>)>,
    pub(super) opus_native: bool,
    pub(super) own_tag: bool,
}

/// ผลของการใส่ข้อมูลเพลง จำนวนแท็ก ใส่ปกได้ไหม ไฟล์ที่ได้ และตัวลบไฟล์ชั่วคราวรอบสอง
pub(super) type MetaOut = (
    usize,
    bool,
    PathBuf,
    Option<(TempFile, Option<crate::app::inflight::Tracked>)>,
);

/// ใส่ข้อมูลเพลงกับรูปปก · FLAC MP3 M4A ให้ ffmpeg คัดลอกเสียงพร้อมข้อมูล · Opus ใส่ไปตอนแปลงแล้ว · WavPack APE TAK เขียนแท็ก APEv2 เอง
pub(super) fn add_meta(c: &Ctx, m: &Meta, notes: &mut Vec<String>) -> MetaOut {
    let Meta {
        req,
        f,
        codec,
        has_meta,
        partial,
        dir,
        stem,
        ext,
        cover_file,
        opus_native,
        own_tag,
    } = *m;
    let mut tags_n = 0usize;
    let mut cover_ok = false;
    let mut final_tmp = partial.to_path_buf();
    let mut _g3 = None;
    if remux_kind(codec) && has_meta {
        let p2 = dir.join(format!(
            "{stem}.partial-{}.{ext}",
            crate::cover::poster_image::unique()
        ));
        _g3 = Some((
            scopeguard(p2.clone()),
            crate::app::inflight::track(&p2, None, crate::app::inflight::Kind::Temp).ok(),
        ));
        let cover_fits = f
            .cover
            .as_ref()
            .is_some_and(|c| matches!(c.codec.as_str(), "mjpeg" | "png"));
        let try_once = |with_cover: bool| -> bool {
            let _ = std::fs::remove_file(&p2);
            let a = remux_args(
                &partial.to_string_lossy(),
                &req.path,
                &p2.to_string_lossy(),
                codec,
                f,
                with_cover,
            );
            // ฟังตัวหยุดระหว่างคัดลอกเสียงลงไฟล์ชั่วคราวที่สอง · ปิดโปรแกรมแล้วงานจบเอง ลบไฟล์ทำค้างได้ (ผู้ช่วยตรวจขั้น 10 ข้อ 10 · เดิมรอได้ถึง 600 วินาที)
            let a: Vec<std::ffi::OsString> = a.iter().map(std::ffi::OsString::from).collect();
            matches!(crate::app::outfile::run_live(c.tools, "ffmpeg", &a, c.stop, &mut |_| {}), Ok(crate::app::outfile::Run::Done(st, _)) if tool_succeeded("ffmpeg", &st))
        };
        if try_once(cover_fits) {
            cover_ok = cover_fits;
            tags_n = f.tags.len();
            final_tmp.clone_from(&p2);
        } else if cover_fits && try_once(false) {
            tags_n = f.tags.len();
            final_tmp.clone_from(&p2);
            notes.push("ใส่รูปปกไม่ได้ ใส่แค่ข้อมูลเพลง".into());
        } else {
            notes.push("ใส่ข้อมูลเพลงกับรูปปกไม่ได้ ไฟล์ใหม่ไม่มีข้อมูลเพลง".into());
        }
        if f.cover.is_some() && !cover_fits {
            notes.push(format!(
                "รูปปกเดิมเป็น {} ไฟล์ชนิดนี้เก็บได้แค่ JPG กับ PNG",
                f.cover
                    .as_ref()
                    .map(|c| c.codec.to_uppercase())
                    .unwrap_or_default()
            ));
        }
    } else if codec == "opus" {
        tags_n = f.tags.len();
        if opus_native {
            cover_ok = cover_file.is_some();
        } else if f.cover.is_some() {
            notes.push("Opus ที่แปลงด้วย ffmpeg ใส่รูปปกไม่ได้  ถ้าอยากได้รูปปกให้ใช้ตัวต้นฉบับ opusenc".into());
        }
    } else if own_tag && has_meta {
        if crate::audio::ape::has_ape_tag(&final_tmp) {
            notes.push("ตัวแปลงเขียนข้อมูลเพลงไว้แล้ว ไม่เขียนซ้อน".into());
        } else {
            let mut items: Vec<crate::audio::ape::ApeItem> = f
                .tags
                .iter()
                .map(|t| crate::audio::ape::ApeItem {
                    key: ape_key(&t.key),
                    value: t.value.as_bytes().to_vec(),
                    binary: false,
                })
                .collect();
            if let Some((p, b)) = cover_file {
                let mut v = format!(
                    "cover.{}",
                    p.extension()
                        .map_or_else(|| "jpg".into(), |e| e.to_string_lossy().to_string())
                )
                .into_bytes();
                v.push(0);
                v.extend_from_slice(b);
                items.push(crate::audio::ape::ApeItem {
                    key: "Cover Art (Front)".into(),
                    value: v,
                    binary: true,
                });
            }
            match crate::audio::ape::append_tag(&final_tmp, &items) {
                Ok(()) => {
                    tags_n = f.tags.len();
                    cover_ok = cover_file.is_some();
                }
                Err(e) => notes.push(e),
            }
        }
    } else if has_meta && matches!(codec, "ac3" | "eac3") {
        notes.push(format!(
            "{} ไม่มีที่เก็บข้อมูลเพลงกับรูปปก",
            if codec == "ac3" { "AC-3" } else { "E-AC-3" }
        ));
    }
    (tags_n, cover_ok, final_tmp, _g3)
}

/// ตรวจไฟล์ใหม่ ชนิดตรง ความยาวตรง
pub(super) fn verify_new(
    c: &Ctx,
    final_tmp: &Path,
    spec: &EncodeSpec,
    f: &AudioFile,
    speedk: f64,
) -> Result<(), ApplyProblem> {
    (c.emit)("กำลังตรวจไฟล์ใหม่", 99.0, None);
    let g = probe(c.tools, final_tmp).map_err(|e| {
        fail(
            "verify",
            "ไฟล์ใหม่อ่านไม่ได้",
            vec![e, "ลบไฟล์ใหม่แล้ว".into(), c.untouched.into()],
        )
    })?;
    if g.codec != spec.probe_codec() {
        return Err(fail(
            "verify",
            "ไฟล์ใหม่ไม่ใช่ชนิดที่ตั้ง",
            vec![
                format!("ได้ {} แทน {}", g.codec, spec.probe_codec()),
                "ลบไฟล์ใหม่แล้ว".into(),
                c.untouched.into(),
            ],
        ));
    }
    let want = f.duration * speedk;
    if f.duration > 0.0 && (g.duration - want).abs() > (want * 0.01).max(1.0) {
        return Err(fail(
            "verify",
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
            crate::cover::rename::move_no_replace(final_tmp, &dest)
                .map_err(|p| fail("other", "ตั้งชื่อไฟล์ใหม่ไม่ได้", vec![p.title, untouched.into()]))?;
        } else {
            return Err(fail(
                "other",
                "ตั้งชื่อไฟล์ใหม่ไม่ได้",
                vec![p.title, untouched.into()],
            ));
        }
    }
    Ok(dest)
}
