//! ฟอนต์ของซับ ASS (พี่กันสั่ง 8 พ.ย. 2569 "พวกซับ ass มันต้องฝังฟ้อนด้วยนี่นา ให้มีระบบนี้ด้วยนะ")
//! ซับ ASS บอกแค่ชื่อฟอนต์ ไม่มีตัวฟอนต์ · ถ้าเครื่องที่เปิดหนังไม่มีฟอนต์นั้น ตัวหนังสือเปลี่ยนหน้าตา ภาษาไทยอาจเป็นกล่อง
//! จึงหาไฟล์ฟอนต์ที่ซับใช้ แล้วให้งานรวมฝังไปกับไฟล์ MKV (ไฟล์แนบ) โปรแกรมเล่นที่ใช้ libass (mpv VLC MPC) โหลดจากในไฟล์เอง
//!
//! ① ชื่อฟอนต์ที่ซับใช้ อ่านจากช่อง Fontname ของทุกสไตล์ กับคำสั่ง \fn ในบรรทัดซับ (ตัด @ ของฟอนต์แนวตั้งออก)
//! ② หาไฟล์ฟอนต์ตามลำดับ โฟลเดอร์ข้างซับ (และโฟลเดอร์ย่อย fonts) → ฟอนต์ที่ลงเฉพาะผู้ใช้ → ฟอนต์ของ Windows
//!    เทียบกับชื่อที่อ่านจากในไฟล์ฟอนต์จริง (ตาราง name ชื่อครอบครัว ชื่อเต็ม ชื่อครอบครัวแบบพิมพ์) ไม่เดาจากชื่อไฟล์
//!    อ่านเฉพาะหัวไฟล์กับตาราง name ไม่อ่านทั้งไฟล์ (ฟอนต์จีนบางตัว 20 MB)

use std::fs::File;
use std::io::{Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};
use std::sync::OnceLock;

use serde::Serialize;

pub const FONT_EXT: [&str; 4] = ["ttf", "otf", "ttc", "otc"];

fn push_name(out: &mut Vec<String>, n: &str) {
    let n = n.trim().trim_start_matches('@').trim();
    if !n.is_empty() && !out.iter().any(|x| x.eq_ignore_ascii_case(n)) {
        out.push(n.to_string());
    }
}

/// ชื่อฟอนต์ทุกตัวที่ซับ ASS SSA ใช้ ตามลำดับที่เจอ ไม่ซ้ำ
#[cfg(test)] // ตัวรวมไฟล์เปลี่ยนไปใช้ตัวอ่านสไตล์ที่รู้ตัวหนาตัวเอียงตั้งแต่ 0.13.6 เหลือใช้แค่ในเทส (clippy dead_code · BUGS ข้อ 500)
pub fn ass_fonts(text: &str) -> Vec<String> {
    let mut out = vec![];
    let mut in_styles = false;
    let (mut idx, mut fields) = (1usize, 0usize);
    for line in text.lines() {
        let l = line.trim();
        if l.starts_with('[') {
            in_styles = l.to_ascii_lowercase().contains("styles");
            continue;
        }
        if in_styles {
            if let Some(f) = l.strip_prefix("Format:") {
                let cols: Vec<String> = f.split(',').map(|c| c.trim().to_ascii_lowercase()).collect();
                idx = cols.iter().position(|c| c == "fontname").unwrap_or(1);
                fields = cols.len();
            } else if let Some(s) = l.strip_prefix("Style:") {
                let parts: Vec<&str> = if fields > 0 { s.splitn(fields, ',').collect() } else { s.split(',').collect() };
                if let Some(n) = parts.get(idx) { push_name(&mut out, n); }
            }
        } else if let Some(d) = l.strip_prefix("Dialogue:") {
            // คำสั่ง \fnชื่อฟอนต์ ในวงเล็บปีกกา · \fn เปล่าคือกลับไปใช้ฟอนต์ของสไตล์
            let mut rest = d;
            while let Some(i) = rest.find("\\fn") {
                let after = &rest[i + 3..];
                let end = after.find(['\\', '}']).unwrap_or(after.len());
                push_name(&mut out, &after[..end]);
                rest = &after[end..];
            }
        }
    }
    out
}

