//! ภาพตัวอย่างก่อนแปลงซับภาพ อ่าน BDN XML ตัด SUP ทีละภาพ
//! แยกจาก imgconv/mod.rs ตอนแบ่งไฟล์ทั้งโปรเจกต์ (BUGS ข้อ 153 ขั้น 12) ย้ายมาทั้งก้อน · ของที่ mod.rs กับไฟล์ข้างกันใช้ร่วม เติม pub(crate) เท่าที่ตัวคอมไพล์ต้องการ
use super::*;

// ---------------------------------------------------------------- ภาพตัวอย่าง

/// ภาพหนึ่งชิ้นของซับหนึ่งภาพ (ซับหนึ่งภาพมีได้สองชิ้นตามสองกรอบของ PGS) · png เป็น data URL
#[derive(Serialize, Debug, Clone)]
pub struct PrevGraphic {
    pub png: String,
    pub x: u32,
    pub y: u32,
    pub w: u32,
    pub h: u32,
}

#[derive(Serialize, Debug, Default)]
#[serde(rename_all = "camelCase")]
pub struct ImgPreview {
    /// จำนวนภาพทั้งหมดของผลที่จะได้ กับภาพที่ส่งมา
    pub total: usize,
    pub index: usize,
    /// ขนาดจอของผล
    pub w: u32,
    pub h: u32,
    pub start: i64,
    pub end: i64,
    pub forced: bool,
    pub graphics: Vec<PrevGraphic>,
    pub warnings: Vec<String>,
}

/// เหตุการณ์หนึ่งใน BDN XML · ไฟล์ภาพกับตำแหน่ง
#[derive(Debug, Clone, PartialEq)]
pub struct BdnEvent {
    pub start: i64,
    pub end: i64,
    pub forced: bool,
    pub graphics: Vec<(String, u32, u32, u32, u32)>,
}

/// อ่าน BDN XML ที่ BDSup2Sub++ เขียน · ขนาดจอจาก VideoFormat · เวลา HH:MM:SS:FF คิดด้วย FrameRate
/// อ่านด้วย crate quick-xml (BUGS ข้อ 313.2) เดิมหาข้อความ <Event กับชื่อคุณสมบัติเอง อ่านเครื่องหมายคำพูดเดี่ยวและชื่อไฟล์ที่มี &amp; ไม่ได้
pub fn parse_bdn(xml: &str) -> ((u32, u32), Vec<BdnEvent>) {
    let els = crate::app::xml::elements(xml);
    let fmt = els.iter().find(|e| e.name == "Format");
    let get = |k: &str| fmt.and_then(|f| f.attr(k));
    let canvas = match get("VideoFormat")
        .unwrap_or_default()
        .to_ascii_lowercase()
        .as_str()
    {
        "1080p" | "1080i" => (1920, 1080),
        "720p" => (1280, 720),
        "576i" | "576p" => (720, 576),
        "480i" | "480p" => (720, 480),
        "1440x1080" => (1440, 1080),
        _ => (0, 0),
    };
    let fps: f64 = get("FrameRate")
        .and_then(|v| v.parse().ok())
        .filter(|v: &f64| *v > 1.0)
        .unwrap_or(25.0);
    let tc = |s: &str| -> Option<i64> {
        let p: Vec<f64> = s
            .split(':')
            .map(|x| x.parse().ok())
            .collect::<Option<_>>()?;
        if p.len() != 4 {
            return None;
        }
        // เฟรมเรตแบบ 23.976 ใช้นาฬิกา 24 เฟรมต่อวินาทีตามที่ BDN นับ แล้วคูณ 1.001 กลับเป็นเวลาจริง
        let nominal = fps.round().max(1.0);
        let frames = (p[0] * 3600.0 + p[1] * 60.0 + p[2]) * nominal + p[3];
        Some((frames * 1000.0 / fps).round() as i64)
    };
    let mut out = vec![];
    for (i, e) in els.iter().enumerate().filter(|(_, e)| e.name == "Event") {
        // เวลาเริ่มอ่านไม่ออก ใช้เวลาจบของภาพก่อนหน้า ภาพยังอยู่ในลำดับเดิม ไม่ไปกองที่ต้นเรื่อง (BUGS ข้อ 1534)
        let start = tc(&e.attr("InTC").unwrap_or_default())
            .unwrap_or_else(|| out.last().map_or(0, |p: &BdnEvent| p.end.max(p.start)));
        let mut ev = BdnEvent {
            start,
            end: tc(&e.attr("OutTC").unwrap_or_default()).unwrap_or(start),
            forced: e
                .attr("Forced")
                .is_some_and(|v| v.eq_ignore_ascii_case("true")),
            graphics: vec![],
        };
        for g in els
            .iter()
            .filter(|g| g.name == "Graphic" && g.up == Some(i))
        {
            let n = |k: &str| g.attr(k).and_then(|v| v.parse().ok()).unwrap_or(0u32);
            if !g.text.is_empty() {
                ev.graphics
                    .push((g.text.clone(), n("X"), n("Y"), n("Width"), n("Height")));
            }
        }
        out.push(ev);
    }
    (canvas, out)
}

