//! ต่อสายเว็บดึงข้อมูลที่เพิ่มตาม Javinizer เข้าตัวดึงหลัก (BUGS ข้อ 471.3 พี่กันสั่ง "งั้นทำมาก่อน ค่อยเทสบนคอม")
//! รหัสไม่เซ็นเซอร์ลองเว็บของค่ายนั้นก่อน r18.dev (r18.dev ไม่มีเรื่องพวกนี้) · รหัสค่ายทั่วไปลอง Jav321 ต่อท้ายเว็บเดิม
//! ตัวอ่านหน้าเว็บอยู่ fetch_uncensored.rs กับ fetch_jav321.rs · ทุกผลต้องเป็นรหัสที่ขอ (checked_code)
//! ห้ามใช้ unsafe / unwrap / expect

use super::fetch::{BROWSER_UA, checked_code, http_get_bytes, http_get_opts};
use super::fetch_avwiki::{avwiki_url, parse_avwiki};
use super::fetch_dlgetchu::{dlgetchu_pick, parse_dlgetchu};
use super::fetch_extra::{Libre, ave_detail_links, parse_ave, parse_libredmm};
use super::fetch_jav321::parse_jav321;
use super::fetch_uncensored::{
    D2PASS, carib_english, fc2_number, parse_carib, parse_d2pass_json, parse_fc2,
    parse_tokyohot_detail, parse_tokyohot_search,
};
use super::{JavMeta, fetch_heydouga, pace, site_rest};
use crate::app::lock::LockExt;

/// ตัวดึงของเว็บหนึ่ง · Send Sync เพื่อถามหลายเว็บพร้อมกันได้ (BUGS ข้อ 941 ข้อ 1.5 ในแผน)
pub(super) type Run<'a> = Box<dyn Fn() -> Result<JavMeta, String> + Send + Sync + 'a>;

/// รหัสแบบวันที่ 6 หลัก ตามด้วยตัวคั่นที่ให้ แล้วเลข 3 หลัก · 10musume ใช้ 2 หลัก
fn date_code(code: &str, sep: char) -> bool {
    let b: Vec<char> = code.chars().collect();
    (b.len() == 10 || two_digit(code))
        && b[..6].iter().all(char::is_ascii_digit)
        && b[6] == sep
        && b[7..].iter().all(char::is_ascii_digit)
}

/// 010123_01 ของ 10musume ค่ายเดียวในตระกูลที่เลขท้ายสองหลัก
fn two_digit(code: &str) -> bool {
    code.len() == 9 && code.as_bytes().get(6) == Some(&b'_')
}

/// ค่ายตระกูล 1Pondo ใช้เลขวันที่แบบเดียวกัน เลขเดียวกันเป็นคนละเรื่อง · ชื่อไฟล์บอกค่าย ถามค่ายนั้นค่ายเดียว
/// ไม่บอกค่าย ถามครบทุกค่าย มีมากกว่าหนึ่งค่ายที่มีเลขนี้ ไม่เลือกให้เอง (BUGS ข้อ 1518 · เดิมเอาค่ายแรกที่ตอบ ได้ชื่อเรื่อง นักแสดง และปกของอีกเรื่อง)
fn from_house(
    code: &str,
    house: Option<&str>,
    ask: &dyn Fn(&'static str, &'static str) -> Result<JavMeta, String>,
) -> Result<JavMeta, String> {
    let fits = |site: &str| (site == "10musume") == two_digit(code);
    let told = house.filter(|h| D2PASS.iter().any(|(site, _)| site == h) && fits(h));
    let (mut found, mut why) = (vec![], vec![]);
    for (site, host) in D2PASS {
        if !fits(site) || told.is_some_and(|h| h != site) {
            continue;
        }
        match ask(site, host) {
            Ok(m) => found.push((site, m)),
            Err(e) => why.push(format!("{site} {e}")),
        }
    }
    if found.len() > 1 {
        let sites: Vec<&str> = found.iter().map(|(site, _)| *site).collect();
        return Err(format!(
            "เลข {code} มีทั้งที่ {} เป็นคนละเรื่องกัน ใส่ชื่อค่ายในชื่อไฟล์ก่อนแล้วดึงใหม่ เช่น {code}-1pon",
            sites.join(" กับ ")
        ));
    }
    found.pop().map(|(_, m)| m).ok_or_else(|| why.join(" · "))
}

/// รหัส Tokyo-Hot รุ่นเก่า n1000 k0456
fn tokyohot_code(code: &str) -> bool {
    let c = code.to_ascii_lowercase();
    c.len() == 5
        && (c.starts_with('n') || c.starts_with('k'))
        && c[1..].chars().all(|x| x.is_ascii_digit())
}

