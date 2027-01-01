//! คงงานที่คนทำไว้ในรายการปก ตอนดึงข้อมูลซ้ำ · แยกจาก covers.rs ให้ต่ำกว่า 450 บรรทัด (BUGS ข้อ 441.2)
use super::autocrop::{CropGuess, LabelMemory, guess};
use super::covers::{CoverRec, chosen_path, has_choice};
use super::covers_cands::{CoverCand, bigger};
use super::jacket::{Kind, see};
use crate::media::imghash::{compare, open};

/// ดึงข้อมูลซ้ำ เรื่องที่คนครอปเอง ยืนยันกรอบ หรือตั้งค่าครอปเต็มรูปไว้แล้ว คงแบบปกที่เลือก กรอบ และสถานะเดิม
/// รูปปกโหลดใหม่ได้ แต่ไม่ล้างกรอบ · แบบที่เลือกไว้ไม่มีรูปในรอบใหม่ ใช้ของรอบใหม่
/// เดิมดึงซ้ำแล้วกรอบที่ทำมือหายหมด จับคู่ปกทับด้วยกรอบที่ระบบเดา (AUDIT-2026-12-12 ข้อ 8 · BUGS ข้อ 441.2)
pub fn keep_manual(old: &CoverRec, rec: &mut CoverRec) {
    // ตัวเลือกจากทุกเว็บชี้ด้วยรหัสไฟล์ ดึงซ้ำแล้วยังมีไฟล์เดิมก็คงไว้ (BUGS ข้อ 476.1)
    if is_manual(old) && has_choice(rec, &old.chosen) {
        rec.chosen.clone_from(&old.chosen);
        carry(old, rec);
        rec.linked = old.linked;
    }
}

/// คนครอปเอง ยืนยันกรอบ หรือตั้งค่าครอปเต็มรูปไว้แล้ว
pub fn is_manual(rec: &CoverRec) -> bool {
    rec.confirmed || rec.method == "manual" || rec.geo.is_some()
}

/// กรอบกับสถานะยืนยัน · ผลเทียบกับปกเดิมในเครื่องคิดใหม่ใน covers_prepare.rs ไม่ยกของรอบเก่ามา (Gemini ชี้ BUGS ข้อ 544)
fn carry(old: &CoverRec, rec: &mut CoverRec) {
    rec.x = old.x;
    rec.w = old.w;
    rec.method.clone_from(&old.method);
    rec.confident = old.confident;
    rec.confirmed = old.confirmed;
    rec.geo.clone_from(&old.geo);
}

/// รอบใหม่ไม่มีไฟล์ที่เคยเลือก (เว็บบีบรูปใหม่ หรือเว็บนั้นล่ม) แต่ปกที่ได้เป็นรูปเดียวกัน (was) คงกรอบที่คนทำไว้ (BUGS ข้อ 759)
pub fn keep_frame(old: &CoverRec, rec: &mut CoverRec, was: &image::DynamicImage) {
    if has_choice(rec, &old.chosen) {
        return;
    }
    let now = chosen_path(rec).and_then(|p| open(&p).ok());
    if now.is_some_and(|i| compare(&i, was).verdict == "same") {
        carry(old, rec);
    }
}

/// ปกที่ใช้เป็นคนละไฟล์กับที่จับคู่ไว้ ต้องจับคู่ใหม่ ชั้นวางจะได้รูปใหม่ (BUGS ข้อ 759)
pub fn relink_if_new_file(old: &CoverRec, rec: &mut CoverRec) {
    let file = |r: &CoverRec| {
        let path = chosen_path(r);
        let id = r
            .cands
            .iter()
            .find(|c| Some(&c.path) == path.as_ref())
            .map(|c| c.id.clone());
        (path, id)
    };
    if file(old) != file(rec) {
        rec.linked = false;
    }
}

/// ปกที่ใช้อยู่มีลายน้ำ
pub fn marked(rec: &CoverRec) -> bool {
    match rec.chosen.as_str() {
        "dvd" => false,
        "digital" => !rec.watermark.is_empty(),
        c => rec
            .cands
            .iter()
            .any(|x| c.strip_prefix("cand:") == Some(x.id.as_str()) && !x.watermark.is_empty()),
    }
}

/// ตัวเลือกที่เป็นภาพเดียวกับรูปนี้ ต่างแค่ขนาดหรือการบีบอัด
fn same_picture(cands: &[CoverCand], img: &image::DynamicImage) -> Vec<CoverCand> {
    cands
        .iter()
        .filter(|c| open(&c.path).is_ok_and(|i| compare(&i, img).verdict == "same"))
        .cloned()
        .collect()
}

