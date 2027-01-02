//! บันทึกผลดึงหลายเรื่องทีเดียว ข้อมูลหนัง ปกที่จับคู่ และทะเบียนปก เขียนไฟล์ละครั้งเดียว (BUGS ข้อ 1441.4)
//! เดิมหน้าต่างดึงสั่งทีละเรื่อง แต่ละเรื่องเขียนทะเบียนใหม่ทั้งไฟล์ราวเจ็ดรอบ และสั่งจอวาดใหม่ทุกรอบ
use std::collections::{BTreeMap, HashMap, HashSet};
use std::path::Path;
use std::sync::Arc;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager};

use super::covers::{CoverRec, chosen_path, edit_all, read_all};
use super::covers_keep::{all_ids, mark_linked};
use super::covers_link::{full_wide, link_geo};
use super::covers_url::image_dims;
use super::{JavMeta, JavMetaStore};
use crate::app::actlog;
use crate::app::library::{LibraryStore, Movie};
use crate::app::lock::LockExt;
use crate::cover::link::{LinkedCover, Pairing, Pick, make_ahead, pair_many};

/// เรื่องที่จับคู่ปกไม่สำเร็จ พร้อมเหตุผล · ข้อมูลหนังของเรื่องนั้นบันทึกแล้ว
#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct CoverFail {
    pub code: String,
    pub why: String,
}

#[derive(Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct BatchSaved {
    pub saved: Vec<JavMeta>,
    /// ปกที่จับคู่แล้ว
    pub covers: Vec<CoverRec>,
    pub failed: Vec<CoverFail>,
}

/// ปกที่ทำภาพเล็กไว้ตั้งแต่ตอนดึง ยังไม่ขึ้นชั้น · key รูป กรอบ และที่เก็บตอนทำ เปลี่ยนไปแล้วใช้ไม่ได้ (BUGS ข้อ 1444)
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct ReadyCover {
    pub key: String,
    pub covers: Vec<LinkedCover>,
}

fn key_of(p: &Pairing) -> String {
    serde_json::to_string(p).unwrap_or_default()
}

/// ปกที่ทำไว้ล่วงหน้าของงานนี้ · ภาพเล็กถูกลบไปแล้วหรือกรอบเปลี่ยน ได้ None แล้วทำใหม่ตอนบันทึก
fn ready_for(rec: &CoverRec, p: &Pairing) -> Option<Vec<LinkedCover>> {
    let key = key_of(p);
    let hit = rec.ready.iter().find(|r| !key.is_empty() && r.key == key)?;
    let whole = !hit.covers.is_empty() && hit.covers.iter().all(|c| Path::new(&c.thumb).is_file());
    whole.then(|| {
        let at = super::covers::now().cast_signed();
        let stamp = |c: &LinkedCover| LinkedCover { at, ..c.clone() };
        hit.covers.iter().map(stamp).collect()
    })
}

/// ย่อรูปทุกขนาดที่ชั้นต้องใช้ไว้เบื้องหลัง ปกตั้ง ปกนอน และสันกล่อง ระหว่างที่เรื่องถัดไปกำลังดึง (BUGS ข้อ 1444.1)
/// กดบันทึกก่อนทำเสร็จก็ได้ เรื่องนั้นทำตอนบันทึกแทน
pub(super) fn ahead(app: &AppHandle, rec: &CoverRec) {
    let (app, rec) = (app.clone(), rec.clone());
    tauri::async_runtime::spawn_blocking(move || {
        super::spine_pics::ahead(&app, std::slice::from_ref(&rec));
        let ready = get_ready(&app, &rec);
        if ready.is_empty() {
            return;
        }
        let kept = edit_all(&app, |all| {
            // ระหว่างย่อ คนเลือกปกใบอื่นหรือดึงใหม่ไปแล้ว ไม่เก็บ · เลื่อนกรอบอย่างเดียว ready_for ไม่หยิบไปใช้เอง
            let now = all
                .get_mut(&rec.code)
                .filter(|r| r.at == rec.at && r.chosen == rec.chosen && !r.linked);
            now.is_some_and(|r| {
                r.ready = ready;
                true
            })
        });
        if let Err(e) = kept {
            actlog::note("จดปกที่ย่อไว้ล่วงหน้าไม่ได้", &format!("{} {e}", rec.code));
        }
    });
}

