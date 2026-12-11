//! ตัวแกะ HTML สำหรับแหล่งข้อมูลเสริม (JavDB และ MGStage) โดยไม่เพิ่ม crate
//! ใช้ร่วมกับ fetch.rs · ห้ามใช้ unsafe / unwrap / expect

use crate::app::xml::unescape;

use super::{Actress, JavMeta};

fn strip_tags(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut in_tag = false;
    for ch in s.chars() {
        match ch {
            '<' => in_tag = true,
            '>' => in_tag = false,
            _ if !in_tag => out.push(ch),
            _ => {}
        }
    }
    clean_text(&out)
}

fn clean_text(s: &str) -> String {
    let dec = unescape(s).replace("&nbsp;", " ").replace('\u{a0}', " ");
    dec.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn attr_value(tag_html: &str, attr: &str) -> Option<String> {
    for q in ['"', '\''] {
        let needle = format!("{attr}={q}");
        if let Some(i) = tag_html.find(&needle) {
            let rest = &tag_html[i + needle.len()..];
            if let Some(end) = rest.find(q) {
                return Some(clean_text(&rest[..end]));
            }
        }
    }
    None
}

fn between<'a>(s: &'a str, start_pat: &str, end_pat: &str) -> Option<&'a str> {
    let i = s.find(start_pat)?;
    let rest = &s[i + start_pat.len()..];
    let j = rest.find(end_pat)?;
    Some(&rest[..j])
}

fn extract_anchors(html: &str, only_class: Option<&str>) -> Vec<String> {
    let mut out = Vec::new();
    let mut rest = html;
    while let Some(i) = rest.find("<a ") {
        let after_a = &rest[i..];
        let Some(gt) = after_a.find('>') else { break };
        let open_tag = &after_a[..gt + 1];
        let body_start = &after_a[gt + 1..];
        let Some(close) = body_start.find("</a>") else { break };
        let inner = &body_start[..close];
        let keep = match only_class {
            Some(cls) => open_tag.contains(cls),
            None => true,
        };
        if keep {
            let txt = strip_tags(inner);
            if !txt.is_empty() && txt != "N/A" && !out.iter().any(|x| x == &txt) {
                out.push(txt);
            }
        }
        rest = &body_start[close + 4..];
    }
    out
}

fn norm_code(s: &str) -> String {
    s.chars()
        .filter(|c| c.is_ascii_alphanumeric())
        .map(|c| c.to_ascii_uppercase())
        .collect()
}

/// หาลิงก์ `/v/...` ที่ตรงกับรหัสจากหน้าค้นหาของ JavDB
pub fn parse_javdb_search(html: &str, code: &str) -> Option<String> {
    let target_exact = code.trim().to_ascii_uppercase();
    let target_norm = norm_code(&target_exact);
    if target_norm.is_empty() {
        return None;
    }
    let list_html = match html.find("movie-list") {
        Some(i) => &html[i..],
        None => html,
    };
    let mut fallback: Option<String> = None;
    let mut rest = list_html;
    while let Some(i) = rest.find("href=\"/v/") {
        let after = &rest[i + 6..];
        let Some(q) = after.find('"') else { break };
        let path = &after[..q];
        let chunk_end = after.find("</a>").unwrap_or_else(|| after.len().min(1200));
        let chunk = &after[..chunk_end];
        if let Some(strong) = between(chunk, "<strong>", "</strong>") {
            let found = clean_text(strong).to_ascii_uppercase();
            if found == target_exact {
                return Some(path.to_string());
            }
            if fallback.is_none() && norm_code(&found) == target_norm {
                fallback = Some(path.to_string());
            }
        }
        rest = &after[q + 1..];
    }
    fallback
}

