//! จัดข้อความทั้งบรรทัด จุดคั่นหลักพันที่เว้นวรรค เว้นวรรคก่อนอัญประกาศปิด อะพอสทรอฟี จุดไข่ปลาที่เว้นวรรค และแบ่งบรรทัดเป็นคำ
//! แยกจาก ocrfix/words.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R3 (BUGS ข้อ 977.3) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด
use super::*;

/// "20. 000" เป็น "20.000" · ตาม FixSpacedThousandsSeparator
pub fn fix_spaced_thousands(t: &str) -> String {
    if !t.contains(". ") {
        return t.into();
    }
    let c: Vec<char> = t.chars().collect();
    let d = |i: usize| c.get(i).is_some_and(char::is_ascii_digit);
    let mut out = String::new();
    let mut i = 0;
    while i < c.len() {
        if c[i] == '.'
            && c.get(i + 1) == Some(&' ')
            && d(i + 2)
            && d(i + 3)
            && d(i + 4)
            && !d(i + 5)
        {
            let mut k = i;
            while k > 0 && c[k - 1].is_ascii_digit() {
                k -= 1;
            }
            let n = i - k;
            let before_ok =
                k == 0 || !(c[k - 1].is_ascii_digit() || c[k - 1] == '.' || c[k - 1] == ',');
            if (1..=3).contains(&n) && before_ok {
                out.push('.');
                i += 2;
                continue;
            }
        }
        out.push(c[i]);
        i += 1;
    }
    out
}

/// ช่องหน้าเครื่องหมายคำพูดปิดหลังจบประโยค · ฝรั่งเศสคงช่องหน้า » · ตาม FixSpaceBeforeClosingQuote
pub fn fix_space_before_closing_quote(t: &str, french: bool) -> String {
    if !t.contains(' ') {
        return t.into();
    }
    let keep = french || t.contains('«');
    let c: Vec<char> = t.chars().collect();
    let mut out = String::new();
    let mut i = 0;
    while i < c.len() {
        if matches!(c[i], '.' | '!' | '?' | '…')
            && c.get(i + 1) == Some(&' ')
            && c.get(i + 2)
                .is_some_and(|q| matches!(q, '"' | '\'' | '”' | '’' | '»'))
            && c.get(i + 3).is_none_or(|n| n.is_whitespace() || *n == '<')
            && !(keep && c[i + 2] == '»')
        {
            out.push(c[i]);
            out.push(c[i + 2]);
            i += 3;
            continue;
        }
        out.push(c[i]);
        i += 1;
    }
    out
}

/// อะพอสทรอฟีโค้งเป็นตัวตรง เว้นแต่มีทั้งเปิดและปิด (อัญประกาศ) · ตาม NormalizeApostrophes
pub fn normalize_apostrophes(t: &str) -> String {
    if t.contains('‘') == t.contains('’') {
        return t.into();
    }
    t.replace("'‘", "'")
        .replace("‘'", "'")
        .replace("'’", "'")
        .replace("’'", "'")
        .replace(['‘', '’'], "'")
}

/// ". . ." เป็น "..." ที่ไม่ติดจุดอื่น · ตาม NormalizeSpacedEllipses
pub fn normalize_spaced_ellipses(t: &str) -> String {
    if !t.contains(". . .") {
        return t.into();
    }
    let c: Vec<char> = t.chars().collect();
    let mut out = String::new();
    let mut i = 0;
    while i < c.len() {
        let hit = i + 5 <= c.len()
            && c[i..i + 5] == ['.', ' ', '.', ' ', '.']
            && !(i > 0 && matches!(c[i - 1], '.' | '…'))
            && !c.get(i + 5).is_some_and(|x| matches!(x, '.' | '…'));
        if hit {
            out.push_str("...");
            i += 5;
            continue;
        }
        out.push(c[i]);
        i += 1;
    }
    out
}

/// แยกบรรทัดเป็นคำ ช่องว่าง แท็ก และเครื่องหมาย · ตาม SplitLine
pub fn split_line(line: &str, index: usize) -> LineFix {
    let mut res = LineFix {
        line: index,
        ..Default::default()
    };
    let c: Vec<char> = line.chars().collect();
    let mk = |kind, idx, s: &[char]| Part {
        kind,
        index: idx,
        word: s.iter().collect(),
        fixed: String::new(),
        ok: None,
        guess_used: false,
        replacement: None,
    };
    let mut i = 0;
    while i < c.len() {
        if c[i] == '<'
            && let Some(e) = (i + 1..c.len()).find(|&k| c[k] == '>')
        {
            res.parts.push(mk(PartKind::Tag, i, &c[i..=e]));
            i = e + 1;
            continue;
        }
        if i + 1 < c.len()
            && c[i] == '{'
            && c[i + 1] == '\\'
            && let Some(e) = (i..c.len()).find(|&k| c[k] == '}')
        {
            res.parts.push(mk(PartKind::Tag, i, &c[i..=e]));
            i = e + 1;
            continue;
        }
        if c[i].is_whitespace() {
            let s = i;
            while i < c.len() && c[i].is_whitespace() {
                i += 1;
            }
            res.parts.push(mk(PartKind::Whitespace, s, &c[s..i]));
            continue;
        }
        if is_lod(c[i]) && c[i] != '"' {
            let s = i;
            while i < c.len() && (is_lod(c[i]) || matches!(c[i], '\'' | '’' | '-')) {
                i += 1;
            }
            res.parts.push(mk(PartKind::Word, s, &c[s..i]));
            continue;
        }
        let s = i;
        i += 1;
        while i < c.len()
            && !is_lod(c[i])
            && !c[i].is_whitespace()
            && c[i] != '<'
            && !(i + 1 < c.len() && c[i] == '{' && c[i + 1] == '\\')
        {
            i += 1;
        }
        res.parts.push(mk(PartKind::Special, s, &c[s..i]));
    }
    res
}
