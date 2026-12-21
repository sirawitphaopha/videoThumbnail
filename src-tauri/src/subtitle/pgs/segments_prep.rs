//! เตรียมก่อนเขียนส่วนข้อมูล PGS รหัสอัตราเฟรม แปลงสี RGB กับ YCrCb ความสูงของสคริปต์ สไตล์ซับข้อความ และเมทริกซ์สี
//! แยกจาก pgs/segments.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R4 (BUGS ข้อ 977.4) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด
#![allow(
    clippy::unwrap_used,
    reason = "ของเดิมก่อนตั้งราวกั้น เก็บทีละไฟล์ จำนวนต่อไฟล์ห้ามเพิ่ม scripts/check-rust-guard.mjs BUGS ข้อ 195.4"
)]
use super::*;

// ---------------------------------------------------------------- เขียนส่วนของ PGS

/// รหัสอัตราเฟรมใน PCS · 23.976 24 25 29.97 50 59.94
pub fn fps_code(num: u32, den: u32) -> u8 {
    let f = num as f64 / den.max(1) as f64;
    [
        (23.976, 0x10),
        (24.0, 0x20),
        (25.0, 0x30),
        (29.97, 0x40),
        (50.0, 0x60),
        (59.94, 0x70),
    ]
    .iter()
    .min_by(|a, b| (a.0 - f).abs().partial_cmp(&(b.0 - f).abs()).unwrap())
    .map_or(0x10, |x| x.1)
}

/// สี RGB เป็น Y Cr Cb ช่วงสีแบบทีวี (16 ถึง 235)
pub fn ycrcb(r: u8, g: u8, b: u8, bt709: bool) -> (u8, u8, u8) {
    let (kr, kb) = if bt709 {
        (0.2126, 0.0722)
    } else {
        (0.299, 0.114)
    };
    let (r, g, b) = (r as f64 / 255.0, g as f64 / 255.0, b as f64 / 255.0);
    let y = kr * r + (1.0 - kr - kb) * g + kb * b;
    let cb = (b - y) / (2.0 * (1.0 - kb));
    let cr = (r - y) / (2.0 * (1.0 - kr));
    let q = |v: f64| v.round().clamp(0.0, 255.0) as u8;
    (
        q(16.0 + 219.0 * y),
        q(128.0 + 224.0 * cr),
        q(128.0 + 224.0 * cb),
    )
}

/// Y Cr Cb ช่วงทีวีกลับเป็น RGB แบบที่ตัวเล่นถอดจานสีของ PGS
pub fn rgb_of(y: u8, cr: u8, cb: u8, bt709: bool) -> [u8; 3] {
    let (kr, kb) = if bt709 {
        (0.2126, 0.0722)
    } else {
        (0.299, 0.114)
    };
    let yf = (y as f64 - 16.0) / 219.0;
    let (crf, cbf) = ((cr as f64 - 128.0) / 224.0, (cb as f64 - 128.0) / 224.0);
    let r = yf + 2.0 * (1.0 - kr) * crf;
    let b = yf + 2.0 * (1.0 - kb) * cbf;
    let g = (yf - kr * r - kb * b) / (1.0 - kr - kb);
    let q = |v: f64| (v * 255.0).round().clamp(0.0, 255.0) as u8;
    [q(r), q(g), q(b)]
}

/// สีที่ตัวเล่นแสดงจริงเมื่อซับบอกว่าเป็น TV.601 แต่ภาพเป็น BT.709 (mpv ทำแบบ VSFilter) · แปลงเป็น YCbCr ด้วย BT.601 แล้วถอดด้วย BT.709
pub fn mangle601(c: [u8; 3]) -> [u8; 3] {
    let (y, cr, cb) = ycrcb(c[0], c[1], c[2], false);
    rgb_of(y, cr, cb, true)
}

