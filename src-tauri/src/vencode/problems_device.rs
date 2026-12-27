//! ไฟล์ใหม่เกินที่เครื่องเล่นปลายทางรับไหม (BUGS ข้อ 1075 · รายงานข้อ 15.1.2) · เตือนอย่างเดียว ไม่กันการเริ่ม
//! ข้อจำกัดอยู่ devices.rs ระดับของขนาดกับความเร็วอยู่ levels.rs · ทุกข้อบอกเลขที่เครื่องรับกับเลขของไฟล์ใหม่
use super::args::VideoJob;
use super::codecs::{chroma_label, making};
use super::devices::{self, Device, Plays};
use super::dynamic::plan::{self, Fate};
use super::fields::InUse;
use super::problems::Found;
use super::{containers, levels};
use crate::vencode::choice::RateMode;
use crate::vencode::text::{count_text, fps_text};

/// รายการที่เตือนของเครื่องหนึ่ง
struct Notes<'a> {
    found: &'a mut Found,
    name: &'a str,
}

impl Notes<'_> {
    fn say(&mut self, text: &str) {
        self.found.tell("device", format!("{} {text}", self.name));
    }
    /// most ไม่มีคือผู้ผลิตไม่ได้บอก
    fn over(&mut self, what: &str, now: f64, most: Option<f64>, unit: &str) {
        if let Some(most) = most.filter(|m| now > *m) {
            let (most, now) = (shown(most), shown(now));
            self.say(&format!("รับ{what}ไม่เกิน {most}{unit} ไฟล์ใหม่ {now}{unit}"));
        }
    }
}

fn shown(n: f64) -> String {
    if n.fract() == 0.0 && n >= 0.0 {
        count_text(n as u64)
    } else {
        fps_text(n)
    }
}

/// kbps คือบิตเรตของภาพที่ตั้งไว้หรือคิดจากขนาดไฟล์ ใช้เฉพาะโหมด bitrate กับ size
pub(super) fn check_device(f: &mut Found, v: &VideoJob, kbps: u32) {
    let id = v.spec.video.device.trim();
    if id.is_empty() {
        return;
    }
    let Some(device) = devices::find(id) else {
        return f.tell(
            "device",
            format!("ไม่รู้จักเครื่องเล่น {id} จึงตรวจให้ไม่ได้ เลือกเครื่องใหม่"),
        );
    };
    let mut notes = Notes {
        found: f,
        name: &device.name,
    };
    let Some(can) = device.codecs.get(kind(v)) else {
        let format = making(kind(v)).map_or(kind(v), |c| c.format);
        let known: Vec<&str> = device
            .codecs
            .keys()
            .filter_map(|c| Some(making(c)?.format))
            .collect();
        return notes.say(&format!("เล่น {format} ไม่ได้ เล่นได้ {}", known.join(" ")));
    };
    check_box(&mut notes, device, v);
    check_picture(&mut notes, can, v);
    check_light(&mut notes, can, v);
    if !v.codec.is_copy() {
        check_level(&mut notes, can, v);
        check_stream(&mut notes, can, v, kbps);
    }
}

/// ชนิดของภาพในไฟล์ใหม่ ชื่อแบบ ffprobe
fn kind<'a>(v: &'a VideoJob) -> &'a str {
    if v.codec.is_copy() {
        &v.src.video.codec
    } else {
        v.codec.codec
    }
}

fn check_box(notes: &mut Notes, device: &Device, v: &VideoJob) {
    let Some(can) = &device.containers else {
        return;
    };
    if v.container.id != "raw" && !can.iter().any(|c| c == v.container.id) {
        let labels: Vec<&str> = can
            .iter()
            .filter_map(|c| Some(containers::find(c)?.label))
            .collect();
        notes.say(&format!(
            "ไม่เล่นไฟล์ {} เล่นได้ {}",
            v.container.label,
            labels.join(" ")
        ));
    }
}

