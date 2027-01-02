//! ใส่โปสเตอร์แบบทำไฟล์ใหม่ ② ห่อเป็น MKV ③ ส่งออกเป็น MP4 · ทำเป็น .partial ในโฟลเดอร์เดียวกัน แล้วตรวจเทียบต้นทาง
//! แยกจาก apply.rs ตอนแก้ AUDIT 2026-12-12 ข้อ 38 (BUGS ข้อ 456.1 · ฟังก์ชัน apply ยาว 327 บรรทัด) เนื้อโค้ดยกมาทั้งก้อน
use super::attached::verify_cover;
use super::precheck::Way;
use super::*;
use crate::app::finish::Trouble;
use crate::app::mux_log::MuxLog;
use crate::app::streams::{film_end, tracks_differ};

/// ไฟล์ใหม่ที่ทำเสร็จแล้ว ยังเป็น .partial
pub(crate) struct Made {
    pub counts: Counts,
    pub verified: bool,
    /// ตัวรวมไฟล์เตือนไว้ ไฟล์เดิมต้องไม่ลงถังขยะ
    pub warned: bool,
    pub tracked: crate::app::inflight::Tracked,
}

/// ทำไฟล์ใหม่เป็น .partial แล้วตรวจ ยังไม่แตะไฟล์เดิม
pub(crate) fn make_new(job: &ApplyJob, notes: &mut Vec<String>) -> Result<Made, ApplyProblem> {
    let ApplyJob {
        d,
        target,
        partial,
        mode,
        src_streams,
        src_duration,
        untouched,
        check_output,
        drop,
        emit,
        stop,
        ..
    } = *job;
    // ② ③ ทำไฟล์ใหม่เป็น .partial ในโฟลเดอร์เดียวกัน
    let _ = std::fs::remove_file(partial); // .partial ของรอบก่อนที่ค้าง เป็นของโปรแกรมเอง ไม่ใช่ไฟล์หนัง
    let tracked =
        crate::app::inflight::track(partial, Some(target), crate::app::inflight::Kind::Temp)
            .map_err(|e| fail(Trouble::Other, e, vec![]))?;
    let mut verified = false;
    let phase = if mode == Way::Mp4 {
        "กำลังส่งออกเป็น MP4"
    } else {
        "กำลังห่อเป็น MKV"
    };
    let next = if check_output {
        Some("ตรวจไฟล์ใหม่")
    } else {
        None
    };
    emit(phase, 0.0, None, next);
    let kept: Vec<&StreamInfo> = src_streams
        .iter()
        .filter(|s| !drop.contains(&s.index))
        .collect();
    let args = if mode == Way::Mp4 {
        mp4_args(job, &kept)
    } else {
        mkv_args(job, notes)
    };
    let t0 = Instant::now();
    let mut last = Instant::now() - Duration::from_secs(1);
    let total = src_duration.unwrap_or(0.0);
    let tool = if mode == Way::Mp4 {
        "ffmpeg"
    } else {
        "mkvmerge"
    };
    let mut log = MuxLog::default();
    let r = run_live(&d.tools, tool, &args, stop, &mut |l| {
        let pct = log.read(l, total);
        if let Some(p) = pct
            && last.elapsed() >= Duration::from_millis(100)
        {
            last = Instant::now();
            emit(phase, p, eta(t0, p), next);
        }
    });
    let r = r.map_err(|e| {
        let _ = std::fs::remove_file(partial);
        fail(
            Trouble::Tool,
            "เรียกเครื่องมือไม่ได้",
            vec![e, untouched.to_string()],
        )
    })?;
    let warned;
    match r {
        Run::Cancelled => {
            let _ = std::fs::remove_file(partial);
            return Err(cancelled(untouched, Some(partial)));
        }
        Run::Done(status, stderr) => {
            if !tool_succeeded(tool, &status) || !partial.exists() {
                let _ = std::fs::remove_file(partial);
                return Err(fail(
                    Trouble::Tool,
                    if mode == Way::Mp4 {
                        "ส่งออก MP4 ไม่สำเร็จ"
                    } else {
                        "ห่อเป็น MKV ไม่สำเร็จ"
                    },
                    vec![
                        log.why_failed(tool, &stderr, &status),
                        untouched.to_string(),
                    ],
                ));
            }
            let said = log.warned(&stderr);
            warned = said.is_some();
            notes.extend(said);
        }
    }
    emit(phase, 100.0, Some(0.0), next);

    // ตรวจไฟล์ใหม่เทียบต้นทาง · ภาพ เสียง ซับ ชนิดเดิม จำนวนเท่าเดิม ความยาวต่างไม่เกิน 0.1 วินาที · มีปก
    let new_json = ffprobe_json(&d.tools, partial).map_err(|e| {
        let _ = std::fs::remove_file(partial);
        fail(
            Trouble::Verify,
            "อ่านไฟล์ใหม่ไม่ได้",
            vec![e, untouched.to_string()],
        )
    })?;
    let new_streams = streams_of(&new_json);
    let result_counts = count(&new_streams);
    if check_output {
        emit("กำลังตรวจไฟล์ใหม่", 100.0, None, None);
        check_new(job, &kept, &new_json, &new_streams)?;
        verified = true;
    }
    if mode == Way::Mp4 {
        for s in src_streams.iter().filter(|s| drop.contains(&s.index)) {
            notes.push(format!(
                "ทิ้ง{} {} ตามที่เลือก",
                kind_word(&s.kind),
                s.lang.clone().unwrap_or_default()
            ));
        }
        if src_streams
            .iter()
            .any(|s| s.mp4 == "style" && !drop.contains(&s.index))
        {
            notes.push("ซับ ASS เหลือตัวหนังสือล้วน สีกับฟอนต์หาย".into());
        }
    }
    Ok(Made {
        counts: result_counts,
        verified,
        warned,
        tracked,
    })
}

