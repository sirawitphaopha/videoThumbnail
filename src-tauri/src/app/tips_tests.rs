use super::*;

#[test]
fn name_only_plain_letters() {
    assert!(valid_name("settings"));
    assert!(valid_name("sub-edit_2"));
    assert!(!valid_name(""));
    assert!(!valid_name("../x"));
    assert!(!valid_name("a/b"));
    assert!(!valid_name("a.json"));
}

#[test]
fn json_needs_page_where_w() {
    assert!(check_json(r#"{"a.b":{"page":"ตั้งค่า","where":"x","w":"y"}}"#).is_ok());
    assert!(check_json(r#"{"a.b":{"page":"ตั้งค่า","w":"y"}}"#).is_err());
    assert!(check_json(r#"[1,2]"#).is_err());
    assert!(check_json("{").is_err());
}

#[test]
fn labels_need_text() {
    assert!(check_labels(r#"{"info":"MediaInfo"}"#).is_ok());
    assert!(check_labels(r#"{"info":""}"#).is_err());
    assert!(check_labels(r#"{"info":3}"#).is_err());
    assert!(check_labels("{}").is_err());
}
