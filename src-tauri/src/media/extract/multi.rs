//! แยกหลายแทร็กของไฟล์ MKV ในการอ่านไฟล์รอบเดียว (AUDIT-2026-12-12 ข้อ 82 · BUGS ข้อ 482.7 พี่กันสั่ง "ทำต่อ")
//! ต้นแบบ MKVToolNix `mkvextract file.mkv tracks 1:a.ac3 2:b.sup 3:c.ass` กับ gMKVExtractGUI ที่รวมเป็นคำสั่งเดียวต่อไฟล์
//! เดิมแยกทีละชิ้น ชิ้นละหนึ่งคำสั่ง ติ๊กเสียงสองซับสามจากรีมักซ์ 60 GB อ่านดิสก์ 300 GB ฮาร์ดดิสก์ 150 MB/s ราว 35 นาทีแทน 7 นาที
//! ชิ้นที่รวมได้ คือเสียง ซับ และภาพแบบสตรีมล้วน (.h264 .h265) ของไฟล์ MKV ที่ใช้ mkvextract tracks อยู่แล้ว · ภาพแบบ MKV บท แท็ก ไฟล์แนบ แยกทีละชิ้นเหมือนเดิม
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

/// ชิ้นนี้รวมเข้าคำสั่ง mkvextract tracks เดียวกับชิ้นอื่นได้ไหม
pub(crate) fn joins_tracks(src_mkv: bool, it: &Item) -> bool {
    src_mkv && match it.kind.as_str() {
        "audio" | "text" => true,
        "video" => is_raw_video(&it.ext),
        _ => false,
    }
}

/// เลขแทร็กกับ codec id ของแทร็กลำดับที่ nth ในชนิดนั้น จากผล mkvmerge -J ที่อ่านครั้งเดียว
pub(crate) fn track_in(j: &Value, kind: &str, nth: usize) -> Option<(u64, String)> {
    let t = find_track(j, kind, nth)?;
    Some((t["id"].as_u64()?, t["properties"]["codec_id"].as_str().unwrap_or("").to_string()))
}

/// อาร์กิวเมนต์ mkvextract tracks หลายแทร็กในคำสั่งเดียว · เลข:ที่อยู่ไฟล์ ทีละคู่
pub(crate) fn tracks_args(file: &Path, specs: &[(u64, PathBuf)]) -> Vec<OsString> {
    let mut a: Vec<OsString> = vec!["--gui-mode".into(), file.into(), "tracks".into()];
    for (id, p) in specs {
        let mut t = OsString::from(format!("{id}:"));
        t.push(p.as_os_str());
        a.push(t);
    }
    a
}

/// ย้ายไฟล์ที่ทำเสร็จเข้าชื่อจริง · ย้ายไม่ครบ ลบไฟล์ที่ย้ายไปแล้วกับไฟล์ชั่วคราวที่เหลือ ไม่ทิ้งไว้ครึ่งคู่ (ยกจาก place_item BUGS ข้อ 150)
pub(crate) fn move_made(made: &[PathBuf], target: &Path) -> Result<Vec<PathBuf>, ToolFail> {
    // ชนิดแทร็กจริงเป็น VobSub แต่หน้าจอส่งนามสกุลอื่นมา ก็ยังได้คู่ชื่อเดียวกับชิ้นนี้
    let finals: Vec<PathBuf> = if made.len() == 1 { vec![target.to_path_buf()] } else { made.iter().map(|m| target.with_extension(m.extension().unwrap_or_default())).collect() };
    let mut moved: Vec<PathBuf> = vec![];
    for (m, f) in made.iter().zip(&finals) {
        if let Err(p) = crate::cover::rename::move_no_replace(m, f) {
            for x in moved.iter().chain(made.iter()) { let _ = std::fs::remove_file(x); }
            return Err(p.title.into());
        }
        moved.push(f.clone());
    }
    Ok(finals)
}

/// แยกทุกชิ้นในกลุ่มด้วย mkvextract คำสั่งเดียว · คืนไฟล์ปลายทางต่อชิ้นตามลำดับกลุ่ม · None = กดหยุด (ไฟล์ทำค้างลบแล้ว)
/// ชิ้นเดียวใช้ place_item ตามเดิม · ไม่สำเร็จ ไฟล์ทำค้างทุกไฟล์ของกลุ่มถูกลบ ไฟล์ที่ย้ายเสร็จก่อนหน้ายังอยู่
/// ผลของกลุ่ม · done ไฟล์ปลายทางของชิ้นที่ย้ายเสร็จเรียงตามกลุ่ม · moveErr ย้ายชิ้นถัดไปไม่สำเร็จ (ชิ้นที่ยังไม่ย้ายลบไฟล์ทำค้างแล้ว)
pub struct Many { pub done: Vec<Vec<PathBuf>>, pub move_err: Option<ToolFail> }