/// คำสั่ง ffmpeg ส่งออก MP4 · ไม่แปลงภาพเสียง ปกเป็นสตรีมภาพที่ติดป้าย attached_pic
fn mp4_args(job: &ApplyJob, kept: &[&StreamInfo]) -> Vec<OsString> {
    let ApplyJob {
        src,
        partial,
        cover_file,
        ..
    } = *job;
    let mut a: Vec<OsString> = [
        "-hide_banner",
        "-nostdin",
        "-n",
        "-v",
        "error",
        "-progress",
        "pipe:1",
        "-nostats",
        "-i",
    ]
    .iter()
    .map(OsString::from)
    .collect();
    a.push(src.as_os_str().to_owned());
    a.push("-i".into());
    a.push(cover_file.as_os_str().to_owned());
    for s in kept {
        a.push("-map".into());
        a.push(format!("0:{}", s.index).into());
    }
    let nvideo = kept.iter().filter(|s| s.kind == "video").count();
    a.extend(
        ["-map", "1:v", "-c", "copy", "-c:s", "mov_text"]
            .iter()
            .map(OsString::from),
    );
    a.extend(crate::app::streams::mp4_tags(
        kept.iter().map(|s| s.codec.as_str()),
    ));
    a.push(format!("-disposition:v:{nvideo}").into());
    a.push("attached_pic".into());
    a.extend(
        ["-map_metadata", "0", "-f", "mp4"]
            .iter()
            .map(OsString::from),
    );
    a.push(partial.as_os_str().to_owned());
    a
}