/// ค่าหนาของสไตล์หรือคำสั่ง \b · -1 หรือ 1 คือหนา 0 คือปกติ ตัวเลข 100 ถึง 900 คือน้ำหนัก (600 ขึ้นไปนับว่าหนา)
fn bold_of(v: &str) -> Option<bool> {
    let n: i32 = v.trim().parse().ok()?;
    Some(n == -1 || n == 1 || n >= 600)
}

/// ทุกแบบที่ซับ ASS SSA ใช้ (ชื่อ หนา เอียง) ไม่ซ้ำ ตามลำดับที่เจอ
/// สไตล์อ่านช่อง Fontname Bold Italic · บรรทัดซับไล่คำสั่ง \fn \b \i ในวงเล็บปีกกา เริ่มจากแบบของสไตล์ของบรรทัดนั้น
/// แบบ Font Collector ของ Aegisub (AUDIT-2026-12-12 ข้อ 24 · BUGS ข้อ 447.2)
pub fn ass_font_wants(text: &str) -> Vec<FontWant> {
    let mut out: Vec<FontWant> = vec![];
    let mut push = |n: &str, b: bool, i: bool| {
        let n = n.trim().trim_start_matches('@').trim();
        if n.is_empty() { return; }
        let w = FontWant { name: n.to_string(), bold: b, italic: i };
        if !out.iter().any(|x| x.name.eq_ignore_ascii_case(&w.name) && x.bold == w.bold && x.italic == w.italic) { out.push(w); }
    };
    let mut styles: Vec<(String, String, bool, bool)> = vec![];
    let (mut sec, mut scols, mut ecols) = (String::new(), Vec::<String>::new(), Vec::<String>::new());
    for line in text.lines() {
        let l = line.trim();
        if l.starts_with('[') { sec = l.to_ascii_lowercase(); continue; }
        let Some((key, val)) = l.split_once(':') else { continue };
        let cols = |v: &str| v.split(',').map(|c| c.trim().to_ascii_lowercase()).collect::<Vec<_>>();
        if sec.contains("styles") {
            if key == "Format" { scols = cols(val); continue; }
            if key != "Style" { continue; }
            let parts: Vec<&str> = if scols.is_empty() { val.split(',').collect() } else { val.splitn(scols.len(), ',').collect() };
            let at = |k: &str, d: usize| scols.iter().position(|c| c == k).unwrap_or(d);
            let get = |i: usize| parts.get(i).map(|x| x.trim()).unwrap_or("");
            let (name, font) = (get(at("name", 0)).to_string(), get(at("fontname", 1)).to_string());
            let b = bold_of(get(at("bold", 7))).unwrap_or(false);
            let i = bold_of(get(at("italic", 8))).is_some_and(|x| x);
            push(&font, b, i);
            styles.push((name, font, b, i));
        } else if sec.contains("events") {
            if key == "Format" { ecols = cols(val); continue; }
            if key != "Dialogue" { continue; }
            let n = if ecols.is_empty() { 10 } else { ecols.len() };
            let parts: Vec<&str> = val.splitn(n, ',').collect();
            let si = ecols.iter().position(|c| c == "style").unwrap_or(3);
            let st = parts.get(si).map(|x| x.trim()).unwrap_or("");
            let base = styles.iter().find(|s| s.0.eq_ignore_ascii_case(st)).or(styles.first()).cloned().unwrap_or_default();
            let (mut font, mut b, mut i) = (base.1.clone(), base.2, base.3);
            let body = parts.last().copied().unwrap_or("");
            let mut rest = body;
            while let Some(o) = rest.find('{') {
                let Some(c) = rest[o..].find('}') else { break };
                for tag in rest[o + 1..o + c].split('\\').filter(|t| !t.is_empty()) {
                    if let Some(f) = tag.strip_prefix("fn") { font = if f.trim().is_empty() { base.1.clone() } else { f.to_string() }; }
                    else if let Some(v) = tag.strip_prefix('b').filter(|v| v.chars().all(|c| c.is_ascii_digit()) ) { b = if v.is_empty() { base.2 } else { bold_of(v).unwrap_or(b) }; }
                    else if let Some(v) = tag.strip_prefix('i').filter(|v| v.chars().all(|c| c.is_ascii_digit())) { i = if v.is_empty() { base.3 } else { v == "1" }; }
                    else if tag == "r" || (tag.starts_with('r') && !tag.starts_with("rnd")) { font = base.1.clone(); b = base.2; i = base.3; }
                }
                push(&font, b, i);
                rest = &rest[o + c + 1..];
            }
        }
    }
    out
}

