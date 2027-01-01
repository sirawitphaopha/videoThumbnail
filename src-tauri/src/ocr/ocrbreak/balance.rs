//! เลือกจุดแบ่งสองบรรทัดที่สมดุลที่สุด TextSplit (แบ่งจาก ocrbreak.rs BUGS ข้อ 850)

use super::*;

/// จุดตัดหนึ่งจุด สองบรรทัด แบบ TextSplitResult
pub(super) struct Split {
    pub(super) l1: String,
    pub(super) l2: String,
    pub(super) n1: usize,
    pub(super) n2: usize,
    pub(super) px: std::cell::OnceCell<(f32, f32)>,
}

impl Split {
    pub(super) fn new(l1: String, l2: String) -> Split {
        Split {
            n1: l1.chars().count(),
            n2: l2.chars().count(),
            l1,
            l2,
            px: std::cell::OnceCell::new(),
        }
    }
    pub(super) fn px(&self) -> (f32, f32) {
        *self
            .px
            .get_or_init(|| (estimate_or_measure(&self.l1), estimate_or_measure(&self.l2)))
    }
    pub(super) fn line_len_ok(&self, max: usize) -> bool {
        self.n1 <= max && self.n2 <= max
    }
    pub(super) fn diff_avg(&self) -> f64 {
        let avg = (self.n1 + self.n2) as f64 / 2.0;
        (avg - self.n1 as f64).abs() + (avg - self.n2 as f64).abs()
    }
    /// ผลรวมแบบ float ของ Subtitle Edit แล้วลบความกว้างเว้นวรรคหนึ่งช่อง
    pub(super) fn total_px(&self, space: f32) -> f32 {
        let (a, b) = self.px();
        ((a as f64 + b as f64) as f32) - space
    }
    pub(super) fn diff_avg_px(&self, space: f32) -> f64 {
        let (a, b) = self.px();
        let avg = self.total_px(space) as f64 / 2.0;
        (avg - a as f64).abs() + (avg - b as f64).abs()
    }
    pub(super) fn diff_avg_px_bottom(&self, space: f32) -> f64 {
        let (a, b) = self.px();
        let avg = self.total_px(space) as f64 / 2.0;
        let bd = avg * (PREFER_BOTTOM_PERCENT / 100.0);
        (avg - bd - a as f64).abs() + (avg + bd - b as f64).abs()
    }
    /// บรรทัดล่างยาวกว่าหรือเท่ากัน ยอมต่าง 2 จุด
    pub(super) fn bottom_heavy(&self) -> bool {
        let (a, b) = self.px();
        b + 2.0 > a
    }
    pub(super) fn joined(&self) -> String {
        format!("{}\n{}", self.l1, self.l2)
    }
}

/// ตัวแรกที่ค่าน้อยที่สุด (น้อยกว่าเท่านั้น ค่าเท่ากันเอาตัวก่อน) แบบ TextSplit.MinBy
pub(super) fn min_by<'a>(
    v: &'a [&'a Split],
    filter: impl Fn(&Split) -> bool,
    key: impl Fn(&Split) -> f64,
) -> Option<&'a Split> {
    let mut best: Option<&Split> = None;
    let mut best_d = f64::MAX;
    for p in v {
        if !filter(p) {
            continue;
        }
        let d = key(p);
        if d < best_d {
            best_d = d;
            best = Some(p);
        }
    }
    best
}

pub(super) fn trim_quotes_end(s: &str) -> &str {
    s.trim_end_matches(['"', '\''])
}

pub(super) fn trim_quotes_start(s: &str) -> &str {
    s.trim_start_matches(['"', '\''])
}

/// แบ่งข้อความบรรทัดเดียวเป็นสองบรรทัด แบบ TextSplit.AutoBreak
pub(super) fn text_split(
    text: &str,
    max: usize,
    lang: &str,
    line_ending_early: bool,
) -> Option<String> {
    let cs: Vec<char> = text.chars().collect();
    let cjk = matches!(lang, "zh" | "ja" | "ko");
    let mut all: Vec<Split> = vec![];
    let mut ok: Vec<bool> = vec![];
    for i in 1..cs.len().saturating_sub(1) {
        if cs[i] == ' ' || (cjk && cs[i] == '\u{3000}') {
            let l1: String = cs[..i].iter().collect::<String>().trim().to_string();
            let l2: String = cs[i + 1..].iter().collect::<String>().trim().to_string();
            all.push(Split::new(l1, l2));
            ok.push(can_break(&cs, i, lang));
        } else if cjk && "，。？！、?!".contains(cs[i]) {
            let l1: String = cs[..=i].iter().collect::<String>().trim().to_string();
            let l2: String = cs[i + 1..].iter().collect::<String>().trim().to_string();
            all.push(Split::new(l1, l2));
            ok.push(true);
        }
    }
    let splits: Vec<&Split> = all
        .iter()
        .zip(&ok)
        .filter(|&(_, &k)| k)
        .map(|(s, _)| s)
        .collect();
    let all_refs: Vec<&Split> = all.iter().collect();
    let space = get_width(" ");
    let ends_with = |p: &Split, chars: &str| {
        trim_quotes_end(&p.l1)
            .chars()
            .last()
            .is_some_and(|c| chars.contains(c))
    };
    if DASH_EARLY {
        let dialog = |p: &Split| {
            let a = trim_quotes_end(&p.l1);
            let b = trim_quotes_start(&p.l2);
            b.starts_with('-') && a.chars().last().is_some_and(|c| END_LINE_CHARS.contains(c))
        };
        if let Some(b) = min_by(&splits, dialog, |p| p.diff_avg_px(space)) {
            return Some(b.joined());
        }
    }
    if line_ending_early
        && let Some(b) = min_by(
            &splits,
            |p| p.line_len_ok(max) && ends_with(p, END_LINE_CHARS),
            |p| p.diff_avg_px(space),
        )
    {
        return Some(b.joined());
    }
    if COMMA_EARLY
        && let Some(b) = min_by(
            &splits,
            |p| p.line_len_ok(max) && ends_with(p, COMMAS),
            |p| p.diff_avg_px(space),
        )
    {
        return Some(b.joined());
    }
    // ใช้ความกว้างพิกเซล (AutoBreakUsePixelWidth) · ถ้าจุดที่ได้บรรทัดบนยาวกว่า ลองแบบเอียงให้บรรทัดล่างยาวกว่า 5%
    let mut best = min_by(&splits, |p| p.line_len_ok(max), |p| p.diff_avg_px(space));
    if let Some(b) = best
        && !b.bottom_heavy()
    {
        best = min_by(
            &splits,
            |p| p.line_len_ok(max),
            |p| p.diff_avg_px_bottom(space),
        )
        .or(best);
    }
    if let Some(b) = best {
        return Some(b.joined());
    }
    if let Some(b) = min_by(&splits, |_| true, Split::diff_avg) {
        return Some(b.joined());
    }
    min_by(&all_refs, |_| true, Split::diff_avg).map(Split::joined)
}
