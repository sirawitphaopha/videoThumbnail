//! รูปนักแสดงลงโฟลเดอร์ .actors ข้างไฟล์หนัง แบบ Javinizer กับ Kodi (BUGS ข้อ 471.2 พี่กันสั่ง "เอาด้วย")
//! ชื่อไฟล์คือชื่อใน `<actor><name>` ของ .nfo เปลี่ยนช่องว่างเป็นขีดล่าง ต่อ .jpg (Javinizer เขียนแบบนี้ Kodi กับ Jellyfin หาตามชื่อนี้)
//! โหลดหลังส่งออก .nfo บนเธรดแยก ไม่ให้ปุ่มส่งออกรอ · ไม่ทับรูปที่มีอยู่แล้ว (ผู้ใช้อาจเปลี่ยนรูปเอง) · ตรวจสวิตช์ออกเน็ตกับค่าตั้งทุกครั้ง

use std::collections::BTreeSet;
use std::fmt::Write as _;
use std::path::{Path, PathBuf};
use std::sync::OnceLock;
use std::sync::mpsc::{Sender, channel};

use tauri::{AppHandle, Manager};

use super::JavMeta;
use crate::app::actlog;
use crate::app::lock::LockExt;
use crate::app::store::SettingsStore;

/// ชื่อโฟลเดอร์ตามแบบของ Kodi (มีจุดนำหน้า)
pub const DIR: &str = ".actors";

/// ชื่อไฟล์รูปของนักแสดงชื่อนี้ · ช่องว่างทุกแบบกลายเป็นขีดล่างตัวเดียว ตัดตัวที่ Windows ห้ามใช้ในชื่อไฟล์ ตัดจุดกับช่องว่างท้ายชื่อ · ไม่เหลืออะไรคืน None
pub fn file_name(name: &str) -> Option<String> {
    let mut out = String::new();
    let mut gap = false;
    for ch in name.trim().chars() {
        if ch.is_whitespace() {
            gap = true;
            continue;
        }
        if ch.is_control() || matches!(ch, '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*') {
            continue;
        }
        if gap && !out.is_empty() {
            out.push('_');
        }
        gap = false;
        out.push(ch);
    }
    let out = out.trim_end_matches(['.', '_']).to_string();
    if out.is_empty() {
        None
    } else {
        Some(format!("{out}.jpg"))
    }
}

/// รูปที่ต้องโหลดของเรื่องนี้ (ลิงก์ ที่เก็บ) · เฉพาะนักแสดงที่มีลิงก์ http หรือ https · ข้ามไฟล์ที่มีอยู่แล้ว · ชื่อซ้ำเอาคนแรก
pub fn plan(meta: &JavMeta, movie_path: &Path) -> Vec<(String, PathBuf)> {
    let Some(dir) = movie_path.parent() else {
        return vec![];
    };
    let dir = dir.join(DIR);
    let mut seen = BTreeSet::new();
    let mut out = vec![];
    for a in &meta.actresses {
        let url = a.thumb.trim();
        if !(url.starts_with("http://") || url.starts_with("https://")) {
            continue;
        }
        // รูปชั่วคราว Now Printing ไม่เก็บ เก็บไว้แล้วครั้งหน้าไม่โหลดรูปจริง (Gemini ชี้ BUGS ข้อ 539)
        let low = url.to_ascii_lowercase();
        if low.contains("nowprinting") || low.contains("now_printing") {
            continue;
        }
        let Some(f) = file_name(super::nfo::nfo_name(a)) else {
            continue;
        };
        if !seen.insert(f.to_lowercase()) {
            continue;
        }
        let dest = dir.join(&f);
        if has_photo(&dest) {
            continue;
        }
        out.push((url.to_string(), dest));
    }
    out
}

/// มีรูปอยู่แล้ว ไม่โหลดทับ · ไฟล์ว่างหรือหน้าเว็บที่รุ่นก่อนบันทึกเป็น .jpg ไม่นับ โหลดใหม่ (BUGS ข้อ 1526)
fn has_photo(p: &Path) -> bool {
    use std::io::Read;
    let mut head = Vec::new();
    match std::fs::File::open(p).map(|f| f.take(64).read_to_end(&mut head)) {
        Ok(Ok(_)) => {
            let text = head.strip_prefix(b"\xef\xbb\xbf").unwrap_or(&head);
            !head.is_empty() && !text.trim_ascii_start().starts_with(b"<")
        }
        // เปิดไม่ได้แต่มีไฟล์ เป็นของคนใช้ ไม่แตะ
        _ => p.exists(),
    }
}