/// ทำภาพเล็กของทุกไฟล์ของรหัสนี้
fn get_ready(app: &AppHandle, rec: &CoverRec) -> Vec<ReadyCover> {
    let Some(path) = chosen_path(rec) else {
        return vec![];
    };
    let Ok(dims) = image_dims(&path) else {
        return vec![];
    };
    let ids = all_ids(rec);
    let movies: Vec<Movie> = app
        .state::<Arc<LibraryStore>>()
        .movies
        .lock_peek()
        .iter()
        .filter(|m| ids.contains(&m.id))
        .cloned()
        .collect();
    movies
        .iter()
        .filter_map(|m| {
            let p = pairing_of(rec, &path, dims, m);
            Some(ReadyCover {
                key: key_of(&p),
                covers: make_ahead(app, m, &p)?,
            })
        })
        .collect()
}

/// รูปปกหนึ่งใบกับกรอบที่จะใช้
fn pick(path: &str, (width, height): (u32, u32)) -> Pick {
    let p = Path::new(path);
    let text = |s: Option<&std::ffi::OsStr>| s.map(|x| x.to_string_lossy().into_owned());
    Pick {
        path: path.into(),
        name: text(p.file_name()).unwrap_or_default(),
        folder: text(p.parent().map(Path::as_os_str)).unwrap_or_default(),
        width,
        height,
        ..Default::default()
    }
}

/// ปกตั้งกับปกนอนที่จะจับคู่ให้หนังไฟล์นี้ กติกาเดียวกับจับคู่ทีละเรื่อง (covers_link.rs)
/// ใช้รูปเดิมอยู่แล้ว เปลี่ยนแค่ปกตั้ง ปกนอนที่คนครอปเองกับที่เก็บปกคงเดิม
pub(super) fn pairing_of(rec: &CoverRec, path: &str, dims: (u32, u32), m: &Movie) -> Pairing {
    let at = |orient: &str| {
        m.linked
            .iter()
            .find(|l| l.orient == orient && l.source.eq_ignore_ascii_case(path))
    };
    let same = at("tall");
    let wide = match same {
        Some(_) => at("wide").is_some_and(|w| !w.cropped),
        None => dims.0 > dims.1,
    };
    let base = pick(path, dims);
    Pairing {
        id: m.id.clone(),
        store: same
            .map(|l| l.store.clone())
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| "link".into()),
        wide: wide.then(|| Pick {
            geo: Some(full_wide()),
            ..base.clone()
        }),
        tall: Some(Pick {
            geo: Some(link_geo(rec, Some(dims))),
            format: Some("png".into()),
            ..base
        }),
        ready: None,
    }
}

/// งานจับคู่ของทุกรหัส · รหัสที่ทำไม่ได้ตั้งแต่ต้นไปอยู่ใน failed
fn plan(
    all: &BTreeMap<String, CoverRec>,
    movies: &HashMap<String, Movie>,
    codes: &[String],
    failed: &mut Vec<CoverFail>,
) -> Vec<(CoverRec, Vec<Pairing>)> {
    let mut seen = HashSet::new();
    let mut out = vec![];
    for code in codes {
        let code = code.trim().to_ascii_uppercase();
        if !seen.insert(code.clone()) {
            continue;
        }
        let made = || -> Result<(CoverRec, Vec<Pairing>), String> {
            let rec = all.get(&code).ok_or("ไม่เจอปกของรหัสนี้")?;
            let path = chosen_path(rec).ok_or("ยังไม่มีรูปปก")?;
            let dims = image_dims(&path).map_err(|e| format!("อ่านรูปปกไม่ได้ {e}"))?;
            let list: Vec<Pairing> = all_ids(rec)
                .iter()
                .filter_map(|id| movies.get(id))
                .map(|m| {
                    let p = pairing_of(rec, &path, dims, m);
                    Pairing {
                        ready: ready_for(rec, &p),
                        ..p
                    }
                })
                .collect();
            if list.is_empty() {
                return Err("ไม่รู้ว่าเป็นปกของหนังเรื่องไหน".into());
            }
            Ok((rec.clone(), list))
        };
        match made() {
            Ok(x) => out.push(x),
            Err(why) => failed.push(CoverFail { code, why }),
        }
    }
    out
}

