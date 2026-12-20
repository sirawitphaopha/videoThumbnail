//! ตัวอักษรที่ประกอบจากหลายชิ้น หรือสองตัวเขียนติดกัน (แบ่งจาก mod.rs BUGS ข้อ 850)

use super::*;

impl NOcrDb {
    /// ตัวอักษรที่ประกอบจากหลายชิ้นเริ่มที่ชิ้น idx · ตาม GetMatchExpanded
    pub fn match_expanded(&self, parent: &Bmp, list: &[Piece], idx: usize) -> Option<NChar> {
        let item = list.get(idx)?;
        let w = item.bmp.as_ref()?.width() as i32;
        for oc in &self.expanded {
            if oc.expand_count > 1
                && oc.width > w
                && item.x + oc.width < parent.width() as i32
                && oc.fg.len() + oc.bg.len() >= 1
                && expanded_exact(oc, item, parent, list, idx)
            {
                let (sx, sy) = total_size(idx, list, oc.expand_count);
                if (sx - oc.width).abs() < 3
                    && (sy - oc.height).abs() < 3
                    && plausible_group(oc, list, idx)
                {
                    return Some(oc.clone());
                }
            }
        }
        for oc in &self.expanded {
            if oc.expand_count > 1
                && oc.width > w
                && item.x + oc.width < parent.width() as i32
                && oc.fg.len() + oc.bg.len() >= 1
            {
                let (sx, sy) = total_size(idx, list, oc.expand_count);
                if sx <= 0 || sy <= 0 {
                    continue;
                }
                let h2w = sy as f64 * 100.0 / sx as f64;
                if (h2w - oc.h2w()).abs() < 15.0
                    && (sx - oc.width).abs() < 25
                    && (sy - oc.height).abs() < 20
                    && scale_sane(sx, oc.width)
                    && scale_sane(sy, oc.height)
                    && expanded_scaled(oc, item, parent, sx, sy, list, idx)
                    && plausible_group(oc, list, idx)
                {
                    return Some(oc.clone());
                }
            }
        }
        None
    }

    /// เครื่องหมายเล็กที่ไม่เข้ากับอะไร ลองกับจุลภาคและอะพอสทรอฟีโดยไม่สนตำแหน่งที่สอน แล้วให้ตำแหน่งตัดสิน · ตาม MatchUnplacedMark
    pub(super) fn match_unplaced_mark(&self, item: &Piece, place: Placement) -> Option<NChar> {
        let (bmp, base) = (item.bmp.as_ref()?, item.baseline?);
        if place == Placement::Unknown || bmp.height() as i32 * 2 > base {
            return None;
        }
        let (c, cr) = self.best_by_text(bmp, ",", UNPLACED_MARK_MAX);
        let (a, ar) = self.best_by_text(bmp, "'", UNPLACED_MARK_MAX);
        if c.is_some() && (a.is_none() || cr <= ar) {
            c
        } else {
            a
        }
    }