fn read_at(f: &mut File, off: u64, len: usize) -> Option<Vec<u8>> {
    f.seek(SeekFrom::Start(off)).ok()?;
    let mut b = vec![0u8; len];
    f.read_exact(&mut b).ok()?;
    Some(b)
}
fn u16be(b: &[u8], i: usize) -> usize { u16::from_be_bytes([b[i], b[i + 1]]) as usize }
fn u32be(b: &[u8], i: usize) -> u64 { u32::from_be_bytes([b[i], b[i + 1], b[i + 2], b[i + 3]]) as u64 }

/// ฟอนต์หนึ่งตัวในไฟล์ (ไฟล์ TTC มีหลายตัว) · ชื่อ น้ำหนัก 100 ถึง 900 (OS/2 usWeightClass) เอียงไหม (fsSelection บิต 0 หรือชื่อแบบ Italic Oblique)
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Face { pub names: Vec<String>, pub weight: u16, pub italic: bool }

fn faces_inner(path: &Path) -> Option<Vec<Face>> {
    let mut f = File::open(path).ok()?;
    let head = read_at(&mut f, 0, 12)?;
    // ไฟล์รวมหลายฟอนต์ (TTC) มีหัว ttcf ตามด้วยตำแหน่งของแต่ละฟอนต์
    let offsets: Vec<u64> = if &head[0..4] == b"ttcf" {
        let n = (u32be(&head, 8) as usize).min(64);
        let b = read_at(&mut f, 12, 4 * n)?;
        (0..n).map(|i| u32be(&b, 4 * i)).collect()
    } else {
        vec![0]
    };
    let mut faces = vec![];
    for off in offsets {
        let mut out = vec![];
        let (mut weight, mut italic) = (400u16, false);
        let h = read_at(&mut f, off, 12)?;
        let num = u16be(&h, 4).min(128);
        let recs = read_at(&mut f, off + 12, 16 * num)?;
        // ตาราง OS/2 น้ำหนักกับบิตเอียง (AUDIT-2026-12-12 ข้อ 24 · BUGS ข้อ 447.2)
        if let Some(r) = (0..num).map(|i| i * 16).find(|&r| &recs[r..r + 4] == b"OS/2")
            && let Some(os2) = read_at(&mut f, u32be(&recs, r + 8), 64)
        {
            weight = u16be(&os2, 4).clamp(1, 1000) as u16;
            italic = u16be(&os2, 62) & 1 == 1;
        }
        let Some(r) = (0..num).map(|i| i * 16).find(|&r| &recs[r..r + 4] == b"name") else { continue };
        let (t_off, t_len) = (u32be(&recs, r + 8), (u32be(&recs, r + 12) as usize).min(1 << 20));
        let t = read_at(&mut f, t_off, t_len)?;
        if t.len() < 6 { continue; }
        let (count, base) = (u16be(&t, 2), u16be(&t, 4));
        for i in 0..count {
            let p = 6 + 12 * i;
            if p + 12 > t.len() { break; }
            let (plat, enc, id, len, so) = (u16be(&t, p), u16be(&t, p + 2), u16be(&t, p + 6), u16be(&t, p + 8), u16be(&t, p + 10));
            // 1 ชื่อครอบครัว · 2 ชื่อแบบ (Bold Italic) ใช้ดูความเอียงเท่านั้น · 4 ชื่อเต็ม · 16 ชื่อครอบครัวแบบพิมพ์
            if !matches!(id, 1 | 2 | 4 | 16) { continue; }
            let Some(s) = t.get(base + so..base + so + len) else { continue };
            let name = match (plat, enc) {
                (0, _) | (3, 0 | 1 | 10) => String::from_utf16_lossy(&s.as_chunks::<2>().0.iter().map(|c| u16::from_be_bytes([c[0], c[1]])).collect::<Vec<_>>()),
                (1, 0) => s.iter().map(|&c| c as char).collect(),
                _ => continue,
            };
            if id == 2 {
                let l = name.to_lowercase();
                if l.contains("italic") || l.contains("oblique") { italic = true; }
                continue;
            }
            push_name(&mut out, &name);
        }
        if !out.is_empty() { faces.push(Face { names: out, weight, italic }); }
    }
    Some(faces)
}

