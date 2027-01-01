//! ที่เก็บข้อมูลก้อนใหญ่ของคลังหนังผู้ใหญ่ ปก ข้อมูลแยกเว็บ แคชรูป ย้ายไปไดรฟ์อื่นได้ (BUGS ข้อ 1000 1000.1)
//! ที่อยู่ปกจดไว้ทั้งในคลังหนัง ค่าตั้ง คู่รอจับคู่ และสำเนาสำรอง จึงไม่แก้ที่อยู่เลยสักจุด ย้ายไฟล์จริงไปที่ใหม่
//! แล้ววางทางเชื่อมของ Windows (junction) ไว้ที่ตำแหน่งเดิมใน AppData · ที่อยู่เดิมทุกจุดใช้ต่อได้ ที่เก็บปัจจุบันอ่านจากทางเชื่อมเอง ไม่มีค่าตั้งให้เพี้ยน
//! ลำดับ คัดลอกครบ → เทียบเนื้อไฟล์ทุกไบต์ → สลับ → เก็บไฟล์ที่เพิ่งเปลี่ยนระหว่างย้าย → ลบของเดิม · ล้มก่อนสลับ ของเดิมไม่ถูกแตะ
//! 🔴 คุกกี้กับที่เก็บของหน้าต่างเว็บ (webview_profile) ไม่ย้าย WebView2 เปิดไฟล์ค้างอยู่ตลอด
//! ห้ามใช้ unsafe / unwrap / expect

use std::fs;
use std::io::Read;
use std::os::windows::process::CommandExt;
use std::path::{Component, Path, PathBuf, Prefix};
use std::process::Command;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

use super::home_left::{self, Part};
use crate::app::outfile::free_space;
use crate::app::tools::CREATE_NO_WINDOW;

/// โฟลเดอร์ที่ย้าย นับจาก AppData ของโปรแกรม · ที่ใหม่วางโครงเดียวกัน
pub(super) const PARTS: [&str; 10] = [
    "jav_covers",
    "jav_sites",
    "cache\\javmeta\\covers",
    "cache\\javmeta\\latest",
    "cache\\javmeta\\actresses",
    // ปกขนาดเต็มของทั้งสองคลัง (vencode/shelf/covers)
    "covers-full",
    // หน้าปกของฉากที่จำไว้ (scene/)
    "scene-covers",
    // ดัชนีบทพูดของทุกเรื่อง (scene/find)
    "scene-lines",
    // แผนที่ภาพของหน้าติดแท็ก (filmtag/map)
    "film-map",
    // โมเดลกับของที่ทำค้างของ AI แนะนำช่วง (filmtag/hint)
    "film-ai",
];
/// โฟลเดอร์ที่สร้างในที่ที่เลือก ไฟล์ของโปรแกรมไม่ปนกับของคนใช้
pub(super) const FOLDER: &str = "Medikammer";
/// เผื่อที่ว่างไว้นอกจากขนาดที่ย้าย
const SPARE: u64 = 200 * 1024 * 1024;

#[derive(Clone, Copy, PartialEq, Eq, Debug, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub(super) enum Phase {
    Copy,
    Check,
    Switch,
    Clean,
}
/// บอกความคืบหน้า ขั้นไหน ทำไปกี่ไบต์ จากกี่ไบต์
pub(super) type Tick<'a> = &'a dyn Fn(Phase, u64, u64);

/// ย้ายหนึ่งโฟลเดอร์ พร้อมรายชื่อไฟล์
struct Job {
    part: Part,
    files: Vec<(PathBuf, u64)>,
}

pub(super) fn why(what: &str, p: &Path, e: &std::io::Error) -> String {
    if crate::app::drives::is_disk_full(e) {
        return format!("ที่ว่างในไดรฟ์ปลายทางหมดระหว่างย้าย ({})", p.display());
    }
    format!("{what} {} ไม่ได้ {e}", p.display())
}

