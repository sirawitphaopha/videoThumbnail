//! อ่านข้อความที่ exe พิมพ์ เลขเฟรมที่ทำแล้วกับเหตุที่ล้ม (BUGS ข้อ 1154)
//! ความคืบหน้าแต่ละตัวเขียนคนละแบบและคั่นด้วย \r · อ่านไม่ออกใช้เลขเฟรมที่ ffmpeg ส่งเข้าท่อแทน ไม่ใช่ข้อผิดพลาด

/// เฟรมที่เข้ารหัสแล้ว
/// `8 frames: 2.60 fps` ของ x264 x265 · `[4.2%] 1/24 frames` · `1 Frames @ 13 FPS` · `Pass 1/1 frame 24/22` ของ aomenc ตัวหลังคือที่เขียนแล้ว · `encoded 14 frames` ของ rav1e
pub fn frames(line: &str) -> Option<u64> {
    let line = line.to_ascii_lowercase();
    let (before, after) = line.split_once("frame")?;
    // aomenc เขียนเลขรอบ 1/1 ไว้หน้าคำว่า frame จึงดูข้างหลังก่อน
    let behind = after
        .strip_prefix(' ')
        .and_then(|rest| rest.split_whitespace().next()?.split_once('/'))
        .and_then(|(_, written)| written.parse().ok());
    behind.or_else(|| {
        // ชิดคำว่า frame ด้วยเว้นวรรคเท่านั้น คำอย่าง b-frames ไม่ใช่จำนวนเฟรม
        let last = before.strip_suffix(' ')?.split_whitespace().next_back()?;
        last.split('/').next()?.parse().ok()
    })
}

/// คำที่บอกว่าบรรทัดนี้คือเหตุ · FLAW คือข้อผิดพลาดในตัวของ Patman
const SIGNS: [&str; 14] = [
    "[error]",
    "[flaw]",
    "svt-error",
    "error:",
    "fatal:",
    "unknown option",
    "unrecognized option",
    "unprocessed",
    "invalid",
    "must be",
    "out of range",
    "not supported",
    "failed",
    "can't",
];

/// บรรทัดที่บอกค่าที่ผิดตรง ๆ มีค่ากว่าบรรทัดแรก · aomenc บอกเลขภายในก่อนแล้วค่อยบอกชื่อค่ากับช่วง
const CLEAREST: [&str; 2] = ["out of range", "must be"];

/// บรรทัดนี้คือเหตุที่ล้ม ไม่ใช่ความคืบหน้าแม้มีเลขเฟรมอยู่ด้วย
pub fn blames(line: &str) -> bool {
    let low = line.to_ascii_lowercase();
    SIGNS.iter().any(|s| low.contains(s)) && !low.contains("[warn")
}

/// เหตุที่ตัวเข้ารหัสล้ม ตัดป้ายหน้าบรรทัดกับที่อยู่ของตัวมันออก · ไม่ได้พูดอะไรที่อ่านออกได้ None
pub fn complaint<'a>(lines: impl Iterator<Item = &'a String>) -> Option<String> {
    let bad: Vec<(&str, String)> = lines
        .filter(|l| blames(l))
        .map(|l| (l.as_str(), l.to_ascii_lowercase()))
        .collect();
    let clear = bad
        .iter()
        .find(|(_, low)| CLEAREST.iter().any(|c| low.contains(c)));
    let (line, _) = clear.or_else(|| bad.first())?;
    Some(bare(line).to_string())
}

/// ตัดป้ายอย่าง x265 [FLAW]: กับ C:\…\x265.exe: ที่อยู่หน้าข้อความ
fn bare(line: &str) -> &str {
    let line = line.trim();
    let after = |mark: &str| line.split_once(mark).map(|(_, rest)| rest);
    let text = after("]: ").or_else(|| after(".exe: ")).unwrap_or(line);
    let text = ["Error: ", "error: ", "Fatal: "]
        .iter()
        .find_map(|tag| text.strip_prefix(tag))
        .unwrap_or(text);
    text.trim().trim_end_matches(',').trim_end()
}

#[cfg(test)]
#[path = "said_tests.rs"]
mod tests;
