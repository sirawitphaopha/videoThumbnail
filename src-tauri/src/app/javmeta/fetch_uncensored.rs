//! ตัวอ่านหน้าเว็บหนังไม่เซ็นเซอร์ที่ตัวแกะรหัสรู้จักแต่ยังไม่มีแหล่งดึง (BUGS ข้อ 471.3 พี่กันสั่ง "งั้นทำมาก่อน ค่อยเทสบนคอม")
//! FC2 (FC2-PPV-1234567) · Caribbeancom (010123-001 ขีดกลาง) · ค่ายตระกูล 1Pondo ที่ใช้ JSON ชุดเดียวกัน (010123_001 ขีดล่าง)
//! Tokyo-Hot (n1000 k0456) · โครงหน้าเว็บดูจากหน้าจริง 12 ธ.ค. 2569 · ห้ามใช้ unsafe / unwrap / expect

use serde_json::Value;

use super::fetch_html::{attr_value, between, clean_text, strip_tags};
use super::fetch_json::jstr;
use super::fields::{minutes_of, rating10};
use super::{Actress, JavMeta};

/// ความยาวจากข้อความ นาที:วินาที หรือ ชั่วโมง:นาที:วินาที (FC2 เขียน 47:41 แปลว่า 47 นาที ไม่ใช่ 47 ชั่วโมง)
pub fn minutes_mmss(text: &str) -> String {
    // ทุกส่วนต้องเป็นตัวเลข 1:xx:30 เดิมทิ้งส่วนที่พังแล้วอ่านเป็น 2 นาที · กันค่าล้น (Gemini ชี้ BUGS ข้อ 531)
    let parts: Option<Vec<u32>> = text
        .trim()
        .split(':')
        .map(|p| p.trim().parse().ok())
        .collect();
    let Some(parts) = parts.filter(|p| p.len() >= 2) else {
        return minutes_of(text);
    };
    let m = match parts.as_slice() {
        [h, m, _] => h.saturating_mul(60).saturating_add(*m),
        [m, s] => m + u32::from(*s >= 30),
        _ => return minutes_of(text),
    };
    if m == 0 || m > 1440 {
        String::new()
    } else {
        m.to_string()
    }
}

/// วันออกจากรหัสแบบวันที่ MMDDYY (Caribbeancom 010123-001 คือ 2023-01-01) · เดือนหรือวันเพี้ยนคืนว่าง
pub fn date_of_mmddyy(code: &str) -> String {
    let d: Vec<u32> = code
        .chars()
        .take(6)
        .map(|c| c.to_digit(10).unwrap_or(99))
        .collect();
    if d.len() != 6 || d.contains(&99) {
        return String::new();
    }
    let (mm, dd, yy) = (d[0] * 10 + d[1], d[2] * 10 + d[3], d[4] * 10 + d[5]);
    if !(1..=12).contains(&mm) || !(1..=31).contains(&dd) {
        return String::new();
    }
    // ค่ายพวกนี้เริ่มราวปี 2000 ปีสองหลักเกิน 90 ถือว่าเป็น 19xx
    let year = if yy > 90 { 1900 + yy } else { 2000 + yy };
    format!("{year}-{mm:02}-{dd:02}")
}

fn actress(name: String, romaji: String) -> Actress {
    let (kanji, romaji) = if name.is_ascii() {
        (String::new(), name.clone())
    } else {
        (name.clone(), romaji)
    };
    Actress {
        name,
        romaji,
        kanji,
        ..Default::default()
    }
}

/// ข้อความในแท็ก `<a>` ทุกตัวในก้อนนี้ ตัดซ้ำ
fn anchor_texts(block: &str) -> Vec<String> {
    let mut out: Vec<String> = vec![];
    for part in block.split("<a ").skip(1) {
        let Some(gt) = part.find('>') else { continue };
        let inner = &part[gt + 1..];
        let t = strip_tags(inner.split("</a>").next().unwrap_or(""));
        if !t.is_empty() && !out.contains(&t) {
            out.push(t);
        }
    }
    out
}

// ---------------------------------------------------------------- FC2

