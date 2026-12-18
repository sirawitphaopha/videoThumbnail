//! รวมข้อมูลหนังผู้ใหญ่จากหลายเว็บ เลือกเว็บต่อช่องข้อมูล (field priority) แทนเว็บแรกที่ได้ชนะทั้งเรื่อง
//! (AUDIT-2026-12-12 ข้อ 72 · BUGS ข้อ 464.3 พี่กันตอบ "ทำ") แบบ Javinizer ที่ตั้งลำดับแหล่งแยกต่อช่อง
//! เช่น ชื่อเรื่องจาก r18.dev นักแสดงจาก JavLibrary ปกจาก FANZA แล้วรวมเป็นเรื่องเดียว
//! ค่าตั้ง jav_field_priority (ช่อง -> เว็บที่ใช้ก่อน) · ช่องที่ไม่ได้ตั้ง ใช้เว็บแรกที่มีค่าตามลำดับที่ดึง
//! ค่าตั้ง jav_fill_missing เปิดอยู่ ดึงเว็บถัดไปเมื่อช่องหลักยังว่าง (นักแสดง ปก แนว วันออก ค่าย)
//! ตัวเติมช่องว่างจากหน้าต่างเว็บ (fill_empty) ย้ายมาจาก webview.rs ให้ใช้ร่วมกัน
//! ห้ามใช้ unsafe / unwrap / expect

use std::collections::BTreeMap;

use super::{Actress, CoverSrc, JavMeta};

/// ช่องที่ตั้งเว็บต่อช่องได้ (รหัสภาษาอังกฤษ เก็บลงค่าตั้ง หน้าจอแปลเป็นไทยเอง)
pub const FIELDS: [&str; 12] = ["title", "actresses", "cover", "tags", "release", "studio", "label", "series", "director", "runtime", "rating", "plot"];
/// เว็บที่ตัวดึงรู้จัก ชื่อตรงกับ JavMeta.source ของแต่ละตัวอ่าน
/// เว็บที่เพิ่มตาม Javinizer ต่อท้าย (BUGS ข้อ 471.3 · fetch_more.rs) ค่ายตระกูล 1Pondo ใส่ชื่อค่ายจริงที่ได้เป็น source
pub const SITES: [&str; 18] = ["MGStage", "FANZA", "r18.dev", "JavDB", "JavBus", "JavLibrary", "Jav321", "FC2", "Caribbeancom", "1Pondo", "10musume", "pacopacomama", "CaribbeancomPR", "Tokyo-Hot", "libredmm", "AVEntertainment", "DLgetchu", "av-wiki"];
/// ช่องหลัก ยังว่างอยู่ดึงเว็บถัดไปมาเติม (เมื่อเปิด jav_fill_missing)
const CORE: [&str; 5] = ["actresses", "cover", "tags", "release", "studio"];

fn empty(m: &JavMeta, field: &str) -> bool {
    match field {
        "title" => m.title_orig.trim().is_empty() && m.title_en.trim().is_empty(),
        "actresses" => m.actresses.is_empty(),
        "cover" => m.cover_url.trim().is_empty(),
        "tags" => m.tags.is_empty(),
        "release" => m.release_date.trim().is_empty(),
        "studio" => m.studio.trim().is_empty(),
        "label" => m.label.trim().is_empty(),
        "series" => m.series.trim().is_empty(),
        "director" => m.director.trim().is_empty(),
        "runtime" => m.runtime.trim().is_empty(),
        "rating" => m.rating.trim().is_empty(),
        "plot" => m.plot.trim().is_empty(),
        _ => true,
    }
}

fn take(dst: &mut JavMeta, src: &JavMeta, field: &str) {
    match field {
        "title" => {
            dst.title_orig = src.title_orig.clone();
            dst.title_en = src.title_en.clone();
        }
        "actresses" => dst.actresses = src.actresses.clone(),
        "cover" => dst.cover_url = src.cover_url.clone(),
        "tags" => dst.tags = src.tags.clone(),
        "release" => dst.release_date = src.release_date.clone(),
        "studio" => dst.studio = src.studio.clone(),
        "label" => dst.label = src.label.clone(),
        "series" => dst.series = src.series.clone(),
        "director" => dst.director = src.director.clone(),
        "runtime" => dst.runtime = src.runtime.clone(),
        "rating" => dst.rating = src.rating.clone(),
        "plot" => dst.plot = src.plot.clone(),
        _ => {}
    }
}

