//! ภาษาของ Tesseract รายชื่อภาษาที่โหลดได้ ที่อยู่ตัวโปรแกรมกับชุดภาษาในเครื่อง และชุดที่ลงไว้แล้ว
//! แยกจาก tesseract.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R2 (BUGS ข้อ 977.2) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด
use super::*;
use std::io::Read;

/// ภาษาที่โหลดได้ (รายการของ TesseractDictionary.cs) กับชื่อภาษาอังกฤษ
pub const LANGS: &[(&str, &str)] = &[
    ("afr", "Afrikaans"),
    ("amh", "Amharic"),
    ("ara", "Arabic"),
    ("asm", "Assamese"),
    ("aze", "Azerbaijani"),
    ("aze_cyrl", "Azerbaijani (Cyrillic)"),
    ("bel", "Belarusian"),
    ("ben", "Bengali"),
    ("bod", "Tibetan"),
    ("bos", "Bosnian"),
    ("bre", "Breton"),
    ("bul", "Bulgarian"),
    ("cat", "Catalan"),
    ("ceb", "Cebuano"),
    ("ces", "Czech"),
    ("chi_sim", "Chinese Simplified"),
    ("chi_sim_vert", "Chinese Simplified (vertical)"),
    ("chi_tra", "Chinese Traditional"),
    ("chi_tra_vert", "Chinese Traditional (vertical)"),
    ("chr", "Cherokee"),
    ("cos", "Corsican"),
    ("cym", "Welsh"),
    ("dan", "Danish"),
    ("deu", "German"),
    ("div", "Dhivehi"),
    ("dzo", "Dzongkha"),
    ("ell", "Greek"),
    ("eng", "English"),
    ("enm", "Middle English"),
    ("epo", "Esperanto"),
    ("equ", "Math / equation"),
    ("est", "Estonian"),
    ("eus", "Basque"),
    ("fao", "Faroese"),
    ("fas", "Persian"),
    ("fil", "Filipino"),
    ("fin", "Finnish"),
    ("fra", "French"),
    ("frk", "Fraktur"),
    ("frm", "Middle French"),
    ("fry", "Western Frisian"),
    ("gla", "Scottish Gaelic"),
    ("gle", "Irish"),
    ("glg", "Galician"),
    ("grc", "Ancient Greek"),
    ("guj", "Gujarati"),
    ("hat", "Haitian"),
    ("heb", "Hebrew"),
    ("hin", "Hindi"),
    ("hrv", "Croatian"),
    ("hun", "Hungarian"),
    ("hye", "Armenian"),
    ("iku", "Inuktitut"),
    ("ind", "Indonesian"),
    ("isl", "Icelandic"),
    ("ita", "Italian"),
    ("jav", "Javanese"),
    ("jpn", "Japanese"),
    ("jpn_vert", "Japanese (vertical)"),
    ("kan", "Kannada"),
    ("kat", "Georgian"),
    ("kaz", "Kazakh"),
    ("khm", "Khmer"),
    ("kir", "Kyrgyz"),
    ("kor", "Korean"),
    ("kor_vert", "Korean (vertical)"),
    ("kur", "Kurdish"),
    ("kur_ara", "Kurdish (Arabic)"),
    ("lao", "Lao"),
    ("lat", "Latin"),
    ("lav", "Latvian"),
    ("lit", "Lithuanian"),
    ("ltz", "Luxembourgish"),
    ("mal", "Malayalam"),
    ("mar", "Marathi"),
    ("mkd", "Macedonian"),
    ("mlt", "Maltese"),
    ("mon", "Mongolian"),
    ("mri", "Maori"),
    ("msa", "Malay"),
    ("mya", "Burmese"),
    ("nep", "Nepali"),
    ("nld", "Dutch"),
    ("nor", "Norwegian"),
    ("oci", "Occitan"),
    ("ori", "Odia"),
    ("osd", "Orientation and script"),
    ("pan", "Punjabi"),
    ("pol", "Polish"),
    ("por", "Portuguese"),
    ("pus", "Pashto"),
    ("que", "Quechua"),
    ("ron", "Romanian"),
    ("rus", "Russian"),
    ("san", "Sanskrit"),
    ("sin", "Sinhala"),
    ("slk", "Slovak"),
    ("slv", "Slovenian"),
    ("snd", "Sindhi"),
    ("spa", "Spanish"),
    ("sqi", "Albanian"),
    ("srp", "Serbian"),
    ("srp_latn", "Serbian (Latin)"),
    ("sun", "Sundanese"),
    ("swa", "Swahili"),
    ("swe", "Swedish"),
    ("syr", "Syriac"),
    ("tam", "Tamil"),
    ("tat", "Tatar"),
    ("tel", "Telugu"),
    ("tgk", "Tajik"),
    ("tgl", "Tagalog"),
    ("tha", "Thai"),
    ("tir", "Tigrinya"),
    ("ton", "Tongan"),
    ("tur", "Turkish"),
    ("uig", "Uyghur"),
    ("ukr", "Ukrainian"),
    ("urd", "Urdu"),
    ("uzb", "Uzbek"),
    ("uzb_cyrl", "Uzbek (Cyrillic)"),
    ("vie", "Vietnamese"),
    ("yid", "Yiddish"),
    ("yor", "Yoruba"),
];

