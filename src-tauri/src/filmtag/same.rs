//! ไฟล์นี้เป็นเรื่องไหนที่เคยติดแท็กไว้ (BUGS ข้อ 1229 · ข้อ 1.71)
//! เลขเรื่องตรง ที่อยู่ตรง แล้วชื่อไฟล์กับขนาดตรงกัน ซึ่งคือไฟล์ที่ถูกย้าย · ไม่ตรงเลยจึงดูรหัสเรื่องเดียวกันที่ยาวเท่ากัน
use std::path::Path;

use super::book::{Book, Place};
use crate::media::javname::parse_name;
use crate::scene::{Film, key};

/// ยาวต่างกันไม่เกินเท่านี้ถือว่าเท่ากัน ไฟล์เดียวกันที่ห่อใหม่ต่างกันได้ไม่กี่เฟรม
const EVEN: f64 = 0.5;

fn name_of(path: &str) -> String {
    let name = Path::new(path).file_name().unwrap_or_default();
    name.to_string_lossy().to_string()
}

/// ไฟล์เดิมที่อาจย้ายที่แล้ว
pub fn is_place(place: &Place, film: &Film) -> bool {
    (film.id.is_some() && place.movie == film.id) || key(&place.path) == key(&film.path)
}

fn moved_here(place: &Place, film: &Film) -> bool {
    place.size > 0
        && place.size == film.size
        && key(&name_of(&place.path)) == key(&name_of(&film.path))
}

/// คนละไฟล์ของเรื่องเดียวกัน แผ่นเดียวกัน ยาวเท่ากัน · แผ่นที่หนึ่งกับสองของเรื่องที่แบ่งไฟล์ยาวเท่ากันพอดีได้ จึงดูเลขแผ่นด้วย
fn twin(place: &Place, film: &Film) -> bool {
    if place.duration <= 0.0 || (place.duration - film.duration).abs() > EVEN {
        return false;
    }
    let (a, b) = (
        parse_name(&name_of(&place.path)),
        parse_name(&name_of(&film.path)),
    );
    !a.parsed.code.is_empty() && a.parsed.code == b.parsed.code && a.disc == b.disc
}

/// เล่มของไฟล์นี้ ทางที่แน่กว่ามาก่อน
pub fn book_of<'a>(mut books: impl Iterator<Item = &'a Book>, film: &Film) -> Option<&'a Book> {
    let (mut moved, mut same) = (None, None);
    books
        .find(|book| {
            let any = |fits: fn(&Place, &Film) -> bool| book.files.iter().any(|p| fits(p, film));
            if moved.is_none() && any(moved_here) {
                moved = Some(*book);
            }
            if same.is_none() && any(twin) {
                same = Some(*book);
            }
            any(is_place)
        })
        .or(moved)
        .or(same)
}

/// จดว่าไฟล์นี้เป็นของเล่มนี้ ไฟล์เดิมที่ย้ายได้ที่อยู่ใหม่
pub fn note_place(book: &mut Book, film: &Film) {
    let spot = book
        .files
        .iter()
        .position(|place| is_place(place, film))
        .or_else(|| book.files.iter().position(|place| moved_here(place, film)));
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
        for place in &mut book.files {
            if key(&place.path) == key(from) {
                place.path.clone_from(to);
                place.movie = place.movie.take().map(|_| id_of(to));
                changed = true;
            }
        }
    }
    changed
}

#[cfg(test)]
#[path = "same_tests.rs"]
mod tests;
