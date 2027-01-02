//! ย่อฐาน ตัดเส้นที่ไม่จำเป็นโดยผลจับคู่ไม่เปลี่ยน (แบ่งจาก nocr_train.rs BUGS ข้อ 850)

use super::*;

/// ค่าของตัวย่อฐาน · ตาม NOcrDbOptimizerSettings
#[derive(Clone)]
pub struct OptimizeOpts {
    pub fonts: Vec<String>,
    pub sizes: Vec<f32>,
    /// เก็บอย่างน้อยเท่านี้เส้น ชั้นกว้างกับชั้นค้นลึกของตัวจับคู่ข้ามตัวที่มีเส้นไม่ถึง 41 และ 51
    pub min_lines: usize,
    /// จุดผิดที่หลวมที่สุดที่ตัวคล้ายต้องผิดเกิน (ทางสุดท้ายใช้สองเท่าของ 25)
    pub max_wrong: i32,
}

pub const DEFAULT_OPT_FONTS: [&str; 8] = [
    "Arial",
    "Helvetica",
    "Verdana",
    "Tahoma",
    "Trebuchet MS",
    "Arial Narrow",
    "Helvetica Neue",
    "Times New Roman",
];

impl Default for OptimizeOpts {
    fn default() -> Self {
        OptimizeOpts {
            fonts: DEFAULT_OPT_FONTS.iter().map(ToString::to_string).collect(),
            sizes: vec![24.0, 30.0, 40.0],
            min_lines: 52,
            max_wrong: 50,
        }
    }
}

#[derive(Clone, Debug, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OptimizeResult {
    pub entries: usize,
    pub lines_before: usize,
    pub lines_after: usize,
    pub glyphs: usize,
    pub fonts: Vec<String>,
}

/// ภาพตัวอักษรหนึ่งตัวที่ใช้ตรวจ หมึกเป็นค่าจริงเท็จทีละจุด
pub struct Glyph {
    pub text: String,
    pub ink: Vec<bool>,
    pub w: i32,
    pub h: i32,
}

/// ชื่อไฟล์สำรองที่ยังไม่มี (Latin.nocr.bak แล้ว Latin.nocr.2.bak) ย่อซ้ำจะไม่ทับสำรองของฐานก่อนย่อ · ตาม GetFreeBackupFileName
pub fn free_backup_name(file: &Path) -> std::path::PathBuf {
    let base = file.to_string_lossy().to_string();
    let mut p = std::path::PathBuf::from(format!("{base}.bak"));
    let mut i = 2;
    while p.exists() {
        p = format!("{base}.{i}.bak").into();
        i += 1;
    }
    p
}

/// ภาพตัวตรวจ กับชื่อฟอนต์ที่ใช้วาด
type Drawn = (Vec<Glyph>, Vec<String>);

/// วาดตัวตรวจทุกตัว (ชุดตั้งต้นกับข้อความตัวเดียวทุกตัวในฐาน) ทุกฟอนต์ ทุกขนาด สามแบบตัว · ตาม RenderGlyphs
/// กดหยุดคืน None · แปดฟอนต์วาดราว 72 รอบ เดิมหยุดไม่ได้ (BUGS ข้อ 1533)
pub fn validation_glyphs(
    tools: &Path,
    work: &Path,
    db: &NOcrDb,
    o: &OptimizeOpts,
    stop: &dyn Fn() -> bool,
) -> Result<Option<Drawn>, String> {
    let fonts = installed_fonts(&o.fonts);
    let mut texts: Vec<String> = vec![];
    for t in DEFAULT_CHARS
        .chars()
        .map(|c| c.to_string())
        .chain(db.chars.iter().map(|c| c.text.clone()))
    {
        let mut cs = t.chars();
        if let (Some(c), None) = (cs.next(), cs.next())
            && !c.is_whitespace()
            && !texts.contains(&t)
        {
            texts.push(t);
        }
    }
    let mut out = vec![];
    for f in &fonts {
        for &s in &o.sizes {
            for (bold, italic) in [(false, false), (true, false), (false, true)] {
                if stop() {
                    return Ok(None);
                }
                for (t, r) in texts.iter().zip(render(
                    tools,
                    work,
                    &texts,
                    FontSpec {
                        name: f,
                        size: s,
                        bold,
                        italic,
                    },
                )?) {
                    let Some(p) = r.as_ref().and_then(|r| r.target()) else {
                        continue;
                    };
                    let Some(b) = p.bmp.as_ref() else {
                        continue;
                    };
                    out.push(Glyph {
                        text: t.clone(),
                        ink: b.pixels().map(|px| px[3] > 150).collect(),
                        w: b.width() as i32,
                        h: b.height() as i32,
                    });
                }
            }
        }
    }
    Ok(Some((out, fonts)))
}

