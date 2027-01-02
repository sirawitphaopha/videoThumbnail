//! แยกหลายแทร็กของไฟล์ MKV ในการอ่านไฟล์รอบเดียว (AUDIT-2026-12-12 ข้อ 82 · BUGS ข้อ 482.7 พี่กันสั่ง "ทำต่อ")
//! ต้นแบบ MKVToolNix `mkvextract file.mkv tracks 1:a.ac3 2:b.sup 3:c.ass` กับ gMKVExtractGUI ที่รวมเป็นคำสั่งเดียวต่อไฟล์
//! เดิมแยกทีละชิ้น ชิ้นละหนึ่งคำสั่ง ติ๊กเสียงสองซับสามจากรีมักซ์ 60 GB อ่านดิสก์ 300 GB ฮาร์ดดิสก์ 150 MB/s ราว 35 นาทีแทน 7 นาที
//! ชิ้นที่รวมได้ คือทุกชิ้นของไฟล์ MKV ที่ใช้ mkvextract · เสียง ซับ ภาพสตรีมล้วน (tracks) เวลาเฟรม (timestamps_v2) ไฟล์แนบ (attachments) บท (chapters) แท็ก (tags) CUE (cuesheet)
//! รวมทุกโหมดในคำสั่งเดียว อ่านหนังรอบเดียว (BUGS ข้อ 601.9.2 ③ · ลองกับ mkvextract ที่แนบมาแล้ว ไฟล์ที่ได้ตรงกับแยกเดี่ยว) · ภาพแบบ MKV ใช้ mkvmerge แยกเดี่ยวเหมือนเดิม
//! ไฟล์ทำค้าง .partial ทุกไฟล์จดลงทะเบียนไฟล์ทำค้าง ย้ายเข้าชื่อจริงทีละไฟล์ด้วยตัวย้ายแบบไม่เขียนทับเหมือนเดิม
use super::*;

/// ชิ้นที่รอรวมเข้าคำสั่งเดียว
#[derive(Clone, Debug)]
pub(crate) struct Pending {
    /// ลำดับในรายการที่หน้าจอส่งมา
    pub i: usize,
    pub it: Item,
    pub target: PathBuf,
    pub vobsub: bool,
}

/// โหมดของ mkvextract ที่ชิ้นนี้ใช้ · None = รวมเข้าคำสั่งเดียวไม่ได้ (ไฟล์ที่ไม่ใช่ MKV ใช้ ffmpeg · ภาพแบบ MKV ใช้ mkvmerge)
pub(crate) fn mode_of(src_mkv: bool, it: &Item) -> Option<&'static str> {
    // ไฟล์อื่น (MP4 MOV) ภาพ เสียง ซับ รวมเป็น ffmpeg คำสั่งเดียวหลายไฟล์ปลายทาง อ่านหนังรอบเดียว (BUGS ข้อ 601.9.2 ⑥)
    if !src_mkv {
        return matches!(it.kind.as_str(), "video" | "audio" | "text").then_some("ffmpeg");
    }
    Some(match it.kind.as_str() {
        "audio" | "text" => "tracks",
        "video" if is_raw_video(&it.ext) => "tracks",
        "timestamps" => "timestamps_v2",
        "attachment" => "attachments",
        "menu" | "ogm" => "chapters",
        "tags" => "tags",
        "cue" => "cuesheet",
        _ => return None,
    })
}

/// ชิ้นนี้รวมเข้าคำสั่ง mkvextract เดียวกับชิ้นอื่นได้ไหม (เทสใช้ งานจริงใช้ mode_of)
#[cfg(test)]
pub(crate) fn joins_tracks(src_mkv: bool, it: &Item) -> bool {
    mode_of(src_mkv, it).is_some()
}

/// โหมดที่เขียนได้ไฟล์เดียวต่อคำสั่ง · กลุ่มมีโหมดนี้อยู่แล้ว ต้องรันกลุ่มเดิมก่อน (บท XML กับบทแบบ OGM ใช้โหมด chapters เดียวกัน)
pub(crate) fn single_mode(m: &str) -> bool {
    matches!(m, "chapters" | "tags" | "cuesheet")
}

