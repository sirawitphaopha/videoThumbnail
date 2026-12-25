use super::*;

fn pairs(list: &[[&str; 2]]) -> Vec<Pair> {
    list.iter()
        .map(|[a, b]| ((*a).into(), (*b).into()))
        .collect()
}

#[test]
fn a_file_moved_twice_ends_at_the_last_place() {
    let moved = pairs(&[["D:\\a.mp4", "D:\\a.mkv"], ["d:/A.mkv", "D:\\ข.mkv"]]);
    assert_eq!(settled(&moved), pairs(&[["D:\\a.mp4", "D:\\ข.mkv"]]));
}

/// สลับชื่อกันต้องผ่านชื่อชั่วคราว ปลายทางของแต่ละไฟล์ต้องไม่ปนกัน
#[test]
fn two_files_that_swap_names_do_not_mix() {
    let moved = pairs(&[["a", "tmp"], ["b", "a"], ["tmp", "b"]]);
    assert_eq!(settled(&moved), pairs(&[["a", "b"], ["b", "a"]]));
}

#[test]
fn a_file_replaced_in_place_is_kept() {
    let moved = pairs(&[["a", "a"], ["c", "d"]]);
    assert_eq!(settled(&moved), moved);
}

/// ห่อใหม่แล้วป้ายคลังที่ติดเองไปอยู่กับเลขใหม่ ป้ายของเรื่องอื่นไม่ขยับ เรื่องที่ไม่ได้ติดป้ายไม่ได้ป้ายเพิ่ม
#[test]
fn a_library_label_follows_a_rewrapped_film() {
    let words = |list: &[[&str; 2]]| -> Vec<(String, String)> { pairs(list) };
    let mut labels: BTreeMap<_, _> = words(&[["1", "adult"], ["2", "regular"]])
        .into_iter()
        .collect();
    let new_ids = words(&[["1", "9"], ["5", "6"]]).into_iter().collect();
    assert!(carry(&mut labels, &new_ids));
    let want = words(&[["2", "regular"], ["9", "adult"]])
        .into_iter()
        .collect();
    assert_eq!(labels, want);
    assert!(!carry(&mut labels, &new_ids), "ไม่มีอะไรย้ายแล้วไม่ต้องบันทึกค่าตั้ง");
}