/// ชื่อเว็บที่จะลองก่อน r18.dev ตามชนิดรหัส (ไว้ทดสอบลำดับโดยไม่ต้องออกเน็ต)
pub fn first_site_names(kind: &str, code: &str) -> Vec<&'static str> {
    match kind {
        "fc2" => vec!["FC2"],
        "uncensored" if date_code(code, '-') => vec!["Caribbeancom"],
        "uncensored" if date_code(code, '_') => vec!["1Pondo"],
        "uncensored" if tokyohot_code(code) => vec!["Tokyo-Hot"],
        "uncensored" if fetch_heydouga::page_url(code).is_some() => vec!["Heydouga"],
        _ => vec![],
    }
}

pub(super) fn get(url: &str, proxy: &str) -> Result<String, String> {
    http_get_opts(url, proxy, None, BROWSER_UA)
}

/// หน้าญี่ปุ่นกับหน้าอังกฤษของ Caribbeancom พร้อมกัน · หน้าญี่ปุ่นไม่มีชื่อเรื่องอังกฤษกับชื่อโรมันของนักแสดง (BUGS ข้อ 1424.3)
/// หน้าอังกฤษไม่ได้ ใช้หน้าญี่ปุ่นอย่างเดียว
fn caribbeancom(code: &str, movie_id: &str, proxy: &str) -> Result<JavMeta, String> {
    let page = |site: &str, url: String| {
        pace::call(site, || http_get_bytes(&url, proxy, None, BROWSER_UA, 20))
    };
    let (ja, en) = std::thread::scope(|s| {
        let en = s.spawn(|| {
            page(
                "Caribbeancom อังกฤษ",
                format!("https://en.caribbeancom.com/eng/moviepages/{code}/index.html"),
            )
        });
        let ja = page(
            "Caribbeancom",
            format!("https://www.caribbeancom.com/moviepages/{code}/index.html"),
        );
        (ja, en.join())
    });
    // หน้าภาษาญี่ปุ่นเป็น EUC-JP ถอดรหัสเองก่อนอ่าน
    let ja = ja?;
    let (html, _, _) = encoding_rs::EUC_JP.decode(&ja);
    let mut m = parse_carib(&html, movie_id, code)?;
    if let Ok(Ok(bytes)) = en {
        carib_english(&mut m, &String::from_utf8_lossy(&bytes));
    }
    Ok(m)
}

/// เว็บของค่ายไม่เซ็นเซอร์ ลองก่อน r18.dev
pub(super) fn first_sources<'a>(
    kind: &str,
    code: &'a str,
    movie_id: &'a str,
    proxy: &'a str,
    house: Option<&'static str>,
) -> Vec<(&'static str, Run<'a>)> {
    let mut out: Vec<(&'static str, Run<'a>)> = vec![];
    for name in first_site_names(kind, code) {
        let run: Run<'a> = match name {
            "FC2" => Box::new(move || {
                let num = fc2_number(code);
                // เลขว่างไม่ยิงไปลิงก์ที่ไม่มีเลข (Gemini ชี้ BUGS ข้อ 529)
                if num.is_empty() {
                    return Err(format!("FC2 อ่านเลขเรื่องจาก {code} ไม่ได้"));
                }
                let html = pace::call("FC2", || {
                    get(
                        &format!("https://adult.contents.fc2.com/article/{num}/"),
                        proxy,
                    )
                })?;
                parse_fc2(&html, movie_id, code).and_then(|m| checked_code(m, code, "FC2"))
            }),
            "Caribbeancom" => Box::new(move || caribbeancom(code, movie_id, proxy)),
            "1Pondo" => Box::new(move || {
                from_house(code, house, &|site, host| {
                    let url =
                        format!("https://{host}/dyn/phpauto/movie_details/movie_id/{code}.json");
                    pace::call(site, || get(&url, proxy))
                        .and_then(|t| parse_d2pass_json(&t, movie_id, code, site))
                })
            }),
            "Heydouga" => Box::new(move || {
                let url = fetch_heydouga::page_url(code)
                    .ok_or_else(|| format!("Heydouga อ่านเลขเรื่องจาก {code} ไม่ได้"))?;
                let html = pace::call("Heydouga", || get(&url, proxy))?;
                fetch_heydouga::parse(&html, movie_id, code)
            }),
            "Tokyo-Hot" => Box::new(move || {
                let q = code.to_ascii_lowercase();
                let list = pace::call("Tokyo-Hot", || {
                    get(
                        &format!(
                            "https://my.tokyo-hot.com/product/?q={}&lang=ja",
                            super::fetch::url_part(&q)
                        ),
                        proxy,
                    )
                })?;
                let id = parse_tokyohot_search(&list, &q)
                    .ok_or_else(|| format!("Tokyo-Hot ไม่มีเรื่อง {q}"))?;
                let html = pace::call("Tokyo-Hot", || {
                    get(
                        &format!("https://my.tokyo-hot.com/product/{id}/?lang=ja"),
                        proxy,
                    )
                })?;
                parse_tokyohot_detail(&html, movie_id, &q)
            }),
            _ => continue,
        };
        out.push((name, run));
    }
    out
}

