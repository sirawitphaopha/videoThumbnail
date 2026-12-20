//! ใส่โปสเตอร์ลงไฟล์ ตั้งชื่อไฟล์ใหม่ สั่ง mkvmerge หรือ ffmpeg ตรวจปกที่ใส่แล้ว
//! แยกจาก poster/mod.rs ตอนแบ่งไฟล์ทั้งโปรเจกต์ (BUGS ข้อ 153 ขั้น 12) ย้ายมาทั้งก้อน · ของที่ mod.rs กับไฟล์ข้างกันใช้ร่วม เติม pub(crate) เท่าที่ตัวคอมไพล์ต้องการ
use super::*;
use crate::app::lock::LockExt;
use crate::app::tools::is_time_note;

// ---------------------------------------------------------------- ใส่โปสเตอร์

#[derive(Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ApplyReq {
    path: String,
    /// mkv | mp4
    output: String,
    check_source: bool,
    check_output: bool,
    /// keep | trash
    original: String,
    /// เลขแทร็ก (ffprobe) ที่ยอมทิ้งตอนส่งออก MP4
    #[serde(default)]
    drop: Vec<u64>,
    /// ชื่อไฟล์ใหม่ไม่รวมนามสกุล · ไม่ส่งมาใช้ชื่อไฟล์ต้นทาง · เปลี่ยนรูปแนบในไฟล์เดิมไม่ใช้ค่านี้
    #[serde(default)]
    name: Option<String>,
    /// ลายนิ้วมือของรูปที่จอแสดงตอนกดใช้ (RenderInfo.sha) ไม่ตรงกับรูปที่จะเขียนไม่ทำ (AUDIT-2026-12-12 ข้อ 79)
    #[serde(default)]
    chosen_sha: Option<String>,
}

