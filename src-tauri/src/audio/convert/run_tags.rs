//! แท็กกับรูปปกของไฟล์เสียงที่แปลง ดึงปก อาร์กิวเมนต์แท็กของตัวแปลง และใส่ข้อมูลเพลงหลังแปลง
//! แยกจาก run_steps.rs ตอนเกิน 450 บรรทัด (BUGS ข้อ 1268) · เนื้อโค้ดเดิมทุกบรรทัด
use super::*;
use crate::app::outfile::Run;

/// รูปปกที่ดึงออกมาแล้ว ไฟล์ชั่วคราวกับเนื้อรูป
pub(in crate::audio::convert) type Cover = Option<(PathBuf, Vec<u8>)>;

/// รูปปกสำหรับ opusenc กับแท็ก APEv2 ดึงลงโฟลเดอร์ชั่วคราว · คืนรูป ตัวลบไฟล์ และคำบอกเมื่อดึงไม่ได้
/// เดิมดึงไม่ได้แล้วเงียบ จอบอกว่าไม่มีรูปปกทั้งที่ต้นฉบับมี (BUGS ข้อ 1534)
pub(in crate::audio::convert) fn cover_for_tags(
    (tools, src): (&Path, &Path),
    work: &Path,
    cover: Option<&CoverInfo>,
) -> (Cover, Option<TempFile>, Option<String>) {
    let Some(cover) = cover else {
        return (None, None, None);
    };
    let file = work.join(format!(
        "conv-cover-{}.{}",
        crate::cover::poster_image::unique(),
        cover_ext(&cover.codec)
    ));
    let held = scopeguard(file.clone());
    let got = cover_bytes(tools, src, cover.stream).and_then(|bytes| {
        std::fs::write(&file, &bytes).map_err(|e| e.to_string())?;
        Ok(bytes)
    });
    match got {
        Ok(bytes) => (Some((file, bytes)), Some(held), None),
        Err(why) => {
            let note = format!("ดึงรูปปกจากต้นฉบับไม่ได้ ไฟล์ใหม่ไม่มีรูปปก {why}");
            (None, None, Some(note))
        }
    }
}

/// ค่าความดังที่วัดจากเสียงเดิม ใช้กับเสียงที่ดังเปลี่ยนไปแล้วไม่ได้ โปรแกรมเล่นจะปรับซ้ำ
const OLD_GAIN: [&str; 6] = [
    "replaygain_track_gain",
    "replaygain_track_peak",
    "replaygain_album_gain",
    "replaygain_album_peak",
    "r128_track_gain",
    "r128_album_gain",
];

/// เสียงใหม่ดังไม่เท่าเดิมไหม · เปลี่ยนความเร็วกับอัตราสุ่มดังเท่าเดิม
pub(in crate::audio::convert) fn louder(spec: &EncodeSpec) -> bool {
    spec.gain.abs() > 1e-9 || spec.loudnorm || !spec.polish.is_off() || spec.channels.is_some()
}

/// เอาค่าความดังเก่าออกจากข้อมูลเพลง · คืนคำบอกเมื่อมีให้เอาออก (BUGS ข้อ 1526)
pub(in crate::audio::convert) fn drop_old_gain(f: &mut AudioFile) -> Option<String> {
    let before = f.tags.len();
    f.tags
        .retain(|t| !OLD_GAIN.contains(&t.key.to_lowercase().as_str()));
    (f.tags.len() < before)
        .then(|| "เอาค่า ReplayGain เดิมออก เพราะเสียงใหม่ดังไม่เท่าเดิม ให้โปรแกรมเล่นวัดใหม่".into())
}

/// ให้ ffmpeg ที่คัดลอกข้อมูลเพลงทั้งก้อน ลบค่าความดังเก่า
pub(in crate::audio::convert) fn forget_gain(args: &mut Vec<String>) {
    let blank = OLD_GAIN.iter();
    let blank = blank.flat_map(|key| ["-metadata".to_string(), format!("{key}=")]);
    insert_before(args, "-n", blank.collect());
}

/// Windows รับคำสั่งยาวราวสามหมื่นตัวอักษร เนื้อเพลงยาวมากใส่ทางคำสั่งไม่ได้
const ROOM: usize = 24_000;

/// ชื่อช่องที่ Opus กับ APEv2 รับ เป็นอักษรอังกฤษล้วน
fn plain_name(key: &str) -> bool {
    key.len() >= 2 && key.bytes().all(|b| (0x20..0x7F).contains(&b) && b != b'=')
}