fn check_picture(notes: &mut Notes, can: &Plays, v: &VideoJob) {
    notes.over("", v.format.bits.into(), Some(can.bits.into()), " บิต");
    // ทุกโปรไฟล์ในรายการเก็บสีแบบ 4:2:0
    if matches!(v.format.chroma.as_str(), "422" | "444" | "rgb") {
        let chroma = chroma_label(&v.format.chroma);
        notes.say(&format!("รับสีแบบ 4:2:0 ไฟล์ใหม่ {chroma}"));
    }
    let size = v.picture().size();
    if let (Some(w), Some(h)) = (can.max_w, can.max_h)
        && (size.w.max(size.h) > w.max(h) || size.w.min(size.h) > w.min(h))
    {
        notes.say(&format!(
            "รับภาพไม่เกิน {w} × {h} ไฟล์ใหม่ {} × {}",
            size.w, size.h
        ));
    }
    let fps = v.pace().avg;
    // 23.976 กับ 24 ปัดเศษต่างกันได้
    let most = can.max_fps.filter(|m| fps > m * 1.0005);
    notes.over("ภาพ", fps, most, " เฟรมต่อวินาที");
    let main_only = can.profile == "Main" && kind(v) == "h264" && !v.codec.is_copy();
    if main_only && uses_high(v) {
        notes.say("รับโปรไฟล์ Main ไฟล์ใหม่จะเป็น High ตั้ง profile เป็น main");
    }
}

/// H.264 ของงานนี้จะเป็นโปรไฟล์ High ขึ้นไป · x264 ไม่ได้ตั้งไว้เลือกจากว่าใช้บล็อก 8x8 ไหม
fn uses_high(v: &VideoJob) -> bool {
    let Some(now) = InUse::of(v.codec, &v.spec.video) else {
        return false;
    };
    match now.get("profile").as_str() {
        "" => now.get("8x8dct") == "1",
        profile => profile.contains("high"),
    }
}

fn check_light(notes: &mut Notes, can: &Plays, v: &VideoJob) {
    let Some(can) = &can.hdr else { return };
    let kinds = light(v);
    if kinds.is_empty() || kinds.iter().any(|k| can.iter().any(|c| c == k)) {
        return;
    }
    if can.is_empty() {
        notes.say("เล่นภาพ HDR ไม่ได้ สีจะซีด เลือกแปลงเป็นภาพธรรมดา");
        return;
    }
    let label = |k: &str| match k {
        "hdr10" => "HDR10".to_string(),
        "hdr10plus" => "HDR10+".into(),
        "dv" => "Dolby Vision".into(),
        other => other.to_uppercase(),
    };
    let known: Vec<String> = can.iter().map(|c| label(c)).collect();
    notes.say(&format!("ไม่รับ {} รับ {}", label(kinds[0]), known.join(" ")));
}

/// แบบของ HDR ในไฟล์ใหม่ เรียงจากของจริงไปแบบที่เครื่องอ่านแทนได้ · ว่างคือภาพธรรมดา
fn light(v: &VideoJob) -> &'static [&'static str] {
    let src = &v.src.video;
    if !src.is_hdr() || v.picture().makes_sdr() {
        return &[];
    }
    let kept = |kind: &str| {
        let mut rows = plan::rows(v).into_iter();
        rows.any(|r| r.kind == kind && r.fate != Fate::Drop)
    };
    let hlg = src.transfer == "arib-std-b67";
    match (kept("dv"), kept("plus")) {
        // ไม่มีภาพ HDR10 ข้างใน เครื่องที่ไม่มี Dolby Vision อ่านแทนไม่ได้
        (true, _) if plan::own_colors(&src.dv) => &["dv"],
        (true, _) if hlg => &["dv", "hlg"],
        (true, true) => &["dv", "hdr10plus", "hdr10"],
        (true, false) => &["dv", "hdr10"],
        (false, true) => &["hdr10plus", "hdr10"],
        (false, false) if hlg => &["hlg"],
        (false, false) => &["hdr10"],
    }
}

