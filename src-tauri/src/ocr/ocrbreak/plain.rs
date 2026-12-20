//! ตัวช่วยข้อความของการแบ่งบรรทัด ตัดแท็ก จบประโยค บทสนทนา จุดที่ตัดได้ (แบ่งจาก ocrbreak.rs BUGS ข้อ 850)

/// แยกบรรทัดแบบ SplitToLines (\r\n \n \r)
pub fn split_to_lines(s: &str) -> Vec<String> {
    s.replace("\r\n", "\n")
        .replace('\r', "\n")
        .split('\n')
        .map(String::from)
        .collect()
}

/// จำนวนบรรทัดแบบ Utilities.GetNumberOfLines
pub fn number_of_lines(s: &str) -> usize {
    if s.is_empty() {
        0
    } else {
        s.matches('\n').count() + 1
    }
}

/// ลบแท็กของ ASS {\...} แบบ Utilities.RemoveSsaTags
pub(super) fn remove_ssa_tags(s: &str) -> String {
    let mut out = s.to_string();
    while let Some(a) = out.find("{\\") {
        match out[a..].find('}') {
            Some(b) => out.replace_range(a..a + b + 1, ""),
            None => break,
        }
    }
    out
}

/// ลบแท็กที่ซับใช้ <i> <b> <u> <font> <box> และแท็ก v c ของ WebVTT · also_ssa ลบ {\...} ด้วย · แบบ HtmlUtil.RemoveHtmlTags
pub fn remove_html_tags(input: &str, also_ssa: bool) -> String {
    if input.chars().count() < 3 {
        return input.to_string();
    }
    let s = if also_ssa {
        remove_ssa_tags(input)
    } else {
        input.to_string()
    };
    if !s.contains('<') {
        return s;
    }
    let cs: Vec<char> = s.chars().collect();
    let mut out = String::with_capacity(s.len());
    let mut i = 0;
    while i < cs.len() {
        if cs[i] == '<'
            && let Some(end) = cs[i..].iter().position(|&c| c == '>')
        {
            let tag: String = cs[i + 1..i + end].iter().collect::<String>().to_lowercase();
            let name = tag.strip_prefix('/').unwrap_or(&tag);
            let known = matches!(name, "i" | "b" | "u" | "box" | "v" | "c" | "font")
                || name.starts_with("font ")
                || name.starts_with("v ")
                || name.starts_with("v.")
                || name.starts_with("c.");
            if known {
                i += end + 1;
                continue;
            }
        }
        out.push(cs[i]);
        i += 1;
    }
    out
}

/// ตัวควบคุมทิศทางกับช่องว่างไม่ตัดบรรทัด แบบ Utilities.RemoveUnicodeControlChars
pub(super) fn remove_unicode_control_chars(s: &str) -> String {
    s.chars()
        .filter(|c| !matches!(c, '\u{200E}' | '\u{200F}' | '\u{202A}'..='\u{202E}'))
        .map(|c| if c == '\u{a0}' { ' ' } else { c })
        .collect()
}

/// แท็กตัวใหญ่ <I> <U> <B> <FONT </I> </U> </B> </FONT เป็นตัวเล็ก แบบ HtmlUtil.FixUpperTags
pub(super) fn fix_upper_tags(input: &str) -> String {
    if !input.contains('<') {
        return input.to_string();
    }
    let mut cs: Vec<char> = input.chars().collect();
    let starts_upper = |c: &[char], i: usize| -> bool {
        let rem = c.len() - i;
        if rem < 3 {
            return false;
        }
        match c[i + 1] {
            'I' | 'U' | 'B' => c[i + 2] == '>',
            'F' => rem >= 5 && c[i + 2] == 'O' && c[i + 3] == 'N' && c[i + 4] == 'T',
            '/' if rem >= 4 => match c[i + 2] {
                'I' | 'U' | 'B' => c[i + 3] == '>',
                'F' => rem >= 6 && c[i + 3] == 'O' && c[i + 4] == 'N' && c[i + 5] == 'T',
                _ => false,
            },
            _ => false,
        }
    };
    let mut i = 0;
    while i < cs.len() {
        if cs[i] == '<' && starts_upper(&cs, i) {
            let Some(end) = cs[i + 2..]
                .iter()
                .position(|&c| c == '>')
                .map(|p| p + i + 2)
            else {
                break;
            };
            for c in cs.iter_mut().take(end).skip(i) {
                *c = c.to_ascii_lowercase();
            }
            i = end + 1;
            continue;
        }
        i += 1;
    }
    cs.into_iter().collect()
}

pub(super) fn is_closing_quote(c: char) -> bool {
    matches!(
        c,
        '"' | '\u{201C}'
            | '\u{201D}'
            | '\u{AB}'
            | '\u{BB}'
            | '\''
            | '\u{2018}'
            | '\u{2019}'
            | '\u{300D}'
            | '\u{300F}'
    )
}