/// ภาพตัวอย่างของซับ PGS แปลงเฉพาะภาพที่ดูอยู่ (BUGS ข้อ 142 พี่กันทัก 16 พ.ย. 2569 "ช้ามากตรงนี้ มันควรแปลเเค่ภาพที่ดูอยู่ไหม")
/// เดิมแปลงทั้งไฟล์แล้วแปลงกลับเป็น BDN อีกรอบ ไฟล์ 439 ภาพรอนาน · ซับ VobSub และการเปลี่ยนอัตราเฟรมที่ให้เดาอัตราเฟรมต้นทางเอง ยังแปลงทั้งไฟล์
fn preview_one(
    tools: &Path,
    work: &Path,
    req: &ImgReq,
    index: usize,
    cancel: &dyn Fn() -> bool,
) -> Result<Option<ImgPreview>, String> {
    // จัดเส้นฐานต้องเห็นทุกภาพก่อนจึงรู้ว่าเส้นฐานส่วนมากอยู่ที่ไหน แปลงทั้งไฟล์
    if req.kind == "vobsub"
        || req.align_base
        || (req.fps_source == "auto" && req.fps_target != "keep")
    {
        return Ok(None);
    }
    let src = sup_source(tools, work, req, cancel)?;
    if !src
        .extension()
        .is_some_and(|e| e.eq_ignore_ascii_case("sup"))
    {
        return Ok(None);
    }
    let data = std::fs::read(&src).map_err(|e| e.to_string())?;
    let shows = sup_shows(work, &src, &data);
    let total = shows.len();
    if total == 0 {
        return Ok(None);
    }
    let i = index.min(total - 1);
    let (t, te) = shows[i];
    let Some(one) = sup_cut(&data, t, te) else {
        return Ok(None);
    };
    // เวลาที่ภาพนี้ควรขึ้นในผล ใช้เลือกภาพจากผลของไฟล์เล็ก (ไฟล์เล็กอาจมีภาพก่อนหน้าในยุคเดียวกันหรือภาพที่ขึ้นต่อทันที)
    let factor = match (req.fps_source.parse::<f64>(), req.fps_target.parse::<f64>()) {
        (Ok(a), Ok(b)) if b > 0.0 => a / b,
        _ => 1.0,
    };
    let want = (t * 1000.0 * factor) as i64 + req.delay;
    let target = PathBuf::from(&req.target);
    let kind = out_kind(&target)?;
    let key = {
        let mut r = req.clone();
        r.target = format!("x.{kind}");
        // v2 เลือกภาพจากเวลา ผลของรุ่นแรกที่นับชุดแสดงผิดใช้ไม่ได้
        let s = format!("v2|{r:?}|{}|{i}", source_key(req));
        short_hash(&s)
    };
    let dir = work.join(format!("imgconv-one-{key}"));
    let made = Shown::at(dir.clone());
    if !made.ready() {
        let input = |dir: &Path| {
            let input = dir.join("one.sup");
            std::fs::write(&input, &one).map_err(|e| e.to_string())?;
            Ok(input)
        };
        made.make((tools, work), req, kind, input, cancel)?;
        // กดย้อนกลับไปภาพเดิมได้ทันที
        keep_latest(work, "imgconv-one-", &dir, 60);
    }
    let ((w, h), evs) = made.events()?;
    let Some(ev) = evs.iter().min_by_key(|e| (e.start - want).abs()) else {
        return Ok(Some(ImgPreview {
            w,
            h,
            total,
            index: i,
            ..Default::default()
        }));
    };
    made.answer((w, h), ev, (i, total)).map(Some)
}