/// งานโหลดรูปของหนึ่งเรื่อง
struct Job {
    code: String,
    dir: String,
    proxy: String,
    items: Vec<(String, PathBuf)>,
}

/// คิวโหลดรูปเธรดเดียวทั้งโปรแกรม · เดิมเปิดเธรดใหม่ทุกเรื่อง ส่งออกหลายเรื่องพร้อมกันยิงเน็ตพร้อมกัน นักแสดงคนเดียวกันโหลดซ้ำเขียนทับกัน (Gemini ชี้ BUGS ข้อ 539)
fn queue() -> Option<&'static Sender<Job>> {
    static TX: OnceLock<Option<Sender<Job>>> = OnceLock::new();
    TX.get_or_init(|| {
        let (tx, rx) = channel::<Job>();
        std::thread::Builder::new()
            .name("actors-thumbs".into())
            .spawn(move || {
                for job in rx {
                    run(&job);
                }
            })
            .ok()
            .map(|_| tx)
    })
    .as_ref()
}

/// หน้าที่มาของรูป (ต้นทางของลิงก์รูปนั้นเอง) · เว็บที่กันการดึงรูปไปใช้ที่อื่น (JavBus) ต้องมีหน้าที่มา
pub(crate) fn referer_of(url: &str) -> Option<String> {
    let (scheme, rest) = url.split_once("://")?;
    let host = rest.split('/').next().filter(|h| !h.is_empty())?;
    Some(format!("{scheme}://{host}/"))
}

fn run(job: &Job) {
    if let Some(dir) = job.items.first().and_then(|(_, p)| p.parent()) {
        super::fetch_net::sweep_partials(dir);
    }
    let (mut ok, mut bad, mut skip) = (0usize, vec![], 0usize);
    for (url, dest) in &job.items {
        // เรื่องก่อนหน้าในคิวโหลดคนเดียวกันไปแล้ว ไม่โหลดซ้ำ
        if has_photo(dest) {
            skip += 1;
            continue;
        }
        match super::covers_url::fetch_image(url, dest, &job.proxy, false) {
            Ok(Some(_)) => ok += 1,
            Ok(None) => skip += 1,
            Err(e) => bad.push(format!(
                "{} {e}",
                dest.file_name()
                    .map(|f| f.to_string_lossy().to_string())
                    .unwrap_or_default()
            )),
        }
    }
    let mut line = format!(
        "{} ได้ {ok} จาก {} รูป → {}",
        job.code,
        job.items.len(),
        job.dir
    );
    if skip > 0 {
        let _ = write!(line, " มีอยู่แล้ว {skip}");
    }
    if !bad.is_empty() {
        let _ = write!(line, " ไม่ได้ {}", bad.join(", "));
    }
    actlog::note("โหลดรูปนักแสดงลง .actors", &line);
}

/// โหลดรูปนักแสดงของเรื่องนี้ผ่านคิวเบื้องหลัง · ปิดค่าตั้งหรือปิดออกเน็ตไม่โหลด
pub fn spawn(app: &AppHandle, meta: JavMeta, movie_path: &Path) {
    let (on, online, proxy) = {
        let s = app.state::<SettingsStore>();
        let g = s.current.lock_or_recover();
        (
            g.jav_actor_thumbs,
            g.jav_online_enabled,
            g.jav_proxy.clone(),
        )
    };
    if !on || !online {
        return;
    }
    let items = plan(&meta, movie_path);
    if items.is_empty() {
        return;
    }
    let dir = movie_path
        .parent()
        .map(|d| d.join(DIR).display().to_string())
        .unwrap_or_default();
    if let Some(tx) = queue() {
        let _ = tx.send(Job {
            code: meta.code,
            dir,
            proxy,
            items,
        });
    }
}

#[cfg(test)]
#[path = "actors_tests.rs"]
mod actors_tests;
