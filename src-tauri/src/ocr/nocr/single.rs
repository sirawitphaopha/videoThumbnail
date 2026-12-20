//! จับคู่ชิ้นเดียวตามชั้นความเข้มงวด (แบ่งจาก mod.rs BUGS ข้อ 850)

use super::*;

/// ชั้นความเข้มงวดหนึ่งชั้นของการจับคู่ · ค่า i32::MAX คือไม่ตรวจข้อนั้น · ตาม MatchPass
pub(crate) struct Pass {
    pub(super) min_allowance: i32,
    pub(super) deep_seek: bool,
    pub(super) last_ditch: bool,
    pub(super) aspect_max: i32,
    pub(super) size_max: i32,
    pub(super) top_max: i32,
    pub(super) min_lines: usize,
    pub(super) errors: fn(i32) -> i32,
    pub(super) errors_sensitive: Option<fn(i32) -> i32>,
    pub(super) aspect_sensitive: i32,
}

pub(super) const NO: i32 = i32::MAX;

pub(super) const PASSES: [Pass; 7] = [
    // แม่นมาก ขนาดกับสัดส่วนใกล้ ไม่ผิดสักจุด
    Pass {
        min_allowance: 0,
        deep_seek: false,
        last_ditch: false,
        aspect_max: 15,
        size_max: 5,
        top_max: 5,
        min_lines: 0,
        errors: |_| 0,
        errors_sensitive: None,
        aspect_sensitive: 0,
    },
    // ขนาดต่างไม่เกิน 4 จุด ผิดได้ 1
    Pass {
        min_allowance: 1,
        deep_seek: false,
        last_ditch: false,
        aspect_max: NO,
        size_max: 4,
        top_max: 8,
        min_lines: 0,
        errors: |_| 1,
        errors_sensitive: None,
        aspect_sensitive: 0,
    },
    // ขนาดต่างไม่เกิน 8 จุด ผิดได้ 1
    Pass {
        min_allowance: 1,
        deep_seek: false,
        last_ditch: false,
        aspect_max: NO,
        size_max: 8,
        top_max: 8,
        min_lines: 0,
        errors: |_| 1,
        errors_sensitive: None,
        aspect_sensitive: 0,
    },
    // ดูแค่สัดส่วน ผิดได้ไม่เกิน 3
    Pass {
        min_allowance: 2,
        deep_seek: false,
        last_ditch: false,
        aspect_max: 20,
        size_max: NO,
        top_max: 15,
        min_lines: 0,
        errors: |m| m.min(3),
        errors_sensitive: None,
        aspect_sensitive: 0,
    },
    // กว้าง ต้องมีเส้นมาก ผิดได้ไม่เกิน 20 ตัวที่หน้าตาคล้ายกันผิดได้ 10 สัดส่วนต่างได้ 30
    Pass {
        min_allowance: 10,
        deep_seek: false,
        last_ditch: false,
        aspect_max: 20,
        size_max: NO,
        top_max: 15,
        min_lines: 41,
        errors: |m| m.min(20),
        errors_sensitive: Some(|_| 10),
        aspect_sensitive: 30,
    },
    // ค้นลึก สัดส่วนกว้างมาก ผิดได้ตามที่ตั้ง
    Pass {
        min_allowance: 0,
        deep_seek: true,
        last_ditch: false,
        aspect_max: 60,
        size_max: NO,
        top_max: 17,
        min_lines: 51,
        errors: |m| m,
        errors_sensitive: None,
        aspect_sensitive: 0,
    },
    // ทางสุดท้าย (แปลงทีเดียวทั้งไฟล์) เดาตัวที่ใกล้ที่สุดแทนเครื่องหมาย * ผิดได้สองเท่า
    Pass {
        min_allowance: 0,
        deep_seek: false,
        last_ditch: true,
        aspect_max: 80,
        size_max: NO,
        top_max: 25,
        min_lines: 15,
        errors: |m| m * 2,
        errors_sensitive: None,
        aspect_sensitive: 0,
    },
];

impl NOcrDb {
    /// ตรงขนาดพอดีและไม่ผิดสักจุด (ตัวที่ผู้ใช้สอนไว้สำหรับภาพนี้) · ตาม GetExactMatchSingle
    pub(super) fn exact_single(&self, b: &Bmp, top: i32, place: Placement) -> Option<NChar> {
        let (w, h) = (b.width() as i32, b.height() as i32);
        self.chars
            .iter()
            .find(|oc| {
                oc.width == w
                    && oc.height == h
                    && ((oc.margin_top - top).abs() < 5 || by_baseline(b, oc, place))
                    && fits_placement(oc, place)
                    && is_match(b, oc, 0)
            })
            .cloned()
    }