/// ค่าตั้งที่ใช้ได้ · ช่องหรือเว็บที่ไม่รู้จักทิ้ง
pub fn clean_priority(p: &BTreeMap<String, String>) -> BTreeMap<String, String> {
    p.iter()
        .filter(|(f, s)| FIELDS.contains(&f.as_str()) && SITES.contains(&s.as_str()))
        .map(|(f, s)| (f.clone(), s.clone()))
        .collect()
}

/// รวมผลจากหลายเว็บ (เรียงตามลำดับที่ดึง) เป็นเรื่องเดียว · ช่องที่ตั้งเว็บไว้ เว็บนั้นมีค่าใช้ของเว็บนั้น ไม่มีใช้เว็บแรกที่มีค่า
/// ชื่อนักแสดงอื่นกับรูปนักแสดงจากเว็บอื่นเติมให้คนที่ชื่อตรงกัน · source บอกทุกเว็บที่ได้ข้อมูลมา
pub fn merge(results: &[JavMeta], prio: &BTreeMap<String, String>) -> Option<JavMeta> {
    let first = results.first()?;
    let mut out = first.clone();
    for f in FIELDS {
        if f == "title" { continue; }
        let chosen = prio
            .get(f)
            .and_then(|site| results.iter().find(|m| &m.source == site && !empty(m, f)))
            .or_else(|| results.iter().find(|m| !empty(m, f)));
        if let Some(src) = chosen {
            take(&mut out, src, f);
        }
    }
    // แท็กรวมทุกเว็บที่ได้ เว็บที่เลือกไว้ (หรือเว็บแรกที่มีแท็ก) ก่อน แล้วเติมของเว็บอื่นที่ยังไม่ซ้ำต่อท้าย ไม่สนตัวพิมพ์กับช่องว่าง
    // (BUGS ข้อ 584.180 พี่กัน "ทำพร้อมกับระบบ tag ตอนนี้เลย" ข้อเสนอของ Gemini ข้อ 584.165) · ระบบแท็กรวมคำความหมายเดียวกันตอนแสดง
    for m in results {
        for tag in &m.tags {
            let k = super::tags::norm(tag);
            if !k.is_empty() && !out.tags.iter().any(|x| super::tags::norm(x) == k) {
                out.tags.push(tag.trim().to_string());
            }
        }
    }
    // ชื่อเรื่องญี่ปุ่นกับอังกฤษเลือกแยกกัน เว็บที่ตั้งไว้ก่อน ว่างค่อยหาเว็บแรกที่มี · เดิมเลือกคู่กัน เว็บแรกมีแต่ญี่ปุ่น ชื่ออังกฤษจากเว็บถัดไปไม่ถูกเติม (Gemini ชี้ BUGS ข้อ 532)
    let pick = |get: fn(&JavMeta) -> &String| -> String {
        prio.get("title")
            .and_then(|site| results.iter().find(|m| &m.source == site && !get(m).trim().is_empty()))
            .or_else(|| results.iter().find(|m| !get(m).trim().is_empty()))
            .map(|m| get(m).clone())
            .unwrap_or_default()
    };
    out.title_orig = pick(|m| &m.title_orig);
    out.title_en = pick(|m| &m.title_en);
    for m in results {
        out.actresses = merge_actresses(std::mem::take(&mut out.actresses), &m.actresses);
    }
    // ชื่อติดกันคำเดียว (r18.dev ส่ง Asaminami) แบ่งด้วยชื่อที่เว็บอื่นเขียนเว้นวรรคไว้ในชื่อเรื่องอังกฤษหรือช่องนักแสดง ทีละข้อความ ไม่ต่อข้อความข้ามเว็บ
    // (BUGS ข้อ 584.118 พี่กันชี้ JavLibrary เขียน Asami Nami ท้ายชื่อเรื่อง · ข้อ 584.117 ข้อเสนอ Gemini)
    for m in results {
        super::names::split_from_title(&mut out.actresses, &m.title_en);
        for w in &m.actresses {
            super::names::split_from_title(&mut out.actresses, &w.romaji);
            super::names::split_from_title(&mut out.actresses, &w.name);
        }
    }
    let mut srcs: Vec<&str> = vec![];
    for m in results {
        if !m.source.is_empty() && !srcs.contains(&m.source.as_str()) {
            srcs.push(&m.source);
        }
    }
    out.source = srcs.join(" + ");
    out.covers = cover_sources(results);
    Some(out)
}

