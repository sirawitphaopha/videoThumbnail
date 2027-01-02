//! จับคู่รูปปก ย้ายปกที่ยืนยันแล้วไปเก็บแบบใหม่ทีเดียวทั้งคลัง · แยกจาก commands.rs ตอนจัดรูปแบบ (BUGS ข้อ 856)
use super::commands::{LinkProgress, write_env_dirs};
use super::*;
use crate::app::lock::LockExt;

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct MigrateResult {
    pub done: usize,
    pub failed: usize,
    pub notes: Vec<String>,
}

/// ย้ายปกที่จับคู่ไว้แล้วไปเก็บแบบใหม่ทีเดียว · ช่องหนึ่งของเรื่องล้ม ไม่ย้ายเฉพาะช่องนั้น · รูปต้นทางหายแล้วใช้สำเนาเดิมเป็นต้นทาง · เก็บใหม่สำเร็จค่อยเอาของเก่าออก
#[tauri::command]
pub async fn link_migrate(app: AppHandle, to: String) -> Result<MigrateResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let jobs = app.state::<Arc<crate::app::jobs::Jobs>>().inner().clone();
        let _guard = jobs.start();
        let store = app.state::<Arc<LinkStore>>().inner().clone();
        let _busy = begin_busy(&store)?;
        let lib = app.state::<Arc<LibraryStore>>().inner().clone();
        let (tools, work, thumbs, covers) = write_env_dirs(&app)?;
        let (shrink, format, quality, also_app) = {
            let s = app.state::<crate::app::store::SettingsStore>();
            let s = s.current.lock_or_recover();
            (
                s.shrink_large_posters,
                s.poster_format.clone(),
                s.jpg_quality,
                s.also_app(),
            )
        };
        let env = WriteEnv {
            tools: &tools,
            work: &work,
            thumbs: &thumbs,
            covers: &covers,
            shrink,
            format: &format,
            quality,
            also_app,
        };
        let movies = movies_of(&lib);
        // ติ๊กเพิ่มหรือเอาสำเนาในโปรแกรมออก ปกที่เก็บแบบหลักถูกอยู่แล้วก็ต้องตามด้วย
        let want_copy = also_app && to == "beside";
        let todo: Vec<&Movie> = movies
            .iter()
            .filter(|m| {
                m.linked
                    .iter()
                    .any(|c| c.store != to || c.app_copy.is_some() != want_copy)
            })
            .collect();
        let total = todo.len();
        let (mut done, mut failed, mut notes) = (0, 0, vec![]);
        for (i, m) in todo.into_iter().enumerate() {
            if jobs.cancelled() {
                notes.push("โปรแกรมกำลังปิด ย้ายไม่ครบ เรื่องที่เหลือคงแบบเดิม".to_string());
                break;
            }
            let _ = app.emit(
                "link-progress",
                LinkProgress {
                    done: i,
                    total,
                    title: m.name.clone(),
                },
            );
            let mut edit = |f: &mut dyn FnMut(&mut Movie)| -> Result<Option<Movie>, String> {
                let up = lib.update_movie(&m.id, |x| f(x));
                if let Some(up) = &up {
                    let _ = app.emit("movie-updated", up);
                }
                lib.save()?;
                Ok(up)
            };
            let (bad, changed) = migrate_movie(&env, m, &to, want_copy, &mut notes, &mut edit)?;
            if bad {
                failed += 1;
            } else if changed {
                done += 1;
            }
        }
        let _ = app.emit(
            "link-progress",
            LinkProgress {
                done: total,
                total,
                title: String::new(),
            },
        );
        let to_name = match to.as_str() {
            "beside" => "ข้างไฟล์หนัง",
            "app" => "ในโปรแกรม",
            "link" => "จับคู่อย่างเดียว",
            x => x,
        };
        crate::app::actlog::note(
            "ย้ายที่เก็บรูปจับคู่ เสร็จ",
            &format!(
                "ไปแบบ{to_name} {} ย้ายแล้ว {done} เรื่อง ไม่สำเร็จ {failed} เรื่อง  {}",
                if want_copy {
                    "มีสำเนาในโปรแกรม"
                } else {
                    "ไม่มีสำเนาที่สอง"
                },
                notes.join("  ")
            ),
        );
        Ok(MigrateResult {
            done,
            failed,
            notes,
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

/// ย้ายปกจับคู่ของหนังหนึ่งเรื่องไปแบบที่เก็บใหม่ · แยกจาก link_migrate ให้เทสเรียกได้ตรง ๆ
/// `edit` แก้หนังในคลังแล้วบันทึก คืนหนังหลังแก้ · ตัวจริงแก้ LibraryStore ตัวเทสแก้หนังในหน่วยความจำ
/// คืนว่ามีช่องที่ย้ายไม่ได้ไหม กับว่ามีอะไรเปลี่ยนไหม
pub(crate) fn migrate_movie(
    env: &WriteEnv,
    m: &Movie,
    to: &str,
    want_copy: bool,
    notes: &mut Vec<String>,
    edit: &mut EditMovie<'_>,
) -> Result<(bool, bool), String> {
    let (bad_main, moved) = move_main(env, m, to, notes, edit)?;
    let had_fresh = moved.is_some();
    let now = moved.unwrap_or_else(|| m.linked.clone());
    let (bad_copy, had_copies) = match_copies(env, m, &now, (to, want_copy), notes, edit)?;
    Ok((bad_main || bad_copy, had_fresh || had_copies))
}

/// ย้ายที่เก็บแบบหลัก · คืนว่ามีช่องที่ย้ายไม่ได้ไหม กับปกทั้งหมดของเรื่องหลังย้าย (None เมื่อไม่มีช่องไหนย้าย)
fn move_main(
    env: &WriteEnv,
    m: &Movie,
    to: &str,
    notes: &mut Vec<String>,
    edit: &mut EditMovie<'_>,
) -> Result<(bool, Option<Vec<LinkedCover>>), String> {
    let mut fresh = vec![];
    let mut bad = false;
    for c in m.linked.iter().filter(|c| c.store != to) {
        let (path, geo) = if Path::new(&c.source).is_file() {
            // ส่งค่าครอปเฉพาะที่ผู้ใช้ครอปเอง · ค่ากลางรูปที่โปรแกรมตั้งให้ส่งไปด้วย รูปข้างหนังชื่อถูกอยู่แล้วจะกลายเป็นต้องทำไฟล์ใหม่ แล้วชนตัวเอง
            (
                c.source.clone(),
                if c.cropped { c.geo.clone() } else { None },
            )
        } else if let Some(f) = c.file.clone().filter(|f| Path::new(f).is_file()) {
            // รูปต้นฉบับหาย เหลือสำเนานี้รูปเดียว · จับคู่อย่างเดียวไม่มีไฟล์ใหม่ ย้ายแล้วสำเนาจะหาย ห้ามย้าย
            if to == "link" {
                notes.push(format!(
                    "{} รูปต้นฉบับหาย ย้ายเป็นจับคู่อย่างเดียวไม่ได้ คงแบบเดิม",
                    m.name
                ));
                bad = true;
                continue;
            }
            // แบบอื่นคัดลอกไบต์เดิมตรง ๆ ไม่ทำรูปใหม่ ขนาดกับคุณภาพเท่าเดิม
            let bytes = match fs::read(&f) {
                Ok(b) => b,
                Err(e) => {
                    notes.push(format!("{} อ่านสำเนาไม่ได้: {e}", m.name));
                    bad = true;
                    continue;
                }
            };
            let sha = sha_of(&bytes);
            let ext = Path::new(&f)
                .extension()
                .map_or_else(|| "jpg".into(), |e| e.to_string_lossy().to_string());
            // สำเนาในโปรแกรมทำแบบเดียวกับทางทำรูปใหม่ (write_cover) · ห้ามพาสำเนาของปกเก่ามาด้วย
            // เดิมลอกทุกช่องจากปกเก่า สำเนาเก่าซึ่งชื่อเดียวกับไฟล์หลักใหม่ติดมา แล้วขั้นเอาสำเนาออกส่งไฟล์หลักลงถังขยะ (AUDIT 12 พ.ย. 2569 ข้อ 1)
            let placed = app_copy_of(
                env,
                &m.id,
                Path::new(&m.path),
                (&c.orient, &ext),
                (&bytes, &sha),
                to,
            )
            .and_then(|app_copy| {
                place_bytes(
                    env,
                    &m.id,
                    Path::new(&m.path),
                    (&c.orient, &ext),
                    (&bytes, &sha),
                    to,
                    Some(c),
                )
                .map(|x| (x, app_copy))
            });
            match placed {
                Ok(((file, owned), app_copy)) => fresh.push(LinkedCover {
                    store: to.to_string(),
                    file: file.map(|x| x.to_string_lossy().to_string()),
                    owned,
                    sha256: Some(sha),
                    app_copy,
                    ..c.clone()
                }),
                Err(e) => {
                    notes.push(format!("{} {}", m.name, e.msg));
                    bad = true;
                }
            }
            continue;
        } else {
            notes.push(format!("{} หารูปต้นทางไม่เจอ ย้ายไม่ได้", m.name));
            bad = true;
            continue;
        };
        let (width, height) = header_size(Path::new(&path));
        let mut pick = Pick {
            name: Path::new(&path)
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_default(),
            path,
            width,
            height,
            geo,
            ..Default::default()
        };
        pick.keep_kind(c);
        match write_cover(
            env,
            &m.id,
            Path::new(&m.path),
            &c.orient,
            &pick,
            to,
            Some(c),
        ) {
            Ok(mut n) => {
                n.cropped = c.cropped;
                fresh.push(n);
            }
            Err(e) => {
                notes.push(format!("{} {}", m.name, e.msg));
                bad = true;
            }
        }
    }
    if fresh.is_empty() {
        return Ok((bad, None));
    }
    // จดคลังก่อน แล้วค่อยเอาไฟล์ของปกเก่าออก
    let mut gone = vec![];
    let mut fresh = Some(fresh);
    let up = edit(&mut |x: &mut Movie| gone = merge_covers(x, fresh.take().unwrap_or_default()))?;
    for g in &gone {
        if let Some(n) = remove_cover(g) {
            notes.push(n);
        }
    }
    Ok((bad, Some(up.map(|x| x.linked).unwrap_or_default())))
}

/// สำเนาในโปรแกรมของปกที่อยู่แบบหลักแล้ว เพิ่มหรือเอาออกให้ตรงกับที่ติ๊ก
/// คืนว่ามีสำเนาที่ทำไม่ได้ไหม กับว่ามีอะไรเปลี่ยนไหม
fn match_copies(
    env: &WriteEnv,
    m: &Movie,
    now: &[LinkedCover],
    (to, want_copy): (&str, bool),
    notes: &mut Vec<String>,
    edit: &mut EditMovie<'_>,
) -> Result<(bool, bool), String> {
    let mut bad = false;
    let mut copies: Vec<(String, Option<String>)> = vec![];
    for c in now
        .iter()
        .filter(|c| c.store == to && c.app_copy.is_some() != want_copy)
    {
        if !want_copy {
            // สำเนาที่ยังเป็นไฟล์หลักหรือรูปต้นทางของปกไหนอยู่ หรือเป็นสำเนาของปกอีกช่อง เลิกจดว่าเป็นสำเนา แต่ไม่ลบไฟล์
            let f = c.app_copy.as_deref().unwrap_or_default();
            let keep = now.iter().any(|o| {
                if o.orient == c.orient {
                    holds(o, f)
                } else {
                    uses(o, f)
                }
            });
            if !keep && let Some(n) = trash_own(Path::new(f), &c.sha256) {
                notes.push(n);
            }
            copies.push((c.orient.clone(), None));
            continue;
        }
        let from = c.file.clone().unwrap_or_else(|| c.source.clone());
        let made = fs::read(&from)
            .map_err(|e| format!("อ่านรูปไม่ได้: {e}"))
            .and_then(|bytes| {
                let ext = Path::new(&from)
                    .extension()
                    .map_or_else(|| "jpg".into(), |e| e.to_string_lossy().to_string());
                place_bytes(
                    env,
                    &m.id,
                    Path::new(&m.path),
                    (&c.orient, &ext),
                    (&bytes, &sha_of(&bytes)),
                    "app",
                    None,
                )
                .map_err(|e| e.msg)
            });
        match made {
            Ok((file, _)) => copies.push((
                c.orient.clone(),
                file.map(|x| x.to_string_lossy().to_string()),
            )),
            Err(e) => {
                notes.push(format!("{} {e}", m.name));
                bad = true;
            }
        }
    }
    let had_copies = !copies.is_empty();
    if had_copies {
        edit(&mut |x: &mut Movie| {
            for (orient, file) in &copies {
                if let Some(c) = x.linked.iter_mut().find(|c| &c.orient == orient) {
                    c.app_copy.clone_from(file);
                }
            }
        })?;
    }
    Ok((bad, had_copies))
}

/// ตัวแก้เรื่องในคลัง รับตัวแก้หนึ่งเรื่องแล้วคืนเรื่องที่แก้แล้ว (clippy type_complexity BUGS ข้อ 500.7)
pub(crate) type EditMovie<'a> =
    dyn FnMut(&mut dyn FnMut(&mut Movie)) -> Result<Option<Movie>, String> + 'a;
