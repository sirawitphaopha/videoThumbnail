//! ขั้นย่อยของการทำไฟล์ใหม่ (produce) ไฟล์บทที่แก้ รูปปกใหม่ ไฟล์แนบที่เก็บ ปกของ MP4 ข้อความเตือนของ MP4 ความคืบหน้า และข้อความเมื่อเครื่องมือล้ม
//! แยกจาก merge/run.rs ตอนแยกฟังก์ชันที่ยาวเกิน 200 บรรทัด (BUGS ข้อ 980) · เนื้อโค้ดแต่ละขั้นเดิมทุกบรรทัด ต่างแค่รับค่าทางพารามิเตอร์
use super::*;
use crate::app::outfile::TempFile;

/// บทที่แก้ในหน้าต่างดูและแก้บท เขียนเป็นไฟล์บทในโฟลเดอร์ชั่วคราว · ไม่ได้แก้บทคืน None
pub(super) fn chapter_file(
    work: &Path,
    req: &MergeReq,
    movie_duration: Option<f64>,
    guards: &mut Vec<TempFile>,
    untouched: &str,
) -> Result<Option<PathBuf>, ApplyProblem> {
    let mp4 = req.output == "mp4";
    Ok(match &req.chapters {
        Some(chs) if !chs.is_empty() => {
            let f = work.join(format!(
                "merge-chap-{}.txt",
                crate::cover::poster_image::unique()
            ));
            let text = if mp4 {
                crate::media::chapters::ffmetadata_text(chs, movie_duration)
            } else {
                crate::media::chapters::ogm_text(chs)
            };
            std::fs::write(&f, text).map_err(|e| {
                fail(
                    "other",
                    "เขียนไฟล์บทที่แก้ไม่ได้",
                    vec![e.to_string(), untouched.into()],
                )
            })?;
            guards.push(scopeguard(f.clone()));
            Some(f)
        }
        _ => None,
    })
}

/// รูปปกใหม่เขียนลงโฟลเดอร์ชั่วคราว
pub(super) fn write_new_covers(
    work: &Path,
    req: &MergeReq,
    new_covers: &HashMap<String, (Vec<u8>, String)>,
    guards: &mut Vec<TempFile>,
    untouched: &str,
) -> Result<Vec<NewCover>, ApplyProblem> {
    let mut covers: Vec<NewCover> = vec![];
    for (slot, plan) in [
        ("cover", &req.covers.portrait),
        ("cover_land", &req.covers.land),
    ] {
        if plan != "new" {
            continue;
        }
        let Some((bytes, fmt)) = new_covers.get(slot) else {
            return Err(fail(
                "nocover",
                "ยังไม่ได้ใส่รูปปก",
                vec![
                    format!(
                        "ช่อง{} ตั้งว่าใช้รูปใหม่ แต่ยังไม่มีรูป",
                        if slot == "cover" {
                            "ปกตั้ง"
                        } else {
                            "ปกนอน"
                        }
                    ),
                    untouched.into(),
                ],
            ));
        };
        let fmt = if fmt == "png" { "png" } else { "jpg" };
        let file = work.join(format!(
            "merge-{slot}-{}.{fmt}",
            crate::cover::poster_image::unique()
        ));
        std::fs::write(&file, bytes)
            .map_err(|e| fail("other", "เขียนรูปปกไม่ได้", vec![e.to_string()]))?;
        guards.push(scopeguard(file.clone()));
        covers.push(NewCover {
            name: format!("{slot}.{fmt}"),
            mime: if fmt == "png" {
                "image/png".into()
            } else {
                "image/jpeg".into()
            },
            file,
            sha: crate::media::probe::hex(&Sha256::digest(bytes)),
        });
    }
    Ok(covers)
}

