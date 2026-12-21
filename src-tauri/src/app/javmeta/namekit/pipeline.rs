//! อ่านข้อมูลที่ดึงมาทั้งคลัง แล้วแปลงชื่อนักแสดงทุกคนทุกเรื่อง ยกจาก scripts/proto-720-names.mjs (BUGS ข้อ 943.5)
//! FANZA เป็นหลัก ไม่มีคำอ่านคานะใช้ r18.dev · คำใบ้คือชื่อที่เว็บอื่นเขียนให้คนเดียวกัน · รุ่นต่างกันตรงไหนดู Ver

use std::collections::{HashMap, HashSet};

use super::common::{hepburn_part, latin_name, loose_romaji, no_space, same_name, split_ws};
use super::{v1, v2, v3};

/// รุ่นของตัวแปลง
#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Debug)]
pub enum Ver {
    V1 = 1,
    V2 = 2,
    V3 = 3,
}

pub use super::library::{Actress, Library, SITES};

/// 天然美月（天然かのん） เป็นชื่อหลัก กับรายการชื่อในวงเล็บ
pub fn parts(s: &str) -> (String, Vec<String>) {
    let ch: Vec<char> = s.chars().collect();
    for (i, &c) in ch.iter().enumerate() {
        if c != '(' && c != '（' {
            continue;
        }
        let rest = &ch[i + 1..];
        let Some(close) = rest.iter().position(|&c| c == ')' || c == '）') else {
            continue;
        };
        if rest[close + 1..].iter().all(|c| c.is_whitespace()) {
            let main: String = ch[..i].iter().collect();
            let inner: String = rest[..close].iter().collect();
            let olds = inner
                .split(['、', ','])
                .map(str::trim)
                .filter(|x| !x.is_empty())
                .map(str::to_string)
                .collect();
            return (main.trim().to_string(), olds);
        }
    }
    (s.trim().to_string(), vec![])
}

/// ชื่อโรมันในวงเล็บที่ r18.dev ต่อท้าย แยกเป็นชื่อแยก (รุ่น 2 ขึ้นไป)
pub fn split_paren(ver: Ver, n: &str) -> Vec<String> {
    if ver == Ver::V1 {
        return vec![n.to_string()];
    }
    n.split(['(', ')', '（', '）'])
        .map(str::trim)
        .filter(|x| !x.is_empty())
        .map(str::to_string)
        .collect()
}

/// ชื่อหลักก่อนวงเล็บ
pub fn first_paren(ver: Ver, n: &str) -> String {
    split_paren(ver, n).into_iter().next().unwrap_or_default()
}

/// แปลงชื่อตามรุ่น · คืน (ชื่อ วิธี)
pub fn read_name(ver: Ver, kanji: &str, kana: &str, hints: &[String]) -> (String, String) {
    match ver {
        Ver::V1 => v1::read_name(kanji, kana, hints),
        Ver::V2 | Ver::V3 => v2::read_name(kanji, kana, hints),
    }
}

/// ชื่อเก่าที่ได้
#[derive(Clone, Debug)]
pub struct Old {
    pub kanji: String,
    pub romaji: String,
}

/// นักแสดงหนึ่งคนในเรื่องหนึ่งหลังแปลง
#[derive(Clone, Debug)]
pub struct Person {
    pub code: String,
    pub kanji: String,
    pub kana: String,
    pub romaji: String,
    pub how: String,
    pub split: bool,
    pub olds: Vec<Old>,
    pub written: Vec<(String, String)>,
    pub diff: Vec<String>,
    pub long_vowel: Vec<String>,
    pub agree: Vec<String>,
}

/// ผลแปลงทั้งคลัง
pub struct Converted {
    pub people: Vec<Person>,
    pub no_kana: Vec<String>,
    pub extras: usize,
}

type Others<'a> = Vec<(usize, &'a str, &'a [Actress])>;

/// คำใบ้ของนักแสดงหนึ่งคนในเรื่องหนึ่ง
#[derive(Default)]
struct Collected {
    hints: Vec<String>,
    /// ชื่อที่แต่ละเว็บเขียน เรียงตามลำดับที่เจอ
    written: Vec<(String, String)>,
    /// (เว็บ คนที่) ที่จับคู่แล้ว
    claimed: Vec<(usize, usize)>,
}