    /// ตัวอักษรสองตัวเขียนติดกัน ตัดที่คอลัมน์บางที่สุดของครึ่งกลาง (ลองไม่เกินสามที่) จับคู่สองครึ่งแบบเข้มงวด · ตาม MatchTouchingLetters
    pub(super) fn touching(
        &self,
        b: &Bmp,
        top: i32,
        max_wrong: i32,
        depth: i32,
        return_ends: bool,
    ) -> (Option<NChar>, f64) {
        let (w, h) = (b.width() as i32, b.height() as i32);
        if w < 10 || w * 10 < h * 7 {
            return (None, f64::MAX);
        }
        let ink: Vec<i32> = (0..w)
            .map(|x| (0..h).filter(|y| alpha(b, x, *y) > 150).count() as i32)
            .collect();
        let mut cuts: Vec<i32> = (w / 4..w / 4 + w / 2 + 1)
            .filter(|x| *x > 0 && *x < w - 1)
            .collect();
        cuts.sort_by_key(|x| (ink[*x as usize], (x - w / 2).abs()));
        let mut tried: Vec<i32> = vec![];
        let (mut best, mut best_rate) = (None, f64::MAX);
        for cut in cuts {
            if tried.len() == 3 {
                break;
            }
            if tried.iter().any(|t| (t - cut).abs() <= 2) {
                continue;
            }
            tried.push(cut);
            let pl = copy_rect(b, 0, 0, cut, h);
            let pr = copy_rect(b, cut + 1, 0, w - cut - 1, h);
            let mut rr = pr.clone();
            let rl = if return_ends {
                return_stroke_ends(b, cut, &pl, &mut rr)
            } else {
                None
            };
            let attempts: Vec<(Bmp, Bmp)> = match rl {
                Some(l) => vec![(l, rr), (pl, pr)],
                None => vec![(pl, pr)],
            };
            for (lh, rh) in attempts {
                let (Some((left, lt)), Some((right, rt))) = (trim_to_ink(&lh), trim_to_ink(&rh))
                else {
                    continue;
                };
                let (lm, lr) = self.letter_or_pair(&left, top + lt, max_wrong, depth, return_ends);
                let Some(lm) = lm else { continue };
                if lr >= best_rate {
                    continue;
                }
                let (rm, rr2) =
                    self.letter_or_pair(&right, top + rt, max_wrong, depth, return_ends);
                let Some(rm) = rm else { continue };
                // ตัวอักษรติดกัน หรือตัวเลขติดกัน ไม่ใช่อย่างละตัว (M ที่ตัดสองครึ่งอ่านเป็น b1)
                if lm.text.chars().all(|c| c.is_ascii_digit())
                    != rm.text.chars().all(|c| c.is_ascii_digit())
                {
                    continue;
                }
                let ar = lr.max(rr2);
                if ar >= best_rate {
                    continue;
                }
                let t = match harmonize_case(&lm.text, &rm.text, &left, &right, lt, rt).as_str() {
                    "vv" => "w".to_string(),
                    "VV" => "W".to_string(),
                    p => p.to_string(),
                };
                best_rate = ar;
                best = Some(NChar {
                    text: t,
                    width: w,
                    height: h,
                    margin_top: top,
                    italic: lm.italic && rm.italic,
                    ..Default::default()
                });
            }
        }
        (best, best_rate)
    }

    pub(super) fn letter_or_pair(
        &self,
        part: &Bmp,
        top: i32,
        max_wrong: i32,
        depth: i32,
        return_ends: bool,
    ) -> (Option<NChar>, f64) {
        let (m, r) = self.match_single(
            part,
            top,
            Look::new(false, max_wrong, false),
            false,
            Placement::Unknown,
        );
        if let Some(m) = m {
            return if all_letter_digit(&m.text) {
                (Some(m), r)
            } else {
                (None, r)
            };
        }
        if depth == 0 {
            self.touching(part, top, max_wrong, depth + 1, return_ends)
        } else {
            (None, f64::MAX)
        }
    }

    /// ь ъ ตามด้วยขีดตั้งที่สูงและบนเท่ากันคือ ы · ตาม ComposeYery
    pub(super) fn compose_yery(
        &self,
        soft: Option<NChar>,
        list: &[Piece],
        idx: usize,
        deep: bool,
        max_wrong: i32,
        last_ditch: bool,
    ) -> Option<NChar> {
        let s = soft?;
        let item = &list[idx];
        let (Some(b), true) = (
            item.bmp.as_ref(),
            matches!(s.text.as_str(), "ь" | "Ь" | "ъ" | "Ъ"),
        ) else {
            return Some(s);
        };
        let Some(next) = list.get(idx + 1) else {
            return Some(s);
        };
        let Some(nb) = next.bmp.as_ref() else {
            return Some(s);
        };
        let h = b.height() as i32;
        let tol = 2.max(h / 8);
        if (nb.height() as i32 - h).abs() > tol
            || (next.top - item.top).abs() > tol
            || nb.width() >= b.width()
        {
            return Some(s);
        }
        let bar = self
            .match_single(
                nb,
                next.top,
                Look::new(deep, max_wrong, last_ditch),
                false,
                Placement::Unknown,
            )
            .0;
        if !bar.is_some_and(|c| {
            matches!(
                c.text.as_str(),
                "І" | "і" | "Ї" | "ї" | "l" | "I" | "|" | "/" | "1"
            )
        }) {
            return Some(s);
        }
        let t = if matches!(s.text.as_str(), "ь" | "ъ") {
            "ы"
        } else {
            "Ы"
        };
        Some(NChar {
            text: t.into(),
            expand_count: 2,
            ..s.copy()
        })
    }
}
