//! แก้ตัวอักษรในคำเดียว l I 0 1 และแทนคำทั้งคำ (แบ่งจาก ocrfix_list.rs BUGS ข้อ 850)

/// ตัดเครื่องหมายหน้าหลังคำออก (แท็ก ขีด จุด เครื่องหมายคำพูด วงเล็บ) · ตาม StripAffixes
pub fn strip_affixes(input: &str) -> (String, String, String) {
    let mut w = input.to_string();
    let (mut pre, mut post) = (String::new(), String::new());
    if w.starts_with("<i>") {
        pre.push_str("<i>");
        w = w[3..].to_string();
    }
    while w.len() > 2 && w.starts_with("\r\n") {
        pre.push_str("\r\n");
        w = w[2..].to_string();
    }
    for ch in ['-', '.', '"'] {
        while w.chars().count() > 1 && w.starts_with(ch) {
            pre.push(ch);
            w.remove(0);
        }
    }
    if w.chars().count() > 1 && w.starts_with('(') {
        pre.push('(');
        w.remove(0);
    }
    if w.starts_with("<i>") {
        pre.push_str("<i>");
        w = w[3..].to_string();
    }
    while w.len() > 2 && w.ends_with("\r\n") {
        post.insert_str(0, "\r\n");
        w.truncate(w.len() - 2);
    }
    if w.ends_with("</i>") {
        post.insert_str(0, "</i>");
        w.truncate(w.len() - 4);
    }
    while w.chars().count() > 1
        && let Some(c) = w.chars().last().filter(|c| "\".,!?)]:;".contains(*c))
    {
        w.pop();
        post.insert(0, c);
    }
    if w.ends_with("</i>") {
        post.insert_str(0, "</i>");
        w.truncate(w.len() - 4);
    }
    (pre, w, post)
}

pub(super) fn starts_ends_number(w: &str) -> bool {
    let c: Vec<char> = w.chars().collect();
    c.len() >= 3 && c[0].is_ascii_digit() && c[c.len() - 1].is_ascii_digit()
}

pub(super) fn hex_number(w: &str) -> bool {
    let s = w.strip_prefix('#').unwrap_or(w);
    !s.is_empty() && s.chars().all(|c| c.is_ascii_hexdigit())
}

pub(super) fn small(c: char) -> bool {
    "abcdefghijklmnopqrstuvwxyzæøåöäéèàùâêîôûëï".contains(c)
}

/// l ในคำที่ตัวใหญ่ล้วน (ไม่นับ l) เป็น I · ตาม FixLowerCaseLInsideUpperCaseWord
pub fn fix_lower_l_inside_upper(w: &str) -> String {
    if w.chars().count() > 3 {
        let no_l: String = w.chars().filter(|c| *c != 'l').collect();
        if no_l.to_uppercase() == no_l && !w.contains('<') && !w.contains('>') && !w.contains('\'')
        {
            return w.replace('l', "I");
        }
    }
    w.into()
}

/// I หรือ 1 หลังตัวเล็กเป็น l (ไม่แตะ Mc Mac ตัวเลข เลขฐานสิบหก) · ตาม FixIor1InsideLowerCaseWord
pub fn fix_i_or_1_inside_lower(w: &str) -> String {
    if starts_ends_number(w) || w.chars().any(|c| ('2'..='9').contains(&c)) || hex_number(w) {
        return w.into();
    }
    let mut c: Vec<char> = w.chars().collect();
    if !c.iter().skip(1).any(|x| *x == 'I' || *x == '1') {
        return w.into();
    }
    let mut i = 0;
    while i + 1 < c.len() {
        if small(c[i]) && (c[i + 1] == 'I' || c[i + 1] == '1') {
            let mc = c[i + 1] == 'I' && i >= 1 && c[i - 1] == 'M' && c[i] == 'c';
            let mac =
                c[i + 1] == 'I' && i >= 2 && c[i - 2] == 'M' && c[i - 1] == 'a' && c[i] == 'c';
            if !mc && !mac {
                c[i + 1] = 'l';
            }
        }
        i += 1;
    }
    c.iter().collect()
}

