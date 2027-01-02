//! งานรวมไฟล์ ทำไฟล์ใหม่ เรียก mkvmerge หรือ ffmpeg แปลงเสียง ย้ายไฟล์เดิม ความคืบหน้า
//! แยกจาก merge/mod.rs ตอนแบ่งไฟล์ทั้งโปรเจกต์ (BUGS ข้อ 153 ขั้น 12) ย้ายมาทั้งก้อน · ของที่ mod.rs กับไฟล์ข้างกันใช้ร่วม เติม pub(crate) เท่าที่ตัวคอมไพล์ต้องการ
use super::*;
use crate::app::finish::Trouble;

// ---------------------------------------------------------------- ทำไฟล์ใหม่

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Progress {
    pub(crate) phase: String,
    pub(crate) percent: f64,
    pub(crate) eta: Option<f64>,
    pub(crate) next: Option<String>,
    /// เลยจุดที่หยุดได้แล้ว ไฟล์เดิมกำลังย้ายหรือย้ายไปแล้ว หน้าจอเปลี่ยนปุ่มหยุดเป็นข้อความว่าหยุดไม่ได้ (AUDIT 12 พ.ย. 2569 ข้อ 14)
    #[serde(rename = "final", skip_serializing_if = "std::ops::Not::not")]
    pub(crate) fin: bool,
}

pub struct Produced {
    pub counts: Counts,
    pub verified: bool,
    /// ตัวรวมไฟล์เตือนไว้ ไฟล์เดิมต้องไม่ลงถังขยะ
    pub warned: bool,
}