/// ตัดเส้นของทุกตัว (ไม่รวมตัวขยายจับ) ที่ไม่ได้ช่วยแยกตัวนั้นจากตัวคล้าย · แบ่งงานหลายเธรด กดหยุดคืน None ฐานไม่เปลี่ยน
/// เส้นที่สุ่มฝึกส่วนใหญ่ใช้ได้กับตัวคล้ายด้วย (i กับ l ก้านเดียวกัน) จึงไม่ใช่หลักฐาน และทำให้สัดส่วนจุดผิดที่ตัวจับคู่ใช้จัดอันดับจางลง
/// ลองกับภาพจริงของ Subtitle Edit เส้นน้อยลง 43% และอ่านผิดน้อยลง · ตาม NOcrDbOptimizer.Optimize
pub fn optimize(
    db: &mut NOcrDb,
    glyphs: &[Glyph],
    fonts: Vec<String>,
    o: &OptimizeOpts,
    abort: &(dyn Fn() -> bool + Sync),
    progress: &(dyn Fn(usize, usize) + Sync),
) -> Option<OptimizeResult> {
    let n = db.chars.len();
    let done = std::sync::atomic::AtomicUsize::new(0);
    let stop = std::sync::atomic::AtomicBool::new(false);
    let threads = std::thread::available_parallelism()
        .map_or(2, std::num::NonZero::get)
        .clamp(1, 6);
    let chars = &db.chars;
    let mut new_lines: Vec<Option<(Vec<NLine>, Vec<NLine>)>> = vec![None; n];
    std::thread::scope(|s| {
        let chunks: Vec<_> = new_lines
            .chunks_mut(n.div_ceil(threads).max(1))
            .enumerate()
            .collect();
        for (ci, chunk) in chunks {
            let (done, stop) = (&done, &stop);
            let size = n.div_ceil(threads).max(1);
            s.spawn(move || {
                for (k, slot) in chunk.iter_mut().enumerate() {
                    if stop.load(std::sync::atomic::Ordering::Relaxed) {
                        return;
                    }
                    if abort() {
                        stop.store(true, std::sync::atomic::Ordering::Relaxed);
                        return;
                    }
                    *slot = prune(&chars[ci * size + k], glyphs, o);
                    progress(
                        done.fetch_add(1, std::sync::atomic::Ordering::Relaxed) + 1,
                        n,
                    );
                }
            });
        }
    });
    if stop.load(std::sync::atomic::Ordering::Relaxed) {
        return None;
    }
    let (mut before, mut after) = (0, 0);
    for (c, l) in db.chars.iter_mut().zip(new_lines) {
        before += c.fg.len() + c.bg.len();
        if let Some((fg, bg)) = l {
            c.fg = fg;
            c.bg = bg;
        }
        after += c.fg.len() + c.bg.len();
    }
    db.clear_cache();
    Some(OptimizeResult {
        entries: n,
        lines_before: before,
        lines_after: after,
        glyphs: glyphs.len(),
        fonts,
    })
}