/// ปกของทุกเว็บตามลำดับที่ดึง ทั้งปกหลักของเว็บนั้นและรายการปกที่เว็บนั้นเก็บไว้ · ลิงก์ซ้ำรวมชื่อเว็บ (BUGS ข้อ 476.1)
/// ลิงก์เดียวกันคือไฟล์เดียวกันแน่นอน · ลิงก์ต่างกันแต่ไฟล์เหมือนกันเป๊ะ หน้าตรวจทานปกรวมให้อีกชั้นหลังโหลด (covers_cands.rs)
pub fn cover_sources(results: &[JavMeta]) -> Vec<CoverSrc> {
    let mut out: Vec<CoverSrc> = vec![];
    let mut add = |site: &str, url: &str| {
        let url = url.trim();
        if !url.starts_with("http") {
            return;
        }
        match out.iter_mut().find(|c| c.url == url) {
            Some(c) if site.is_empty() || c.site.split(" + ").any(|s| s == site) => {}
            Some(c) => c.site = format!("{} + {site}", c.site),
            None => out.push(CoverSrc { site: site.to_string(), url: url.to_string() }),
        }
    };
    for m in results {
        // ชื่อแหล่งที่รวมมาแล้ว (JavDB + JavBus) แยกทีละเว็บ (Gemini ชี้ BUGS ข้อ 532)
        for s in m.source.split(" + ").map(str::trim).filter(|s| !s.is_empty()) {
            add(s, &m.cover_url);
        }
        // ไม่มีชื่อแหล่ง ปกหลักยังเข้ารายการ (Gemini รอบสอง BUGS ข้อ 584.239)
        if m.source.trim().is_empty() {
            add("", &m.cover_url);
        }
        for c in &m.covers {
            for s in c.site.split(" + ") {
                add(s, &c.url);
            }
        }
    }
    out
}

/// ชื่อคิวของเว็บ · ค่ายลูกของ D2Pass ดึงผ่านคิว 1Pondo
fn queue_of(site: &str) -> &str {
    if matches!(site, "10musume" | "pacopacomama" | "CaribbeancomPR") { "1Pondo" } else { site }
}

/// ดึงเว็บถัดไปไหม · ช่องหลักยังว่าง (เปิด fill) หรือช่องที่ตั้งเว็บไว้ ยังไม่ได้ค่าจากเว็บนั้น และเว็บนั้นยังอยู่ในคิวที่เหลือ
/// เดิมดูแค่ว่าเคยถามหรือยัง ตั้งเว็บที่ไม่อยู่ในคิวของรหัสนั้น (MGStage กับรหัสค่ายทั่วไป) ไล่ถามทุกเว็บที่เหลือทุกครั้ง (Gemini ชี้ BUGS ข้อ 532)
pub fn need_more(results: &[JavMeta], prio: &BTreeMap<String, String>, fill: bool, remaining: &[&str]) -> bool {
    let Some(cur) = merge(results, prio) else { return true };
    if fill && CORE.iter().any(|f| empty(&cur, f)) {
        return true;
    }
    prio.iter().any(|(f, site)| remaining.contains(&queue_of(site)) && !results.iter().any(|m| &m.source == site && !empty(m, f)))
}

