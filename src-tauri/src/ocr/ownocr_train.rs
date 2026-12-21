//! สอนตัวสอนเองทีละก้อน และฝึกจากฟอนต์ วาดพยางค์ที่รู้ว่าก้อนไหนคืออะไรแล้วสอนเอง
//! แยกจาก ownocr.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R2 (BUGS ข้อ 977.2) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด
use super::*;

// ---------------------------------------------------------------- สอน

/// วิธีสร้างเส้นตรวจของตัวที่สอน จำนวนเส้นกับวิธีสุ่ม (clippy too_many_arguments BUGS ข้อ 500.5)
#[derive(Debug, Clone, Copy)]
pub struct LineGen {
    pub lines: usize,
    pub algo: Algo,
}

/// ฟอนต์ที่ใช้ฝึก ชื่อ ขนาด ตัวหนา ตัวเอียง (clippy too_many_arguments BUGS ข้อ 500.5)
#[derive(Debug, Clone, Copy)]
pub struct FontSpec<'a> {
    pub name: &'a str,
    pub size: f32,
    pub bold: bool,
    pub italic: bool,
}

/// สอนหนึ่งก้อน (หรือหลายก้อนเป็นกลุ่มเดียวเมื่อ group มีหลายตัว) ข้อความว่างคือก้อนที่ให้ข้ามตอนอ่าน (จุดของ i ที่สอนแยก)
/// pieces กับลำดับมาจาก ReadOut::Teach · top ของชิ้นคือตำแหน่งที่เก็บในฐานอยู่แล้ว
pub fn teach(
    db: &mut NOcrDb,
    pieces: &[Piece],
    group: &[usize],
    text: &str,
    italic: bool,
    lg: LineGen,
    rng: &mut Rng,
) -> Option<()> {
    let LineGen { lines, algo } = lg;
    let ps: Vec<&Piece> = group
        .iter()
        .map(|&i| pieces.get(i))
        .collect::<Option<_>>()?;
    let (bmp, top) = if ps.len() == 1 {
        (ps[0].bmp.clone()?, ps[0].top)
    } else {
        let x0 = ps.iter().map(|p| p.x).min()?;
        let y0 = ps.iter().map(|p| p.y).min()?;
        let x1 = ps
            .iter()
            .map(|p| p.x + p.bmp.as_ref().map_or(0, |b| b.width() as i32))
            .max()?;
        let y1 = ps
            .iter()
            .map(|p| p.y + p.bmp.as_ref().map_or(0, |b| b.height() as i32))
            .max()?;
        let mut im = RgbaImage::new((x1 - x0) as u32, (y1 - y0) as u32);
        for p in &ps {
            for (x, y, c) in p.bmp.as_ref()?.enumerate_pixels() {
                if c[3] > 0 {
                    im.put_pixel(x + (p.x - x0) as u32, y + (p.y - y0) as u32, *c);
                }
            }
        }
        let top = ps.iter().map(|p| p.top - (p.y - y0)).min()?;
        (im, top.max(0))
    };
    let mut c = NChar {
        text: text.into(),
        width: bmp.width() as i32,
        height: bmp.height() as i32,
        margin_top: top,
        italic,
        expand_count: if ps.len() > 1 { ps.len() as i32 } else { 0 },
        ..Default::default()
    };
    generate(lines, false, &mut c, &bmp, algo, rng);
    db.add(c);
    Some(())
}

// ---------------------------------------------------------------- ฝึกจากฟอนต์

/// ตัวหลักของไทย (พยัญชนะ สระหน้า สระหลัง เลข เครื่องหมาย) · ก้อนล่าง · ก้อนบน
pub const THAI_BASES: &str = "กขฃคฅฆงจฉชซฌญฎฏฐฑฒณดตถทธนบปผฝพฟภมยรฤลฦวศษสหฬอฮะาเแโใไๅ๐๑๒๓๔๕๖๗๘๙ๆฯ";
pub const THAI_BELOW: &str = "\u{e38}\u{e39}\u{e3a}";
pub const THAI_ABOVE: &str =
    "\u{e31}\u{e34}\u{e35}\u{e36}\u{e37}\u{e47}\u{e48}\u{e49}\u{e4a}\u{e4b}\u{e4c}\u{e4d}";

