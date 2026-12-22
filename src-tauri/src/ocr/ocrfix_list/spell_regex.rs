//! นิพจน์ที่ใช้เมื่อผลสะกดถูก (แบ่งจาก ocrfix_list.rs BUGS ข้อ 850)

use super::*;

/// นิพจน์ที่แทนเมื่อคำที่ได้ผ่านพจนานุกรมเท่านั้น · ตาม SpellCheckRegex
pub struct SpellRegex {
    pub find: String,
    pub(super) re: Regex,
    pub(super) spell: String,
    pub(super) replace_with: String,
    pub(super) all_from: String,
    pub(super) all_to: String,
}

impl SpellRegex {
    /// คำที่ตรงและยังไม่ถูก ลองแทน ผลผ่านตัวตรวจจึงแทนและจดคำเดิมไว้ข้าม · ตาม Apply
    pub fn apply(
        &self,
        input: &str,
        ignore: &mut Vec<String>,
        known: &dyn Fn(&str) -> bool,
        dict: &dyn Fn(&str) -> bool,
    ) -> String {
        let mut out = String::new();
        let mut last = 0;
        let mut pos = 0;
        while pos <= input.len() {
            let Ok(Some(caps)) = self.re.captures_from_pos(input, pos) else {
                break;
            };
            let Some(m) = caps.get(0) else {
                break;
            };
            out.push_str(&input[last..m.start()]);
            let v = m.as_str();
            let mut rep = v.to_string();
            if !known(v.trim_start_matches('[').trim_end_matches(']')) {
                let mut word = String::new();
                caps.expand(&net_replacement(&self.spell), &mut word);
                if !self.all_from.is_empty() {
                    word = word.replace(&self.all_from, &self.all_to);
                }
                if dict(word.trim_start_matches('[').trim_end_matches(']')) {
                    ignore.push(v.to_string());
                    rep = if !self.all_from.is_empty() {
                        v.replace(&self.all_from, &self.all_to)
                    } else {
                        let mut r = String::new();
                        caps.expand(&net_replacement(&self.replace_with), &mut r);
                        r
                    };
                }
            }
            out.push_str(&rep);
            last = m.end();
            pos = if m.end() > m.start() {
                m.end()
            } else {
                m.end() + input[m.end()..].chars().next().map_or(1, char::len_utf8)
            };
        }
        out.push_str(&input[last.min(input.len())..]);
        out
    }

    pub(super) fn load(doc: &str, section: &str) -> Vec<SpellRegex> {
        let mut v = vec![];
        for t in section_items(doc, section) {
            let (Some(f), Some(s), Some(r)) =
                (t.attr("find"), t.attr("spellCheck"), t.attr("replaceWith"))
            else {
                continue;
            };
            if f.is_empty() || s.is_empty() || r.is_empty() {
                continue;
            }
            let Ok(re) = Regex::new(&f) else { continue };
            v.push(SpellRegex {
                find: f,
                re,
                spell: s,
                replace_with: r,
                all_from: t.attr("replaceAllFrom").unwrap_or_default(),
                all_to: t.attr("replaceAllTo").unwrap_or_default(),
            });
        }
        v
    }
}
