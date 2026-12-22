//! เตรียมแทร็กก่อนแยก ชื่อแทร็ก ตรวจแทร็กกับข้อมูลไฟล์ และวางไฟล์ที่แยกเสร็จลงที่ปลายทาง
//! แยกจาก media/extract/mod.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R5 (BUGS ข้อ 977.5) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด
use super::*;

/// ชื่อแทร็กแบบหัวข้อ MediaInfo
pub(super) fn track_title(kind: &str, nth: usize) -> String {
    match kind {
        "video" => "Video".into(),
        "audio" => format!("Audio #{nth}"),
        "text" => format!("Text #{nth}"),
        _ => String::new(),
    }
}

/// ชื่อชิ้นแบบหัวข้อ MediaInfo บนจอ · Audio #2 · ไฟล์แนบใช้ชื่อของมัน · เดิมข้อความผิดพลาดบอกชนิดภาษาอังกฤษตัวเล็ก (audio) ไม่ตรงกับหัวข้อบนจอ (ผู้ช่วยตรวจสเปกเจอ)
pub(super) fn title_of(it: &Item) -> String {
    match it.kind.as_str() {
        "video" | "audio" | "text" => track_title(&it.kind, it.nth),
        "menu" => "Menu".into(),
        "tags" => "แท็ก".into(),
        "ogm" => "Chapter แบบ OGM".into(),
        "cue" => "CUE sheet".into(),
        "timestamps" => format!("เวลาของแต่ละเฟรม {}", track_title(track_kind(it), it.nth)),
        _ => it.name.clone().unwrap_or_default(),
    }
}

/// ปรับชิ้นให้ตรงกับไฟล์นี้ตอนแยกหลายไฟล์ · คืน None เมื่อไฟล์นี้ไม่มีชิ้นนั้น
pub(super) fn fit_item(j: &Value, info: &ExtractInfo, it: &Item) -> Option<Item> {
    let mut x = it.clone();
    match it.kind.as_str() {
        "menu" | "ogm" | "cue" => return info.chapters.then_some(x),
        "tags" => return info.tags.then_some(x),
        "video" | "audio" | "text" | "timestamps" => {}
        _ => return None,
    }
    let t = find_track(j, track_kind(it), it.nth)?;
    x.lang = short_lang(
        t["properties"]["language_ietf"]
            .as_str()
            .or(t["properties"]["language"].as_str())
            .unwrap_or(""),
    );
    if it.kind != "timestamps" {
        let raw = if is_raw_video(&it.ext) {
            Some(it.ext.as_str())
        } else {
            None
        };
        x.ext = ext_of_codec(
            &it.kind,
            t["properties"]["codec_id"].as_str().unwrap_or(""),
            raw,
        );
    }
    Some(x)
}

/// ชิ้นที่พร้อมแยกของไฟล์นี้ · None = แยกหลายไฟล์แล้วไฟล์นี้ไม่มีชิ้นนั้น
pub(crate) fn ready_item(
    j: Option<&Value>,
    info: &ExtractInfo,
    it: &Item,
    batch: bool,
    src_mkv: bool,
) -> Option<Item> {
    let fit = j.and_then(|j| fit_item(j, info, it));
    if batch {
        return fit;
    }
    let mut x = it.clone();
    // ไฟล์ MKV ไฟล์เดียวใช้ตารางนามสกุลเดียวกับแยกหลายไฟล์ (codec id ของ mkvmerge) ไม่ใช้ Format ของ MediaInfo (AUDIT 2026-12-12 ข้อ 45)
    if let Some(f) = fit {
        x.ext = f.ext;
    }
    // ภาษาที่หน้าจอส่งมาผ่านตารางกลางด้วย ไฟล์เดียวกับหลายไฟล์ได้รหัสเดียวกัน (German เป็น de · BUGS ข้อ 601.9.2 ①)
    x.lang = x.lang.as_deref().and_then(crate::media::lang::short);
    if !src_mkv {
        fix_ext_for_ffmpeg(&mut x);
    }
    Some(x)
}

pub enum Placed {
    /// ไฟล์ปลายทางที่ได้ · VobSub เรียง .idx ก่อน .sub
    Done(Vec<PathBuf>),
    Cancelled,
}

/// แยกหนึ่งชิ้นลงไฟล์ชั่วคราวแล้วย้ายเข้าชื่อจริงแบบไม่เขียนทับ · target ชื่อจริงของชิ้น (VobSub คือไฟล์ .sub ส่วน .idx อยู่ข้างกัน)
/// ย้ายไม่ครบ ลบไฟล์ที่ย้ายไปแล้วกับไฟล์ชั่วคราวที่เหลือ ไม่ทิ้งไว้ครึ่งคู่ (BUGS ข้อ 150)
pub fn place_item(
    tools: &Path,
    src: &Path,
    it: &Item,
    target: &Path,
    vobsub: bool,
    on: &dyn Fn(f64),
    stop: &dyn Fn() -> bool,
) -> Result<Placed, ToolFail> {
    let partial = partial_of(target, vobsub);
    let temps = if vobsub {
        vobsub_outputs(&partial)
    } else {
        vec![partial.clone()]
    };
    for t in &temps {
        let _ = std::fs::remove_file(t);
    }
    // จดไว้ ไฟดับกลางทางแล้วตอนเปิดครั้งหน้าลบไฟล์ที่แยกไม่เสร็จข้างหนัง (BUGS ข้อ 162.4)
    let _tracked: Vec<_> = temps
        .iter()
        .map(|t| crate::app::inflight::track(t, None, crate::app::inflight::Kind::Temp))
        .collect::<Result<_, _>>()?;
    let made = match extract_one(tools, src, it, &partial, on, stop)? {
        Done::Cancelled => return Ok(Placed::Cancelled),
        Done::Ok(made) => made,
    };
    Ok(Placed::Done(move_made(&made, target)?))
}