/// 0 ติดตัวเล็กเป็น o (ไม่แตะเวลา am pm ตัวเลข) · ตาม Fix0InsideLowerCaseWord
pub fn fix_0_inside_lower(w: &str) -> String {
    if starts_ends_number(w)
        || w.chars().any(|c| ('1'..='9').contains(&c))
        || ["a.m", "p.m", "am", "pm"].iter().any(|e| w.ends_with(e))
        || hex_number(w)
    {
        return w.into();
    }
    let mut c: Vec<char> = w.chars().collect();
    if !c.iter().skip(1).any(|x| *x == '0') {
        return w.into();
    }
    while let Some(i) = (0..c.len().saturating_sub(1)).find(|&i| small(c[i]) && c[i + 1] == '0') {
        c[i + 1] = 'o';
    }
    let mut i = 0;
    while i + 1 < c.len() {
        if c[i] == '0' && small(c[i + 1]) && (i == 0 || !"123456789".contains(c[i - 1])) {
            c[i] = 'o';
        }
        i += 1;
    }
    c.iter().collect()
}

pub(super) const WORD_SEPARATORS: &str = " ¡¿<>-\"”“()[]'‘`´¶♪¿¡.…—!?,:;/";

/// แทนคำที่ตรงตามขอบคำ (หน้าหลังเป็นเครื่องหมาย ช่องว่าง หรือขอบบรรทัด) · ตาม ReplaceWord
pub fn replace_word(text: &str, word: &str, new: &str) -> String {
    if text.is_empty() || word.is_empty() {
        return text.into();
    }
    // ต้นฉบับคืนข้อความว่างเมื่อไม่มีคำนี้ ผู้เรียกทุกที่เช็กก่อนว่ามี จึงคืนข้อความเดิมแทน
    if !text.contains(word) {
        return text.into();
    }
    let t: Vec<char> = text.chars().collect();
    let w: Vec<char> = word.chars().collect();
    let sep = |c: char| {
        c.is_ascii_punctuation() || is_punct(c) || c.is_whitespace() || WORD_SEPARATORS.contains(c)
    };
    let mut out = String::new();
    let mut from = 0;
    for i in 0..t.len() {
        if i >= from && t.len() >= i + w.len() && t[i..i + w.len()] == w[..] {
            let start_ok = i == 0 || sep(t[i - 1]) || word.starts_with(' ');
            if start_ok {
                let end_ok = i + w.len() == t.len() || sep(t[i + w.len()]) || new.ends_with(' ');
                if end_ok {
                    out.push_str(new);
                    from = i + w.len();
                }
            }
        }
        if i >= from {
            out.push(t[i]);
        }
    }
    out
}

/// เครื่องหมายวรรคตอนแบบ char.IsPunctuation ที่พบบ่อยนอก ASCII
pub(super) fn is_punct(c: char) -> bool {
    matches!(
        c,
        '¡' | '¿'
            | '«'
            | '»'
            | '“'
            | '”'
            | '„'
            | '‘'
            | '’'
            | '…'
            | '–'
            | '—'
            | '·'
            | '§'
            | '¶'
            | '‹'
            | '›'
            | '、'
            | '。'
            | '「'
            | '」'
            | '『'
            | '』'
            | '・'
            | '！'
            | '？'
            | '：'
            | '；'
            | '，'
            | '（'
            | '）'
    )
}

/// เว้นวรรคหน้า ! ? : ; ที่ติดตัวอักษร (ภาษาฝรั่งเศส) · ตาม Utilities.AddSpaceBeforeFrenchPunctuation
pub fn add_space_before_french_punctuation(t: &str) -> String {
    let c: Vec<char> = t.chars().collect();
    let mut out = String::new();
    for (j, &ch) in c.iter().enumerate() {
        if j > 0 && "!?:;".contains(ch) && c[j - 1].is_alphabetic() {
            out.push(' ');
        }
        out.push(ch);
    }
    out
}
