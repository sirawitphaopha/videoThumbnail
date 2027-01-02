//! ตรวจละเอียดทั้งไฟล์ เวลาเริ่มของไฟล์ เวลาเทียบจุดเริ่ม ข้อความเมื่อเครื่องมือหยุดกลางทาง และตัวตรวจละเอียด
//! แยกจาก media/check/scan.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R5 (BUGS ข้อ 977.5) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด
use super::*;

/// เวลาเริ่มของไฟล์ (format.start_time) · TS M2TS มักไม่เริ่มที่ศูนย์ · ไฟล์ไม่บอกได้ 0 · ถามเครื่องมือไม่ได้ได้ None
pub(crate) fn start_time(tools: &Path, path: &Path) -> Option<f64> {
    let args: Vec<OsString> = vec![
        "-v".into(),
        "error".into(),
        "-show_entries".into(),
        "format=start_time".into(),
        "-of".into(),
        "default=nw=1:nk=1".into(),
        path.into(),
    ];
    let asked =
        crate::app::tools::run_tool_timeout(tools, "ffprobe", &args, Duration::from_secs(30));
    let out = asked
        .ok()
        .filter(|o| crate::app::tools::tool_succeeded("ffprobe", &o.status))?;
    let said = String::from_utf8_lossy(&out.stdout).trim().parse::<f64>();
    Some(
        said.ok()
            .filter(|t| t.is_finite() && *t > 0.0)
            .unwrap_or(0.0),
    )
}

/// เวลาของ ffprobe (นับรวมเวลาเริ่มของไฟล์) เป็นเวลาที่นับจากต้นเรื่องแบบที่รอบแรกกับโปรแกรมเล่นใช้
pub(crate) fn rel_time(t: f64, offset: f64) -> f64 {
    (t - offset).max(0.0)
}

/// ข้อความเมื่อ ffmpeg ตายกลางเรื่อง · ถอดได้ถึงนาทีไหน กับเหตุผล
pub(crate) fn died_text(last: f64, why: &str) -> String {
    format!(
        "ffmpeg หยุดถอดกลางเรื่องที่นาที {} ไฟล์อาจเสียตั้งแต่จุดนี้  {why}",
        fmt_time(last)
    )
    .trim_end()
    .to_string()
}

/// ตรวจละเอียด · สองรอบ หาจุดเสียคร่าวทั้งเรื่องแบบเร็ว แล้วหาเวลาแม่นเฉพาะรอบจุดที่เจอ · ไม่เสียคิด SHA-256 จดไว้
/// None = กดหยุด · on ได้ 0–100 (รอบแรก 0–85 รอบสอง 85–90 คิด hash 90–100)
#[cfg(test)]
pub fn deep(
    tools: &Path,
    path: &Path,
    length: Option<f64>,
    on: &dyn Fn(f64),
    stop: &dyn Fn() -> bool,
) -> Result<Option<Outcome>, String> {
    deep_with(tools, path, length, Opts::default(), on, stop)
}

/// ตรวจละเอียดตามสวิตช์ในหน้าตั้งค่า (opts) · ความคืบหน้า รอบแรก 0–70 รอบสอง 70–75 ตรวจ CRC ของ Cluster 75–88 คิด hash 88–100
/// (BUGS ข้อ 601.9.2 ② · เดิมรอบแรก 0–85 รอบสอง 85–90 แล้วแถบค้างที่ 90 ระหว่างอ่าน Cluster ทั้งไฟล์ ไฟล์ 40 GB ค้างราว 4 นาทีครึ่ง)
pub fn deep_with(
    tools: &Path,
    path: &Path,
    length: Option<f64>,
    opts: Opts,
    on: &dyn Fn(f64),
    stop: &dyn Fn() -> bool,
) -> Result<Option<Outcome>, String> {
    Ok(deep_core(tools, path, length, opts, on, stop)?.map(|o| o.naming(path)))
}