    /// จับคู่ตัวเดียวตามชั้นความเข้มงวด คืนตัวที่ได้กับสัดส่วนจุดผิด (0 คือตรงพอดี f64::MAX คือไม่เจอ) · ตาม GetMatchSingle
    pub fn match_single(
        &self,
        b: &Bmp,
        top: i32,
        look: Look,
        skip_exact: bool,
        place: Placement,
    ) -> (Option<NChar>, f64) {
        let Look {
            deep,
            max_wrong,
            last_ditch,
            ..
        } = look;
        if !skip_exact && let Some(e) = self.exact_single(b, top, place) {
            return (Some(e), 0.0);
        }
        let (w, h) = (b.width() as i32, b.height() as i32);
        if w == 0 || h == 0 {
            return (None, f64::MAX);
        }
        let h2w = h as f64 * 100.0 / w as f64;
        let area_cap = 8.max(w * h / 8);
        let gap = has_gap_or_neck(b);
        for pass in &PASSES {
            if (pass.deep_seek && !deep)
                || (pass.last_ditch && !last_ditch)
                || max_wrong < pass.min_allowance
            {
                continue;
            }
            let allowed = (pass.errors)(max_wrong);
            let (mut best, mut best_rate): (Option<&NChar>, f64) = (None, f64::MAX);
            let (mut up, mut up_rate): (Option<NChar>, f64) = (None, f64::MAX);
            let (mut lo, mut lo_rate): (Option<NChar>, f64) = (None, f64::MAX);
            for oc in &self.chars {
                if !pass_filter(b, h2w, oc, top, pass, place)
                    || !fits_placement(oc, place)
                    || (!gap && is_dotted_i(&oc.text))
                {
                    continue;
                }
                let mut cand = match pass.errors_sensitive {
                    Some(f) if oc.is_sensitive() => f(max_wrong),
                    _ => allowed,
                };
                let scale = h as f64 / oc.height as f64;
                if scale > 1.0 {
                    cand = (cand as f64 * scale).round_ties_even() as i32;
                }
                let mut budget = cand.min(area_cap);
                if best.is_some() {
                    let maxp = points_upper(oc, w, h);
                    budget = budget
                        .min(((best_rate + CASE_TWIN_MARGIN) * maxp as f64).ceil() as i32 - 1);
                }
                if let Some((err, pts)) = count_errors(b, oc, budget) {
                    if pts == 0 {
                        continue;
                    }
                    let rate = err as f64 / pts as f64;
                    if is_case_twin(&oc.text) {
                        let ch = first_char(&oc.text);
                        if ch.is_uppercase() && rate < up_rate {
                            up = Some(oc.clone());
                            up_rate = rate;
                        } else if ch.is_lowercase() && rate < lo_rate {
                            lo = Some(oc.clone());
                            lo_rate = rate;
                        }
                    }
                    if rate < best_rate {
                        best = Some(oc);
                        best_rate = rate;
                        if err == 0 && !is_case_twin(&oc.text) {
                            break;
                        }
                    }
                }
            }
            let mut best = best.cloned();
            if let Some(bt) = best.as_ref()
                && is_case_twin(&bt.text)
                && (up.is_none() || lo.is_none())
            {
                let ch = first_char(&bt.text);
                let twin: String = if ch.is_uppercase() {
                    bt.text.to_lowercase()
                } else {
                    bt.text.to_uppercase()
                };
                let (t, tr) = self.best_by_text(b, &twin, best_rate + CASE_TWIN_MARGIN);
                if first_char(&twin).is_uppercase() {
                    up = t;
                    up_rate = tr;
                } else {
                    lo = t;
                    lo_rate = tr;
                }
            }
            best = resolve_case_twin((best, best_rate), (up, up_rate), (lo, lo_rate), h, top);
            best = self.prefer_unaccented(b, best, best_rate);
            if best.is_some() {
                return (best, best_rate);
            }
        }
        (None, f64::MAX)
    }

    /// ì Ì ต้องชนะ i I อย่างชัดเจน ไม่งั้นใช้ตัวไม่มีเครื่องหมาย · ตาม PreferUnaccented
    pub(super) fn prefer_unaccented(
        &self,
        b: &Bmp,
        best: Option<NChar>,
        rate: f64,
    ) -> Option<NChar> {
        let plain = match best.as_ref().map(|c| c.text.as_str()) {
            Some("ì") => "i",
            Some("Ì") => "I",
            _ => return best,
        };
        self.best_by_text(b, plain, rate + UNACCENTED_MARGIN)
            .0
            .or(best)
    }

    /// ตัวที่ข้อความนี้และสัดส่วนใกล้กันที่เข้ากับภาพที่สุด ถ้าสัดส่วนจุดผิดต่ำกว่า max_rate · ตาม FindBestByText
    pub(crate) fn best_by_text(&self, b: &Bmp, text: &str, max_rate: f64) -> (Option<NChar>, f64) {
        let (w, h) = (b.width() as i32, b.height() as i32);
        let h2w = h as f64 * 100.0 / w.max(1) as f64;
        let (mut best, mut br) = (None, max_rate);
        for oc in &self.chars {
            if oc.text != text || (h2w - oc.h2w()).abs() * 100.0 / h2w.min(oc.h2w()) >= 30.0 {
                continue;
            }
            let maxp = points_upper(oc, w, h);
            if let Some((e, p)) = count_errors(b, oc, (br * maxp as f64).ceil() as i32)
                && p > 0
                && e as f64 / p as f64 <= br
            {
                best = Some(oc.clone());
                br = e as f64 / p as f64;
            }
        }
        (best, br)
    }
}
