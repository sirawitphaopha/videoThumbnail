//! ใส่โปสเตอร์ลงไฟล์ ตั้งชื่อไฟล์ใหม่ สั่ง mkvmerge หรือ ffmpeg ตรวจปกที่ใส่แล้ว
//! แยกจาก poster/mod.rs ตอนแบ่งไฟล์ทั้งโปรเจกต์ (BUGS ข้อ 153 ขั้น 12) ย้ายมาทั้งก้อน · ของที่ mod.rs กับไฟล์ข้างกันใช้ร่วม เติม pub(crate) เท่าที่ตัวคอมไพล์ต้องการ
use super::apply_new::make_new;
use super::precheck::{Way, chosen_problem, cover_name, mode_of, output_problem, space_need};
use super::*;
use crate::app::finish::Trouble;
use crate::app::finish::{Fate, Original, Output};
use crate::app::lock::LockExt;
use crate::app::mux_log::original_after;
use crate::app::precheck::{
    SourceCheck, movie_seen, must_be_free, must_be_unchanged, must_have_space, must_read_to_end,
};

// ---------------------------------------------------------------- ใส่โปสเตอร์

#[derive(Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ApplyReq {
    path: String,
    output: Output,
    check_source: bool,
    check_output: bool,
    original: Original,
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
    mode: Way,
    output: String,
    counts: Counts,
    verified: bool,
    /// แก้ในไฟล์เดียวกันไม่มีไฟล์เดิม ได้ None
    original: Fate,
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