/// j ผล mkvmerge -J ที่ extract_start อ่านไว้แล้ว ไม่อ่านไฟล์ซ้ำ · None = รอบแรกอ่านไม่ได้ อ่านใหม่ให้ได้สาเหตุมาบอก
pub fn place_many(tools: &Path, src: &Path, j: Option<&Value>, group: &[Pending], on: &dyn Fn(f64), stop: &dyn Fn() -> bool) -> Result<Option<Many>, ToolFail> {
    if let [one] = group {
        return Ok(match place_item(tools, src, &one.it, &one.target, one.vobsub, on, stop)? { Placed::Done(f) => Some(Many { done: vec![f], move_err: None }), Placed::Cancelled => None });
    }
    let fresh;
    let j = match j {
        Some(j) => j,
        None => { fresh = mkv_json(tools, src)?; &fresh }
    };
    let mut specs: Vec<(u64, PathBuf)> = vec![];
    let mut outs_each: Vec<Vec<PathBuf>> = vec![];
    for p in group {
        let (id, codec) = track_in(j, &p.it.kind, p.it.nth).ok_or_else(|| ToolFail::from(format!("ไม่เจอแทร็กที่ {} ในไฟล์", p.it.nth)))?;
        let partial = partial_of(&p.target, p.vobsub);
        // ดูจากชนิดแทร็กจริง ไม่พึ่งนามสกุลที่หน้าจอส่งมา (แบบ extract_one)
        let outs = if codec.eq_ignore_ascii_case("S_VOBSUB") { vobsub_outputs(&partial) } else { vec![partial.clone()] };
        for t in &outs { let _ = std::fs::remove_file(t); }
        specs.push((id, partial));
        outs_each.push(outs);
    }
    // จดไว้ ไฟดับกลางทางแล้วตอนเปิดครั้งหน้าลบไฟล์ที่แยกไม่เสร็จข้างหนัง (BUGS ข้อ 162.4)
    let _tracked: Vec<_> = outs_each.iter().flatten().map(|t| crate::app::inflight::track(t, None, crate::app::inflight::Kind::Temp)).collect();
    let all: Vec<PathBuf> = outs_each.iter().flatten().cloned().collect();
    match run_job(tools, "mkvextract", &tracks_args(src, &specs), all.clone(), None, on, stop)? {
        Done::Cancelled => Ok(None),
        Done::Ok(_) => {
            let mut done = vec![];
            for (k, (p, outs)) in group.iter().zip(&outs_each).enumerate() {
                match move_made(outs, &p.target) {
                    Ok(f) => done.push(f),
                    Err(e) => {
                        // ชิ้นที่ยังไม่ได้ย้าย ลบไฟล์ทำค้างทิ้ง ไม่ค้างข้างหนัง · ชิ้นที่ย้ายเสร็จแล้วอยู่ครบ
                        for rest in outs_each.iter().skip(k + 1).flatten() { let _ = std::fs::remove_file(rest); }
                        return Ok(Some(Many { done, move_err: Some(e) }));
                    }
                }
            }
            Ok(Some(Many { done, move_err: None }))
        }
    }
}

/// รันชิ้นที่รอรวมแล้วจดผลลงผลรวมของงาน · คืน false เมื่อต้องหยุดทั้งงาน (กดหยุด หรือไม่สำเร็จ)
pub(crate) fn flush(tools: &Path, src: &Path, j: Option<&Value>, pending: &mut Vec<Pending>, r: &mut ExtractResult, emit: &dyn Fn(usize, f64), stop: &dyn Fn() -> bool) -> bool {
    if pending.is_empty() { return true; }
    let group = std::mem::take(pending);
    // ความคืบหน้าของคำสั่งเดียวคือของทุกชิ้นในกลุ่ม
    let on = |pct: f64| for p in &group { emit(p.i, pct); };
    let names = || group.iter().map(|p| title_of(&p.it)).collect::<Vec<_>>().join(" ");
    match place_many(tools, src, j, &group, &on, stop) {
        Ok(Some(m)) => {
            for (p, fs) in group.iter().zip(&m.done) {
                r.states[p.i] = "done".into();
                r.files[p.i] = fs.first().map(|f| f.to_string_lossy().to_string());
                r.pair[p.i] = fs.get(1).map(|f| f.to_string_lossy().to_string());
            }
            let Some(e) = m.move_err else { return true };
            for p in group.iter().skip(m.done.len()) { r.states[p.i] = "failed".into(); }
            r.error = Some(format!("แยก {} ไม่สำเร็จ  {}  ไฟล์ที่แยกเสร็จแล้วยังอยู่ครบ", names(), e.why));
            r.detail = e.detail;
            false
        }
        Ok(None) => { for p in &group { r.states[p.i] = "cancelled".into(); } false }
        Err(e) => {
            for p in &group { r.states[p.i] = "failed".into(); }
            r.error = Some(format!("แยก {} ไม่สำเร็จ  {}  ไฟล์ที่แยกเสร็จแล้วยังอยู่ครบ", names(), e.why));
            r.detail = e.detail;
            false
        }
    }
}
