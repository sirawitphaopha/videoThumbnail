//! ช่องข้อมูลที่ .nfo แบบ Javinizer ต้องใช้ (AUDIT-2026-12-12 ข้อ 70 · BUGS ข้อ 464.1 พี่กันตอบ "ทำ")
//! แต่ละเว็บเขียนความยาวกับคะแนนคนละแบบ ตัวนี้แปลงเป็นแบบเดียว ความยาวเป็นนาทีล้วน คะแนนเต็ม 10 ทศนิยมหนึ่งตำแหน่ง
//! ห้ามใช้ unsafe / unwrap / expect

/// ความยาวเป็นนาที · "120分鐘" "120 minute(s)" "120min" "02:00:00" "1:58" (ชั่วโมง:นาที) · อ่านไม่ได้คืนว่าง
pub fn minutes_of(text: &str) -> String {
    let t = text.trim();
    let nums: Vec<u32> = t
        .split(|c: char| !c.is_ascii_digit())
        .filter(|s| !s.is_empty())
        .filter_map(|s| s.parse().ok())
        .collect();
    // นับเป็นชั่วโมง:นาทีเมื่อมีเลขติดโคลอนทั้งสองข้าง "Length: 120 min (Bonus 30 min)" ไม่ใช่ 120 ชั่วโมง · คูณบวกแบบไม่ล้น (Gemini ชี้ BUGS ข้อ 559)
    let colon = t
        .as_bytes()
        .windows(3)
        .any(|w| w[0].is_ascii_digit() && w[1] == b':' && w[2].is_ascii_digit());
    let hm = |h: u32, m: u32| h.saturating_mul(60).saturating_add(m);
    let mins = match (colon, nums.as_slice()) {
        (true, [h, m, _s, ..]) => hm(*h, *m),
        (true, [h, m]) => hm(*h, *m),
        (_, [m, ..]) => *m,
        _ => 0,
    };
    // หนังยาวเกิน 24 ชั่วโมงถือว่าอ่านผิด (เลขปี เลขรหัส)
    if mins == 0 || mins > 1440 {
        String::new()
    } else {
        mins.to_string()
    }
}

/// คะแนนเต็ม 10 จากเลขแรกในข้อความ เทียบกับคะแนนเต็มของเว็บ (JavDB กับ FANZA เต็ม 5 · JavLibrary เต็ม 10)
/// "4.37, by 120 users" กับเต็ม 5 ได้ 8.7 · "(7.80)" กับเต็ม 10 ได้ 7.8 · ไม่มีเลข เลขศูนย์ หรือเกินคะแนนเต็ม คืนว่าง
pub fn rating10(text: &str, full: f32) -> String {
    let mut num = String::new();
    let mut seen_dot = false;
    for c in text.chars() {
        if c.is_ascii_digit() {
            num.push(c);
        } else if c == '.' && !num.is_empty() && !seen_dot {
            seen_dot = true;
            num.push(c);
        } else if !num.is_empty() {
            break;
        }
    }
    let Ok(v) = num.trim_end_matches('.').parse::<f32>() else {
        return String::new();
    };
    if !v.is_finite() || !full.is_finite() || v <= 0.0 || full <= 0.0 || v > full {
        return String::new();
    }
    format!("{:.1}", v / full * 10.0)
}

/// ปีจากวันออก YYYY-MM-DD
pub fn year_of(date: &str) -> String {
    let y: String = date.trim().chars().take(4).collect();
    if y.len() == 4 && y.chars().all(|c| c.is_ascii_digit()) {
        y
    } else {
        String::new()
    }
}

/// วันที่แบบ ปปปป-ดด-วว จากข้อความที่ขึ้นต้นด้วยปี คั่นด้วยอะไรก็ได้ เช่น 2023/3/21 10:00
/// ไม่ใช่วันที่จริงได้ค่าว่าง (----/--/-- N/A 0000-00-00 2023-02-30) · ทุกเว็บใช้ตัวนี้ (BUGS ข้อ 1534)
pub(super) fn real_date(text: &str) -> String {
    let mut parts = text.trim().split(|c: char| !c.is_ascii_digit());
    let mut next = || parts.next().and_then(|n| n.parse::<u32>().ok());
    match (next(), next(), next()) {
        (Some(y), Some(m), Some(d))
            if (1900..=2100).contains(&y) && (1..=days_in(y, m)).contains(&d) =>
        {
            format!("{y}-{m:02}-{d:02}")
        }
        _ => String::new(),
    }
}

/// เดือนนี้มีกี่วัน เดือนที่ไม่มีจริงได้ศูนย์
pub(super) fn days_in(year: u32, month: u32) -> u32 {
    let leap = year.is_multiple_of(4) && !year.is_multiple_of(100) || year.is_multiple_of(400);
    match month {
        2 if leap => 29,
        2 => 28,
        4 | 6 | 9 | 11 => 30,
        1..=12 => 31,
        _ => 0,
    }
}

/// ตัดรหัสหนังที่เว็บเขียนนำหน้าชื่อเรื่อง
pub(super) fn without_code(title: &str, code: &str) -> String {
    let title = title.trim();
    let rest = title
        .get(..code.len())
        .filter(|head| !code.is_empty() && head.eq_ignore_ascii_case(code))
        .and_then(|_| title.get(code.len()..));
    rest.unwrap_or(title).trim().to_string()
}

/// ชื่อเรื่องลงช่องไหน (ญี่ปุ่น, อังกฤษ) · มีอักษรญี่ปุ่นเป็นชื่อญี่ปุ่น นอกนั้นเป็นชื่ออังกฤษ
/// หน้า /en/ ของ JavLibrary เขียนชื่ออังกฤษ เดิมอ่านจากหน้าต่างเว็บแล้วไปทับช่องชื่อญี่ปุ่น ช่องอังกฤษว่าง (BUGS ข้อ 588.2 1526)
pub(super) fn by_language(title: String) -> (String, String) {
    let japanese = |c| matches!(c, '\u{3040}'..='\u{30FF}' | '\u{4E00}'..='\u{9FFF}');
    if title.chars().any(japanese) {
        (title, String::new())
    } else {
        (String::new(), title)
    }
}

#[cfg(test)]
#[path = "fields_tests.rs"]
mod tests;
