//! คำสั่งที่ส่งให้ bdsup2sub++ กับ SeConv (แบ่งจาก mod.rs BUGS ข้อ 850)

use super::*;

/// ชนิดปลายทางจากนามสกุล sup idx xml
pub(super) fn out_kind(target: &Path) -> Result<&'static str, String> {
    match target
        .extension()
        .map(|e| e.to_string_lossy().to_lowercase())
        .as_deref()
    {
        Some("sup") => Ok("sup"),
        Some("idx") | Some("sub") => Ok("idx"),
        Some("xml") => Ok("xml"),
        _ => Err("ปลายทางต้องเป็น .sup .idx หรือ .xml".into()),
    }
}

pub(super) fn one_of<'a>(v: &'a str, ok: &[&'a str], what: &str) -> Result<&'a str, String> {
    if ok.contains(&v) {
        Ok(v)
    } else {
        Err(format!("ค่า{what}ไม่ถูกต้อง {v}"))
    }
}

/// ตัวเลือกของ BDSup2Sub++ ตามที่ตั้ง (ชื่อตามตัวรับคำสั่งในซอร์ส bdsup2sub.cpp addCLIOptions) · ส่ง -o กับต้นทางท้ายสุดเสมอ
pub fn bdsup_args(
    req: &ImgReq,
    input: &Path,
    out: &Path,
    kind: &str,
) -> Result<Vec<OsString>, String> {
    let mut a: Vec<OsString> = vec![];
    let mut add = |k: &str, v: String| {
        a.push(k.into());
        a.push(v.into());
    };
    const FPS: [&str; 7] = ["23.975", "23.976", "24", "25", "29.97", "50", "59.94"];
    add(
        "--resolution",
        one_of(
            &req.resolution,
            &["keep", "1080", "1440x1080", "720", "576", "480"],
            "ขนาดภาพ",
        )?
        .into(),
    );
    if req.fps_source != "auto" {
        add(
            "--fps-source",
            one_of(&req.fps_source, &FPS, "อัตราเฟรมต้นทาง")?.into(),
        );
    }
    if req.fps_target != "keep" {
        add(
            "--fps-target",
            one_of(&req.fps_target, &FPS, "อัตราเฟรมปลายทาง")?.into(),
        );
    }
    if req.delay != 0 {
        add(
            "--delay",
            req.delay.clamp(-3_600_000, 3_600_000).to_string(),
        );
    }
    add(
        "--filter",
        one_of(
            &req.filter,
            &[
                "bilinear", "triangle", "bicubic", "bell", "b-spline", "hermite", "lanczos3",
                "mitchell",
            ],
            "ตัวย่อขยาย",
        )?
        .into(),
    );
    add(
        "--palette-mode",
        one_of(&req.palette, &["keep", "create", "dither"], "จานสี")?.into(),
    );
    if req.fix_short {
        add("--minimum-time", req.min_time.clamp(1, 60_000).to_string());
    }
    // ย้ายตำแหน่งแบบหน้าต่าง Move all captions ของ BDSup2Sub · ย้ายเข้าในภาพหรือออกนอกภาพต้องบอกสัดส่วนภาพของหนังที่กว้างกว่า 16:9
    match one_of(
        &req.move_y,
        &["none", "inside", "outside", "up", "down"],
        "การย้ายแนวตั้ง",
    )? {
        "inside" | "outside" => {
            let r = if req.ratio.is_finite() {
                req.ratio
            } else {
                0.0
            };
            if r <= 16.0 / 9.0 + 1e-6 || r > 4.0 {
                return Err("สัดส่วนภาพของหนังต้องกว้างกว่า 16:9 (1.78) เช่น 2.35 หรือ 2.40".into());
            }
            add(
                if req.move_y == "inside" {
                    "--move-in-ratio"
                } else {
                    "--move-out-ratio"
                },
                format!("{r:.3}"),
            );
            if req.move_y_offset != 0 {
                add(
                    "--move-y-offset",
                    req.move_y_offset.clamp(-2000, 2000).to_string(),
                );
            }
        }
        v @ ("up" | "down") => {
            add("--move-y-origin", v.into());
            add(
                "--move-y-offset",
                req.move_y_offset.clamp(0, 2000).to_string(),
            );
        }
        _ => {}
    }
    if req.move_x != "none" {
        add(
            "--move-x",
            one_of(
                &req.move_x,
                &["left", "right", "center", "origin"],
                "การย้ายแนวนอน",
            )?
            .into(),
        );
        if req.move_x_offset != 0 {
            add(
                "--move-x-offset",
                req.move_x_offset.clamp(-2000, 2000).to_string(),
            );
        }
    }
    if req.crop_y > 0 {
        add("--crop-y", req.crop_y.min(500).to_string());
    }
    let sx = if req.scale_x.is_finite() {
        req.scale_x.clamp(0.5, 2.0)
    } else {
        1.0
    };
    let sy = if req.scale_y.is_finite() {
        req.scale_y.clamp(0.5, 2.0)
    } else {
        1.0
    };
    if (sx - 1.0).abs() > 1e-6 {
        add("--scale-x", format!("{sx:.3}"));
    }
    if (sy - 1.0).abs() > 1e-6 {
        add("--scale-y", format!("{sy:.3}"));
    }
    if !req.force_all.is_empty() {
        add(
            "--force-all",
            one_of(&req.force_all, &["set", "clear"], "ป้ายบังคับ")?.into(),
        );
    }
    if kind == "idx" {
        let l = req.language.trim().to_ascii_lowercase();
        if l.len() == 2 && l.chars().all(|c| c.is_ascii_lowercase()) {
            add("--language", l);
        }
        // เกณฑ์ลดเหลือ 4 สีของ VobSub · ความทึบต่ำกว่าเกณฑ์เป็นพื้นใส ความสว่างแบ่งเป็นสีเข้ม กลาง สว่าง
        add("--alpha-thr", req.alpha_thr.min(255).to_string());
        if req.lum_low > 0 {
            add("--med-low-thr", req.lum_low.min(255).to_string());
        }
        if req.lum_hi > 0 {
            add("--med-hi-thr", req.lum_hi.min(255).to_string());
        }
    }
    match one_of(&req.forced, &["all", "only", "exclude"], "ซับบังคับ")? {
        "only" => a.push("--forced-only".into()),
        "exclude" => a.push("--exclude-forced".into()),
        _ => {}
    }
    if req.fix_invisible {
        a.push("--fix-invisible".into());
    }
    // ไม่เขียนไฟล์จานสีแบบ PGCEdit เพิ่มข้างผล
    a.push("--no-export-palette".into());
    a.push("--output".into());
    a.push(out.as_os_str().to_owned());
    a.push(input.as_os_str().to_owned());
    Ok(a)
}

/// ตัวเลือกของ SeConv ทางสำรอง · ทำได้แค่เปลี่ยนชนิดไฟล์ กรองซับบังคับ และเลื่อนเวลาไปข้างหน้า (ย่อขยายภาพไม่ได้ ลองแล้ว 15 พ.ย. 2569 ได้ขนาดเดิม)
pub fn seconv_args(req: &ImgReq, input: &Path, out: &Path, kind: &str) -> Vec<OsString> {
    let fmt = match kind {
        "idx" => "vobsub",
        "xml" => "bdnxml",
        _ => "bluraysup",
    };
    let dir = out.parent().map(Path::to_path_buf).unwrap_or_default();
    let stem = out
        .file_stem()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_default();
    // SeConv ตั้งชื่อผลเองตามชนิด · VobSub ส่งชื่อ .sub แล้วมันเขียน .idx คู่กันเอง (ส่งชื่อ .idx มันเขียนไฟล์ .sub ลงชื่อนั้นแล้วล้มตอนเปิดซ้ำ)
    // BDN XML ส่งชื่อไม่มีนามสกุล ได้โฟลเดอร์ชื่อนั้นที่มี index.xml กับภาพ แล้ว seconv_settle จัดให้เหมือนผลของ BDSup2Sub++ (ลองจริง 15 พ.ย. 2569)
    let name = match kind {
        "idx" => format!("{stem}.sub"),
        "xml" => stem,
        _ => out
            .file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_default(),
    };
    let mut a: Vec<OsString> = vec![
        input.as_os_str().to_owned(),
        fmt.into(),
        format!("--output-folder:{}", dir.display()).into(),
        format!("--output-filename:{name}").into(),
        "--overwrite".into(),
        "--quiet".into(),
    ];
    if req.forced == "only" {
        a.push("--forced-only".into());
    }
    if req.delay > 0 {
        let d = req.delay.min(3_600_000);
        a.push(
            format!(
                "--offset:{:02}:{:02}:{:02}:{:03}",
                d / 3_600_000,
                d / 60_000 % 60,
                d / 1000 % 60,
                d % 1000
            )
            .into(),
        );
    }
    a
}

/// ผล BDN XML ของ SeConv อยู่ในโฟลเดอร์ย่อย <ชื่อ>/index.xml · ย้ายทุกไฟล์ขึ้นมาข้าง out แล้วตั้งชื่อ xml ตาม out แบบผลของ BDSup2Sub++
pub(super) fn seconv_settle(kind: &str, out: &Path) -> Result<(), String> {
    if kind != "xml" {
        return Ok(());
    }
    let dir = out.parent().ok_or("หาโฟลเดอร์ผลไม่เจอ")?;
    let sub = dir.join(out.file_stem().ok_or("ชื่อไฟล์ผลว่าง")?);
    if !sub.join("index.xml").is_file() {
        return Err("Subtitle Edit จบแล้วแต่ไม่มีไฟล์ผล".into());
    }
    for e in std::fs::read_dir(&sub)
        .map_err(|e| e.to_string())?
        .flatten()
    {
        let to = if e.file_name() == "index.xml" {
            out.to_path_buf()
        } else {
            dir.join(e.file_name())
        };
        std::fs::rename(e.path(), to).map_err(|e| format!("จัดไฟล์ผลของ Subtitle Edit ไม่ได้ {e}"))?;
    }
    let _ = std::fs::remove_dir(&sub);
    Ok(())
}
