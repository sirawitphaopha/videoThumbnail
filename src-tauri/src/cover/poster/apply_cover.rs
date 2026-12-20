//! ใส่โปสเตอร์ลง MKV เดิม · เก็บปกเดิมไว้ก่อน (ข้อ 77) แทนที่ปกแนวเดียวกันด้วย --replace-attachment (ข้อ 81) แล้วตรวจ ดึงรูปเทียบ นับแทร็ก อ่านทั้งไฟล์ (ข้อ 78)
//! แยกจาก apply.rs ตอนแก้ AUDIT 2026-12-12 ข้อ 38 (BUGS ข้อ 456.1 · ฟังก์ชัน apply ยาว 327 บรรทัด) เนื้อโค้ดยกมาทั้งก้อน
use super::attached::{old_covers, verify_cover};
use super::cover_plan::{plan_cover, propedit_args};
use super::*;
use crate::app::precheck::{EmitFn, ReadAll, read_all};

/// เก็บปกเดิมของไฟล์นี้ก่อนแก้ (รายการไฟล์แนบ เลขที่จะหาย ลายนิ้วมือของรูปใหม่) คืนจำนวนที่เก็บ · ตัวจริงคือ oldcover::keep_old
pub(crate) type KeepOldFn<'a> =
    &'a dyn Fn(&[(String, String, u64)], &[u64], &str) -> Result<usize, String>;
/// ของที่งานใส่โปสเตอร์ทั้งสองทางใช้ (apply_cover.rs apply_new.rs) · รวมเป็นก้อนเดียว ไม่ต้องติดป้ายอนุญาตอาร์กิวเมนต์เยอะ
pub(crate) struct ApplyJob<'a> {
    pub d: &'a Dirs,
    /// สองตัวนี้ต้องใช้คลังหนังของโปรแกรม ส่งมาเป็นงาน เทสจึงลองกับไฟล์จริงได้โดยไม่ต้องเปิดโปรแกรม (BUGS ข้อ 840.5)
    pub keep_old: KeepOldFn<'a>,
    /// ไฟล์ถูกแก้แล้วแต่ตรวจไม่ผ่าน ให้คลังจดว่าไฟล์เปลี่ยน
    pub edited_but_bad: &'a dyn Fn(),
    pub src: &'a Path,
    pub target: &'a Path,
    pub partial: &'a Path,
    /// cover แก้รูปแนบในไฟล์เดิม · wrap ห่อเป็น MKV · mp4 ส่งออกเป็น MP4
    pub mode: &'a str,
    pub land: bool,
    pub cover_name: &'a str,
    pub mime: &'a str,
    pub cover_file: &'a Path,
    pub poster_sha: &'a str,
    pub src_json: &'a Value,
    pub src_streams: &'a [StreamInfo],
    pub src_duration: Option<f64>,
    pub untouched: &'a str,
    pub check_output: bool,
    /// เลขแทร็กที่ยอมทิ้งตอนส่งออก MP4
    pub drop: &'a [u64],
    pub emit: EmitFn<'a>,
    pub stop: &'a dyn Fn() -> bool,
}

