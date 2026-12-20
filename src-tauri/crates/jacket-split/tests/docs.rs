//! Verify that version numbers in both READMEs and both guides match Cargo.toml.

const VERSION: &str = env!("CARGO_PKG_VERSION");

fn first_version_after(doc: &str, heading: &str, prefix: &str) -> Option<String> {
    let after = doc.split_once(heading)?.1;
    for line in after.lines() {
        let trimmed = line.trim();
        if let Some(rest) = trimmed.strip_prefix(prefix) {
            let lower = rest.to_lowercase();
            if lower.contains("not released") || rest.contains("ยังไม่ปล่อย") {
                continue;
            }
            return Some(rest.to_string());
        }
    }
    None
}

#[test]
fn readmes_match_crate_version() {
    let en = include_str!("../README.md");
    let th = include_str!("../README.th.md");

    let en_ver = first_version_after(en, "## What's new", "**").expect("README.md version missing");
    assert!(
        en_ver.starts_with(&format!("{VERSION}**")),
        "README.md latest version `{en_ver}` does not match Cargo.toml `{VERSION}`"
    );

    let th_ver = first_version_after(th, "## มีอะไรใหม่", "**").expect("README.th.md version missing");
    assert!(
        th_ver.starts_with(&format!("{VERSION}**")),
        "README.th.md latest version `{th_ver}` does not match Cargo.toml `{VERSION}`"
    );
}

#[test]
fn guides_match_crate_version() {
    let en = include_str!("../GUIDE.md");
    let th = include_str!("../GUIDE.th.md");

    let en_intro = en.lines().take(10).collect::<Vec<_>>().join("\n");
    assert!(
        en_intro.contains(VERSION),
        "GUIDE.md intro does not mention `{VERSION}`"
    );
    let th_intro = th.lines().take(10).collect::<Vec<_>>().join("\n");
    assert!(
        th_intro.contains(VERSION),
        "GUIDE.th.md intro does not mention `{VERSION}`"
    );

    let en_hist = first_version_after(en, "## 9. Version history", "### ")
        .expect("GUIDE.md version history missing");
    assert!(
        en_hist.starts_with(VERSION),
        "GUIDE.md latest history `{en_hist}` does not match Cargo.toml `{VERSION}`"
    );

    let th_hist = first_version_after(th, "## 9. ประวัติรุ่น", "### ")
        .expect("GUIDE.th.md version history missing");
    assert!(
        th_hist.starts_with(VERSION),
        "GUIDE.th.md latest history `{th_hist}` does not match Cargo.toml `{VERSION}`"
    );
}
