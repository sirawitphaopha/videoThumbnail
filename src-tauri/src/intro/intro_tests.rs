use super::*;
use crate::app::testkit::TempDir;

#[test]
fn only_films_of_the_same_show_in_the_same_folder_are_compared() {
    let dir = TempDir::new("intro-folder");
    let at = |name: &str| dir.path().join(name);
    for name in [
        "Show - 10.mkv",
        "Show - 2.mkv",
        "Show - 1.mkv",
        "Show - 1.ass",
        "Movie.mkv",
        "Other - 01.mkv",
    ] {
        std::fs::write(at(name), b"").unwrap();
    }
    std::fs::create_dir(at("ย่อย")).unwrap();
    std::fs::write(at("ย่อย").join("Show - 3.mkv"), b"").unwrap();
    let want = ["Show - 1.mkv", "Show - 2.mkv", "Show - 10.mkv"].map(at);
    assert_eq!(episodes_beside(&at("Show - 2.mkv")), want);
    assert_eq!(episodes_beside(&at("Movie.mkv")), [at("Movie.mkv")]);
}

#[test]
fn only_the_two_songs_have_names() {
    assert_eq!(side_of("op"), Ok(Side::Head));
    assert_eq!(side_of("ed"), Ok(Side::Tail));
    assert!(side_of("x").is_err());
}