/// เลือกเส้นที่น้อยที่สุดที่ตัวคล้ายทุกตัวยังผิดอย่างน้อย min(จุดผิดเดิม งบ + 1) และสัดส่วนจุดผิดไม่ต่ำกว่าเดิม ส่วนภาพของตัวเองสัดส่วนผิดไม่สูงกว่าเดิม · ตาม Prune
pub(super) fn prune(
    oc: &NChar,
    glyphs: &[Glyph],
    o: &OptimizeOpts,
) -> Option<(Vec<NLine>, Vec<NLine>)> {
    let lines: Vec<(NLine, bool)> = oc
        .fg
        .iter()
        .map(|l| (*l, true))
        .chain(oc.bg.iter().map(|l| (*l, false)))
        .collect();
    let lc = lines.len();
    if lc <= o.min_lines || oc.width <= 0 || oc.height <= 0 {
        return None;
    }
    let pos: Vec<&Glyph> = glyphs.iter().filter(|g| g.text == oc.text).collect();
    let neg: Vec<&Glyph> = glyphs
        .iter()
        .filter(|g| g.text != oc.text && !same_shape(&oc.text, &g.text) && near(oc, g))
        .collect();
    let count = |l: &NLine, fg: bool, g: &Glyph| -> (i32, i32) {
        let (mut e, mut p) = (0, 0);
        for pt in l.scaled_points(oc, g.w, g.h) {
            if pt.x >= 0 && pt.y >= 0 && pt.x < g.w && pt.y < g.h {
                p += 1;
                if g.ink[(pt.y * g.w + pt.x) as usize] != fg {
                    e += 1;
                }
            }
        }
        (e, p)
    };
    let (nn, np) = (neg.len(), pos.len());
    let mut ne = vec![0i32; lc * nn];
    let mut npt = vec![0i32; lc * nn];
    let mut pe = vec![0i32; lc * np];
    let mut ppt = vec![0i32; lc * np];
    for (i, (l, fg)) in lines.iter().enumerate() {
        for (j, g) in neg.iter().enumerate() {
            let (e, p) = count(l, *fg, g);
            ne[i * nn + j] = e;
            npt[i * nn + j] = p;
        }
        for (j, g) in pos.iter().enumerate() {
            let (e, p) = count(l, *fg, g);
            pe[i * np + j] = e;
            ppt[i * np + j] = p;
        }
    }
    let mut n_tot_e = vec![0i32; nn];
    let mut n_tot_p = vec![0i32; nn];
    let mut need = vec![0i32; nn];
    for j in 0..nn {
        for i in 0..lc {
            n_tot_e[j] += ne[i * nn + j];
            n_tot_p[j] += npt[i * nn + j];
        }
        // งบเดียวกับตัวจับคู่ ภาพใหญ่ได้งบมากขึ้น แต่ไม่เกินพื้นที่ภาพหารแปด
        let g = neg[j];
        let scale = g.h as f64 / oc.height as f64;
        let budget = ((o.max_wrong as f64 * scale.max(1.0)).round_ties_even() as i32)
            .min(8.max(g.w * g.h / 8));
        need[j] = n_tot_e[j].min(budget + 1);
    }
    let mut p_tot_e = vec![0i32; np];
    let mut p_tot_p = vec![0i32; np];
    let mut pe_line = vec![0i32; lc];
    let mut ne_line = vec![0i32; lc];
    for i in 0..lc {
        for j in 0..np {
            p_tot_e[j] += pe[i * np + j];
            p_tot_p[j] += ppt[i * np + j];
            pe_line[i] += pe[i * np + j];
        }
        for j in 0..nn {
            ne_line[i] += ne[i * nn + j];
        }
    }
    let mut sel = vec![false; lc];
    let mut sel_n = 0;
    // ครอบหลายชั้นแบบโลภ เลือกเส้นที่เพิ่มจุดผิดที่ยังขาดให้ตัวคล้ายมากที่สุด เส้นที่ภาพของตัวเองเห็นด้วยได้เปรียบ
    let mut remain = need.clone();
    loop {
        let (mut best, mut best_score) = (usize::MAX, 0.0);
        for i in 0..lc {
            if sel[i] {
                continue;
            }
            let gain: i32 = (0..nn)
                .filter(|&j| remain[j] > 0)
                .map(|j| ne[i * nn + j].min(remain[j]))
                .sum();
            let score = gain as f64 - 0.1 * pe_line[i] as f64;
            if gain > 0 && (best == usize::MAX || score > best_score) {
                best = i;
                best_score = score;
            }
        }
        if best == usize::MAX {
            break;
        }
        sel[best] = true;
        sel_n += 1;
        for j in 0..nn {
            remain[j] = (remain[j] - ne[best * nn + j]).max(0);
        }
    }
    // เติมจนถึงขั้นต่ำด้วยเส้นที่บอกความต่างมากที่สุด (เรียงคงลำดับเดิมเมื่อเท่ากัน แบบ OrderByDescending)
    let mut order: Vec<usize> = (0..lc).collect();
    order.sort_by_key(|&i| std::cmp::Reverse(ne_line[i] - 10 * pe_line[i]));
    for i in order {
        if sel_n >= o.min_lines {
            break;
        }
        if !sel[i] {
            sel[i] = true;
            sel_n += 1;
        }
    }
    // สัดส่วน ตัวคล้ายที่อยู่ในงบแข่งกันด้วยสัดส่วนจุดผิด จึงต้องไม่ดูดีกว่าเดิม ภาพของตัวเองต้องไม่ดูแย่กว่าเดิม
    for _ in 0..lc {
        let add = add_for_negative(&sel, &ne, &npt, nn, &n_tot_e, &n_tot_p, &need)
            .or_else(|| add_for_positive(&sel, &pe, &ppt, np, &p_tot_e, &p_tot_p));
        match add {
            Some(i) => sel[i] = true,
            None => break,
        }
    }
    let (mut fg, mut bg) = (vec![], vec![]);
    for (i, (l, f)) in lines.iter().enumerate() {
        if sel[i] {
            if *f { fg.push(*l) } else { bg.push(*l) }
        }
    }
    Some((fg, bg))
}

