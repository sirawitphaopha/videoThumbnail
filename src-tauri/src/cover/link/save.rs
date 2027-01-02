//! จับคู่รูปปก ยืนยันแล้วเก็บรูปจริง เขียนปกตามที่เก็บที่เลือก ไม่เขียนทับไฟล์คนอื่น
//! แยกจาก link/mod.rs ตอนแบ่งไฟล์ทั้งโปรเจกต์ (BUGS ข้อ 153 ขั้น 12) ย้ายมาทั้งก้อน · ของที่ mod.rs กับไฟล์ข้างกันใช้ร่วม เติม pub(crate) เท่าที่ตัวคอมไพล์ต้องการ
use super::*;

// ---------------------------------------------------------------- ยืนยันแล้วเก็บรูปจริง (ขั้น 2)

/// ค่าที่ตัวเขียนรูปต้องใช้ · แยกจาก AppHandle ให้เทสได้
pub struct WriteEnv<'a> {
    pub tools: &'a Path,
    pub work: &'a Path,
    /// โฟลเดอร์ภาพเล็กของโปรแกรม
    pub thumbs: &'a Path,
    /// โฟลเดอร์เก็บสำเนาในโปรแกรม
    pub covers: &'a Path,
    pub shrink: bool,
    /// jpg · png
    pub format: &'a str,
    pub quality: u8,
    /// ติ๊กทั้งข้างไฟล์หนังกับในโปรแกรม ได้สำเนาในโปรแกรมอีกที่
    pub also_app: bool,
}

#[derive(Debug, Clone, PartialEq)]
pub struct CoverProblem {
    pub msg: String,
    /// ไฟล์ปลายทางที่ชน · ไม่ใช่เรื่องชื่อชน = None
    pub conflict: Option<String>,
}

fn fail(msg: impl Into<String>) -> CoverProblem {
    CoverProblem {
        msg: msg.into(),
        conflict: None,
    }
}

/// ครอปกลางรูป ค่าตั้งต้นตอนยังไม่ได้เปิดหน้าครอป · ปกตั้ง 2 : 3 · ปกนอน 16 : 9
pub fn default_geo(orient: &str, w: u32, h: u32) -> Geometry {
    let wide = orient == "wide";
    let (x, y, cw, ch) = if wide {
        pi::default_crop_wide(w, h)
    } else {
        pi::default_crop(w, h)
    };
    Geometry {
        rotate: 0,
        flip: false,
        mode: "crop".into(),
        x,
        y,
        w: cw,
        h: ch,
        pad: "#f6dbe5".into(),
        tilt: 0.0,
        aspect: if wide { "wide".into() } else { String::new() },
    }
}

/// ชื่อไฟล์ข้างหนัง ชื่อหนัง-poster.jpg ชื่อหนัง-landscape.jpg (พี่กันเคาะ 8 พ.ย. 2569 *"เอาอังกิด ตามที่แนะนำ"*)
pub fn beside_target(movie: &Path, orient: &str, format: &str) -> PathBuf {
    let tail = if orient == "wide" {
        "landscape"
    } else {
        "poster"
    };
    crate::app::long_path::with_tail(movie, &format!("-{tail}.{format}"))
}

/// รูปต้นทางคือไฟล์ชื่อนั้นข้างหนังอยู่แล้ว (ชื่อหนัง-poster.jpg จากที่อื่น) แนวตรงช่อง และไม่ได้ครอป ใช้ไฟล์นั้นเลย ไม่คัดลอก ไม่นับเป็นของโปรแกรม
fn is_existing_art(movie: &Path, orient: &str, pick: &Pick, target: &Path, w: u32, h: u32) -> bool {
    let src = Path::new(&pick.path);
    pick.geo.is_none()
        && (w == 0 || (w > h) == (orient == "wide"))
        && same_file(
            src.parent().unwrap_or(Path::new("")),
            movie.parent().unwrap_or(Path::new("")),
        )
        && same_file(
            Path::new(src.file_stem().unwrap_or_default()),
            Path::new(target.file_stem().unwrap_or_default()),
        )
}

