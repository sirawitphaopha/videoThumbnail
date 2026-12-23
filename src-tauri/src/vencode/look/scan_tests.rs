use super::*;

/// fields กับ repeats เป็นอักษรแรกของคำตอบ idet วนซ้ำจนครบห้าสิบเฟรม
fn spot(fields: &str, repeats: &str) -> Spot {
    let fill = |s: &str| s.bytes().cycle().take(FRAMES).collect();
    Spot {
        fields: fill(fields),
        repeats: fill(repeats),
    }
}

const FILM: (&str, &str) = ("ttttp", "nnbnt");

#[test]
fn one_stretch_is_told_apart() {
    assert_eq!(spot("p", "n").kind(), Some(Kind::Progressive));
    assert_eq!(spot("t", "n").kind(), Some(Kind::Interlaced));
    assert_eq!(spot(FILM.0, FILM.1).kind(), Some(Kind::Telecine));
    assert_eq!(
        spot("u", "nnbnt").kind(),
        Some(Kind::Telecine),
        "ภาพเกือบนิ่งยังเห็นครึ่งที่ซ้ำ"
    );
    assert_eq!(spot("u", "n").kind(), None, "ภาพนิ่ง");
    assert_eq!(
        spot("t", "ntnnbnnnt").kind(),
        Some(Kind::Interlaced),
        "ซ้ำไม่เป็นจังหวะไม่ใช่ฟิล์ม"
    );
}

#[test]
fn reading_takes_only_the_two_answers() {
    let mut s = Spot::default();
    for l in [
        "frame:0    pts:10",
        "lavfi.idet.repeated.current_frame=top",
        "lavfi.idet.single.current_frame=bff",
        "lavfi.idet.multiple.current_frame=tff",
        "lavfi.idet.multiple.tff=1.00",
    ] {
        s.read(l);
    }
    assert_eq!((s.fields, s.repeats), (vec![b't'], vec![b't']));
}

fn whole(list: &[(&str, &str, usize)]) -> FoundScan {
    let spots: Vec<Spot> = list
        .iter()
        .flat_map(|(f, r, n)| (0..*n).map(move |_| spot(f, r)))
        .collect();
    conclude(&spots, 30_000.0 / 1001.0)
}

#[test]
fn the_whole_film_gets_one_word() {
    let of = |list: &[(&str, &str, usize)]| {
        let s = whole(list);
        (s.kind, s.order)
    };
    let pair = |a: &str, b: &str| (a.to_string(), b.to_string());
    assert_eq!(of(&[("p", "n", 12)]), pair("progressive", ""));
    assert_eq!(
        of(&[("t", "n", 9), ("p", "n", 3)]),
        pair("interlaced", "tff"),
        "ฉากนิ่งของวิดีโอดูเหมือนภาพปกติ"
    );
    assert_eq!(of(&[("b", "n", 12)]), pair("interlaced", "bff"));
    assert_eq!(
        of(&[(FILM.0, FILM.1, 10), ("u", "n", 2)]),
        pair("telecine", "tff")
    );
    assert_eq!(
        of(&[(FILM.0, FILM.1, 7), ("t", "n", 5)]),
        pair("mixed", "tff")
    );
    assert_eq!(of(&[("p", "n", 8), ("t", "n", 4)]), pair("mixed", "tff"));
    assert_eq!(
        of(&[("p", "n", 12), ("t", "n", 1)]),
        pair("progressive", ""),
        "เห็นผิดช่วงเดียวไม่พอ"
    );
    assert_eq!(of(&[("u", "n", 12)]), pair("unknown", ""));
    assert_eq!(whole(&[]).kind, "unknown");
}

#[test]
fn the_sentence_and_share_match_the_word() {
    let film = whole(&[(FILM.0, FILM.1, 12)]);
    assert!(
        (film.share - 0.4).abs() < 1e-9 && film.text.contains("23.976"),
        "{film:?}"
    );
    let tv = whole(&[("b", "n", 12)]);
    assert!(
        (tv.share - 1.0).abs() < 1e-9 && tv.text.contains("ครึ่งล่างมาก่อน"),
        "{tv:?}"
    );
    assert_eq!(whole(&[("p", "n", 12)]).share, 0.0);
}