fn collect(
    ver: Ver,
    a: &Actress,
    k: &(String, Vec<String>),
    kana_main: &str,
    others: &Others<'_>,
) -> Collected {
    let mut c = Collected::default();
    let own = if a.kanji.is_empty() {
        &a.name
    } else {
        &a.kanji
    };
    let from_kana = loose_romaji(&hepburn_part(&no_space(kana_main)));
    for (si, site, acts) in others {
        for (ai, x) in acts.iter().enumerate() {
            let same = (!x.kanji.is_empty() && parts(&x.kanji).0 == k.0)
                || (!x.kanji.is_empty() && &x.kanji == own)
                || (ver >= Ver::V2 && !x.kanji.is_empty() && k.1.contains(&parts(&x.kanji).0))
                || (!x.romaji.is_empty()
                    && loose_romaji(&first_paren(ver, &x.romaji)) == from_kana);
            if !same {
                continue;
            }
            c.claimed.push((*si, ai));
            if !x.romaji.is_empty() {
                c.hints.extend(split_paren(ver, &x.romaji));
                set_written(&mut c.written, site, &x.romaji);
            }
            c.hints.extend(x.aliases.iter().cloned());
        }
    }
    c
}

/// เขียนทับค่าของเว็บเดิมโดยคงลำดับ แบบ object ของ JavaScript
fn set_written(w: &mut Vec<(String, String)>, site: &str, v: &str) {
    match w.iter_mut().find(|(s, _)| s == site) {
        Some(e) => v.clone_into(&mut e.1),
        None => w.push((site.to_string(), v.to_string())),
    }
}

/// ชื่อในวงเล็บที่ไม่มีคานะ หาชื่อโรมันสองคำจากคำใบ้ที่ชื่อต้นตรงกับคานะท้ายของคันจิ (รุ่น 2 ขึ้นไป)
fn old_from_hints(old_kanji: &str, hints: &[String], main: &str) -> String {
    let Some(tail) = super::common::kana_tail(old_kanji) else {
        return String::new();
    };
    let t = loose_romaji(&hepburn_part(&tail));
    let hit = hints.iter().find(|h| {
        let w = split_ws(h.trim());
        w.len() == 2 && w.iter().any(|x| loose_romaji(x) == t) && !same_name(h, main)
    });
    let Some(hit) = hit else { return String::new() };
    let w: Vec<String> = split_ws(hit.trim())
        .iter()
        .map(|x| super::common::cap_words(&x.to_lowercase()))
        .collect();
    if loose_romaji(&w[1]) == t {
        format!("{} {}", w[0], w[1])
    } else {
        format!("{} {}", w[1], w[0])
    }
}

/// แปลงทั้งคลังตามรุ่น · รุ่น 3 ส่งตาราง Javinizer มาด้วย
pub fn convert(lib: &Library, ver: Ver, jv: &v3::Javinizer) -> Converted {
    let codes = lib.codes();
    let source = |code: &str| {
        ["FANZA", "r18.dev"].into_iter().find(|s| {
            lib.read(code, s)
                .is_some_and(|a| a.iter().any(|x| !x.kana.is_empty()))
        })
    };
    let others_of = |code: &str, src: &str| -> Others<'_> {
        lib.sites
            .iter()
            .enumerate()
            .filter(|(_, (s, _))| s != src)
            .filter_map(|(i, (s, m))| m.get(code).map(|a| (i, s.as_str(), a.as_slice())))
            .collect()
    };
    // รุ่น 2 รวมคำใบ้ของคนเดียวกันจากทุกเรื่องก่อนแปลง
    let mut pool: HashMap<String, Vec<String>> = HashMap::new();
    if ver >= Ver::V2 {
        for code in &codes {
            let Some(src) = source(code) else { continue };
            let others = others_of(code, src);
            for a in lib.read(code, src).map_or(&[][..], Vec::as_slice) {
                let k = parts(if a.kanji.is_empty() {
                    &a.name
                } else {
                    &a.kanji
                });
                let kana = parts(&a.kana);
                let key = format!("{}|{}", k.0, kana.0);
                pool.entry(key)
                    .or_default()
                    .extend(collect(ver, a, &k, &kana.0, &others).hints);
            }
        }
    }
    let mut out = Converted {
        people: vec![],
        no_kana: vec![],
        extras: 0,
    };
    for code in &codes {
        let Some(src) = source(code) else {
            if SITES
                .iter()
                .any(|s| lib.read(code, s).is_some_and(|a| !a.is_empty()))
            {
                out.no_kana.push(code.clone());
            }
            continue;
        };
        let others = others_of(code, src);
        let mut claimed: HashSet<(usize, usize)> = HashSet::new();
        for a in lib.read(code, src).map_or(&[][..], Vec::as_slice) {
            let p = convert_one(ver, jv, code, a, &others, &pool, &mut claimed);
            out.people.push(p);
        }
        for (si, _, acts) in &others {
            out.extras += (0..acts.len())
                .filter(|ai| !claimed.contains(&(*si, *ai)))
                .count();
        }
    }
    if ver == Ver::V3 {
        v3::guess_surnames(&mut out.people, jv);
    }
    out
}