pub(crate) fn apply(
    app: &AppHandle,
    req: &ApplyReq,
    jobs: &Arc<crate::app::jobs::Jobs>,
) -> Result<ApplyResult, ApplyProblem> {
    let st = app.state::<PosterState>();
    let d = dirs(app).map_err(|e| fail(Trouble::Other, "ใส่โปสเตอร์ไม่สำเร็จ", vec![e]))?;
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
    crate::app::library::can_mux(&ext)
        .map_err(|e| fail(Trouble::BadSource, e, vec![untouched.clone()]))?;
    let Some((poster, pformat)) = st.chosen.lock_or_recover().clone() else {
        return Err(fail(
            Trouble::NoCover,
            "ยังไม่ได้ใส่รูปโปสเตอร์",
            vec!["ใส่รูปแล้วกด ใช้รูปนี้ ในหน้าต่างครอปก่อน".into()],
        ));
    };
    if let Some(p) = chosen_problem(&poster, req.chosen_sha.as_deref(), &untouched) {
        return Err(p);
    }
    let seen = movie_seen(&src)?;
    let mode = mode_of(req.output, &src);

    // ไฟล์ถูกเปิดอยู่ · แก้ในไฟล์เดิม (cover) ต้องเช็กก่อนเสมอ · ห่อเป็น MKV ใหม่ก็เช็ก เพราะตอนจบต้องย้ายไฟล์เดิม
    must_be_free(&src, &untouched)?;
    let src_json = ffprobe_json(&d.tools, &src).map_err(|e| {
        fail(
            Trouble::BadSource,
            "อ่านไฟล์ต้นทางไม่ได้",
            vec![e, untouched.clone()],
        )
    })?;
    let src_streams = streams_of(&src_json);
    let src_duration = duration_of(&src_json);

    // ที่อยู่ไฟล์ใหม่ · ชื่อซ้ำไม่เขียนทับ
    let target = match mode {
        Way::Cover => src.clone(),
        _ => new_target(&src, req.output, req.name.as_deref()).map_err(|p| {
            let mut detail: Vec<String> = p.detail.into_iter().collect();
            detail.push(untouched.clone());
            fail(Trouble::Name, p.title, detail)
        })?,
    };
    if let Some(p) = output_problem(mode, &src, &target, &untouched) {
        return Err(p);
    }
    // ตัวเฝ้าโฟลเดอร์ข้ามไฟล์ต้นทางกับปลายทางของงานนี้จนงานจบ (BUGS ข้อ 312.1)
    let _own = crate::app::library::watch::own(&[&src, &target]);
    let partial = crate::app::long_path::beside(&target, ".partial");
    // จดไฟล์ .partial ลงทะเบียนไฟล์ทำค้าง ไฟดับหรือโปรแกรมพังกลางทาง เปิดครั้งหน้าลบให้ ไม่ค้างหลาย GB ข้างหนัง
    // ไฟล์ใหม่ทำเสร็จแล้วแต่ยังไม่ทันย้ายเข้าชื่อจริง ย้ายให้ (AUDIT-2026-12-12 ข้อ 14 · BUGS ข้อ 438.1)
    let mut tracked: Option<crate::app::inflight::Tracked> = None;
    must_have_space(
        &dir,
        space_need(mode, seen.size, poster.len() as u64),
        &untouched,
    )?;

    // MP4 · แทร็กที่ใส่ไม่ได้ต้องได้รับอนุญาตให้ทิ้งก่อน
    if mode == Way::Mp4
        && let Some((title, mut detail)) = mp4_refusal(&src_streams, &req.drop)
    {
        detail.push(untouched);
        return Err(fail(Trouble::Mp4, title, detail));
    }

    // ตรวจไฟล์ต้นทางก่อน · อ่านทุกแพ็กเก็ตโดยไม่ถอดภาพ
    if req.check_source {
        let check = SourceCheck {
            tools: &d.tools,
            src: &src,
            seconds: src_duration.unwrap_or(0.0),
            next: match mode {
                Way::Cover => "เปลี่ยนรูปแนบ",
                Way::Mp4 => "ส่งออกเป็น MP4",
                Way::Wrap => "ห่อเป็น MKV",
            },
            skip_hint: "ปิดตัวเลือก ตรวจไฟล์ต้นทางก่อนห่อเป็น MKV ถ้าต้องการทำต่อ",
            untouched: &untouched,
        };
        must_read_to_end(&check, &stop, &emit)?;
    }

    // เขียนรูปโปสเตอร์ลงโฟลเดอร์ชั่วคราวของโปรแกรม
    std::fs::create_dir_all(&d.work)
        .map_err(|e| fail(Trouble::Other, "สร้างโฟลเดอร์ชั่วคราวไม่ได้", vec![e.to_string()]))?;
    let (land, cover_name, mime) = cover_name(&poster, &pformat);
    let cover_file = d.work.join(format!("poster-{}.{pformat}", pi::unique()));
    std::fs::write(&cover_file, &poster)
        .map_err(|e| fail(Trouble::Other, "เขียนรูปโปสเตอร์ไม่ได้", vec![e.to_string()]))?;
    let poster_sha = crate::media::probe::hex(&Sha256::digest(&poster));
    let cleanup_cover = scopeguard(cover_file.clone());

    let mut notes: Vec<String> = vec![];
    let result_counts: Counts;
    let verified: bool;
    let mut warned = false;

    let keep_old = |atts: &[(String, String, u64)], ids: &[u64], skip_sha: &str| {
        keep_old(app, &d.tools, &src, atts, ids, skip_sha)
    };
    // ตรวจไม่ผ่าน ชั้นวางขึ้นว่าไฟล์เปลี่ยนหลังตรวจ ไม่จดค่า hash ของไฟล์ที่น่าสงสัยเป็นฐาน (AUDIT-2026-12-12 ข้อ 15 · BUGS ข้อ 441.4)
    let edited_but_bad = || {
        crate::app::library::refresh_own_edit(app, &target, true, &|pct| {
            emit("กำลังจดค่า hash ใหม่", pct, None, None)
        })
    };
    let job = ApplyJob {
        d: &d,
        keep_old: &keep_old,
        edited_but_bad: &edited_but_bad,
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
    if mode == Way::Cover {
        // ① MKV อยู่แล้ว แก้รูปแนบในไฟล์เดิม (apply_cover.rs)
        result_counts = replace_cover(&job, &mut notes)?;
        // ทางนี้ตรวจปกกับจำนวนแทร็กเสมอ แต่ไม่ได้อ่านทั้งไฟล์ ปิดตัวเลือกตรวจไว้ก็ไม่บอกว่าตรวจไฟล์ใหม่ผ่าน (BUGS ข้อ 1534)
        verified = req.check_output;
    } else {
        // ② ③ ทำไฟล์ใหม่เป็น .partial ในโฟลเดอร์เดียวกัน (apply_new.rs)
        let made = make_new(&job, &mut notes)?;
        result_counts = made.counts;
        verified = made.verified;
        warned = made.warned;
        tracked = Some(made.tracked);
    }

    // ไฟล์เดิม · ย้ายไปโฟลเดอร์ไฟล์เดิม หรือลงถังขยะ (เฉพาะหลังตรวจผ่าน) · แก้ในไฟล์เดียวกันไม่มีไฟล์เดิม
    // ตัวจัดการอยู่ outfile.rs finish_output ใช้ร่วมกับหน้าเสียงและซับ
    let mut original = Fate::None;
    let mut original_to = None;
    if mode != Way::Cover {
        must_be_unchanged(&src, seen, &partial)?;
        if let Some(t) = &tracked {
            t.ready().map_err(|e| {
                let _ = std::fs::remove_file(&partial);
                fail(Trouble::Other, e, vec![untouched.clone()])
            })?;
        }
        (original, original_to) = finish_output(
            app,
            &src,
            &target,
            &partial,
            (original_after(req.original, warned), verified),
            &untouched,
            &mut notes,
        )?;
    }
    drop(cleanup_cover);

    // คลังหนัง · แก้ในไฟล์เดิม จดขนาดใหม่ไม่ให้ขึ้นว่าไฟล์ถูกเปลี่ยน · ไฟล์ใหม่ อ่านโฟลเดอร์ใหม่ให้ขึ้นชั้น
    if mode == Way::Cover {
        emit("กำลังจดข้อมูลไฟล์ใหม่", 100.0, None, None);
        crate::app::library::refresh_own_edit(app, &target, false, &|pct| {
            emit("กำลังจดค่า hash ใหม่", pct, None, None)
        });
    } else {
        // ไฟล์เดิมย้ายออกแล้ว ไฟล์ใหม่คือเรื่องนั้นต่อ (moved.rs) จดขนาดกับค่า hash ใหม่ ไม่ให้ขึ้นว่าไฟล์ถูกเปลี่ยนหลังตรวจ (BUGS ข้อ 1518)
        if original != Fate::None {
            emit("กำลังจดข้อมูลไฟล์ใหม่", 100.0, None, None);
            crate::app::library::refresh_own_edit(app, &target, false, &|pct| {
                emit("กำลังจดค่า hash ใหม่", pct, None, None)
            });
        }
        let lib = app.state::<Arc<crate::app::library::LibraryStore>>();
        let _ = crate::app::library::scan_library(app.clone(), lib);
    }
    Ok(ApplyResult {
        mode,
        output: target.to_string_lossy().to_string(),
        counts: result_counts,
        verified,
        original,
        original_to,
        notes,
    })
}