/// แก้รูปแนบในไฟล์ MKV เดิม คืนจำนวนแทร็กหลังแก้ · ตรวจไม่ผ่านจดค่าใหม่ลงคลังแล้วคืนข้อผิดพลาด
pub(crate) fn replace_cover(
    job: &ApplyJob,
    notes: &mut Vec<String>,
) -> Result<Counts, ApplyProblem> {
    let ApplyJob {
        d,
        src,
        target,
        land,
        cover_name,
        mime,
        cover_file,
        poster_sha,
        src_streams,
        untouched,
        check_output,
        emit,
        ..
    } = *job;
    // ① MKV อยู่แล้ว · ลบเฉพาะปกเดิมแนวเดียวกับรูปใหม่ ปกอีกแนวเก็บไว้ แล้วแนบใหม่ ในคำสั่งเดียว · ชื่อกับชนิดมาก่อนคำสั่งแนบ (TECH-REVIEW ข้อ 2)
    emit(
        "กำลังเปลี่ยนรูปแนบ",
        10.0,
        None,
        check_output.then_some("ตรวจไฟล์ใหม่"),
    );
    let atts = mkv_attachments(&d.tools, src)
        .map_err(|e| fail("tool", "อ่านไฟล์แนบเดิมไม่ได้", vec![e, untouched.to_string()]))?;
    let olds = old_covers(d, src, &atts);
    // แทนที่ปกแนวเดียวกันอันแรกด้วย --replace-attachment คง UID ลบที่เกินด้วยเลข (AUDIT-2026-12-12 ข้อ 81 · cover_plan.rs)
    let plan = plan_cover(&olds, land);
    if let Some((id, to)) = &plan.rename {
        let from = atts
            .iter()
            .find(|a| a.2 == *id)
            .map(|a| a.0.clone())
            .unwrap_or_default();
        notes.push(format!(
            "ปกแนวนอนเดิมชื่อ {from} เปลี่ยนชื่อเป็น {to} ตามธรรมเนียมปกแนวนอน"
        ));
    }
    let keep_other = plan.keep_other;
    let args = propedit_args(src, &plan, cover_name, mime, cover_file);
    if keep_other {
        notes.push(if land {
            "ปกแนวตั้งเดิมยังอยู่ในไฟล์ ชั้นวางสลับดูได้".into()
        } else {
            "ปกแนวนอนเดิมยังอยู่ในไฟล์ ชั้นวางสลับดูได้".into()
        });
    }
    // ปกเดิมที่จะถูกแทนที่หรือลบ ดึงออกมาเก็บก่อนแก้ไฟล์ เก็บไม่ได้ไม่แก้ (AUDIT-2026-12-12 ข้อ 77 · oldcover.rs)
    let kept = (job.keep_old)(&atts, &plan.lost(), poster_sha).map_err(|e| {
        fail(
            "tool",
            "เก็บปกเดิมไว้ก่อนไม่สำเร็จ",
            vec![e, untouched.to_string()],
        )
    })?;
    if kept > 0 {
        notes.push(format!(
            "เก็บปกเดิม {kept} รูปไว้แล้ว คืนได้จากคลิกขวาที่หนังบนชั้นวาง เลือก คืนปกเดิม"
        ));
    }
    // เช็กซ้ำตรงจังหวะที่เขียนจริง · ตรวจไฟล์ต้นทางของไฟล์ใหญ่ใช้หลายนาที ระหว่างนั้นผู้ใช้อาจเปิดหนังเรื่องนี้ดู (ผู้ช่วยตรวจโค้ดเจอ)
    if !not_in_use(src) {
        return Err(fail(
            "inuse",
            "ไฟล์ถูกเปิดอยู่ในโปรแกรมอื่น",
            vec![
                "ถูกเปิดระหว่างตรวจไฟล์ต้นทาง ยังไม่ได้แก้ไฟล์ ปิดโปรแกรมเล่นหนังก่อน แล้วกดลองใหม่".into(),
                untouched.to_string(),
            ],
        ));
    }
    // ขั้นนี้แก้ไฟล์ต้นฉบับตรง ๆ ไม่ตัดที่ 5 นาทีแบบเดิม (PROPEDIT_LIMIT) · โดนตัดแปลว่าไฟล์อาจถูกแก้บางส่วน บอกให้ตรวจไฟล์ (AUDIT 2026-12-12 ข้อ 38)
    let out = run_tool_timeout(&d.tools, "mkvpropedit", &args, PROPEDIT_LIMIT)
        .map_err(|e| fail("tool", "เปลี่ยนรูปแนบไม่สำเร็จ", vec![e, PROPEDIT_CUT.into()]))?;
    if !tool_succeeded("mkvpropedit", &out.status) {
        // สาเหตุเป็นประโยคไทยจากตัวแปลกลาง ข้อผิดพลาดของ mkvpropedit ออกช่องปกติไม่ใช่ stderr (BUGS ข้อ 601.5 · เดิมเห็นข้อความอังกฤษ หรือว่างเมื่อโปรแกรมพัง)
        let lines = crate::app::tools::tool_lines(&String::from_utf8_lossy(&out.stdout));
        return Err(fail(
            "tool",
            "เปลี่ยนรูปแนบไม่สำเร็จ",
            vec![crate::app::tools::explain_fail("mkvpropedit", &lines, Some(&out.status)).line()],
        ));
    }
    // ตรวจ · ปกมีอันเดียว ชื่อ ชนิดถูก ดึงออกมาแล้ว hash ตรงกับรูปที่ทำ · แทร็กเท่าเดิม
    emit("กำลังตรวจไฟล์ใหม่", 80.0, None, None);
    let check = || -> Result<Counts, (String, String)> {
        // กดหยุดช่วงท้าย ไม่เริ่มตรวจไฟล์ใหม่ต่อ บอกตรง ๆ ว่าแนบแล้วแต่ยังไม่ได้ตรวจ (BUGS ข้อ 601.5)
        if (job.stop)() {
            return Err((
                "หยุดก่อนตรวจไฟล์ใหม่".into(),
                "แนบปกใหม่แล้ว แต่ยังไม่ได้ตรวจไฟล์".into(),
            ));
        }
        verify_cover(d, target, cover_name, mime, poster_sha)
            .map_err(|e| ("ตรวจรูปแนบไม่ผ่าน".to_string(), e))?;
        // ปกอีกแนวที่ตั้งใจเก็บไว้ ต้องยังอยู่ (ไฟล์จากที่อื่นอาจมีปกอีกแนวมากกว่าหนึ่งอัน เช่น cover.jpg กับ cover.png · เดิมนับว่าต้องเท่ากับ 1 พอดี ขึ้นแดงทั้งที่แนบสำเร็จ ผู้ช่วยตรวจโค้ดเจอ)
        let other_stem = if land { "cover" } else { "cover_land" };
        let kept = mkv_attachments(&d.tools, target)
            .map(|a| {
                a.iter()
                    .filter(|x| crate::media::probe::att_stem(&x.0) == other_stem)
                    .count()
            })
            .unwrap_or(0);
        if (kept >= 1) != keep_other {
            return Err((
                "ปกอีกแนวในไฟล์ไม่ตรงกับที่ควรเป็น".into(),
                format!(
                    "{other_stem} ควร{} เจอ {kept} อัน",
                    if keep_other {
                        "ยังอยู่"
                    } else {
                        "ไม่มี"
                    }
                ),
            ));
        }
        let after = ffprobe_json(&d.tools, target)
            .map(|j| count(&streams_of(&j)))
            .unwrap_or_default();
        if after != count(src_streams) {
            return Err((
                "แทร็กในไฟล์เปลี่ยนไปหลังเปลี่ยนรูปแนบ".into(),
                format!("เดิม {:?} ตอนนี้ {:?}", count(src_streams), after),
            ));
        }
        // อ่านทุกแพ็กเก็ตของไฟล์หลังแก้ ไม่ใช่แค่นับแทร็ก mkvpropedit ที่ย้ายก้อนไฟล์แนบไปท้ายไฟล์แล้วแก้ SeekHead ผิดจะยังนับแทร็กครบ (AUDIT-2026-12-12 ข้อ 78 · BUGS ข้อ 482.3)
        if check_output {
            let t0 = Instant::now();
            match read_all(
                &d.tools,
                target,
                job.src_duration.unwrap_or(0.0),
                job.stop,
                &mut |pct| emit("กำลังอ่านไฟล์ใหม่ทั้งไฟล์", 80.0 + pct * 0.19, eta(t0, pct), None),
            ) {
                Ok(ReadAll::Clean) => {}
                Ok(ReadAll::Bad(first)) => return Err(("อ่านไฟล์หลังเปลี่ยนรูปแนบไม่จบ".into(), first)),
                // กดหยุดตอนอ่านตรวจ ไฟล์แก้เสร็จไปแล้ว บอกตรง ๆ ว่ายังไม่ได้ตรวจทั้งไฟล์
                Ok(ReadAll::Cancelled) => {
                    return Err((
                        "หยุดก่อนอ่านไฟล์ใหม่ครบ".into(),
                        "แนบปกใหม่แล้ว แต่ยังไม่ได้อ่านตรวจทั้งไฟล์".into(),
                    ));
                }
                Err(e) => return Err(("อ่านตรวจไฟล์ใหม่ไม่ได้".into(), e)),
            }
        }
        Ok(after)
    };
    match check() {
        Ok(after) => Ok(after),
        Err((title, why)) => {
            // ไฟล์ถูกแก้ไปแล้ว จดขนาดกับปกใหม่ลงคลัง · บอกตรง ๆ ว่าแนบปกใหม่ไปแล้ว
            (job.edited_but_bad)();
            Err(fail(
                "verify",
                title,
                vec![
                    why,
                    "แนบปกใหม่ลงไฟล์แล้ว โดยภาพ เสียง และซับไม่ได้ถูกแปลงใหม่  ควรตรวจละเอียดเรื่องนี้".into(),
                ],
            ))
        }
    }
}
