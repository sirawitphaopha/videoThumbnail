//! เหตุที่ตัวเข้ารหัสไม่ยอมทำงานเป็นประโยคไทย (BUGS ข้อ 1068 · รายงานข้อ 4.1 7.2.2)
//! ตัวแปลกลาง (app/tool_reason.rs) รู้จักเรื่องไฟล์กับไดรฟ์ แต่ไม่รู้จักเรื่องการ์ดจอกับค่าของตัวเข้ารหัส
//! ปล่อยให้แปลเองแล้วการ์ดจอที่ไม่มีในเครื่องขึ้นว่าโดนโปรแกรมกันไวรัสหยุด (เจอตอนลอง)
use super::codecs::Codec;
use super::proc::Failure;
use crate::app::tools::ToolFail;

/// บรรทัดที่ตามมาหลังเหตุจริง ไม่บอกอะไรเพิ่ม
const ECHOES: [&str; 6] = [
    "Nothing was written into output file",
    "Task finished with error",
    "Terminating thread with error",
    "Error sending frames to consumers",
    "Could not open encoder before EOF",
    "Conversion failed",
];

pub fn is_echo(line: &str) -> bool {
    ECHOES.iter().any(|e| line.contains(e))
}

fn known(why: impl Into<String>, line: &str) -> ToolFail {
    ToolFail {
        why: why.into(),
        detail: Some(line.trim().to_string()),
        known: true,
    }
}

/// รหัสที่ Windows ให้เมื่อโปรแกรมแตะหน่วยความจำผิดที่ 0xC0000005 · ffmpeg กับการ์ดจอล้มแบบนี้คือไดรเวอร์ล้มกลางทาง
/// ลองกับการ์ด AMD แล้วเกิดราวหนึ่งในร้อยครั้งกับค่าที่ใช้ได้ปกติ
const CRASHED: i32 = 0xC000_0005_u32 as i32;

/// ตัวเข้ารหัสของการ์ดจอล้มทั้งโปรแกรมเพราะไดรเวอร์ ไม่ใช่เพราะค่าที่ตั้ง
pub fn driver_fell(codec: &Codec, code: Option<i32>) -> bool {
    !codec.hardware.is_empty() && code == Some(CRASHED)
}

/// NVIDIA บอกค่าที่การ์ดทำไม่ได้ไว้ในคำเตือน บรรทัดที่ล้มจริงบอกแค่ว่าไม่เจอการ์ดที่ทำได้ · คำของ ffmpeg กับชื่อบนจอ (ลองกับ GTX 1650)
const CARD_LACKS: &[(&str, &str)] = &[
    ("Max B-frames", "bf"),
    ("B frame reference mode", "b_ref_mode"),
    ("Unidirectional B-Frames", "unidir_b"),
    ("Temporal AQ not supported", "temporal-aq"),
    ("Temporal filtering", "tf_level"),
    ("Lookahead level not supported", "lookahead_level"),
    ("RC lookahead not supported", "rc-lookahead"),
    ("Weighted Prediction not supported", "weighted_pred"),
    ("10 bit encode not supported", "ภาพ 10 บิต"),
    ("YUV444P not supported", "สีแบบ 4:4:4"),
    ("Lossless encoding not supported", "โหมด lossless"),
];

/// การ์ดไม่มีวงจรของชนิดภาพนี้เลย ล้มก่อนถึงค่าที่ตั้ง · ห้ามบอกให้ลองค่าอื่น คนใช้จะไล่แก้เปล่า ๆ
fn card_cannot(codec: &Codec, line: &str) -> ToolFail {
    let (card, format) = (codec.hardware, codec.format);
    known(
        format!("การ์ดจอ {card} ในเครื่องนี้เข้ารหัส {format} ไม่ได้ ใช้ตัวซีพียูแทน"),
        line,
    )
}