/// แกะหน้าข้อมูลหนังของ JavDB (`?locale=en`) เป็น `JavMeta`
pub fn parse_javdb_detail(html: &str, movie_id: &str, fallback_code: &str) -> Result<JavMeta, String> {
    let detail = match html.find("video-detail") {
        Some(i) => &html[i..],
        None => return Err("ไม่พบข้อมูลหนังในหน้า JavDB".into()),
    };

    let title_orig = between(detail, "class=\"origin-title\">", "</span>")
        .or_else(|| between(detail, "class=\"current-title\">", "</strong>"))
        .map(strip_tags)
        .unwrap_or_default();

    // ปก · ไล่ทุกจุดที่มีคำ video-cover เอา src ของแท็กนั้น ถ้าแท็กนั้นไม่มี src (เช่น div column-video-cover) เอารูปตัวถัดไป
    // (BUGS ข้อ 370.7 เดิมหยุดที่จุดแรกซึ่งเป็น div ปกว่างทุกเรื่องที่ได้จาก JavDB 9 จาก 9 เรื่องในรายงาน)
    let cover_url = detail
        .match_indices("video-cover")
        .find_map(|(i, _)| {
            let start = detail[..i].rfind('<')?;
            let end = detail[i..].find('>')? + i + 1;
            attr_value(&detail[start..end], "src").filter(|u| !u.is_empty()).or_else(|| {
                let rest = &detail[end..detail.len().min(end + 800)];
                let j = rest.find("<img")?;
                let k = rest[j..].find('>')? + j + 1;
                attr_value(&rest[j..k], "src").filter(|u| !u.is_empty())
            })
        })
        .unwrap_or_default();

    let mut code = fallback_code.trim().to_ascii_uppercase();
    let mut release_date = String::new();
    let mut studio = String::new();
    let mut label = String::new();
    let mut series = String::new();
    let mut director = String::new();
    let mut actresses = Vec::new();
    let mut tags = Vec::new();

    if let Some(pi) = detail.find("movie-panel-info") {
        let panel = &detail[pi..];
        let panel_end = panel.find("</nav>").unwrap_or(panel.len());
        let mut rest = &panel[..panel_end];
        while let Some(bi) = rest.find("panel-block") {
            let after = &rest[bi + 11..];
            let next_bi = after.find("panel-block").unwrap_or(after.len());
            let block = &after[..next_bi];
            if let (Some(k_raw), Some(v_raw)) = (
                between(block, "<strong>", "</strong>"),
                between(block, "<span class=\"value\">", "</span>"),
            ) {
                let key = strip_tags(k_raw).to_ascii_lowercase();
                if key.starts_with("id:") || key.starts_with("番號") {
                    let c = strip_tags(v_raw).to_ascii_uppercase();
                    if !c.is_empty() {
                        code = c;
                    }
                } else if key.starts_with("released date") || key.starts_with("日期") {
                    release_date = strip_tags(v_raw).chars().take(10).collect();
                } else if key.starts_with("director") || key.starts_with("導演") {
                    director = extract_anchors(v_raw, None).into_iter().next().unwrap_or_else(|| strip_tags(v_raw));
                } else if key.starts_with("maker") || key.starts_with("片商") {
                    studio = extract_anchors(v_raw, None).into_iter().next().unwrap_or_else(|| strip_tags(v_raw));
                } else if key.starts_with("publisher") || key.starts_with("發行") {
                    label = extract_anchors(v_raw, None).into_iter().next().unwrap_or_else(|| strip_tags(v_raw));
                } else if key.starts_with("series") || key.starts_with("系列") {
                    series = extract_anchors(v_raw, None).into_iter().next().unwrap_or_else(|| strip_tags(v_raw));
                } else if key.starts_with("tags") || key.starts_with("類別") {
                    for t in extract_anchors(v_raw, None) {
                        if !tags.iter().any(|x| x == &t) {
                            tags.push(t);
                        }
                    }
                } else if key.starts_with("actor") || key.starts_with("演員") {
                    let females = extract_anchors(v_raw, Some("actor-female"));
                    let names = if !females.is_empty() { females } else { extract_anchors(v_raw, None) };
                    for name in names {
                        let is_ascii = name.is_ascii();
                        actresses.push(Actress {
                            name: name.clone(),
                            romaji: if is_ascii { name.clone() } else { String::new() },
                            kanji: if is_ascii { String::new() } else { name },
                            aliases: vec![],
                        });
                    }
                }
            }
            rest = &after[next_bi..];
        }
    }

    if title_orig.is_empty() && studio.is_empty() && actresses.is_empty() {
        return Err("แกะข้อมูลจากหน้า JavDB ไม่สำเร็จ".into());
    }

    Ok(JavMeta {
        movie_id: movie_id.to_string(),
        code,
        title_orig,
        title_en: String::new(),
        release_date,
        studio,
        label,
        series,
        director,
        actresses,
        tags,
        cover_url,
        source: "JavDB".into(),
        updated_at: String::new(),
    })
}