pub(super) fn same_path(a: &Path, b: &Path) -> bool {
    let key = |p: &Path| {
        p.to_string_lossy()
            .trim_start_matches(r"\\?\")
            .trim_end_matches('\\')
            .to_lowercase()
    };
    key(a) == key(b)
}

/// ไฟล์ทุกไฟล์ในโฟลเดอร์ เป็นที่อยู่นับจากโฟลเดอร์นั้น กับขนาด
pub(super) fn files_of(dir: &Path) -> Result<Vec<(PathBuf, u64)>, String> {
    let (mut out, mut wait) = (vec![], vec![PathBuf::new()]);
    while let Some(sub) = wait.pop() {
        let here = dir.join(&sub);
        for e in fs::read_dir(&here).map_err(|e| why("อ่านโฟลเดอร์", &here, &e))?
        {
            let e = e.map_err(|e| why("อ่านโฟลเดอร์", &here, &e))?;
            let (kind, rel) = (e.file_type(), sub.join(e.file_name()));
            let kind = kind.map_err(|e| why("อ่าน", &rel, &e))?;
            if kind.is_dir() {
                wait.push(rel);
            } else if kind.is_file() {
                let len = e.metadata().map_err(|e| why("อ่าน", &rel, &e))?.len();
                out.push((rel, len));
            }
        }
    }
    Ok(out)
}

/// ขนาดกับเวลาแก้ไขตรงกัน · Windows คัดลอกเวลาแก้ไขไปด้วย
pub(super) fn looks_same(a: &Path, b: &Path) -> bool {
    match (fs::metadata(a), fs::metadata(b)) {
        (Ok(x), Ok(y)) => x.len() == y.len() && x.modified().ok() == y.modified().ok(),
        _ => false,
    }
}

pub(super) fn same_bytes(a: &Path, b: &Path) -> std::io::Result<bool> {
    let (mut x, mut y) = (fs::File::open(a)?, fs::File::open(b)?);
    if x.metadata()?.len() != y.metadata()?.len() {
        return Ok(false);
    }
    let (mut p, mut q) = (vec![0u8; 256 * 1024], vec![0u8; 256 * 1024]);
    loop {
        let n = x.read(&mut p)?;
        if n == 0 {
            return Ok(true);
        }
        let (Some(got), Some(want)) = (q.get_mut(..n), p.get(..n)) else {
            return Ok(false);
        };
        y.read_exact(got)?;
        if got != want {
            return Ok(false);
        }
    }
}

pub(super) fn copy_one(from: &Path, to: &Path) -> Result<(), String> {
    if let Some(d) = to.parent() {
        fs::create_dir_all(d).map_err(|e| why("สร้างโฟลเดอร์", d, &e))?;
    }
    fs::copy(from, to)
        .map(|_| ())
        .map_err(|e| why("คัดลอก", from, &e))
}

/// เทียบทุกไบต์ ไม่ดูเวลาแก้ไข ไดรฟ์ exFAT กับ FAT32 จดเวลาหยาบกว่า ไฟล์เดียวกันได้เวลาไม่ตรง (BUGS ข้อ 1526)
/// ไม่ตรงเพราะต้นทางเพิ่งถูกแก้ คัดลอกใหม่แล้วต้องตรง
pub(super) fn check_copy(from: &Path, to: &Path) -> Result<(), String> {
    let same = || same_bytes(from, to).map_err(|e| why("ตรวจ", to, &e));
    if to.exists() && same()? {
        return Ok(());
    }
    copy_one(from, to)?;
    if same()? {
        return Ok(());
    }
    Err(format!("คัดลอก {} แล้วเนื้อไฟล์ไม่ตรงกัน", to.display()))
}

/// วางทางเชื่อมที่ link ชี้ไป to · ใช้ mklink ของ Windows ไม่ต้องเป็นผู้ดูแลเครื่อง
pub(super) fn make_junction(link: &Path, to: &Path) -> Result<(), String> {
    let out = Command::new("cmd")
        .raw_arg(format!(
            "/D /C mklink /J \"{}\" \"{}\"",
            link.display(),
            to.display()
        ))
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .map_err(|e| why("สร้างทางเชื่อม", link, &e))?;
    if out.status.success() && fs::read_link(link).is_ok_and(|t| same_path(&t, to)) {
        return Ok(());
    }
    Err(format!(
        "สร้างทางเชื่อม {} ไป {} ไม่ได้",
        link.display(),
        to.display()
    ))
}

/// เปลี่ยนชื่อโฟลเดอร์ · หน้าจอกำลังอ่านรูปอยู่ Windows ไม่ให้เปลี่ยน รอแล้วลองใหม่ไม่เกินสามวินาที
pub(super) fn rename_wait(a: &Path, b: &Path) -> Result<(), String> {
    let mut tries = 0;
    loop {
        match fs::rename(a, b) {
            Ok(()) => return Ok(()),
            Err(e) if tries >= 30 => return Err(why("มีไฟล์เปิดค้างอยู่ ย้าย", a, &e)),
            Err(_) => tries += 1,
        }
        std::thread::sleep(Duration::from_millis(100));
    }
}

pub(super) fn beside(p: &Path, tail: &str) -> PathBuf {
    let mut name = p.file_name().unwrap_or_default().to_os_string();
    name.push(tail);
    p.with_file_name(name)
}

/// ที่ใหม่จากโฟลเดอร์ที่เลือก · เลือกโฟลเดอร์ชื่อ Medikammer เองก็ใช้ตัวนั้น
pub(super) fn root_for(picked: &Path, local: &Path) -> Result<PathBuf, String> {
    let disk = matches!(picked.components().next(), Some(Component::Prefix(p)) if matches!(p.kind(), Prefix::Disk(_)));
    if !disk || !picked.is_absolute() {
        return Err("เลือกโฟลเดอร์ในไดรฟ์ของเครื่องนี้ ที่เก็บบนเครือข่ายใช้ไม่ได้".into());
    }
    if picked.to_string_lossy().contains(['%', '"']) {
        return Err("ชื่อโฟลเดอร์มีเครื่องหมาย % ใช้เป็นที่เก็บไม่ได้".into());
    }
    let root = if picked
        .file_name()
        .is_some_and(|n| n.eq_ignore_ascii_case(FOLDER))
    {
        picked.to_path_buf()
    } else {
        picked.join(FOLDER)
    };
    let low = |p: &Path| p.to_string_lossy().to_lowercase();
    if Path::new(&low(&root)).starts_with(low(local)) {
        return Err("โฟลเดอร์นี้อยู่ในที่เก็บเดิมของโปรแกรม เลือกที่อื่น".into());
    }
    Ok(root)
}

/// ที่เก็บตอนนี้ · None คือที่ตั้งต้นใน AppData
pub(super) fn root_now(local: &Path) -> Option<PathBuf> {
    PARTS.iter().find_map(|part| {
        let mut p = fs::read_link(local.join(part)).ok()?;
        for _ in Path::new(part).components() {
            p.pop();
        }
        Some(p)
    })
}

/// เก็บงานย้ายที่ค้างจากไฟดับก่อน · แล้วโฟลเดอร์ที่เพิ่มมาทีหลัง ตามไปอยู่ที่เดียวกับข้อมูลที่ย้ายไว้แล้ว · มีโฟลเดอร์อยู่แล้วไม่แตะ กดย้ายที่เก็บแล้วค่อยตามไป
pub(super) fn settle(local: &Path) -> Result<(), String> {
    home_left::finish(local)?;
    let Some(root) = root_now(local) else {
        return Ok(());
    };
    for part in PARTS {
        let (link, to) = (local.join(part), root.join(part));
        if fs::symlink_metadata(&link).is_err() {
            // โฟลเดอร์แม่ของ link อาจยังไม่มี เช่น เพิ่งล้างแคช ทางเชื่อมสร้างโฟลเดอร์แม่ให้เองไม่ได้
            for dir in [Some(to.as_path()), link.parent()].into_iter().flatten() {
                fs::create_dir_all(dir).map_err(|e| why("สร้างโฟลเดอร์", dir, &e))?;
            }
            make_junction(&link, &to)?;
        }
    }
    Ok(())
}

/// จำนวนไฟล์กับขนาดรวม · missing คือไดรฟ์ที่เก็บไม่ได้ต่ออยู่
pub(super) fn count(local: &Path) -> (usize, u64, bool) {
    let (mut files, mut bytes, mut missing) = (0, 0, false);
    for link in PARTS.iter().map(|p| local.join(p)) {
        if fs::read_link(&link).is_ok() && !link.is_dir() {
            missing = true;
        }
        for (_, len) in files_of(&link).unwrap_or_default() {
            files += 1;
            bytes += len;
        }
    }
    (files, bytes, missing)
}

/// วางแผนว่าย้ายอะไรไปไหน · ที่ใหม่ต้องยังไม่มีข้อมูล ไม่ปนกับของเดิมที่นั่น
fn plan(local: &Path, root: Option<&Path>) -> Result<Vec<Job>, String> {
    let mut jobs = vec![];
    for part in PARTS {
        let link = local.join(part);
        let outside = fs::read_link(&link).ok();
        let to = match (root, &outside) {
            (Some(r), Some(now)) if same_path(&r.join(part), now) => continue,
            (Some(r), _) => r.join(part),
            (None, None) => continue,
            (None, Some(_)) => {
                let t = beside(&link, ".moving");
                // ค้างจากรอบที่ไฟดับกลางทาง เป็นสำเนาของเราเอง ตัวจริงยังอยู่ที่เดิม
                if t.exists() {
                    fs::remove_dir_all(&t).map_err(|e| why("ลบ", &t, &e))?;
                }
                t
            }
        };
        if outside.is_none() {
            fs::create_dir_all(&link).map_err(|e| why("สร้างโฟลเดอร์", &link, &e))?;
        }
        let from = outside.unwrap_or_else(|| link.clone());
        if fs::read_dir(&to).is_ok_and(|mut d| d.next().is_some()) {
            return Err(format!("{} มีข้อมูลอยู่แล้ว เลือกโฟลเดอร์อื่น", to.display()));
        }
        let files = files_of(&from)?;
        let part = Part { link, from, to };
        jobs.push(Job { part, files });
    }
    Ok(jobs)
}

/// คัดลอกแล้วเทียบทุกไบต์ · ของเดิมยังใช้งานอยู่ตามปกติ
fn copy_all(jobs: &[Job], tick: Tick, stop: &AtomicBool) -> Result<(), String> {
    let total: u64 = jobs.iter().flat_map(|j| &j.files).map(|f| f.1).sum();
    for phase in [Phase::Copy, Phase::Check] {
        let mut done = 0;
        for j in jobs {
            let Part { from, to, .. } = &j.part;
            fs::create_dir_all(to).map_err(|e| why("สร้างโฟลเดอร์", to, &e))?;
            for (rel, len) in &j.files {
                if stop.load(Ordering::SeqCst) {
                    return Err("ยกเลิกแล้ว ข้อมูลยังอยู่ที่เดิมครบ".into());
                }
                let (a, b) = (from.join(rel), to.join(rel));
                // ไฟล์ถูกลบระหว่างย้าย เช่นกดล้างแคช ข้ามได้ ขั้นเก็บตกดูจากของจริงอีกรอบ
                if a.exists() {
                    match phase {
                        Phase::Copy => copy_one(&a, &b)?,
                        _ => check_copy(&a, &b)?,
                    }
                }
                done += len;
                tick(phase, done, total);
            }
        }
    }
    Ok(())
}

/// เปลี่ยนตำแหน่งเดิมให้ชี้ที่ใหม่ · คืนโฟลเดอร์เดิมที่รอลบ · ล้มแล้วคืนสภาพเดิมของโฟลเดอร์นี้
fn swap(p: &Part, home: bool) -> Result<PathBuf, String> {
    let old = p.old();
    if same_path(&p.link, &p.from) {
        rename_wait(&p.link, &old)?;
    } else {
        fs::remove_dir(&p.link).map_err(|e| why("ถอดทางเชื่อม", &p.link, &e))?;
    }
    take_place(&p.link, &p.to, home).map_err(|e| match home_left::back(p) {
        Ok(()) => e,
        Err(b) => format!(
            "{e} และคืนที่เดิมไม่ได้ {b} ข้อมูลอยู่ที่ {} เปิดโปรแกรมครั้งหน้าจะคืนให้อีกครั้ง",
            old.display()
        ),
    })?;
    Ok(old)
}

/// วางที่ใหม่ลงตำแหน่ง link · เปิดดูปกพอดีจังหวะนี้มีโฟลเดอร์ว่างโผล่มาขวาง เก็บออกแล้วลองใหม่ (BUGS ข้อ 1526)
fn take_place(link: &Path, to: &Path, home: bool) -> Result<(), String> {
    let mut tries = 0;
    loop {
        let put = home_left::clear_way(link, to).and_then(|()| {
            if home {
                rename_wait(to, link)
            } else {
                make_junction(link, to)
            }
        });
        tries += 1;
        if put.is_ok() || tries >= 5 {
            return put;
        }
    }
}

/// ที่ใหม่มีครบทุกชื่อ · ดูอย่างเดียว ห้ามคัดลอก ตอนนี้งานอื่นเขียนลงที่ใหม่ได้แล้ว ของที่ไม่ตรงคือของที่ใหม่กว่า (BUGS ข้อ 1526)
pub(super) fn all_there(old: &Path, link: &Path) -> bool {
    files_of(old).is_ok_and(|all| all.iter().all(|(rel, _)| link.join(rel).is_file()))
}

/// ลบโฟลเดอร์ว่างที่เหลือไล่ขึ้นไปจนถึงโฟลเดอร์ Medikammer · มีไฟล์อื่นอยู่ลบไม่ได้เอง
pub(super) fn drop_empty(old: &Path, part_depth: usize) {
    for d in old.ancestors().skip(1).take(part_depth) {
        if fs::remove_dir(d).is_err() {
            return;
        }
    }
}

/// ย้ายทุกโฟลเดอร์ไป root (None คือกลับ AppData) · hold ถือล็อกของทะเบียนระหว่างสลับ · คืนข้อความเตือนถ้าลบของเดิมไม่หมด
pub(super) fn move_to<G>(
    local: &Path,
    root: Option<&Path>,
    hold: impl FnOnce() -> G,
    tick: Tick,
    stop: &AtomicBool,
) -> Result<Option<String>, String> {
    home_left::finish(local).map_err(|e| format!("รอบก่อนยังย้ายค้างอยู่ {e}"))?;
    let jobs = plan(local, root)?;
    if jobs.is_empty() {
        return Err("ข้อมูลอยู่ที่นี่อยู่แล้ว".into());
    }
    let total: u64 = jobs.iter().flat_map(|j| &j.files).map(|f| f.1).sum();
    let dest = root.unwrap_or(local);
    let there = dest.ancestors().find(|p| p.is_dir()).unwrap_or(dest);
    let free = free_space(there);
    if free < total.saturating_add(SPARE) {
        return Err(format!(
            "ที่ว่างไม่พอ ต้องใช้ {} MB ว่างอยู่ {} MB",
            total.saturating_add(SPARE) >> 20,
            free >> 20
        ));
    }
    let parts: Vec<Part> = jobs.iter().map(|j| j.part.clone()).collect();
    home_left::note(local, &parts)?;
    let moved = copy_all(&jobs, tick, stop).and_then(|()| {
        let _held = hold();
        switch_all(&parts, root.is_none(), tick)
    });
    if moved.is_ok() {
        tick(Phase::Clean, 0, 1);
    }
    // สลับแล้วลบของเดิม ยังไม่สลับลบสำเนา ทางเดียวกับตอนเปิดโปรแกรมหลังไฟดับ
    let left = home_left::finish(local).err();
    match (moved, left) {
        (Ok(()), left) => Ok(left.map(|l| format!("ลบของเดิมไม่หมด {l}"))),
        (Err(e), None) => Err(e),
        (Err(e), Some(l)) => Err(format!("{e} · {l}")),
    }
}

/// สลับทุกโฟลเดอร์ แล้วเก็บไฟล์ที่เพิ่มหรือเปลี่ยนระหว่างคัดลอก
fn switch_all(parts: &[Part], home: bool, tick: Tick) -> Result<(), String> {
    for (i, p) in parts.iter().enumerate() {
        tick(Phase::Switch, i as u64, parts.len() as u64);
        let old = swap(p, home)?;
        home_left::catch_up(&old, &p.link)
            .map_err(|e| format!("{e} ไฟล์ที่ยังไม่ได้ย้ายอยู่ที่ {}", old.display()))?;
    }
    Ok(())
}

#[cfg(test)]
#[path = "home_tests.rs"]
mod tests;
