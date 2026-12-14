//! ประวัตินักแสดงจาก minnano-av.com (みんなのAV) วันเกิด ส่วนสูง สัดส่วน คัพ ชื่ออื่น
//! (BUGS ข้อ 584.94 พี่กันสั่ง "ทำเลย" หลังข้อ 584.80 ค้นว่าเว็บไหนมีข้อมูลรูปร่าง)
//! เว็บที่ดึงเรื่องอยู่ (DMM r18.dev JavLibrary JavDB JavBus หน้าเรื่อง) ไม่มีค่าพวกนี้ minnano-av เป็นฐานข้อมูลแบบวิกิของญี่ปุ่นที่มีครบ
//! เว็บกันบอตด้วย Cloudflare ดึงตรงด้วย curl โดนกันทุกครั้งแม้ส่งคุกกี้ของหน้าต่างเว็บไปด้วย (ลองจริง 14 ธ.ค. 2569)
//! จึงอ่านจากหน้าที่เปิดในหน้าต่างเว็บของโปรแกรมเท่านั้น ค้นด้วยชื่อ เว็บพาไปหน้าประวัติเองเมื่อเจอคนเดียว
//! อ่านแล้วยังไม่บันทึก ผู้ใช้อ่านและเลือกช่องในหน้าต่างตรวจก่อน (JavProfileReview.tsx) · ตัวเทียบชื่อช่วยเลือกนักแสดงที่ตรงไว้ให้
//! (BUGS ข้อ 584.128 ตัดตัวดึงตรงที่ยิงคำขอเปล่าออก แก้คำอธิบายนี้ให้ตรงความจริง)
//! เก็บที่ AppData/cache/javmeta/actress_profiles.json กุญแจเป็นชื่อที่ขอ (ชื่อบนการ์ดนักแสดง)
//! ห้ามใช้ unsafe / unwrap / expect

use std::collections::BTreeMap;
use std::path::PathBuf;

use serde::{Deserialize, Serialize};
use tauri::AppHandle;

use crate::app::actlog;

use super::fetch::cache_dir;
use super::fetch_html::strip_tags;
use super::jsonfile;

/// ประวัตินักแสดงหนึ่งคน · ค่าที่เว็บไม่มีเป็นค่าว่างหรือ 0
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct ActressProfile {
    /// ชื่อญี่ปุ่นบนหน้าเว็บ
    pub kanji: String,
    pub kana: String,
    pub roman: String,
    /// ชื่ออื่นทุกชื่อ แบบ ชื่อญี่ปุ่น (ชื่อโรมัน)
    pub aliases: Vec<String>,
    /// วันเกิด ปปปป-ดด-วว
    pub birth: String,
    pub height: u32,
    pub bust: u32,
    pub waist: u32,
    pub hip: u32,
    pub cup: String,
    pub blood: String,
    pub hometown: String,
    pub agency: String,
    /// ช่วงที่เล่น เช่น 2014年 -
    pub active: String,
    /// เรื่องเดบิวต์ เช่น 新世 風間萌衣（2014年06月 13日）
    pub debut: String,
    /// แท็กประจำตัวบนเว็บ เช่น 美人 着エロ
    pub tags: Vec<String>,
    /// ลิงก์รูปโปรไฟล์บนหน้าเว็บ
    pub photo: String,
    pub url: String,
    /// วันที่ดึง ปปปป-ดด-วว
    pub at: String,
    /// ชื่อเล่น 愛称 (BUGS ข้อ 584.185 พี่กัน "เอามาก่อน")
    pub nicknames: Vec<String>,
    /// ชื่ออื่นพร้อมป้ายว่าใช้ที่ไหน เช่น ひかり ป้าย FC2動画 (พี่กัน "อันนี้เอา")
    pub alias_notes: Vec<AliasNote>,
    /// ช่วงที่เล่นทุกช่วง 2015-2018 2019- (เดิมเก็บช่วงเดียวใน active)
    pub periods: Vec<String>,
    /// วันเดบิวต์ ปปปป-ดด-วว จากวงเล็บท้ายชื่อเรื่องเดบิวต์
    pub debut_date: String,
    /// ราศีตามที่เว็บเขียน เช่น やぎ座
    pub zodiac: String,
}

/// ชื่ออื่นหนึ่งชื่อ · note ป้ายในวงเล็บท้ายชื่อ เช่น 着エロ 東京熱 FC2動画
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct AliasNote {
    pub name: String,
    pub kana: String,
    pub roman: String,
    pub note: String,
}

