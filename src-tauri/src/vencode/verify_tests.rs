use super::*;

fn lines(hashes: &[&str]) -> std::vec::IntoIter<String> {
    let mut all = vec!["#format: frame checksums".to_string()];
    all.extend(
        hashes
            .iter()
            .enumerate()
            .map(|(i, h)| format!("0, {i}, {i}, 1, 86400, {h}")),
    );
    all.into_iter()
}

/// ตัวเทียบที่บอกว่าตรงเสมอจะทำให้คำว่า lossless เชื่อไม่ได้
#[test]
fn the_first_different_frame_is_named() {
    assert_eq!(
        first_difference(lines(&["a", "b", "c"]), lines(&["a", "b", "c"])),
        None
    );
    assert_eq!(
        first_difference(lines(&["a", "b", "c"]), lines(&["a", "x", "c"])),
        Some(1)
    );
    assert_eq!(
        first_difference(lines(&["a", "b"]), lines(&["a", "b", "c"])),
        Some(2),
        "ไฟล์หนึ่งยาวกว่า"
    );
    assert_eq!(first_difference(lines(&["a"]), lines(&[])), Some(0));
}

/// เวลาในสองกล่องเขียนไม่เหมือนกันได้ ไม่ใช่ภาพต่าง
#[test]
fn times_are_not_part_of_the_comparison() {
    let a = ["0, 0, 0, 42, 100, ff"].map(String::from).into_iter();
    let b = ["0, 0, 0, 1001, 100, ff"].map(String::from).into_iter();
    assert_eq!(first_difference(a, b), None);
}