/// ข้อมูลเดิมเป็นหลัก ช่องไหนว่างเอาจากอีกชุด (หน้าต่างเว็บเติมเรื่องที่มีข้อมูลอยู่แล้ว BUGS ข้อ 394.1)
#[cfg(test)]
pub fn fill_empty(old: JavMeta, web: JavMeta) -> JavMeta {
    let mut out = old.clone();
    for f in FIELDS {
        if f != "title" && empty(&out, f) {
            take(&mut out, &web, f);
        }
    }
    // แท็กจากหน้าต่างเว็บต่อท้ายแท็กเดิมที่ยังไม่ซ้ำ แบบเดียวกับตัวรวมหลายเว็บ (Gemini รอบสอง BUGS ข้อ 584.239 · เดิมแท็กเดิมไม่ว่างแล้วแท็กใหม่หาย)
    for tag in &web.tags {
        let k = super::tags::norm(tag);
        if !k.is_empty() && !out.tags.iter().any(|x| super::tags::norm(x) == k) {
            out.tags.push(tag.trim().to_string());
        }
    }
    // ชื่อเรื่องเติมทีละภาษา (Gemini ชี้ BUGS ข้อ 532)
    if out.title_orig.trim().is_empty() { out.title_orig = web.title_orig.clone(); }
    if out.title_en.trim().is_empty() { out.title_en = web.title_en.clone(); }
    out.actresses = merge_actresses(out.actresses, &web.actresses);
    // ชื่อติดกันแบ่งด้วยชื่อเรื่องอังกฤษกับชื่อนักแสดงของหน้าต่างเว็บ แบบเดียวกับตัวรวมหลายเว็บ (Gemini ชุดแรก BUGS ข้อ 592)
    super::names::split_from_title(&mut out.actresses, &web.title_en);
    for w in &web.actresses {
        super::names::split_from_title(&mut out.actresses, &w.romaji);
    }
    // ปกที่เคยเก็บไว้คงไว้ เติมปกจากหน้าต่างเว็บต่อท้าย · ข้อมูลเก่าที่ยังไม่มีรายการปก ใช้ปกหลักของข้อมูลเดิม (BUGS ข้อ 476.1)
    let base = if old.covers.is_empty() { JavMeta { cover_url: old.cover_url.clone(), source: old.source.clone(), ..Default::default() } } else { JavMeta { covers: old.covers.clone(), ..Default::default() } };
    out.covers = cover_sources(&[base, web.clone()]);
    // ชื่อแหล่งไม่ซ้ำ ไม่มีว่างท้าย (เดิมได้ JavDB + JavDB หรือ JavDB + · Gemini ชี้ BUGS ข้อ 532)
    let mut srcs: Vec<&str> = vec![];
    for s in old.source.split(" + ").chain(web.source.split(" + ")).map(str::trim).filter(|s| !s.is_empty()) {
        if !srcs.contains(&s) { srcs.push(s); }
    }
    out.source = srcs.join(" + ");
    out
}

/// นักแสดงเดิมเป็นหลัก เติมชื่ออื่นและรูปที่อีกชุดบอก ให้คนที่ชื่อตรงกัน (BUGS ข้อ 395 r18.dev ไม่บอกชื่ออื่น JavLibrary บอก)
pub fn merge_actresses(mut old: Vec<Actress>, web: &[Actress]) -> Vec<Actress> {
    // คันจิต่างกันคือคนละคน · ชื่อโรมันเทียบแบบยุบขีดเสียงยาวและไม่สนลำดับคำ Rikka Ono กับ Ono Rikka คือคนเดียวกัน (Gemini รอบสอง BUGS ข้อ 584.239)
    let key = |s: &str| super::names_order::order_key(s.trim());
    let same = |a: &Actress, w: &Actress| {
        if !a.kanji.trim().is_empty() && !w.kanji.trim().is_empty() && a.kanji.trim() != w.kanji.trim() {
            return false;
        }
        let ks = [&a.name, &a.romaji, &a.kanji];
        [&w.name, &w.romaji, &w.kanji].iter().any(|n| !n.trim().is_empty() && ks.iter().any(|k| k.trim().eq_ignore_ascii_case(n.trim()) || (!k.trim().is_empty() && key(k) == key(n))))
    };
    for a in &mut old {
        if let Some(w) = web.iter().find(|w| same(a, w)) {
            for al in w.aliases.iter().map(|x| x.trim()).filter(|x| !x.is_empty()) {
                // ไม่เพิ่มชื่อซ้ำกับชื่อของตัวเอง (Gemini ชี้ BUGS ข้อ 532)
                let own = [&a.name, &a.romaji, &a.kanji].iter().any(|k| k.trim().eq_ignore_ascii_case(al));
                if !own && !a.aliases.iter().any(|x| x.eq_ignore_ascii_case(al)) {
                    a.aliases.push(al.to_string());
                }
            }
            if a.thumb.trim().is_empty() && !w.thumb.trim().is_empty() {
                a.thumb = w.thumb.clone();
            }
            if a.kanji.trim().is_empty() && !w.kanji.trim().is_empty() {
                a.kanji = w.kanji.clone();
            }
            if a.romaji.trim().is_empty() && !w.romaji.trim().is_empty() {
                a.romaji = w.romaji.clone();
            }
        }
    }
    old
}

#[cfg(test)]
#[path = "merge_tests.rs"]
mod tests;
