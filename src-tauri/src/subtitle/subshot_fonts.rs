//! ฟอนต์ที่แนบในไฟล์หนัง ดึงออกมาให้ตัววาดซับใช้ ชื่อไฟล์ที่ปลอดภัย และล้างฟอนต์เก่า
//! แยกจาก subtitle/subshot.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R6 (BUGS ข้อ 977.6) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด
use super::*;

pub(super) fn is_mkv(p: &Path) -> bool {
    matches!(
        p.extension()
            .map(|e| e.to_string_lossy().to_lowercase())
            .as_deref(),
        Some("mkv" | "mka" | "mks" | "mk3d" | "webm")
    )
}

/// ไฟล์แนบที่เป็นฟอนต์ (ชนิดไฟล์หรือนามสกุล)
pub(super) fn is_font(name: &str, mime: &str) -> bool {
    let m = mime.to_lowercase();
    let n = name.to_lowercase();
    m.contains("font")
        || m.contains("truetype")
        || m.contains("opentype")
        || [".ttf", ".otf", ".ttc", ".otc"]
            .iter()
            .any(|e| n.ends_with(e))
}

/// ชื่อไฟล์แนบที่ใช้เป็นชื่อไฟล์บนเครื่องได้ ไม่มีโฟลเดอร์ซ้อน ไม่มีอักษรต้องห้าม
pub(super) fn safe_name(n: &str, id: u64) -> String {
    let base = Path::new(n)
        .file_name()
        .map(|x| x.to_string_lossy().to_string())
        .unwrap_or_default();
    let s: String = base
        .chars()
        .map(|c| {
            if c.is_control() || "<>:\"/\\|?*".contains(c) {
                '_'
            } else {
                c
            }
        })
        .collect();
    if s.trim().is_empty() {
        format!("font-{id}.ttf")
    } else {
        s
    }
}

fn hash(key: &str) -> u64 {
    key.bytes().fold(0xcbf2_9ce4_8422_2325, |h, b| {
        (h ^ u64::from(b)).wrapping_mul(0x0100_0000_01b3)
    })
}

/// ขนาดกับเวลาแก้ไฟล์ ไฟล์เปลี่ยนแล้วค่าเปลี่ยนตาม
fn stamp(p: &Path) -> String {
    let m = std::fs::metadata(p).ok();
    let at = m
        .as_ref()
        .and_then(|m| m.modified().ok())
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok());
    let len = m.map_or(0, |m| m.len());
    format!("{}|{len}|{}", p.display(), at.map_or(0, |d| d.as_secs()))
}

/// โฟลเดอร์ฟอนต์ที่เก็บไว้ใช้ซ้ำ ทำในโฟลเดอร์ชั่วคราวจนครบแล้วเปลี่ยนชื่อทีเดียว · fill คืนจำนวนฟอนต์ ศูนย์คือไม่มีฟอนต์
/// สองคำขอพร้อมกันทำทีละงาน เดิมงานหลังลบไฟล์ที่งานแรกเพิ่งเขียน แล้วซับเรื่องนั้นขึ้นฟอนต์ผิดตลอด (BUGS ข้อ 1526)
pub(super) fn kept(
    work: &Path,
    key: &str,
    fill: &dyn Fn(&Path) -> Result<usize, String>,
) -> Result<Option<PathBuf>, String> {
    let dir = work.join(format!("subfonts-{:016x}", hash(key)));
    let _turn = crate::app::turn::take(&dir.to_string_lossy(), &|| false);
    let ok = dir.join(".ok");
    let held = |dir: &Path| {
        let all = std::fs::read_dir(dir).into_iter().flatten().flatten();
        all.filter(|e| e.file_name() != ".ok").count()
    };
    if let Some(n) = std::fs::read_to_string(&ok)
        .ok()
        .and_then(|t| t.parse::<usize>().ok())
        && held(&dir) == n
    {
        // เขียนใหม่ให้เวลาเป็นตอนนี้ ตัวล้างเก็บเรื่องที่เพิ่งใช้ไว้
        let _ = std::fs::write(&ok, n.to_string());
        return Ok((n > 0).then_some(dir));
    }
    let why = |e: std::io::Error| format!("เตรียมฟอนต์ของซับไม่ได้ {e}");
    let making = work.join(format!(
        "fonts-making-{}",
        crate::cover::poster_image::unique()
    ));
    std::fs::create_dir_all(&making).map_err(why)?;
    let made = fill(&making).and_then(|_| {
        let n = held(&making);
        std::fs::write(making.join(".ok"), n.to_string()).map_err(why)?;
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::rename(&making, &dir).map_err(why)?;
        Ok(n)
    });
    if made.is_err() {
        let _ = std::fs::remove_dir_all(&making);
    }
    prune_fonts(work, &dir);
    Ok((made? > 0).then_some(dir))
}