/// ป้ายในวงเล็บท้ายสุดของชื่อ 上城玲花(着エロ) ได้ 着エロ · ไม่มีวงเล็บท้ายได้ค่าว่าง
fn label_of(s: &str) -> String {
    let s = s.trim();
    if !(s.ends_with(')') || s.ends_with('）')) {
        return String::new();
    }
    let Some(open) = s.rfind(['(', '（']) else { return String::new() };
    s[open..].trim_start_matches(['(', '（']).trim_end_matches([')', '）']).trim().to_string()
}

/// ช่วงที่เล่นทุกช่วง · 2026年 - · 2020年- 2026年 · 2015年〜2018年、2019年〜 · 2009年 - 2012年 2014年‐2019年 (BUGS ข้อ 584.185)
pub(crate) fn parse_periods(s: &str) -> Vec<String> {
    let mut out = vec![];
    let (mut start, mut dash) = (None::<u32>, false);
    let mut num = String::new();
    let flush_num = |num: &mut String, start: &mut Option<u32>, dash: &mut bool, out: &mut Vec<String>| {
        // ปีคือเลขสี่หลัก เลขอื่น (วัน เดือน) ข้าม
        if let Some(y) = (num.len() == 4).then(|| num.parse::<u32>().ok()).flatten() {
            match *start {
                Some(a) if *dash => {
                    out.push(format!("{a}-{y}"));
                    *start = None;
                    *dash = false;
                }
                Some(a) => {
                    out.push(a.to_string());
                    *start = Some(y);
                }
                None => *start = Some(y),
            }
        }
        num.clear();
    };
    for c in s.chars() {
        if c.is_ascii_digit() {
            num.push(c);
            continue;
        }
        flush_num(&mut num, &mut start, &mut dash, &mut out);
        if matches!(c, '-' | '〜' | '~' | '‐' | '－' | '–' | '—' | '～') && start.is_some() {
            dash = true;
        }
    }
    flush_num(&mut num, &mut start, &mut dash, &mut out);
    if let Some(a) = start {
        out.push(if dash { format!("{a}-") } else { a.to_string() });
    }
    out
}

/// กรุ๊ปเลือด O型 AB型 เป็น O AB · ตัวเต็มความกว้างเป็นตัวปกติ
pub(crate) fn blood_of(s: &str) -> String {
    s.trim().trim_end_matches('型').trim().chars().map(|c| match c { 'Ａ' => 'A', 'Ｂ' => 'B', 'Ｏ' => 'O', x => x }).collect()
}

/// ราศีท้ายแถววันเกิด 2005年01月12日 （現在 21歳）やぎ座 ได้ やぎ座
fn zodiac_of(s: &str) -> String {
    let tail = s.rsplit(['）', ')']).next().unwrap_or("").trim();
    if tail.ends_with('座') && tail.chars().count() <= 6 { tail.to_string() } else { String::new() }
}

fn file_of(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(cache_dir(app)?.join("actress_profiles.json"))
}

/// ข้อความในช่อง p ถัดจากป้าย <span>ป้าย</span> ทุกช่องที่ป้ายตรง เรียงตามที่เจอ
fn fields<'a>(html: &'a str, label: &str) -> Vec<String> {
    let pat = format!(">{label}</span>");
    let mut out = vec![];
    let mut rest: &'a str = html;
    while let Some(i) = rest.find(&pat) {
        rest = &rest[i + pat.len()..];
        // ค่าต้องอยู่ในช่องเดียวกับป้าย (ก่อน </td>) แถวที่ใช้แท็กอื่นไม่ไปหยิบค่าของแถวถัดไป (BUGS ข้อ 584.128 ข้อ 3 · สกิล rust-guardrails 8.5 ②)
        let cell_end = rest.find("</td>").unwrap_or(rest.len());
        let Some(ps) = rest.find("<p").filter(|&ps| ps < cell_end) else {
            continue;
        };
        let after = &rest[ps..];
        let Some(gt) = after.find('>') else { break };
        let Some(pe) = after.find("</p>") else { break };
        if gt < pe {
            out.push(strip_tags(&after[gt + 1..pe]));
        }
    }
    out
}

fn field(html: &str, label: &str) -> String {
    fields(html, label).into_iter().next().unwrap_or_default()
}

fn digits(s: &str) -> u32 {
    let d: String = s
        .chars()
        .skip_while(|c| !c.is_ascii_digit())
        .take_while(char::is_ascii_digit)
        .collect();
    d.parse().unwrap_or(0)
}