/// ค่าที่ตั้งไว้ตัวไหนที่การ์ดทำไม่ได้
fn card_lacks(codec: &Codec, warned: &[String]) -> Option<ToolFail> {
    if let Some(l) = warned.iter().find(|l| l.contains("Codec not supported")) {
        return Some(card_cannot(codec, l));
    }
    let (line, name) = warned.iter().find_map(|l| {
        let hit = CARD_LACKS.iter().find(|(words, _)| l.contains(words))?;
        Some((l, hit.1))
    })?;
    let most = line.rsplit_once("exceed ").map(|(_, n)| n.trim());
    let how = match most {
        Some(n) if n != "0" => format!("ได้ไม่เกิน {n}"),
        _ => "ไม่ได้ คืนค่านั้นแล้วลองใหม่".into(),
    };
    let (card, format) = (codec.hardware, codec.format);
    let why = format!("การ์ดจอ {card} ในเครื่องนี้ใช้ {name} กับ {format} {how}");
    Some(known(why, line))
}

/// เหตุจากรหัสจบของเครื่องมือก่อน แล้วค่อยดูข้อความ
pub fn of_failure(codec: &Codec, f: &Failure) -> Option<ToolFail> {
    if driver_fell(codec, f.code) {
        return Some(ToolFail {
            why: format!(
                "ไดรเวอร์การ์ดจอ {} ล้มกลางทาง ไม่ใช่เพราะค่าที่ตั้ง ลองใหม่อีกครั้ง ล้มซ้ำให้อัปเดตไดรเวอร์",
                codec.hardware
            ),
            detail: Some("0xC0000005".into()),
            known: true,
        });
    }
    let lacks = || card_lacks(codec, &f.warned);
    let on_card = codec.hardware == "NVIDIA";
    on_card
        .then(lacks)
        .flatten()
        .or_else(|| of(codec, &f.lines))
}

/// lines คือข้อผิดพลาดที่ตัดป้ายหน้าบรรทัดแล้ว · None คือไม่ใช่เรื่องของตัวเข้ารหัส ให้ตัวแปลกลางแปล
pub fn of(codec: &Codec, lines: &[String]) -> Option<ToolFail> {
    let find = |words: &[&str]| {
        lines
            .iter()
            .find(|l| words.iter().any(|w| l.contains(w)))
            .map(String::as_str)
    };
    let card = codec.hardware;
    if !card.is_empty() {
        if let Some(l) = find(&[
            "Cannot load nv",
            "Cannot load amf",
            "Cannot init CUDA",
            "DLL amfrt",
        ]) {
            return Some(known(format!("ไม่เจอไดรเวอร์การ์ดจอ {card} ในเครื่องนี้"), l));
        }
        if let Some(l) = find(&["MFX session", "libmfx", "No device available"]) {
            return Some(known(format!("ไม่เจอการ์ดจอ {card} ที่ใช้เข้ารหัสได้ในเครื่องนี้"), l));
        }
        if let Some(l) = find(&[
            "drivers versions lower than",
            "minimum required Nvidia driver",
        ]) {
            return Some(known(
                format!("ไดรเวอร์การ์ดจอ {card} เก่าเกินไปสำหรับค่านี้ อัปเดตไดรเวอร์ก่อน"),
                l,
            ));
        }
        if let Some(l) = find(&[
            "OpenEncodeSessionEx failed: out of memory",
            "incompatible client key",
        ]) {
            return Some(known(
                format!("การ์ดจอ {card} เข้ารหัสพร้อมกันเต็มจำนวนแล้ว รอเรื่องอื่นเสร็จก่อน"),
                l,
            ));
        }
        if let Some(l) = find(&["CreateComponent"]) {
            return Some(card_cannot(codec, l));
        }
        if let Some(l) = find(&[
            "No capable devices",
            "not supported",
            "Error while opening encoder",
        ]) {
            return Some(known(
                format!(
                    "การ์ดจอ {card} ในเครื่องนี้เข้ารหัส {} ด้วยค่าที่ตั้งไม่ได้ ลองค่าอื่น หรือใช้ตัวซีพียู",
                    codec.format
                ),
                l,
            ));
        }
    }
    let opening = find(&[
        "Error while opening encoder",
        "Error parsing option",
        "Unrecognized option",
    ])?;
    // เหตุจริงอยู่บรรทัดแรก บรรทัดนี้แค่บอกว่าเปิดไม่ได้
    let first = lines.first().map_or(opening, String::as_str);
    Some(ToolFail {
        why: format!("{} ไม่รับค่าที่ตั้งไว้", codec.label),
        detail: Some(first.trim().to_string()),
        known: false,
    })
}

#[cfg(test)]
#[path = "why_tests.rs"]
mod tests;