/// ฟอนต์ที่ฝังในหนัง MKV ดึงออกมาครั้งเดียวต่อเรื่อง (ที่อยู่ ขนาด เวลาแก้ไฟล์เดิม) · ไม่มีฟอนต์หรือไม่ใช่ MKV ได้ None
/// อ่านหนังหรือดึงไม่สำเร็จเป็น Err เดิมได้ None เหมือนไม่มีฟอนต์ ส่งออก PGS แล้วฟอนต์อื่นติดเป็นภาพถาวร (BUGS ข้อ 1526)
/// เก็บไว้ไม่เกิน 8 เรื่องล่าสุด ที่เก่ากว่านั้นลบทิ้ง
pub(crate) fn movie_fonts(
    tools: &Path,
    work: &Path,
    movie: &Path,
) -> Result<Option<PathBuf>, String> {
    if !is_mkv(movie) {
        return Ok(None);
    }
    kept(work, &stamp(movie), &|dir| pull(tools, movie, dir))
}

fn pull(tools: &Path, movie: &Path, dir: &Path) -> Result<usize, String> {
    let j =
        crate::merge::mkv_json(tools, movie).map_err(|e| format!("อ่านฟอนต์ที่แนบในหนังไม่ได้ {e}"))?;
    let all = j["attachments"].as_array().into_iter().flatten();
    let fonts: Vec<(u64, String)> = all
        .filter_map(|x| {
            let name = x["file_name"].as_str().unwrap_or("");
            let mime = x["content_type"].as_str().unwrap_or("");
            let id = x["id"].as_u64()?;
            is_font(name, mime).then(|| (id, safe_name(name, id)))
        })
        .collect();
    if fonts.is_empty() {
        return Ok(0);
    }
    let mut args: Vec<OsString> = vec![movie.as_os_str().to_owned(), "attachments".into()];
    let mut used = std::collections::HashSet::new();
    for (id, name) in &fonts {
        // ชื่อซ้ำกันในหนัง ต่อเลขไฟล์แนบ ไม่ให้ทับกัน
        let n = if used.insert(name.to_lowercase()) {
            name.clone()
        } else {
            format!("{id}-{name}")
        };
        let mut t = OsString::from(format!("{id}:"));
        t.push(dir.join(n).as_os_str());
        args.push(t);
    }
    // ไฟล์แนบอยู่ท้ายหนังได้ หนังใหญ่บนไดรฟ์ช้าต้องอ่านทั้งไฟล์ เวลาเท่าตัวหาฟอนต์ของหน้ารวมไฟล์
    let r = run_tool_timeout(tools, "mkvextract", &args, Duration::from_secs(1800))?;
    if tool_succeeded("mkvextract", &r.status) {
        Ok(fonts.len())
    } else {
        Err("ดึงฟอนต์ที่แนบในหนังออกมาไม่สำเร็จ ซับจะขึ้นฟอนต์อื่น ลองใหม่อีกครั้ง".into())
    }
}