/// T160 / B84(Eカップ) / W58 / H90 / S
pub(crate) fn parse_size(s: &str, p: &mut ActressProfile) {
    for part in s.split('/').map(str::trim) {
        let mut ch = part.chars();
        match ch.next() {
            Some('T') => p.height = digits(part),
            Some('B') => {
                p.bust = digits(part);
                if let Some(i) = part.find("カップ") {
                    let head = &part[..i];
                    p.cup = head
                        .chars()
                        .rev()
                        .take_while(|c| c.is_ascii_alphabetic())
                        .collect::<String>()
                        .chars()
                        .rev()
                        .collect();
                }
            }
            Some('W') => p.waist = digits(part),
            Some('H') => p.hip = digits(part),
            _ => {}
        }
    }
}

/// 1993年07月07日 （現在 33歳）かに座 เป็น 1993-07-07 · ไม่มีปีครบก็ว่าง
pub(crate) fn parse_birth(s: &str) -> String {
    let nums: Vec<u32> = s
        .split(|c: char| !c.is_ascii_digit())
        .filter(|x| !x.is_empty())
        .filter_map(|x| x.parse().ok())
        .collect();
    match nums.as_slice() {
        [y, m, d, ..]
            if *y > 1900 && (1..=12).contains(m) && (1..=31).contains(d) && s.contains('年') =>
        {
            format!("{y:04}-{m:02}-{d:02}")
        }
        _ => String::new(),
    }
}

/// ชื่อญี่ปุ่น （かな / Roman）
fn split_name(s: &str) -> (String, String, String) {
    let s = s.trim();
    // วงเล็บของตัวอ่านคือวงเล็บท้ายสุดที่มี / ข้างใน · วงเล็บป้ายค่ายข้างหน้า 白石芽依(着エロ) (しらいしめい / Shiraishi Mei) ไม่นับ
    // ไม่มีวงเล็บที่มี / ใช้วงเล็บแรกแบบเดิม (BUGS ข้อ 584.128 ข้อ 4)
    let opens: Vec<usize> = s
        .char_indices()
        .filter(|(_, c)| *c == '（' || *c == '(')
        .map(|(i, _)| i)
        .collect();
    let pick = opens
        .iter()
        .rev()
        .copied()
        .find(|&i| s[i..].contains('/'))
        .or_else(|| opens.first().copied());
    let (head, tail) = match pick {
        Some(i) => (&s[..i], &s[i..]),
        None => (s, ""),
    };
    let inner = tail
        .trim_start_matches(['（', '('])
        .trim_end_matches(['）', ')']);
    let (kana, roman) = match inner.split_once('/') {
        Some((k, r)) => (k.trim().to_string(), r.trim().to_string()),
        None => (inner.trim().to_string(), String::new()),
    };
    (head.trim().to_string(), kana, roman)
}

/// ตัดวงเล็บท้ายชื่อ (ค่ายหรือประเภทงาน) ทั้งวงเล็บเต็มกว้างและครึ่งกว้าง
pub(crate) fn strip_label(s: &str) -> String {
    let mut t = s.trim().to_string();
    while let Some(open) = t.rfind(['(', '（']) {
        if !(t.ends_with(')') || t.ends_with('）')) || open == 0 {
            break;
        }
        t = t[..open].trim_end().to_string();
    }
    t
}

/// แท็กในช่อง <span>タグ</span><div class="tagarea"><a>..</a></div>
fn tags_of(html: &str) -> Vec<String> {
    let Some(i) = html.find(">タグ</span>") else {
        return vec![];
    };
    let rest = &html[i..];
    let Some(a) = rest.find("tagarea") else {
        return vec![];
    };
    let area = &rest[a..];
    let end = area.find("</div>").unwrap_or(area.len());
    area[..end]
        .split("<a")
        .skip(1)
        // ตัดจบที่ </a> ตัวคั่นหลังแท็กไม่ติดหางมา (Gemini เสนอ BUGS ข้อ 584.208)
        .filter_map(|x| x.find('>').map(|g| strip_tags(x[g + 1..].split("</a>").next().unwrap_or(""))))
        .filter(|x| !x.is_empty())
        .collect()
}

