//! เดาตัวอักษรที่อ่านผิดเป็นตัวคล้ายกัน l กับ i และสระมีเครื่องหมาย (แบ่งจาก mod.rs BUGS ข้อ 850)

use super::*;

impl FixEngine {
    #[allow(
        clippy::unwrap_used,
        reason = "ของเดิมก่อนตั้งราวกั้น เก็บทีละจุด BUGS ข้อ 195.4"
    )]
    pub(super) fn split_at_overhang(&self, word: &str) -> Option<String> {
        let c: Vec<char> = word.chars().collect();
        if c.len() < 4 || !c.iter().all(|x| is_letter(*x)) {
            return None;
        }
        for i in 2.max(c.len().saturating_sub(3))..=c.len() - 2 {
            let (b, a) = (
                c[i - 1].to_lowercase().next().unwrap(),
                c[i].to_lowercase().next().unwrap(),
            );
            if !matches!(b, 'f' | 'r' | 't') || !matches!(a, 'j' | 'v' | 'w') {
                continue;
            }
            let (l, r): (String, String) = (c[..i].iter().collect(), c[i..].iter().collect());
            if self.word_or_name(&l) && self.word_or_name(&r) {
                return Some(format!("{l} {r}"));
            }
        }
        None
    }

    /// ทุกชุดของ i I ที่เปลี่ยนเป็น l (เปลี่ยนน้อยก่อน) รับชุดแรกที่พจนานุกรมหรือรายชื่อรู้จัก · คำห้าตัวขึ้นไป · ตาม TryFixLMisreadAsI
    pub(super) fn l_misread_as_i(&self, word: &str) -> Option<String> {
        let c: Vec<char> = word.chars().collect();
        if c.len() < 5 {
            return None;
        }
        let mut pos = vec![];
        for (i, &ch) in c.iter().enumerate() {
            if ch == 'i' || ch == 'I' {
                pos.push(i);
            } else if !is_letter(ch) && ch != '\'' && ch != '-' {
                return None;
            }
        }
        if pos.is_empty() {
            return None;
        }
        let accept = |swap: &[usize]| -> Option<String> {
            let mut cc = c.clone();
            for &i in swap {
                cc[i] = 'l';
            }
            let cand: String = cc.iter().collect();
            (self.spelled(&cand)
                || self
                    .lists
                    .has_name(cand.trim_matches(|x| matches!(x, '\'' | '-'))))
            .then_some(cand)
        };
        if pos.len() > 6 {
            for &p in &pos {
                if let Some(f) = accept(&[p]) {
                    return Some(f);
                }
            }
            return accept(&pos);
        }
        let total = 1u32 << pos.len();
        for size in 1..=pos.len() as u32 {
            for mask in 1..total {
                if mask.count_ones() != size {
                    continue;
                }
                let swap: Vec<usize> = (0..pos.len())
                    .filter(|b| mask & (1 << b) != 0)
                    .map(|b| pos[b])
                    .collect();
                if let Some(f) = accept(&swap) {
                    return Some(f);
                }
            }
        }
        None
    }

    #[allow(
        clippy::unwrap_used,
        reason = "ของเดิมก่อนตั้งราวกั้น เก็บทีละจุด BUGS ข้อ 195.4"
    )]
    pub(super) fn dutch_capital_accent(&self, word: &str) -> bool {
        let c: Vec<char> = word.chars().collect();
        if self.lang2 != "nl"
            || c.len() < 3
            || !"AEIOU".contains(c[0])
            || (c[1] as u32) <= 127
            || !c[1].is_lowercase()
        {
            return false;
        }
        if base_letter(c[1]) != c[0].to_lowercase().next().unwrap() {
            return false;
        }
        let rest: String = c[1..].iter().collect::<String>().to_lowercase();
        self.spelled(&format!("{}{}", c[1], rest))
    }

    pub(super) fn accent_lookalikes(&self, c: char) -> Vec<char> {
        let mut v: Vec<char> = vec![];
        for g in ACCENT_GROUPS.iter().chain(ACCENT_CROSS.iter()) {
            if g.contains(c) {
                v.extend(g.chars());
            }
        }
        let mut seen = HashSet::new();
        let v: Vec<char> = v
            .into_iter()
            .filter(|x| *x != c && seen.insert(*x))
            .collect();
        let mut out: Vec<char> = v
            .iter()
            .copied()
            .filter(|x| (*x as u32) > 127)
            .chain(v.iter().copied().filter(|x| (*x as u32) <= 127))
            .collect();
        if ["en", "id", "ms"].contains(&self.lang2.as_str()) && !"ìíîÌÍÎ".contains(c) {
            out.retain(|x| (*x as u32) > 127);
        }
        out
    }

    /// ลองสระมีเครื่องหมายที่คล้ายกัน (เปลี่ยนน้อยก่อน ไม่เกินสามตำแหน่ง) · ตาม TryFixAccentMisread
    pub(super) fn accent_misread(&self, word: &str) -> Option<String> {
        let c: Vec<char> = word.chars().collect();
        if c.len() < 2 {
            return None;
        }
        let mut pos = vec![];
        for (i, &ch) in c.iter().enumerate() {
            if (ch as u32) > 127 && is_letter(ch) && !self.accent_lookalikes(ch).is_empty() {
                pos.push(i);
            } else if !is_letter(ch) && ch != '\'' && ch != '-' {
                return None;
            }
        }
        if pos.is_empty() || pos.len() > 3 {
            return None;
        }
        let alts: Vec<Vec<char>> = pos.iter().map(|&p| self.accent_lookalikes(c[p])).collect();
        let mut cc = c.clone();
        fn search(
            e: &FixEngine,
            c: &[char],
            cc: &mut Vec<char>,
            pos: &[usize],
            alts: &[Vec<char>],
            from: usize,
            changes: usize,
        ) -> Option<String> {
            if changes == 0 {
                let cand: String = cc.iter().collect();
                return (e.spelled(&cand)
                    || e.lists
                        .has_name(cand.trim_matches(|x| matches!(x, '\'' | '-'))))
                .then_some(cand);
            }
            for k in from..pos.len() {
                for &a in &alts[k] {
                    cc[pos[k]] = a;
                    if let Some(f) = search(e, c, cc, pos, alts, k + 1, changes - 1) {
                        return Some(f);
                    }
                }
                cc[pos[k]] = c[pos[k]];
            }
            None
        }
        (1..=pos.len()).find_map(|n| search(self, &c, &mut cc, &pos, &alts, 0, n))
    }
}
