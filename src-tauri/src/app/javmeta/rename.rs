//! ระบบตั้งชื่อไฟล์หนังผู้ใหญ่ตามแพตเทิร์น (ROADMAP ข้อ 20 · แผน docs/PLAN-2026-12-11-ข้อมูลหนังผู้ใหญ่.md ขั้น 5)
//! ไม่เขียนทับไฟล์เดิม · ย้ายไฟล์ข้างเคียง (.srt .ass .nfo -poster.* -landscape.*) ตามชื่อใหม่ให้ด้วย · จดลง actlog

use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Arc;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, State};

use crate::app::actlog;
use crate::app::javmeta::{JavMeta, JavMetaStore};

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RenameTarget {
    pub movie_id: String,
    pub movie_path: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RenamePreview {
    pub movie_id: String,
    pub movie_path: String,
    pub old_name: String,
    pub new_stem: String,
    pub new_name: String,
    pub sidecars: Vec<String>,
    pub conflict: Option<String>,
    /// ตัดชื่อให้สั้นลงเพราะที่อยู่ไฟล์ทั้งเส้นยาวเกินขีดของ Windows
    pub trimmed: bool,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RenameApplyItem {
    pub movie_path: String,
    pub new_stem: String,
}

/// ตัดอักขระต้องห้ามของ Windows และจำกัดความยาวชื่อไฟล์ 150 ตัวอักษร (ใช้ตอนสร้างชื่อจากแพตเทิร์น)
pub fn sanitize_filename(raw: &str) -> String {
    cut_words(&clean_filename(raw), 150).trim_end_matches([' ', '.']).to_string()
}

/// ตัดข้อความไม่เกิน n ตัวอักษร ถ้าตัดกลางคำภาษาที่เว้นวรรค ถอยไปตัดตรงช่องว่างก่อนหน้า (ไม่ถอยเกินครึ่งหนึ่งของความยาว)
/// เดิมตัดตรงตัวที่ n ชื่อใหม่ได้ Yura Hana-720p กับ Natural Thi-720p (BUGS ข้อ 583.6 แคลร์ลองหน้าต่างตั้งชื่อตามรหัสบนโปรแกรมจริง) · ญี่ปุ่นไม่เว้นวรรค ตัดตรงตัวที่ n ได้
pub fn cut_words(s: &str, n: usize) -> String {
    let chars: Vec<char> = s.chars().collect();
    if chars.len() <= n { return s.to_string(); }
    if n == 0 { return String::new(); }
    let mid_word = chars[n] != ' ' && chars[n - 1] != ' ' && chars[n].is_ascii_alphanumeric() && chars[n - 1].is_ascii_alphanumeric();
    if mid_word
        && let Some(sp) = chars[..n].iter().rposition(|c| *c == ' ')
        && sp >= n / 2
    {
        return chars[..sp].iter().collect();
    }
    chars[..n].iter().collect()
}

/// ตัดอักขระต้องห้ามของ Windows อย่างเดียว ไม่จำกัดความยาว · ตอนกดเปลี่ยนชื่อจริงใช้ตัวนี้
/// เดิมตัด 150 ซ้ำตอนกดจริง ป้ายท้ายชื่อที่ต่อหลังตัดความยาว (-UC-1080p-cd2) หาย สองแผ่นชื่อชนกันทั้งที่หน้าตัวอย่างบอกไม่ชน (Gemini ชี้ BUGS ข้อ 525)
pub fn clean_filename(raw: &str) -> String {
    let mut out = String::with_capacity(raw.len());
    for ch in raw.chars() {
        if matches!(ch, '\\' | '/' | ':' | '*' | '?' | '"' | '<' | '>' | '|') || ch.is_control() {
            out.push(' ');
        } else {
            out.push(ch);
        }
    }
    let collapsed = out.split_whitespace().collect::<Vec<_>>().join(" ");
    collapsed.trim_matches([' ', '.']).to_string()
}

/// ที่อยู่ไฟล์ทั้งเส้นยาวได้ไม่เกินนี้ (ขีดของ Windows 260 เผื่อตัวท้ายไว้) (BUGS ข้อ 374.1 Claude chat เสนอ พี่กันสั่ง "ทำตามที่เสนอ")
pub const MAX_PATH_CHARS: usize = 250;

/// ตัดชื่อไฟล์ให้ที่อยู่ทั้งเส้น (โฟลเดอร์ ชื่อ และตัวท้ายที่ยาวที่สุด เช่น .th.srt) ไม่เกิน MAX_PATH_CHARS · คืน (ชื่อ, ตัดไหม)
pub fn fit_stem(dir: &Path, stem: &str, longest_tail: usize) -> (String, bool) {
    let dir_len = dir.to_string_lossy().chars().count() + 1;
    let room = MAX_PATH_CHARS.saturating_sub(dir_len + longest_tail);
    let n = stem.chars().count();
    if n <= room { return (stem.to_string(), false); }
    // ที่เหลือไม่ถึง 8 ตัวอักษร คืนชื่อว่าง หน้าตัวอย่างบอกว่าโฟลเดอร์ซ้อนลึกเกิน · เดิมบังคับ 8 ตัว ที่อยู่ยาวเกินที่ Windows รับ เปลี่ยนชื่อพังตอนกดจริง (Gemini ชี้ BUGS ข้อ 525)
    if room < 8 { return (String::new(), true); }
    let cut = cut_words(stem, room);
    (cut.trim_end_matches([' ', '.', '-', '_']).to_string(), true)
}

/// สร้างชื่อไฟล์ใหม่ (ไม่รวมนามสกุล) จากแพตเทิร์น เช่น "{code} [{actress}] {title}"
pub fn format_pattern(pattern: &str, m: &JavMeta, name_mode: &str) -> String {
    let acts: Vec<String> = m
        .actresses
        .iter()
        .take(3)
        .map(|a| match name_mode {
            "kanji" => if !a.kanji.is_empty() { a.kanji.clone() } else { a.name.clone() },
            _ => if !a.romaji.is_empty() { a.romaji.clone() } else { a.name.clone() },
        })
        .filter(|s| !s.is_empty())
        .collect();
    let act_str = if acts.is_empty() {
        String::new()
    } else if m.actresses.len() > 3 {
        format!("{}, …", acts.join(", "))
    } else {
        acts.join(", ")
    };
    let title = if !m.title_en.is_empty() { &m.title_en } else { &m.title_orig };
    let year: String = m.release_date.chars().take(4).collect();
    let rendered = pattern
        .replace("{code}", &m.code)
        .replace("{actress}", &act_str)
        .replace("{studio}", &m.studio)
        .replace("{title}", title)
        .replace("{year}", &year)
        .replace("[]", "")
        .replace("()", "");
    sanitize_filename(&rendered)
}

/// ป้ายความละเอียดจากขนาดภาพจริง (กว้าง สูง) · 2160p ขึ้นไปเขียน 4K แบบที่วงการใช้ (BUGS ข้อ 514.1)
pub fn res_tag(w: u64, h: u64) -> String {
    match crate::media::probe::res_label(w, h).as_str() {
        "2160p" => "-4K".into(),
        l => format!("-{l}"),
    }
}

/// กว้าง สูง จากช่องวิดีโอของคลัง ("1280 × 720 H.264 …")
pub fn size_of_video(video: &str) -> Option<(u64, u64)> {
    let mut it = video.split_whitespace();
    let w = it.next()?.parse().ok()?;
    // ตัวคูณแบบยูนิโค้ดที่ probe.rs เขียน หรือตัว x ธรรมดา
    if !matches!(it.next()?, "×" | "x" | "X") { return None; }
    let h = it.next()?.parse().ok()?;
    Some((w, h))
}

/// ป้ายฉบับกับเลขแผ่นจากชื่อไฟล์เดิม · (ป้ายฉบับ เช่น -UC -U -C -leak -RM -BD แล้วตามด้วยความละเอียดจริง, เลขแผ่น เช่น -cd2)
/// ตัวท้ายรหัสพวกนี้ไม่ใช่ส่วนของรหัส ตั้งชื่อใหม่แล้วต้องไม่หาย (AUDIT-2026-12-12 ข้อ 13)
/// ความละเอียดใช้จากไฟล์จริงเท่านั้น ชื่อบอก 4K แต่ไฟล์ 720 ใส่ -720p (BUGS ข้อ 514.1 พี่กันสั่ง "ระบบจะใส่ความละเอียดหลังชื่อจากความละเอียดจริง")
/// ป้ายทุกตัวอยู่หลังชื่อ (BUGS ข้อ 512) · -RM ฉบับลดโมเสก (512) · -BD ฉบับบลูเรย์ (514.2)
pub fn edition_parts(old_name: &str, real: Option<(u64, u64)>) -> (String, String) {
    let n = crate::media::javname::parse_name(old_name);
    let has = |t: &str| n.tags.iter().any(|x| x == t);
    let mut ed = String::new();
    match (has("uncensored"), has("chinese-sub")) {
        (true, true) => ed.push_str("-UC"),
        (true, false) => ed.push_str("-U"),
        (false, true) => ed.push_str("-C"),
        _ => {}
    }
    if has("leak") { ed.push_str("-leak"); }
    if has("reduced-mosaic") { ed.push_str("-RM"); }
    if has("bluray") { ed.push_str("-BD"); }
    if let Some((w, h)) = real { ed.push_str(&res_tag(w, h)); }
    let part = n.disc.map(|d| format!("-cd{d}")).unwrap_or_default();
    (ed, part)
}

/// แทน {edition} {part} ในแพตเทิร์นด้วยค่าจากชื่อไฟล์เดิม · แพตเทิร์นที่ไม่มีตัวแทน ต่อท้ายให้ (ป้ายอยู่หลังชื่อเสมอ)
/// คนเรียกต่อท้ายหลังตัดความยาว จะได้ไม่โดนตัดทิ้ง (หนังสองแผ่นชื่อใหม่ไม่ชนกัน)
pub fn split_tail(pattern: &str, old_name: &str, real: Option<(u64, u64)>) -> (String, String) {
    let (ed, part) = edition_parts(old_name, real);
    let mut tail = String::new();
    if !pattern.contains("{edition}") { tail.push_str(&ed); }
    if !pattern.contains("{part}") { tail.push_str(&part); }
    (pattern.replace("{edition}", &ed).replace("{part}", &part), tail)
}

/// คำท้ายชื่อไฟล์ข้างเคียงแบบ Jellyfin Kodi (ตามด้วยเลขได้ เช่น -fanart1)
const JELLYFIN_TAILS: [&str; 9] = ["poster", "fanart", "thumb", "landscape", "banner", "clearart", "clearlogo", "disc", "trailer"];

const SUB_EXTS: [&str; 7] = ["srt", "ass", "ssa", "sup", "idx", "sub", "vtt"];
const VIDEO_EXTS: [&str; 12] = ["mkv", "mp4", "m4v", "avi", "mov", "wmv", "ts", "m2ts", "webm", "flv", "mpg", "mpeg"];

/// ส่วนท้ายชื่อไฟล์ (ต่อจากชื่อหนัง) ที่นับเป็นไฟล์ข้างเคียง
/// .nfo · ซับ .srt .ass ฯลฯ มีส่วนภาษาหรือป้ายคั่นจุดข้างหน้าได้ เช่น .th.srt .Text1.th.srt .forced.en.ass · -poster.* -landscape.*
/// (BUGS ข้อ 365.3 · เดิมรับแค่ .srt ตรง ๆ ซับ .th.srt ที่โปรแกรมนี้ส่งออกเองไม่ถูกย้ายตอนเปลี่ยนชื่อ ลองแล้วตัวอย่างขึ้นแค่ .srt)
pub(crate) fn is_sidecar_tail(tail: &str) -> bool {
    let low = tail.to_lowercase();
    if low == ".nfo" {
        return true;
    }
    // ไฟล์ภาพกับตัวอย่างหนังแบบ Jellyfin Kodi -poster -fanart -thumb -landscape -banner -clearart -clearlogo -disc -trailer ตามด้วยเลขได้
    // เดิมรับแค่ -poster -landscape ไฟล์อื่นไม่ย้ายตามตอนตั้งชื่อใหม่ (AUDIT-2026-12-12 ข้อ 30 · BUGS ข้อ 450.3)
    if let Some(rest) = low.strip_prefix('-')
        && let Some((kind, ext)) = rest.split_once('.')
    {
        let base = kind.trim_end_matches(|c: char| c.is_ascii_digit());
        return JELLYFIN_TAILS.contains(&base) && !ext.is_empty() && !ext.contains('.') && ext.chars().all(|c| c.is_ascii_alphanumeric());
    }
    let Some(rest) = low.strip_prefix('.') else { return false };
    let parts: Vec<&str> = rest.split('.').collect();
    let Some((ext, mid)) = parts.split_last() else { return false };
    if !SUB_EXTS.contains(ext) {
        return false;
    }
    // ป้ายข้างหน้าสั้น ไม่มีช่องว่าง ไม่เกิน 3 ช่วง กันไปจับไฟล์ของหนังเรื่องอื่นที่ชื่อขึ้นต้นเหมือนกัน
    mid.len() <= 3 && mid.iter().all(|m| !m.is_empty() && m.len() <= 12 && m.chars().all(|c| c.is_alphanumeric() || c == '-' || c == '_'))
}

/// หาไฟล์ข้างเคียงที่ชื่อขึ้นต้นตรงกับ stem ของไฟล์หนัง (เช่น .srt .th.srt .ass .nfo -poster.jpg -landscape.jpg)
/// เทียบหัวชื่อแบบไม่สนตัวพิมพ์ทีละตัวอักษร (เดิมตัดด้วยความยาวไบต์หลังแปลงตัวเล็ก ชื่อที่ตัวเล็กยาวไม่เท่าเดิมอาจตัดผิดหรือพัง รายงานข้อ 8)
/// ซับของหนังอีกเรื่องที่ชื่อต่อจากเรื่องนี้ (มีไฟล์วิดีโอชื่อ stem + ป้าย อยู่ในโฟลเดอร์) ไม่นับ
fn find_sidecars(movie_path: &Path) -> Vec<(PathBuf, String)> {
    let Some(dir) = movie_path.parent() else { return vec![] };
    let Some(stem) = movie_path.file_stem().and_then(|s| s.to_str()) else { return vec![] };
    let stem_chars = stem.chars().count();
    let names: Vec<(PathBuf, String)> = fs::read_dir(dir)
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|e| {
            let p = e.path();
            let n = p.file_name().and_then(|s| s.to_str())?.to_string();
            p.is_file().then_some((p, n))
        })
        .collect();
    let videos: HashSet<String> = names
        .iter()
        .filter_map(|(p, _)| {
            let ext = p.extension()?.to_str()?.to_lowercase();
            let stem = p.file_stem()?.to_str()?.to_lowercase();
            VIDEO_EXTS.contains(&ext.as_str()).then_some(stem)
        })
        .collect();
    let mut out = Vec::new();
    for (p, fname) in names {
        if p == movie_path {
            continue;
        }
        let head: String = fname.chars().take(stem_chars).collect();
        if head.len() >= fname.len() || head.to_lowercase() != stem.to_lowercase() {
            continue;
        }
        let tail = &fname[head.len()..];
        if !is_sidecar_tail(tail) {
            continue;
        }
        // ".5.srt" ของหนัง "<stem>.5.mkv" เป็นของเรื่องนั้น ไม่ใช่ของเรื่องนี้
        let label = tail.rsplit_once('.').map(|(a, _)| a).unwrap_or("");
        if !label.is_empty() && !tail.starts_with('-') && videos.contains(&format!("{stem}{label}").to_lowercase()) {
            continue;
        }
        out.push((p, tail.to_string()));
    }
    out
}

#[tauri::command]
pub fn jav_rename_preview(
    store: State<'_, Arc<JavMetaStore>>,
    lib: State<'_, Arc<crate::app::library::LibraryStore>>,
    items: Vec<RenameTarget>,
    pattern: String,
    name_mode: String,
) -> Vec<RenamePreview> {
    let mut seen_targets: HashSet<String> = HashSet::new();
    // ล็อกคลังครั้งเดียวก่อนเข้าลูป (Gemini ชี้ BUGS ข้อ 525)
    let sizes: std::collections::HashMap<String, Option<(u64, u64)>> = {
        use crate::app::lock::LockExt;
        lib.movies.lock_or_recover().iter().map(|m| (m.id.clone(), m.video.as_deref().and_then(size_of_video))).collect()
    };
    let mut out = Vec::with_capacity(items.len());
    for it in items {
        let p = Path::new(&it.movie_path);
        let old_name = p.file_name().and_then(|s| s.to_str()).unwrap_or("").to_string();
        let ext = p.extension().and_then(|s| s.to_str()).unwrap_or("").to_string();
        let old_stem = p.file_stem().and_then(|s| s.to_str()).unwrap_or("").to_string();
        let Some(meta) = store.get(&it.movie_id) else {
            out.push(RenamePreview {
                movie_id: it.movie_id,
                movie_path: it.movie_path,
                old_name,
                new_stem: old_stem,
                new_name: String::new(),
                sidecars: vec![],
                conflict: Some("ยังไม่มีข้อมูลรหัสของเรื่องนี้".into()),
                trimmed: false,
            });
            continue;
        };
        let sidecars: Vec<String> = find_sidecars(p).into_iter().map(|(_, tail)| tail).collect();
        let longest = sidecars.iter().map(|t| t.chars().count()).chain([ext.chars().count() + 1]).max().unwrap_or(0);
        // ป้ายฉบับกับเลขแผ่นจากชื่อเดิม ต่อท้ายหลังตัดความยาว (AUDIT-2026-12-12 ข้อ 13)
        // ความละเอียดจริงจากที่คลังอ่านไว้ตอนสแกน (BUGS ข้อ 514.1)
        let real = sizes.get(&it.movie_id).copied().flatten();
        let (pat, tail) = split_tail(&pattern, &old_name, real);
        let tail_n = tail.chars().count();
        let (mut new_stem, trimmed) = match p.parent() {
            Some(dir) => fit_stem(dir, &format_pattern(&pat, &meta, &name_mode), longest + tail_n),
            None => (format_pattern(&pat, &meta, &name_mode), false),
        };
        if !new_stem.is_empty() { new_stem.push_str(&tail); }
        let new_name = if ext.is_empty() { new_stem.clone() } else { format!("{new_stem}.{ext}") };
        let mut conflict = None;
        if new_stem.is_empty() {
            conflict = Some(if trimmed { "โฟลเดอร์ซ้อนลึกเกิน ชื่อไฟล์ไม่พอที่ ย้ายไฟล์ไปโฟลเดอร์ที่สั้นกว่าก่อน".into() } else { "ชื่อใหม่ว่าง".into() });
        } else if new_stem.eq_ignore_ascii_case(&old_stem) {
            conflict = Some("ชื่อเหมือนเดิม".into());
        } else if let Some(dir) = p.parent() {
            let dst = dir.join(&new_name);
            let key = dst.to_string_lossy().to_lowercase();
            if dst.exists() {
                conflict = Some("มีไฟล์ชื่อนี้อยู่แล้ว".into());
            } else if !seen_targets.insert(key) {
                conflict = Some("ชื่อใหม่ซ้ำกับเรื่องอื่นในรายการ".into());
            }
        }
        out.push(RenamePreview {
            movie_id: it.movie_id,
            movie_path: it.movie_path,
            old_name,
            new_stem,
            new_name,
            sidecars,
            conflict,
            trimmed,
        });
    }
    out
}

/// เปลี่ยนชื่อเป็นชุด จดลงประวัติหลายชุดทันทีหลังเปลี่ยนแต่ละไฟล์สำเร็จ ไฟดับกลางชุดยังย้อนไฟล์ที่เปลี่ยนไปแล้วได้
/// (BUGS ข้อ 374.1 · AUDIT-2026-12-12 ข้อ 35 · ประวัติหลายชุดย้อนชุดไหนก็ได้ ข้อ 73 BUGS ข้อ 464.4 อยู่ rename_history.rs)
#[tauri::command]
pub fn jav_rename_apply(app: AppHandle, items: Vec<RenameApplyItem>) -> Result<usize, String> {
    let id = super::rename_history::begin(&app)?;
    let mut log: Vec<(String, String)> = vec![];
    let mut saved = 0usize;
    apply_all(items, &mut log, &mut |l| {
        super::rename_history::record(&app, &id, l.get(saved..).unwrap_or_default());
        saved = l.len();
    })
}

/// ย้อนทุกคู่จากท้ายมาหน้า · คืน (จำนวนที่คืนได้, คู่ที่ยังค้าง ตามลำดับเดิม)
pub(crate) fn undo_all(log: &[(String, String)], mv: &dyn Fn(&Path, &Path) -> Result<(), String>) -> (usize, Vec<(String, String)>) {
    let mut done = 0usize;
    let mut left = vec![];
    for (from, to) in log.iter().rev() {
        if Path::new(from).exists() || !Path::new(to).exists() || mv(Path::new(to), Path::new(from)).is_err() { left.push((from.clone(), to.clone())); continue; }
        done += 1;
    }
    left.reverse();
    (done, left)
}

/// ย้ายชื่อแบบไม่เขียนทับ · บน Windows ใช้ MoveFileExW ไม่ใส่ตัวเลือกทับ ปลายทางโผล่มาหลังเช็กก็ไม่ทับ
/// เดิมเช็กชื่อแล้วค่อย fs::rename มีจังหวะที่ Windows เขียนทับได้ (AUDIT-2026-12-12 ข้อ 36 · BUGS ข้อ 450.9)
pub(crate) fn move_safe(a: &Path, b: &Path) -> Result<(), String> {
    #[cfg(windows)]
    { crate::cover::rename::move_no_replace(a, b).map_err(|e| e.title) }
    #[cfg(not(windows))]
    { if b.exists() { return Err("มีไฟล์ปลายทางอยู่แล้ว".into()); } fs::rename(a, b).map_err(|e| e.to_string()) }
}

/// ตัวเขียนบันทึกเปลี่ยนชื่อ (ชื่อเดิม ชื่อใหม่) ลงไฟล์ · ตั้งชื่อชนิดให้ clippy type_complexity (BUGS ข้อ 500)
pub(crate) type SaveLog<'a> = &'a mut dyn FnMut(&[(String, String)]);

pub(crate) fn apply_all(items: Vec<RenameApplyItem>, log: &mut Vec<(String, String)>, save: SaveLog<'_>) -> Result<usize, String> {
    let mut done = 0usize;
    for it in items {
        let src = Path::new(&it.movie_path);
        if !src.is_file() {
            return Err(format!("หาไฟล์ไม่เจอ {}", it.movie_path));
        }
        let stem = clean_filename(&it.new_stem);
        if stem.is_empty() {
            return Err("ชื่อไฟล์ใหม่ว่าง".into());
        }
        let Some(dir) = src.parent() else { return Err("หาโฟลเดอร์ของไฟล์ไม่ได้".into()) };
        let ext = src.extension().and_then(|s| s.to_str()).unwrap_or("");
        let dst = dir.join(if ext.is_empty() { stem.clone() } else { format!("{stem}.{ext}") });
        if dst.exists() {
            return Err(format!("มีไฟล์ปลายทางอยู่แล้ว ไม่เขียนทับ: {}", dst.display()));
        }
        let sidecars = find_sidecars(src);
        move_safe(src, &dst).map_err(|e| format!("เปลี่ยนชื่อ {} ไม่ได้ {e}", src.display()))?;
        log.push((src.to_string_lossy().to_string(), dst.to_string_lossy().to_string()));
        for (sc_path, tail) in sidecars {
            let sc_dst = dir.join(format!("{stem}{tail}"));
            if !sc_dst.exists() && move_safe(&sc_path, &sc_dst).is_ok() {
                log.push((sc_path.to_string_lossy().to_string(), sc_dst.to_string_lossy().to_string()));
            }
        }
        save(log);
        actlog::note("ตั้งชื่อไฟล์ตามรหัส", &format!("{} → {}", src.display(), dst.display()));
        done += 1;
    }
    Ok(done)
}