/// แกะหน้าประวัติ · หน้าไม่ใช่หน้าประวัติคืน None
pub(crate) fn parse_profile(html: &str) -> Option<ActressProfile> {
    if !html.contains("生年月日") && !html.contains("サイズ") {
        return None;
    }
    let h2 = html.find("<h2").and_then(|i| {
        let a = &html[i..];
        let gt = a.find('>')?;
        let end = a.find("</h2>")?;
        (gt < end).then(|| strip_tags(&a[gt + 1..end]))
    })?;
    let (kanji, kana, roman) = split_name(&h2);
    let mut p = ActressProfile {
        kanji,
        kana,
        roman,
        ..Default::default()
    };
    for a in fields(html, "別名") {
        let (raw, kana, r) = split_name(&a);
        // ตัดวงเล็บค่ายท้ายชื่อ 木下ゆり(ラグジュＴＶ) เหลือ 木下ゆり เทียบกับชื่อจากเว็บอื่นได้ (Gemini เสนอ BUGS ข้อ 584.104)
        let k = strip_label(&raw);
        // แถวขยะ เว็บใส่ชื่อเรื่องหนังทั้งเรื่องเป็นชื่ออื่น ไม่มีตัวอ่าน ยาวเกินชื่อคน ตัดทิ้ง (碧しの BUGS ข้อ 584.185)
        if k.is_empty() || (kana.is_empty() && r.is_empty() && k.chars().count() > 12) {
            continue;
        }
        let note = AliasNote { name: k.clone(), kana, roman: r.clone(), note: label_of(&raw) };
        if !p.alias_notes.contains(&note) {
            p.alias_notes.push(note);
        }
        let line = if r.is_empty() { k } else { format!("{k} ({r})") };
        if !p.aliases.contains(&line) {
            p.aliases.push(line);
        }
    }
    p.nicknames = field(html, "愛称")
        .split(['、', ',', '，', '/', '／'])
        .map(|x| x.trim().to_string())
        .filter(|x| !x.is_empty())
        .collect();
    let born = field(html, "生年月日");
    p.birth = parse_birth(&born);
    p.zodiac = zodiac_of(&born);
    parse_size(&field(html, "サイズ"), &mut p);
    // เว็บเขียน O型 ตัดตัว 型 (แปลว่ากรุ๊ป) เหลือ O (BUGS ข้อ 584.202)
    p.blood = blood_of(&field(html, "血液型"));
    p.hometown = field(html, "出身地");
    p.agency = field(html, "所属事務所");
    p.active = field(html, "AV出演期間");
    p.periods = parse_periods(&p.active);
    p.debut = field(html, "デビュー作品");
    // วันเดบิวต์ในวงเล็บเต็มกว้างท้ายชื่อเรื่อง （2026年08月 04日）
    p.debut_date = p.debut.rsplit_once('（').map(|(_, d)| parse_birth(d)).unwrap_or_default();
    p.tags = tags_of(html);
    Some(p)
}

fn norm(s: &str) -> String {
    let n: String = s.chars()
        .filter(|c| !c.is_whitespace() && *c != '・')
        .flat_map(char::to_lowercase)
        .collect();
    // เทียบเสียงหลวม Satou กับ Sato · Satō กับ Sato · Homma กับ Honma · ชื่อญี่ปุ่นได้ตัวพิมพ์เล็กเหมือนเดิม (Gemini เสนอ BUGS ข้อ 584.208)
    super::names_split::loose(&n)
}

/// หน้าที่ได้เป็นคนที่ขอไหม · ชื่อโรมันกลับลำดับได้ (Kurose Mei กับ Mei Kurose)
pub(crate) fn same_person(p: &ActressProfile, want: &str) -> bool {
    let w = norm(want);
    if w.is_empty() {
        return false;
    }
    let rev = |s: &str| s.split_whitespace().rev().collect::<Vec<_>>().join(" ");
    let mut names = vec![p.kanji.clone(), p.roman.clone(), rev(&p.roman)];
    // ชื่ออื่นเก็บแบบ ชื่อญี่ปุ่น (ชื่อโรมัน) ตัวแยกชื่อแบบหัวหน้าเว็บอ่านวงเล็บนี้เป็นตัวอ่าน จึงแยกเอง
    for a in &p.aliases {
        let (k, r) = match a.rsplit_once(" (") {
            Some((k, r)) => (
                k.trim().to_string(),
                r.trim_end_matches(')').trim().to_string(),
            ),
            None => (a.trim().to_string(), String::new()),
        };
        names.push(k);
        names.push(r.clone());
        names.push(rev(&r));
    }
    names.iter().any(|n| !n.is_empty() && norm(n) == w)
}

/// ประวัติที่ดึงไว้แล้วของทุกคน กุญแจเป็นชื่อบนการ์ดนักแสดง
#[tauri::command]
pub fn jav_actress_profiles(app: AppHandle) -> Result<BTreeMap<String, ActressProfile>, String> {
    Ok(jsonfile::read_or_default(&file_of(&app)?))
}

