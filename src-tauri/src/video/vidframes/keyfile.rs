//! อ่านและเขียนไฟล์ keyframe ตาม keyframe.cpp ของ Aegisub (แบ่งจาก vidframes.rs BUGS ข้อ 850)

/// ไฟล์แบบนับเฟรมทีละบรรทัด · บรรทัดที่บอกชนิด I คือ keyframe P กับ B คือเฟรมธรรมดา บรรทัดอื่นไม่นับ
pub(super) fn enumerated(lines: &[&str], f: fn(&str) -> Option<char>) -> Vec<i64> {
    let mut count = 0i64;
    let mut v = Vec::new();
    for l in lines {
        match f(l).map(|c| c.to_ascii_lowercase()) {
            Some('i') => {
                v.push(count);
                count += 1;
            }
            Some('p') | Some('b') => count += 1,
            _ => {}
        }
    }
    v
}

pub(super) fn xvid(l: &str) -> Option<char> {
    l.chars().next()
}

/// DivX หา I ก่อน ไม่เจอค่อยหา P แล้ว B ทั้งบรรทัด (ลำดับเดียวกับ Aegisub)
pub(super) fn divx(l: &str) -> Option<char> {
    ['I', 'P', 'B'].into_iter().find(|c| l.contains(*c))
}

pub(super) fn x264(l: &str) -> Option<char> {
    let p = l.find("type:")?;
    l[p + 5..].chars().next()
}

/// อ่านไฟล์ keyframe · คืนเลขเฟรมเรียงจากน้อยไปมาก ไม่ซ้ำ (Aegisub ไม่เรียง แต่เส้นบนกราฟกับตัวดูดติดต้องเรียง)
pub fn load_keys(text: &str) -> Result<Vec<u32>, String> {
    let text = text.strip_prefix('\u{feff}').unwrap_or(text);
    let lines: Vec<&str> = text
        .split('\n')
        .map(|l| l.strip_suffix('\r').unwrap_or(l))
        .collect();
    let header = lines.first().copied().unwrap_or("");
    let rest = &lines[1.min(lines.len())..];
    let v: Vec<i64> = if header == "# keyframe format v1" {
        // บรรทัดถัดไปคือ fps ตามด้วยตัวเลข (Aegisub อ่านแล้วไม่ใช้) ที่เหลือบรรทัดละเลขเฟรม บรรทัดที่ไม่ใช่ตัวเลขข้าม
        rest.iter()
            .skip(1)
            .filter_map(|l| l.trim().parse::<i64>().ok())
            .collect()
    } else if header.starts_with("# XviD 2pass stat file")
        || header.starts_with("# ffmpeg 2-pass log file, using xvid codec")
        || header.starts_with("# avconv 2-pass log file, using xvid codec")
    {
        enumerated(rest, xvid)
    } else if header.starts_with("##map version") {
        enumerated(rest, divx)
    } else if header.starts_with("#options:") {
        enumerated(rest, x264)
    } else if header.starts_with("# WWXD log file, using qpfile format") {
        let mut v = Vec::new();
        for l in rest {
            if l.is_empty() || l.starts_with('#') {
                continue;
            }
            let mut it = l.split_whitespace();
            let (Some(n), Some(k)) = (it.next().and_then(|n| n.parse::<i64>().ok()), it.next())
            else {
                return Err("ไฟล์ WWXD ไม่ได้เขียนแบบ qpfile อ่านเลขเฟรมไม่ได้".into());
            };
            if k.starts_with('I') {
                v.push(n);
            }
        }
        v
    } else {
        return Err(
            "ไม่รู้จักไฟล์ keyframe แบบนี้ เปิดได้เฉพาะไฟล์ของ Aegisub, XviD, DivX, x264 และ WWXD".into(),
        );
    };
    let mut v: Vec<u32> = v
        .into_iter()
        .filter(|&n| n >= 0 && n <= u32::MAX as i64)
        .map(|n| n as u32)
        .collect();
    v.sort_unstable();
    v.dedup();
    Ok(v)
}

/// ไฟล์ keyframe แบบ Aegisub v1 (fps เขียนเป็น 0 แบบที่ Aegisub เขียน)
pub fn keys_text(keys: &[u32]) -> String {
    let mut s = String::from("# keyframe format v1\nfps 0\n");
    for k in keys {
        s.push_str(&k.to_string());
        s.push('\n');
    }
    s
}