/// ภาพตัวอย่างของผลที่จะได้ ภาพที่ index · แปลงทั้งไฟล์ด้วยตัวเลือกเดียวกับตอนแปลงจริงลงโฟลเดอร์ชั่วคราว แล้วให้ BDSup2Sub++ แปลงผลนั้นต่อเป็น BDN XML กับ PNG
/// (palette keep resolution keep ภาพจึงเป็นพิกเซลของผลจริง รวม VobSub ที่เหลือ 4 สี) · เก็บผลไว้ตามตัวเลือก เปลี่ยนแค่ภาพที่ดูไม่ต้องแปลงใหม่
pub fn preview(
    tools: &Path,
    work: &Path,
    req: &ImgReq,
    index: usize,
    cancel: &dyn Fn() -> bool,
) -> Result<ImgPreview, String> {
    // แปลงทีละภาพไม่สำเร็จ ลองแบบทั้งไฟล์ต่อ ยกเว้นคนกดเปลี่ยนภาพหรือปิดหน้าต่างไปแล้ว
    match preview_one(tools, work, req, index, cancel) {
        Ok(Some(r)) => return Ok(r),
        Err(e) if cancel() => return Err(e),
        _ => {}
    }
    preview_full(tools, work, req, index, cancel)
}

/// ไฟล์ต้นทางพร้อมขนาดกับเวลาแก้ · แก้ไฟล์ซับแล้วเปิดดูใหม่ต้องไม่เห็นภาพเก่า (BUGS ข้อ 1526)
pub(super) fn source_key(req: &ImgReq) -> String {
    let src = Path::new(&req.src);
    // VobSub ภาพอยู่ใน .sub คู่กัน
    let pair = crate::subtitle::subs::cache_key(&src.with_extension("sub"), req.ff);
    format!("{}|{pair}", crate::subtitle::subs::cache_key(src, req.ff))
}

/// ภาพตัวอย่างแบบแปลงทั้งไฟล์แล้วแปลงกลับเป็น BDN (ทางเดิม) เก็บผลไว้ เปลี่ยนภาพที่ดูไม่ต้องแปลงใหม่
pub(crate) fn preview_full(
    tools: &Path,
    work: &Path,
    req: &ImgReq,
    index: usize,
    cancel: &dyn Fn() -> bool,
) -> Result<ImgPreview, String> {
    let target = PathBuf::from(&req.target);
    let kind = out_kind(&target)?;
    let key = {
        let mut r = req.clone();
        r.target = format!("x.{kind}");
        let s = format!("{r:?}|{}", source_key(req));
        short_hash(&s)
    };
    let dir = work.join(format!("imgconv-prev-{key}"));
    let made = Shown::at(dir.clone());
    if !made.ready() {
        let (input, _in_dir) = input_file(tools, work, req, cancel)?;
        made.make((tools, work), req, kind, |_| Ok(input), cancel)?;
        keep_latest(work, "imgconv-prev-", &dir, 3);
    }
    let ((w, h), evs) = made.events()?;
    let i = index.min(evs.len().saturating_sub(1));
    let Some(ev) = evs.get(i) else {
        return Ok(ImgPreview {
            w,
            h,
            ..Default::default()
        });
    };
    made.answer((w, h), ev, (i, evs.len()))
}
