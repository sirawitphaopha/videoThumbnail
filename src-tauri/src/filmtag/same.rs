//! ไฟล์นี้เป็นเรื่องไหนที่เคยติดแท็กไว้ (BUGS ข้อ 1229 · ข้อ 1.71)
//! เลขเรื่องตรง ที่อยู่ตรง แล้วชื่อไฟล์กับขนาดตรงกัน ซึ่งคือไฟล์ที่ถูกย้าย · ไม่ตรงเลยจึงดูรหัสเรื่องเดียวกันที่ยาวเท่ากัน
//! 🔴 ไฟล์ใหม่ที่มาอยู่ในชื่อเดิม ห้ามแทนที่จดของไฟล์เก่า ไฟล์เก่าที่ยังอยู่จะหาแท็กของตัวเองไม่เจอ (BUGS ข้อ 1525)
use std::path::Path;

use super::book::{Book, Place};
use crate::app::library::Movie;
use crate::media::javcode::Confidence;
use crate::media::javname::{ParsedName, parse_name};
use crate::scene::{Film, key};

/// ยาวต่างกันไม่เกินเท่านี้ถือว่าเท่ากัน ไฟล์เดียวกันที่ห่อใหม่ต่างกันได้ไม่กี่เฟรม
const EVEN: f64 = 0.5;

fn name_of(path: &str) -> String {
    let name = Path::new(path).file_name().unwrap_or_default();
    name.to_string_lossy().to_string()
}

/// ไฟล์เดิมแน่ แม้เปลี่ยนชื่อแล้ว · ไดรฟ์ exFAT เอาเลขของไฟล์ที่ลบแล้วมาใช้ซ้ำ ต้องเหมือนกันอีกอย่าง (BUGS ข้อ 1526)
fn same_id(place: &Place, film: &Film) -> bool {
    let alike = || {
        place.size == 0
            || place.size == film.size
            || key(&name_of(&place.path)) == key(&name_of(&film.path))
            || as_long(place.duration, film.duration)
    };
    film.id.is_some() && place.movie == film.id && alike()
}

fn same_path(place: &Place, film: &Film) -> bool {
    key(&place.path) == key(&film.path)
}

/// อยู่ที่เดียวกันแต่รู้ว่าเป็นคนละไฟล์
fn is_successor(place: &Place, film: &Film) -> bool {
    film.id.is_some() && place.movie.is_some() && place.movie != film.id
}

fn as_long(a: f64, b: f64) -> bool {
    a > 0.0 && (a - b).abs() <= EVEN
}

/// ไฟล์จากแผ่นชื่อ VTS_01_1.VOB เต็มก้อนขนาดเท่ากันทุกแผ่น ความยาวต้องเท่ากันด้วยเมื่อรู้ทั้งคู่ (BUGS ข้อ 1526)
fn moved_here(place: &Place, film: &Film) -> bool {
    let known = place.duration > 0.0 && film.duration > 0.0;
    place.size > 0
        && (!known || as_long(place.duration, film.duration))
        && place.size == film.size
        && key(&name_of(&place.path)) == key(&name_of(&film.path))
}

/// คนละไฟล์ของเรื่องเดียวกัน แผ่นเดียวกัน ยาวเท่ากัน · แผ่นที่หนึ่งกับสองของเรื่องที่แบ่งไฟล์ยาวเท่ากันพอดีได้ จึงดูเลขแผ่นด้วย
fn twin(place: &Place, film: &Film) -> bool {
    if !as_long(place.duration, film.duration) {
        return false;
    }
    let (a, b) = (
        parse_name(&name_of(&place.path)),
        parse_name(&name_of(&film.path)),
    );
    // รหัสที่เดาเอาจากตัวอักษรติดเลข ไม่พอจะบอกว่าเป็นเรื่องเดียวกัน
    let sure = |p: &ParsedName| p.parsed.confidence == Confidence::Exact;
    sure(&a) && sure(&b) && a.parsed.code == b.parsed.code && a.disc == b.disc
}