/// ชิ้นหนึ่งในคำสั่งรวม · โหมด · เลขแทร็กหรือไฟล์แนบ (โหมดที่ไม่ต้องใช้เลขเป็น None) · ไฟล์ปลายทาง · บทแบบ OGM (--simple)
pub(crate) struct Spec {
    pub mode: &'static str,
    pub id: Option<u64>,
    pub out: PathBuf,
    pub simple: bool,
}

/// อาร์กิวเมนต์ mkvextract ทุกโหมดในคำสั่งเดียว เรียงโหมดคงที่ · โหมดที่มีเลขใส่ เลข:ที่อยู่ไฟล์ ทีละคู่
pub(crate) fn group_args(file: &Path, specs: &[Spec]) -> Vec<OsString> {
    let mut a: Vec<OsString> = vec!["--gui-mode".into(), file.into()];
    for mode in [
        "tracks",
        "timestamps_v2",
        "attachments",
        "chapters",
        "tags",
        "cuesheet",
    ] {
        let of: Vec<&Spec> = specs.iter().filter(|s| s.mode == mode).collect();
        if of.is_empty() {
            continue;
        }
        a.push(mode.into());
        for s in of {
            match s.id {
                Some(id) => {
                    let mut t = OsString::from(format!("{id}:"));
                    t.push(s.out.as_os_str());
                    a.push(t);
                }
                None => {
                    if s.simple {
                        a.push("--simple".into());
                    }
                    a.push(s.out.clone().into());
                }
            }
        }
    }
    a
}

/// เลขแทร็กกับ codec id ของแทร็กลำดับที่ nth ในชนิดนั้น จากผล mkvmerge -J ที่อ่านครั้งเดียว
pub(crate) fn track_in(j: &Value, kind: &str, nth: usize) -> Option<(u64, String)> {
    let t = find_track(j, kind, nth)?;
    Some((
        t["id"].as_u64()?,
        t["properties"]["codec_id"]
            .as_str()
            .unwrap_or("")
            .to_string(),
    ))
}

/// อาร์กิวเมนต์ mkvextract tracks หลายแทร็กในคำสั่งเดียว · เลข:ที่อยู่ไฟล์ ทีละคู่
#[cfg(test)]
pub(crate) fn tracks_args(file: &Path, specs: &[(u64, PathBuf)]) -> Vec<OsString> {
    let s: Vec<Spec> = specs
        .iter()
        .map(|(id, p)| Spec {
            mode: "tracks",
            id: Some(*id),
            out: p.clone(),
            simple: false,
        })
        .collect();
    group_args(file, &s)
}

/// ย้ายไฟล์ที่ทำเสร็จเข้าชื่อจริง · ย้ายไม่ครบ ลบไฟล์ที่ย้ายไปแล้วกับไฟล์ชั่วคราวที่เหลือ ไม่ทิ้งไว้ครึ่งคู่ (ยกจาก place_item BUGS ข้อ 150)
pub(crate) fn move_made(made: &[PathBuf], target: &Path) -> Result<Vec<PathBuf>, ToolFail> {
    // ชนิดแทร็กจริงเป็น VobSub แต่หน้าจอส่งนามสกุลอื่นมา ก็ยังได้คู่ชื่อเดียวกับชิ้นนี้
    let finals: Vec<PathBuf> = if made.len() == 1 {
        vec![target.to_path_buf()]
    } else {
        made.iter()
            .map(|m| target.with_extension(m.extension().unwrap_or_default()))
            .collect()
    };
    let mut moved: Vec<PathBuf> = vec![];
    for (m, f) in made.iter().zip(&finals) {
        if let Err(p) = crate::cover::rename::move_no_replace(m, f) {
            for x in moved.iter().chain(made.iter()) {
                let _ = std::fs::remove_file(x);
            }
            return Err(p.title.into());
        }
        moved.push(f.clone());
    }
    Ok(finals)
}

