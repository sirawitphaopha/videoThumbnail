//! ใส่โปสเตอร์ลง MKV เดิม · ลบปกเดิมแนวเดียวกับรูปใหม่ แนบใหม่ด้วย mkvpropedit แล้วตรวจ
//! แยกจาก apply.rs ตอนแก้ AUDIT 2026-12-12 ข้อ 38 (BUGS ข้อ 456.1 · ฟังก์ชัน apply ยาว 327 บรรทัด) เนื้อโค้ดยกมาทั้งก้อน
use super::*;

/// ของที่งานใส่โปสเตอร์ทั้งสองทางใช้ (apply_cover.rs apply_new.rs) · รวมเป็นก้อนเดียว ไม่ต้องติดป้ายอนุญาตอาร์กิวเมนต์เยอะ
pub(crate) struct ApplyJob<'a> {
    pub app: &'a AppHandle,
    pub d: &'a Dirs,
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
    pub emit: &'a dyn Fn(&str, f64, Option<f64>, Option<&str>),
    pub stop: &'a dyn Fn() -> bool,
}

/// แก้รูปแนบในไฟล์ MKV เดิม คืนจำนวนแทร็กหลังแก้ · ตรวจไม่ผ่านจดค่าใหม่ลงคลังแล้วคืนข้อผิดพลาด
pub(crate) fn replace_cover(job: &ApplyJob, notes: &mut Vec<String>) -> Result<Counts, ApplyProblem> {
    let ApplyJob { app, d, src, target, land, cover_name, mime, cover_file, poster_sha, src_streams, untouched, check_output, emit, .. } = *job;
    // ① MKV อยู่แล้ว · ลบเฉพาะปกเดิมแนวเดียวกับรูปใหม่ ปกอีกแนวเก็บไว้ แล้วแนบใหม่ ในคำสั่งเดียว · ชื่อกับชนิดมาก่อนคำสั่งแนบ (TECH-REVIEW ข้อ 2)
    emit("กำลังเปลี่ยนรูปแนบ", 10.0, None, check_output.then_some("ตรวจไฟล์ใหม่"));
    let atts = mkv_attachments(&d.tools, src).map_err(|e| fail("tool", "อ่านไฟล์แนบเดิมไม่ได้", vec![e, untouched.to_string()]))?;
    // ปกเดิมแต่ละอันเป็นแนวไหน · cover_land = แนวนอน · cover.* ดูสัดส่วนจริง (รูปแนวนอนที่แนบชื่อ cover ก่อนมีระบบนี้)
    let olds: Vec<(String, bool)> = atts.iter().filter_map(|a| {
        let st = crate::media::probe::att_stem(&a.0);
        (st == "cover" || st == "cover_land").then(|| (a.0.clone(), st == "cover_land" || attachment_is_land(d, src, a.2).unwrap_or(false)))
    }).collect();
    let mut drops: Vec<String> = olds.iter().filter(|o| o.1 == land).map(|o| o.0.clone()).collect();
    let others: Vec<&(String, bool)> = olds.iter().filter(|o| o.1 != land).collect();
    // ปกแนวนอนเก่าชื่อ cover.* ตอนใส่ปกตั้ง · เปลี่ยนชื่อเป็น cover_land ไม่ลบ (มี cover_land อยู่แล้ว อันชื่อ cover ซ้ำแนว ลบได้)
    let mut rename: Option<(String, String)> = None;
    if !land {
        let has_land_name = others.iter().any(|o| crate::media::probe::att_stem(&o.0) == "cover_land");
        for o in others.iter().filter(|o| crate::media::probe::att_stem(&o.0) == "cover") {
            if has_land_name || rename.is_some() { drops.push(o.0.clone()); }
            else { rename = Some((o.0.clone(), format!("cover_land.{}", Path::new(&o.0).extension().map(|e| e.to_string_lossy().to_lowercase()).unwrap_or_else(|| "jpg".into())))); }
        }
    }
    let keep_other = !others.is_empty();
    let mut args: Vec<OsString> = vec![src.as_os_str().to_owned()];
    for n in &drops {
        args.push("--delete-attachment".into());
        args.push(format!("name:{n}").into());
    }
    if let Some((from, to)) = &rename {
        args.extend(["--attachment-name".into(), to.into(), "--update-attachment".into(), format!("name:{from}").into()]);
        notes.push(format!("ปกแนวนอนเดิมชื่อ {from} เปลี่ยนชื่อเป็น {to} ตามธรรมเนียมปกแนวนอน"));
    }
    args.extend(["--attachment-name".into(), cover_name.into(), "--attachment-mime-type".into(), mime.into(), "--add-attachment".into(), cover_file.as_os_str().to_owned()]);
    if keep_other {
        notes.push(if land { "ปกแนวตั้งเดิมยังอยู่ในไฟล์ ชั้นวางสลับดูได้".into() } else { "ปกแนวนอนเดิมยังอยู่ในไฟล์ ชั้นวางสลับดูได้".into() });
    }
    // เช็กซ้ำตรงจังหวะที่เขียนจริง · ตรวจไฟล์ต้นทางของไฟล์ใหญ่ใช้หลายนาที ระหว่างนั้นผู้ใช้อาจเปิดหนังเรื่องนี้ดู (ผู้ช่วยตรวจโค้ดเจอ)
    if !not_in_use(src) {
        return Err(fail("inuse", "ไฟล์ถูกเปิดอยู่ในโปรแกรมอื่น", vec!["ถูกเปิดระหว่างตรวจไฟล์ต้นทาง ยังไม่ได้แก้ไฟล์ ปิดโปรแกรมเล่นหนังก่อน แล้วกดลองใหม่".into(), untouched.to_string()]));
    }
    // ขั้นนี้แก้ไฟล์ต้นฉบับตรง ๆ ไม่ตัดที่ 5 นาทีแบบเดิม (PROPEDIT_LIMIT) · โดนตัดแปลว่าไฟล์อาจถูกแก้บางส่วน บอกให้ตรวจไฟล์ (AUDIT 2026-12-12 ข้อ 38)
    let out = run_tool_timeout(&d.tools, "mkvpropedit", &args, PROPEDIT_LIMIT).map_err(|e| fail("tool", "เปลี่ยนรูปแนบไม่สำเร็จ", vec![e, PROPEDIT_CUT.into()]))?;
    if !tool_succeeded("mkvpropedit", &out.status) {
        return Err(fail("tool", "เปลี่ยนรูปแนบไม่สำเร็จ", vec![String::from_utf8_lossy(&out.stdout).lines().filter(|l| l.contains("Error")).collect::<Vec<_>>().join(" ")]));
    }
    // ตรวจ · ปกมีอันเดียว ชื่อ ชนิดถูก ดึงออกมาแล้ว hash ตรงกับรูปที่ทำ · แทร็กเท่าเดิม
    emit("กำลังตรวจไฟล์ใหม่", 80.0, None, None);
    let check = || -> Result<Counts, (String, String)> {
        verify_cover(d, target, cover_name, mime, poster_sha).map_err(|e| ("ตรวจรูปแนบไม่ผ่าน".to_string(), e))?;
        // ปกอีกแนวที่ตั้งใจเก็บไว้ ต้องยังอยู่ (ไฟล์จากที่อื่นอาจมีปกอีกแนวมากกว่าหนึ่งอัน เช่น cover.jpg กับ cover.png · เดิมนับว่าต้องเท่ากับ 1 พอดี ขึ้นแดงทั้งที่แนบสำเร็จ ผู้ช่วยตรวจโค้ดเจอ)
        let other_stem = if land { "cover" } else { "cover_land" };
        let kept = mkv_attachments(&d.tools, target).map(|a| a.iter().filter(|x| crate::media::probe::att_stem(&x.0) == other_stem).count()).unwrap_or(0);
        if (kept >= 1) != keep_other {
            return Err(("ปกอีกแนวในไฟล์ไม่ตรงกับที่ควรเป็น".into(), format!("{other_stem} ควร{} เจอ {kept} อัน", if keep_other { "ยังอยู่" } else { "ไม่มี" })));
        }
        let after = ffprobe_json(&d.tools, target).map(|j| count(&streams_of(&j))).unwrap_or_default();
        if after != count(src_streams) {
            return Err(("แทร็กในไฟล์เปลี่ยนไปหลังเปลี่ยนรูปแนบ".into(), format!("เดิม {:?} ตอนนี้ {:?}", count(src_streams), after)));
        }
        Ok(after)
    };
    match check() {
        Ok(after) => Ok(after),
        Err((title, why)) => {
            // ไฟล์ถูกแก้ไปแล้ว จดขนาดกับปกใหม่ลงคลัง · บอกตรง ๆ ว่าแนบปกใหม่ไปแล้ว
            // ตรวจไม่ผ่าน ชั้นวางขึ้นว่าไฟล์เปลี่ยนหลังตรวจ ไม่จดค่า hash ของไฟล์ที่น่าสงสัยเป็นฐาน (AUDIT-2026-12-12 ข้อ 15 · BUGS ข้อ 441.4)
            crate::app::library::refresh_own_edit(app, target, true, &|pct| emit("กำลังจดค่า hash ใหม่", pct, None, None));
            Err(fail("verify", title, vec![why, "แนบปกใหม่ลงไฟล์แล้ว โดยภาพ เสียง และซับไม่ได้ถูกแปลงใหม่  ควรตรวจละเอียดเรื่องนี้".into()]))
        }
    }
}