/// สคริปต์อ่านตารางประวัติจากแท็บที่เปิดหน้า minnano-av อยู่ ส่งหัวชื่อกับตารางกลับทางชื่อหน้าเว็บ
const PROFILE_JS: &str = r#"(() => { try {
  const t = [...document.querySelectorAll('table')].find((x) => x.textContent.includes('生年月日') || x.textContent.includes('サイズ'));
  const prev = document.title;
  // ไม่เก็บคะแนนโหวตของเว็บ (BUGS ข้อ 584.107 พี่กัน "ไม่เอาคะแนนนะ")
  const fz = [...document.querySelectorAll('a')].find((a) => (a.textContent || '').includes('FANZAページ'));
  let photo = '';
  for (let n = fz; n && !photo && n !== document.body; n = n.parentElement) { const im = n.querySelector('img'); if (im && im.naturalWidth >= 100) photo = im.src; }
  // ไม่มีปุ่ม FANZA หารูปนักแสดงของเว็บเอง เฉพาะรูปจาก minnano-av ไม่หยิบรูปโฆษณา (Gemini เสนอ BUGS ข้อ 584.208)
  if (!photo) { const im = [...document.images].find((x) => /minnano-av\.com\/.*actress/i.test(x.src) && x.naturalWidth >= 100); if (im) photo = im.src; }
  document.title = '__MK_JAV__:' + JSON.stringify({ html: t ? t.outerHTML : '', url: location.href, photo });
  setTimeout(() => { try { if (!prev.startsWith('__MK_JAV')) document.title = prev; } catch (_) {} }, 1500);
} catch (e) { document.title = '__MK_JAV__:{"html":"","url":""}'; } })();"#;

#[derive(Deserialize, Default)]
#[serde(default)]
struct WebPage {
    html: String,
    url: String,
    photo: String,
}

/// อ่านประวัติจากหน้า minnano-av ที่เปิดอยู่ในแท็บที่เลือกของหน้าต่างเว็บ ยังไม่บันทึก · ตัวดึงที่ใช้ curl โดน Cloudflare กันแม้มีคุกกี้ ทางนี้อ่านจากหน้าที่ผ่านด่านแล้วตรง ๆ
/// ผลขึ้นหน้าต่างให้ผู้ใช้อ่านและเลือกช่องก่อน แล้วค่อยบันทึกด้วย jav_actress_profile_save (BUGS ข้อ 584.122 584.123 พี่กัน "พอกดอ่านเเล้ว ข้อมูลจะขึ้นเป็น popup ให้เราอ่านเเละเลือกก่อน")
#[tauri::command]
pub async fn jav_actress_profile_read(app: AppHandle) -> Result<ActressProfile, String> {
    let raw = super::webview::eval_for_title(&app, PROFILE_JS).await?;
    let page: WebPage =
        serde_json::from_str(&raw).map_err(|e| format!("แปลงข้อมูลจากหน้าเว็บไม่ได้ {e}"))?;
    if !page.url.contains("minnano-av.com") {
        return Err("แท็บที่เลือกในหน้าต่างเว็บไม่ใช่หน้า minnano-av".into());
    }
    let mut p = parse_profile(&page.html)
        .ok_or_else(|| "หน้าที่เปิดอยู่ไม่ใช่หน้าประวัตินักแสดง ค้นแล้วเจอหลายคน กดเลือกคนที่ใช่ก่อน".to_string())?;
    p.url = page.url;
    p.photo = page.photo;
    p.at = super::fetch::today_ymd();
    Ok(p)
}

/// หน้านี้เป็นคนที่ชื่อใดชื่อหนึ่งตรงไหม ใช้ให้หน้าต่างเลือกนักแสดงที่ตรงไว้ก่อน
#[tauri::command]
pub fn jav_actress_profile_match(profile: ActressProfile, names: Vec<String>) -> Vec<String> {
    names
        .into_iter()
        .filter(|n| same_person(&profile, n))
        .collect()
}

/// บันทึกประวัติที่ผู้ใช้เลือกช่องแล้ว ทับของเดิมของคนนี้
#[tauri::command]
pub fn jav_actress_profile_save(
    app: AppHandle,
    name: String,
    profile: ActressProfile,
) -> Result<(), String> {
    let key = name.trim().to_string();
    if key.is_empty() {
        return Err("ยังไม่ได้เลือกนักแสดง".into());
    }
    jsonfile::update(
        &file_of(&app)?,
        |m: &mut BTreeMap<String, ActressProfile>| {
            m.insert(key, profile);
        },
    )?;
    actlog::note("บันทึกประวัตินักแสดง", &name);
    Ok(())
}

#[cfg(test)]
#[path = "actress_profile_tests.rs"]
mod tests;
