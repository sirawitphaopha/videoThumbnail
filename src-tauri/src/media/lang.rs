//! ตารางภาษากลางที่เดียวของ media (BUGS ข้อ 601.9.2 ① · รายงาน docs/review/REVIEW-media-extract.md ชุด 2 ข้อ 1)
//! เดิมมีสามตาราง probe.rs lang_th 18 ภาษา · fileinfo.rs short_lang 6 ภาษา · extract/one.rs short_lang 12 ภาษา
//! บั๊กที่เจอ MediaInfo บอกภาษาเป็นคำ (German) ตาราง fileinfo รู้จักแค่ 6 ภาษา เสียงเยอรมันแยกไฟล์เดียวได้ชื่อ .german. แต่แยกหลายไฟล์ได้ .de.
//! รับได้ทั้งรหัสสามตัว (mkvmerge ffprobe) รหัสสองตัว รหัส IETF (th-TH) และชื่อภาษาอังกฤษของ MediaInfo

/// (รหัสสองตัว, รหัสอื่นที่หมายถึงภาษาเดียวกัน, ชื่อภาษาไทย)
const LANGS: &[(&str, &[&str], &str)] = &[
    ("th", &["tha", "thai"], "ไทย"),
    ("en", &["eng", "english"], "อังกฤษ"),
    ("ja", &["jpn", "japanese"], "ญี่ปุ่น"),
    ("ko", &["kor", "korean"], "เกาหลี"),
    ("zh", &["chi", "zho", "chinese", "cmn", "yue"], "จีน"),
    ("fr", &["fre", "fra", "french"], "ฝรั่งเศส"),
    ("de", &["ger", "deu", "german"], "เยอรมัน"),
    ("es", &["spa", "spanish"], "สเปน"),
    ("it", &["ita", "italian"], "อิตาลี"),
    ("ru", &["rus", "russian"], "รัสเซีย"),
    ("hi", &["hin", "hindi"], "ฮินดี"),
    ("vi", &["vie", "vietnamese"], "เวียดนาม"),
    ("id", &["ind", "indonesian"], "อินโดนีเซีย"),
    ("ms", &["may", "msa", "malay"], "มลายู"),
    ("lo", &["lao"], "ลาว"),
    ("my", &["bur", "mya", "burmese"], "พม่า"),
    ("km", &["khm", "khmer"], "เขมร"),
    ("pt", &["por", "portuguese"], "โปรตุเกส"),
];

/// รหัสที่แปลว่าไม่ระบุภาษา
fn none(l: &str) -> bool {
    matches!(l, "" | "und" | "zxx" | "mis")
}

/// รหัสหรือชื่อภาษาเป็นตัวเล็ก ตัดส่วนประเทศของรหัส IETF (th-TH → th) · ชื่อหลายคำของ MediaInfo ไม่ตัด
fn norm(l: &str) -> String {
    let l = l.trim().to_lowercase();
    match l.split_once('-') {
        Some((a, _)) if a.len() <= 3 && !a.contains(' ') => a.to_string(),
        _ => l,
    }
}

fn find(l: &str) -> Option<&'static (&'static str, &'static [&'static str], &'static str)> {
    LANGS
        .iter()
        .find(|(two, more, _)| *two == l || more.contains(&l))
}

/// รหัสสองตัวสำหรับชื่อไฟล์ · ไม่ระบุได้ None · ภาษาที่ตารางไม่รู้จักคืนค่าเดิมเป็นตัวเล็ก
pub(crate) fn short(l: &str) -> Option<String> {
    let l = norm(l);
    if none(&l) {
        return None;
    }
    Some(find(&l).map(|x| x.0.to_string()).unwrap_or(l))
}

/// ชื่อภาษาไทยบนหน้าจอ · ไม่ระบุได้ None · ภาษาที่ตารางไม่รู้จักโชว์รหัสตัวใหญ่
pub(crate) fn thai(l: &str) -> Option<String> {
    let l = norm(l);
    if none(&l) {
        return None;
    }
    Some(
        find(&l)
            .map(|x| x.2.to_string())
            .unwrap_or_else(|| l.to_uppercase()),
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    /// ทุกรูปแบบที่เครื่องมือส่งมาได้รหัสเดียวกัน · บั๊กเดิม German ได้ german
    #[test]
    fn every_spelling_gives_one_code() {
        for l in ["ger", "deu", "de", "German", "de-DE"] {
            assert_eq!(short(l).as_deref(), Some("de"), "{l}");
        }
        for l in ["por", "Portuguese", "pt-BR"] {
            assert_eq!(short(l).as_deref(), Some("pt"), "{l}");
        }
        assert_eq!(short("th-TH").as_deref(), Some("th"));
        assert_eq!(short("und"), None);
        assert_eq!(short(""), None);
        assert_eq!(short("Klingon").as_deref(), Some("klingon"));
    }

    #[test]
    fn thai_names_match_old_table() {
        assert_eq!(thai("tha").as_deref(), Some("ไทย"));
        assert_eq!(thai("German").as_deref(), Some("เยอรมัน"));
        assert_eq!(thai("khm").as_deref(), Some("เขมร"));
        assert_eq!(thai("zxx"), None);
        assert_eq!(thai("tlh").as_deref(), Some("TLH"));
    }

    /// รหัสหนึ่งตัวอยู่ภาษาเดียว ไม่ซ้ำข้ามแถว
    #[test]
    fn no_code_in_two_rows() {
        let mut all: Vec<&str> = LANGS
            .iter()
            .flat_map(|(t, m, _)| std::iter::once(*t).chain(m.iter().copied()))
            .collect();
        let n = all.len();
        all.sort_unstable();
        all.dedup();
        assert_eq!(all.len(), n);
    }
}