/// แยกช่องที่ใส่ได้กับชื่อช่องที่ใส่ไม่ได้ · room ที่ว่างรวมของค่าทุกช่อง
fn fits(tags: &[Tag], room: usize) -> (Vec<&Tag>, Vec<&str>) {
    let (mut used, mut kept, mut left) = (0, vec![], vec![]);
    for t in tags {
        let size = t.key.len() + t.value.encode_utf16().count() + 20;
        if plain_name(&t.key) && used + size <= room {
            used += size;
            kept.push(t);
        } else {
            left.push(t.key.as_str());
        }
    }
    (kept, left)
}

fn left_note(left: &[&str]) -> Option<String> {
    let names = left.join(" ");
    (!left.is_empty()).then(|| format!("ข้อมูลเพลงที่ไฟล์ชนิดนี้เก็บไม่ได้ ไม่ติดไปด้วย {names}"))
}

/// ชนิดที่โปรแกรมใส่ข้อมูลเพลงเอง ให้ ffmpeg ไม่ส่งข้อมูลเพลง · Opus ส่งแท็กกับรูปปกให้ opusenc
pub(super) fn add_tag_args(
    plan: &mut encode::Plan,
    f: &AudioFile,
    cover_file: Option<&(PathBuf, Vec<u8>)>,
    own_tag: bool,
    opus_native: bool,
) {
    if own_tag || opus_native {
        insert_before(
            &mut plan.steps[0].args,
            "-vn",
            vec!["-map_metadata".into(), "-1".into()],
        );
    }
    if opus_native && plan.steps.len() > 1 {
        let mut add = vec![];
        for t in fits(&f.tags, ROOM).0 {
            add.extend([
                "--comment".to_string(),
                format!("{}={}", vorbis_key(&t.key), t.value),
            ]);
        }
        if let Some((p, _)) = cover_file {
            add.extend(["--picture".to_string(), p.to_string_lossy().to_string()]);
        }
        insert_before(&mut plan.steps[1].args, "-", add);
    }
}

/// ข้อมูลเพลงที่ใส่ลงไฟล์ใหม่
pub(super) struct Meta<'a> {
    pub(super) req: &'a ConvReq,
    pub(super) f: &'a AudioFile,
    pub(super) codec: &'a str,
    pub(super) has_meta: bool,
    pub(super) partial: &'a Path,
    pub(super) dir: &'a Path,
    pub(super) stem: &'a str,
    pub(super) ext: &'a str,
    pub(super) cover_file: Option<&'a (PathBuf, Vec<u8>)>,
    pub(super) opus_native: bool,
    pub(super) own_tag: bool,
    /// เสียงดังไม่เท่าเดิม ค่าความดังเก่าใช้ไม่ได้
    pub(super) louder: bool,
}

/// ผลของการใส่ข้อมูลเพลง จำนวนแท็ก ใส่ปกได้ไหม ไฟล์ที่ได้ และตัวลบไฟล์ชั่วคราวรอบสอง
pub(super) type MetaOut = (
    usize,
    bool,
    PathBuf,
    Option<(TempFile, Option<crate::app::inflight::Tracked>)>,
);

