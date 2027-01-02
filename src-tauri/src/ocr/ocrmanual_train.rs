//! ฝึกฐาน OCR จากฟอนต์ ดูตัวอย่างก่อนฝึก และย่อฐานให้เล็กลง พร้อมตัวกันฐานที่ถูกแก้ระหว่างทำงาน
//! แยกจาก ocrmanual.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R2 (BUGS ข้อ 977.2) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด
use super::*;
use std::path::Path;

// ---------------------------------------------------------------- ฝึกจากฟอนต์ ย่อฐาน

pub(super) static STOP: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);

/// ค่าของหน้าต่างฝึกจากฟอนต์ · ตาม NOcrTrainViewModel · base ว่างคือเริ่มจากฐานว่าง · kind own ใช้ชุดพยางค์ไทยของตัวสอนเอง (ไม่ใช้ chars merged)
#[derive(serde::Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct TrainReq {
    pub kind: String,
    pub name: String,
    pub base: String,
    pub overwrite: bool,
    pub fonts: Vec<String>,
    pub sizes: Vec<f32>,
    pub bold: bool,
    pub italic: bool,
    pub lines: usize,
    pub chars: String,
    pub merged: String,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct TrainTick {
    pub percent: f64,
    pub font: String,
    pub size: f32,
    pub text: String,
    pub learned: usize,
    pub skipped: usize,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct TrainDone {
    pub name: String,
    pub learned: usize,
    pub skipped: usize,
    pub total: usize,
    pub stopped: bool,
    /// ฟอนต์ที่ไม่มีอักษรไทย ไม่ได้ใช้ฝึก
    pub no_thai: Vec<String>,
    /// ฟอนต์ที่ฝึกไม่สำเร็จ ผลของฟอนต์อื่นบันทึกแล้ว
    pub failed: Vec<FontFail>,
}

#[derive(Serialize, Clone, Debug, PartialEq, Eq)]
pub struct FontFail {
    pub font: String,
    pub why: String,
}

/// ผลของการไล่ฝึกทีละฟอนต์
#[derive(Debug, Default, PartialEq, Eq)]
pub(super) struct Tally {
    pub learned: usize,
    pub skipped: usize,
    pub failed: Vec<FontFail>,
}

/// ไล่ฝึกทีละฟอนต์ ฟอนต์ที่ล้มจดเหตุแล้วไปต่อ · เดิมล้มฟอนต์เดียวผลของฟอนต์ก่อนหน้าทิ้งทั้งหมด (AUDIT รอบ 2 ข้อ 60 · BUGS ข้อ 1533)
/// one คืน (ที่เรียนได้ ที่ข้าม) ของฟอนต์นั้น · ไม่ได้สักตัวเพราะล้มหมดเป็นข้อผิดพลาด ไม่บันทึกฐานเปล่า
pub(super) fn each_font<T>(
    steps: impl IntoIterator<Item = (String, T)>,
    stop: &dyn Fn() -> bool,
    mut one: impl FnMut(&str, T, &Tally) -> Result<(usize, usize), String>,
) -> Result<Tally, String> {
    let mut all = Tally::default();
    for (font, step) in steps {
        if stop() {
            break;
        }
        match one(&font, step, &all) {
            Ok((learned, skipped)) => {
                all.learned += learned;
                all.skipped += skipped;
            }
            Err(why) if !all.failed.iter().any(|f| f.font == font) => {
                all.failed.push(FontFail { font, why });
            }
            Err(_) => {}
        }
    }
    match all.failed.first() {
        Some(f) if all.learned == 0 && !stop() => Err(format!("ฝึกไม่ได้ {} {}", f.font, f.why)),
        _ => Ok(all),
    }
}

/// แยกฟอนต์ที่มีอักษรไทยกับไม่มี · ตัววาดหาฟอนต์อื่นมาแทนเองเงียบ ๆ ฐานที่ได้ไม่ตรงกับฟอนต์ที่เลือก (BUGS ข้อ 1526)
pub(super) fn with_thai(fonts: &[String]) -> (Vec<String>, Vec<String>) {
    use crate::subtitle::fonts::{FontWant, find_styled, font_has};
    fonts.iter().cloned().partition(|name| {
        let want = FontWant {
            name: name.clone(),
            bold: false,
            italic: false,
        };
        let hits = find_styled(Path::new(""), &[want]);
        // หาไฟล์ไม่เจอตัดสินไม่ได้ ให้ฝึกตามที่เลือก
        let file = hits.into_iter().find_map(|h| h.file);
        file.is_none_or(|f| font_has(Path::new(&f), 'ก'))
    })
}

/// ขนาดฟอนต์จากข้อความ "30, 40" · 10 ถึง 200 ไม่ซ้ำ · ตาม ParseFontSizes
/// หน้าต่างฝึกจากฟอนต์ (OcrTrainDialog.tsx) แยกขนาดด้วยกติกาเดียวกันแล้วส่งเป็นตัวเลข ตัวนี้เหลือไว้เป็นต้นแบบให้เทสเทียบ จึงสร้างเฉพาะตอนเทส (ตัวจริงเตือนว่าไม่ถูกเรียก)
#[cfg(test)]
pub fn parse_sizes(s: &str) -> Vec<f32> {
    let mut v: Vec<f32> = vec![];
    for t in s.split([',', ';', ' ']) {
        if let Ok(x) = t.trim().parse::<f32>()
            && (10.0..=200.0).contains(&x)
            && !v.contains(&x)
        {
            v.push(x);
        }
    }
    v
}

/// ฝึกฐานจากฟอนต์ในเครื่อง ทุกขนาดที่ตั้ง แล้วบันทึกฐาน (หยุดกลางทางบันทึกเท่าที่ได้ แบบ Subtitle Edit) · ตาม StartOrAbortTraining
pub fn train(d: &Dirs, r: &TrainReq, tick: &dyn Fn(&TrainTick)) -> Result<TrainDone, String> {
    if !matches!(r.kind.as_str(), "nocr" | "own") {
        return Err("ฝึกจากฟอนต์ได้เฉพาะฐาน nOCR กับตัวสอนเอง".into());
    }
    let name = r.name.trim();
    check_name(name)?;
    if r.fonts.is_empty() {
        return Err("เลือกฟอนต์อย่างน้อยหนึ่งตัว".into());
    }
    if r.sizes.is_empty() {
        return Err("ใส่ขนาดฟอนต์ 10 ถึง 200 อย่างน้อยหนึ่งขนาด คั่นด้วยจุลภาค".into());
    }
    let thai = |c: char| ('\u{e01}'..='\u{e5b}').contains(&c);
    let (fonts, no_thai) = if r.kind == "own" || r.chars.chars().any(thai) {
        with_thai(&r.fonts)
    } else {
        (r.fonts.clone(), vec![])
    };
    if fonts.is_empty() {
        return Err(format!(
            "ฟอนต์ที่เลือกไม่มีอักษรไทย {} เลือกฟอนต์ไทย เช่น Tahoma หรือ Leelawadee UI",
            no_thai.join(" ")
        ));
    }
    let (_, user) = db_paths(d, &r.kind, name);
    if user.is_file() && !r.overwrite && r.base != name {
        return Err(format!("มีฐานชื่อ {name} อยู่แล้ว"));
    }
    let mut db = if r.base.is_empty() {
        crate::ocr::nocr::NOcrDb::empty(&user)
    } else {
        load_nocr(d, &r.kind, &r.base)?.saved_at(&user)
    };
    std::fs::create_dir_all(&d.work).map_err(|e| e.to_string())?;
    STOP.store(false, std::sync::atomic::Ordering::SeqCst);
    let stop = || STOP.load(std::sync::atomic::Ordering::SeqCst);
    let done = if r.kind == "own" {
        // ตัวปกติฝึกทุกครั้ง หนากับเอียงเพิ่มตามสวิตช์ แบบเดียวกับทาง nOCR (BUGS ข้อ 1525)
        let styles = crate::ocr::nocr_train::styles(r.bold, r.italic);
        let steps = (fonts.len() * r.sizes.len() * styles.len()).max(1);
        let mut rng = crate::ocr::nocr_lines::Rng::from_time();
        let mut done = 0;
        let (fonts, styles) = (&fonts, &styles);
        let work = r.sizes.iter().flat_map(|&size| {
            let looks = move |f: &String| {
                let name = f.clone();
                styles
                    .iter()
                    .map(move |&style| (name.clone(), (size, style)))
            };
            fonts.iter().flat_map(looks)
        });
        each_font(work, &stop, |font, (size, (bold, italic)), so_far| {
            tick(&TrainTick {
                percent: done as f64 * 100.0 / steps as f64,
                font: font.into(),
                size,
                text: String::new(),
                learned: so_far.learned,
                skipped: so_far.skipped,
            });
            done += 1;
            let (n, skipped) = crate::ocr::ownocr::train_font(
                &d.tools,
                &d.work,
                &mut db,
                crate::ocr::ownocr::FontSpec {
                    name: font,
                    size,
                    bold,
                    italic,
                },
                crate::ocr::ownocr::LineGen {
                    lines: r.lines,
                    algo: crate::ocr::nocr_lines::Algo::Random,
                },
                &mut rng,
            )?;
            Ok((n, skipped.len()))
        })?
    } else {
        let per = r.chars.chars().filter(|c| !c.is_whitespace()).count()
            + r.merged
                .split(' ')
                .filter(|m| m.trim().chars().count() > 1)
                .count();
        let total = (per * fonts.len() * r.sizes.len()).max(1);
        let step = std::cell::Cell::new(0usize);
        let work = r
            .sizes
            .iter()
            .flat_map(|&size| fonts.iter().map(move |f| (f.clone(), size)));
        each_font(work, &stop, |font, size, so_far| {
            let o = crate::ocr::nocr_train::TrainOpts {
                fonts: vec![font.into()],
                size,
                bold: r.bold,
                italic: r.italic,
                lines: r.lines,
                chars: r.chars.clone(),
                merged: r.merged.clone(),
                ..Default::default()
            };
            let last = std::cell::Cell::new((0usize, 0usize));
            crate::ocr::nocr_train::train(&d.tools, &d.work, &o, &mut db, &stop, &|p| {
                step.set(step.get() + 1);
                last.set((p.learned, p.skipped));
                tick(&TrainTick {
                    percent: (step.get() as f64 * 100.0 / total as f64).min(100.0),
                    font: p.font.clone(),
                    size,
                    text: p.text.clone(),
                    learned: so_far.learned + p.learned,
                    skipped: so_far.skipped + p.skipped,
                });
            })?;
            Ok(last.get())
        })?
    };
    ensure_parent(&user)?;
    db.save_whole()?;
    forget_db(&r.kind, name);
    Ok(TrainDone {
        name: name.into(),
        learned: done.learned,
        skipped: done.skipped,
        total: db.total(),
        stopped: stop(),
        no_thai,
        failed: done.failed,
    })
}

/// ภาพตัวอย่างของฟอนต์ที่ชี้ · วาดตัวอักษรแรก ๆ ของชุดที่ฝึกด้วยตัววาดเดียวกับตอนฝึก
pub fn train_preview(
    d: &Dirs,
    font: &str,
    size: f32,
    bold: bool,
    italic: bool,
    text: &str,
) -> Result<String, String> {
    std::fs::create_dir_all(&d.work).map_err(|e| e.to_string())?;
    let t: String = text
        .chars()
        .filter(|c| !c.is_whitespace())
        .take(26)
        .collect();
    if t.is_empty() {
        return Err("ยังไม่มีตัวอักษรที่จะฝึก".into());
    }
    let r = crate::ocr::nocr_train::render_with(
        &d.tools,
        &d.work,
        &[t],
        "",
        1.0,
        crate::ocr::ownocr::FontSpec {
            name: font,
            size: size.clamp(10.0, 60.0),
            bold,
            italic,
        },
    )?;
    let two = r
        .into_iter()
        .next()
        .flatten()
        .map(|x| x.two)
        .ok_or("วาดตัวอย่างของฟอนต์นี้ไม่ได้")?;
    // ภาพที่วาดกว้างกว่าตัวอักษรมาก ตัดส่วนใสรอบตัวออก ตัวอย่างจึงไม่ถูกย่อจนเล็ก
    Ok(png_url(&crate::ocr::ocrprep::crop_transparent(&two).0))
}

const STOPPED: &str = "หยุดย่อฐานแล้ว ฐานไม่เปลี่ยน";

/// ย่อฐาน nOCR · สำรองไฟล์เดิมเป็น .bak ชื่อที่ยังว่างก่อน แล้วเอาเส้นที่ไม่ช่วยแยกตัวคล้ายออก · ตาม OptimizeNOcrDb
pub fn optimize(
    d: &Dirs,
    name: &str,
    max_wrong: i32,
    tick: &(dyn Fn(usize, usize) + Sync),
) -> Result<(crate::ocr::nocr_train::OptimizeResult, String), String> {
    // ล้างก่อนเริ่มวาด · เดิมล้างหลังวาดเสร็จ กดหยุดตอนวาดแล้วหาย
    STOP.store(false, std::sync::atomic::Ordering::SeqCst);
    let stop = || STOP.load(std::sync::atomic::Ordering::SeqCst);
    optimize_until(d, name, max_wrong, &stop, tick)
}

pub(super) fn optimize_until(
    d: &Dirs,
    name: &str,
    max_wrong: i32,
    stop: &(dyn Fn() -> bool + Sync),
    tick: &(dyn Fn(usize, usize) + Sync),
) -> Result<(crate::ocr::nocr_train::OptimizeResult, String), String> {
    check_name(name)?;
    let (from, user) = db_paths(d, "nocr", name);
    if !from.is_file() {
        return Err(format!("ฐาน {name} ยังไม่มีไฟล์ ไม่มีอะไรให้ย่อ"));
    }
    ensure_parent(&user)?;
    let mut db = load_nocr(d, "nocr", name)?;
    let o = crate::ocr::nocr_train::OptimizeOpts {
        max_wrong: crate::ocr::nocr_train::OptimizeOpts::default()
            .max_wrong
            .max(max_wrong * 2),
        ..Default::default()
    };
    std::fs::create_dir_all(&d.work).map_err(|e| e.to_string())?;
    let (glyphs, fonts) =
        crate::ocr::nocr_train::validation_glyphs(&d.tools, &d.work, &db, &o, stop)?
            .ok_or(STOPPED)?;
    let res =
        crate::ocr::nocr_train::optimize(&mut db, &glyphs, fonts, &o, stop, tick).ok_or(STOPPED)?;
    // สำรองเมื่อมีของใหม่จะเขียนทับแล้วเท่านั้น หยุดหรือล้มกลางทางไม่เหลือสำเนาเพิ่มทุกครั้ง (BUGS ข้อ 1533)
    let backup = crate::ocr::nocr_train::free_backup_name(&user);
    std::fs::copy(&from, &backup).map_err(|e| format!("สำรองฐานก่อนย่อไม่ได้ {e}"))?;
    if let Err(why) = db.save() {
        let _ = std::fs::remove_file(&backup);
        return Err(why);
    }
    forget_db("nocr", name);
    Ok((
        res,
        backup
            .file_name()
            .map(|f| f.to_string_lossy().to_string())
            .unwrap_or_default(),
    ))
}
