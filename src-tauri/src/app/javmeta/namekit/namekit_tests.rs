//! เทสตัวแปลงชื่อสามรุ่น (BUGS ข้อ 943.5) · กรณีเดียวกับ scripts/check-kana.mjs กับ src/lib/kana.test.ts ของฝั่งหน้าจอ
use super::common::{cap_words, hepburn_part, latin_name, loose_romaji, same_name};
use super::persons::summarize;
use super::pipeline::{Actress, Library, Person, Ver, convert, parts};
use super::v3::{Javinizer, guess_surnames};
use super::{NameReading, reading, v1, v2};

fn s(v: &[&str]) -> Vec<String> {
    v.iter().map(|x| (*x).to_string()).collect()
}

#[test]
fn hepburn_like_the_screen() {
    assert_eq!(hepburn_part("まっちゃ"), "matcha");
    assert_eq!(hepburn_part("しょう"), "sho");
    assert_eq!(hepburn_part("ひゅうが"), "hyuga");
    assert_eq!(hepburn_part("てぃあら"), "tiara");
    assert_eq!(hepburn_part("ふぁん"), "fan");
    assert_eq!(hepburn_part("サトウ"), "sato", "คาตาคานะแปลงเป็นฮิรางานะก่อน");
    assert_eq!(hepburn_part("えみりー"), "emiri", "ขีดเสียงยาวข้าม");
}

#[test]
fn loose_romaji_collapses_long_vowels() {
    assert_eq!(loose_romaji("Satoh"), "sato");
    assert_eq!(loose_romaji("Satō Shiori"), "satoshiori");
    assert_eq!(loose_romaji("Oohashi"), "ohashi");
    assert_eq!(loose_romaji("Homma"), "honma");
    assert_eq!(loose_romaji("Yuua"), "yua");
    assert!(same_name("Mikami Yua", "Yuua Mikami"));
    assert!(same_name("Iioka Kanako", "Kanako Ioka"), "ii กับ i");
    assert!(!same_name("Sato Shiori", "Kato Shiori"));
    assert_eq!(cap_words("aoi shino"), "Aoi Shino");
    // ตัดคำแบบ split(/\s+/) ของสคริปต์เดิม ช่องว่างท้ายได้คำว่าง จึงไม่ตรงกับชื่อที่ไม่มีช่องว่างท้าย
    assert_eq!(
        super::common::split_ws("Fuyuka Shirai \n\n"),
        vec!["Fuyuka", "Shirai", ""]
    );
    assert_eq!(super::common::split_ws(" a"), vec!["", "a"]);
    assert_eq!(super::common::split_ws(""), vec![""]);
    assert!(!same_name("Fuyuka Shirai \n\n", "Shirai Fuyuka"));
}

#[test]
fn v1_reads_like_the_old_converter() {
    assert_eq!(
        v1::english_reading("ななせありす", &s(&["Alice Nanase"])),
        "Nanase Alice"
    );
    assert_eq!(
        v1::english_reading("むかいあい", &s(&["Ai Mukai"])),
        "Mukai Ai"
    );
    assert_eq!(
        v1::english_reading("あおいしの", &s(&["Shino Megumi", "Aoi Shino"])),
        "Aoi Shino"
    );
    assert_eq!(v1::english_reading("あおいしの", &[]), "Aoishino");
    assert_eq!(
        v1::english_reading("ゆきやちなみ", &s(&["Yukitani Chinami", ""])),
        "Yukiya Chinami"
    );
    assert_eq!(
        v1::english_reading("ゆきやちなみ", &s(&["Tanaka Hana", ""])),
        "Yukiyachinami"
    );
    // รุ่น 1 แบ่งตรงนามสกุลไม่ได้ ชื่อตัวอังกฤษก็แปลงจากคานะ และยุบ こう ของ 小梅
    assert_eq!(
        v1::read_name("合原槻羽", "あいはらきう", &s(&["Tsukiha Aihara"])).0,
        "Aiharakiu"
    );
    assert_eq!(v1::read_name("JULIA", "じゅりあ", &[]).0, "Juria");
    assert_eq!(
        v1::read_name("小梅えな", "こうめえな", &s(&["Ena Koume"])).0,
        "Kome Ena"
    );
    assert_eq!(v1::by_kanji("森沢かな", "もりさわかな"), "Morisawa Kana");
}

#[test]
fn v2_fixes_from_the_test_library() {
    assert_eq!(v2::kana_to_hepburn("こうめえな", "小梅えな"), "koumeena");
    assert_eq!(
        v2::kana_to_hepburn("せとうちゆい", "瀬戸内ゆい"),
        "setouchiyui"
    );
    assert_eq!(
        v2::kana_to_hepburn("さとうののか", "佐藤ののか"),
        "satononoka"
    );
    assert_eq!(
        v2::kana_to_hepburn("むとうあやか", "武藤あやか"),
        "mutoayaka"
    );
    assert_eq!(
        v2::kana_to_hepburn("こうめえな", ""),
        "komeena",
        "ไม่ส่งคันจิทำงานแบบรุ่น 1"
    );
    assert_eq!(
        v2::name_reading("こうめえな", "小梅えな", &s(&["Ena Koume"])),
        "Koume Ena"
    );
    assert_eq!(
        v2::name_reading("せとうちゆい", "瀬戸内ゆい", &s(&["Yui Setouchi"])),
        "Setouchi Yui"
    );
    assert_eq!(
        v2::name_reading("いとうまゆき", "伊藤舞雪", &s(&["Itou Mayuki"])),
        "Ito Mayuki"
    );
    assert_eq!(
        v2::name_reading("あいはらきう", "合原槻羽", &s(&["Tsukiha Aihara"])),
        "Aihara Kiu"
    );
    assert_eq!(
        v2::name_reading("ささきかな", "佐々木夏菜", &s(&["Natsuna Sasaki"])),
        "Sasaki Kana"
    );
    assert_eq!(
        v2::name_reading("ゆきやちなみ", "", &s(&["Tanaka Hana"])),
        "Yukiyachinami"
    );
    assert_eq!(v2::name_reading("じゅりあ", "JULIA", &[]), "JULIA");
    assert_eq!(
        v2::read_name("EMILY", "えみりー", &[]),
        ("EMILY".into(), "ชื่อตัวอังกฤษ".into())
    );
    assert_eq!(latin_name("Nia"), "Nia");
    assert_eq!(latin_name("夏目彩春"), "");
    assert_eq!(latin_name(""), "");
}

