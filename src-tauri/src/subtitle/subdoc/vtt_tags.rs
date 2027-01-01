//! ข้อความของ VTT ก่อนเปลี่ยนเป็น SRT หรือ ASS · ตัดแท็กที่สองชนิดนั้นไม่มี ถอดตัวแทนอักขระ และนับของที่หาย (BUGS ข้อ 1526)
//! เดิมลอกข้อความตรง ๆ ชื่อคนพูดกับโค้ดสีขึ้นเป็นตัวหนังสือบนจอ

/// ข้อความที่ได้ · ตัวหนา ตัวเอียง ขีดเส้นใต้ และสีมาตรฐานเป็นแท็กแบบ SRT
#[derive(Debug, Default, PartialEq)]
pub(super) struct Plain {
    pub text: String,
    /// ชื่อจาก <v ชื่อ> คนแรกของบรรทัด
    pub speaker: String,
    /// มีแท็กที่เก็บไม่ได้ คำอ่านกำกับ เวลาคาราโอเกะ หรือสีที่ไฟล์ตั้งเอง
    pub dropped: bool,
}

/// สีที่ WebVTT กำหนดชื่อคลาสไว้
fn color(classes: &str) -> Option<&'static str> {
    classes.split('.').find_map(|c| {
        Some(match c {
            "white" => "#ffffff",
            "lime" => "#00ff00",
            "cyan" => "#00ffff",
            "red" => "#ff0000",
            "yellow" => "#ffff00",
            "magenta" => "#ff00ff",
            "blue" => "#0000ff",
            "black" => "#000000",
            _ => return None,
        })
    })
}

/// ตัวแทนอักขระของ HTML ที่ VTT ใช้ · ไม่รู้จักคงไว้
fn letters(s: &str) -> String {
    let mut out = String::new();
    let mut rest = s;
    while let Some(at) = rest.find('&') {
        out.push_str(&rest[..at]);
        rest = &rest[at..];
        let known = [
            ("&amp;", "&"),
            ("&lt;", "<"),
            ("&gt;", ">"),
            ("&nbsp;", "\u{a0}"),
            ("&lrm;", "\u{200e}"),
            ("&rlm;", "\u{200f}"),
        ];
        let hit = known.iter().find(|(name, _)| rest.starts_with(name));
        let (skip, put) = hit.map_or((1, "&"), |(name, c)| (name.len(), *c));
        out.push_str(put);
        rest = &rest[skip..];
    }
    out + rest
}

pub(super) fn plain(vtt: &str) -> Plain {
    let mut out = Plain::default();
    // แท็ก <c> ที่เปิดอยู่ จริงคือเปิดเป็นสีไว้ ต้องปิดตาม
    let mut colors: Vec<bool> = vec![];
    let mut in_ruby = false;
    let mut rest = vtt;
    while let Some(at) = rest.find('<') {
        if !in_ruby {
            out.text.push_str(&letters(&rest[..at]));
        }
        let Some(end) = rest[at..].find('>').map(|n| at + n) else {
            rest = &rest[at..];
            break;
        };
        let tag = &rest[at + 1..end];
        rest = &rest[end + 1..];
        let (head, note) = tag.split_once(char::is_whitespace).unwrap_or((tag, ""));
        let (name, classes) = head.split_once('.').unwrap_or((head, ""));
        match name {
            "b" | "i" | "u" | "/b" | "/i" | "/u" => {
                out.text.push('<');
                out.text.push_str(name);
                out.text.push('>');
            }
            "c" => {
                let paint = color(classes);
                if let Some(hex) = paint {
                    out.text.push_str("<font color=\"");
                    out.text.push_str(hex);
                    out.text.push_str("\">");
                }
                out.dropped |= paint.is_none() && !classes.is_empty();
                colors.push(paint.is_some());
            }
            "/c" => {
                if colors.pop() == Some(true) {
                    out.text.push_str("</font>");
                }
            }
            "v" => {
                if out.speaker.is_empty() {
                    out.speaker = letters(note.trim());
                }
            }
            "rt" => {
                in_ruby = true;
                out.dropped = true;
            }
            "/rt" | "/ruby" => in_ruby = false,
            "/v" | "lang" | "/lang" | "ruby" => {}
            // <00:00:01.000> เวลาคาราโอเกะ
            n if n.starts_with(|c: char| c.is_ascii_digit()) => out.dropped = true,
            // ไม่ใช่แท็กของ VTT เช่น 1 < 2 > 0 คงไว้ตามเดิม
            _ => {
                out.text.push('<');
                out.text.push_str(tag);
                out.text.push('>');
            }
        }
    }
    out.text.push_str(&letters(rest));
    out
}

/// ตำแหน่งบนจอจากค่าตั้งท้ายบรรทัดเวลา เป็นเลขของ \\an · None คือล่างกลางตามปกติ
pub(super) fn place(settings: &str) -> Option<u8> {
    let of = |key: &str| {
        let found = settings
            .split_whitespace()
            .find_map(|s| s.strip_prefix(key));
        found.map(|v| v.split(',').next().unwrap_or(v))
    };
    let top = of("line:").is_some_and(|v| match v.strip_suffix('%') {
        Some(p) => p.parse::<f64>().is_ok_and(|p| p < 50.0),
        // เลขแถว นับจากบนเมื่อไม่ติดลบ
        None => v.parse::<i32>().is_ok_and(|n| (0..8).contains(&n)),
    });
    let side = match of("align:") {
        Some("start" | "left") => 1,
        Some("end" | "right") => 3,
        _ => 2,
    };
    let an = side + if top { 6 } else { 0 };
    (an != 2).then_some(an)
}

/// มีค่าตั้งที่ \\an เก็บไม่ได้ เช่น ตำแหน่งเป็นเปอร์เซ็นต์ ความกว้าง แนวตั้ง
pub(super) fn finer(settings: &str) -> bool {
    settings.split_whitespace().any(|s| {
        let line = s
            .strip_prefix("line:")
            .map(|v| v.split(',').next().unwrap_or(v));
        ["position:", "size:", "vertical:", "region:"]
            .iter()
            .any(|k| s.starts_with(k))
            || line.is_some_and(|v| !matches!(v, "0" | "0%" | "-1" | "100%" | "auto"))
    })
}

#[cfg(test)]
#[path = "vtt_tags_tests.rs"]
mod tests;