pub(super) fn add_for_negative(
    sel: &[bool],
    e: &[i32],
    p: &[i32],
    nn: usize,
    tot_e: &[i32],
    tot_p: &[i32],
    need: &[i32],
) -> Option<usize> {
    for j in 0..nn {
        if tot_e[j] == 0 || tot_e[j] > need[j] {
            continue;
        }
        let (mut se, mut sp) = (0i64, 0i64);
        for (i, s) in sel.iter().enumerate() {
            if *s {
                se += e[i * nn + j] as i64;
                sp += p[i * nn + j] as i64;
            }
        }
        if sp > 0 && se * tot_p[j] as i64 >= tot_e[j] as i64 * sp {
            continue;
        }
        let (mut best, mut share) = (None, -1.0);
        for (i, s) in sel.iter().enumerate() {
            let pp = p[i * nn + j];
            if !s && pp > 0 && e[i * nn + j] as f64 / pp as f64 > share {
                best = Some(i);
                share = e[i * nn + j] as f64 / pp as f64;
            }
        }
        if best.is_some() {
            return best;
        }
    }
    None
}

pub(super) fn add_for_positive(
    sel: &[bool],
    e: &[i32],
    p: &[i32],
    np: usize,
    tot_e: &[i32],
    tot_p: &[i32],
) -> Option<usize> {
    for j in 0..np {
        let (mut se, mut sp) = (0i64, 0i64);
        for (i, s) in sel.iter().enumerate() {
            if *s {
                se += e[i * np + j] as i64;
                sp += p[i * np + j] as i64;
            }
        }
        let old = if tot_p[j] == 0 {
            0.0
        } else {
            tot_e[j] as f64 / tot_p[j] as f64
        };
        if sp > 0 && se as f64 / sp as f64 <= old + 0.005 {
            continue;
        }
        let (mut best, mut bp) = (None, 0);
        for (i, s) in sel.iter().enumerate() {
            if !s && e[i * np + j] == 0 && p[i * np + j] > bp {
                best = Some(i);
                bp = p[i * np + j];
            }
        }
        if best.is_some() {
            return best;
        }
    }
    None
}

/// คู่ตัวพิมพ์ (o O) หน้าตาเดียวกัน และ I l | เป็นแท่งเดียวกันในฟอนต์ไม่มีเชิง · ตาม AreSameShape
pub(super) fn same_shape(a: &str, b: &str) -> bool {
    a.to_lowercase() == b.to_lowercase() || same_shape_sans(a, b)
}

/// ด่านขนาดกับสัดส่วนที่หลวมที่สุดของตัวจับคู่ ขยายกว้างขึ้นอีก · ตาม IsNear
pub(super) fn near(oc: &NChar, g: &Glyph) -> bool {
    let (area, oa) = (g.w * g.h, oc.width * oc.height);
    let small = area.min(oa);
    if small < 150 && area.max(oa) > small * 5 {
        return false;
    }
    let asp = g.h as f64 * 100.0 / g.w as f64;
    let oasp = oc.h2w();
    if area < 150 {
        return asp.max(oasp) / asp.min(oasp) <= 2.0;
    }
    (asp - oasp).abs() * 100.0 / asp.min(oasp) < 100.0
}
