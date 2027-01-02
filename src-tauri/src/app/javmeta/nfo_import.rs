//! นำเข้า .nfo ข้างไฟล์หนังลงคลัง ทีละเรื่องกับทั้งคลัง · เติมเฉพาะช่องที่ว่าง ไม่ทับของที่มีอยู่ (BUGS ข้อ 1518)
//! เดิมแทนทั้งเรื่องด้วยของในไฟล์ ซึ่งมีช่องน้อยกว่าคลัง ที่แก้เองกับที่ดึงมาครบแล้วหายโดยไม่ถาม
//! อยากได้ค่าจากไฟล์ทั้งเรื่อง ลบข้อมูลของเรื่องนั้นก่อนแล้วค่อยนำเข้า

use std::collections::BTreeMap;
use std::fs;
use std::path::Path;
use std::sync::Arc;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager, State};

use super::{JavMeta, JavMetaStore, nfo};
use crate::app::actlog;
use crate::media::javcode::{Confidence, parse_code};

/// ผลของเรื่องเดียว · filled จำนวนช่องที่เติม · fresh เรื่องที่ยังไม่เคยมีข้อมูล
#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct NfoImport {
    pub meta: JavMeta,
    pub filled: usize,
    pub fresh: bool,
}

/// หนังหนึ่งเรื่องที่จะหา .nfo ข้างไฟล์
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NfoAsk {
    pub movie_id: String,
    pub path: String,
}

/// ผลทั้งคลัง · metas เฉพาะเรื่องที่เปลี่ยน ที่เหลือเป็นจำนวนเรื่อง
#[derive(Serialize, Default, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct NfoAll {
    pub metas: Vec<JavMeta>,
    pub fresh: usize,
    pub filled: usize,
    /// มี .nfo แต่ข้อมูลในคลังครบอยู่แล้ว
    pub same: usize,
    /// อ่านไม่ได้ หรือเป็นไฟล์ของรหัสอื่น ชื่อไฟล์กับเหตุผล
    pub bad: Vec<String>,
}

/// อ่าน .nfo ข้างหนัง · ไม่มีไฟล์ได้ None
fn read(movie_id: &str, movie_path: &str) -> Result<Option<JavMeta>, String> {
    if movie_path.trim().is_empty() {
        return Err("ไม่มีที่อยู่ไฟล์หนัง".into());
    }
    let file = nfo::nfo_path_for(Path::new(movie_path));
    if !file.is_file() {
        return Ok(None);
    }
    let text =
        fs::read_to_string(&file).map_err(|e| format!("อ่านไฟล์ {} ไม่ได้ {e}", file.display()))?;
    let mut meta = nfo::parse_nfo(&text, movie_id)?;
    if meta.code.is_empty() {
        meta.code = parse_code(movie_path).code;
    }
    Ok(Some(meta))
}

/// รหัสเดียวกันไหม ไม่สนตัวพิมพ์ ขีด ช่องว่าง
fn same_code(a: &str, b: &str) -> bool {
    let bare = |s: &str| -> String {
        s.chars()
            .filter(|c| !c.is_whitespace() && *c != '-')
            .flat_map(char::to_uppercase)
            .collect()
    };
    bare(a) == bare(b)
}

/// เติมช่องที่ว่างของเรื่องเดิมด้วยของใน .nfo · คืนจำนวนช่องที่เติม
fn fill(cur: &mut JavMeta, new: JavMeta) -> usize {
    let mut n = 0;
    for (slot, value) in [
        (&mut cur.code, new.code),
        (&mut cur.title_orig, new.title_orig),
        (&mut cur.title_en, new.title_en),
        (&mut cur.release_date, new.release_date),
        (&mut cur.studio, new.studio),
        (&mut cur.label, new.label),
        (&mut cur.series, new.series),
        (&mut cur.director, new.director),
        (&mut cur.cover_url, new.cover_url),
        (&mut cur.plot, new.plot),
        (&mut cur.runtime, new.runtime),
        (&mut cur.rating, new.rating),
    ] {
        if slot.trim().is_empty() && !value.trim().is_empty() {
            *slot = value;
            n += 1;
        }
    }
    if cur.actresses.is_empty() && !new.actresses.is_empty() {
        cur.actresses = new.actresses;
        n += 1;
    }
    if cur.tags.is_empty() && !new.tags.is_empty() {
        cur.tags = new.tags;
        n += 1;
    }
    if n > 0 {
        // ว่างไว้ ตัวบันทึกใส่เวลาตอนนี้ให้
        cur.updated_at.clear();
    }
    n
}