/// ไฟล์แนบของหนังที่เก็บไว้ · ปกช่องที่ใส่ใหม่หรือเลือกเอาออกไม่เก็บ พร้อมจดว่าเปลี่ยนหรือเอาปกออก
pub(super) fn kept_attachments<'a>(
    req: &MergeReq,
    movie_atts: &'a [Attachment],
    covers: &[NewCover],
    notes: &mut Vec<String>,
) -> Vec<&'a Attachment> {
    let drop_slot = |slot: &str| {
        if slot == "cover" {
            req.covers.portrait != "keep"
        } else {
            req.covers.land != "keep"
        }
    };
    let kept_atts: Vec<&Attachment> = movie_atts
        .iter()
        .filter(|a| cover_slot(&a.name).is_none_or(|s| !drop_slot(s)))
        .collect();
    for a in movie_atts
        .iter()
        .filter(|a| cover_slot(&a.name).is_some_and(drop_slot))
    {
        let replaced = covers
            .iter()
            .any(|c| cover_slot(&c.name) == cover_slot(&a.name));
        notes.push(if replaced {
            format!("รูปปก {} เดิมเปลี่ยนเป็นรูปใหม่", a.name)
        } else {
            format!("เอารูปปก {} ออก", a.name)
        });
    }
    kept_atts
}

/// ไฟล์แนบของไฟล์ที่เพิ่ม (เช่น MKS ที่มีฟอนต์ของซับ) ไม่เอารูปปก · คืนเลขไฟล์แนบตามไฟล์ กับชื่อทั้งหมด
pub(super) fn other_attachments(
    tools: &Path,
    req: &MergeReq,
    tracks: &[Track],
) -> (HashMap<String, Vec<u64>>, Vec<String>) {
    let mut other_atts: HashMap<String, Vec<u64>> = HashMap::new();
    let mut other_names: Vec<String> = vec![];
    for src in inputs_of(&req.movie, tracks).iter().skip(1) {
        let ext = Path::new(src)
            .extension()
            .map(|e| e.to_string_lossy().to_lowercase())
            .unwrap_or_default();
        if matches!(ext.as_str(), "mkv" | "mka" | "mks" | "mk3d" | "webm")
            && let Ok(j) = mkv_json(tools, Path::new(src))
        {
            let keep: Vec<Attachment> = attachments_of(&j)
                .into_iter()
                .filter(|a| cover_slot(&a.name).is_none())
                .collect();
            other_names.extend(keep.iter().map(|a| a.name.clone()));
            other_atts.insert(src.clone(), keep.iter().map(|a| a.id).collect());
        }
    }
    (other_atts, other_names)
}

