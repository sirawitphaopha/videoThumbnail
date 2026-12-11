use super::{parse_code, Confidence};

#[test]
fn standard_codes_with_domain_and_tags() {
    let r = parse_code("hhd800.com@SSIS-001-C.mkv");
    assert_eq!(r.code, "SSIS-001");
    assert_eq!(r.kind, "standard");
    assert_eq!(r.confidence, Confidence::Exact);
    assert_eq!(r.dmm_cid.as_deref(), Some("ssis00001"));

    let r2 = parse_code("E:\\Collection\\Adult\\[1080p] [FHD] JUQ-640_uncensored.mp4");
    assert_eq!(r2.code, "JUQ-640");
    assert_eq!(r2.kind, "standard");
    assert_eq!(r2.confidence, Confidence::Exact);
    assert_eq!(r2.dmm_cid.as_deref(), Some("juq00640"));
}

#[test]
fn non_hyphenated_codes_are_guess() {
    let r = parse_code("4k2.me@MIDV408_ch.mkv");
    assert_eq!(r.code, "MIDV-408");
    assert_eq!(r.kind, "standard");
    assert_eq!(r.confidence, Confidence::Guess);
    assert_eq!(r.dmm_cid.as_deref(), Some("midv00408"));

    let r2 = parse_code("ssis001c.mp4");
    assert_eq!(r2.code, "SSIS-001");
    assert_eq!(r2.confidence, Confidence::Guess);
}

#[test]
fn mgs_and_prestige_codes() {
    let r = parse_code("[FHD] ABW-312_uncensored.mp4");
    assert_eq!(r.code, "ABW-312");
    assert_eq!(r.kind, "mgs");
    assert_eq!(r.confidence, Confidence::Exact);
    assert_eq!(r.dmm_cid, None);

    let r2 = parse_code("200GANA-2814.mkv");
    assert_eq!(r2.code, "200GANA-2814");
    assert_eq!(r2.kind, "mgs");
    assert_eq!(r2.confidence, Confidence::Exact);

    let r3 = parse_code("300MIUM-567.mp4");
    assert_eq!(r3.code, "300MIUM-567");
    assert_eq!(r3.kind, "mgs");

    let r4 = parse_code("SIRO-4910.mp4");
    assert_eq!(r4.code, "SIRO-4910");
    assert_eq!(r4.kind, "mgs");
}

#[test]
fn fc2_and_uncensored_codes() {
    let r = parse_code("FC2-PPV-3910421.mp4");
    assert_eq!(r.code, "FC2-PPV-3910421");
    assert_eq!(r.kind, "fc2");
    assert_eq!(r.confidence, Confidence::Exact);

    let r2 = parse_code("fc2_3910421_1080p.mkv");
    assert_eq!(r2.code, "FC2-PPV-3910421");
    assert_eq!(r2.kind, "fc2");

    let r3 = parse_code("HEYZO-3210.mp4");
    assert_eq!(r3.code, "HEYZO-3210");
    assert_eq!(r3.kind, "uncensored");

    let r4 = parse_code("010123-001_1080p.mp4");
    assert_eq!(r4.code, "010123-001");
    assert_eq!(r4.kind, "uncensored");
}

#[test]
fn non_av_filenames_return_none() {
    let r = parse_code("Shin Godzilla (2016) [1080p x264].mkv");
    assert_eq!(r.code, "");
    assert_eq!(r.confidence, Confidence::None);

    let r2 = parse_code("ดาวเหนือ (2023).mkv");
    assert_eq!(r2.code, "");
    assert_eq!(r2.confidence, Confidence::None);
}

#[test]
fn alphanumeric_prefix_like_t28() {
    let r = parse_code("T28-612.mp4");
    assert_eq!(r.code, "T28-612");
    assert_eq!(r.confidence, Confidence::Exact);
}

#[test]
fn legacy_tokyohot_dmm_and_sod_codes() {
    let th = parse_code("Tokyo-Hot n0789 FHD.mp4");
    assert_eq!(th.code, "n0789");
    assert_eq!(th.kind, "uncensored");

    let dmm = parse_code("ssis00001.mp4");
    assert_eq!(dmm.code, "SSIS-001");
    assert_eq!(dmm.dmm_cid.as_deref(), Some("ssis00001"));

    let sod = parse_code("1STARS-123.mkv");
    assert_eq!(sod.code, "STARS-123");
    assert_eq!(sod.dmm_cid.as_deref(), Some("stars00123"));
}
