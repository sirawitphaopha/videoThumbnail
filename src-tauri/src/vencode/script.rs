//! เนื้อไฟล์ .ass ที่จะวาดลงภาพ (BUGS ข้อ 1074) · ไม่เรียกเครื่องมือเอง เทสป้อนข้อความได้ตรง ๆ
//! ซับ ASS เขียนตำแหน่งเทียบกับภาพเต็มรวมขอบดำ ตัดขอบแล้วป้ายที่วางไว้ตรงของในภาพจะเลื่อน จึงเลื่อนพิกัดตามที่ตัด
//! บทพูดที่ไม่ได้วางตำแหน่งยังอยู่ขอบล่างของภาพที่เหลือ ขนาดตัวหนังสือเท่าเดิมเทียบกับภาพ
use super::filters::Size;
use super::picture::{Borders, TextMark};
use crate::subtitle::pgs::set_matrix_none;
use crate::subtitle::subdoc::{Item, SubDoc, parse_doc, render, to_ass};

/// ซับพร้อมวาดบนผืนขนาด canvas · whole คือภาพก่อนตัดขอบ gone คือส่วนที่ตัดออก · ไม่มีบรรทัดซับได้ None
pub fn page(
    bytes: &[u8],
    hint: &str,
    canvas: Size,
    whole: Size,
    gone: Option<Borders>,
) -> Option<String> {
    let mut doc = parse_doc(bytes, hint, None);
    if doc.events.iter().all(|e| e.comment) {
        return None;
    }
    if doc.kind == "ass" || doc.kind == "ssa" {
        if let Some(gone) = gone {
            follow_crop(&mut doc, whole, gone);
        }
    } else {
        doc = to_ass(&doc, (canvas.w, canvas.h));
        // สูตรคิดจากความสูงภาพ วิดีโอแนวตั้งสูงมาก ตัวหนังสือจะล้นข้าง ใช้ด้านสั้นแทน
        if canvas.h > canvas.w {
            for style in &mut doc.styles {
                if let Some(size) = style.fields.get_mut(2) {
                    *size = (f64::from(canvas.w) * 0.065).round().to_string();
                }
            }
        }
        set_matrix_none(&mut doc);
    }
    Some(render(&doc))
}

/// ผืนของสคริปต์ PlayResX PlayResY
fn play_res(doc: &SubDoc, key: &str) -> Option<f64> {
    doc.skeleton.iter().find_map(|item| match item {
        Item::Line { t, .. } => t
            .trim()
            .strip_prefix(key)?
            .strip_prefix(':')?
            .trim()
            .parse()
            .ok()
            .filter(|v: &f64| *v > 0.0),
        _ => None,
    })
}

fn set_play_res(doc: &mut SubDoc, key: &str, to: f64) {
    for item in &mut doc.skeleton {
        if let Item::Line { t, .. } = item
            && t.trim().starts_with(&format!("{key}:"))
        {
            *t = format!("{key}: {:.0}", to.max(1.0));
        }
    }
}

/// ระยะที่เลื่อน หน่วยของสคริปต์
#[derive(Clone, Copy)]
struct Shift {
    x: f64,
    y: f64,
}

fn follow_crop(doc: &mut SubDoc, whole: Size, gone: Borders) {
    // ไม่บอกผืน ตัววาดใช้ 384 × 288 ซึ่งไม่ผูกกับขนาดภาพ เลื่อนให้ไม่ได้
    let (Some(rx), Some(ry)) = (play_res(doc, "PlayResX"), play_res(doc, "PlayResY")) else {
        return;
    };
    let (kx, ky) = (
        rx / f64::from(whole.w.max(1)),
        ry / f64::from(whole.h.max(1)),
    );
    set_play_res(doc, "PlayResX", rx - kx * f64::from(gone.across()));
    set_play_res(doc, "PlayResY", ry - ky * f64::from(gone.down()));
    let by = Shift {
        x: kx * f64::from(gone.left),
        y: ky * f64::from(gone.top),
    };
    for event in &mut doc.events {
        if event.text.contains('\\') {
            event.text = moved(&event.text, by);
        }
    }
}

/// แท็กที่มีพิกัดบนผืน
const PLACED: [&str; 5] = ["pos", "move", "org", "clip", "iclip"];

