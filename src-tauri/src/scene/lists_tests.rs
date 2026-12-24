use super::*;

fn list(id: &str, name: &str, scenes: &[&str]) -> SceneList {
    let seam = Seam {
        fade: 0.0,
        curve: "tri".into(),
    };
    SceneList {
        id: id.into(),
        name: name.into(),
        scenes: scenes.iter().map(ToString::to_string).collect(),
        joins: vec![seam; scenes.len().saturating_sub(1)],
        ..SceneList::default()
    }
}

#[test]
fn a_new_list_gets_its_own_number_and_comes_first() {
    let mut all = vec![];
    let one = save(&mut all, list("", " ท่าเรือ  กลางคืน ", &["a", "b"]), 77).unwrap();
    let two = save(&mut all, list("", "สอง", &["a", "a"]), 77).unwrap();
    assert_eq!((one.name.as_str(), one.made), ("ท่าเรือ กลางคืน", 77));
    assert_ne!(one.id, two.id);
    let names: Vec<_> = all.iter().map(|l| l.name.as_str()).collect();
    assert_eq!(names, ["สอง", "ท่าเรือ กลางคืน"]);
}

#[test]
fn saving_again_changes_the_same_list_in_its_place() {
    let mut all = vec![];
    let one = save(&mut all, list("", "หนึ่ง", &["a", "b"]), 1).unwrap();
    save(&mut all, list("", "สอง", &["a"]), 2).unwrap();
    let mut next = list(&one.id, "ใหม่", &["b", "a", "c"]);
    next.made = one.made;
    save(&mut all, next, 9).unwrap();
    assert_eq!(all.len(), 2);
    assert_eq!(
        (all[1].name.as_str(), all[1].made, all[1].scenes.len()),
        ("ใหม่", 1, 3)
    );
}

/// ลบแล้วเลิกทำ หน้าจอส่งตัวที่ลบกลับมาบันทึก ต้องได้เลขเดิม
#[test]
fn a_removed_list_can_come_back_as_itself() {
    let mut all = vec![];
    let one = save(&mut all, list("", "หนึ่ง", &["a", "b"]), 1).unwrap();
    let gone = remove(&mut all, &one.id).unwrap();
    assert!(all.is_empty());
    assert!(remove(&mut all, &one.id).is_err());
    assert_eq!(save(&mut all, gone, 5).unwrap(), one);
    assert_eq!(all, [one]);
}

#[test]
fn a_list_that_makes_no_sense_is_refused_and_nothing_changes() {
    let mut all = vec![];
    assert!(save(&mut all, list("", "  ", &["a"]), 1).is_err());
    let mut short = list("", "ขาด", &["a", "b", "c"]);
    short.joins.pop();
    assert!(save(&mut all, short, 1).is_err());
    assert!(all.is_empty());
}
