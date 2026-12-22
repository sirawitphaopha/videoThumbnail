//! ชื่อเก่าในวงเล็บของนักแสดง เว็บเขียน 美谷朱音（美谷朱里） คำอ่าน みたにあかね（みたにあかり） (BUGS ข้อ 985.1 พี่กัน
//! "ชื่อในวงเล็บ คือชื่อเก่าที่อาจจะไม่ได้ใช้เเล้ว เเต่ ชื่อในวงเล็บก็ยังสามารถเอามาค้นได้นะ")
//! ตัดออกก่อนรวมเว็บและก่อนจัดชื่อ เก็บเป็นชื่ออื่นของคนนั้น · เดิมตัวแปลงชื่ออ่านรวดเดียวได้ Mitaniakanemitani Akari
//! ห้ามใช้ unsafe / unwrap / expect

use super::namekit::common::latin_name;
use super::namekit::pipeline::{Ver, parts};
use super::namekit::reading;
use super::{Actress, JavMeta};

/// ย้ายชื่อในวงเล็บไปเป็นชื่ออื่น ชื่อโรมันอ่านใหม่จากคานะของชื่อหลัก · ไม่มีวงเล็บไม่แตะ
pub(crate) fn clean(a: &mut Actress) {
    let (kanji, old_kanji) = parts(&a.kanji);
    let (kana, old_kana) = parts(&a.kana);
    let (name, old_name) = parts(&a.name);
    let (romaji, old_romaji) = parts(&a.romaji);
    if [&old_kanji, &old_kana, &old_name, &old_romaji]
        .iter()
        .all(|x| x.is_empty())
    {
        return;
    }
    // ชื่อโรมันที่เว็บให้มาเป็นของชื่อไหนก็ได้ ใช้เป็นคำใบ้จุดแบ่งนามสกุลอย่างเดียว
    let hints: Vec<String> = [&romaji, &name]
        .into_iter()
        .chain(&old_romaji)
        .filter(|x| !latin_name(x).is_empty())
        .cloned()
        .collect();
    let read = |kana: &str, kanji: &str| reading(Ver::V3, kana, kanji, hints.clone()).romaji;
    let main = if kana.is_empty() {
        romaji
    } else {
        read(&kana, &kanji)
    };
    let old_japanese = if old_kanji.is_empty() {
        old_name
            .into_iter()
            .filter(|x| latin_name(x).is_empty())
            .collect()
    } else {
        old_kanji
    };
    let mut olds: Vec<String> = old_kana
        .iter()
        .enumerate()
        .map(|(i, k)| read(k, old_japanese.get(i).map_or("", String::as_str)))
        .collect();
    if old_kana.is_empty() {
        olds = old_romaji;
    }
    a.name = if latin_name(&name).is_empty() {
        name
    } else {
        main.clone()
    };
    a.kanji = kanji;
    a.kana = kana;
    a.romaji = main;
    for old in old_japanese.into_iter().chain(olds) {
        let same = |x: &String| x.trim().eq_ignore_ascii_case(&old);
        if !old.is_empty()
            && ![&a.name, &a.kanji, &a.romaji].into_iter().any(same)
            && !a.aliases.iter().any(same)
        {
            a.aliases.push(old);
        }
    }
}

/// ผลของทุกเว็บที่ตัดชื่อในวงเล็บแล้ว เว็บที่เขียนวงเล็บกับไม่เขียนจึงจับคู่คนเดียวกันได้
pub(crate) fn cleaned(results: &[JavMeta]) -> Vec<JavMeta> {
    let mut out = results.to_vec();
    for a in out.iter_mut().flat_map(|m| &mut m.actresses) {
        clean(a);
    }
    out
}

#[cfg(test)]
#[path = "names_old_tests.rs"]
mod tests;