/// เล่มของไฟล์นี้ ทางที่แน่กว่ามาก่อน · เล่มอื่นที่แค่ที่อยู่ตรงไม่ชนะเล่มที่เลขตรง
pub fn book_of<'a>(mut books: impl Iterator<Item = &'a Book>, film: &Film) -> Option<&'a Book> {
    let (mut here, mut moved, mut same) = (None, None, None);
    books
        .find(|book| {
            let any = |fits: fn(&Place, &Film) -> bool| book.files.iter().any(|p| fits(p, film));
            for (found, fits) in [
                (&mut here, same_path as fn(&Place, &Film) -> bool),
                (&mut moved, moved_here),
                (&mut same, twin),
            ] {
                if found.is_none() && any(fits) {
                    *found = Some(*book);
                }
            }
            any(same_id)
        })
        .or(here)
        .or(moved)
        .or(same)
}

/// จดว่าไฟล์นี้เป็นของเล่มนี้ ไฟล์เดิมที่ย้ายได้ที่อยู่ใหม่ · ไฟล์ใหม่ในชื่อเดิมจดเพิ่ม ไม่แทนไฟล์เก่า
pub fn note_place(book: &mut Book, film: &Film) {
    let at = |fits: &dyn Fn(&Place) -> bool| book.files.iter().position(fits);
    let spot = at(&|place| same_id(place, film))
        .or_else(|| at(&|place| same_path(place, film) && !is_successor(place, film)))
        // ไฟล์เดิมยังอยู่ที่เดิม นี่คือสำเนา จดเพิ่ม ไม่แทน
        .or_else(|| at(&|place| moved_here(place, film) && !Path::new(&place.path).exists()));
    let rest = spot.map(|i| book.files[i].rest.clone()).unwrap_or_default();
    let place = Place {
        movie: film.id.clone(),
        path: film.path.clone(),
        size: film.size,
        duration: film.duration,
        rest,
    };
    match spot {
        Some(i) => book.files[i] = place,
        None => book.files.push(place),
    }
    book.title.clone_from(&film.title);
    book.adult = film.adult;
}

/// โปรแกรมเปลี่ยนชื่อ ย้าย หรือห่อไฟล์ใหม่เอง คู่ละ (ที่เดิม ที่ใหม่) ตามลำดับที่ทำ · คืนว่ามีอะไรเปลี่ยนไหม
pub fn follow(book: &mut Book, pairs: &[(String, String)], id_of: impl Fn(&str) -> String) -> bool {
    let mut changed = false;
    for (from, to) in pairs {
        // ที่อยู่เดียวกันมีหลายไฟล์ได้ ตัวที่จดทีหลังคือไฟล์ที่อยู่ตรงนั้นจริง ตัวก่อนหน้าย้ายไปที่อื่นแล้ว
        let last = |place: &&mut Place| key(&place.path) == key(from);
        if let Some(place) = book.files.iter_mut().rev().find(last) {
            place.path.clone_from(to);
            place.movie = place.movie.take().map(|_| id_of(to));
            changed = true;
        }
    }
    changed
}

/// ไฟล์ที่ผู้ใช้เปลี่ยนชื่อเองนอกโปรแกรม ตามไปที่อยู่ตอนนี้ก่อนที่ไฟล์อื่นจะมาใช้ชื่อเดิม · now เรื่องบนชั้นจากเลข
/// ไดรฟ์ exFAT ใช้เลขไฟล์ซ้ำได้ ต้องขนาดหรือความยาวเท่าเดิมด้วย · คืนว่ามีอะไรเปลี่ยนไหม
pub fn settle<'a>(book: &mut Book, now: &impl Fn(&str) -> Option<&'a Movie>) -> bool {
    let mut changed = false;
    for place in &mut book.files {
        let Some(film) = place.movie.as_deref().and_then(now) else {
            continue;
        };
        let long = film.duration.unwrap_or(0.0);
        let same = place.size == film.size || as_long(place.duration, long);
        if same && key(&place.path) != key(&film.path) {
            place.path.clone_from(&film.path);
            changed = true;
        }
    }
    changed
}

#[cfg(test)]
#[path = "same_tests.rs"]
mod tests;