/// รูปปกของไฟล์ MP4 เก็บได้รูปเดียว ใช้ปกตั้ง · ปกใหม่ ปกเดิมที่ดึงจาก MKV หรือสตรีมปกของ MP4 เดิม · หนังมีปกแต่ดึงไม่ได้ไม่รวม
pub(super) fn mp4_cover(
    tools: &Path,
    work: &Path,
    req: &MergeReq,
    covers: &[NewCover],
    kept_atts: &[&Attachment],
    guards: &mut Vec<TempFile>,
    untouched: &str,
) -> Result<Option<Mp4Cover>, ApplyProblem> {
    let movie = Path::new(&req.movie);
    Ok(
        if let Some(c) = covers.iter().find(|c| c.name.starts_with("cover.")) {
            Some(Mp4Cover::File(c.file.clone()))
        } else if req.covers.portrait == "keep" {
            // mkvmerge รายงานปกที่ฝังใน MP4 เป็นไฟล์แนบชื่อ cover.jpg ด้วย แต่ mkvextract เปิดได้เฉพาะ Matroska
            // (ผู้ช่วยตรวจขั้น 10 ข้อ 1 · ลองแล้ว mkvextract กับ MP4 ตอบ Not a valid Matroska file รหัส 2 · เดิมปกหายเงียบ ตรวจไฟล์ใหม่ผ่าน)
            let had_cover = kept_atts
                .iter()
                .any(|a| cover_slot(&a.name) == Some("cover"));
            let found = if let Some(a) = kept_atts
                .iter()
                .find(|a| cover_slot(&a.name) == Some("cover"))
                .filter(|_| is_matroska(movie))
            {
                // ปกเดิมที่เป็นไฟล์แนบของ MKV ดึงออกมาเป็นไฟล์ก่อน
                let out = work.join(format!(
                    "merge-oldcover-{}.{}",
                    crate::cover::poster_image::unique(),
                    Path::new(&a.name)
                        .extension()
                        .map_or_else(|| "jpg".into(), |e| e.to_string_lossy().to_string())
                ));
                let mut target = OsString::from(format!("{}:", a.id));
                target.push(out.as_os_str());
                let ok = run_tool_timeout(
                    tools,
                    "mkvextract",
                    [movie.as_os_str(), OsStr::new("attachments"), &target],
                    Duration::from_secs(120),
                )
                .is_ok_and(|r| tool_succeeded("mkvextract", &r.status));
                guards.push(scopeguard(out.clone()));
                ok.then(|| mp4_picture(tools, out, guards))
                    .flatten()
                    .map(Mp4Cover::File)
            } else {
                // หนัง MP4 MOV ที่มีปกฝังอยู่แล้ว ใช้สตรีมรูปปกของ ffprobe
                attached_pic_index(tools, movie).map(Mp4Cover::Stream)
            };
            // หนังมีปกแต่ดึงไม่ได้ ไม่ทำต่อเงียบ ๆ ให้ปกหายจากไฟล์ใหม่
            if had_cover && found.is_none() {
                return Err(fail(
                    "tool",
                    "ดึงรูปปกเดิมของหนังไม่ได้",
                    vec![
                        "ไม่ได้รวม เพื่อไม่ให้ปกหายจากไฟล์ใหม่".into(),
                        "เลือกเอาปกออก หรือใส่รูปปกใหม่ แล้วรวมอีกครั้ง".into(),
                        untouched.into(),
                    ],
                ));
            }
            found
        } else {
            None
        },
    )
}

/// MP4 เก็บปกได้แค่ JPEG กับ PNG
fn mp4_takes(name: &str) -> bool {
    let ext = crate::cover::poster_image::ext_of(Path::new(name));
    crate::cover::poster_image::ATTACHABLE.contains(&ext.as_str())
}

/// รูปปกเดิมในชนิดที่ MP4 รับ · WebP GIF BMP แปลงเป็น JPEG คุณภาพสูงสุดภาพเดียว เดิมส่งตรงแล้วงานรวมล้มทั้งงาน (BUGS ข้อ 1505 · รายงานตรวจรวมข้อ 87)
/// แปลงไม่ได้คืน None ผู้เรียกบอกว่าดึงปกไม่ได้และไม่ทำต่อ
fn mp4_picture(tools: &Path, raw: PathBuf, guards: &mut Vec<TempFile>) -> Option<PathBuf> {
    if mp4_takes(&raw.to_string_lossy()) {
        return Some(raw);
    }
    let out = raw.with_extension("jpg");
    guards.push(scopeguard(out.clone()));
    let words = |s: &'static str| s.split(' ').map(OsString::from);
    let args = words("-v error -nostdin -y -i")
        .chain([raw.into_os_string()])
        .chain(words("-frames:v 1 -q:v 1 -qmin 1 -pix_fmt yuvj444p"))
        .chain([out.clone().into_os_string()]);
    run_tool_timeout(tools, "ffmpeg", args, Duration::from_secs(60))
        .is_ok_and(|r| tool_succeeded("ffmpeg", &r.status) && out.is_file())
        .then_some(out)
}