/// แกะหน้าสินค้าของ MGStage (`https://www.mgstage.com/product/product_detail/{CODE}/`) เป็น `JavMeta`
pub fn parse_mgstage_detail(html: &str, movie_id: &str, fallback_code: &str) -> Result<JavMeta, String> {
    let title_orig = between(html, "<h1 class=\"tag\">", "</h1>")
        .or_else(|| between(html, "<h1", "</h1>").and_then(|s| s.find('>').map(|i| &s[i + 1..])))
        .map(strip_tags)
        .unwrap_or_default();

    let cover_url = html
        .find("link_magnify")
        .and_then(|i| {
            let start = html[..i].rfind('<')?;
            let end = html[i..].find('>')? + i + 1;
            attr_value(&html[start..end], "href")
        })
        .or_else(|| {
            html.find("enlarge_image").and_then(|i| {
                let start = html[..i].rfind('<')?;
                let end = html[i..].find('>')? + i + 1;
                attr_value(&html[start..end], "src")
            })
        })
        .unwrap_or_default();

    let mut release_date = String::new();
    let mut studio = String::new();
    let mut label = String::new();
    let mut series = String::new();
    let mut actresses = Vec::new();
    let mut tags = Vec::new();

    let table_html = match html.find("detail_data") {
        Some(i) => &html[i..],
        None => html,
    };
    let mut rest = table_html;
    while let Some(thi) = rest.find("<th") {
        let after_th = &rest[thi..];
        let Some(th_gt) = after_th.find('>') else { break };
        let Some(th_end) = after_th.find("</th>") else { break };
        let key = strip_tags(&after_th[th_gt + 1..th_end]);
        let after_close = &after_th[th_end + 5..];
        let Some(tdi) = after_close.find("<td") else { break };
        let after_td = &after_close[tdi..];
        let Some(td_gt) = after_td.find('>') else { break };
        let Some(td_end) = after_td.find("</td>") else { break };
        let val_html = &after_td[td_gt + 1..td_end];

        if key.contains("出演") {
            let names = extract_anchors(val_html, None);
            let list = if !names.is_empty() {
                names
            } else {
                let t = strip_tags(val_html);
                if t.is_empty() { vec![] } else { vec![t] }
            };
            for name in list {
                let is_ascii = name.is_ascii();
                actresses.push(Actress {
                    name: name.clone(),
                    romaji: if is_ascii { name.clone() } else { String::new() },
                    kanji: if is_ascii { String::new() } else { name },
                    aliases: vec![],
                });
            }
        } else if key.contains("メーカー") {
            studio = extract_anchors(val_html, None).into_iter().next().unwrap_or_else(|| strip_tags(val_html));
        } else if key.contains("レーベル") {
            label = extract_anchors(val_html, None).into_iter().next().unwrap_or_else(|| strip_tags(val_html));
        } else if key.contains("シリーズ") {
            series = extract_anchors(val_html, None).into_iter().next().unwrap_or_else(|| strip_tags(val_html));
        } else if key.contains("配信開始日") || (release_date.is_empty() && key.contains("商品発売日")) {
            let d = strip_tags(val_html).replace('/', "-");
            release_date = d.chars().take(10).collect();
        } else if key.contains("ジャンル") {
            for t in extract_anchors(val_html, None) {
                if !tags.iter().any(|x| x == &t) {
                    tags.push(t);
                }
            }
        }
        rest = &after_td[td_end + 5..];
    }

    if title_orig.is_empty() && studio.is_empty() && actresses.is_empty() {
        return Err("แกะข้อมูลจากหน้า MGStage ไม่สำเร็จ".into());
    }

    Ok(JavMeta {
        movie_id: movie_id.to_string(),
        code: fallback_code.trim().to_ascii_uppercase(),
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
    })
}

