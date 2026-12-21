//! คำย่อที่จบด้วยจุด กับรายการคำที่เขียนติดกันเพราะ OCR อ่านช่องว่างหาย แยกกลับเป็นสองคำ
//! แยกจาก ocrfix_words.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R2 (BUGS ข้อ 977.2) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด
use super::*;

// ---------------------------------------------------------------- คำย่อ

/// คำย่อของภาษา (จบด้วยจุด) เก็บเป็นตัวเล็ก · ตาม AbbreviationList.Load
pub fn load_abbreviations(dict_dir: &Path, five: &str) -> HashSet<String> {
    let mut set = HashSet::new();
    if five.is_empty() {
        return set;
    }
    let two: String = five.chars().take(2).collect();
    let mut files = vec![dict_dir.join(format!("{two}_abbreviations.xml"))];
    if five.chars().count() > 2 {
        files.push(dict_dir.join(format!("{five}_abbreviations.xml")));
    }
    for f in files {
        let Some(doc) = read(&f) else { continue };
        for a in xml_tags(&doc, "Item") {
            if a.chars().count() > 1 && a.ends_with('.') {
                set.insert(a.to_lowercase());
            }
        }
    }
    set
}

// ---------------------------------------------------------------- คำที่เขียนติดกัน

/// รายการคำสำหรับแยกคำติด เรียงยาวก่อน รวมชื่อที่ยาวเกินสี่ตัว · ตาม LoadWordSplitList
pub fn load_split_list(dict_dir: &Path, lang3: &str, names: &[String]) -> Vec<String> {
    let Some(doc) = read(&dict_dir.join(format!("{lang3}_WordSplitList.txt"))) else {
        return vec![];
    };
    let mut v: Vec<String> = doc
        .lines()
        .filter(|l| !l.trim().is_empty())
        .map(ToString::to_string)
        .collect();
    if lang3 == "eng" {
        v.extend(
            [
                "Andor",
                "honour",
                "honours",
                "putain",
                "whoah",
                "eastside",
                "Starpath",
                "comlink",
                "Taamet",
                "Atwater",
                "Lakeview",
                "Glassman",
                "Starfleet",
                "Coulda",
                "Woulda",
                "percenters",
                "starbase",
                "damnit",
                "Goddamnit",
                "Goodfellas",
                "Stillwater",
                "ahold",
                "Coldplay",
            ]
            .map(String::from),
        );
    }
    v.extend(names.iter().filter(|n| n.chars().count() > 4).cloned());
    v.sort_by_key(|w| std::cmp::Reverse(w.chars().count()));
    v
}

/// ชื่อเฉพาะตัวใหญ่หน้าที่ไม่ควรแยก · ตาม IsProperCaseToKeep
fn proper_case_to_keep(input: &str, lang3: &str) -> bool {
    let c: Vec<char> = input.chars().collect();
    if c.len() > 1
        && c[0].is_uppercase()
        && input != input.to_lowercase()
        && input != input.to_uppercase()
        && c.len() < 12
    {
        if input.starts_with("Mc") || input.starts_with("Mac") {
            return true;
        }
        return !((c[0] == 'I' || c[0] == 'A') && lang3 == "eng");
    }
    false
}

/// แยกคำที่เขียนติดกันเป็นคำในรายการ จำนวนคำน้อยที่สุด เสมอกันเลือกคำยาวก่อน · ไม่ได้คืนเดิม · ตาม SplitWord
pub fn split_word(words: &[String], input: &str, lang3: &str) -> String {
    if input.is_empty() {
        return input.into();
    }
    let set: HashSet<&str> = words.iter().map(String::as_str).collect();
    if set.contains(input) || proper_case_to_keep(input, lang3) {
        return input.into();
    }
    let c: Vec<char> = input.chars().collect();
    let n = c.len();
    let max_len = words
        .iter()
        .map(|w| w.chars().count())
        .max()
        .unwrap_or(0)
        .min(n.saturating_sub(1));
    let mut count = vec![usize::MAX; n + 1];
    let mut len_at = vec![0usize; n + 1];
    count[n] = 0;
    for i in (0..n).rev() {
        for len in (1..=max_len.min(n - i)).rev() {
            let rest = count[i + len];
            if rest == usize::MAX || rest + 1 >= count[i] {
                continue;
            }
            let sub: String = c[i..i + len].iter().collect();
            if set.contains(sub.as_str()) {
                count[i] = rest + 1;
                len_at[i] = len;
            }
        }
    }
    if count[0] == usize::MAX {
        return input.into();
    }
    let mut out = String::new();
    let mut i = 0;
    while i < n {
        if i > 0 {
            out.push(' ');
        }
        out.extend(&c[i..i + len_at[i]]);
        i += len_at[i];
    }
    out
}