/// ซับบอกตารางสีเป็น TV.601 ไหม · ไม่มีบรรทัด YCbCr Matrix นับเป็น TV.601 แบบ libass กับ mpv (ค่าเดิมของ VSFilter)
/// PlayResY ของซับ ASS · ไม่มีใช้ 288 แบบ libass
pub fn script_play_res_y(doc: &SubDoc) -> f64 {
    use crate::subtitle::subdoc::Item;
    doc.skeleton
        .iter()
        .find_map(|it| match it {
            Item::Line { t, .. } => t
                .trim_start_matches('\u{FEFF}')
                .trim()
                .to_ascii_lowercase()
                .strip_prefix("playresy:")
                .and_then(|v| v.trim().parse::<f64>().ok()),
            _ => None,
        })
        .filter(|&v| v > 0.0)
        .unwrap_or(288.0)
}

/// ระยะแนวตั้งที่ข้อความของ \move(x1,y1,x2,y2…) วิ่ง หน่วยของสคริปต์ ค่าบวกคือวิ่งลง (BUGS ข้อ 126)
pub fn move_dy(text: &str) -> Option<f64> {
    let t = tags_of(text);
    let i = t.find("\\move(")?;
    let rest = &t[i + 6..];
    let a: Vec<f64> = rest[..rest.find(')')?]
        .split(',')
        .filter_map(|s| s.trim().parse().ok())
        .collect();
    (a.len() >= 4).then(|| a[3] - a[1])
}

pub fn script_tv601(doc: &SubDoc) -> bool {
    use crate::subtitle::subdoc::Item;
    let v = doc.skeleton.iter().find_map(|it| match it {
        Item::Line { t, .. } => {
            let s = t.trim_start_matches('\u{FEFF}').trim();
            s.to_ascii_lowercase()
                .strip_prefix("ycbcr matrix:")
                .map(|v| v.trim().to_string())
        }
        _ => None,
    });
    v.is_none_or(|v| v == "tv.601")
}

/// ตั้งบรรทัด YCbCr Matrix เป็น None ให้ libass วาดสีตรงตามสไตล์ · ไม่มีบรรทัดนี้ใส่ต่อจาก [Script Info]
/// ตัวกรอง subtitles ของ ffmpeg วาดซับ TV.601 TV.709 หรือไม่มีบรรทัดนี้ลงภาพ RGB แล้วบีบสีเหลือช่วง 16 ถึง 235 สีจึงหม่น
/// (วัดแล้ว 14 พ.ย. 2569 สีเหลือง 255,215,0 ได้ 235,201,16 เท่าสูตร 16 + สี × 219 ÷ 255 · ตั้ง None หรือ PC.709 ได้ 255,215,0)
pub fn set_matrix_none(doc: &mut SubDoc) {
    use crate::subtitle::subdoc::Item;
    let eol = doc.eol.clone();
    let mut found = false;
    for it in &mut doc.skeleton {
        if let Item::Line { t, .. } = it
            && t.trim_start_matches('\u{FEFF}')
                .trim()
                .to_ascii_lowercase()
                .starts_with("ycbcr matrix:")
        {
            *t = "YCbCr Matrix: None".into();
            found = true;
        }
    }
    if found {
        return;
    }
    let at = doc.skeleton.iter().position(|it| matches!(it, Item::Line { t, .. } if t.trim_start_matches('\u{FEFF}').trim().eq_ignore_ascii_case("[script info]")));
    match at {
        Some(i) => doc.skeleton.insert(
            i + 1,
            Item::Line {
                t: "YCbCr Matrix: None".into(),
                e: eol,
            },
        ),
        None => {
            doc.skeleton.insert(
                0,
                Item::Line {
                    t: "[Script Info]".into(),
                    e: eol.clone(),
                },
            );
            doc.skeleton.insert(
                1,
                Item::Line {
                    t: "YCbCr Matrix: None".into(),
                    e: eol,
                },
            );
        }
    }
}

/// #RRGGBB กับความโปร่งใส (0 ทึบ 255 ใส) เป็นสีแบบ ASS &HAABBGGRR · อ่านไม่ออกได้ขาว
fn ass_col(hex: &str, alpha: u8) -> String {
    let h = hex.trim().trim_start_matches('#');
    let v = if h.len() == 6 {
        u32::from_str_radix(h, 16).unwrap_or(0xFFFFFF)
    } else {
        0xFFFFFF
    };
    let (r, g, b) = ((v >> 16) & 255, (v >> 8) & 255, v & 255);
    format!("&H{alpha:02X}{b:02X}{g:02X}{r:02X}")
}

