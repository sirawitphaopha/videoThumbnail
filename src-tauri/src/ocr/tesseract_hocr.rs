//! แกะผล hOCR ของ Tesseract เป็นข้อความกับความมั่นใจ
//! แยกจาก tesseract.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R2 (BUGS ข้อ 977.2) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด

/// ผลอ่านของ Tesseract ข้อความ (บรรทัดคั่นด้วยขึ้นบรรทัดใหม่ ตัวเอียงเป็น <i>) กับความมั่นใจต่ำสุดของคำ 0–1
#[derive(Debug, Clone, PartialEq, Default)]
pub struct TessOut {
    pub text: String,
    pub conf: f32,
    /// บรรทัดที่มีหมึกแต่อ่านได้ว่าง นับเฉพาะตอนอ่านทีละบรรทัด
    pub blank: usize,
}

/// อักษรที่ไม่เว้นวรรคระหว่างคำ ไทย คานะ คันจิ ฮันกึล และเครื่องหมายเต็มความกว้าง
fn no_space_script(c: char) -> bool {
    matches!(c, '\u{0E00}'..='\u{0E7F}' | '\u{3000}'..='\u{30FF}' | '\u{3400}'..='\u{9FFF}' | '\u{AC00}'..='\u{D7AF}' | '\u{FF00}'..='\u{FFEF}')
}

/// ตัวอักษรตัวแรกกับตัวสุดท้ายของคำ ไม่นับแท็ก
fn edge_chars(w: &str) -> (Option<char>, Option<char>) {
    let mut plain = String::new();
    let mut inside = false;
    for c in w.chars() {
        match c {
            '<' => inside = true,
            '>' => inside = false,
            _ if !inside => plain.push(c),
            _ => {}
        }
    }
    (plain.chars().next(), plain.chars().last())
}

/// อ่าน hOCR ทีละบรรทัดทีละคำ · ตาม ParseHOcr ของ Subtitle Edit บวกค่า x_wconf ของคำ
/// คำที่ต่อกันด้วยอักษรไทยหรือ CJK ทั้งสองข้าง ต่อชิดกันไม่เว้นวรรค · Tesseract แบ่งไทยกับญี่ปุ่นเป็นหลายคำ Subtitle Edit ใส่เว้นวรรคทุกคำจนข้อความมีเว้นวรรคแทรกกลาง (ผู้ช่วยตรวจทาน T2)
pub fn parse_hocr(html: &str) -> TessOut {
    let mut sb = String::new();
    let mut confs: Vec<f32> = vec![];
    let find =
        |s: &str, pat: &str, from: usize| s.get(from..).and_then(|t| t.find(pat)).map(|i| i + from);
    // บรรทัดมีสี่ชนิด บรรทัดปกติ หัวเรื่อง คำบรรยายภาพ ข้อความลอย · เดิมรู้จักสองชนิดแรก ชนิดอื่นถูกข้ามหรือต่อกับบรรทัดก่อน (BUGS ข้อ 1534)
    let next_line = |from: usize| {
        ["ocr_line", "ocr_header", "ocr_caption", "ocr_textfloat"]
            .iter()
            .filter_map(|class| find(html, &format!("<span class='{class}'"), from))
            .min()
    };
    let word_pat = "<span class='ocrx_word'";
    let mut line = next_line(0);
    while let Some(ls) = line {
        let max = next_line(ls + 1).unwrap_or(html.len());
        let mut ws = find(html, word_pat, ls);
        while let Some(w) = ws.filter(|w| *w <= max) {
            if let Some(gt) = find(html, ">", w + 1) {
                let head = &html[w..gt];
                if let Some(c) = head
                    .split("x_wconf ")
                    .nth(1)
                    .and_then(|v| v.split(|ch: char| !ch.is_ascii_digit()).next())
                    .and_then(|v| v.parse::<f32>().ok())
                {
                    confs.push(c / 100.0);
                }
                if let Some(end) = find(html, "</span>", gt + 1) {
                    let word = html[gt + 1..end].trim();
                    if sb.ends_with(' ') {
                        let prev = edge_chars(sb.trim_end().rsplit(['\n']).next().unwrap_or("")).1;
                        if prev.is_some_and(no_space_script)
                            && edge_chars(word).0.is_some_and(no_space_script)
                        {
                            sb.pop();
                        }
                    }
                    sb.push_str(word);
                    sb.push(' ');
                }
            }
            ws = find(html, word_pat, w + 1);
        }
        sb.push('\n');
        line = next_line(ls + 1);
    }
    let mut t = sb
        .replace("<em>", "<i>")
        .replace("</em>", "</i>")
        .replace("<strong>", "")
        .replace("</strong>", "")
        .replace("</i> <i>", " ")
        .replace("</i><i>", "");
    for (a, b) in [
        ("&amp;", "&"),
        ("&lt;", "<"),
        ("&gt;", ">"),
        ("&quot;", "\""),
        ("&#39;", "'"),
        ("&apos;", "'"),
    ] {
        t = t.replace(a, b);
    }
    t = t.replace("</i>\n<i>", "\n").replace(" \n", "\n");
    let conf = if confs.is_empty() {
        0.0
    } else {
        confs.iter().cloned().fold(f32::INFINITY, f32::min)
    };
    TessOut {
        text: t.trim().to_string(),
        conf,
        blank: 0,
    }
}