/// ไฟล์นี้เป็นช่องปกนอนไหม ดูท้ายชื่อไฟล์ ไม่ดูชื่อโฟลเดอร์
pub(crate) fn names_wide(art: &Path) -> bool {
    art.file_stem()
        .is_some_and(|s| s.to_string_lossy().to_lowercase().ends_with("-landscape"))
}

/// ไฟล์ชื่อ -poster ที่เป็นรูปแนวนอน หรือ -landscape ที่เป็นแนวตั้ง · อ่านขนาดไม่ได้ถือว่าใช้ได้ ให้ตอนยืนยันตัดสิน
pub(crate) fn wrong_way(art: &Path) -> bool {
    let (w, h) = header_size(art);
    w > 0 && (w > h) != names_wide(art)
}

/// ข้อความตอนชื่อไฟล์ปกชนกับไฟล์ที่โปรแกรมไม่ได้ทำ
fn taken(target: &Path) -> CoverProblem {
    let name = target.file_name().unwrap_or_default().to_string_lossy();
    let why = if wrong_way(target) {
        let (is, slot) = if names_wide(target) {
            ("แนวตั้ง", "ปกนอน")
        } else {
            ("แนวนอน", "ปกตั้ง")
        };
        format!("มีไฟล์ {name} อยู่แล้ว เป็นรูป{is}จึงใช้เป็น{slot}ไม่ได้ และไม่ใช่ไฟล์ที่โปรแกรมทำ จึงไม่เขียนทับ")
    } else {
        format!("มีไฟล์ {name} อยู่แล้ว และไม่ใช่ไฟล์ที่โปรแกรมทำ จึงไม่เขียนทับ")
    };
    CoverProblem {
        msg: why,
        conflict: Some(target.to_string_lossy().to_string()),
    }
}

/// ชนิดไฟล์ของปกที่เขียน ตามรูปต้นทาง ไม่แปลงข้ามชนิดให้เสียคุณภาพ (BUGS ข้อ 203.76 พี่กันว่า "ใครมันตั้งให้เลือกนามสกุลPNG เเต่ได้ jpg วะ" · "MKV รอรับเเค่ jpg รึไง")
/// ต้นทางไม่เสียคุณภาพ (PNG TIFF BMP WebP) ออก PNG · ต้นทาง JPG ออก JPG · ชนิดอื่นที่แนบใน MKV ตรง ๆ ไม่ได้ (HEIC AVIF GIF) ใช้ค่าตั้ง รูปโปสเตอร์ที่แนบ
/// เดิมใช้ค่าตั้งทุกรูป ค่าตั้งต้น JPG รูป PNG ที่แคปจากเฟรมจึงกลายเป็น JPG
pub(crate) fn out_format<'a>(src: &Path, setting: &'a str) -> &'a str {
    match pi::ext_of(src).to_ascii_lowercase().as_str() {
        "png" | "tif" | "tiff" | "bmp" | "webp" => "png",
        "jpg" | "jpeg" => "jpg",
        _ => setting,
    }
}

/// ชนิดไฟล์ของปกช่องนี้ ชนิดที่เลือกในหน้าต่างครอปก่อน (BUGS ข้อ 203.79) ไม่ได้เลือกใช้ชนิดตามรูปต้นทาง
pub(crate) fn pick_format<'a>(pick: &'a Pick, env: &'a WriteEnv) -> &'a str {
    pick.format
        .as_deref()
        .filter(|f| *f == "jpg" || *f == "png")
        .unwrap_or_else(|| out_format(Path::new(&pick.path), env.format))
}

