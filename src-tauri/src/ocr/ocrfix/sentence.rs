//! ตัวใหญ่ต้นประโยค กับตัดสินว่าบรรทัดก่อนจบประโยคแล้วไหม (แบ่งจาก mod.rs BUGS ข้อ 850)

use super::*;

impl FixEngine {
    /// บรรทัดที่ตามหลังประโยคที่จบแล้วขึ้นต้นด้วยตัวใหญ่ เฉพาะเมื่อมั่นใจ · ตาม FixStartWithUppercaseLetterAfterSentenceEnd
    pub(super) fn upper_after_sentence_end(&self, text: &str, prev: Option<&str>) -> String {
        if text.is_empty() {
            return text.into();
        }
        let Some(prev) = prev else { return text.into() };
        if !self.confident_end(prev) {
            return text.into();
        }
        let st = Strippable::new(text);
        let first_lower = st.text.chars().next().is_some_and(|c| c.is_lowercase());
        if st.text.is_empty()
            || !first_lower
            || st.pre.ends_with('[')
            || st.pre.ends_with('(')
            || st.pre.ends_with('\'')
            || st.pre.contains("...")
            || st.pre.contains('…')
            || starts_with_url(&st.text)
        {
            return text.into();
        }
        let fw = first_word(&st.text);
        let Some(mut up) = fw.chars().next().and_then(|c| c.to_uppercase().next()) else {
            return text.into();
        };
        if up == 'L' && (fw == "l" || fw.starts_with("l'")) {
            up = 'I';
        }
        let rest: String = fw.chars().skip(1).collect();
        let mut fixed = format!("{up}{rest}");
        if !self.spell.correct(&fixed) && !self.lists.has_name(&fixed) {
            let fc: Vec<char> = fw.chars().collect();
            let after = st.text.chars().nth(fc.len());
            if up != 'L' || fc.len() < 2 || !fc[1].is_lowercase() || after.is_some_and(is_lod) {
                return text.into();
            }
            let iw = format!("I{rest}");
            if !self.spell.correct(&iw) && !self.lists.has_name(&iw) {
                return text.into();
            }
            fixed = iw;
        }
        let tail: String = st.text.chars().skip(fw.chars().count()).collect();
        format!("{}{}{}{}", st.pre, fixed, tail, st.post)
    }

    pub(super) fn confident_end(&self, prev: &str) -> bool {
        if prev.trim().is_empty() {
            return false;
        }
        let last = remove_tags(prev);
        let last = last.trim_matches(|c| matches!(c, '♪' | '♫' | ' '));
        if last.chars().count() < 2 || last.ends_with("...") {
            return false;
        }
        let Some(l) = last.chars().last() else {
            return false;
        };
        if !matches!(l, '.' | '!' | '?') {
            return false;
        }
        l != '.' || !self.ends_with_abbreviation(last)
    }

    pub(super) fn ends_with_abbreviation(&self, last: &str) -> bool {
        if self.abbreviations.is_empty() {
            return false;
        }
        let w = last.rsplit(' ').next().unwrap_or(last);
        self.abbreviations.contains(&w.to_lowercase())
    }
}
