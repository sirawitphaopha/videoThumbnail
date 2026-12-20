//! ทำไฟล์ .sup ทีละจุดเปลี่ยน (แบ่งจาก mod.rs BUGS ข้อ 850)

use super::*;

/// สิ่งที่ต้องเขียนที่จุดเปลี่ยนหนึ่งจุด · เปลี่ยนแค่จานสี · ภาพใหม่ · ล้างจอ
enum Step {
    Pal(Vec<[u8; 4]>),
    Show(Image),
    Clear,
}

/// สิ่งที่ขึ้นอยู่บนจอ กับ epoch ที่ใช้อยู่
struct Screen {
    shown: Option<Image>,
    /// กรอบของ epoch ที่ใช้อยู่
    wins: Vec<(u16, u16, u16, u16)>,
    /// รุ่นของจานสีกับภาพใน epoch นี้ (BUGS ข้อ 126)
    pal_ver: u8,
    obj_ver: u8,
    /// เลขของ epoch ให้คิวรู้ว่าชุดไหนอยู่ epoch เดียวกัน
    epoch: u32,
    w: u16,
    h: u16,
}

impl Screen {
    fn new(w: u16, h: u16) -> Self {
        Screen {
            shown: None,
            wins: vec![],
            pal_ver: 0,
            obj_ver: 0,
            epoch: 0,
            w,
            h,
        }
    }

    /// ชุดที่ต้องเขียนของจุดเปลี่ยนนี้ · ไม่มีอะไรเปลี่ยนได้ None · travel ระยะวิ่งขึ้นและลงของ \move
    fn step(&mut self, step: Step, pts90: u32, travel: (i32, i32)) -> Option<Pend> {
        match step {
            Step::Pal(pal) => {
                let s = self.shown.as_mut()?;
                if pal == s.palette {
                    None
                } else {
                    self.pal_ver = self.pal_ver.wrapping_add(1);
                    let p = Pend::new(
                        pts90,
                        NORMAL,
                        self.epoch,
                        self.wins.clone(),
                        Body::Pal {
                            img: outline(s),
                            pal: pal.clone(),
                            pal_ver: self.pal_ver,
                        },
                    );
                    s.palette = pal;
                    Some(p)
                }
            }
            Step::Show(im)
                if self
                    .shown
                    .as_ref()
                    .is_some_and(|s| s.objs == im.objs && s.palette == im.palette) =>
            {
                None
            }
            Step::Show(im) => {
                // ภาพอยู่ในกรอบของ epoch เดิมได้ ส่งเป็นจุดเริ่มอ่าน ไม่ต้องล้างจอทั้งจอ · ไม่ได้เริ่ม epoch ใหม่กรอบกว้างเต็มจอ
                let state = if !self.wins.is_empty() && fits(&im, &self.wins) {
                    ACQUISITION
                } else {
                    EPOCH_START
                };
                if state == EPOCH_START {
                    self.wins = epoch_windows(&im, self.w, self.h, self.shown.is_some(), travel);
                    self.pal_ver = 0;
                    self.obj_ver = 0;
                    self.epoch += 1;
                } else {
                    self.pal_ver = self.pal_ver.wrapping_add(1);
                    self.obj_ver = self.obj_ver.wrapping_add(1);
                }
                self.shown = Some(im.clone());
                Some(Pend::new(
                    pts90,
                    state,
                    self.epoch,
                    self.wins.clone(),
                    Body::Show {
                        img: im,
                        pal_ver: self.pal_ver,
                        obj_ver: self.obj_ver,
                    },
                ))
            }
            Step::Clear => self
                .shown
                .take()
                .map(|_| Pend::new(pts90, NORMAL, self.epoch, self.wins.clone(), Body::Clear)),
        }
    }
}