/// ฝึกจากฟอนต์ · วาดแต่ละพยางค์ จัดผัง แล้วจับคู่ก้อนกับตัวอักษรตามตำแหน่ง ก้อนที่ฐานยังอ่านไม่ออกเป็นตัวนั้นสอนเพิ่ม
/// ก้อนบนก้อนล่างที่ไม่ผูกกับตัวหลักหรือจำนวนก้อนไม่ตรงที่คาด ข้ามพยางค์นั้น · คืนจำนวนก้อนที่สอนกับพยางค์ที่ข้าม
pub fn train_font(
    tools: &Path,
    work: &Path,
    db: &mut NOcrDb,
    spec: FontSpec<'_>,
    lg: LineGen,
    rng: &mut Rng,
) -> Result<(usize, Vec<String>), String> {
    let (
        FontSpec {
            name: font,
            size,
            bold,
            italic,
        },
        LineGen { lines, algo },
    ) = (spec, lg);
    let clusters = thai_clusters();
    // นำด้วย ก สามตัว แถบตัวอักษรของภาพจึงเป็นแถบของพยัญชนะไทยแบบตอนอ่าน (นำด้วย H แล้วแถบเพี้ยน ไ ใ ป ฝ จับคู่ไม่ได้ เจอตอนเทส 16 พ.ย. 2569)
    let renders = crate::ocr::nocr_train::render_with(
        tools,
        work,
        &clusters,
        "กกก   ",
        1.7,
        font,
        size,
        bold,
        italic,
    )?;
    let mut learned = 0;
    let mut skipped = vec![];
    let mut made: Vec<(String, Bmp)> = vec![];
    for (s, r) in clusters.iter().zip(renders) {
        let Some(r) = r else {
            skipped.push(s.clone());
            continue;
        };
        let l = layout(blobs(&r.two));
        if l.groups.len() < 3 {
            skipped.push(s.clone());
            continue;
        }
        let groups = &l.groups[3..];
        let (eb, el, eu) = split_cluster(s);
        // แ วาดเป็น เ สองก้อน ตัวอ่านต่อ เเ เป็น แ · เครื่องหมายคำพูดสองขีดสอนเป็นอะพอสทรอฟีสองตัว ตัวอ่านต่อเป็นเครื่องหมายคำพูด
        let eb: Vec<String> = match s.as_str() {
            "แ" => vec!["เ".into(), "เ".into()],
            "\"" => vec!["'".into(), "'".into()],
            _ => eb,
        };
        if groups.len() != eb.len() {
            skipped.push(s.clone());
            continue;
        }
        let mut todo: Vec<(Vec<usize>, String)> = vec![];
        for (g, t) in groups.iter().zip(&eb) {
            let mut part = g.bases.clone();
            // หางที่แยกเป็นก้อนล่างของ ญ ฐ (พยางค์ไม่มีสระล่าง) เป็นส่วนของตัวหลัก
            if el.is_empty() {
                part.extend(&g.below);
            }
            todo.push((part, t.clone()));
        }
        let below: Vec<usize> = if el.is_empty() {
            vec![]
        } else {
            groups
                .iter()
                .flat_map(|g| g.below.iter().copied())
                .collect()
        };
        let above: Vec<usize> = groups
            .iter()
            .flat_map(|g| g.above.iter().copied())
            .collect();
        // สระบนกับวรรณยุกต์ที่ติดกันเป็นก้อนเดียว สอนเป็นก้อนคู่ (ข้อความสองอักขระเรียงล่างขึ้นบน)
        let eu: Vec<String> = if above.len() == 1 && eu.len() > 1 {
            vec![eu.concat()]
        } else {
            eu
        };
        if below.len() != el.len() || above.len() != eu.len() {
            skipped.push(s.clone());
            continue;
        }
        todo.extend(
            below
                .iter()
                .zip(&el)
                .chain(above.iter().zip(&eu))
                .map(|(i, t)| (vec![*i], t.clone())),
        );
        for (parts, t) in todo {
            if parts.len() == 1 {
                let b = &l.blobs[parts[0]];
                let top = l.margin(b);
                if db
                    .match_single(
                        &b.bmp,
                        top,
                        crate::ocr::nocr::Look::new(true, 25, false),
                        false,
                        Placement::Unknown,
                    )
                    .0
                    .is_some_and(|m| m.text == t)
                {
                    continue;
                }
                let mut c = NChar {
                    text: t.clone(),
                    width: b.w(),
                    height: b.h(),
                    margin_top: top,
                    italic,
                    ..Default::default()
                };
                generate(lines, false, &mut c, &b.bmp, algo, rng);
                made.push((t.clone(), b.bmp.clone()));
                db.add(c);
            } else {
                // ตัวที่มีหลายก้อน (ะ ญ ฐ ที่หางแยก) สอนเป็นกลุ่ม
                if match_group(db, &l, &parts, 25).is_some_and(|m| m.text == t) {
                    continue;
                }
                let (bmp, top) = union(&l, &parts);
                let mut c = NChar {
                    text: t.clone(),
                    width: bmp.width() as i32,
                    height: bmp.height() as i32,
                    margin_top: top,
                    italic,
                    expand_count: parts.len() as i32,
                    ..Default::default()
                };
                generate(lines + 20, false, &mut c, &bmp, algo, rng);
                db.add(c);
            }
            learned += 1;
        }
    }
    // วรรณยุกต์กับสระบนรูปคล้ายกัน (ไม้เอก ไม้จัตวา) เพิ่มเส้นตรงจุดที่ต่างจากตัวคล้าย
    for c in &mut db.chars {
        let Some((_, own)) = made.iter().find(|m| {
            m.0 == c.text && m.1.width() as i32 == c.width && m.1.height() as i32 == c.height
        }) else {
            continue;
        };
        for (t, other) in &made {
            if *t != c.text {
                crate::ocr::nocr_train::add_discriminative_lines(c, own, other, rng);
            }
        }
    }
    db.clear_cache();
    Ok((learned, skipped))
}