#[test]
fn parts_splits_old_names_in_brackets() {
    assert_eq!(
        parts("天然美月（天然かのん）"),
        ("天然美月".into(), s(&["天然かのん"]))
    );
    assert_eq!(parts("A (B、C)"), ("A".into(), s(&["B", "C"])));
    assert_eq!(parts(" 夏目彩春 "), ("夏目彩春".into(), vec![]));
}

const CSV: &str = "\"FullName\",\"LastName\",\"FirstName\",\"JapaneseName\",\"ThumbUrl\",\"Alias\"\n\
\"Watanabe Rena\",\"Watanabe\",\"Rena\",\"渡辺れな\",\"\",\"\"\n\
\"Tsukushi Mei\",\"Tsukushi\",\"Mei\",\"つくしめい\",\"\",\"\"\n\
\"Aoi Rena\",\"Aoi\",\"Rena\",\"あおいれな\",\"\",\"\"\n";

fn person(kanji: &str, kana: &str) -> Person {
    let (romaji, how) = v2::read_name(kanji, kana, &[]);
    Person {
        code: "X-1".into(),
        kanji: kanji.into(),
        kana: kana.into(),
        split: !how.is_empty(),
        romaji,
        how,
        olds: vec![],
        written: vec![],
        diff: vec![],
        long_vowel: vec![],
        agree: vec![],
    }
}

#[test]
fn v3_guesses_surnames_from_javinizer() {
    let jv = Javinizer::parse(CSV);
    assert_eq!(jv.name_of("あおいれな", ""), "Aoi Rena");
    assert_eq!(
        jv.name_of("", "アオイレナ"),
        "Aoi Rena",
        "คาตาคานะหาเจอผ่านฮิรางานะ"
    );
    let mut people = vec![
        person("渡辺葵依", "わたなべあおい"),
        person("つくし桜", "つくしさくら"),
        person("五芭", "いつは"),
    ];
    guess_surnames(&mut people, &jv);
    assert_eq!(people[0].romaji, "Watanabe Aoi");
    assert_eq!(people[0].how, "นามสกุลจาก Javinizer คันจิตรง");
    assert_eq!(people[1].romaji, "Tsukushi Sakura");
    assert_eq!(people[1].how, "นามสกุลจาก Javinizer คานะตรง");
    assert_eq!(people[2].romaji, "Itsuha", "สั้นกว่า 4 ตัวไม่เดา");
    let list = summarize(Ver::V3, &people);
    assert_eq!(list[0].level, "ต้องตรวจสอบ");
}

#[test]
fn library_surnames_need_the_same_first_two_kanji() {
    let mut people = vec![
        person("桐谷まつり", "きりやまつり"),
        person("桐山結羽", "きりやまゆうは"),
    ];
    // คนแรกแบ่งได้แล้ว นามสกุล きりや Kiriya
    people[0].romaji = "Kiriya Matsuri".into();
    people[0].how = "ชื่อจากเว็บอื่น".into();
    people[0].split = true;
    guess_surnames(&mut people, &Javinizer::default());
    assert!(!people[1].split, "桐山 ห้ามได้นามสกุล きりや ของ 桐谷");
}

#[test]
fn reading_uses_the_chosen_version() {
    assert_eq!(
        reading(Ver::V1, "こうめえな", "小梅えな", &s(&["Ena Koume"])),
        NameReading {
            romaji: "Kome Ena".into(),
            how: "ชื่อจากเว็บอื่น".into()
        }
    );
    assert_eq!(
        reading(Ver::V2, "こうめえな", "小梅えな", &s(&["Ena Koume"])).romaji,
        "Koume Ena"
    );
}

fn act(kanji: &str, kana: &str, romaji: &str) -> Actress {
    Actress {
        name: kanji.into(),
        romaji: romaji.into(),
        kanji: kanji.into(),
        kana: kana.into(),
        aliases: vec![],
    }
}

#[test]
fn convert_reads_hints_and_labels() {
    let mut lib = Library::default();
    let one = |a: Actress| std::iter::once(("ABC-001".to_string(), vec![a])).collect();
    lib.sites
        .push(("FANZA".into(), one(act("七瀬アリス", "ななせありす", ""))));
    lib.sites
        .push(("r18.dev".into(), one(act("七瀬アリス", "", "Alice Nanase"))));
    lib.sites.push((
        "JavLibrary".into(),
        one(act("七瀬アリス", "", "Nanase Arisu")),
    ));
    let done = convert(&lib, Ver::V2, &Javinizer::default());
    assert_eq!(done.people.len(), 1);
    assert_eq!(done.people[0].romaji, "Nanase Alice");
    assert_eq!(done.extras, 0);
    let list = summarize(Ver::V2, &done.people);
    assert_eq!(
        list[0].level, "ต้องตรวจสอบ",
        "JavLibrary เขียน Arisu เสียงไม่ตรง Alice"
    );
    assert!(list[0].why.contains("JavLibrary"));
}