/// คำสั่ง mkvmerge ห่อเป็น MKV พร้อมแนบปก
fn mkv_args(job: &ApplyJob, notes: &mut Vec<String>) -> Vec<OsString> {
    let ApplyJob {
        src,
        partial,
        land,
        cover_name,
        mime,
        cover_file,
        src_json,
        ..
    } = *job;
    let mut a: Vec<OsString> = ["--gui-mode", "--ui-language", "en", "-o"]
        .iter()
        .map(OsString::from)
        .collect();
    a.push(partial.as_os_str().to_owned());
    // ปกที่ฝังในต้นทาง (MP4 M4V MOV) mkvmerge ยกมาเป็นไฟล์แนบชื่อ cover.* เอง · ชนกับรูปใหม่ได้ปกชื่อซ้ำสองอัน ตรวจไม่ผ่าน (ผู้ช่วยตรวจโค้ดเจอ ลองแล้วจริง)
    // เก็บปกเดิมเฉพาะตอนรูปใหม่เป็นแนวนอน (cover_land) และปกเดิมเป็นแนวตั้งทั้งหมด ชื่อไม่ชน ชั้นวางสลับดูได้ · นอกนั้นไม่ยกไฟล์แนบของต้นทางมา
    let old_pics: Vec<(u64, u64)> = src_json["streams"]
        .as_array()
        .map(|a| {
            a.iter()
                .filter(|s| s["disposition"]["attached_pic"].as_i64() == Some(1))
                .map(|s| {
                    (
                        s["width"].as_u64().unwrap_or(0),
                        s["height"].as_u64().unwrap_or(0),
                    )
                })
                .collect()
        })
        .unwrap_or_default();
    let keep_old = land && !old_pics.is_empty() && old_pics.iter().all(|&(w, h)| w <= h);
    if !keep_old {
        a.push("--no-attachments".into());
    }
    if keep_old {
        notes.push("ปกแนวตั้งที่ฝังในไฟล์ต้นทางยกมาด้วย ชั้นวางสลับดูได้".into());
    } else if !old_pics.is_empty() {
        notes.push("ปกที่ฝังในไฟล์ต้นทางไม่ได้ยกมา ใช้รูปที่ใส่แทน".into());
    }
    a.push(crate::app::streams::one_file(src));
    a.extend([
        "--attachment-name".into(),
        cover_name.into(),
        "--attachment-mime-type".into(),
        mime.into(),
        "--attach-file".into(),
        cover_file.as_os_str().to_owned(),
    ]);
    a
}

/// ไฟล์ใหม่ตรงกับต้นทางไหม · แทร็กชนิดเดิมจำนวนเดิม ความยาวต่างไม่เกิน 0.1 วินาที มีปก · ไม่ผ่านลบไฟล์ใหม่
fn check_new(
    job: &ApplyJob,
    kept: &[&StreamInfo],
    new_json: &Value,
    new_streams: &[StreamInfo],
) -> Result<(), ApplyProblem> {
    let ApplyJob {
        d,
        partial,
        mode,
        cover_name,
        mime,
        poster_sha,
        src_duration,
        untouched,
        ..
    } = *job;
    let want: Vec<(&str, &str)> = kept
        .iter()
        .map(|s| (s.kind.as_str(), s.codec.as_str()))
        .collect();
    let wrong = tracks_differ(mode == Way::Mp4, &want, new_streams);
    // ส่งออก MP4 แล้วทิ้งแทร็กที่ยาวกว่าภาพ ไฟล์ใหม่สั้นลงเป็นเรื่องถูก (BUGS ข้อ 1526)
    let dropped = kept.len() < job.src_streams.len();
    let should = if dropped {
        film_end(job.src_json, |i| kept.iter().any(|s| s.index == i))
    } else {
        src_duration
    };
    let dur_ok = match (should, duration_of(new_json)) {
        (Some(a), Some(b)) if dropped => b >= a - 0.2,
        (Some(a), Some(b)) => (a - b).abs() <= 0.1,
        _ => true,
    };
    let cover_ok = if mode == Way::Mp4 {
        has_attached_pic(new_json)
    } else {
        verify_cover(d, partial, cover_name, mime, poster_sha).is_ok()
    };
    if wrong.is_some() || !dur_ok || !cover_ok {
        let _ = std::fs::remove_file(partial);
        let mut why = vec![];
        if let Some(said) = wrong {
            why.push(format!("แทร็กไม่ตรงต้นทาง ต้นทาง {said}"));
        }
        if !dur_ok {
            why.push(format!(
                "ความยาวต่างกัน {:.2} กับ {:.2} วินาที",
                should.unwrap_or(0.0),
                duration_of(new_json).unwrap_or(0.0)
            ));
        }
        if !cover_ok {
            why.push("ไม่เจอปกในไฟล์ใหม่".into());
        }
        why.push("ลบไฟล์ใหม่ที่ไม่ผ่านแล้ว".into());
        why.push(untouched.to_string());
        return Err(fail(Trouble::Verify, "ไฟล์ใหม่ตรวจไม่ผ่าน", why));
    }
    Ok(())
}
