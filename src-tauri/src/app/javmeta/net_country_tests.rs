use super::*;

#[test]
fn reads_country_from_trace() {
    let t = "fl=123\nh=www.cloudflare.com\nip=1.2.3.4\nloc=JP\ncolo=NRT\n";
    assert_eq!(parse_loc(t), "JP");
    assert_eq!(parse_loc("loc=th\r\n"), "TH");
}

#[test]
fn missing_or_odd_country_is_empty() {
    assert_eq!(parse_loc("fl=1\nip=1.2.3.4\n"), "");
    assert_eq!(parse_loc("loc=\n"), "");
    assert_eq!(parse_loc("loc=JPN\n"), "");
    assert_eq!(parse_loc("<html>error</html>"), "");
}