/// เลขเรื่องของ FC2 คือตัวเลขหลังขีดสุดท้าย (ห้ามเก็บเลขทุกตัว เลข 2 ใน FC2 จะติดมาด้วย ลองแล้วได้ 24700001)
/// เลขเรื่องของ FC2 คือตัวเลขชุดสุดท้าย · เดิมตัดตามขีด FC2PPV 4700001 ไม่มีขีด ได้ 24700001 (เลข 2 จาก FC2 ติดมา · Gemini ชี้ BUGS ข้อ 531)
pub fn fc2_number(code: &str) -> String {
    code.rsplit(|c: char| !c.is_ascii_digit())
        .find(|s| !s.is_empty())
        .unwrap_or("")
        .to_string()
}

/// หน้าเรื่องของ FC2 Contents Market · ชื่อเรื่องอ่านจาก twitter:title เพราะใน h3 มีตัวอักษรซ่อนกันคนดึง (span zoom 0.01)
pub fn parse_fc2(html: &str, movie_id: &str, code: &str) -> Result<JavMeta, String> {
    let num = fc2_number(code);
    let meta = |prop: &str| -> String {
        for key in [format!("name=\"{prop}\""), format!("property=\"{prop}\"")] {
            if let Some(i) = html.find(&key) {
                let tag_end = html[i..].find('>').map_or(html.len(), |j| i + j);
                let start = html[..i].rfind('<').unwrap_or(i);
                if let Some(v) = attr_value(&html[start..tag_end], "content") {
                    return v;
                }
            }
        }
        String::new()
    };
    let strip_code = |s: String| -> String {
        let p = format!("FC2-PPV-{num}");
        s.strip_prefix(&p)
            .map(|x| x.trim().to_string())
            .unwrap_or(s)
    };
    // FC2 แปลงรหัสชื่อเรื่องซ้ำสองชั้น &amp;amp; ถอดรอบเดียวเหลือ &amp; ค้างในชื่อ (BUGS ข้อ 1037.3)
    let raw_title = clean_text(&meta("twitter:title"));
    // หลังเลขต้องไม่ใช่ตัวเลข 123456 ไม่ตรงกับหน้าของ 1234567 (Gemini ชี้ BUGS ข้อ 531)
    let tag = format!("FC2-PPV-{num}");
    let exact = raw_title
        .match_indices(&tag)
        .any(|(i, _)| !raw_title[i + tag.len()..].starts_with(|c: char| c.is_ascii_digit()));
    if num.is_empty() || !exact {
        return Err(format!("FC2 ไม่มีเรื่อง FC2-PPV-{num} (ถูกลบหรือหน้าเว็บเปลี่ยน)"));
    }
    let title = strip_code(raw_title);
    let plot = strip_code(clean_text(&meta("twitter:description")));
    let cover = meta("og:image");
    let release = between(html, "販売日 : ", "<")
        .map(|d| d.trim().replace('/', "-"))
        .unwrap_or_default();
    let runtime = between(html, "items_article_MainitemThumb", "</div>")
        .and_then(|b| between(b, "class=\"items_article_info\">", "<"))
        .map(minutes_mmss)
        .unwrap_or_default();
    let tags = between(html, "items_article_TagArea", "</section>")
        .map(|b| {
            b.split("data-tag=\"")
                .skip(1)
                .filter_map(|x| x.split('"').next())
                .map(clean_text)
                .filter(|t| !t.is_empty())
                .collect::<Vec<_>>()
        })
        .unwrap_or_default();
    let seller = between(html, "data-article-seller-name>", "<")
        .map(clean_text)
        .unwrap_or_default();
    Ok(JavMeta {
        movie_id: movie_id.into(),
        code: format!("FC2-PPV-{num}"),
        title_orig: title,
        release_date: release,
        studio: seller,
        label: "FC2".into(),
        tags,
        cover_url: if cover.starts_with("//") {
            format!("https:{cover}")
        } else {
            cover
        },
        plot,
        runtime,
        source: "FC2".into(),
        ..Default::default()
    })
}

// ---------------------------------------------------------------- Caribbeancom