/// ผลของกลุ่ม · done ไฟล์ปลายทางของชิ้นที่ย้ายเสร็จเรียงตามกลุ่ม · move_err ย้ายชิ้นถัดไปไม่สำเร็จ (ชิ้นที่ยังไม่ย้ายลบไฟล์ทำค้างแล้ว)
pub struct Many {
    pub done: Vec<Vec<PathBuf>>,
    pub move_err: Option<ToolFail>,
}

/// แยกทุกชิ้นในกลุ่มด้วย mkvextract คำสั่งเดียว · คืนไฟล์ปลายทางต่อชิ้นตามลำดับกลุ่ม · None = กดหยุด (ไฟล์ทำค้างลบแล้ว)
/// ชิ้นเดียวใช้ place_item ตามเดิม · ไม่สำเร็จ ไฟล์ทำค้างทุกไฟล์ของกลุ่มถูกลบ ไฟล์ที่ย้ายเสร็จก่อนหน้ายังอยู่
/// j ผล mkvmerge -J ที่ extract_start อ่านไว้แล้ว ไม่อ่านไฟล์ซ้ำ · None = รอบแรกอ่านไม่ได้ อ่านใหม่ให้ได้สาเหตุมาบอก
pub fn place_many(
    tools: &Path,
    src: &Path,
    j: Option<&Value>,
    group: &[Pending],
    on: &dyn Fn(f64),
    stop: &dyn Fn() -> bool,
) -> Result<Option<Many>, ToolFail> {
    if let [one] = group {
        return Ok(
            match place_item(tools, src, &one.it, &one.target, one.vobsub, on, stop)? {
                Placed::Done(f) => Some(Many {
                    done: vec![f],
                    move_err: None,
                }),
                Placed::Cancelled => None,
            },
        );
    }
    if group
        .iter()
        .all(|p| p.it.kind != "menu" && mode_of(false, &p.it).is_some())
        && !is_mkv(src)
    {
        return place_many_ff(tools, src, group, on, stop);
    }
    let fresh;
    let j = match j {
        Some(j) => j,
        None => {
            fresh = mkv_json(tools, src)?;
            &fresh
        }
    };
    let mut specs: Vec<Spec> = vec![];
    let mut outs_each: Vec<Vec<PathBuf>> = vec![];
    for p in group {
        let mode = mode_of(true, &p.it)
            .ok_or_else(|| ToolFail::from(format!("แยก {} รวมกับชิ้นอื่นไม่ได้", title_of(&p.it))))?;
        let missing = || ToolFail::from(format!("ไม่เจอแทร็กที่ {} ในไฟล์", p.it.nth));
        let partial = partial_of(&p.target, p.vobsub);
        let (id, vob) = match mode {
            "tracks" => {
                let (id, codec) = track_in(j, &p.it.kind, p.it.nth).ok_or_else(missing)?;
                (Some(id), codec.eq_ignore_ascii_case("S_VOBSUB"))
            }
            "timestamps_v2" => (
                Some(
                    track_in(j, track_kind(&p.it), p.it.nth)
                        .ok_or_else(missing)?
                        .0,
                ),
                false,
            ),
            "attachments" => (
                Some(
                    j["attachments"]
                        .as_array()
                        .and_then(|a| a.get(p.it.nth.checked_sub(1)?))
                        .and_then(|x| x["id"].as_u64())
                        .ok_or_else(|| ToolFail::from("ไม่เจอไฟล์แนบ".to_string()))?,
                ),
                false,
            ),
            _ => (None, false),
        };
        // ดูจากชนิดแทร็กจริง ไม่พึ่งนามสกุลที่หน้าจอส่งมา (แบบ extract_one)
        let outs = if vob {
            vobsub_outputs(&partial)
        } else {
            vec![partial.clone()]
        };
        for t in &outs {
            let _ = std::fs::remove_file(t);
        }
        specs.push(Spec {
            mode,
            id,
            out: partial,
            simple: p.it.kind == "ogm",
        });
        outs_each.push(outs);
    }
    // จดไว้ ไฟดับกลางทางแล้วตอนเปิดครั้งหน้าลบไฟล์ที่แยกไม่เสร็จข้างหนัง (BUGS ข้อ 162.4)
    let _tracked: Vec<_> = outs_each
        .iter()
        .flatten()
        .map(|t| crate::app::inflight::track(t, None, crate::app::inflight::Kind::Temp))
        .collect::<Result<_, _>>()?;
    let all: Vec<PathBuf> = outs_each.iter().flatten().cloned().collect();
    match run_job(
        tools,
        "mkvextract",
        &group_args(src, &specs),
        all.clone(),
        None,
        on,
        stop,
    )? {
        Done::Cancelled => Ok(None),
        Done::Ok(_) => Ok(Some(move_all(group, &outs_each))),
    }
}