/// ไฟล์ข้างหนังนี้คือปกที่โปรแกรมทำไว้และยังไม่ถูกแก้ไหม · ดูเนื้อไฟล์ ไม่เทียบที่อยู่ที่จดไว้
/// เดิมเทียบที่อยู่ด้วย หนังกับปกย้ายไปด้วยกันหรืออักษรไดรฟ์เปลี่ยน โปรแกรมไม่รู้จักปกที่ตัวเองทำ (BUGS ข้อ 1526)
fn ours(old: Option<&LinkedCover>, target: &Path) -> bool {
    old.is_some_and(|o| {
        o.owned && o.store == "beside" && o.sha256.is_some() && o.sha256 == file_sha(target)
    })
}

/// ไฟล์ปลายทางมีอยู่แล้วและไม่ใช่ของโปรแกรม · เช็กทุกช่องก่อนเขียนช่องแรก แถวจะได้ไม่ครึ่ง ๆ กลาง ๆ
fn conflict_of(
    env: &WriteEnv,
    movie: &Path,
    orient: &str,
    pick: &Pick,
    store: &str,
    old: Option<&LinkedCover>,
) -> Option<CoverProblem> {
    if store != "beside" && !store.is_empty() {
        return None;
    }
    let target = beside_target(movie, orient, pick_format(pick, env));
    if !target.exists() || is_existing_art(movie, orient, pick, &target, pick.width, pick.height) {
        return None;
    }
    if ours(old, &target) {
        return None;
    }
    Some(taken(&target))
}

/// ไฟล์ของปกในโฟลเดอร์ของโปรแกรม ชื่อตามค่า hash ของไบต์รูป
fn app_file(env: &WriteEnv, id: &str, orient: &str, ext: &str, sha: &str) -> PathBuf {
    env.covers
        .join(format!("{}-{orient}-{}.{ext}", safe_id(id), &sha[..12]))
}

/// วางไบต์รูปตามแบบที่เก็บ คืนไฟล์ที่ได้กับว่าเป็นของโปรแกรมไหม · แบบในโปรแกรมมีไฟล์ชื่อนี้อยู่แล้วใช้ไฟล์นั้น
pub(crate) fn place_bytes(
    env: &WriteEnv,
    id: &str,
    movie: &Path,
    (orient, ext): (&str, &str),
    (bytes, sha): (&[u8], &str),
    store: &str,
    old: Option<&LinkedCover>,
) -> Result<(Option<PathBuf>, bool), CoverProblem> {
    match store {
        "link" => Ok((None, false)),
        "app" => {
            fs::create_dir_all(env.covers).map_err(|e| fail(e.to_string()))?;
            let f = app_file(env, id, orient, ext, sha);
            if !f.exists() {
                write_new(&f, bytes).map_err(|e| fail(format!("เก็บรูปในโปรแกรมไม่ได้: {e}")))?;
            }
            Ok((Some(f), true))
        }
        _ => {
            let target = beside_target(movie, orient, ext);
            if target.exists() {
                // เป็นไฟล์ที่โปรแกรมทำเองและยังไม่ถูกแก้ ถึงจะแทนได้
                if !ours(old, &target) {
                    return Err(taken(&target));
                }
                replace_own(&target, bytes)
                    .map_err(|e| fail(format!("เขียนรูปข้างไฟล์หนังไม่ได้: {e}")))?;
            } else {
                write_new(&target, bytes).map_err(|e| fail(format!("เขียนรูปข้างไฟล์หนังไม่ได้: {e}")))?;
            }
            Ok((Some(target), true))
        }
    }
}

/// สำเนาในโปรแกรมอีกที่ เฉพาะตอนติ๊กทั้งสองแบบและแถวนี้เก็บข้างไฟล์หนัง
pub(crate) fn app_copy_of(
    env: &WriteEnv,
    id: &str,
    movie: &Path,
    (orient, ext): (&str, &str),
    (bytes, sha): (&[u8], &str),
    store: &str,
) -> Result<Option<String>, CoverProblem> {
    if !env.also_app || store != "beside" {
        return Ok(None);
    }
    let (f, _) = place_bytes(env, id, movie, (orient, ext), (bytes, sha), "app", None)?;
    Ok(f.map(|x| x.to_string_lossy().to_string()))
}