/// ใส่ข้อมูลเพลงกับรูปปก · FLAC MP3 M4A ให้ ffmpeg คัดลอกเสียงพร้อมข้อมูล · Opus ใส่ไปตอนแปลงแล้ว · WavPack APE TAK เขียนแท็ก APEv2 เอง
pub(super) fn add_meta(c: &Ctx, m: &Meta, notes: &mut Vec<String>) -> MetaOut {
    let Meta {
        req,
        f,
        codec,
        has_meta,
        partial,
        dir,
        stem,
        ext,
        cover_file,
        opus_native,
        own_tag,
        louder,
    } = *m;
    let mut tags_n = 0usize;
    let mut cover_ok = false;
    let mut final_tmp = partial.to_path_buf();
    let mut _g3 = None;
    if remux_kind(codec) && has_meta {
        let p2 = dir.join(format!(
            "{stem}.partial-{}.{ext}",
            crate::cover::poster_image::unique()
        ));
        _g3 = Some((
            scopeguard(p2.clone()),
            crate::app::inflight::track(&p2, None, crate::app::inflight::Kind::Temp)
                .map_err(|why| crate::app::actlog::note("จดไฟล์ทำค้างไม่ได้", &why))
                .ok(),
        ));
        let cover_fits = f
            .cover
            .as_ref()
            .is_some_and(|c| matches!(c.codec.as_str(), "mjpeg" | "png"));
        let try_once = |with_cover: bool| -> Result<(), String> {
            let _ = std::fs::remove_file(&p2);
            let mut a = remux_args(
                &partial.to_string_lossy(),
                &req.path,
                &p2.to_string_lossy(),
                codec,
                f,
                with_cover,
            );
            if louder {
                forget_gain(&mut a);
            }
            // ฟังตัวหยุดระหว่างคัดลอกเสียงลงไฟล์ชั่วคราวที่สอง · ปิดโปรแกรมแล้วงานจบเอง ลบไฟล์ทำค้างได้ (ผู้ช่วยตรวจขั้น 10 ข้อ 10 · เดิมรอได้ถึง 600 วินาที)
            let a: Vec<std::ffi::OsString> = a.iter().map(std::ffi::OsString::from).collect();
            match crate::app::outfile::run_live(c.tools, "ffmpeg", &a, c.stop, &mut |_| {})? {
                Run::Cancelled => Err("หยุดแล้ว".into()),
                Run::Done(st, _) if tool_succeeded("ffmpeg", &st) => Ok(()),
                Run::Done(st, said) => {
                    let lines = crate::app::tools::tool_lines(&said);
                    Err(crate::app::tools::explain_fail("ffmpeg", &lines, Some(&st)).line())
                }
            }
        };
        // บอกเหตุด้วย ไดรฟ์เต็มกับรูปเสียแก้คนละอย่าง (BUGS ข้อ 1534)
        match try_once(cover_fits) {
            Ok(()) => {
                cover_ok = cover_fits;
                tags_n = f.tags.len();
                final_tmp.clone_from(&p2);
            }
            Err(why) if cover_fits && try_once(false).is_ok() => {
                tags_n = f.tags.len();
                final_tmp.clone_from(&p2);
                notes.push(format!("ใส่รูปปกไม่ได้ ใส่แค่ข้อมูลเพลง {why}"));
            }
            Err(why) => notes.push(format!("ใส่ข้อมูลเพลงกับรูปปกไม่ได้ ไฟล์ใหม่ไม่มีข้อมูลเพลง {why}")),
        }
        if f.cover.is_some() && !cover_fits {
            notes.push(format!(
                "รูปปกเดิมเป็น {} ไฟล์ชนิดนี้เก็บได้แค่ JPG กับ PNG",
                f.cover
                    .as_ref()
                    .map(|c| c.codec.to_uppercase())
                    .unwrap_or_default()
            ));
        }
    } else if codec == "opus" {
        let (kept, left) = fits(&f.tags, ROOM);
        tags_n = f.tags.len();
        if opus_native {
            tags_n = kept.len();
            notes.extend(left_note(&left));
            cover_ok = cover_file.is_some();
        } else if f.cover.is_some() {
            notes.push("Opus ที่แปลงด้วย ffmpeg ใส่รูปปกไม่ได้  ถ้าอยากได้รูปปกให้ใช้ตัวต้นฉบับ opusenc".into());
        }
    } else if own_tag && has_meta {
        if crate::audio::ape::has_ape_tag(&final_tmp) {
            notes.push("ตัวแปลงเขียนข้อมูลเพลงไว้แล้ว ไม่เขียนซ้อน".into());
        } else {
            let (kept, left) = fits(&f.tags, usize::MAX);
            notes.extend(left_note(&left));
            let mut items: Vec<crate::audio::ape::ApeItem> = kept
                .iter()
                .map(|t| crate::audio::ape::ApeItem {
                    key: ape_key(&t.key),
                    value: t.value.as_bytes().to_vec(),
                    binary: false,
                })
                .collect();
            if let Some((p, b)) = cover_file {
                let mut v = format!(
                    "cover.{}",
                    p.extension()
                        .map_or_else(|| "jpg".into(), |e| e.to_string_lossy().to_string())
                )
                .into_bytes();
                v.push(0);
                v.extend_from_slice(b);
                items.push(crate::audio::ape::ApeItem {
                    key: "Cover Art (Front)".into(),
                    value: v,
                    binary: true,
                });
            }
            match crate::audio::ape::append_tag(&final_tmp, &items) {
                Ok(()) => {
                    tags_n = kept.len();
                    cover_ok = cover_file.is_some();
                }
                Err(e) => notes.push(e),
            }
        }
    } else if has_meta && matches!(codec, "ac3" | "eac3") {
        notes.push(format!(
            "{} ไม่มีที่เก็บข้อมูลเพลงกับรูปปก",
            if codec == "ac3" { "AC-3" } else { "E-AC-3" }
        ));
    }
    (tags_n, cover_ok, final_tmp, _g3)
}