/// รวมของในไฟล์กับของในคลัง ยังไม่บันทึก · named รหัสในชื่อไฟล์หนัง ใช้ตรวจเมื่อคลังยังไม่มีรหัส
fn plan(cur: Option<&JavMeta>, new: JavMeta, named: &str) -> Result<NfoImport, String> {
    let have = cur.map_or("", |m| m.code.as_str());
    let code = if have.is_empty() { named } else { have };
    if !code.is_empty() && !new.code.is_empty() && !same_code(code, &new.code) {
        return Err(format!("ไฟล์ .nfo เป็นของ {} แต่เรื่องนี้คือ {code}", new.code));
    }
    let Some(mut meta) = cur.cloned() else {
        return Ok(NfoImport {
            meta: new,
            filled: 0,
            fresh: true,
        });
    };
    let filled = fill(&mut meta, new);
    Ok(NfoImport {
        meta,
        filled,
        fresh: false,
    })
}

/// อ่านไฟล์ .nfo ข้างไฟล์หนัง (ออฟไลน์ 100%) เติมช่องที่ว่างแล้วบันทึกลงคลัง · ไม่มีอะไรให้เติม ไม่เขียน
#[tauri::command(async)]
pub fn jav_nfo_import(
    store: State<'_, Arc<JavMetaStore>>,
    movie_id: &str,
    movie_path: &str,
) -> Result<Option<NfoImport>, String> {
    let Some(new) = read(movie_id, movie_path)? else {
        return Ok(None);
    };
    let mut planned = Err(String::new());
    let saved = store.edit_many(|all| {
        planned = plan(all.get(movie_id), new, &name_code(movie_path));
        let new = planned
            .as_ref()
            .ok()
            .filter(|got| got.fresh || got.filled > 0);
        new.map(|got| got.meta.clone()).into_iter().collect()
    })?;
    let mut got = planned?;
    if let Some(meta) = saved.into_iter().next() {
        got.meta = meta;
        actlog::note(
            "นำเข้า .nfo",
            &format!("{} เติม {} ช่อง ← {movie_path}", got.meta.code, got.filled),
        );
    }
    Ok(Some(got))
}

/// รหัสที่ชื่อไฟล์หนังบอกชัด
fn name_code(path: &str) -> String {
    let parsed = parse_code(path);
    if parsed.confidence == Confidence::Exact {
        parsed.code
    } else {
        String::new()
    }
}

/// นำเข้าหลายเรื่อง เขียนคลังครั้งเดียว · เรื่องที่อ่านไม่ได้ข้ามไปและบอกเหตุผล
/// อ่านไฟล์ครบทุกเรื่องก่อน แล้วเติมจากแถวที่อยู่ในคลังตอนเขียน ที่แก้เองระหว่างอ่านไม่ถูกทับ
fn import_all(store: &JavMetaStore, asks: &[NfoAsk]) -> Result<NfoAll, String> {
    let read: Vec<_> = asks
        .iter()
        .map(|a| (a, read(&a.movie_id, &a.path)))
        .collect();
    let mut out = NfoAll::default();
    let metas = store.edit_many(|all| {
        merge(&mut out, read, all);
        std::mem::take(&mut out.metas)
    })?;
    out.metas = metas;
    Ok(out)
}

type Read<'a> = (&'a NfoAsk, Result<Option<JavMeta>, String>);

fn merge(out: &mut NfoAll, read: Vec<Read>, all: &BTreeMap<String, JavMeta>) {
    for (ask, new) in read {
        let named = name_code(&ask.path);
        let got = new.and_then(|new| {
            new.map(|n| plan(all.get(&ask.movie_id), n, &named))
                .transpose()
        });
        match got {
            Ok(None) => {}
            Ok(Some(g)) if g.fresh => {
                out.fresh += 1;
                out.metas.push(g.meta);
            }
            Ok(Some(g)) if g.filled > 0 => {
                out.filled += 1;
                out.metas.push(g.meta);
            }
            Ok(Some(_)) => out.same += 1,
            Err(why) => {
                let name = Path::new(&ask.path)
                    .file_name()
                    .map_or_else(|| ask.path.clone(), |n| n.to_string_lossy().to_string());
                out.bad.push(format!("{name} {why}"));
            }
        }
    }
}

/// ปุ่มนำเข้า .nfo ทั้งหมด · อ่านไฟล์ข้างหนังทั้งคลังบนเธรดงาน หน้าจอไม่ค้าง
#[tauri::command]
pub async fn jav_nfo_import_all(app: AppHandle, movies: Vec<NfoAsk>) -> Result<NfoAll, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let store = app.state::<Arc<JavMetaStore>>();
        let out = import_all(&store, &movies)?;
        actlog::note(
            "นำเข้า .nfo ทั้งหมด",
            &format!(
                "เรื่องใหม่ {} เติมช่องว่าง {} ครบอยู่แล้ว {} อ่านไม่ได้ {}",
                out.fresh,
                out.filled,
                out.same,
                out.bad.len()
            ),
        );
        Ok(out)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
#[path = "nfo_import_tests.rs"]
mod tests;