/// ใบที่ควรใช้ ดูว่ามีสันไหมก่อนขนาด ใบมีสันเล็กกว่าก็ชนะ (พี่กัน "ถ้าปกมีสันนั้นอันเล็กกว่า ระบบก็จะเลือกอันนั้น" BUGS ข้อ 785.1)
/// ในพวกเดียวกัน ไม่มีลายน้ำก่อน ภาพเดียวกับใบที่เลือกอยู่ก่อน แล้วใบใหญ่สุด
pub fn best_cand(rec: &CoverRec) -> Option<CoverCand> {
    let now = chosen_path(rec).and_then(|p| open(&p).ok());
    let same: Vec<String> = now
        .map(|img| same_picture(&rec.cands, &img))
        .unwrap_or_default()
        .into_iter()
        .map(|c| c.id)
        .collect();
    let rank = |c: &CoverCand| {
        let kind = match c.look.as_ref().map(|l| l.kind) {
            Some(Kind::Spine) => 2,
            Some(Kind::NoSpine | Kind::Portrait) => 1,
            _ => 0,
        };
        let clean = c.watermark.is_empty();
        (kind, clean, same.contains(&c.id), c.w, c.h, c.bytes)
    };
    rec.cands.iter().max_by_key(|c| rank(c)).cloned()
}

/// คนเปลี่ยนใบปก คิดกรอบใหม่จากใบนั้น · ใบใหม่เป็นภาพเดียวกับใบเดิม คงกรอบที่คนทำไว้ (BUGS ข้อ 787.1)
pub fn reframe(old: &CoverRec, rec: &mut CoverRec, mem: Option<&LabelMemory>) {
    let Some(img) = chosen_path(rec).and_then(|p| open(&p).ok()) else {
        return;
    };
    let same = || {
        chosen_path(old)
            .and_then(|p| open(&p).ok())
            .is_some_and(|was| compare(&img, &was).verdict == "same")
    };
    if !is_manual(old) || !same() {
        rec.geo = None;
        set_frame(rec, guess(&see(&img, None), &[], mem));
    }
}

/// ใช้กรอบที่ระบบคิดให้
pub fn set_frame(rec: &mut CoverRec, g: CropGuess) {
    (rec.x, rec.w) = (g.x, g.w);
    rec.method = g.method;
    rec.confident = g.confident;
}

/// ดึงซ้ำแล้วเจอรูปเดียวกันที่ใหญ่กว่า ใช้รูปนั้นกับกรอบเดิม กรอบเป็นสัดส่วนของรูปจึงตรงกัน สถานะยืนยันคงเดิม แต่ต้องจับคู่ใหม่ (BUGS ข้อ 758)
/// รูปใหญ่ที่เคยมีให้เลือกอยู่แล้วแต่คนเลือกรูปเล็ก ไม่เปลี่ยนให้ · คนละรูปไม่เปลี่ยน
pub fn use_new_bigger(old: &CoverRec, rec: &mut CoverRec) {
    let Some(img) = chosen_path(rec).and_then(|p| open(&p).ok()) else {
        return;
    };
    let fresh: Vec<_> = rec
        .cands
        .iter()
        .filter(|c| !old.cands.iter().any(|o| o.id == c.id))
        .cloned()
        .collect();
    if let Some(big) = bigger(
        &same_picture(&fresh, &img),
        (img.width(), img.height()),
        marked(rec),
    ) {
        rec.chosen = format!("cand:{}", big.id);
        rec.linked = false;
    }
}

/// ค่าที่ทำให้ปกออกมาต่างกัน · ไม่มีค่าครอปเต็มรูปคือสูงเต็มภาพตาม x w
fn frame(rec: &CoverRec) -> (u16, bool, bool, [f64; 5]) {
    match &rec.geo {
        Some(g) => (
            g.rotate,
            g.flip,
            matches!(g.mode.as_str(), "crop" | "free"),
            [g.x, g.y, g.w, g.h, g.tilt],
        ),
        None => (0, false, true, [rec.x.into(), 0.0, rec.w.into(), 1.0, 0.0]),
    }
}

