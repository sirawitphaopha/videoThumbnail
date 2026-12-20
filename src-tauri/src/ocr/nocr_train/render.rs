//! วาดตัวอักษรจากฟอนต์ไว้ฝึกและตรวจ (แบ่งจาก nocr_train.rs BUGS ข้อ 850)

use super::*;

/// ชิ้นหลายชิ้นที่รวมเป็นตัวอักษรเดียว (สระกับพยัญชนะ เครื่องหมายคำพูด %) · ตาม ExpandedOcrGroup
pub struct Group {
    pub first: usize,
    pub count: usize,
    pub min_top: i32,
    pub min_y: i32,
    pub bounds: (i32, i32, i32, i32),
    pub preview: Bmp,
}

impl Group {
    /// ทุกชิ้นต้องเป็นภาพ อย่างน้อยสองชิ้น · ภาพตัวอย่างตัดจากภาพทั้งภาพตามกรอบที่ครอบทุกชิ้น
    pub fn create(src: &Bmp, list: &[Piece], start: usize, count: usize) -> Option<Group> {
        if count <= 1 || start + count > list.len() {
            return None;
        }
        let (mut min_top, mut x0, mut y0, mut x1, mut y1) =
            (i32::MAX, i32::MAX, i32::MAX, i32::MIN, i32::MIN);
        for p in &list[start..start + count] {
            let b = p.bmp.as_ref()?;
            min_top = min_top.min(p.top);
            x0 = x0.min(p.x);
            y0 = y0.min(p.y);
            x1 = x1.max(p.x + b.width() as i32);
            y1 = y1.max(p.y + b.height() as i32);
        }
        let preview = copy_rect(src, x0, y0, x1 - x0, y1 - y0);
        Some(Group {
            first: start,
            count,
            min_top,
            min_y: y0,
            bounds: (x0, y0, x1, y1),
            preview,
        })
    }
    pub fn top_margin(&self, list: &[Piece]) -> i32 {
        list[self.first].top - self.min_top
    }
    /// ตัวในฐานแบบขยายจับ ยังไม่มีข้อความกับเส้น · ตาม CreateNOcrChar
    pub fn nchar(&self, list: &[Piece]) -> NChar {
        NChar {
            width: self.preview.width() as i32,
            height: self.preview.height() as i32,
            margin_top: self.top_margin(list),
            expand_count: self.count as i32,
            ..Default::default()
        }
    }
}

/// ภาพสองสีของข้อความ "H   ตัว" ที่วาดแล้ว ตัดแถวใสบน แบ่งชิ้น · H บอกความสูงตัวใหญ่ของบรรทัด ตัวที่ฝึกจึงได้ระยะบนตามจริง
pub struct Rendered {
    pub two: Bmp,
    pub pieces: Vec<Piece>,
}

impl Rendered {
    /// ตัวที่ฝึกออกมาเป็นชิ้นเดียว [H][เว้นวรรค][ตัว]
    pub fn target(&self) -> Option<&Piece> {
        (self.pieces.len() == 3)
            .then(|| &self.pieces[2])
            .filter(|p| p.bmp.is_some())
    }
}

pub(super) fn ass_time(cs: u64) -> String {
    format!(
        "{}:{:02}:{:02}.{:02}",
        cs / 360000,
        cs / 6000 % 60,
        cs / 100 % 60,
        cs % 100
    )
}

/// วาดหลายข้อความด้วยฟอนต์เดียวในรอบเดียวของ ffmpeg แบบซับรูปทั่วไป ตัวขาว ขอบดำ 2 จุด พื้นใส · ข้อความที่มีปีกกาหรือแบ็กสแลชข้าม (แท็กของ ASS)
/// ตาม NOcrTrainer.RenderCharacterImage แล้ว MakeTwoColor(200) CropTop SplitBitmapToLettersNew(เว้นวรรค 10 ล่างขึ้นบน ความสูงขั้นต่ำ 25)
pub fn render(
    tools: &Path,
    work: &Path,
    texts: &[String],
    font: &str,
    size: f32,
    bold: bool,
    italic: bool,
) -> Result<Vec<Option<Rendered>>, String> {
    render_with(tools, work, texts, "H   ", 1.0, font, size, bold, italic)
}