/// ปกขึ้นชั้นแล้วแต่จดทะเบียนปกไม่ได้ ทุกรหัสกลับไปรอจับคู่พร้อมเหตุ
/// หนังที่เปลี่ยนยังต้องส่งให้ชั้น เดิมชั้นไม่เปลี่ยนทั้งที่ปกลงแล้ว (BUGS ข้อ 1534)
fn unkept(recs: &mut Vec<CoverRec>, why: &str) -> Vec<CoverFail> {
    recs.drain(..)
        .map(|r| CoverFail {
            code: r.code,
            why: format!("ปกขึ้นชั้นแล้ว แต่จดทะเบียนปกไม่ได้ {why}"),
        })
        .collect()
}

/// จับคู่ปกของทุกรหัส จดทะเบียนปกครั้งเดียว · คืนปกที่จับคู่แล้วกับหนังที่เปลี่ยน
fn link_codes(
    app: &AppHandle,
    codes: &[String],
    failed: &mut Vec<CoverFail>,
) -> Result<(Vec<CoverRec>, Vec<Movie>), String> {
    let movies: HashMap<String, Movie> = app
        .state::<Arc<LibraryStore>>()
        .movies
        .lock_peek()
        .iter()
        .map(|m| (m.id.clone(), m.clone()))
        .collect();
    let jobs = plan(&read_all(app), &movies, codes, failed);
    let flat: Vec<Pairing> = jobs.iter().flat_map(|j| j.1.iter().cloned()).collect();
    let total = flat.len();
    let step = |n: usize| {
        let _ = app.emit(
            "jav-save-step",
            serde_json::json!({ "n": n, "total": total }),
        );
    };
    let mut done: HashMap<String, Result<Movie, String>> =
        pair_many(app, &flat, &step)?.into_iter().collect();
    let (mut recs, mut changed) = (vec![], vec![]);
    for (mut rec, list) in jobs {
        let mut why = vec![];
        for p in &list {
            match done.remove(&p.id) {
                Some(Ok(m)) => changed.push(m),
                Some(Err(e)) => why.push(e),
                None => why.push("ไม่ได้ทำเรื่องนี้".into()),
            }
        }
        if !why.is_empty() {
            failed.push(CoverFail {
                code: rec.code,
                why: why.join(" · "),
            });
            continue;
        }
        if !rec.spine_done {
            (rec.spine, rec.spine_done) = (super::covers_spine::of(&rec), true);
        }
        recs.push(rec);
    }
    let kept = edit_all(app, |all| {
        for r in &mut recs {
            let row = all.entry(r.code.clone()).or_insert_with(|| r.clone());
            mark_linked(row, r);
            r.clone_from(row);
        }
        !recs.is_empty()
    });
    if let Err(why) = kept {
        failed.extend(unkept(&mut recs, &why));
    }
    Ok((recs, changed))
}

/// บันทึกข้อมูลหนังทุกเรื่อง แล้วจับคู่ปกของรหัสที่ส่งมา · จับคู่ปกพังทั้งชุด ข้อมูลหนังยังอยู่ ทุกรหัสกลับไปรอจับคู่พร้อมเหตุผล
#[tauri::command]
pub async fn jav_batch_save(
    app: AppHandle,
    metas: Vec<JavMeta>,
    codes: Vec<String>,
) -> Result<BatchSaved, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let metas = metas
            .into_iter()
            .map(|mut m| {
                m.asked.clear();
                m
            })
            .collect();
        let mut out = BatchSaved {
            saved: app.state::<Arc<JavMetaStore>>().upsert_many(metas)?,
            ..Default::default()
        };
        match link_codes(&app, &codes, &mut out.failed) {
            Ok((covers, movies)) => {
                out.covers = covers;
                // ทุกเรื่องขึ้นจอพร้อมกัน ชั้นวาดใหม่รอบเดียว
                let _ = app.emit("movies-updated", &movies);
            }
            Err(why) => {
                out.failed = codes
                    .iter()
                    .map(|c| CoverFail {
                        code: c.clone(),
                        why: why.clone(),
                    })
                    .collect();
            }
        }
        actlog::note(
            "บันทึกผลดึงหลายเรื่อง",
            &format!(
                "ข้อมูล {} เรื่อง จับคู่ปก {} เรื่อง ไม่สำเร็จ {}",
                out.saved.len(),
                out.covers.len(),
                out.failed
                    .iter()
                    .map(|f| format!("{} {}", f.code, f.why))
                    .collect::<Vec<_>>()
                    .join(" | ")
            ),
        );
        Ok(out)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
#[path = "covers_many_tests.rs"]
mod tests;
