//! ตัวแกะหน้าสินค้าของ MGStage · แยกจาก fetch_html.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R1 (BUGS ข้อ 977.1) เนื้อโค้ดเดิมทุกบรรทัด
//! แบบเดียวกับที่ตัวแกะ JavLibrary แยกไป fetch_javlibrary.rs · ห้ามใช้ unsafe / unwrap / expect

use super::JavMeta;
use super::fetch_html::{
    attr_value, between, extract_anchors, full_url, not_a_film, push_actress, story, strip_tags,
};
use super::fields::{minutes_of, real_date};

/// แกะหน้าสินค้าของ MGStage (`https://www.mgstage.com/product/product_detail/{CODE}/`) เป็น `JavMeta`
pub fn parse_mgstage_detail(html: &str, movie_id: &str) -> Result<JavMeta, String> {
    let title_orig = between(html, "<h1 class=\"tag\">", "</h1>")
        .or_else(|| between(html, "<h1", "</h1>").and_then(|s| s.find('>').map(|i| &s[i + 1..])))
        .map(strip_tags)
        .unwrap_or_default();

    // ปกในแท็ก <a class="link_magnify" href> หรือ <img class="enlarge_image" src> · คำเดียวกันอยู่ในสคริปต์ของหน้าก่อน
    // ไล่ทุกจุดจนเจอแท็กที่มีค่าจริง ไม่ใช้แค่จุดแรก แล้วสำรองด้วย og:image (BUGS ข้อ 584.176 ผ่าน VPN ญี่ปุ่นได้หน้าแต่ไม่ได้ปก)
    let in_tag = |key: &str, attr: &str| -> Option<String> {
        html.match_indices(key).find_map(|(i, _)| {
            let start = html[..i].rfind('<')?;
            let end = html[i..].find('>')? + i + 1;
            let tag = &html[start..end];
            (tag.starts_with("<a") || tag.starts_with("<img"))
                .then(|| attr_value(tag, attr))
                .flatten()
                .map(|u| full_url("", &u))
                .filter(|u| u.starts_with("http"))
        })
    };
    let og = || {
        html.find("property=\"og:image\"").and_then(|i| {
            let start = html[..i].rfind('<')?;
            let end = html[i..].find('>')? + i + 1;
            attr_value(&html[start..end], "content")
        })
    };
    let cover_url = in_tag("link_magnify", "href")
        .or_else(|| in_tag("enlarge_image", "src"))
        .or_else(og)
        .unwrap_or_default();

    let mut release_date = String::new();
    let mut studio = String::new();
    let mut label = String::new();
    let mut series = String::new();
    let mut actresses = Vec::new();
    let mut tags = Vec::new();
    // รหัสที่หน้าเว็บบอก ใช้เช็กว่าเว็บพาไปเรื่องที่ขอจริง (AUDIT-2026-12-12 ข้อ 33 · BUGS ข้อ 450.6)
    let mut page_code = String::new();
    let mut runtime = String::new();
    // เรื่องย่อของ MGStage อยู่ใน <p class="txt introduction"> (AUDIT-2026-12-12 ข้อ 70)
    let plot = between(html, "class=\"txt introduction\">", "</p>")
        .map(story)
        .unwrap_or_default();

    // อ่านแค่ตารางรายละเอียดถึง </table> ไม่วิ่งไปตารางอื่นท้ายหน้าแล้วเขียนทับ (Gemini ชี้ BUGS ข้อ 553)
    let table_html = match html.find("detail_data") {
        Some(i) => {
            let t = &html[i..];
            t.find("</table>").map_or(t, |e| &t[..e])
        }
        None => html,
    };
    let mut rest = table_html;
    while let Some(thi) = rest.find("<th") {
        let after_th = &rest[thi..];
        // หา </th> หลัง > ของแท็กเปิดเท่านั้น HTML เพี้ยน <th</th>> เดิมได้ช่วงกลับด้าน โปรแกรมหยุดทำงาน (Gemini ชี้ BUGS ข้อ 553)
        let Some(th_gt) = after_th.find('>') else {
            break;
        };
        let th_body = &after_th[th_gt + 1..];
        let Some(th_end) = th_body.find("</th>") else {
            break;
        };
        let key = strip_tags(&th_body[..th_end]);
        let after_close = &th_body[th_end + 5..];
        let Some(tdi) = after_close.find("<td") else {
            break;
        };
        let after_td = &after_close[tdi..];
        let Some(td_gt) = after_td.find('>') else {
            break;
        };
        let td_body = &after_td[td_gt + 1..];
        let Some(td_end) = td_body.find("</td>") else {
            break;
        };
        let val_html = &td_body[..td_end];

        if key.contains("品番") {
            page_code = strip_tags(val_html).trim().to_string();
        } else if key.contains("収録時間") {
            runtime = minutes_of(&strip_tags(val_html));
        } else if key.contains("出演") {
            let names = extract_anchors(val_html, None);
            let list = if !names.is_empty() {
                names
            } else {
                let t = strip_tags(val_html);
                if t.is_empty() { vec![] } else { vec![t] }
            };
            for name in list {
                push_actress(&mut actresses, name);
            }
        } else if key.contains("メーカー") {
            studio = extract_anchors(val_html, None)
                .into_iter()
                .next()
                .unwrap_or_else(|| strip_tags(val_html));
        } else if key.contains("レーベル") {
            label = extract_anchors(val_html, None)
                .into_iter()
                .next()
                .unwrap_or_else(|| strip_tags(val_html));
        } else if key.contains("シリーズ") {
            series = extract_anchors(val_html, None)
                .into_iter()
                .next()
                .unwrap_or_else(|| strip_tags(val_html));
        } else if key.contains("配信開始日")
            || (release_date.is_empty() && key.contains("商品発売日"))
        {
            // ช่องที่เขียน ----/--/-- ไม่นับ ปล่อยให้ช่องวันวางแผงเติมแทน (Gemini รอบสอง BUGS ข้อ 584.239)
            let d = real_date(&strip_tags(val_html));
            if !d.is_empty() {
                release_date = d;
            }
        } else if key.contains("ジャンル") {
            for t in extract_anchors(val_html, None) {
                if !tags.iter().any(|x| x == &t) {
                    tags.push(t);
                }
            }
        }
        rest = &td_body[td_end + 5..];
    }

    // หน้าที่ไม่บอกรหัสไม่ใช่หน้าของหนัง เว็บพาไปหน้าอื่นเมื่อไม่มีเรื่องที่ขอ
    // เดิมเติมรหัสที่ขอลงไปเอง ชื่อหน้ากับป้ายของเว็บกลายเป็นชื่อหนังและปก แล้วจำไว้ถาวร (BUGS ข้อ 1526)
    if page_code.trim().is_empty() {
        return Err(not_a_film("MGStage"));
    }
    if title_orig.is_empty() && studio.is_empty() && actresses.is_empty() {
        return Err("แกะข้อมูลจากหน้า MGStage ไม่สำเร็จ".into());
    }

    Ok(JavMeta {
        movie_id: movie_id.to_string(),
        code: page_code.to_ascii_uppercase(),
        title_orig,
        title_en: String::new(),
        release_date,
        studio,
        label,
        series,
        director: String::new(),
        actresses,
        tags,
        cover_url,
        source: "MGStage".into(),
        updated_at: String::new(),
        plot,
        runtime,
        ..Default::default()
    })
}