fn deep_core(
    tools: &Path,
    path: &Path,
    length: Option<f64>,
    opts: Opts,
    on: &dyn Fn(f64),
    stop: &dyn Fn() -> bool,
) -> Result<Option<Outcome>, String> {
    // โครงของ MKV ตรวจพร้อมกับอ่าน Cluster ข้างล่าง ไม่เดินสองรอบ
    let Some(mut s) = structure_with(path, false, &|_| {}, stop)? else {
        return Ok(None);
    };
    let kind = kind_of(path);
    let total = length.filter(|d| d.is_finite() && *d > 0.0);
    let Some(rough) = rough_pass(tools, path, total, opts.crc, &|p| on(p * 0.70), stop)? else {
        return Ok(None);
    };
    // อ่านดิสก์ไม่ได้ระหว่างรอบแรก หรือไฟล์หายไป เป็นตรวจไม่ได้ ไม่ใช่ไฟล์เสีย (AUDIT ข้อ 29) · ไฟล์เปลี่ยนระหว่างตรวจ mod.rs เทียบให้
    if rough.io.is_some() || !path.is_file() {
        return Err(IO_FAIL.into());
    }
    // ถอดได้สั้นกว่าหัวไฟล์ ดูก่อนว่าขาดจริงหรือแค่ซับยาวเลยภาพ (ends.rs)
    let missing = total
        .filter(|d| RELIABLE_LENGTH.contains(&kind.as_str()) && rough.last < d - TAIL_TOLERANCE)
        .and_then(|d| should_reach(tools, path, d, rough.last, stop));
    if stop() {
        return Ok(None);
    }
    let short_tail = missing.is_some();
    let total = missing.or(total);
    // ffmpeg ตายกลางเรื่อง นับเหมือนไฟล์ขาดตรงที่ถอดได้ถึง ไม่ขึ้นว่าไม่พบที่เสีย (AUDIT-2026-12-12 ข้อ 4)
    let died = rough.died.clone();
    let truncated = short_tail || matches!(s, Structure::Truncated(_)) || died.is_some();
    let tail_word = if died.is_some() && !short_tail {
        "และ ffmpeg หยุดถอดกลางเรื่อง"
    } else {
        "และไฟล์ขาดท้าย"
    };
    let rough_spots = merge_hits(&rough.hits, MERGE_GAP);
    // ทั้งจุดเสียจากตัวถอดและ CRC ของ Cluster ใช้ค่าเดียวกัน (BUGS ข้อ 1534)
    let offset = start_time(tools, path).unwrap_or_else(|| {
        let film = path.display().to_string();
        crate::app::actlog::note("อ่านเวลาเริ่มของไฟล์ไม่ได้ นาทีที่เสียอาจคลาด", &film);
        0.0
    });
    let mut hits = Vec::new();
    for (k, sp) in rough_spots.iter().enumerate() {
        if stop() {
            return Ok(None);
        }
        // ความคืบหน้าตามหลังตัวถอดรหัส จุดจริงอยู่หลังเวลาคร่าวได้ไม่กี่วินาที
        // จุดที่ไม่รู้เวลา (ออกก่อนความคืบหน้าแรก) ค้นตั้งแต่ 0 ถึงเวลาของความคืบหน้าแรกบวก 15 วินาที
        let end = match rough.early_until {
            Some(u) if sp.start <= 0.0 => sp.end.max(u),
            _ => sp.end,
        };
        let Some(exact) = exact_pass_with(
            tools,
            path,
            (sp.start - 5.0).max(0.0),
            end + 15.0,
            offset,
            opts.crc,
            stop,
        )?
        else {
            return Ok(None);
        };
        if !exact.is_empty() {
            hits.extend(exact);
        } else if !(truncated && sp.start >= rough.last - 10.0) {
            hits.extend(
                rough
                    .hits
                    .iter()
                    .filter(|h| h.at >= sp.start && h.at <= sp.end)
                    .copied(),
            );
        }
        // ไฟล์ขาดท้าย ข้อความผิดพลาดตรงที่ไฟล์ถูกตัดหาเวลาแม่นไม่ได้ เวลาคร่าวแกว่งตามความเร็วเครื่อง (เทสได้ 0:40 กับ 0:35)
        // ไม่นับเป็นจุดเสียแยก ช่วงขาดท้ายข้างล่างบอกแล้วว่าภาพเสียงจบที่ไหน
        on(70.0 + 5.0 * (k + 1) as f64 / rough_spots.len() as f64);
    }
    let scan = rough;

    let spots = merge_hits(&hits, MERGE_GAP);
    let mut spans: Vec<Value> = spots
        .iter()
        .map(|s| json!({ "from": s.start, "to": s.end, "what": spot_what(s) }))
        .collect();
    // CRC-32 ของ Cluster ที่ตัวเขียนจดไว้ไม่ตรง ข้อมูลช่วงนั้นเพี้ยนแม้ถอดผ่าน (AUDIT-2026-12-12 ข้อ 87 · mkvcheck.rs) · ไม่รู้นาทีคิดจากตำแหน่งไบต์
    let crc_bad = if opts.mkv && kind == "mkv" {
        match super::mkvcheck::check_with(path, true, &|p| on(75.0 + p * 0.13), stop)? {
            Some(r) => {
                if matches!(s, Structure::Complete | Structure::Unknown(_))
                    && let Some(why) = r.meta_problem()
                {
                    s = Structure::Broken(why);
                }
                let of_clusters = r.crc_bad.into_iter().filter(|c| c.0 == "Cluster");
                of_clusters.collect::<Vec<_>>()
            }
            None => return Ok(None),
        }
    } else {
        vec![]
    };
    let fsize = std::fs::metadata(path).map_or(0, |m| m.len()).max(1);
    let crc_at: Vec<f64> = crc_bad
        .iter()
        .map(|c| {
            c.2.map_or_else(
                || total.map_or(0.0, |d| c.1 as f64 / fsize as f64 * d),
                |t| rel_time(t, offset),
            )
        })
        .collect();
    for t in &crc_at {
        spans.push(json!({ "from": t, "to": t, "what": "CRC-32 ของ Cluster ไม่ตรง ข้อมูลช่วงนี้เพี้ยน" }));
    }
    if truncated {
        let from = scan.last;
        let what = match (total, &died) {
            (Some(d), _) if short_tail => format!(
                "ขาดท้าย ภาพเสียงจบที่ {} จากความยาว {}",
                fmt_time(from),
                fmt_time(d)
            ),
            (_, Some(w)) => died_text(from, w),
            _ => truncated_text(match s {
                Structure::Truncated(m) => m,
                _ => None,
            }),
        };
        spans
            .push(json!({ "from": from, "to": total.unwrap_or(from), "what": what, "tail": true }));
    }
    sort_spans(&mut spans);
    if let Structure::Broken(why) = &s {
        return Ok(Some(bad(format!("โครงไฟล์เสีย {why}"), spans)));
    }
    if spots.is_empty() && !truncated && !crc_at.is_empty() {
        return Ok(Some(bad(
            format!(
                "CRC-32 ของ Cluster ไม่ตรง {} ก้อน ก้อนแรกที่นาที {} ข้อมูลช่วงนั้นเพี้ยน",
                crc_at.len(),
                fmt_time(crc_at[0])
            ),
            spans,
        )));
    }
    if !spots.is_empty() || truncated {
        let summary = match (spots.len(), truncated) {
            (0, _) => match (total, &died) {
                (Some(d), _) if short_tail => format!(
                    "ไฟล์ขาดท้าย เล่นได้ถึง {} จากความยาว {}",
                    fmt_time(scan.last),
                    fmt_time(d)
                ),
                (_, Some(w)) => died_text(scan.last, w),
                _ => truncated_text(match s {
                    Structure::Truncated(m) => m,
                    _ => None,
                }),
            },
            (1, t) => {
                let sp = &spots[0];
                let at = if fmt_time(sp.start) == fmt_time(sp.end) {
                    format!("{}เสียที่นาที {}", spot_kind(sp), fmt_time(sp.start))
                } else {
                    format!(
                        "{}เสียช่วงนาที {} ถึง {}",
                        spot_kind(sp),
                        fmt_time(sp.start),
                        fmt_time(sp.end)
                    )
                };
                if t { format!("{at} {tail_word}") } else { at }
            }
            (n, t) => format!(
                "เสีย {n} ช่วง ช่วงแรกที่นาที {}{}",
                fmt_time(spots[0].start),
                if t {
                    format!(" {tail_word}")
                } else {
                    String::new()
                }
            ),
        };
        return Ok(Some(bad(summary, spans)));
    }
    // ไม่เสีย · จดค่า hash ใหม่ไว้เทียบตอนตรวจแบบเร็วครั้งหน้า (ไฟล์ที่ขึ้นว่าถูกเปลี่ยน ตรวจละเอียดผ่านแล้วถือค่าใหม่)
    let Some(h) = sha256(path, &|p| on(88.0 + p * 0.12), stop)? else {
        return Ok(None);
    };
    Ok(Some(Outcome {
        result: "ok",
        summary: "ตรวจละเอียด ไม่พบที่เสีย".into(),
        spans: vec![],
        sha256: Some(h),
    }))
}