/// หน้าเรื่องภาษาญี่ปุ่นของ Caribbeancom (ถอดรหัส EUC-JP เป็นข้อความก่อนส่งมา) · วันออกคิดจากรหัส · ปกใหญ่อยู่ images/l_l.jpg
pub fn parse_carib(html: &str, movie_id: &str, code: &str) -> Result<JavMeta, String> {
    let info = between(html, "class=\"movie-info", "class=\"movie-extra")
        .or_else(|| between(html, "class=\"movie-info", "</ul>"));
    let Some(info) = info else {
        return Err(format!("Caribbeancom ไม่มีเรื่อง {code}"));
    };
    // เช็กจากตัวแปร movie_id ของหน้าหรือลิงก์ moviepages ของเรื่องนั้น · เดิมเจอรหัสที่ไหนก็ได้ รวมแถบเรื่องแนะนำ (Gemini ชี้ BUGS ข้อ 531)
    if !html.contains(&format!("'movie_id' : '{code}'"))
        && !html.contains(&format!("moviepages/{code}/"))
    {
        return Err(format!("Caribbeancom พาไปหน้าอื่น ไม่ใช่ {code}"));
    }
    let title = between(info, "itemprop=\"name\">", "</h1>")
        .map(strip_tags)
        .unwrap_or_default();
    let plot = between(info, "itemprop=\"description\">", "</p>")
        .map(strip_tags)
        .unwrap_or_default();
    let mut actresses = vec![];
    for part in info.split("itemprop=\"actor\"").skip(1) {
        if let Some(n) = between(part, "<span itemprop=\"name\">", "</span>").map(strip_tags)
            && !n.is_empty()
        {
            actresses.push(actress(n, String::new()));
        }
    }
    // ช่องต่าง ๆ อยู่ใน li ที่มี spec-title นำหน้า
    let spec = |name: &str| -> Option<&str> {
        let i = info.find(&format!("spec-title\">{name}"))?;
        let rest = &info[i..];
        Some(&rest[..rest.find("</li>").unwrap_or(rest.len())])
    };
    let runtime = spec("再生時間")
        .and_then(|b| between(b, "itemprop=\"duration\"", "</span>"))
        .and_then(|b| b.split('>').nth(1))
        .map(minutes_mmss)
        .unwrap_or_default();
    let series = spec("シリーズ")
        .map(anchor_texts)
        .and_then(|v| v.into_iter().next())
        .unwrap_or_default();
    let tags = spec("タグ").map(anchor_texts).unwrap_or_default();
    let stars = spec("ユーザー評価").map_or(0, |b| b.matches('★').count());
    if title.is_empty() {
        return Err(format!("Caribbeancom ไม่มีชื่อเรื่องของ {code}"));
    }
    Ok(JavMeta {
        movie_id: movie_id.into(),
        code: code.into(),
        title_orig: title,
        release_date: date_of_mmddyy(code),
        studio: "Caribbeancom".into(),
        series,
        actresses,
        tags,
        cover_url: format!("https://www.caribbeancom.com/moviepages/{code}/images/l_l.jpg"),
        plot,
        runtime,
        rating: if stars > 0 {
            rating10(&stars.to_string(), 5.0)
        } else {
            String::new()
        },
        source: "Caribbeancom".into(),
        ..Default::default()
    })
}

/// เติมชื่อเรื่องอังกฤษกับชื่อโรมันของนักแสดงจากหน้าอังกฤษ · ไม่ใช่หน้าของเรื่องนี้ไม่แตะ
/// ชื่อเรื่องบางเรื่องมีเครื่องหมายญี่ปุ่นที่เว็บแปลงเสีย ตัดทิ้ง
pub fn carib_english(m: &mut JavMeta, html: &str) {
    if !html.contains(&format!("\"movie_id\":\"{}\"", m.code)) {
        return;
    }
    let Some(info) = between(html, "class=\"movie-info", "class=\"movie-download")
        .or_else(|| between(html, "class=\"movie-info", "</ul>"))
    else {
        return;
    };
    m.title_en = between(info, "itemprop=\"name\">", "</h1>")
        .map(|t| strip_tags(&t.replace([char::REPLACEMENT_CHARACTER], " ")))
        .map(|t| t.split_whitespace().collect::<Vec<_>>().join(" "))
        .unwrap_or_default();
    let names: Vec<String> = info
        .split("itemprop=\"actor\"")
        .skip(1)
        .filter_map(|p| between(p, "<span itemprop=\"name\">", "</span>"))
        .map(strip_tags)
        .collect();
    // จำนวนคนไม่เท่ากัน จับคู่ผิดคนได้ ไม่เติม
    if names.len() == m.actresses.len() {
        for (a, n) in m.actresses.iter_mut().zip(names) {
            if a.romaji.is_empty() && n.is_ascii() {
                a.romaji = n;
            }
        }
    }
}