/// ทำไฟล์ใหม่ลง partial แล้วตรวจ · ไม่แตะไฟล์เดิม ไม่ย้ายอะไร (ส่วนที่ใช้ได้ในเทสโดยไม่ต้องเปิดโปรแกรม)
pub(crate) fn produce(
    job: &ConvJob,
    req: &MergeReq,
    new_covers: &HashMap<String, (Vec<u8>, String)>,
    partial: &Path,
    notes: &mut Vec<String>,
) -> Result<Produced, ApplyProblem> {
    let ConvJob {
        tools,
        work,
        stop,
        emit,
        untouched,
    } = *job;
    let movie = Path::new(&req.movie);
    let mk = mkv_json(tools, movie).map_err(|e| {
        fail(
            Trouble::BadSource,
            "อ่านไฟล์หนังไม่ได้",
            vec![e, untouched.into()],
        )
    })?;
    let movie_atts = attachments_of(&mk);
    let movie_duration = ffprobe_json(tools, movie)
        .ok()
        .as_ref()
        .and_then(duration_of);
    let mp4 = req.output == Output::Mp4;
    let mut tracks = req.tracks.clone();

    std::fs::create_dir_all(work)
        .map_err(|e| fail(Trouble::Other, "สร้างโฟลเดอร์ชั่วคราวไม่ได้", vec![e.to_string()]))?;
    let mut guards = vec![];
    // บทที่แก้ในหน้าต่างดูและแก้บท เขียนเป็นไฟล์บทในโฟลเดอร์ชั่วคราว ลบเองเมื่อจบงาน (BUGS ข้อ 99)
    // MKV ใช้ไฟล์บทแบบง่ายของ mkvmerge · MP4 ใช้ไฟล์ข้อมูลของ ffmpeg · รายการว่าง = ไม่มีบท ไม่ต้องเขียนไฟล์
    let chap_file = chapter_file(work, req, movie_duration, &mut guards, untouched)?;
    let chap: Option<Option<&Path>> = req.chapters.as_ref().map(|_| chap_file.as_deref());
    // ซับ VTT จากไฟล์แยก แปลงเป็น SRT ก่อนใส่ MKV (vtt_to_srt)
    if !mp4 {
        vtt_to_srt(tools, work, &mut tracks, &mut guards, notes, untouched)?;
    }

    // แปลงชนิดเสียงก่อนรวม (ช่วงที่นานสุด) · แยกไป convaudio.rs ตอนแตะงานรวมรอบ AUDIT 2026-12-12 ข้อ 52 (produce ยาวเกิน 200 บรรทัด)
    tracks = convert_audio(job, tracks, movie_duration, mp4, notes, &mut guards)?;

    // รูปปกใหม่เขียนลงโฟลเดอร์ชั่วคราว
    let covers = write_new_covers(work, req, new_covers, &mut guards, untouched)?;
    // ไฟล์แนบของหนังที่เก็บไว้ · ปกช่องที่ใส่ใหม่หรือเอาออก ไม่เก็บ · ไฟล์แนบอื่น (ฟอนต์ของซับ ASS) เก็บทั้งหมด
    let kept_atts = kept_attachments(req, &movie_atts, &covers, notes);
    // ไฟล์แนบของไฟล์ที่เพิ่ม (เช่น MKS ที่มีฟอนต์ของซับ) เก็บเฉพาะที่ไม่ใช่รูปปก
    let (other_atts, other_names) = other_attachments(tools, req, &tracks, &kept_atts);

    // ฟอนต์ของซับ ASS ที่เลือกฝัง · MP4 ใส่ไม่ได้
    let fonts: Vec<NewCover> = if mp4 {
        vec![]
    } else {
        embed_fonts(&req.fonts, &kept_atts, &other_names, notes, untouched)?
    };

    let total = movie_duration.unwrap_or(0.0);
    let (tool, args, mp4_cover) = if mp4 {
        // MP4 เก็บปกได้รูปเดียว ใช้ปกตั้ง · ปกนอนกับฟอนต์ใส่ไม่ได้ บอกในผล
        let cover = mp4_cover(
            tools,
            work,
            req,
            &covers,
            &kept_atts,
            &mut guards,
            untouched,
        )?;
        mp4_notes(req, &covers, &kept_atts, &other_names, &tracks, notes);
        let args = mp4_args(&req.movie, &tracks, cover.as_ref(), chap, partial);
        ("ffmpeg", args, cover.is_some())
    } else {
        let ids: Vec<u64> = kept_atts.iter().map(|a| a.id).collect();
        (
            "mkvmerge",
            mkv_args(
                &req.movie,
                &tracks,
                &ids,
                &other_atts,
                (&covers, &fonts),
                chap,
                partial,
            ),
            false,
        )
    };

    let _ = std::fs::remove_file(partial); // .partial ของรอบก่อนที่ค้าง เป็นของโปรแกรมเอง
    let phase = if mp4 {
        "กำลังรวมเป็น MP4"
    } else {
        "กำลังรวมเข้าไฟล์ใหม่"
    };
    let next = req.check_output.then_some("ตรวจไฟล์ใหม่");
    emit(phase, 0.0, None, next);
    let t0 = Instant::now();
    let mut last = Instant::now() - Duration::from_secs(1);
    let mut log = MuxLog::default();
    let r = run_live(tools, tool, &args, stop, &mut |l| {
        let pct = log.read(l, total);
        if let Some(p) = pct
            && last.elapsed() >= Duration::from_millis(100)
        {
            last = Instant::now();
            emit(phase, p, eta(t0, p), next);
        }
    })
    .map_err(|e| {
        let _ = std::fs::remove_file(partial);
        fail(Trouble::Tool, "เรียกเครื่องมือไม่ได้", vec![e, untouched.into()])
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
                return Err(tool_failed(
                    &log.why_failed(tool, &stderr, &status),
                    mp4,
                    untouched,
                ));
            }
            let said = log.warned(&stderr);
            warned = said.is_some();
            notes.extend(said);
        }
    }
    emit(phase, 100.0, Some(0.0), next);

    let mut att_names: Vec<String> = kept_atts.iter().map(|a| a.name.clone()).collect();
    att_names.extend(other_names);
    att_names.extend(fonts.iter().map(|c| c.name.clone()));
    if req.check_output {
        emit("กำลังตรวจไฟล์ใหม่", 100.0, None, None);
        let r = if mp4 {
            verify_mp4(tools, partial, &tracks, mp4_cover, movie_duration)
        } else {
            verify_mkv(
                tools,
                work,
                partial,
                &tracks,
                &att_names,
                &covers,
                movie_duration,
            )
        };
        let r = r.and_then(|counts| {
            let lost = verify_lost::lost(tools, partial, req, &tracks);
            // MP4 เก็บบทกับจุดเริ่มได้ไม่ครบเท่าที่สั่งเสมอ ไฟล์ยังใช้ได้ จึงบอกแทนการลบทิ้ง
            if mp4 || lost.is_empty() {
                notes.extend(lost);
                Ok(counts)
            } else {
                Err(lost)
            }
        });
        match r {
            Ok(counts) => Ok(Produced {
                counts,
                verified: true,
                warned,
            }),
            Err(mut why) => {
                let _ = std::fs::remove_file(partial);
                why.push("ลบไฟล์ใหม่ที่ไม่ผ่านแล้ว".into());
                why.push(untouched.into());
                Err(fail(Trouble::Verify, "ไฟล์ใหม่ตรวจไม่ผ่าน", why))
            }
        }
    } else {
        let counts = ffprobe_json(tools, partial)
            .map(|j| count(&streams_of(&j)))
            .unwrap_or_default();
        Ok(Produced {
            counts,
            verified: false,
            warned,
        })
    }
}
