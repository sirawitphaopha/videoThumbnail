//! ไฟล์ไหนในโฟลเดอร์เป็นตอนของเรื่องเดียวกัน ดูจากชื่ออย่างเดียว (แผน encode ชั้น 6.1 · BUGS ข้อ 1185)
//! หยิบเกินได้ไม่เป็นไร เสียงเป็นตัวตัดสินว่าเพลงเดียวกันจริง · หยิบขาดแล้วหาเพลงไม่เจอ
use std::cmp::Ordering;

/// ชื่อไฟล์ที่ตัดของที่ไม่ใช่ชื่อเรื่อง ป้ายกลุ่ม ความละเอียด รหัสไฟล์ในวงเล็บ
fn plain(name: &str) -> String {
    let stem = name.rsplit_once('.').map_or(name, |(stem, _)| stem);
    let mut deep = 0u32;
    let kept = stem.chars().filter(|c| match c {
        '[' | '(' | '【' => {
            deep += 1;
            false
        }
        ']' | ')' | '】' => {
            deep = deep.saturating_sub(1);
            false
        }
        _ => deep == 0,
    });
    let text: String = kept.collect::<String>().to_lowercase();
    // จุดกับขีดล่างใช้แทนเว้นวรรคในชื่อไฟล์จากเน็ต
    let words = text.split(|c: char| c.is_whitespace() || matches!(c, '.' | '_' | '-'));
    words
        .filter(|w| !w.is_empty())
        .collect::<Vec<_>>()
        .join(" ")
}

/// ชื่อไฟล์แบ่งที่เลขตัวแรก
#[derive(PartialEq)]
struct Parts {
    lead: String,
    number: String,
    rest: String,
}

impl Parts {
    /// ไม่มีเลขได้ None
    fn of(name: &str) -> Option<Self> {
        let plain = plain(name);
        let from = plain.find(|c: char| c.is_ascii_digit())?;
        let (lead, tail) = plain.split_at(from);
        let to = tail.find(|c: char| !c.is_ascii_digit());
        let (number, rest) = tail.split_at(to.unwrap_or(tail.len()));
        Some(Self {
            lead: lead.trim().into(),
            number: number.into(),
            rest: rest.trim().into(),
        })
    }
}

/// ชื่อขึ้นต้นด้วยเลขทั้งคู่ เป็นเลขตอนเมื่อมีแต่เลข หรือเลขเติมศูนย์กว้างเท่ากัน เช่น 01 กับ 12
/// หนังคนละเรื่องที่ชื่อขึ้นต้นด้วยเลขเคยถูกนับเป็นเรื่องเดียวกัน อ่านดิสก์หลายสิบเรื่องเปล่า ๆ (BUGS ข้อ 1534)
fn counted(a: &Parts, b: &Parts) -> bool {
    let bare = a.rest.is_empty() && b.rest.is_empty();
    let padded =
        a.number.len() == b.number.len() && [a, b].iter().any(|p| p.number.starts_with('0'));
    bare && a.number.len().max(b.number.len()) <= 3 || padded
}

/// สองไฟล์นี้น่าจะเป็นคนละตอนของเรื่องเดียวกัน
pub fn same_show(a: &str, b: &str) -> bool {
    let (Some(one), Some(two)) = (Parts::of(a), Parts::of(b)) else {
        return false;
    };
    a != b && one.lead == two.lead && (!one.lead.is_empty() || counted(&one, &two))
}

/// ตอน 2 มาก่อนตอน 10
pub fn in_order(a: &str, b: &str) -> Ordering {
    let (mut a, mut b) = (a, b);
    loop {
        let (Some(x), Some(y)) = (a.chars().next(), b.chars().next()) else {
            return a.len().cmp(&b.len());
        };
        if x.is_ascii_digit() && y.is_ascii_digit() {
            let number = |s: &str| {
                let end = s.find(|c: char| !c.is_ascii_digit()).unwrap_or(s.len());
                (s[..end].trim_start_matches('0').to_string(), end)
            };
            let ((n, n_end), (m, m_end)) = (number(a), number(b));
            let order = n.len().cmp(&m.len()).then_with(|| n.cmp(&m));
            if order != Ordering::Equal {
                return order;
            }
            (a, b) = (&a[n_end..], &b[m_end..]);
        } else {
            let order = x.to_lowercase().cmp(y.to_lowercase());
            if order != Ordering::Equal {
                return order;
            }
            (a, b) = (&a[x.len_utf8()..], &b[y.len_utf8()..]);
        }
    }
}

/// ตอนข้างเคียงที่ใกล้สุดก่อน ไม่เกิน most
pub fn neighbours(count: usize, me: usize, most: usize) -> Vec<usize> {
    let mut all: Vec<usize> = (0..count).filter(|n| *n != me).collect();
    all.sort_by_key(|n| (n.abs_diff(me), *n));
    all.truncate(most);
    all
}

#[cfg(test)]
#[path = "series_tests.rs"]
mod tests;