// ---------------------------------------------------------------- 1Pondo 10musume pacopacomama Caribbeancom Premium

/// ค่ายตระกูล D2Pass ที่ตอบ JSON ชุดเดียวกัน /dyn/phpauto/movie_details/movie_id/<รหัส>.json (ชื่อเว็บ, โดเมน)
pub const D2PASS: [(&str, &str); 4] = [
    ("1Pondo", "www.1pondo.tv"),
    ("10musume", "www.10musume.com"),
    ("pacopacomama", "www.pacopacomama.com"),
    ("CaribbeancomPR", "www.caribbeancompr.com"),
];

pub fn parse_d2pass_json(
    text: &str,
    movie_id: &str,
    code: &str,
    site: &str,
) -> Result<JavMeta, String> {
    let v: Value = serde_json::from_str(text).map_err(|e| format!("{site} ตอบข้อมูลที่อ่านไม่ได้ {e}"))?;
    let id = jstr(&v, "MovieID");
    if id.is_empty() || !id.eq_ignore_ascii_case(code) {
        return Err(format!("{site} ไม่มีเรื่อง {code}"));
    }
    let list = |k: &str| -> Vec<String> {
        v.get(k)
            .and_then(Value::as_array)
            .map(|a| {
                a.iter()
                    .filter_map(Value::as_str)
                    .map(clean_text)
                    .filter(|s| !s.is_empty())
                    .collect()
            })
            .unwrap_or_default()
    };
    let ja = list("ActressesJa");
    let en = list("ActressesEn");
    let mut actresses: Vec<Actress> = ja
        .iter()
        .enumerate()
        .map(|(i, n)| actress(n.clone(), en.get(i).cloned().unwrap_or_default()))
        .collect();
    // ไม่มีชื่อญี่ปุ่น ใช้ชื่ออังกฤษ · ตกไปใช้ Actor หลายคนคั่นจุลภาคแยกเป็นรายคน (Gemini ชี้ BUGS ข้อ 531)
    if actresses.is_empty() {
        actresses = en.iter().map(|n| actress(n.clone(), n.clone())).collect();
    }
    if actresses.is_empty() {
        actresses = jstr(&v, "Actor")
            .split([',', '、', '，'])
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(|s| actress(s.to_string(), String::new()))
            .collect();
    }
    let secs = v.get("Duration").and_then(Value::as_u64).unwrap_or(0);
    let rating = v
        .get("AvgRating")
        .and_then(Value::as_f64)
        .map(|r| rating10(&format!("{r}"), 5.0))
        .unwrap_or_default();
    // ป้ายคุณภาพไฟล์กับบริการ (1080p 60fps VIP สตรีม) ไม่ใช่แนวของเรื่อง
    let tags: Vec<String> = list("UCNAME")
        .into_iter()
        .filter(|t| {
            !matches!(
                t.as_str(),
                "VIP"
                    | "ストリーミング対応"
                    | "1080p"
                    | "60fps"
                    | "4K"
                    | "720p"
                    | "Blu-ray画質"
                    | "スーパーVIP"
            )
        })
        .collect();
    Ok(JavMeta {
        movie_id: movie_id.into(),
        code: code.into(),
        title_orig: jstr(&v, "Title"),
        title_en: jstr(&v, "TitleEn"),
        release_date: jstr(&v, "Release"),
        studio: site.into(),
        series: jstr(&v, "Series"),
        actresses,
        tags,
        cover_url: jstr(&v, "ThumbHigh"),
        plot: clean_text(&jstr(&v, "Desc")),
        runtime: if secs >= 60 {
            (secs / 60).to_string()
        } else {
            String::new()
        },
        rating,
        source: site.into(),
        ..Default::default()
    })
}

