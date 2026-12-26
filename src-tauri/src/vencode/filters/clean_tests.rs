use super::*;

fn set(json: &str) -> PictureFilters {
    serde_json::from_str(json).unwrap()
}

/// ทุกระดับให้ค่าไม่ซ้ำกัน และระดับนอกช่วงไม่ล้ม
#[test]
fn levels_are_all_different() {
    let graphs = |make: &dyn Fn(u8) -> String| {
        let all: Vec<String> = (1..=5).map(make).collect();
        let mut unique = all.clone();
        unique.dedup();
        assert_eq!(unique.len(), 5, "{all:?}");
        assert_eq!(make(9), all[4], "เกิน 5 ใช้แรงสุด");
    };
    graphs(&|n| deblock(&set(&format!(r#"{{ "deblock": {n} }}"#))).unwrap());
    for kind in ["hqdn3d", "nlmeans", "bm3d"] {
        graphs(&|n| {
            around(
                &set(&format!(
                    r#"{{ "noise": {{ "kind": "{kind}", "level": {n} }} }}"#
                )),
                String::new(),
            )
            .join(",")
        });
    }
    graphs(&|n| around(&set(&format!(r#"{{ "chroma": {n} }}"#)), String::new()).join(","));
    graphs(&|n| finish(&set(&format!(r#"{{ "deband": {n} }}"#))).join(","));
    for kind in ["unsharp", "cas"] {
        graphs(&|n| {
            finish(&set(&format!(
                r#"{{ "sharpen": {{ "kind": "{kind}", "level": {n} }} }}"#
            )))
            .join(",")
        });
    }
}

#[test]
fn unknown_kinds_do_nothing() {
    let f = set(r#"{ "noise": { "kind": "xyz" }, "sharpen": { "kind": "abc" } }"#);
    assert!(steady(&f).is_empty() && finish(&f).is_empty() && deblock(&f).is_none());
}
