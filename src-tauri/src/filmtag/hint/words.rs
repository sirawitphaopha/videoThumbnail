//! คำที่บอกจังหวะในข้อความที่ถอดได้ ใส่ ปล่อย อิคุ (แผนใหญ่ข้อ 1.48 กับ 1.59)
//! โมเดลเขียนคำเสียงเดียวกันได้หลายตัวอักษร เช่น อิคิโซ เขียนเป็น ไป หรือ มีชีวิต จึงจับทุกแบบที่เจอมา
use std::sync::LazyLock;

use fancy_regex::Regex;

use super::kinds::{HintMark, Word};
use super::spans::id_of;

/// ฟังทีละท่อน ยาวเท่านี้ คำอยู่ตรงไหนก็ได้ในท่อน
pub const CHUNK: f64 = 15.0;

/// คำที่มีตัวคันจิเดียวกันแต่คนละความหมาย เช่น ชอบ รับ นึกออก กันไว้ข้างหน้า
const IN: &str = "(?<!手に)(?<!気に)(?<!受け)(?<!取り)入れ[てまたるちよ]|いれ[てまたる]|いれちゃ|挿れ|挿入|(?<!気に)入った|(?<!気に)入っちゃ";
const OUT: &str =
    "(?<!思い)(?<!見)(?<!呼び)(?<!抜け)(?<!声)(?<!声を)出(し|す|そう)|だして|射精|中に出";
const CLIMAX: &str = "イク|イッ(ちゃ|[たてち])|イっ(ちゃ|[たて])|(?<![れて])[イい逝行生][きキ][そた]|[イい逝行]きま|[い行]っちゃ[うい]|(?<![ァ-ヶー])[いイ行逝]く([っッぅう…、！!よ]|$)|[いイ]っく";

struct Finder {
    kind: Word,
    name: &'static str,
    /// คำข้างบนเขียนผิดจะเป็น None เทสกันไว้
    found: Option<Regex>,
}

static FINDERS: LazyLock<[Finder; 3]> = LazyLock::new(|| {
    [
        (Word::In, "in", IN),
        (Word::Out, "out", OUT),
        (Word::Climax, "climax", CLIMAX),
    ]
    .map(|(kind, name, words)| Finder {
        kind,
        name,
        found: Regex::new(words).ok(),
    })
});

/// เสียงครางถูกเขียนเป็นตัวเดิมซ้ำยาว
static AGAIN: LazyLock<Option<Regex>> = LazyLock::new(|| Regex::new(r"(.{1,6}?)\1{3,}").ok());

impl Finder {
    fn hits(&self, text: &str) -> bool {
        let found = self.found.as_ref().map(|r| r.is_match(text));
        matches!(found, Some(Ok(true)))
    }
}

/// ย่อเสียงที่ซ้ำติดกันเหลือครั้งเดียว
fn short(text: &str) -> String {
    let tidy = AGAIN.as_ref().map(|r| r.try_replacen(text, 0, "$1〜"));
    match tidy {
        Some(Ok(tidy)) => tidy.into_owned(),
        _ => text.to_string(),
    }
}

/// จุดที่ได้ยินคำ · models ข้อความทุกท่อนของแต่ละโมเดล ตัวหลักมาก่อน
/// สองโมเดลได้ยินคำเดียวกันในท่อนเดียวหรือท่อนติดกัน นับเป็นจุดเดียว ใช้ข้อความของตัวหลัก
pub fn marks(models: &[&[String]]) -> Vec<HintMark> {
    let mut out: Vec<HintMark> = vec![];
    for finder in FINDERS.iter() {
        let mut spots: Vec<(usize, &str, u32)> = vec![];
        for texts in models {
            let before = spots.len();
            for (n, text) in texts.iter().enumerate() {
                if !finder.hits(text) {
                    continue;
                }
                let same = spots.iter_mut().take(before);
                let mut same = same.filter(|(at, _, _)| at.abs_diff(n) <= 1).peekable();
                if same.peek().is_none() {
                    spots.push((n, text, 1));
                    continue;
                }
                // สองท่อนติดกันของโมเดลนี้ตรงกับจุดเดิมจุดเดียว นับครั้งเดียว
                same.for_each(|(_, _, heard)| *heard = 2);
            }
        }
        out.extend(spots.into_iter().map(|(n, text, heard)| {
            let at = n as f64 * CHUNK;
            HintMark {
                id: id_of(finder.name, at),
                kind: finder.kind,
                at,
                text: short(text),
                heard,
            }
        }));
    }
    out.sort_by(|a, b| a.at.total_cmp(&b.at));
    out
}

#[cfg(test)]
#[path = "words_tests.rs"]
mod tests;