// ---------------------------------------------------------------- Tokyo-Hot

/// หน้าค้นหา my.tokyo-hot.com/product/?q=<รหัส> · เลขหน้าเรื่องของรายการที่บอกว่า (作品番号: <รหัส>) ตรงกัน
pub fn parse_tokyohot_search(html: &str, code: &str) -> Option<String> {
    for part in html.split("<a href=\"/product/").skip(1) {
        let id: String = part.chars().take_while(char::is_ascii_digit).collect();
        let block = &part[..part.find("</a>").unwrap_or(part.len())];
        let no = between(block, "作品番号:", ")")
            .map(|s| s.trim().to_string())
            .unwrap_or_default();
        if !id.is_empty() && no.eq_ignore_ascii_case(code) {
            return Some(id);
        }
    }
    None
}

/// หน้าเรื่องของ Tokyo-Hot · ช่องอยู่ใน dl class="info" เป็นคู่ dt dd · ปกกล่องอยู่ media/<เลข>/jacket/<รหัส>.jpg
pub fn parse_tokyohot_detail(html: &str, movie_id: &str, code: &str) -> Result<JavMeta, String> {
    let Some(info) = between(html, "<dl class=\"info\">", "</dl>") else {
        return Err(format!("Tokyo-Hot ไม่มีเรื่อง {code}"));
    };
    let field =
        |name: &str| -> Option<&str> { between(info, &format!("<dt>{name}</dt>"), "</dd>") };
    let no = field("作品番号").map(strip_tags).unwrap_or_default();
    if !no.eq_ignore_ascii_case(code) {
        return Err(format!("Tokyo-Hot พาไปเรื่อง {no} ไม่ใช่ {code}"));
    }
    let contents = between(html, "<div class=\"contents\">", "<dl class=\"info\">").unwrap_or("");
    let title = between(contents, "<h2>", "</h2>")
        .map(strip_tags)
        .unwrap_or_default();
    let plot = between(contents, "<div class=\"sentence\">", "</div>")
        .map(|s| strip_tags(&s.replace("<br />", " ").replace("<br>", " ")))
        .unwrap_or_default();
    let actresses = field("出演者")
        .map(anchor_texts)
        .unwrap_or_default()
        .into_iter()
        .map(|n| actress(n, String::new()))
        .collect();
    let mut tags = field("タグ").map(anchor_texts).unwrap_or_default();
    for t in field("プレイ内容").map(anchor_texts).unwrap_or_default() {
        if !tags.contains(&t) {
            tags.push(t);
        }
    }
    let label = field("レーベル")
        .map(anchor_texts)
        .and_then(|v| v.into_iter().next())
        .unwrap_or_default();
    let series = field("シリーズ")
        .map(anchor_texts)
        .and_then(|v| v.into_iter().next())
        .unwrap_or_default();
    let release = field("配信開始日")
        .map(|d| strip_tags(d).replace('/', "-"))
        .unwrap_or_default();
    let runtime = field("収録時間")
        .map(|d| minutes_mmss(&strip_tags(d)))
        .unwrap_or_default();
    let jacket = format!("/jacket/{}.jpg", code.to_ascii_lowercase());
    let cover = html
        .split('"')
        .find(|s| s.starts_with("https://") && s.to_ascii_lowercase().ends_with(&jacket))
        .map(str::to_string)
        .unwrap_or_default();
    Ok(JavMeta {
        movie_id: movie_id.into(),
        code: code.to_ascii_lowercase(),
        title_orig: title,
        release_date: release,
        studio: "Tokyo-Hot".into(),
        label,
        series,
        actresses,
        tags,
        cover_url: cover,
        plot,
        runtime,
        source: "Tokyo-Hot".into(),
        ..Default::default()
    })
}

#[cfg(test)]
#[path = "fetch_uncensored_tests.rs"]
mod fetch_uncensored_tests;