fn names_inner(path: &Path) -> Option<Vec<String>> {
    let mut out = vec![];
    for f in faces_inner(path)? { for n in f.names { push_name(&mut out, &n); } }
    Some(out)
}

/// ฟอนต์ทุกตัวในไฟล์ พร้อมน้ำหนักกับความเอียง · อ่านไม่ได้ = ว่าง
pub fn font_faces(path: &Path) -> Vec<Face> {
    faces_inner(path).unwrap_or_default()
}

/// ชื่อของฟอนต์ในไฟล์ (ครอบครัว ชื่อเต็ม) · ไม่ใช่ไฟล์ฟอนต์หรืออ่านไม่ได้ = ว่าง
pub fn font_names(path: &Path) -> Vec<String> {
    names_inner(path).unwrap_or_default()
}

fn font_files(dir: &Path) -> Vec<PathBuf> {
    std::fs::read_dir(dir).map(|rd| rd.filter_map(|e| e.ok().map(|e| e.path()))
        .filter(|p| p.extension().map(|e| FONT_EXT.contains(&e.to_string_lossy().to_lowercase().as_str())).unwrap_or(false))
        .collect()).unwrap_or_default()
}

type Index = Vec<(PathBuf, Face)>;

fn index_of(dirs: &[PathBuf]) -> Index {
    dirs.iter().flat_map(|d| font_files(d)).flat_map(|p| font_faces(&p).into_iter().map(move |f| (p.clone(), f))).collect()
}

/// ฟอนต์ที่ลงเฉพาะผู้ใช้ กับฟอนต์ของ Windows · อ่านครั้งแรกที่ใช้แล้วจำไว้ (ลงฟอนต์ใหม่ระหว่างเปิดโปรแกรม ต้องปิดเปิดใหม่)
fn system_index() -> &'static (Index, Index) {
    static IDX: OnceLock<(Index, Index)> = OnceLock::new();
    IDX.get_or_init(|| {
        let user = std::env::var_os("LOCALAPPDATA").map(|d| PathBuf::from(d).join("Microsoft").join("Windows").join("Fonts"));
        let win = PathBuf::from(std::env::var_os("SystemRoot").unwrap_or_else(|| "C:\\Windows".into())).join("Fonts");
        (index_of(&user.into_iter().collect::<Vec<_>>()), index_of(&[win]))
    })
}