fn moved(text: &str, by: Shift) -> String {
    let mut out = String::with_capacity(text.len());
    let mut rest = text;
    while let Some((before, tag)) = rest.split_once('\\') {
        out.push_str(before);
        out.push('\\');
        let placed = PLACED.iter().find_map(|name| {
            let (args, after) = tag.strip_prefix(name)?.strip_prefix('(')?.split_once(')')?;
            Some((*name, args, after))
        });
        rest = match placed {
            Some((name, args, after)) => {
                out.extend([name, "(", &moved_args(name, args, by), ")"]);
                after
            }
            None => tag,
        };
    }
    out + rest
}

/// move สองคู่แรกเป็นตำแหน่ง ที่เหลือเป็นเวลา · clip แบบสี่เลขเป็นกรอบ แบบอื่นเป็นลายเส้นที่มีตัวคูณนำหน้าได้
fn moved_args(tag: &str, args: &str, by: Shift) -> String {
    let parts: Vec<&str> = args.split(',').collect();
    let drawing = tag.ends_with("clip") && parts.len() != 4;
    if drawing {
        let (scale, shape) = match parts.as_slice() {
            [scale, shape] => (scale.trim().parse().unwrap_or(1), *shape),
            _ => (1, args),
        };
        let zoom = f64::from(1u32 << i32::saturating_sub(scale, 1).clamp(0, 10));
        let big = Shift {
            x: by.x * zoom,
            y: by.y * zoom,
        };
        let shape = shift_numbers(shape.split_whitespace(), big).join(" ");
        return match parts.as_slice() {
            [scale, _] => format!("{scale},{shape}"),
            _ => shape,
        };
    }
    let places = if tag == "move" { 4 } else { parts.len() };
    let (at, rest) = parts.split_at(places.min(parts.len()));
    let mut out = shift_numbers(at.iter().copied(), by);
    out.extend(rest.iter().map(ToString::to_string));
    out.join(",")
}

/// เลขสลับกันเป็น x กับ y ตัวที่ไม่ใช่เลขคงเดิม
fn shift_numbers<'a>(words: impl Iterator<Item = &'a str>, by: Shift) -> Vec<String> {
    let mut across = true;
    words
        .map(|word| {
            let Ok(n) = word.trim().parse::<f64>() else {
                return word.to_string();
            };
            let moved = n - if across { by.x } else { by.y };
            across = !across;
            let text = format!("{moved:.3}");
            text.trim_end_matches('0').trim_end_matches('.').into()
        })
        .collect()
}

/// ข้อความที่ผู้ใช้พิมพ์ อยู่บนภาพทั้งเรื่อง · size ความสูงตัวหนังสือ ink สี 0xRRGGBB
pub fn caption(mark: &TextMark, canvas: Size, size: f64, ink: &str) -> String {
    let align = match mark.corner.as_str() {
        "tl" => 7,
        "tr" => 9,
        "bl" => 1,
        "center" => 5,
        _ => 3,
    };
    let edge = (f64::from(canvas.short()) * 0.03).round();
    let border = (size / 14.0).max(1.0);
    // สีของโปรแกรมใช้เทาหรือขาวเท่านั้น อ่านจากหน้าหรือหลังได้ค่าเดียวกัน
    let color = ink.trim_start_matches("0x");
    let text = mark
        .value
        .trim()
        // ตัวอักษรที่เป็นคำสั่งของ ASS ต้องขึ้นเป็นตัวมันเอง ใส่ตัวเว้นความกว้างศูนย์คั่นหลัง \
        .replace('\\', "\\\u{200B}")
        .replace('{', "\\{")
        .replace('}', "\\}")
        .replace("\r\n", "\\N")
        .replace('\n', "\\N");
    format!(
        "[Script Info]\nScriptType: v4.00+\nWrapStyle: 0\nScaledBorderAndShadow: yes\nYCbCr Matrix: None\nPlayResX: {w}\nPlayResY: {h}\n\n\
         [V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, OutlineColour, BackColour, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV\n\
         Style: Caption,Leelawadee UI,{size},&H00{color},&H00000000,&H00000000,1,{border:.1},0,{align},{edge},{edge},{edge}\n\n\
         [Events]\nFormat: Layer, Start, End, Style, Text\nDialogue: 0,0:00:00.00,99:59:59.99,Caption,{text}\n",
        w = canvas.w,
        h = canvas.h,
    )
}

#[cfg(test)]
#[path = "script_tests.rs"]
mod tests;