/// ชื่อเว็บเสริมที่ต่อท้ายเว็บเดิม (ไว้ทดสอบลำดับโดยไม่ต้องออกเน็ต) ทุกชนิดรหัสถามเหมือนกัน (BUGS ข้อ 1417.8)
/// av-wiki ต่อท้าย ชื่อนักแสดงของหนังสมัครเล่นที่เว็บอื่นไม่บอก (BUGS ข้อ 584.131)
/// AVEntertainment เฉพาะหนังไม่เซ็นเซอร์ ร้านนี้ขายแต่ฉบับดาวน์โหลดของ Sky High Tokyo-Hot 1Pondo HEYZO
pub fn late_site_names(kind: &str) -> Vec<&'static str> {
    let mut out = vec!["Jav321", "DLgetchu", "av-wiki"];
    if kind == "uncensored" {
        out.push("AVEntertainment");
    }
    out
}

/// เว็บเสริมต่อท้ายเว็บเดิม (BUGS ข้อ 471.3 475.1 ตามวิธีของ Javinizer Go)
pub(super) fn late_sources<'a>(
    kind: &str,
    code: &'a str,
    movie_id: &'a str,
    proxy: &'a str,
    cids: &'a [String],
    r18_cid: &'a std::sync::Mutex<String>,
    house: Option<&'static str>,
) -> Vec<(&'static str, Run<'a>)> {
    let mut out: Vec<(&'static str, Run<'a>)> = vec![];
    for name in late_site_names(kind) {
        let run: Run<'a> = match name {
            // Jav321 เปิดตามรหัสภายใน (รหัสจากตารางเลขค่ายก่อน แล้วแบบไม่มีเลขค่าย)
            "Jav321" => Box::new(move || {
                let mut why = vec![];
                // รหัสจากตารางก่อน แล้วรหัสที่ r18.dev บอก (BUGS ข้อ 940)
                let extra = r18_cid.lock_or_recover().clone();
                let extra = (!extra.is_empty() && !cids.contains(&extra)).then_some(extra);
                for cid in cids.iter().chain(extra.as_ref()) {
                    match pace::call("Jav321", || {
                        get(&format!("https://www.jav321.com/video/{cid}"), proxy)
                    })
                    .and_then(|t| parse_jav321(&t, movie_id, code))
                    .and_then(|m| checked_code(m, code, "Jav321"))
                    {
                        Ok(m) => return Ok(m),
                        Err(e) => why.push(format!("{cid}: {e}")),
                    }
                }
                Err(if why.is_empty() {
                    format!("Jav321 ไม่รู้รหัสภายในของ {code}")
                } else {
                    why.join(" · ")
                })
            }),
            // AVE ต้องใส่ lang กับ v ไม่งั้นพาไปหน้า 404 (ลองแล้ว 12 ธ.ค. 2569 ที่อยู่ในโค้ด Javinizer ตอบ 404)
            "AVEntertainment" => {
                Box::new(move || {
                    let list = pace::call("AVEntertainment", || {
                        get(
                            &format!(
                                "https://www.aventertainments.com/ppv/search?keyword={}&lang=2&v=1",
                                super::fetch::url_part(code)
                            ),
                            proxy,
                        )
                    })?;
                    let links = ave_detail_links(&list);
                    // ร้านพาไปหน้ายืนยันว่าเป็นคน เดิมบอกว่าไม่มีเรื่องนี้ทั้งที่ยังไม่ได้ค้น (BUGS ข้อ 1424.3)
                    if links.is_empty() && list.contains("verifybot") {
                        return Err(format!("AVEntertainment {}", site_rest::ASKS_HUMAN));
                    }
                    let mut why = vec![];
                    // ผลค้นหายาวลองแค่ 5 ลิงก์แรก ไม่ไล่ยิงหลายสิบหน้า (Gemini รอบสอง BUGS ข้อ 584.239)
                    for pro in links.into_iter().take(5) {
                        match pace::call("AVEntertainment", || get(&format!("https://www.aventertainments.com/ppv/detail?pro={pro}&lang=2&v=1"), proxy)).and_then(|t| parse_ave(&t, movie_id, code, house)) {
                        Ok(m) => return Ok(m),
                        Err(e) => why.push(e),
                    }
                    }
                    Err(if why.is_empty() {
                        format!("AVEntertainment ไม่มีเรื่อง {code}")
                    } else {
                        why.join(" · ")
                    })
                })
            }
            // DLgetchu เป็น EUC-JP และไม่มีช่องรหัส รับเฉพาะเรื่องที่ชื่อมีรหัส
            "DLgetchu" => Box::new(move || {
                let euc = |url: String| -> Result<String, String> {
                    let b = pace::call("DLgetchu", || {
                        http_get_bytes(&url, proxy, None, BROWSER_UA, 20)
                    })?;
                    Ok(encoding_rs::EUC_JP.decode(&b).0.into_owned())
                };
                let list = euc(format!(
                    "https://dl.getchu.com/search/search_list.php?search_keyword={}&action=search",
                    super::fetch::url_part(code)
                ))?;
                let id =
                    dlgetchu_pick(&list, code).ok_or_else(|| format!("DLgetchu ไม่มีเรื่อง {code}"))?;
                parse_dlgetchu(
                    &euc(format!("https://dl.getchu.com/i/item{id}"))?,
                    movie_id,
                    code,
                )
            }),
            // av-wiki หน้าเรื่องที่ /<รหัสตัวเล็ก>/ ตรง ๆ · เน็ตบ้านหาเว็บไม่เจอ ตัวโหลดสลับไปถาม DNS ของ Cloudflare เอง
            "av-wiki" => Box::new(move || {
                let page =
                    pace::call("av-wiki", || get(&avwiki_url(code), proxy)).map_err(|e| {
                        if e.contains("404") {
                            format!("av-wiki ไม่มีเรื่อง {code}")
                        } else {
                            e
                        }
                    })?;
                parse_avwiki(&page, movie_id, code)
            }),
            _ => continue,
        };
        out.push((name, run));
    }
    out
}