/// ประโยคจบที่ท้ายข้อความไหม แบบ StringExtensions.HasSentenceEnding
pub fn has_sentence_ending(value: &str, lang: &str) -> bool {
    let v: Vec<char> = value.chars().collect();
    if v.is_empty() {
        return false;
    }
    let mut k = v.len() as isize - 1;
    while k >= 0
        && (is_closing_quote(v[k as usize]) || matches!(v[k as usize], '\u{a0}' | '\u{202f}'))
    {
        k -= 1;
    }
    if k < 0 {
        return false;
    }
    let mut c = v[k as usize];
    // เครื่องหมายจบประโยคที่ติดแท็กปิด เช่น </i> {\i0}
    while c == '>' || c == '}' {
        let open = if c == '>' { '<' } else { '{' };
        k = match v[..=k as usize].iter().rposition(|&x| x == open) {
            Some(p) => p as isize - 1,
            None => -2,
        };
        if k < 0 {
            return false;
        }
        c = v[k as usize];
    }
    if c == '-' {
        return k > 1 && v[(k - 2) as usize].is_alphabetic() && v[(k - 1) as usize] == '-';
    }
    if c == '—' {
        return k > 0 && v[(k - 1) as usize].is_alphabetic();
    }
    let greek = lang.eq_ignore_ascii_case("el");
    matches!(
        c,
        '.' | '!' | '?' | ']' | ')' | '…' | '♪' | '؟' | '。' | '？'
    ) || (greek && (c == '\u{37e}' || c == ';'))
}

/// อักษรที่ซ้อนบนตัวหน้า ไม่นับเป็นตัวแยก (สระบนล่างและวรรณยุกต์ไทย เครื่องหมายเสียงของละติน ญี่ปุ่น)
/// Subtitle Edit นับเป็นกลุ่มตัวอักษร (StringInfo) ซึ่งรวมอักษรเหล่านี้กับตัวหน้าเป็นหนึ่ง
pub(super) fn is_combining(c: char) -> bool {
    matches!(c, '\u{0300}'..='\u{036F}' | '\u{0E31}' | '\u{0E34}'..='\u{0E3A}' | '\u{0E47}'..='\u{0E4E}' | '\u{3099}' | '\u{309A}' | '\u{FE00}'..='\u{FE0F}')
}

/// จำนวนตัวอักษรแบบ CalcAll (ค่าตั้งต้น CpsLineLengthStrategy) ไม่นับแท็ก ตัวควบคุม ช่องว่างไร้ความกว้าง
pub fn count_characters(text: &str) -> usize {
    remove_html_tags(text, true)
        .chars()
        .filter(|&c| {
            !c.is_control()
                && !is_combining(c)
                && !matches!(
                    c,
                    '\u{200B}' | '\u{FEFF}' | '\u{200E}' | '\u{200F}' | '\u{202A}'..='\u{202E}'
                )
        })
        .count()
}

pub(super) fn starts_dash(s: &str) -> bool {
    let t = s.trim_start();
    t.starts_with('-') || t.starts_with('\u{2010}')
}

/// ภาษาที่ไม่ใช้จุดจบประโยค (LanguageAutoDetect.IsLanguageWithoutPeriods)
pub(super) fn without_periods(lang: &str) -> bool {
    matches!(lang, "ko" | "zh" | "ja" | "th")
}

/// บทพูดสองคนไหม แบบ DialogSplitMerge.IsDialog
pub fn is_dialog(lines: &[String], lang: &str) -> bool {
    if lines.len() < 2 || lines.len() > 3 {
        return false;
    }
    let l0 = remove_html_tags(&lines[0], false);
    let l1 = remove_html_tags(&lines[1], true);
    let no_end = without_periods(lang);
    let hse = |s: &str| has_sentence_ending(s, lang);
    if lines.len() == 2 {
        if (hse(&l0) || no_end) && starts_dash(&l1) {
            return true;
        }
        if starts_dash(&l0) && l0.ends_with("--") && !l0.ends_with("---") && starts_dash(&l1) {
            let trimmed = l0.trim_end_matches('-').trim_end();
            if trimmed.chars().last().is_some_and(|c| c.is_alphanumeric()) {
                return true;
            }
        }
    }
    if lines.len() == 3 {
        let l2 = remove_html_tags(&lines[2], true);
        // บรรทัดสองเป็นต่อของบรรทัดแรก แล้วบรรทัดสามขึ้นคนใหม่
        if !hse(&l0) && hse(&l1) && !starts_dash(&l1) && starts_dash(&l2) {
            return true;
        }
        // บรรทัดแรกคนเดียว บรรทัดสองสามเป็นของคนที่สอง
        if hse(&l0) && starts_dash(&l1) && !hse(&l1) && !starts_dash(&l2) {
            return true;
        }
        if (hse(&l0) || no_end) && starts_dash(&l1) && (hse(&l1) || no_end) && starts_dash(&l2) {
            return true;
        }
    }
    false
}

/// ตัดหลังช่องว่างตำแหน่ง index ได้ไหม แบบ Utilities.CanBreak (UseNoLineBreakAfter ปิดตามค่าตั้งต้น)
pub(super) fn can_break(s: &[char], index: usize, lang: &str) -> bool {
    let Some(&next) = s.get(index) else {
        return false;
    };
    if !matches!(next, ' ' | '\r' | '\n' | '\t') {
        return false;
    }
    let head: String = s[..index].iter().collect();
    let low = head.to_lowercase();
    if low.ends_with(" mr.") || low.ends_with(" dr.") {
        return false;
    }
    if head.ends_with("? -") || head.ends_with("! -") || head.ends_with(". -") {
        return false;
    }
    if next == ' ' && lang == "fr" && index + 1 < s.len() && matches!(s[index + 1], '?' | '!' | '.')
    {
        return false;
    }
    true
}