/// ตัวทำไฟล์ .sup · แยกจากคำสั่งของหน้าจอ เทสเรียกตรงได้ · progress ได้ (ภาพที่วาดแล้ว, ภาพทั้งหมด)
pub fn export(
    tools: &Path,
    work: &Path,
    doc: &SubDoc,
    req: &PgsReq,
    progress: &dyn Fn(usize, usize, &str),
) -> Result<PgsOut, String> {
    let target = PathBuf::from(&req.target);
    if !target
        .extension()
        .is_some_and(|e| e.eq_ignore_ascii_case("sup"))
    {
        return Err("ไฟล์ PGS ต้องเป็นนามสกุล .sup".into());
    }
    if target.exists() {
        return Err("exists".into());
    }
    let (w, h) = (req.w.clamp(16, 4096), req.h.clamp(16, 4096));
    let fps = fps_code(req.fps_num, req.fps_den);
    let frame_ms = 1000.0 * req.fps_den.max(1) as f64 / req.fps_num.max(1) as f64;
    let prep = prepare(doc, req);
    let (_, bt709) = matrices(&req.opts, h, prep.tv601);
    if req.engine == "super" {
        return export_super(tools, work, &prep, req, progress);
    }
    if req.engine == "seconv" {
        return export_seconv(tools, work, doc, req, progress);
    }
    let enc = Enc::of(&req.opts);
    let doc = &prep.doc;
    let sub = crate::subtitle::subshot::TmpSub::new(work, doc)?;
    let fonts = req
        .movie
        .as_deref()
        .filter(|m| !m.is_empty())
        .and_then(|m| crate::subtitle::subshot::movie_fonts(tools, work, Path::new(m)));
    let pts = change_points(doc, frame_ms);
    let need: Vec<usize> = (0..pts.len()).filter(|&i| active_at(doc, pts[i])).collect();
    let total = need.len();
    let fades = fades_of(doc, &pts, frame_ms);
    // บรรทัด \move (เริ่ม, จบ, ระยะวิ่งแนวตั้งเป็นจุดบนจอ) · กรอบของ epoch เผื่อตามระยะวิ่ง
    let sy = h as f64 / script_play_res_y(doc);
    let moves: Vec<(i64, i64, i32)> = doc
        .events
        .iter()
        .filter(|e| !e.comment && e.end > e.start)
        .filter_map(|e| move_dy(&e.text).map(|dy| (e.start, e.end, (dy * sy).round() as i32)))
        .collect();
    let travel_at = |t: i64| {
        moves
            .iter()
            .filter(|m| t >= m.0 && t < m.1)
            .fold((0, 0), |(u, d), m| (u.max(-m.2), d.max(m.2)))
    };
    let bases = fade_bases(tools, &sub.0, fonts.as_deref(), (w, h), &fades, &enc)?;
    let partial = crate::subtitle::subdoc::partial_of(&target);
    let file = std::fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&partial)
        .map_err(|e| format!("เขียนไฟล์ไม่ได้ {e}"))?;
    let mut wr = BufWriter::new(file);
    let fail = |e: String, p: &Path| {
        let _ = std::fs::remove_file(p);
        Err::<PgsOut, String>(e)
    };
    let mut screen = Screen::new(w as u16, h as u16);
    // คิวก่อนเขียน แก้ชุดที่เครื่องเล่น Blu-ray ถอดไม่ทัน (timing.rs · BUGS ข้อ 168)
    let mut plan = Planner::new(w as u16, h as u16, fps, bt709, enc.k);
    let mut buf = vec![0u8; (w * h * 4) as usize];
    let mut pair: Vec<u8> = vec![];
    let mut done = 0usize;
    let mut cur: Option<(Child, ChildStdout, usize)> = None;
    let mut next_batch = 0usize;
    progress(0, total, "draw");
    for &t in pts.iter() {
        if STOP.load(Ordering::SeqCst) {
            if let Some((mut c, _, _)) = cur.take() {
                let _ = c.kill();
                let _ = c.wait();
            }
            drop(wr);
            return fail("stopped".into(), &partial);
        }
        let pts90 = (t.max(0) as u64 * 90).min(u32::MAX as u64) as u32;
        let img = if active_at(doc, t) {
            // ภาพถัดไปของรอบที่วาดอยู่ หมดรอบเริ่มรอบใหม่
            if cur.as_ref().is_none_or(|c| c.2 == 0) {
                if let Some((mut c, _, _)) = cur.take() {
                    let ok = c
                        .wait()
                        .map(|s| crate::app::tools::tool_succeeded("ffmpeg", &s))
                        .unwrap_or(false);
                    if !ok {
                        let e = ffmpeg_err(&mut c);
                        drop(wr);
                        return fail(e, &partial);
                    }
                }
                let times: Vec<i64> = need[next_batch..(next_batch + BATCH).min(need.len())]
                    .iter()
                    .map(|&k| pts[k])
                    .collect();
                next_batch += times.len();
                match spawn_batch(tools, &sub.0, fonts.as_deref(), w, h, &times) {
                    Ok((c, o)) => cur = Some((c, o, times.len())),
                    Err(e) => {
                        drop(wr);
                        return fail(e, &partial);
                    }
                }
            }
            let Some(c) = cur.as_mut() else {
                drop(wr);
                return fail("เปิดตัววาดซับไม่ได้".into(), &partial);
            };
            if let Err(e) = read_frame(&mut c.1, &mut pair, &mut buf) {
                let msg = ffmpeg_err(&mut c.0);
                let _ = c.0.kill();
                drop(wr);
                return fail(format!("{msg} ({e})"), &partial);
            }
            c.2 -= 1;
            done += 1;
            if done.is_multiple_of(4) || done == total {
                progress(done, total, "draw");
            }
            // ภาพที่ขึ้นอยู่ใช้เลขสีเดิมได้ทุกจุด ส่งแค่จานสีใหม่ ไม่ต้องลดสีและเขียนภาพซ้ำ (ภาพเฟด)
            match screen
                .shown
                .as_ref()
                .and_then(|s| palette_update(s, &buf, w as usize, h as usize, &enc))
            {
                Some(pal) => Step::Pal(pal),
                None => {
                    // บรรทัดที่เฟด ใช้ภาพฐาน (ตอนทึบ แยกเลขสีตามพฤติกรรมตอนเฟด) กับจานสีของเฟรมนี้ เฟรมถัดไปจึงเปลี่ยนแค่จานสีต่อได้
                    let base = fades
                        .iter()
                        .enumerate()
                        .find(|(_, f)| t >= f.0 && t < f.1)
                        .and_then(|(j, _)| bases.get(&j));
                    match base.and_then(|b| {
                        palette_update(b, &buf, w as usize, h as usize, &enc).map(|pal| Image {
                            palette: pal,
                            ..b.clone()
                        })
                    }) {
                        Some(im) => Step::Show(im),
                        None => match image_of(&buf, w as usize, h as usize, &enc) {
                            Some(im) => Step::Show(im),
                            None => Step::Clear,
                        },
                    }
                }
            }
        } else {
            Step::Clear
        };
        let out = screen.step(img, pts90, travel_at(t));
        if let Some(p) = out
            && let Err(e) = plan.push(p, &mut wr)
        {
            drop(wr);
            return fail(format!("เขียนไฟล์ไม่ได้ {e}"), &partial);
        }
    }
    if let Err(e) = plan.finish(&mut wr) {
        drop(wr);
        return fail(format!("เขียนไฟล์ไม่ได้ {e}"), &partial);
    }
    if let Some((mut c, _, _)) = cur.take() {
        let _ = c.wait();
    }
    if let Err(e) = wr.flush() {
        drop(wr);
        return fail(format!("เขียนไฟล์ไม่ได้ {e}"), &partial);
    }
    drop(wr);
    settle(&plan.st, &partial, &target)
}

/// ย้ายไฟล์ที่ทำเสร็จไปชื่อจริง แล้วสรุปผล · ไม่มีภาพเลย หรือชื่อซ้ำ ลบไฟล์ที่ทำค้าง
fn settle(st: &PlanStats, partial: &Path, target: &Path) -> Result<PgsOut, String> {
    if st.images == 0 {
        let _ = std::fs::remove_file(partial);
        return Err("ซับนี้ไม่มีบรรทัดที่ขึ้นบนภาพ จึงไม่มีภาพให้ส่งออก".into());
    }
    if let Err(p) = crate::cover::rename::move_no_replace(partial, target) {
        let _ = std::fs::remove_file(partial);
        return Err(if p.kind == "duplicate" {
            "exists".into()
        } else {
            p.title
        });
    }
    Ok(PgsOut {
        images: st.images,
        pal_updates: st.pal_updates,
        reused: st.reused,
        reduced: st.reduced,
        merged: st.merged,
        max_colors: st.max_colors,
        late: st.late,
        dropped: st.dropped,
        bytes: std::fs::metadata(target).map(|m| m.len()).unwrap_or(0),
        path: target.display().to_string(),
    })
}