/// ย้ายไฟล์ทำค้างของทั้งกลุ่มเข้าชื่อจริงตามลำดับ · ย้ายชิ้นไหนไม่ได้ ชิ้นที่เหลือลบไฟล์ทำค้างทิ้ง ไม่ค้างข้างหนัง · ชิ้นที่ย้ายเสร็จแล้วอยู่ครบ
fn move_all(group: &[Pending], outs_each: &[Vec<PathBuf>]) -> Many {
    let mut done = vec![];
    for (k, (p, outs)) in group.iter().zip(outs_each).enumerate() {
        match move_made(outs, &p.target) {
            Ok(f) => done.push(f),
            Err(e) => {
                for rest in outs_each.iter().skip(k + 1).flatten() {
                    let _ = std::fs::remove_file(rest);
                }
                return Many {
                    done,
                    move_err: Some(e),
                };
            }
        }
    }
    Many {
        done,
        move_err: None,
    }
}

/// ไฟล์ที่ไม่ใช่ MKV · ffmpeg คำสั่งเดียว หลายไฟล์ปลายทาง แต่ละไฟล์มี -map ของตัวเอง (BUGS ข้อ 601.9.2 ⑥ · ใช้ run_job ตัวเดิม)
fn place_many_ff(
    tools: &Path,
    src: &Path,
    group: &[Pending],
    on: &dyn Fn(f64),
    stop: &dyn Fn() -> bool,
) -> Result<Option<Many>, ToolFail> {
    let j = ff_streams(tools, src)?;
    let mut args = ff_head(src);
    let mut outs_each: Vec<Vec<PathBuf>> = vec![];
    for p in group {
        let stream = ff_pick(&j, &p.it.kind, p.it.nth)?;
        let partial = partial_of(&p.target, false);
        let _ = std::fs::remove_file(&partial);
        args.extend(ff_out_args(&stream, &p.it.ext, &partial));
        outs_each.push(vec![partial]);
    }
    let _tracked: Vec<_> = outs_each
        .iter()
        .flatten()
        .map(|t| crate::app::inflight::track(t, None, crate::app::inflight::Kind::Temp))
        .collect::<Result<_, _>>()?;
    let dur = crate::media::probe::probe(tools, src)
        .ok()
        .and_then(|x| x.duration)
        .filter(|d| *d > 0.0);
    let all: Vec<PathBuf> = outs_each.iter().flatten().cloned().collect();
    Ok(match run_job(tools, "ffmpeg", &args, all, dur, on, stop)? {
        Done::Cancelled => None,
        Done::Ok(_) => Some(move_all(group, &outs_each)),
    })
}

fn is_mkv(src: &Path) -> bool {
    src.extension()
        .is_some_and(|e| e.eq_ignore_ascii_case("mkv"))
}