/// โฟลเดอร์ฟอนต์ให้ตัววาดซับ รวมฟอนต์ที่แนบในหนังกับโฟลเดอร์ fonts ข้างไฟล์ซับที่ปุ่มเก็บฟอนต์ของโปรแกรมทำไว้ (BUGS ข้อ 1526)
/// near ไฟล์ซับหรือหนังที่โฟลเดอร์ fonts อยู่ข้างกัน
pub(crate) fn paint_fonts(
    tools: &Path,
    work: &Path,
    movie: Option<&Path>,
    near: Option<&Path>,
) -> Result<Option<PathBuf>, String> {
    let film = match movie.filter(|m| !m.as_os_str().is_empty()) {
        Some(m) => movie_fonts(tools, work, m)?,
        None => None,
    };
    let beside = near
        .and_then(Path::parent)
        .map(|d| d.join("fonts"))
        .filter(|d| d.is_dir());
    match (film, beside) {
        (Some(film), Some(beside)) => both(work, &film, &beside).map(Some),
        (film, beside) => Ok(film.or(beside)),
    }
}

/// ตัววาดรับโฟลเดอร์ฟอนต์ได้โฟลเดอร์เดียว สองที่จึงรวมไว้ด้วยกัน
fn both(work: &Path, film: &Path, beside: &Path) -> Result<PathBuf, String> {
    let list = |dir: &Path| -> Vec<PathBuf> {
        let all = std::fs::read_dir(dir).into_iter().flatten().flatten();
        let name = |p: &PathBuf| {
            p.file_name()
                .unwrap_or_default()
                .to_string_lossy()
                .to_string()
        };
        let mut v: Vec<PathBuf> = all
            .map(|e| e.path())
            .filter(|p| is_font(&name(p), ""))
            .collect();
        v.sort();
        v
    };
    let (a, b) = (list(film), list(beside));
    let key: Vec<String> = a.iter().chain(&b).map(|p| stamp(p)).collect();
    let fill = |dir: &Path| {
        for (from, files) in [("1", &a), ("2", &b)] {
            for f in files {
                let name = f.file_name().unwrap_or_default().to_string_lossy();
                let to = dir.join(format!("{from}-{name}"));
                std::fs::hard_link(f, &to)
                    .or_else(|_| std::fs::copy(f, &to).map(|_| ()))
                    .map_err(|e| format!("คัดลอกฟอนต์ {} ไม่ได้ {e}", f.display()))?;
            }
        }
        Ok(a.len() + b.len())
    };
    Ok(kept(work, &key.join("\n"), &fill)?.unwrap_or_else(|| film.to_path_buf()))
}

/// ฟอนต์ที่ซับเรียกแต่หาไม่เจอทั้งในหนัง ข้างซับ และในเครื่อง · บอกก่อนส่งออก PGS เพราะเป็นภาพแล้วแก้กลับไม่ได้
pub(crate) fn lost_fonts(dir: Option<&Path>, near: &Path, ass: &str) -> Vec<String> {
    use crate::subtitle::fonts::{ass_font_wants, find_styled, font_faces};
    let files = dir.and_then(|d| std::fs::read_dir(d).ok());
    let faces: Vec<_> = files
        .into_iter()
        .flatten()
        .flatten()
        .flat_map(|e| font_faces(&e.path()))
        .collect();
    let lacking: Vec<_> = ass_font_wants(ass)
        .into_iter()
        .filter(|w| !faces.iter().any(|f| w.matches(f)))
        .collect();
    let hits = find_styled(near, &lacking).into_iter();
    hits.filter(|h| h.file.is_none()).map(|h| h.name).collect()
}

pub(super) fn prune_fonts(work: &Path, keep: &Path) {
    let mut v: Vec<(std::time::SystemTime, PathBuf)> = std::fs::read_dir(work)
        .into_iter()
        .flatten()
        .flatten()
        .filter(|e| e.file_name().to_string_lossy().starts_with("subfonts-") && e.path() != keep)
        .map(|e| {
            (
                e.path()
                    .join(".ok")
                    .metadata()
                    .and_then(|m| m.modified())
                    .unwrap_or(std::time::UNIX_EPOCH),
                e.path(),
            )
        })
        .collect();
    v.sort_by_key(|x| std::cmp::Reverse(x.0));
    for (_, p) in v.into_iter().skip(7) {
        let _ = std::fs::remove_dir_all(p);
    }
}