/// ชื่อตระกูลฟอนต์ทุกตัวที่ลงในเครื่อง (ลงเฉพาะผู้ใช้กับของ Windows) เรียงตามตัวอักษร ไม่ซ้ำ
/// หน้าต่างเลือกฟอนต์ของปุ่ม fn ในหน้าแก้ซับใช้ (แผนหน้าแก้ซับ ขั้น 3)
#[tauri::command]
pub async fn font_families() -> Vec<String> {
    tauri::async_runtime::spawn_blocking(|| {
        let (user, win) = system_index();
        let mut v: Vec<String> = user.iter().chain(win.iter()).filter_map(|(_, f)| f.names.first().cloned()).collect();
        v.sort_by_key(|a| a.to_lowercase());
        v.dedup_by(|a, b| a.eq_ignore_ascii_case(b));
        v
    }).await.unwrap_or_default()
}

/// โฟลเดอร์ข้างซับ กับโฟลเดอร์ย่อยที่ชุดซับมักใส่ฟอนต์ไว้
fn folders_of(sub: &Path) -> Vec<PathBuf> {
    let Some(dir) = sub.parent() else { return vec![] };
    let mut v = vec![dir.to_path_buf()];
    if let Ok(rd) = std::fs::read_dir(dir) {
        for e in rd.flatten() {
            let n = e.file_name().to_string_lossy().to_lowercase();
            if e.path().is_dir() && matches!(n.as_str(), "fonts" | "font" | "attachments" | "attachment") { v.push(e.path()); }
        }
    }
    v
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct FontHit {
    /// ชื่อที่ซับเรียก
    pub name: String,
    pub file: Option<String>,
    /// folder ข้างซับ · user ลงเฉพาะผู้ใช้ · system ของ Windows · ว่าง = ไม่เจอ
    pub from: String,
    pub size: u64,
}

fn norm(s: &str) -> String { s.chars().filter(|c| !matches!(c, ' ' | '-' | '_')).flat_map(|c| c.to_lowercase()).collect() }

/// ไฟล์ของฟอนต์ชื่อนี้ที่แบบตรงที่สุด · ชื่อตรงก่อน (ไม่สนตัวพิมพ์) แล้วชื่อที่ตัดช่องว่างขีด · ความเอียงต้องตรงก่อน แล้วน้ำหนักใกล้ที่สุด
/// เดิมเอาไฟล์แรกที่ชื่อตรง ได้แค่ตัวปกติ ตัวหนาตัวเอียงที่ซับใช้ไม่ถูกฝัง (AUDIT-2026-12-12 ข้อ 24 · BUGS ข้อ 447.2)
fn find_in<'a>(idx: &'a Index, want: &str, bold: bool, italic: bool) -> Option<&'a (PathBuf, Face)> {
    let target: i32 = if bold { 700 } else { 400 };
    let score = |f: &Face| i32::from(f.italic != italic) * 1000 + (i32::from(f.weight) - target).abs();
    let pick = |m: &dyn Fn(&str) -> bool| idx.iter().filter(|(_, f)| f.names.iter().any(|x| m(x))).min_by_key(|(_, f)| score(f));
    pick(&|x| x.eq_ignore_ascii_case(want)).or_else(|| pick(&|x| norm(x) == norm(want)))
}

/// แบบที่ซับเรียก ชื่อ หนา เอียง
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct FontWant { pub name: String, pub bold: bool, pub italic: bool }

impl FontWant {
    pub fn regular(name: &str) -> Self { FontWant { name: name.to_string(), bold: false, italic: false } }
    /// ชื่อที่หน้าจอแสดง เช่น Tahoma Bold
    pub fn label(&self) -> String {
        match (self.bold, self.italic) { (true, true) => format!("{} Bold Italic", self.name), (true, false) => format!("{} Bold", self.name), (false, true) => format!("{} Italic", self.name), _ => self.name.clone() }
    }
    /// ฟอนต์ตัวนี้ตรงกับแบบที่เรียกไหม (ชื่อ ความเอียง และหนาหรือไม่หนา)
    pub fn matches(&self, f: &Face) -> bool {
        f.names.iter().any(|n| n.eq_ignore_ascii_case(&self.name)) && f.italic == self.italic && (f.weight >= 600) == self.bold
    }
}

