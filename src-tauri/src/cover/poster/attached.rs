//! ปกที่แนบอยู่ในไฟล์ MKV · ดึงออกมาดูว่าแนวไหน ตรงกับรูปที่ทำไหม
//! แยกจาก apply.rs ตอนแบ่งไฟล์ (BUGS ข้อ 840.1) · ใส่โปสเตอร์กับคืนปกเดิมใช้ร่วมกัน
use super::cover_plan::OldAtt;
use super::*;

/// ปกเดิมในไฟล์ แต่ละอันเป็นแนวไหน · cover_land = แนวนอน · cover.* ดูสัดส่วนจริง (รูปแนวนอนที่แนบชื่อ cover ก่อนมีระบบนี้)
pub(super) fn old_covers(d: &Dirs, file: &Path, atts: &[(String, String, u64)]) -> Vec<OldAtt> {
    atts.iter()
        .filter_map(|a| {
            let stem = crate::media::probe::att_stem(&a.0);
            (stem == "cover" || stem == "cover_land").then(|| OldAtt {
                name: a.0.clone(),
                land: stem == "cover_land" || attachment_is_land(d, file, a.2).unwrap_or(false),
                id: a.2,
            })
        })
        .collect()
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