fn check_level(notes: &mut Notes, can: &Plays, v: &VideoJob) {
    let Some(top) = can.level_for(v.container.id) else {
        return;
    };
    let Some(limit) = levels::number(top) else {
        return;
    };
    let above = |level: &str| levels::number(level).is_some_and(|n| n > limit);
    let now = InUse::of(v.codec, &v.spec.video);
    let get = |name: &str| now.as_ref().map(|n| n.get(name)).unwrap_or_default();
    let asked = [get("level"), get("level-idc")]
        .into_iter()
        .find(|l| levels::number(l).is_some());
    if let Some(asked) = asked.as_ref().filter(|l| above(l)) {
        return notes.say(&format!("รับ level ไม่เกิน {top} ที่ตั้งไว้ {asked}"));
    }
    let size = v.picture().size();
    let (size, fps) = ((size.w, size.h), v.pace().avg);
    let picture = format!("ภาพ {} × {}", size.0, size.1);
    if let Some(need) = levels::lowest(v.codec.codec, size, fps).filter(|l| above(l)) {
        return notes.say(&format!(
            "รับ level ไม่เกิน {top} {picture} ที่ {} เฟรมต่อวินาทีต้องใช้ {need}",
            fps_text(fps)
        ));
    }
    // ตั้ง level ไว้แล้วไม่ได้ตั้ง ref เอง ffmpeg ลดเฟรมอ้างอิงของ x264 ให้พอดี (ลองแล้ว)
    let fitted =
        v.codec.id == "x264" && asked.is_some() && !v.spec.video.params.contains_key("ref");
    if let Some(refs) = refs(now.as_ref()).filter(|_| !fitted)
        && let Some(most) = levels::most_refs(v.codec.codec, top, size)
        && refs > f64::from(most)
    {
        notes.say(&format!(
            "รับ level ไม่เกิน {top} ซึ่ง{picture} ใช้เฟรมอ้างอิงได้ไม่เกิน {most} ตอนนี้ {refs} ลด ref หรือตั้ง level"
        ));
    }
    let cap = v.spec.video.rate.max_kbps;
    if let Some(most) = levels::most_kbps(v.codec.codec, top).filter(|m| cap > *m) {
        notes.say(&format!(
            "รับ level ไม่เกิน {top} ซึ่งเพดานบิตเรตไม่เกิน {} kbps ที่ตั้งไว้ {}",
            count_text(most.into()),
            count_text(cap.into())
        ));
    }
}

/// จำนวนเฟรมอ้างอิงที่ใช้จริง ไม่รู้ได้ None
fn refs(now: Option<&InUse>) -> Option<f64> {
    let now = now?;
    now.number("ref").or_else(|| now.number("refs"))
}

fn check_stream(notes: &mut Notes, can: &Plays, v: &VideoJob, kbps: u32) {
    let now = InUse::of(v.codec, &v.spec.video);
    let most = |n: Option<u32>| n.map(f64::from);
    if let Some(refs) = refs(now.as_ref()) {
        notes.over("เฟรมอ้างอิง", refs, most(can.refs), " เฟรม");
    }
    let between = now
        .as_ref()
        .and_then(|n| n.number("bframes").or_else(|| n.number("bf")));
    if let Some(between) = between {
        notes.over(" B-frame ติดกัน", between, most(can.bframes), " เฟรม");
    }
    let r = &v.spec.video.rate;
    let aimed = if matches!(r.mode, RateMode::Bitrate | RateMode::Size) {
        kbps
    } else {
        0
    };
    let highest = aimed.max(r.max_kbps);
    notes.over("บิตเรต", highest.into(), most(can.max_kbps), " kbps");
    if let Some(limit) = can.max_kbps.filter(|m| r.max_kbps == 0 && highest <= *m) {
        notes.say(&format!(
            "รับบิตเรตไม่เกิน {} kbps ยังไม่ได้ตั้งเพดาน ฉากที่ภาพซับซ้อนอาจเกิน",
            count_text(limit.into())
        ));
    }
    let buffer = if r.max_kbps > 0 && r.buf_kbps == 0 {
        r.max_kbps
    } else {
        r.buf_kbps
    };
    notes.over("บัฟเฟอร์", buffer.into(), most(can.buf_kbps), " kbps");
}

#[cfg(test)]
#[path = "problems_device_tests.rs"]
mod tests;