fn push_actress(actresses: &mut Vec<Actress>, name: String) {
    if name.is_empty() || actresses.iter().any(|a| a.name == name) {
        return;
    }
    let is_ascii = name.is_ascii();
    actresses.push(Actress {
        name: name.clone(),
        romaji: if is_ascii { name.clone() } else { String::new() },
        kanji: if is_ascii { String::new() } else { name },
        aliases: vec![],
    });
}

/// แกะหน้าข้อมูลหนังของ JavBus (`https://www.javbus.com/{CODE}`) เป็น `JavMeta`
pub fn parse_javbus_detail(html: &str, movie_id: &str, fallback_code: &str) -> Result<JavMeta, String> {
    let title_raw = between(html, "<h3>", "</h3>").map(strip_tags).unwrap_or_default();
    let mut code = fallback_code.trim().to_ascii_uppercase();
    let title_orig = if !code.is_empty() && title_raw.to_ascii_uppercase().starts_with(&code) {
        title_raw[code.len()..].trim().to_string()
    } else {
        title_raw
    };

    let cover_url = html
        .find("bigImage")
        .and_then(|i| {
            let start = html[..i].rfind('<')?;
            let end = html[i..].find('>')? + i + 1;
            attr_value(&html[start..end], "href")
        })
        .map(|u| if u.starts_with('/') { format!("https://www.javbus.com{u}") } else { u })
        .unwrap_or_default();

    let mut release_date = String::new();
    let mut studio = String::new();
    let mut label = String::new();
    let mut series = String::new();
    let mut director = String::new();
    let mut actresses = Vec::new();
    let mut tags = Vec::new();

    let info = match html.find("class=\"col-md-3 info\"") {
        Some(i) => &html[i..],
        None => html,
    };
    let mut rest = info;
    while let Some(pi) = rest.find("<p") {
        let after = &rest[pi..];
        let Some(gt) = after.find('>') else { break };
        let Some(end) = after.find("</p>") else { break };
        let line = &after[gt + 1..end];
        let txt = strip_tags(line);
        if txt.contains("識別碼:") || txt.contains("ID:") {
            let c = txt.split(':').nth(1).unwrap_or("").trim().to_ascii_uppercase();
            if !c.is_empty() {
                code = c;
            }
        } else if txt.contains("發行日期:") || txt.contains("Release Date:") {
            release_date = txt.split(':').nth(1).unwrap_or("").trim().chars().take(10).collect();
        } else if txt.contains("導演:") || txt.contains("Director:") {
            director = extract_anchors(line, None).into_iter().next().unwrap_or_default();
        } else if txt.contains("製作商:") || txt.contains("Studio:") {
            studio = extract_anchors(line, None).into_iter().next().unwrap_or_default();
        } else if txt.contains("發行商:") || txt.contains("Label:") {
            label = extract_anchors(line, None).into_iter().next().unwrap_or_default();
        } else if txt.contains("系列:") || txt.contains("Series:") {
            series = extract_anchors(line, None).into_iter().next().unwrap_or_default();
        }
        rest = &after[end + 4..];
    }

    let mut grest = info;
    while let Some(gi) = grest.find("class=\"genre\"") {
        let after = &grest[gi..];
        let Some(end) = after.find("</span>") else { break };
        for t in extract_anchors(&after[..end], None) {
            if !tags.iter().any(|x| x == &t) {
                tags.push(t);
            }
        }
        grest = &after[end + 7..];
    }

    let mut srest = info;
    while let Some(si) = srest.find("class=\"star-name\"") {
        let after = &srest[si..];
        let Some(end) = after.find("</div>") else { break };
        for name in extract_anchors(&after[..end], None) {
            push_actress(&mut actresses, name);
        }
        srest = &after[end + 6..];
    }

    if title_orig.is_empty() && studio.is_empty() && actresses.is_empty() {
        return Err("แกะข้อมูลจากหน้า JavBus ไม่สำเร็จ".into());
    }

    Ok(JavMeta {
        movie_id: movie_id.to_string(),
        code,
        title_orig,
        title_en: String::new(),
        release_date,
        studio,
        label,
        series,
        director,
        actresses,
        tags,
        cover_url,
        source: "JavBus".into(),
        updated_at: String::new(),
    })
}

