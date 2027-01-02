//! ตัวช่วยของการทำไฟล์ใหม่ ไฟล์ Matroska ไหม ช่องปก ปกแนบใน MP4 แทร็กที่ MP4 ใส่ไม่ได้ ฝังฟอนต์ของซับ และแปลง VTT เป็น SRT
//! แยกจาก merge/run.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R4 (BUGS ข้อ 977.4) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด
use super::*;
use crate::app::finish::Trouble;

/// ไฟล์ Matroska ไหม (mkvextract ใช้ได้เฉพาะ Matroska) · ดูหัวไฟล์ EBML ไม่เชื่อนามสกุล
pub(crate) fn is_matroska(p: &Path) -> bool {
    use std::io::Read;
    let mut b = [0u8; 4];
    std::fs::File::open(p)
        .and_then(|mut f| f.read_exact(&mut b))
        .is_ok()
        && b == [0x1A, 0x45, 0xDF, 0xA3]
}

/// เลขสตรีมรูปปกที่ฝังในไฟล์ (attached_pic ของ ffprobe)
pub(crate) fn attached_pic_index(tools: &Path, p: &Path) -> Option<u64> {
    ffprobe_json(tools, p).ok().and_then(|j| {
        j["streams"].as_array().and_then(|a| {
            a.iter()
                .find(|s| s["disposition"]["attached_pic"].as_i64() == Some(1))
                .and_then(|s| s["index"].as_u64())
        })
    })
}

/// แทร็กนี้ทำให้ไฟล์ MP4 ไม่ได้ไหม · แทร็กที่ตั้งแปลงดูชนิดหลังแปลง · แทร็กในหนังแบบเพิ่มคู่ แทร็กเดิมยังอยู่ ต้องใส่ได้ด้วย
/// กติกาเดียวกับหน้าจอ (AvPage mp4Of) · เดิมดูชนิดเดิมเสมอ TrueHD ที่ตั้งแปลงแบบแทนที่ทำ MP4 ไม่ได้ (ผู้ช่วยตรวจขั้น 10 ข้อ 2)
pub fn mp4_unfit(t: &Track) -> bool {
    let orig_bad = t.mp4 == "no" || t.ff.is_none();
    match t.convert.as_ref().filter(|_| t.kind == "audio") {
        Some(spec) => {
            mp4_fit("audio", spec.probe_codec()).0 == "no" || (t.in_movie && t.pair && orig_bad)
        }
        None => orig_bad,
    }
}

/// ปกตั้ง (cover) หรือปกนอน (cover_land) ของไฟล์แนบชื่อนี้
pub(super) fn cover_slot(name: &str) -> Option<&'static str> {
    match crate::media::probe::att_stem(name).as_str() {
        "cover" => Some("cover"),
        "cover_land" => Some("cover_land"),
        _ => None,
    }
}