/// หาไฟล์ฟอนต์ของทุกชื่อที่ซับใช้ (แบบตัวปกติ)
pub fn find(sub: &Path, wanted: &[String]) -> Vec<FontHit> {
    find_styled(sub, &wanted.iter().map(|w| FontWant::regular(w)).collect::<Vec<_>>())
}

/// หาไฟล์ฟอนต์ของทุกแบบที่ซับใช้ · ไฟล์เดียวกันไม่ซ้ำ · แบบหนาหรือเอียงที่ไม่มีไฟล์ของมันเอง ใช้ตัวปกติแทน (libass ทำตัวหนาเอียงให้เอง) ไม่ขึ้นเป็นรายการซ้ำ
pub fn find_styled(sub: &Path, wanted: &[FontWant]) -> Vec<FontHit> {
    let local = index_of(&folders_of(sub));
    let (user, win) = system_index();
    let mut out: Vec<FontHit> = vec![];
    for w in wanted {
        let hit = find_in(&local, &w.name, w.bold, w.italic).map(|h| (h, "folder"))
            .or_else(|| find_in(user, &w.name, w.bold, w.italic).map(|h| (h, "user")))
            .or_else(|| find_in(win, &w.name, w.bold, w.italic).map(|h| (h, "system")));
        let file = hit.map(|((p, _), _)| p.to_string_lossy().to_string());
        if file.is_some() && out.iter().any(|o| o.file == file) { continue; }
        if file.is_none() && out.iter().any(|o| o.name.eq_ignore_ascii_case(&w.name) || o.name.to_lowercase().starts_with(&format!("{} ", w.name.to_lowercase()))) { continue; }
        let exact = hit.is_some_and(|((_, f), _)| w.matches(f));
        out.push(FontHit {
            name: if exact || (!w.bold && !w.italic) { w.label() } else { w.name.clone() },
            size: hit.and_then(|((p, _), _)| std::fs::metadata(p).ok()).map(|m| m.len()).unwrap_or(0),
            file,
            from: hit.map(|(_, f)| f.to_string()).unwrap_or_default(),
        });
    }
    out
}

/// ชนิดไฟล์แนบของฟอนต์ใน MKV (ชื่อที่ MKVToolNix ใช้ · โปรแกรมเล่นที่ใช้ libass รู้จัก)
pub fn mime_of(p: &Path) -> &'static str {
    match p.extension().map(|e| e.to_string_lossy().to_lowercase()).as_deref() {
        Some("otf") => "font/otf",
        Some("ttc" | "otc") => "font/collection",
        _ => "font/ttf",
    }
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct FontFile { pub path: String, pub file: String, pub names: Vec<String>, pub size: u64 }

/// อ่านชื่อของไฟล์ฟอนต์ที่ลากมาเพิ่มเอง
#[tauri::command]
pub fn font_info(path: String) -> Result<FontFile, String> {
    let p = PathBuf::from(&path);
    let ext = p.extension().map(|e| e.to_string_lossy().to_lowercase()).unwrap_or_default();
    if !FONT_EXT.contains(&ext.as_str()) { return Err(format!("ไฟล์ .{ext} ไม่ใช่ไฟล์ฟอนต์ (ใช้ได้ .ttf .otf .ttc)")); }
    let size = std::fs::metadata(&p).map_err(|_| "หาไฟล์ไม่เจอ".to_string())?.len();
    let names = font_names(&p);
    if names.is_empty() { return Err("อ่านชื่อฟอนต์ในไฟล์ไม่ได้ ไฟล์อาจเสีย".into()); }
    Ok(FontFile { file: p.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default(), path, names, size })
}

#[cfg(test)]
#[path = "fonts_tests.rs"]
mod tests;