/// เก็บรูปหนึ่งช่องตามแบบที่ตั้ง · รูปต้นฉบับไม่ถูกแก้ · ไฟล์หนังไม่ถูกแตะ
/// `old` ปกเดิมของช่องนี้ ไว้ดูว่าไฟล์ปลายทางเป็นของโปรแกรมเองไหม
pub fn write_cover(
    env: &WriteEnv,
    id: &str,
    movie: &Path,
    orient: &str,
    pick: &Pick,
    store: &str,
    old: Option<&LinkedCover>,
) -> Result<LinkedCover, CoverProblem> {
    let src = Path::new(&pick.path);
    if !src.is_file() {
        return Err(fail(format!("หารูป {} ไม่เจอ ไฟล์อาจถูกย้ายไปแล้ว", pick.name)));
    }
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_or(0, |d| d.as_secs() as i64);
    let dec = pi::decode(env.tools, env.work, src).map_err(fail)?;
    let (w, h) = dec.img.dimensions();
    let fmt = pick_format(pick, env);
    let target = beside_target(movie, orient, fmt);
    if store == "beside" && is_existing_art(movie, orient, pick, &target, w, h) {
        let sha = file_sha(src).ok_or_else(|| fail(format!("อ่าน {} ไม่ได้", pick.name)))?;
        let (thumb, aspect) = write_thumb(env, id, orient, &dec.img, &sha).map_err(fail)?;
        let app_copy = if env.also_app {
            let bytes = fs::read(src).map_err(|e| fail(format!("อ่าน {} ไม่ได้: {e}", pick.name)))?;
            app_copy_of(
                env,
                id,
                movie,
                (orient, &pi::ext_of(src)),
                (&bytes, &sha),
                store,
            )?
        } else {
            None
        };
        return Ok(LinkedCover {
            app_copy,
            orient: orient.into(),
            source: pick.path.clone(),
            cropped: false,
            geo: None,
            store: "beside".into(),
            file: Some(pick.path.clone()),
            owned: false,
            sha256: Some(sha),
            thumb: thumb.to_string_lossy().to_string(),
            aspect,
            at: now,
            format: pick.format.clone(),
            quality: pick.quality,
        });
    }
    let geo = pick
        .geo
        .clone()
        .unwrap_or_else(|| default_geo(orient, w, h));
    let (img, _) = pi::render(&dec.img, &geo, env.shrink);
    let bytes = pi::encode(&img, fmt, pick.quality.unwrap_or(env.quality)).map_err(fail)?;
    let sha = sha_of(&bytes);
    // ภาพเล็กลงไดรฟ์ของโปรแกรม ที่เต็มแล้วต้องล้มตรงนี้ ก่อนแตะรูปข้างหนัง (BUGS ข้อ 1526)
    let (thumb, aspect) = write_thumb(env, id, orient, &img, &sha).map_err(fail)?;
    // ทำสำเนาในโปรแกรมก่อน ชื่อไม่มีวันชน · ไฟล์ข้างหนังเขียนไม่ได้ เอาสำเนาออกเฉพาะที่เพิ่งทำในรอบนี้ ไม่ค้างครึ่ง ๆ กลาง ๆ
    // ไฟล์ชื่อนี้มีอยู่ก่อนแล้วคือไฟล์ที่ปกเดิมใช้อยู่ เช่นไฟล์หลักของปกแบบในโปรแกรม ห้ามลบ (AUDIT 12 พ.ย. 2569 ข้อ 1)
    let copy_was_there =
        env.also_app && store == "beside" && app_file(env, id, orient, fmt, &sha).exists();
    let app_copy = app_copy_of(env, id, movie, (orient, fmt), (&bytes, &sha), store)?;
    let (file, owned) = match place_bytes(env, id, movie, (orient, fmt), (&bytes, &sha), store, old)
    {
        Ok(x) => x,
        Err(e) => {
            if let Some(f) = app_copy.as_ref().filter(|_| !copy_was_there) {
                let _ = fs::remove_file(f);
            }
            return Err(e);
        }
    };
    Ok(LinkedCover {
        app_copy,
        orient: orient.into(),
        source: pick.path.clone(),
        cropped: pick.geo.is_some(),
        geo: Some(geo),
        store: store.into(),
        file: file.map(|f| f.to_string_lossy().to_string()),
        owned,
        sha256: Some(sha),
        thumb: thumb.to_string_lossy().to_string(),
        aspect,
        at: now,
        format: pick.format.clone(),
        quality: pick.quality,
    })
}