/// ฟอนต์ของซับ ASS ที่เลือกฝัง (fonts.rs · พี่กันสั่ง 8 พ.ย. 2569) · ชื่อไฟล์ซ้ำกับไฟล์แนบที่มีอยู่แล้วไม่ใส่ซ้ำ
/// แยกจาก produce ตอนแก้ AUDIT 2026-12-12 ข้อ 53 (produce ยาวเกิน 200 บรรทัด) เนื้อโค้ดยกมาทั้งก้อน
pub(super) fn embed_fonts(
    want: &[String],
    kept_atts: &[&Attachment],
    other_names: &[String],
    notes: &mut Vec<String>,
    untouched: &str,
) -> Result<Vec<NewCover>, ApplyProblem> {
    let mut fonts: Vec<NewCover> = vec![];
    for f in want {
        let p = PathBuf::from(f);
        let is_font = p.extension().is_some_and(|e| {
            crate::subtitle::fonts::FONT_EXT.contains(&e.to_string_lossy().to_lowercase().as_str())
        });
        if !is_font || !p.is_file() {
            return Err(fail(
                Trouble::Other,
                "หาไฟล์ฟอนต์ไม่เจอ",
                vec![
                    f.clone(),
                    "เอาฟอนต์นี้ออกจากการ์ดฟอนต์ หรือลากไฟล์ฟอนต์มาใหม่".into(),
                    untouched.into(),
                ],
            ));
        }
        let name = p
            .file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_default();
        let taken = kept_atts.iter().any(|a| a.name.eq_ignore_ascii_case(&name))
            || other_names.iter().any(|n| n.eq_ignore_ascii_case(&name))
            || fonts.iter().any(|c| c.name.eq_ignore_ascii_case(&name));
        if taken {
            notes.push(format!("ฟอนต์ {name} มีในไฟล์แนบอยู่แล้ว ไม่ใส่ซ้ำ"));
            continue;
        }
        fonts.push(NewCover {
            name,
            mime: crate::subtitle::fonts::mime_of(&p).into(),
            file: p,
            sha: String::new(),
        });
    }
    if !fonts.is_empty() {
        notes.push(format!(
            "ฝังฟอนต์ของซับ {} ไฟล์ {}",
            fonts.len(),
            fonts
                .iter()
                .map(|c| c.name.as_str())
                .collect::<Vec<_>>()
                .join(" ")
        ));
    }
    Ok(fonts)
}

/// ซับ VTT จากไฟล์แยก แปลงเป็น SRT ก่อนใส่ MKV · mkvmerge เก็บ VTT เป็น S_TEXT/WEBVTT ที่ ffmpeg 9 อ่านไม่ได้
/// (ลองแล้ว ffprobe ขึ้น unknown codec · โปรแกรมเล่นที่ใช้ ffmpeg เช่น mpv จะไม่เห็นซับ) · MP4 แปลงเป็น mov_text เองอยู่แล้ว
/// แยกจาก produce ตอนแก้ AUDIT 2026-12-12 ข้อ 53 (produce ยาวเกิน 200 บรรทัด) เนื้อโค้ดยกมาทั้งก้อน
pub(super) fn vtt_to_srt(
    tools: &Path,
    work: &Path,
    tracks: &mut [Track],
    guards: &mut Vec<crate::app::outfile::TempFile>,
    notes: &mut Vec<String>,
    untouched: &str,
) -> Result<(), ApplyProblem> {
    for t in tracks
        .iter_mut()
        .filter(|t| t.keep && !t.in_movie && t.codec == "webvtt")
    {
        let srt = work.join(format!(
            "merge-vtt-{}.srt",
            crate::cover::poster_image::unique()
        ));
        let args: Vec<OsString> = ["-hide_banner", "-nostdin", "-n", "-v", "error", "-i"]
            .iter()
            .map(OsString::from)
            .chain([OsString::from(&t.src)])
            .chain([
                "-map".into(),
                format!("0:{}", t.ff.unwrap_or(0)).into(),
                "-c:s".into(),
                "srt".into(),
            ])
            .chain([srt.as_os_str().to_owned()])
            .collect();
        let ok = run_tool_timeout(tools, "ffmpeg", &args, Duration::from_secs(120))
            .is_ok_and(|o| o.status.success());
        if !ok || !srt.exists() {
            return Err(fail(
                Trouble::Tool,
                "แปลงซับ VTT เป็น SRT ไม่สำเร็จ",
                vec![t.src.clone(), untouched.into()],
            ));
        }
        guards.push(scopeguard(srt.clone()));
        notes.push(format!(
            "ซับ {} แปลงเป็น SRT ก่อนใส่ MKV เพราะโปรแกรมเล่นหลายตัวยังไม่รู้จัก VTT ใน MKV",
            Path::new(&t.src)
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_default()
        ));
        t.src = srt.to_string_lossy().to_string();
        t.tid = 0;
        t.ff = Some(0);
        t.codec = "subrip".into();
        t.charset = Some("UTF-8".into());
    }
    Ok(())
}