/// ข้อความเตือนของ MP4 ปกนอน ไฟล์แนบ ฟอนต์ ป้ายภาษาต้นฉบับ และซับหลัก
pub(super) fn mp4_notes(
    req: &MergeReq,
    covers: &[NewCover],
    kept_atts: &[&Attachment],
    other_names: &[String],
    tracks: &[Track],
    notes: &mut Vec<String>,
) {
    if covers.iter().any(|c| c.name.starts_with("cover_land"))
        || kept_atts
            .iter()
            .any(|a| cover_slot(&a.name) == Some("cover_land"))
    {
        notes.push("MP4 เก็บรูปปกได้รูปเดียว ใช้ปกตั้ง ปกนอนไม่ได้ใส่".into());
    }
    if req.covers.portrait == "keep"
        && let Some(a) = kept_atts
            .iter()
            .find(|a| cover_slot(&a.name) == Some("cover") && !mp4_takes(&a.name))
    {
        notes.push(format!(
            "MP4 เก็บปกได้เฉพาะ JPEG กับ PNG ปกเดิม {} จึงแปลงเป็น JPEG",
            a.name
        ));
    }
    if kept_atts.iter().any(|a| cover_slot(&a.name).is_none())
        || !other_names.is_empty()
        || !req.fonts.is_empty()
    {
        notes.push("MP4 เก็บไฟล์แนบไม่ได้ ฟอนต์ของซับไม่ได้ใส่".into());
    }
    // ธง forced กับป้ายพิเศษอื่นส่งให้ ffmpeg แล้ว (args::mp4_disposition) · ป้ายภาษาต้นฉบับ MP4 ไม่มีที่เก็บ บอกในผล (AUDIT 2026-12-12 ข้อ 53)
    if tracks.iter().any(|t| t.keep && t.original) {
        notes.push("MP4 เก็บป้ายภาษาต้นฉบับไม่ได้ ป้ายนี้หายในไฟล์ใหม่".into());
    }
    // MP4 ตั้งแทร็กแรกของแต่ละชนิดเป็นหลักเอง เมื่อไม่ได้เลือกแทร็กหลักของชนิดนั้น (กติกาของตัวเขียน MP4 ใน ffmpeg)
    if tracks.iter().any(|t| t.keep && t.kind == "subtitle")
        && !tracks
            .iter()
            .any(|t| t.keep && t.kind == "subtitle" && t.default)
    {
        notes.push("ไม่ได้เลือกซับหลัก MP4 ตั้งซับแรกเป็นหลักเอง โปรแกรมเล่นบางตัวจะเปิดซับนี้ให้".into());
    }
}

/// เปอร์เซ็นต์จากบรรทัดของ mkvmerge หรือ ffmpeg · บรรทัดผิดพลาดจดไว้ใน tool_errors
pub(super) fn progress_of(l: &str, total: f64, tool_errors: &mut Vec<String>) -> Option<f64> {
    if let Some(p) = l
        .strip_prefix("#GUI#progress ")
        .and_then(|v| v.trim_end_matches('%').parse::<f64>().ok())
    {
        Some(p)
    } else if let Some(us) = l
        .strip_prefix("out_time_us=")
        .and_then(|v| v.parse::<f64>().ok())
    {
        (total > 0.0).then(|| (us / 1e6 / total * 100.0).clamp(0.0, 100.0))
    } else {
        if l.starts_with("#GUI#error") || l.starts_with("Error:") {
            tool_errors.push(l.to_string());
        }
        None
    }
}

/// ข้อความเมื่อเครื่องมือรวมไฟล์ล้ม ใช้บรรทัดผิดพลาดแรก หรือบรรทัดแรกของ stderr
pub(super) fn tool_failed(
    tool_errors: &[String],
    stderr: &str,
    mp4: bool,
    untouched: &str,
) -> ApplyProblem {
    let msg = tool_errors
        .first()
        .cloned()
        .or_else(|| {
            stderr
                .lines()
                .find(|l| !l.trim().is_empty())
                .map(String::from)
        })
        .unwrap_or_default();
    fail(
        "tool",
        if mp4 {
            "รวมเป็น MP4 ไม่สำเร็จ"
        } else {
            "รวมเข้าไฟล์ใหม่ไม่สำเร็จ"
        },
        vec![msg.chars().take(200).collect(), untouched.into()],
    )
}