/// แยกทีละแทร็กหลังคำสั่งรวมล้ม · แทร็กที่ทำไม่ได้บอกชื่อกับเหตุผล แทร็กที่เหลือยังได้ไฟล์ · คืน false เมื่อกดหยุด
fn one_by_one(
    tools: &Path,
    src: &Path,
    group: &[Pending],
    r: &mut ExtractResult,
    emit: &dyn Fn(usize, f64),
    stop: &dyn Fn() -> bool,
) -> bool {
    let mut bad = vec![];
    for p in group {
        let on = |pct: f64| emit(p.i, pct);
        match place_item(tools, src, &p.it, &p.target, p.vobsub, &on, stop) {
            Ok(Placed::Done(files)) => {
                r.states[p.i] = "done".into();
                r.files[p.i] = files.first().map(|f| f.to_string_lossy().into());
            }
            Ok(Placed::Cancelled) => {
                for rest in group.iter().filter(|q| q.i >= p.i) {
                    r.states[rest.i] = "cancelled".into();
                }
                return false;
            }
            Err(e) => {
                r.states[p.i] = "failed".into();
                bad.push(format!("แยก {} ไม่สำเร็จ  {}", title_of(&p.it), e.why));
                r.detail = e.detail;
            }
        }
    }
    if !bad.is_empty() {
        bad.push("ไฟล์ที่แยกเสร็จแล้วยังอยู่ครบ".into());
        r.error = Some(bad.join("  "));
    }
    true
}

/// รันชิ้นที่รอรวมแล้วจดผลลงผลรวมของงาน · คืน false เมื่อต้องหยุดทั้งงาน (กดหยุด หรือไม่สำเร็จ)
pub(crate) fn flush(
    tools: &Path,
    src: &Path,
    j: Option<&Value>,
    pending: &mut Vec<Pending>,
    r: &mut ExtractResult,
    emit: &dyn Fn(usize, f64),
    stop: &dyn Fn() -> bool,
) -> bool {
    if pending.is_empty() {
        return true;
    }
    let group = std::mem::take(pending);
    // ความคืบหน้าของคำสั่งเดียวคือของทุกชิ้นในกลุ่ม
    let on = |pct: f64| {
        for p in &group {
            emit(p.i, pct);
        }
    };
    let names = || {
        group
            .iter()
            .map(|p| title_of(&p.it))
            .collect::<Vec<_>>()
            .join(" ")
    };
    match place_many(tools, src, j, &group, &on, stop) {
        Ok(Some(m)) => {
            for (p, fs) in group.iter().zip(&m.done) {
                r.states[p.i] = "done".into();
                r.files[p.i] = fs.first().map(|f| f.to_string_lossy().to_string());
                r.pair[p.i] = fs.get(1).map(|f| f.to_string_lossy().to_string());
            }
            let Some(e) = m.move_err else { return true };
            for p in group.iter().skip(m.done.len()) {
                r.states[p.i] = "failed".into();
            }
            r.error = Some(format!(
                "แยก {} ไม่สำเร็จ  {}  ไฟล์ที่แยกเสร็จแล้วยังอยู่ครบ",
                names(),
                e.why
            ));
            r.detail = e.detail;
            false
        }
        Ok(None) => {
            for p in &group {
                r.states[p.i] = "cancelled".into();
            }
            false
        }
        // ffmpeg คำสั่งเดียวเขียนทุกแทร็ก แทร็กเดียวทำไม่ได้ก็ไม่ได้สักไฟล์ · ทำทีละแทร็ก ได้เท่าที่ได้ (BUGS ข้อ 1526)
        Err(_) if group.len() > 1 && !is_mkv(src) => one_by_one(tools, src, &group, r, emit, stop),
        Err(e) => {
            for p in &group {
                r.states[p.i] = "failed".into();
            }
            r.error = Some(format!(
                "แยก {} ไม่สำเร็จ  {}  ไฟล์ที่แยกเสร็จแล้วยังอยู่ครบ",
                names(),
                e.why
            ));
            r.detail = e.detail;
            false
        }
    }
}