/// แบบ render แต่เลือกข้อความนำหน้าได้ และความสูงภาพเป็นกี่เท่าของขนาดฟอนต์ (ตัวสอนเองของไทยนำด้วย "กกก" และเผื่อที่ให้สระวรรณยุกต์สองชั้น)
#[allow(
    clippy::too_many_arguments,
    reason = "พารามิเตอร์แต่ละตัวเป็นค่าของขั้นตอนนี้โดยตรง รวมเป็นโครงสร้างแล้วอ่านยากกว่าและไม่มีที่อื่นใช้ร่วม (BUGS ข้อ 571.7)"
)]
pub fn render_with(
    tools: &Path,
    work: &Path,
    texts: &[String],
    prefix: &str,
    tall: f32,
    font: &str,
    size: f32,
    bold: bool,
    italic: bool,
) -> Result<Vec<Option<Rendered>>, String> {
    let mut out: Vec<Option<Rendered>> = Vec::with_capacity(texts.len());
    // ทีละไม่เกิน 64 ข้อความแบบ BATCH ของ pgs.rs · 100 ภาพต่อรอบ ffmpeg ฟ้องหน่วยความจำไม่พอ (นิพจน์ setpts ยาวเกิน เจอตอนเทส 16 พ.ย. 2569)
    for chunk in texts.chunks(64) {
        let longest = chunk.iter().map(|t| t.chars().count()).max().unwrap_or(1) + 4;
        let w = (((size * longest as f32 * 1.4) as u32 + 48).max(64) + 1) & !1;
        // สูงพอดีบรรทัดบวกขอบบนล่างข้างละ 12 แบบภาพของ Subtitle Edit (ขอบ 10 กับเส้นขอบ 2) · ภาพสูงกว่านี้ ที่ว่างใต้ตัวอักษรยาวเกินความสูงบรรทัดขั้นต่ำ 25
        // ตัวแบ่งบรรทัดจะนับเป็นบรรทัดว่างอีกบรรทัด ชิ้นที่ได้ไม่ใช่ [H][เว้นวรรค][ตัว] ฝึกไม่ได้สักตัว (เจอตอนเทส 16 พ.ย. 2569) · ขนาดฟอนต์ของ ASS คือความสูงบรรทัด
        let h = (((size * tall).ceil() as u32 + 24).max(32) + 1) & !1;
        let mut ass = format!(
            "[Script Info]\nScriptType: v4.00+\nPlayResX: {w}\nPlayResY: {h}\nScaledBorderAndShadow: yes\nYCbCr Matrix: None\nWrapStyle: 2\n\n[V4+ Styles]\n\
             Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\n\
             Style: T,{font},{size},&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,{},{},0,0,100,100,0,0,1,2,0,7,12,12,12,1\n\n[Events]\n\
             Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n",
            if bold { -1 } else { 0 },
            if italic { -1 } else { 0 }
        );
        let mut times = vec![];
        let mut used = vec![];
        for (i, t) in chunk.iter().enumerate() {
            let ok = !t.contains(['{', '}', '\\', '\n']);
            used.push(ok);
            times.push(i as i64 * 1_000_000 + 500_000);
            if ok {
                ass.push_str(&format!(
                    "Dialogue: 0,{},{},T,,0,0,0,,{prefix}{t}\n",
                    ass_time(i as u64 * 100),
                    ass_time(i as u64 * 100 + 100)
                ));
            }
        }
        // ชื่อไม่ซ้ำต่อครั้ง · ภาพตัวอย่างกับการฝึกที่รันพร้อมกันไม่เขียนทับไฟล์ของกันและกัน (ผู้ช่วยตรวจทาน R4 · เดิมผูกเลขโปรเซสอย่างเดียว ฝึกผิดฟอนต์ได้)
        let file = work.join(format!(
            "sub-nocrtrain-{}-{}.ass",
            std::process::id(),
            crate::cover::poster_image::unique()
        ));
        std::fs::write(&file, ass).map_err(|e| format!("เขียนไฟล์ชั่วคราวไม่ได้ {e}"))?;
        let res = (|| {
            let (mut child, mut o) =
                crate::subtitle::pgs::spawn_pair(tools, &file, None, w, h, w, h, &times)?;
            let mut pair = vec![0u8; (w * h * 6) as usize];
            let mut buf = vec![0u8; (w * h * 4) as usize];
            let mut part = vec![];
            for ok in &used {
                if let Err(e) = o.read_exact(&mut pair) {
                    let mut err = String::new();
                    if let Some(mut s) = child.stderr.take() {
                        let _ = s.read_to_string(&mut err);
                    }
                    let _ = child.wait();
                    let last = err
                        .lines()
                        .rev()
                        .find(|l| !l.trim().is_empty())
                        .unwrap_or("")
                        .to_string();
                    return Err(format!("ffmpeg วาดตัวอักษรไม่ครบ {e} {last}"));
                }
                if !ok {
                    part.push(None);
                    continue;
                }
                crate::subtitle::pgs::pair_to_rgba(&pair, &mut buf);
                let img = image::RgbaImage::from_raw(w, h, buf.clone()).ok_or("ภาพผิดขนาด")?;
                part.push(Some(split_rendered(&img)));
            }
            let _ = child.wait();
            Ok::<_, String>(part)
        })();
        let _ = std::fs::remove_file(&file);
        out.extend(res?);
    }
    Ok(out)
}

/// ภาพที่วาดแล้วเป็นภาพสองสีกับชิ้น
pub fn split_rendered(img: &Bmp) -> Rendered {
    let two = crate::ocr::ocrprep::make_two_color(img, TWO_COLOR);
    let (two, _) = crate::ocr::nocr_text::crop_top(&two);
    let pieces = split_letters(
        &two,
        PIXELS_ARE_SPACE,
        false,
        false,
        MIN_LINE_HEIGHT,
        false,
        -1.0,
    );
    Rendered { two, pieces }
}

/// ฟอนต์ที่ลงไว้ในเครื่อง (ของ Windows หรือลงเฉพาะผู้ใช้) ตามลำดับที่ส่งมา ไม่ซ้ำ · ไม่เจอสักตัวใช้ Arial · ตาม GetInstalledFonts
pub fn installed_fonts(names: &[String]) -> Vec<String> {
    let mut v: Vec<String> = vec![];
    for h in crate::subtitle::fonts::find(Path::new(""), names) {
        if !h.from.is_empty() && !v.iter().any(|x| x.eq_ignore_ascii_case(&h.name)) {
            v.push(h.name);
        }
    }
    if v.is_empty() {
        v.push("Arial".into());
    }
    v
}