/// ลายนิ้วมือของรูปที่กดใช้ sha256 16 ตัวแรก · ใช้ทั้งตอนส่งให้หน้าจอและตอนเทียบก่อนเขียน
pub(crate) fn chosen_sha(bytes: &[u8]) -> String {
    crate::media::probe::hex(&Sha256::digest(bytes))
        .chars()
        .take(16)
        .collect()
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct ApplyResult {
    /// cover เปลี่ยนแค่รูปแนบ · wrap ห่อเป็น MKV · mp4 ส่งออก MP4
    mode: String,
    output: String,
    counts: Counts,
    verified: bool,
    /// kept ย้ายไปไฟล์เดิม · trash ลงถังขยะ · none ไม่มีไฟล์เดิม (แก้ในไฟล์เดียวกัน)
    original: String,
    original_to: Option<String>,
    notes: Vec<String>,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct Progress {
    phase: String,
    percent: f64,
    eta: Option<f64>,
    next: Option<String>,
}

/// ที่อยู่ไฟล์ใหม่ · ไม่ได้พิมพ์ชื่อหรือพิมพ์เท่าเดิมใช้ชื่อไฟล์ต้นทาง · ชื่อที่พิมพ์ผ่านตัวเช็กตัวเดียวกับปุ่มเปลี่ยนชื่อบนชั้นวาง
pub(crate) fn new_target(
    src: &Path,
    output: &str,
    name: Option<&str>,
) -> Result<PathBuf, RenameProblem> {
    let stem = src
        .file_stem()
        .unwrap_or_default()
        .to_string_lossy()
        .to_string();
    let plain = src.with_file_name(format!(
        "{stem}.{}",
        if output == "mp4" { "mp4" } else { "mkv" }
    ));
    match name {
        Some(n) if n != stem => rename::check_name(&plain, n),
        _ => Ok(plain),
    }
}

/// เช็กไฟล์ปลายทางก่อนลงมือ · ปลายทางชื่อเดียวกับไฟล์ต้นทางไม่นับว่าซ้ำ เพราะไฟล์ต้นทางย้ายออกตอนจบ
pub(crate) fn target_problem(src: &Path, target: &Path) -> Option<RenameProblem> {
    let same = target.to_string_lossy().to_lowercase() == src.to_string_lossy().to_lowercase();
    if !same && target.exists() {
        return Some(RenameProblem {
            kind: "duplicate",
            title: "ในโฟลเดอร์นี้มีไฟล์ชื่อนี้อยู่แล้ว ตั้งชื่ออื่น".into(),
            detail: None,
        });
    }
    // ระหว่างทำไฟล์ต่อท้าย .partial (8 ตัว)
    if target.to_string_lossy().encode_utf16().count() + 8 > MAX_PATH_LEN {
        return Some(RenameProblem {
            kind: "long",
            title: "ชื่อยาวเกินไป".into(),
            detail: Some("ที่อยู่ไฟล์ยาวเกินที่ Windows รับได้ ตั้งชื่อให้สั้นลง".into()),
        });
    }
    None
}

/// ส่งออกเป็น MP4 ได้ไหม · คืนหัวเรื่องกับรายละเอียดเมื่อไม่ได้ · แทร็กที่ใส่ไม่ได้ต้องได้รับอนุญาตให้ทิ้งก่อน
/// ทิ้งแทร็กแล้วไฟล์ใหม่ไม่เหลือภาพก็ไม่ได้ · เดิมหน้าต่างเตือนทิ้งแทร็กภาพที่ใส่ MP4 ไม่ได้ไปด้วย ได้ MP4 ที่มีแต่เสียงแต่ขึ้นตรวจผ่าน (AUDIT 12 พ.ย. 2569 ข้อ 7)
pub(crate) fn mp4_refusal(src: &[StreamInfo], drop: &[u64]) -> Option<(String, Vec<String>)> {
    if let Some(v) = src.iter().find(|s| s.kind == "video")
        && !src
            .iter()
            .any(|s| s.kind == "video" && !drop.contains(&s.index))
    {
        return Some((
            "ส่งออกเป็น MP4 ไม่ได้".into(),
            vec![
                v.why.clone().unwrap_or_default(),
                "ไฟล์ใหม่จะไม่มีภาพ ใช้ MKV แทน".into(),
            ],
        ));
    }
    let bad: Vec<&StreamInfo> = src
        .iter()
        .filter(|s| s.mp4 == "no" && !drop.contains(&s.index))
        .collect();
    if let Some(v) = bad.iter().find(|s| s.kind == "video") {
        return Some((
            "ส่งออกเป็น MP4 ไม่ได้".into(),
            vec![v.why.clone().unwrap_or_default(), "ใช้ MKV แทน".into()],
        ));
    }
    if !bad.is_empty() {
        return Some((format!("มีแทร็กที่ใส่ใน MP4 ไม่ได้ {} อัน", bad.len()), vec![]));
    }
    None
}

pub(crate) fn apply(
    app: &AppHandle,
    req: &ApplyReq,
    jobs: &Arc<crate::app::jobs::Jobs>,
) -> Result<ApplyResult, ApplyProblem> {
    let st = app.state::<PosterState>();
    let d = dirs(app).map_err(|e| fail("other", "ใส่โปสเตอร์ไม่สำเร็จ", vec![e]))?;
    let stop = || st.cancel.load(Ordering::SeqCst) || jobs.cancelled();
    let emit = |phase: &str, percent: f64, eta: Option<f64>, next: Option<&str>| {
        let _ = app.emit(
            "poster-progress",
            Progress {
                phase: phase.into(),
                percent,
                eta,
                next: next.map(String::from),
            },
        );
    };
    let src = PathBuf::from(&req.path);
    let src_name = src
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_default();
    let untouched = format!("ไฟล์เดิม {src_name} ไม่ถูกแตะ");
    let dir = src.parent().map(Path::to_path_buf).unwrap_or_default();
    let ext = src
        .extension()
        .map(|e| e.to_string_lossy().to_lowercase())
        .unwrap_or_default();
    let Some((poster, pformat)) = st.chosen.lock_or_recover().clone() else {
        return Err(fail(
            "nocover",
            "ยังไม่ได้ใส่รูปโปสเตอร์",
            vec!["ใส่รูปแล้วกด ใช้รูปนี้ ในหน้าต่างครอปก่อน".into()],
        ));
    };
    // รูปที่จะเขียนต้องเป็นรูปเดียวกับที่จอแสดง หน้าจอส่งลายนิ้วมือของรูปที่กดใช้มาด้วย ไม่พึ่งสถานะกลางอย่างเดียว
    // แบบ Jellyfin ที่ส่งตัวระบุรูปไปกับคำสั่งบันทึกทุกครั้ง กันบั๊กตระกูล B5 ที่หน้าอื่นใช้หน้าครอปตัวเดียวกันแล้วทับรูปกลาง (AUDIT-2026-12-12 ข้อ 79 · BUGS ข้อ 482.4)
    if let Some(want) = req.chosen_sha.as_deref()
        && chosen_sha(&poster) != want
    {
        return Err(fail(
            "nocover",
            "รูปที่จะเขียนไม่ตรงกับรูปบนจอ",
            vec![
                "รูปที่กดใช้ถูกเปลี่ยนจากหน้าอื่นระหว่างนั้น กด ใช้รูปนี้ ในหน้าครอปอีกครั้ง".into(),
                untouched,
            ],
        ));
    }
    let src_size = std::fs::metadata(&src)
        .map_err(|_| {
            fail(
                "other",
                "หาไฟล์หนังไม่เจอ",
                vec!["ไดรฟ์อาจถอดออกอยู่ หรือไฟล์ถูกย้ายไปแล้ว".into()],
            )
        })?
        .len();
    let mode = if req.output == "mp4" {
        "mp4"
    } else if ext == "mkv" {
        "cover"
    } else {
        "wrap"
    };

    // ไฟล์ถูกเปิดอยู่ · แก้ในไฟล์เดิม (cover) ต้องเช็กก่อนเสมอ · ห่อเป็น MKV ใหม่ก็เช็ก เพราะตอนจบต้องย้ายไฟล์เดิม
    if !not_in_use(&src) {
        return Err(fail(
            "inuse",
            "ไฟล์ถูกเปิดอยู่ในโปรแกรมอื่น",
            vec!["ปิดโปรแกรมเล่นหนังก่อน แล้วกดลองใหม่".into(), untouched],
        ));
    }
    let src_json = ffprobe_json(&d.tools, &src)
        .map_err(|e| fail("badsource", "อ่านไฟล์ต้นทางไม่ได้", vec![e, untouched.clone()]))?;
    let src_streams = streams_of(&src_json);
    let src_duration = duration_of(&src_json);

    // ที่อยู่ไฟล์ใหม่ · ชื่อซ้ำไม่เขียนทับ
    let target = match mode {
        "cover" => src.clone(),
        _ => new_target(&src, &req.output, req.name.as_deref()).map_err(|p| {
            let mut detail: Vec<String> = p.detail.into_iter().collect();
            detail.push(untouched.clone());
            fail("name", p.title, detail)
        })?,
    };
    let same_name = target.to_string_lossy().to_lowercase() == src.to_string_lossy().to_lowercase();
    if mode != "cover" && !same_name && target.exists() {
        return Err(fail(
            "exists",
            "มีไฟล์ชื่อนี้อยู่แล้ว ไม่เขียนทับ",
            vec![target.to_string_lossy().to_string(), untouched],
        ));
    }
    // ตัวเฝ้าโฟลเดอร์ข้ามไฟล์ต้นทางกับปลายทางของงานนี้จนงานจบ (BUGS ข้อ 312.1)
    let _own = crate::app::library::watch::own(&[&src, &target]);
    let partial = PathBuf::from(format!("{}.partial", target.to_string_lossy()));
    // จดไฟล์ .partial ลงทะเบียนไฟล์ทำค้าง ไฟดับหรือโปรแกรมพังกลางทาง เปิดครั้งหน้าลบให้ ไม่ค้างหลาย GB ข้างหนัง
    // ไฟล์ใหม่ทำเสร็จแล้วแต่ยังไม่ทันย้ายเข้าชื่อจริง ย้ายให้ (AUDIT-2026-12-12 ข้อ 14 · BUGS ข้อ 438.1)
    let mut tracked: Option<crate::app::inflight::Tracked> = None;
    // ไฟล์ใหม่ต่อท้าย .partial (8 ตัว) · เปลี่ยนรูปแนบแก้ในไฟล์เดิม ไม่มีไฟล์ใหม่ ไม่ต้องบวก (เดิมบวกทุกโหมด ไฟล์ที่ที่อยู่ยาว 252–259 ใส่ปกไม่ได้)
    if target.to_string_lossy().encode_utf16().count() + if mode == "cover" { 0 } else { 8 }
        > MAX_PATH_LEN
    {
        return Err(fail(
            "other",
            "ที่อยู่ไฟล์ยาวเกินไป",
            vec!["เปลี่ยนชื่อไฟล์ให้สั้นลงก่อน".into(), untouched],
        ));
    }

    // ที่ว่างในไดรฟ์ · ห่อเป็น MKV ใหม่ต้องการราวขนาดไฟล์เดิม
    let need = if mode == "cover" {
        poster.len() as u64 * 2 + 16 * 1024 * 1024
    } else {
        src_size + poster.len() as u64 + 64 * 1024 * 1024
    };
    let free = free_space(&dir);
    if free < need {
        return Err(fail(
            "space",
            format!("พื้นที่ในไดรฟ์ {} ไม่พอ", drive_letter(&dir)),
            vec![
                format!("ต้องการ {} แต่เหลือ {}", fmt_gb(need), fmt_gb(free)),
                untouched,
            ],
        ));
    }

    // MP4 · แทร็กที่ใส่ไม่ได้ต้องได้รับอนุญาตให้ทิ้งก่อน
    if mode == "mp4"
        && let Some((title, mut detail)) = mp4_refusal(&src_streams, &req.drop)
    {
        detail.push(untouched);
        return Err(fail("mp4", title, detail));
    }

    // ตรวจไฟล์ต้นทางก่อน · อ่านทุกแพ็กเก็ตโดยไม่ถอดภาพ จับไฟล์ที่โครงเสียหรือขาดท้าย (ตรวจละเอียดจริงอยู่หน้าตรวจไฟล์ ขั้น 6)
    let next_after_check = if mode == "cover" {
        "เปลี่ยนรูปแนบ"
    } else if mode == "mp4" {
        "ส่งออกเป็น MP4"
    } else {
        "ห่อเป็น MKV"
    };
    if req.check_source {
        emit("กำลังตรวจไฟล์ต้นทาง", 0.0, None, Some(next_after_check));
        let t0 = Instant::now();
        let r = read_all(&d, &src, src_duration.unwrap_or(0.0), &stop, &mut |pct| {
            emit(
                "กำลังตรวจไฟล์ต้นทาง",
                pct,
                eta(t0, pct),
                Some(next_after_check),
            )
        })
        .map_err(|e| fail("tool", "ตรวจไฟล์ต้นทางไม่สำเร็จ", vec![e, untouched.clone()]))?;
        match r {
            ReadAll::Cancelled => return Err(cancelled(&untouched, None)),
            ReadAll::Clean => {}
            ReadAll::Bad(first) => {
                return Err(fail(
                    "badsource",
                    "ไฟล์ต้นทางมีที่เสียอยู่แล้ว",
                    vec![
                        first,
                        "ปิดตัวเลือก ตรวจไฟล์ต้นทางก่อนห่อเป็น MKV ถ้าต้องการทำต่อ".into(),
                        untouched,
                    ],
                ));
            }
        }
    }

    // เขียนรูปโปสเตอร์ลงโฟลเดอร์ชั่วคราวของโปรแกรม
    std::fs::create_dir_all(&d.work)
        .map_err(|e| fail("other", "สร้างโฟลเดอร์ชั่วคราวไม่ได้", vec![e.to_string()]))?;
    // รูปแนวนอนแนบชื่อ cover_land · แนวตั้งหรือจัตุรัสชื่อ cover ตามธรรมเนียมไฟล์แนบของ MKV
    // ไฟล์หนึ่งมีได้ทั้งสองปก ชั้นวางสลับดูได้ (พี่กัน 7 พ.ย. 2569 *"ทำระบบนี้มาเลย ให้เเนบหลายรูปได้ เเละทำระบบที่ดูรูปแบบเเนวตั้ง หรือเเนวนอนได้"*)
    let land = image::ImageReader::new(std::io::Cursor::new(&poster[..]))
        .with_guessed_format()
        .ok()
        .and_then(|r| r.into_dimensions().ok())
        .map(|(w, h)| w > h)
        .unwrap_or(false);
    let stem = if land { "cover_land" } else { "cover" };
    let cover_name = format!("{stem}.{pformat}");
    let mime = if pformat == "png" {
        "image/png"
    } else {
        "image/jpeg"
    };
    let cover_file = d.work.join(format!("poster-{}.{pformat}", pi::unique()));
    std::fs::write(&cover_file, &poster)
        .map_err(|e| fail("other", "เขียนรูปโปสเตอร์ไม่ได้", vec![e.to_string()]))?;
    let poster_sha = crate::media::probe::hex(&Sha256::digest(&poster));
    let cleanup_cover = scopeguard(cover_file.clone());

    let mut notes: Vec<String> = vec![];
    let result_counts: Counts;
    let verified: bool;

    let job = ApplyJob {
        app,
        d: &d,
        src: &src,
        target: &target,
        partial: &partial,
        mode,
        land,
        cover_name: &cover_name,
        mime,
        cover_file: &cover_file,
        poster_sha: &poster_sha,
        src_json: &src_json,
        src_streams: &src_streams,
        src_duration,
        untouched: &untouched,
        check_output: req.check_output,
        drop: &req.drop,
        emit: &emit,
        stop: &stop,
    };
    if mode == "cover" {
        // ① MKV อยู่แล้ว แก้รูปแนบในไฟล์เดิม (apply_cover.rs)
        result_counts = replace_cover(&job, &mut notes)?;
        verified = true;
    } else {
        // ② ③ ทำไฟล์ใหม่เป็น .partial ในโฟลเดอร์เดียวกัน (apply_new.rs)
        let (counts, ok, t) = make_new(&job, &mut notes)?;
        result_counts = counts;
        verified = ok;
        tracked = Some(t);
    }

    // ไฟล์เดิม · ย้ายไปโฟลเดอร์ไฟล์เดิม หรือลงถังขยะ (เฉพาะหลังตรวจผ่าน) · แก้ในไฟล์เดียวกันไม่มีไฟล์เดิม
    // ตัวจัดการอยู่ outfile.rs finish_output ใช้ร่วมกับหน้าเสียงและซับ
    let mut original = "none".to_string();
    let mut original_to = None;
    if mode != "cover" {
        if let Some(t) = &tracked {
            t.ready();
        }
        (original, original_to) = finish_output(
            app,
            &src,
            &target,
            &partial,
            (&req.original, verified),
            &untouched,
            &mut notes,
        )?;
    }
    drop(cleanup_cover);

    // คลังหนัง · แก้ในไฟล์เดิม จดขนาดใหม่ไม่ให้ขึ้นว่าไฟล์ถูกเปลี่ยน · ไฟล์ใหม่ อ่านโฟลเดอร์ใหม่ให้ขึ้นชั้น
    if mode == "cover" {
        emit("กำลังจดข้อมูลไฟล์ใหม่", 100.0, None, None);
        crate::app::library::refresh_own_edit(app, &target, false, &|pct| {
            emit("กำลังจดค่า hash ใหม่", pct, None, None)
        });
    } else {
        let lib = app.state::<Arc<crate::app::library::LibraryStore>>();
        let _ = crate::app::library::scan_library(app.clone(), lib);
    }
    Ok(ApplyResult {
        mode: mode.into(),
        output: target.to_string_lossy().to_string(),
        counts: result_counts,
        verified,
        original,
        original_to,
        notes,
    })
}

/// ผลอ่านทุกแพ็กเก็ตของไฟล์
pub(super) enum ReadAll {
    Clean,
    Bad(String),
    Cancelled,
}

/// อ่านทุกแพ็กเก็ตโดยไม่ถอดภาพ (ffmpeg -c copy -f null) จับไฟล์ที่โครงเสียหรือขาดท้าย · ใช้ทั้งตรวจไฟล์ต้นทาง และตรวจหลังเปลี่ยนปกในไฟล์เดิม
/// แยกจากก้อนตรวจไฟล์ต้นทางเดิมตอนทำ AUDIT-2026-12-12 ข้อ 78 (BUGS ข้อ 482.3) เนื้อเดิม
pub(super) fn read_all(
    d: &Dirs,
    file: &Path,
    total: f64,
    stop: &dyn Fn() -> bool,
    on_pct: &mut dyn FnMut(f64),
) -> Result<ReadAll, String> {
    let args: Vec<OsString> = [
        "-hide_banner",
        "-nostdin",
        "-v",
        "error",
        "-progress",
        "pipe:1",
        "-nostats",
        "-i",
    ]
    .iter()
    .map(OsString::from)
    .chain([file.as_os_str().to_owned()])
    .chain(
        ["-map", "0", "-c", "copy", "-f", "null", "-"]
            .iter()
            .map(OsString::from),
    )
    .collect();
    let mut last = Instant::now() - Duration::from_secs(1);
    let r = run_live(&d.tools, "ffmpeg", &args, stop, &mut |l| {
        if let Some(us) = l
            .strip_prefix("out_time_us=")
            .and_then(|v| v.parse::<f64>().ok())
            && total > 0.0
            && last.elapsed() >= Duration::from_millis(100)
        {
            last = Instant::now();
            on_pct((us / 1e6 / total * 100.0).clamp(0.0, 100.0));
        }
    })?;
    Ok(match r {
        Run::Cancelled => ReadAll::Cancelled,
        Run::Done(status, stderr) => {
            // คำเตือนเรื่องลำดับเวลาของตัวเขียนทดสอบ (null) ไม่ใช่ไฟล์เสีย · ไฟล์ VOB MPG TS ที่ดีขึ้นแบบนี้เป็นปกติ (ผลเทสขั้น 4)
            let errs: Vec<&str> = stderr
                .lines()
                .map(str::trim)
                .filter(|l| !l.is_empty() && !is_time_note(l))
                .collect();
            if status.success() && errs.is_empty() {
                ReadAll::Clean
            } else {
                ReadAll::Bad(
                    errs.first()
                        .map(|e| e.chars().take(120).collect())
                        .unwrap_or_else(|| "อ่านไฟล์ไม่จบ".into()),
                )
            }
        }
    })
}

/// ไฟล์แนบเลขนี้เป็นรูปแนวนอนไหม · ดึงออกมาที่โฟลเดอร์ชั่วคราวของโปรแกรม อ่านขนาด แล้วลบ
pub(super) fn attachment_is_land(d: &Dirs, file: &Path, id: u64) -> Option<bool> {
    let out = d.work.join(format!("att-{}", pi::unique()));
    let mut target = OsString::from(format!("{id}:"));
    target.push(out.as_os_str());
    let r = run_tool_timeout(
        &d.tools,
        "mkvextract",
        [file.as_os_str(), OsStr::new("attachments"), &target],
        Duration::from_secs(120),
    )
    .ok();
    let dims = r
        .filter(|r| tool_succeeded("mkvextract", &r.status))
        .and_then(|_| {
            image::ImageReader::open(&out)
                .ok()?
                .with_guessed_format()
                .ok()?
                .into_dimensions()
                .ok()
        });
    let _ = std::fs::remove_file(&out);
    dims.map(|(w, h)| w > h)
}

/// ปกแนวเดียวกัน (ชื่อ cover หรือ cover_land ตามรูปใหม่) มีอันเดียว ชื่อกับชนิดถูก ดึงออกมาแล้ว hash ตรงกับรูปที่โปรแกรมทำ
pub(super) fn verify_cover(
    d: &Dirs,
    file: &Path,
    name: &str,
    mime: &str,
    sha: &str,
) -> Result<(), String> {
    let atts = mkv_attachments(&d.tools, file)?;
    let stem = crate::media::probe::att_stem(name);
    let covers: Vec<&(String, String, u64)> = atts
        .iter()
        .filter(|a| crate::media::probe::att_stem(&a.0) == stem)
        .collect();
    if covers.len() != 1 || covers[0].0 != name || covers[0].1 != mime {
        return Err(format!(
            "ปกในไฟล์ {:?} ต้องมี {name} อันเดียว",
            covers.iter().map(|c| &c.0).collect::<Vec<_>>()
        ));
    }
    let out = d.work.join(format!("verify-{}", pi::unique()));
    // ลบไฟล์ที่ดึงออกมาตอนออกจากฟังก์ชันทุกทาง รวมตอนดึงไม่ทันแล้วออกกลางทาง (BUGS ข้อ 601.5 · เดิมค้างในโฟลเดอร์ทำงาน)
    let _clean = scopeguard(out.clone());
    let mut target = OsString::from(format!("{}:", covers[0].2));
    target.push(out.as_os_str());
    let r = run_tool_timeout(
        &d.tools,
        "mkvextract",
        [file.as_os_str(), OsStr::new("attachments"), &target],
        Duration::from_secs(120),
    )?;
    let got = std::fs::read(&out).map(|b| crate::media::probe::hex(&Sha256::digest(&b)));
    if !tool_succeeded("mkvextract", &r.status) || got.as_deref().ok() != Some(sha) {
        return Err("ปกที่ดึงออกมาไม่ตรงกับรูปที่ทำ".into());
    }
    Ok(())
}