/// ตัวดึงของ libredmm · ตอบ 202 ตอนยังเตรียมข้อมูล รอแล้วถามซ้ำไม่เกินสามรอบ · มีหลายเรื่องรหัสซ้ำ ถามรหัสที่เว็บแนะนำต่ออีกครั้ง
pub(super) fn libre_run<'a>(code: &'a str, movie_id: &'a str, proxy: &'a str) -> Run<'a> {
    Box::new(move || {
        let mut fetch = |ask: &str| {
            pace::call("libredmm", || {
                get(
                    &format!(
                        "https://www.libredmm.com/api/v1/movies/{}",
                        super::fetch::url_part(ask)
                    ),
                    proxy,
                )
            })
        };
        libre_ask(code, movie_id, &mut fetch, &|| {
            std::thread::sleep(std::time::Duration::from_secs(3));
        })
    })
}

/// ถาม libredmm ตามรหัส · เว็บยังเตรียมข้อมูล (Pending) รอแล้วถามซ้ำได้ 2 ครั้ง · บอกให้ถามรหัสอื่น (Retry) ถามรหัสนั้นได้ 1 ครั้ง
/// เดิมนับรวมเป็นรอบเดียว 3 รอบ ได้ Retry ในรอบสุดท้ายแล้วไม่ได้ถามรหัสใหม่ (Gemini ชี้ BUGS ข้อ 529) · fetch กับ wait ส่งเข้ามา เทสป้อนคำตอบจำลองได้
pub(super) fn libre_ask(
    code: &str,
    movie_id: &str,
    fetch: &mut dyn FnMut(&str) -> Result<String, String>,
    wait: &dyn Fn(),
) -> Result<JavMeta, String> {
    let mut ask = code.to_string();
    let (mut pending, mut redirected) = (0, false);
    loop {
        let text = fetch(&ask)?;
        match parse_libredmm(&text, movie_id, code)? {
            Libre::Found(m) => return checked_code(*m, code, "libredmm"),
            // เว็บบอกให้ถามรหัสว่างหรือรหัสเดิม ไม่ถามซ้ำเปล่า (Gemini รอบสอง BUGS ข้อ 584.239)
            Libre::Retry(c) if c.trim().is_empty() || c.trim().eq_ignore_ascii_case(ask.trim()) => {
                return Err(format!("libredmm ไม่มีเรื่อง {code}"));
            }
            Libre::Retry(c) if !redirected => {
                ask = c;
                redirected = true;
            }
            Libre::Retry(_) => return Err(format!("libredmm ไม่มีเรื่อง {code}")),
            Libre::Pending if pending < 2 => {
                pending += 1;
                wait();
            }
            Libre::Pending => return Err("libredmm ยังเตรียมข้อมูลไม่เสร็จ ลองดึงใหม่อีกครู่".into()),
        }
    }
}

#[cfg(test)]
#[path = "fetch_more_tests.rs"]
mod fetch_more_tests;