/// หาลิงก์ `?v=...` จากหน้าค้นหาของ JavLibrary (ถ้าเจอหน้าผลลัพธ์หลายคน/หลายเรื่อง)
pub fn parse_javlibrary_search(html: &str, code: &str) -> Option<String> {
    let target = norm_code(code);
    if target.is_empty() {
        return None;
    }
    let mut rest = html;
    while let Some(vi) = rest.find("href=\"./?v=") {
        let after = &rest[vi + 6..];
        let Some(q) = after.find('"') else { break };
        let path = &after[..q];
        let chunk_end = after.find("</a>").unwrap_or_else(|| after.len().min(600));
        let chunk = &after[..chunk_end];
        if let Some(id_raw) = between(chunk, "class=\"id\">", "</div>")
            && norm_code(&strip_tags(id_raw)) == target
        {
            return Some(path.trim_start_matches('.').to_string());
        }
        rest = &after[q + 1..];
    }
    None
}

/// แกะหน้าข้อมูลหนังของ JavLibrary (`https://www.javlibrary.com/en/?v=...`) เป็น `JavMeta`
pub fn parse_javlibrary_detail(html: &str, movie_id: &str, fallback_code: &str) -> Result<JavMeta, String> {
    if !html.contains("video_title") && !html.contains("video_id") {
        return Err("ไม่พบข้อมูลหนังในหน้า JavLibrary".into());
    }
    let title_raw = between(html, "id=\"video_title\"", "</h3>")
        .and_then(|s| extract_anchors(s, None).into_iter().next())
        .unwrap_or_default();
    let code = between(html, "id=\"video_id\"", "</tr>")
        .and_then(|s| between(s, "class=\"text\">", "</td>"))
        .map(strip_tags)
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| fallback_code.trim().to_ascii_uppercase())
        .to_ascii_uppercase();
    let title_orig = if !code.is_empty() && title_raw.to_ascii_uppercase().starts_with(&code) {
        title_raw[code.len()..].trim().to_string()
    } else {
        title_raw
    };
    let cover_url = html
        .find("video_jacket_img")
        .and_then(|i| {
            let start = html[..i].rfind('<')?;
            let end = html[i..].find('>')? + i + 1;
            attr_value(&html[start..end], "src")
        })
        .map(|u| if u.starts_with("//") { format!("https:{u}") } else { u })
        .unwrap_or_default();

    let release_date = between(html, "id=\"video_date\"", "</tr>")
        .and_then(|s| between(s, "class=\"text\">", "</td>"))
        .map(|s| strip_tags(s).chars().take(10).collect())
        .unwrap_or_default();
    let director = between(html, "id=\"video_director\"", "</tr>")
        .and_then(|s| extract_anchors(s, None).into_iter().next())
        .unwrap_or_default();
    let studio = between(html, "id=\"video_maker\"", "</tr>")
        .and_then(|s| extract_anchors(s, None).into_iter().next())
        .unwrap_or_default();
    let label = between(html, "id=\"video_label\"", "</tr>")
        .and_then(|s| extract_anchors(s, None).into_iter().next())
        .unwrap_or_default();
    let mut tags = Vec::new();
    if let Some(g) = between(html, "id=\"video_genres\"", "</tr>") {
        for t in extract_anchors(g, None) {
            if !tags.iter().any(|x| x == &t) {
                tags.push(t);
            }
        }
    }
    let mut actresses = Vec::new();
    if let Some(c) = between(html, "id=\"video_cast\"", "</tr>") {
        for name in extract_anchors(c, None) {
            push_actress(&mut actresses, name);
        }
    }

    if title_orig.is_empty() && studio.is_empty() && actresses.is_empty() {
        return Err("แกะข้อมูลจากหน้า JavLibrary ไม่สำเร็จ".into());
    }

    Ok(JavMeta {
        movie_id: movie_id.to_string(),
        code,
        title_orig,
        title_en: String::new(),
        release_date,
        studio,
        label,
        series: String::new(),
        director,
        actresses,
        tags,
        cover_url,
        source: "JavLibrary".into(),
        updated_at: String::new(),
    })
}
