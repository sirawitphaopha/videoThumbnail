//! ภาพฐานของบรรทัดที่เฟด วาดไว้ก่อน ช่วงเฟดจะได้เปลี่ยนแค่จานสี (แบ่งจาก mod.rs BUGS ข้อ 850)

use super::*;

/// (เริ่มบรรทัด, จบบรรทัด, เวลาภาพฐาน, เวลาภาพกลางเฟด)
pub(super) type Fade = (i64, i64, i64, Option<i64>);

/// ภาพฐานของบรรทัดที่เฟดเข้า คือภาพตอนทึบเต็มที่ วาดไว้ก่อน เฟรมช่วงเฟดเข้าจะได้เปลี่ยนแค่จานสีจากภาพนี้ (BUGS ข้อ 126)
/// เฟรมแรกของเฟดเข้าจางมาก ถ้าใช้เป็นฐาน สีที่รวมเลขเดียวกันตอนจางจะแยกกันเมื่อชัดขึ้น ต้องส่งภาพเต็มใหม่หลายครั้ง (วัดแล้ว 6 ครั้งในเฟด 0.5 วินาที)
/// ภาพกลางเฟด (probe ค่าเฟดราว 0.4) ใช้แยกเลขสีของจุดที่จางไม่เท่ากัน (image_of_pair) ใช้ได้ทั้งเฟดเข้าและเฟดออก
pub(super) fn fades_of(doc: &SubDoc, pts: &[i64], frame_ms: f64) -> Vec<Fade> {
    doc.events
        .iter()
        .filter(|e| !e.comment && e.end > e.start)
        .filter_map(|e| {
            let (fi, fo) = fade_of(e)?;
            if fi == 0 && fo == 0 {
                return None;
            }
            let act = |t: i64| active_at(doc, t);
            let full = (e.start + fi).min(e.end - 1);
            let bt = pts
                .iter()
                .copied()
                .find(|&t| t >= full && t < e.end && act(t))?;
            let probe_at =
                |from: i64, to: i64| pts.iter().copied().find(|&t| t >= from && t < to && act(t));
            let probe = if fi as f64 >= 3.0 * frame_ms {
                probe_at(e.start + fi * 2 / 5, full)
            } else if fo as f64 >= 3.0 * frame_ms {
                probe_at(e.end - fo * 2 / 5, e.end)
            } else {
                None
            };
            Some((e.start, e.end, bt, probe.filter(|&p| p != bt)))
        })
        .collect()
}

/// ภาพฐานที่กำลังทำ
#[derive(Default)]
struct Making {
    /// ภาพเต็มจอที่ยังมีบรรทัดต้องใช้ (1080p ภาพละ 8 MB)
    held: HashMap<i64, Vec<u8>>,
    /// บรรทัดที่ทำเสร็จแล้ว None คือวาดแล้วว่าง เดิมไม่จดว่าเสร็จ ภาพเต็มจอของบรรทัดที่มองไม่เห็นค้างในแรมจนจบ (BUGS ข้อ 1534)
    done: HashMap<usize, Option<Image>>,
}

impl Making {
    /// รับภาพของเวลา at แล้วทำภาพฐานของทุกบรรทัดที่ได้ภาพครบ ภาพที่ไม่มีใครใช้แล้วทิ้ง
    fn take(&mut self, at: i64, buf: &[u8], fades: &[Fade], (w, h): (u32, u32), enc: &Enc) {
        self.held.insert(at, buf.to_vec());
        let (w, h) = (w as usize, h as usize);
        for (j, f) in fades.iter().enumerate() {
            if self.done.contains_key(&j) {
                continue;
            }
            let (Some(b), p) = (self.held.get(&f.2), f.3.map(|p| self.held.get(&p))) else {
                continue;
            };
            let im = match p {
                None => image_of(b, w, h, enc),
                Some(None) => continue,
                Some(Some(pb)) => {
                    image_of_pair(b, pb, w, h, enc).or_else(|| image_of(b, w, h, enc))
                }
            };
            self.done.insert(j, im);
        }
        let waiting = |t: i64| {
            fades
                .iter()
                .enumerate()
                .any(|(j, f)| !self.done.contains_key(&j) && (f.2 == t || f.3 == Some(t)))
        };
        self.held.retain(|t, _| waiting(*t));
    }
}

/// วาดภาพฐานของทุกบรรทัดที่เฟด · เลขคือลำดับใน fades
pub(super) fn fade_bases(
    tools: &Path,
    sub: &Path,
    fonts: Option<&Path>,
    (w, h): (u32, u32),
    fades: &[Fade],
    enc: &Enc,
) -> Result<HashMap<usize, Image>, String> {
    if fades.is_empty() {
        return Ok(HashMap::new());
    }
    let mut times: Vec<i64> = fades
        .iter()
        .flat_map(|f| std::iter::once(f.2).chain(f.3))
        .collect();
    times.sort_unstable();
    times.dedup();
    let mut making = Making::default();
    render_all(
        tools,
        sub,
        fonts,
        (w, h),
        &times,
        &mut |k: usize, buf: &[u8]| {
            making.take(times[k], buf, fades, (w, h), enc);
            Ok(())
        },
        &|| STOP.load(Ordering::SeqCst),
    )?;
    if STOP.load(Ordering::SeqCst) {
        return Err("stopped".into());
    }
    Ok(making
        .done
        .into_iter()
        .filter_map(|(j, im)| Some((j, im?)))
        .collect())
}

#[cfg(test)]
#[path = "fades_tests.rs"]
mod tests;
