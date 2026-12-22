//! คุมขั้นตอนรวมไฟล์ · เช็กก่อนทำ (precheck.rs) ทำไฟล์ใหม่ (run.rs produce) ย้ายไฟล์เดิม จดลงคลัง
//! แยกจาก mod.rs ตอนแบ่งไฟล์ (BUGS ข้อ 840.1) ส่วนที่ไม่พึ่งหน้าต่างโปรแกรมอยู่ precheck.rs กับ run.rs เทสเรียกตรงได้
use super::precheck::{Space, movie_path, mp4_ready, target_of, target_ready, tracks_ready};
use super::*;
use crate::app::lock::LockExt;
use crate::app::outfile::finish_output;
use crate::app::precheck::{SourceCheck, movie_size, must_be_free, must_read_to_end};

pub(super) fn apply(
    app: &AppHandle,
    req: &MergeReq,
    jobs: &Arc<crate::app::jobs::Jobs>,
) -> Result<MergeResult, ApplyProblem> {
    let st = app.state::<MergeState>();
    let (tools, work) = tools_of(app).map_err(|e| fail("other", "รวมไฟล์ไม่สำเร็จ", vec![e]))?;
    let stop = || st.cancel.load(Ordering::SeqCst) || jobs.cancelled();
    let emit = |phase: &str, percent: f64, eta: Option<f64>, next: Option<&str>| {
        let _ = app.emit(
            "merge-progress",
            Progress {
                phase: phase.into(),
                percent,
                eta,
                next: next.map(String::from),
                fin: false,
            },
        );
    };
    // ช่วงท้ายหลังเลยจุดที่หยุดได้ ส่ง final ทุกครั้ง
    let emit_final = |phase: &str, percent: f64| {
        let _ = app.emit(
            "merge-progress",
            Progress {
                phase: phase.into(),
                percent,
                eta: None,
                next: None,
                fin: true,
            },
        );
    };
    let src = movie_path(&req.movie);
    let src_name = src
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_default();
    let untouched = format!("ไฟล์เดิม {src_name} ไม่ถูกแตะ");
    let dir = src.parent().map(Path::to_path_buf).unwrap_or_default();
    let src_size = movie_size(&src)?;
    tracks_ready(req, &untouched)?;
    must_be_free(&src, &untouched)?;
    if req.output == "mp4" {
        mp4_ready(&req.tracks, &untouched)?;
    }
    let target = target_of(&src, &req.output);
    target_ready(&src, &target, &untouched)?;
    // ตัวเฝ้าโฟลเดอร์ข้ามไฟล์ต้นทางกับปลายทางของงานนี้จนงานจบ (BUGS ข้อ 312.1)
    let _own = crate::app::library::watch::own(&[&src, &target]);
    let partial = PathBuf::from(format!("{}.partial", target.to_string_lossy()));
    let covers: u64 = st
        .covers
        .lock_or_recover()
        .values()
        .map(|c| c.0.len() as u64)
        .sum();
    let need = Space::of(req, src_size, covers);
    need.ready(&dir, work.parent().unwrap_or(&work), &untouched)?;
    // ตรวจไฟล์ต้นทางก่อน · อ่านทุกแพ็กเก็ตโดยไม่ถอดภาพ (แบบหน้าใส่โปสเตอร์)
    if req.check_source {
        let check = SourceCheck {
            tools: &tools,
            src: &src,
            seconds: ffprobe_json(&tools, &src)
                .ok()
                .as_ref()
                .and_then(duration_of)
                .unwrap_or(0.0),
            next: "รวมเข้าไฟล์ใหม่",
            skip_hint: "ปิดตัวเลือก ตรวจไฟล์ต้นทางก่อน ถ้าต้องการทำต่อ",
            untouched: &untouched,
        };
        must_read_to_end(&check, &stop, &emit)?;
    }

    let mut notes = vec![];
    let new_covers = st.covers.lock_or_recover().clone();
    // จดไฟล์ .partial ลงทะเบียนไฟล์ทำค้าง ไฟดับกลางทางเปิดครั้งหน้าลบให้ ทำเสร็จแล้วแต่ยังไม่ทันย้ายเข้าชื่อจริง ย้ายให้
    // เดิมงานรวมไฟล์ไม่จด ไฟล์ขนาดเท่าหนังค้างข้างหนังตลอดไป (AUDIT-2026-12-12 ข้อ 14 · BUGS ข้อ 438.1)
    let tracked =
        crate::app::inflight::track(&partial, Some(&target), crate::app::inflight::Kind::Temp)
            .map_err(|e| fail("other", e, vec![untouched.clone()]))?;
    let made = produce(
        &ConvJob {
            tools: &tools,
            work: &work,
            stop: &stop,
            emit: &emit,
            untouched: &untouched,
        },
        req,
        &new_covers,
        &partial,
        &mut notes,
    )?;
    // กดหยุดระหว่างตรวจไฟล์ใหม่ · หยุดจริงก่อนแตะไฟล์เดิม ตามที่ข้อความยืนยันหยุดบอก (ผู้ช่วยตรวจขั้น 10 ข้อ 9)
    if stop() {
        let _ = std::fs::remove_file(&partial);
        return Err(cancelled(&untouched, None));
    }
    // การจับคู่เก็บไว้กับเรื่องเดิม · ไฟล์ใหม่คนละชื่อ (เช่น MP4 เป็น MKV) การจับคู่ไม่ตามไป บอกในผล (ข้อ 13)
    let old_pairs = {
        let lib = app.state::<Arc<crate::app::library::LibraryStore>>();
        let k = src.to_string_lossy().to_lowercase();
        lib.movies
            .lock_peek()
            .iter()
            .find(|m| m.path.to_lowercase() == k)
            .map_or(0, |m| m.pairs.len())
    };
    // จากนี้ไฟล์เดิมจะถูกย้าย หยุดไม่ได้แล้ว บอกหน้าจอก่อนแตะไฟล์เดิม (AUDIT ข้อ 14)
    // เดิมปุ่มหยุดยังอยู่จนจบ กล่องยืนยันบอกว่าไฟล์เดิมไม่ถูกแตะ ทั้งที่ไฟล์เดิมย้ายไปแล้วและงานไม่หยุด
    emit_final("กำลังย้ายไฟล์ใหม่เข้าที่", 100.0);
    // เช็กซ้ำก่อนย้ายไฟล์เดิม · ระหว่างรวมผู้ใช้อาจเปิดหนังเรื่องนี้ดู
    tracked
        .ready()
        .map_err(|e| fail("other", e, vec![untouched.clone()]))?;
    let (original, original_to) = finish_output(
        app,
        &src,
        &target,
        &partial,
        (&req.original, made.verified),
        &untouched,
        &mut notes,
    )?;
    if old_pairs > 0
        && !target
            .to_string_lossy()
            .eq_ignore_ascii_case(&src.to_string_lossy())
    {
        notes.push(format!("เรื่องเดิมจับคู่เสียงหรือซับไว้ {old_pairs} ไฟล์  ไฟล์ใหม่ชื่อนามสกุลต่างจากเดิม การจับคู่จึงไม่ตามไป แต่จับคู่ใหม่ได้ที่หน้านี้"));
    }
    // ไฟล์ใหม่ชื่อเดิม จดขนาดกับค่า hash ใหม่เป็นงานของโปรแกรมเอง ไม่ให้ชั้นวางขึ้นว่าไฟล์ถูกเปลี่ยนหลังตรวจ (ข้อ 14 · แบบหน้าใส่โปสเตอร์)
    if target
        .to_string_lossy()
        .eq_ignore_ascii_case(&src.to_string_lossy())
    {
        emit_final("กำลังจดข้อมูลไฟล์ใหม่", 100.0);
        crate::app::library::refresh_own_edit(app, &target, false, &|pct| {
            emit_final("กำลังจดค่า hash ใหม่", pct)
        });
    }
    // ใส่รูปปกใหม่เข้าไฟล์แล้ว ล้างช่องรูป ไม่ให้ติดไปเรื่องถัดไป
    st.covers.lock_or_recover().clear();
    let lib = app.state::<Arc<crate::app::library::LibraryStore>>();
    let _ = crate::app::library::scan_library(app.clone(), lib);
    Ok(MergeResult {
        mode: req.output.clone(),
        output: target.to_string_lossy().to_string(),
        counts: made.counts,
        verified: made.verified,
        original,
        original_to,
        notes,
    })
}
