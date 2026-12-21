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

/// ฟอนต์ที่ฝังในหนัง MKV ดึงออกมาครั้งเดียวต่อเรื่อง (ที่อยู่ ขนาด เวลาแก้ไฟล์เดิม) · ไม่มีฟอนต์หรือไม่ใช่ MKV ได้ None
/// เก็บไว้ไม่เกิน 8 เรื่องล่าสุด ที่เก่ากว่านั้นลบทิ้ง
pub(crate) fn movie_fonts(tools: &Path, work: &Path, movie: &Path) -> Option<PathBuf> {
    if !is_mkv(movie) {
        return None;
    }
    let md = std::fs::metadata(movie).ok()?;
    let mtime = md
        .modified()
        .ok()
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map_or(0, |d| d.as_secs());
    let key = format!("{}|{}|{}", movie.display(), md.len(), mtime);
    let mut h: u64 = 0xcbf29ce484222325;
    for b in key.bytes() {
        h ^= b as u64;
        h = h.wrapping_mul(0x100000001b3);
    }
    let dir = work.join(format!("subfonts-{h:016x}"));
    let ok = dir.join(".ok");
    if ok.exists() {
        let _ = std::fs::write(&ok, b"");
        let has = std::fs::read_dir(&dir)
            .ok()?
            .flatten()
            .any(|e| e.file_name() != ".ok");
        return has.then_some(dir);
    }
    let j = crate::merge::mkv_json(tools, movie).ok()?;
    let fonts: Vec<(u64, String)> = j["attachments"]
        .as_array()
        .map(|a| {
            a.iter()
                .filter_map(|x| {
                    let name = x["file_name"].as_str().unwrap_or("");
                    let mime = x["content_type"].as_str().unwrap_or("");
                    let id = x["id"].as_u64()?;
                    is_font(name, mime).then(|| (id, safe_name(name, id)))
                })
                .collect()
        })
        .unwrap_or_default();
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).ok()?;
    if !fonts.is_empty() {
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
        let r = run_tool_timeout(tools, "mkvextract", &args, Duration::from_secs(120)).ok()?;
        if !tool_succeeded("mkvextract", &r.status) {
            let _ = std::fs::remove_dir_all(&dir);
            return None;
        }
    }
    std::fs::write(&ok, b"").ok()?;
    prune_fonts(work, &dir);
    (!fonts.is_empty()).then_some(dir)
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