pub fn exe(ocr: &Path) -> PathBuf {
    ocr.join("tesseract").join("tesseract.exe")
}
pub fn bundled_data(ocr: &Path) -> PathBuf {
    ocr.join("tesseract").join("tessdata")
}

/// ไฟล์ชุดภาษาไม่ขาดท้าย · หัวไฟล์บอกจำนวนส่วนกับที่อยู่ของแต่ละส่วน ไม่มีส่วนนั้นเป็นลบ
/// โหลดขาดหรือไฟล์ว่างนับว่ายังไม่มี จะได้ขึ้นให้โหลดใหม่ (BUGS ข้อ 1526)
fn sound(file: &Path) -> bool {
    let read = || -> std::io::Result<bool> {
        let mut f = std::fs::File::open(file)?;
        let long = f.metadata()?.len();
        let mut n = [0u8; 4];
        f.read_exact(&mut n)?;
        let n = u32::from_le_bytes(n);
        let mut spots = vec![0u8; 8 * n.min(64) as usize];
        f.read_exact(&mut spots)?;
        let spots = spots
            .as_chunks::<8>()
            .0
            .iter()
            .map(|b| i64::from_le_bytes(*b));
        let last = spots.max().unwrap_or(-1);
        Ok(u64::try_from(last).is_ok_and(|last| last < long))
    };
    read().unwrap_or(false)
}

/// โฟลเดอร์ชุดภาษาที่มีภาษานี้ · ที่โหลดเองก่อน (อาจใหม่กว่า หรือเป็นแบบมาตรฐานที่มีเครื่องยนต์แบบเก่า) แล้วที่แนบมา · ภาษาผสมแบบ eng+tha ต้องอยู่ที่เดียวกันทุกตัว
pub fn data_dir_for(ocr: &Path, user: &Path, lang: &str) -> Option<PathBuf> {
    let has = |d: &Path| {
        lang.split('+')
            .all(|l| sound(&d.join(format!("{l}.traineddata"))))
    };
    [user.to_path_buf(), bundled_data(ocr)]
        .into_iter()
        .find(|d| has(d))
}

/// ภาษาที่มีอยู่ในเครื่อง (ไม่นับ osd) กับที่มาของแต่ละภาษา
pub fn installed(ocr: &Path, user: &Path) -> Vec<(String, &'static str)> {
    let mut out: Vec<(String, &'static str)> = vec![];
    for (d, from) in [
        (user.to_path_buf(), "downloaded"),
        (bundled_data(ocr), "bundled"),
    ] {
        for e in std::fs::read_dir(&d).into_iter().flatten().flatten() {
            let n = e.file_name().to_string_lossy().to_string();
            if let Some(code) = n.strip_suffix(".traineddata")
                && code != "osd"
                && sound(&e.path())
                && !out.iter().any(|(c, _)| c == code)
            {
                out.push((code.to_string(), from));
            }
        }
    }
    out.sort();
    out
}