/// เอาปกหนึ่งช่องออก · ลบได้เฉพาะไฟล์ที่โปรแกรมทำเองและยังไม่ถูกแก้ ลงถังขยะเท่านั้น ทุกแบบที่เก็บ (พี่กันตอบตอนทำแผน)
/// ไดรฟ์ที่ไม่มีถังขยะไม่ลบ · คืนข้อความเมื่อมีไฟล์ที่ไม่ลบ
pub fn remove_cover(c: &LinkedCover) -> Option<String> {
    let _ = fs::remove_file(&c.thumb);
    let also = c
        .app_copy
        .as_deref()
        .and_then(|f| trash_own(Path::new(f), &c.sha256));
    let main = c
        .file
        .as_deref()
        .filter(|_| c.owned)
        .and_then(|f| trash_own(Path::new(f), &c.sha256));
    match (main, also) {
        (Some(a), Some(b)) => Some(format!("{a}  {b}")),
        (a, b) => a.or(b),
    }
}

/// เก็บทุกช่องของแถว · ช่องหลังล้ม เอาไฟล์ใหม่ของช่องก่อนออกและคืนรูปเดิม แถวนั้นไม่ครึ่ง ๆ กลาง ๆ
pub fn apply_row(
    env: &WriteEnv,
    m: &Movie,
    row: &Row,
    store: &str,
) -> Result<Vec<LinkedCover>, CoverProblem> {
    let movie = Path::new(&m.path);
    let mut out: Vec<LinkedCover> = vec![];
    // ชื่อชนเช็กทุกช่องก่อน · เดิมช่องปกตั้งแทนไฟล์เดิมไปแล้ว ช่องปกนอนชนทีหลัง แถวครึ่ง ๆ กลาง ๆ (ผู้ช่วยตรวจขั้น 8)
    for (orient, pick) in [("tall", &row.tall), ("wide", &row.wide)] {
        if let Some(pick) = pick
            && let Some(p) = conflict_of(
                env,
                movie,
                orient,
                pick,
                store,
                m.linked.iter().find(|c| c.orient == orient),
            )
        {
            return Err(p);
        }
    }
    let before = Before::of(&m.linked);
    for (orient, pick) in [("tall", &row.tall), ("wide", &row.wide)] {
        let Some(pick) = pick else { continue };
        let old = m.linked.iter().find(|c| c.orient == orient);
        match write_cover(env, &m.id, movie, orient, pick, store, old) {
            Ok(c) => out.push(c),
            Err(e) => {
                undo_written(&before, &out);
                return Err(e);
            }
        }
    }
    Ok(out)
}