/// สไตล์ Default ของซับ SRT ตามที่ตั้งในหน้าต่างส่งออก · ช่องเรียงตาม Format ของ [V4+ Styles] ใน subdoc.rs (23 ช่อง)
pub fn srt_style(st: &SrtStyle) -> crate::subtitle::subdoc::Style {
    let n = |v: f64, lo: f64, hi: f64| {
        let v = if v.is_finite() { v.clamp(lo, hi) } else { lo };
        let s = format!("{v:.2}");
        s.trim_end_matches('0').trim_end_matches('.').to_string()
    };
    let font = {
        let f = st.font.replace(',', " ");
        if f.trim().is_empty() {
            "Tahoma".to_string()
        } else {
            f.trim().to_string()
        }
    };
    let shadow_a = (255.0 * (1.0 - st.shadow_opacity.min(100) as f64 / 100.0)).round() as u8;
    let b = |on: bool| if on { "-1" } else { "0" }.to_string();
    let fields = vec![
        "Default".into(),
        font,
        n(st.size, 8.0, 300.0),
        ass_col(&st.color, 0),
        "&H000000FF".into(),
        ass_col(&st.outline_color, 0),
        ass_col(&st.shadow_color, shadow_a),
        b(st.bold),
        b(st.italic),
        "0".into(),
        "0".into(),
        "100".into(),
        "100".into(),
        "0".into(),
        "0".into(),
        "1".into(),
        n(st.outline, 0.0, 20.0),
        n(st.shadow, 0.0, 20.0),
        st.align.clamp(1, 9).to_string(),
        n(st.margin_h, 0.0, 900.0),
        n(st.margin_h, 0.0, 900.0),
        n(st.margin_v, 0.0, 500.0),
        "1".into(),
    ];
    crate::subtitle::subdoc::Style {
        id: 1,
        fields,
        ..Default::default()
    }
}

/// เอกสารที่ส่งให้ libass วาด กับข้อมูลสีของซับ
pub struct Prepared {
    pub doc: SubDoc,
    /// ซับบอก TV.601 (หรือไม่บอก) ใช้คิดสีแบบตัวเล่นเมื่อภาพเป็น BT.709
    pub tv601: bool,
}

/// ASS SSA ตั้ง YCbCr Matrix เป็น None · SRT VTT แปลงเป็น ASS ภาพสูง 1080 ตามสัดส่วนภาพ ใช้สไตล์ที่ตั้งไว้ (ไม่ส่งมาใช้ค่าตั้งต้น)
pub fn prepare(doc: &SubDoc, req: &PgsReq) -> Prepared {
    if doc.kind == "ass" || doc.kind == "ssa" {
        let tv601 = script_tv601(doc);
        let mut d = doc.clone();
        set_matrix_none(&mut d);
        return Prepared { doc: d, tv601 };
    }
    let (w, h) = (req.w.max(16) as f64, req.h.max(16) as f64);
    let mut d =
        crate::subtitle::subdoc::to_ass(doc, (((1080.0 * w / h).round() as u32).max(16), 1080));
    set_matrix_none(&mut d);
    d.styles = vec![srt_style(&req.style.clone().unwrap_or_default())];
    Prepared {
        doc: d,
        tv601: false,
    }
}

/// ตารางสีของจานสี PGS กับตารางที่ใช้แปลงสีของซับ · (ตัวเล่นถอดด้วยแบบไหน, เข้ารหัสด้วยแบบไหน) จริงคือ BT.709
pub fn matrices(opts: &PgsOpts, h: u32, tv601: bool) -> (bool, bool) {
    let out709 = match opts.matrix.as_str() {
        "709" => true,
        "601" => false,
        _ => h > 576,
    };
    let coef709 = if opts.vsfilter && tv601 && out709 {
        false
    } else {
        out709
    };
    (out709, coef709)
}
