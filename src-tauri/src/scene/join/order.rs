//! เรียงแทร็กเสียงกับซับของทุกฉากให้ภาษาตรงกับฉากแรกก่อนต่อ (AUDIT encode ข้อ 52)
//! ตัวต่อไฟล์ต่อแทร็กตามลำดับ เรื่องแรกเป็นญี่ปุ่นแล้วไทย เรื่องที่สองเป็นไทยแล้วญี่ปุ่น เดิมได้แทร็กที่พูดญี่ปุ่นแล้วกลายเป็นไทยกลางไฟล์
use crate::vencode::source::{AudioTrack, SourceInfo, SubTrack};

/// ภาษาที่ไฟล์บอกไว้ · ไม่ได้บอกกับ und คือไม่รู้
pub fn told(lang: &str) -> Option<&str> {
    Some(lang).filter(|l| !matches!(*l, "" | "und"))
}

/// หนังเรื่องเดิมที่แทร็กเรียงตามฉากแรก
pub fn like(own: &SourceInfo, first: &SourceInfo) -> SourceInfo {
    let sound = |a: &AudioTrack, b: &AudioTrack| a.codec == b.codec && a.channels == b.channels;
    let sub = |a: &SubTrack, b: &SubTrack| a.codec == b.codec && a.forced == b.forced;
    SourceInfo {
        audio: matched(&own.audio, &first.audio, |a| &a.tag.lang, sound),
        subs: matched(&own.subs, &first.subs, |s| &s.tag.lang, sub),
        ..own.clone()
    }
}

/// ภาษาเดียวกันและชนิดเดียวกันได้ที่ก่อน แล้วภาษาเดียวกัน ที่เหลือลงที่ว่างตามลำดับเดิม
/// จำนวนไม่เท่ากันต่อไม่ได้อยู่แล้ว คงลำดับไว้
fn matched<T: Clone>(
    own: &[T],
    first: &[T],
    lang: impl Fn(&T) -> &str,
    same: impl Fn(&T, &T) -> bool,
) -> Vec<T> {
    if own.len() != first.len() {
        return own.to_vec();
    }
    let mut left: Vec<&T> = own.iter().collect();
    let mut seats: Vec<Option<&T>> = vec![None; first.len()];
    for exact in [true, false] {
        for (seat, want) in seats.iter_mut().zip(first) {
            if seat.is_some() || told(lang(want)).is_none() {
                continue;
            }
            let fits = |t: &&T| lang(t) == lang(want) && (!exact || same(t, want));
            *seat = left.iter().position(fits).map(|at| left.remove(at));
        }
    }
    let mut rest = left.into_iter();
    seats
        .into_iter()
        .filter_map(|seat| seat.or_else(|| rest.next()))
        .cloned()
        .collect()
}

#[cfg(test)]
#[path = "order_tests.rs"]
mod tests;