/// เปลี่ยนแบบปกหรือกรอบแล้ว ปกที่จับคู่ไว้ไม่ใช่อันนี้ และยังไม่นับว่ายืนยัน ปุ่มยืนยันจึงกดได้อีก (BUGS ข้อ 748)
pub fn reopen_if_changed(old: &CoverRec, rec: &mut CoverRec, confirming: bool) {
    let (a, b) = (frame(old), frame(rec));
    let near = a.3.iter().zip(&b.3).all(|(p, q)| (p - q).abs() <= 0.0005);
    if old.chosen == rec.chosen && (a.0, a.1, a.2) == (b.0, b.1, b.2) && near {
        return;
    }
    rec.linked = false;
    rec.kept = false;
    rec.confirmed = confirming;
    (rec.spine, rec.spine_done) = (None, false);
}

/// หนังทุกไฟล์ของรายการปก ไม่ซ้ำ ไม่ว่าง (movie_id ก่อน)
pub fn all_ids(rec: &CoverRec) -> Vec<String> {
    let mut v: Vec<String> = vec![];
    for i in std::iter::once(&rec.movie_id).chain(rec.movie_ids.iter()) {
        let i = i.trim();
        if !i.is_empty() && !v.iter().any(|x| x == i) {
            v.push(i.to_string());
        }
    }
    v
}

/// รายการไฟล์ของรหัสนี้หลังเตรียมปกให้ movie_id · ไฟล์เดิมคงไว้ ไฟล์ใหม่ต่อท้าย (AUDIT-2026-12-12 ข้อ 9 · BUGS ข้อ 444.1)
pub fn merge_ids(old: Option<&CoverRec>, movie_id: &str) -> Vec<String> {
    let mut v = old.map(all_ids).unwrap_or_default();
    let movie_id = movie_id.trim();
    if !movie_id.is_empty() && !v.iter().any(|i| i == movie_id) {
        v.push(movie_id.to_string());
    }
    v
}

/// ใบเดียวกัน กรอบเดียวกันไหม
fn same_pick(a: &CoverRec, b: &CoverRec) -> bool {
    a.chosen == b.chosen && chosen_path(a) == chosen_path(b) && frame(a) == frame(b)
}

/// ระหว่างเตรียมปกคนเลือกใบ ครอป หรือยืนยันแถวนี้ไปแล้วไหม · seen แถวที่ตัวเตรียมอ่านไปตอนเริ่ม
fn touched(seen: Option<&CoverRec>, now: &CoverRec) -> bool {
    let hand = |r: &CoverRec| (r.picked, r.confirmed, r.method == "manual", frame(r));
    match seen {
        Some(s) => s.chosen != now.chosen || hand(s) != hand(now),
        None => is_manual(now) || now.picked,
    }
}

/// รวมแถวที่เตรียมเสร็จกับแถวล่าสุดในทะเบียน · โหลดรูปใช้หลายวินาที ระหว่างนั้นคนทำอะไรไว้ต้องอยู่ครบ (BUGS ข้อ 1526)
pub fn merge_prepared(seen: Option<&CoverRec>, now: &CoverRec, rec: &mut CoverRec) {
    let mut ids = all_ids(now);
    ids.extend(all_ids(rec));
    if touched(seen, now) {
        if has_choice(rec, &now.chosen) {
            rec.chosen.clone_from(&now.chosen);
            rec.picked = now.picked;
            carry(now, rec);
            (rec.spine, rec.spine_done) = (None, false);
        } else {
            // รอบใหม่ไม่มีใบที่คนเลือก แถวของคนชนะทั้งแถว
            *rec = now.clone();
        }
    }
    if same_pick(now, rec) && seen.is_some_and(|s| s.linked != now.linked) {
        rec.linked = now.linked;
    }
    let first = all_ids(rec).into_iter().next().unwrap_or_default();
    rec.movie_ids = vec![];
    for i in std::iter::once(first).chain(ids) {
        if !i.is_empty() && !rec.movie_ids.contains(&i) {
            rec.movie_ids.push(i);
        }
    }
}

/// จับคู่ปกขึ้นชั้นแล้ว · used แถวที่ใช้จับคู่จริง ระหว่างนั้นคนเปลี่ยนใบหรือกรอบ ชั้นยังเป็นของเก่า ไม่นับว่าจับคู่ (BUGS ข้อ 1526)
pub fn mark_linked(row: &mut CoverRec, used: &CoverRec) {
    if !same_pick(row, used) {
        return;
    }
    row.linked = true;
    row.ready.clear();
    (row.by_user, row.ask_over, row.kept) = (is_manual(row), false, false);
    if used.spine_done {
        row.spine.clone_from(&used.spine);
        row.spine_done = true;
    }
}