/// แปลงนักแสดงหนึ่งคนในเรื่องหนึ่ง
fn convert_one(
    ver: Ver,
    jv: &v3::Javinizer,
    code: &str,
    a: &Actress,
    others: &Others<'_>,
    pool: &HashMap<String, Vec<String>>,
    claimed: &mut HashSet<(usize, usize)>,
) -> Person {
    let k = parts(if a.kanji.is_empty() {
        &a.name
    } else {
        &a.kanji
    });
    let kana = parts(&a.kana);
    let Collected {
        mut hints,
        mut written,
        claimed: got,
    } = collect(ver, a, &k, &kana.0, others);
    claimed.extend(got);
    let jv_name = if ver == Ver::V3 {
        jv.name_of(&k.0, &kana.0)
    } else {
        String::new()
    };
    hints.extend(
        pool.get(&format!("{}|{}", k.0, kana.0))
            .into_iter()
            .flatten()
            .cloned(),
    );
    if !jv_name.is_empty() {
        hints.push(jv_name.clone());
    }
    let (romaji, how) = read_name(ver, &k.0, &kana.0, &hints);
    let olds: Vec<Old> =
        k.1.iter()
            .enumerate()
            .map(|(i, o)| {
                let ok = kana.1.get(i).cloned().unwrap_or_default();
                let romaji = if !ok.is_empty() {
                    read_name(ver, o, &ok, &hints).0
                } else if ver >= Ver::V2 {
                    old_from_hints(o, &hints, &romaji)
                } else {
                    String::new()
                };
                Old {
                    kanji: o.clone(),
                    romaji,
                }
            })
            .collect();
    second_pass(&romaji, &olds, others, &mut written, claimed);
    let has_ws = |s: &str| s.contains(char::is_whitespace);
    let is_old = |w: &str| {
        olds.iter()
            .any(|o| !o.romaji.is_empty() && same_name(&o.romaji, w))
    };
    let mut diff: Vec<String> = written
        .iter()
        .filter(|(_, w)| {
            let main = first_paren(ver, w);
            !same_name(&main, &romaji) || (!has_ws(w) && latin_name(&main).is_empty())
        })
        .map(|(s, w)| {
            let tag = if is_old(w) {
                " (ชื่อในวงเล็บ)"
            } else if has_ws(w) {
                ""
            } else {
                " (ติดกัน)"
            };
            format!("{s} เขียน {w}{tag}")
        })
        .collect();
    let flat = |s: &str| {
        let low = s.to_lowercase();
        let mut v = split_ws(&low);
        v.sort_unstable();
        v.join(" ")
    };
    let long_vowel = written
        .iter()
        .filter(|(_, w)| has_ws(w) && same_name(w, &romaji) && flat(w) != flat(&romaji))
        .map(|(s, w)| format!("{s} เขียน {w}"))
        .collect();
    let mut agree: Vec<String> = written
        .iter()
        .filter(|(_, w)| same_name(&first_paren(ver, w), &romaji))
        .map(|(s, _)| s.clone())
        .collect();
    if !jv_name.is_empty() && latin_name(&k.0).is_empty() {
        if same_name(&jv_name, &romaji) {
            agree.push("Javinizer".into());
        } else {
            diff.push(format!("Javinizer เขียน {jv_name}"));
        }
    }
    let split = !how.is_empty();
    Person {
        code: code.to_string(),
        kanji: k.0,
        kana: kana.0,
        romaji,
        how,
        split,
        olds,
        written,
        diff,
        long_vowel,
        agree,
    }
}

/// รอบสอง เทียบด้วยอักษรโรมันที่ได้ ชื่อในวงเล็บ หรือชื่อต้นตรงกัน จับเว็บที่ใส่อักษรโรมันในช่องคันจิ
fn second_pass(
    romaji: &str,
    olds: &[Old],
    others: &Others<'_>,
    written: &mut Vec<(String, String)>,
    claimed: &mut HashSet<(usize, usize)>,
) {
    let given = romaji.rsplit(' ').next().unwrap_or_default();
    let latin = |s: &str| s.chars().any(|c| c.is_ascii_alphabetic());
    for (si, site, acts) in others {
        for (ai, x) in acts.iter().enumerate() {
            let names = [&x.romaji, &x.kanji, &x.name]
                .into_iter()
                .chain(x.aliases.iter())
                .filter(|n| latin(n));
            let hit = names.into_iter().any(|n| {
                same_name(n, romaji)
                    || olds
                        .iter()
                        .any(|o| !o.romaji.is_empty() && same_name(n, &o.romaji))
                    || split_ws(n)
                        .last()
                        .is_some_and(|w| loose_romaji(w) == loose_romaji(given))
            });
            if !hit {
                continue;
            }
            claimed.insert((*si, ai));
            let has = written.iter().any(|(s, v)| s == site && !v.is_empty());
            if !has && (!x.romaji.is_empty() || latin(&x.kanji)) {
                let v = if x.romaji.is_empty() {
                    &x.kanji
                } else {
                    &x.romaji
                };
                set_written(written, site, v);
            }
        }
    }
}