/// ใส่ปกใหม่ลงหนัง คืนปกเก่าที่ถูกแทน ไว้ตามไปเอาไฟล์ออก
pub fn merge_covers(m: &mut Movie, covers: Vec<LinkedCover>) -> Vec<LinkedCover> {
    let mut gone = vec![];
    for c in covers {
        if let Some(i) = m.linked.iter().position(|o| o.orient == c.orient) {
            gone.push(std::mem::replace(&mut m.linked[i], c));
        } else {
            m.linked.push(c);
        }
    }
    let now = m.linked.clone();
    // ปกเก่าที่ไฟล์หรือภาพเล็กยังถูกปกที่เหลือใช้อยู่ ห้ามเอาออก · เทียบไขว้ทุกช่อง ไฟล์ที่เก็บ รูปต้นทาง สำเนาในโปรแกรม ไม่สนตัวพิมพ์ใหญ่เล็ก
    // เดิมเทียบสำเนากับสำเนาเท่านั้น ย้ายจากข้างหนังพร้อมสำเนาไปในโปรแกรมอย่างเดียว สำเนาเก่าซึ่งคือไฟล์หลักของปกใหม่ลงถังขยะ (AUDIT 12 พ.ย. 2569 ข้อ 1)
    gone.into_iter()
        .map(|mut g| {
            if g.file
                .as_deref()
                .is_some_and(|f| now.iter().any(|c| uses(c, f)))
            {
                g.file = None;
            }
            if g.app_copy
                .as_deref()
                .is_some_and(|f| now.iter().any(|c| uses(c, f)))
            {
                g.app_copy = None;
            }
            if now
                .iter()
                .any(|c| same_file(Path::new(&c.thumb), Path::new(&g.thumb)))
            {
                g.thumb.clear();
            }
            g
        })
        .collect()
}

/// หนังกับปกย้ายไปด้วยกันแล้ว (Explorer อักษรไดรฟ์เปลี่ยน ตั้งชื่อตามรหัส) จดที่อยู่ใหม่ของปก · ไม่ย้ายและไม่ลบไฟล์ใด
/// ที่อยู่ตรงอยู่แล้วไม่แตะดิสก์ จึงเรียกทุกเรื่องทุกรอบอ่านโฟลเดอร์ได้ (BUGS ข้อ 1526)
pub fn follow_beside(m: &mut Movie) {
    let movie = PathBuf::from(&m.path);
    for c in m
        .linked
        .iter_mut()
        .filter(|c| c.owned && c.store == "beside")
    {
        let Some(old) = c.file.as_deref().map(Path::new) else {
            continue;
        };
        let ext = pi::ext_of(old);
        let now = beside_target(&movie, &c.orient, &ext);
        if !same_file(old, &now) && ours(Some(c), &now) {
            c.file = Some(now.to_string_lossy().to_string());
        }
    }
}

/// เปลี่ยนชื่อไฟล์หนังในชั้นหนัง สำเนาข้างไฟล์ที่โปรแกรมทำเปลี่ยนชื่อตาม · ไฟล์ที่โปรแกรมไม่ได้ทำไม่แตะ · ชนชื่อคงชื่อเดิม ปกยังใช้ได้
pub fn rename_beside(m: &mut Movie, new_movie: &Path) {
    for c in m
        .linked
        .iter_mut()
        .filter(|c| c.owned && c.store == "beside")
    {
        let Some(old) = c.file.clone() else { continue };
        let old = PathBuf::from(old);
        let ext = old
            .extension()
            .map_or_else(|| "jpg".into(), |e| e.to_string_lossy().to_string());
        let new = beside_target(new_movie, &c.orient, &ext);
        if same_file(&old, &new) {
            continue;
        }
        // ไฟล์ที่ผู้ใช้แก้เองแล้วไม่ใช่ของโปรแกรมอีกต่อไป ไม่เปลี่ยนชื่อให้ · ตัวตั้งชื่อตามรหัสย้ายไฟล์ไปก่อนแล้ว แค่จดที่ใหม่
        let moved = if old.exists() {
            file_sha(&old) == c.sha256 && crate::cover::rename::move_no_replace(&old, &new).is_ok()
        } else {
            c.sha256.is_some() && file_sha(&new) == c.sha256
        };
        if moved {
            c.file = Some(new.to_string_lossy().to_string());
        }
    }
}
