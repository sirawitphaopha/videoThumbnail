//! เตรียมไฟล์ต้นทางก่อนแปลง แยกจาก MKV และแปลงซับ HD DVD (แบ่งจาก mod.rs BUGS ข้อ 850)

use super::*;

/// ซับภาพของแผ่น HD DVD นามสกุล .sup เหมือน PGS แต่หัวไฟล์เป็น SP แทน PG · ffmpeg กับ mkvmerge ไม่รู้จัก ส่วน BDSup2Sub++ อ่านได้ (BUGS ข้อ 129)
pub fn is_hddvd_sup(p: &Path) -> bool {
    if !p.extension().is_some_and(|e| e.eq_ignore_ascii_case("sup")) {
        return false;
    }
    let mut b = [0u8; 2];
    std::fs::File::open(p)
        .and_then(|mut f| f.read_exact(&mut b))
        .is_ok()
        && &b == b"SP"
}

/// แปลงซับ HD DVD เป็น PGS ไว้ในโฟลเดอร์ทำงานของโปรแกรม ให้ตัวดูซับรูปใช้ตัวถอดภาพเดิม (ffmpeg) · ไฟล์ต้นฉบับไม่ถูกแตะ
/// ใช้ของที่แปลงไว้แล้วถ้ามี (กุญแจตามที่อยู่ ขนาด และเวลาแก้ไฟล์) · คืนที่อยู่ไฟล์ PGS กับจำนวนภาพที่ BDSup2Sub++ อ่านได้
pub fn hddvd_pgs(tools: &Path, work: &Path, p: &Path) -> Result<(PathBuf, usize), String> {
    let key = crate::subtitle::subs::cache_key(p, 0);
    let out = work.join(format!("hddvd-{key}.sup"));
    let cnt = work.join(format!("hddvd-{key}.n"));
    if out.is_file()
        && let Some(n) = std::fs::read_to_string(&cnt)
            .ok()
            .and_then(|s| s.trim().parse().ok())
    {
        return Ok((out, n));
    }
    let cfg = work.join("bdsup2sub-cfg");
    std::fs::create_dir_all(&cfg).map_err(|e| e.to_string())?;
    // ชื่อชั่วคราวไม่ซ้ำ หน้าซับไตเติลกับตัวดูซับรูปขอพร้อมกันได้โดยไม่เขียนไฟล์เดียวกัน
    let part = work.join(format!(
        "hddvd-{key}-{}.partial.sup",
        crate::cover::poster_image::unique()
    ));
    let total = std::cell::Cell::new(0usize);
    let args: Vec<OsString> = vec![
        "--no-export-palette".into(),
        "--output".into(),
        part.clone().into(),
        p.into(),
    ];
    let r = run(tools, &cfg, "bdsup", &args, &|_, m| total.set(m), &|| false);
    if let Err(e) = r {
        let _ = std::fs::remove_file(&part);
        return Err(e.replace(" ลองเลือกตัวแปลง Subtitle Edit แทน", ""));
    }
    if !part.is_file() || total.get() == 0 {
        let _ = std::fs::remove_file(&part);
        return Err("BDSup2Sub++ อ่านซับ HD DVD นี้ไม่ได้".into());
    }
    std::fs::rename(&part, &out).map_err(|e| e.to_string())?;
    let _ = std::fs::write(&cnt, total.get().to_string());
    Ok((out, total.get()))
}

/// โฟลเดอร์ชั่วคราวที่ลบตัวเองเมื่อจบ
pub(super) struct TmpDir(pub(super) PathBuf);

impl Drop for TmpDir {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

pub(super) fn is_mkv(p: &Path) -> bool {
    matches!(
        p.extension()
            .map(|e| e.to_string_lossy().to_lowercase())
            .as_deref(),
        Some("mkv" | "mka" | "mks" | "mk3d" | "webm")
    )
}

/// อ่านหนังทั้งไฟล์ หนังใหญ่ใช้หลายนาที กดหยุดแล้วเครื่องมือหยุดทันที (BUGS ข้อ 1526)
fn pull(
    tools: &Path,
    tool: &str,
    args: &[OsString],
    cancel: &dyn Fn() -> bool,
) -> Result<(), String> {
    use crate::app::outfile::{Run, run_live};
    let mut last = String::new();
    let ran = run_live(tools, tool, args, cancel, &mut |l| {
        if !l.trim().is_empty() {
            last = l.trim().to_string();
        }
    })?;
    match ran {
        Run::Cancelled => Err("stopped".into()),
        Run::Done(status, _) if tool_succeeded(tool, &status) => Ok(()),
        Run::Done(_, errs) => {
            let why = errs.lines().rfind(|l| !l.trim().is_empty());
            Err(format!("ดึงซับออกจากหนังไม่ได้ {}", why.unwrap_or(&last)))
        }
    }
}

/// ไฟล์ซับต้นทางที่ส่งให้ตัวแปลง · ซับในหนังดึงออกมาเป็นไฟล์ชั่วคราวในโฟลเดอร์ tmp ของโปรแกรม (คืนโฟลเดอร์ไว้ลบตอนจบ)
pub(super) fn input_file(
    tools: &Path,
    work: &Path,
    req: &ImgReq,
    cancel: &dyn Fn() -> bool,
) -> Result<(PathBuf, Option<TmpDir>), String> {
    let src = PathBuf::from(&req.src);
    if !src.exists() {
        return Err("หาไฟล์ต้นทางไม่เจอ ไดรฟ์อาจถอดออกอยู่".into());
    }
    let vob = req.kind == "vobsub";
    if !req.in_movie {
        // VobSub ใช้ไฟล์ .idx คู่กับ .sub เสมอ
        if vob
            && src
                .extension()
                .is_some_and(|e| e.eq_ignore_ascii_case("sub"))
        {
            let idx = src.with_extension("idx");
            if !idx.exists() {
                return Err("ซับ VobSub ต้องมีไฟล์ .idx คู่กับ .sub ในโฟลเดอร์เดียวกัน".into());
            }
            return Ok((idx, None));
        }
        return Ok((src, None));
    }
    let dir = TmpDir(work.join(format!(
        "imgconv-in-{}",
        crate::cover::poster_image::unique()
    )));
    std::fs::create_dir_all(&dir.0).map_err(|e| e.to_string())?;
    if is_mkv(&src) {
        let out = dir.0.join(if vob { "in.sub" } else { "in.sup" });
        let mut t = OsString::from(format!("{}:", req.tid));
        t.push(out.as_os_str());
        let args = [src.into_os_string(), "tracks".into(), t];
        pull(tools, "mkvextract", &args, cancel)?;
        let f = if vob { dir.0.join("in.idx") } else { out };
        if !f.exists() {
            return Err("ดึงซับออกจากหนังไม่ได้".into());
        }
        return Ok((f, Some(dir)));
    }
    if vob {
        return Err("ซับ VobSub ในไฟล์ชนิดนี้ดึงออกมาแปลงไม่ได้ ใช้ไฟล์ MKV หรือไฟล์ .idx กับ .sub".into());
    }
    let out = dir.0.join("in.sup");
    let args: Vec<OsString> = vec![
        "-v".into(),
        "error".into(),
        "-nostdin".into(),
        "-i".into(),
        src.into(),
        "-map".into(),
        format!("0:{}", req.ff).into(),
        "-c".into(),
        "copy".into(),
        "-f".into(),
        "sup".into(),
        out.clone().into(),
    ];
    pull(tools, "ffmpeg", &args, cancel)?;
    if !out.exists() {
        return Err("ดึงซับออกจากหนังไม่ได้".into());
    }
    Ok((out, Some(dir)))
}
