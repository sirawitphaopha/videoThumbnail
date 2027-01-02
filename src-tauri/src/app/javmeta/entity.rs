//! ถอดรหัส HTML ที่ค้างในข้อความ เช่น &amp; เป็น & ก่อนเก็บลงคลัง (BUGS ข้อ 1327)
//! บางเว็บแปลงรหัสซ้ำสองชั้น ตัวแกะหน้าเว็บถอดชั้นเดียวจึงเหลือค้างในชื่อเรื่อง · ทุกทางที่ข้อมูลเข้าคลังผ่านที่นี่ เว็บใหม่ไม่ต้องกันเอง
//! ถอดเฉพาะรหัสที่รู้จัก เครื่องหมาย & ที่อยู่เดี่ยว ๆ คงไว้ · ไม่แตะช่องลิงก์ เพราะ & ในลิงก์มีความหมาย

use super::JavMeta;

/// เว็บแปลงซ้ำไม่เกินสองชั้น เผื่ออีกหนึ่ง
const LAYERS: usize = 3;

/// ตัวอักษรของรหัสที่อยู่ระหว่าง & กับ ; เช่น amp #39 #x27
fn symbol(name: &str) -> Option<char> {
    match name {
        "amp" => Some('&'),
        "lt" => Some('<'),
        "gt" => Some('>'),
        "quot" => Some('"'),
        "apos" => Some('\''),
        "nbsp" => Some(' '),
        "hellip" => Some('…'),
        "middot" => Some('·'),
        "bull" => Some('•'),
        "times" => Some('×'),
        "hearts" => Some('♥'),
        "ndash" => Some('–'),
        "mdash" => Some('—'),
        "lsquo" => Some('‘'),
        "rsquo" => Some('’'),
        "ldquo" => Some('“'),
        "rdquo" => Some('”'),
        _ => {
            let number = name.strip_prefix('#')?;
            let code = match number.strip_prefix(['x', 'X']) {
                Some(hex) => u32::from_str_radix(hex, 16),
                None => number.parse(),
            };
            char::from_u32(code.ok()?).filter(|c| !c.is_control() || *c == '\n')
        }
    }
}

fn peel(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut rest = s;
    while let Some((head, tail)) = rest.split_once('&') {
        out.push_str(head);
        let found = tail
            .split_once(';')
            .and_then(|(name, after)| Some((symbol(name)?, after)));
        if let Some((c, after)) = found {
            out.push(c);
            rest = after;
        } else {
            out.push('&');
            rest = tail;
        }
    }
    out.push_str(rest);
    out
}

/// ข้อความที่คนอ่าน ไม่มีรหัส HTML ค้าง
pub(crate) fn plain(s: &str) -> String {
    let mut now = s.to_string();
    for _ in 0..LAYERS {
        if !now.contains('&') {
            break;
        }
        now = peel(&now);
    }
    now
}

/// ถอดทุกช่องที่เป็นข้อความของเรื่องหนึ่ง
pub(crate) fn fix(m: &mut JavMeta) {
    let people = m.actresses.iter_mut().flat_map(|a| {
        [&mut a.name, &mut a.romaji, &mut a.kanji, &mut a.kana]
            .into_iter()
            .chain(&mut a.aliases)
    });
    let texts = [
        &mut m.title_orig,
        &mut m.title_en,
        &mut m.studio,
        &mut m.label,
        &mut m.series,
        &mut m.studio_en,
        &mut m.label_en,
        &mut m.series_en,
        &mut m.director,
        &mut m.plot,
    ];
    for s in texts.into_iter().chain(&mut m.tags).chain(people) {
        if s.contains('&') {
            *s = plain(s);
        }
    }
}

#[cfg(test)]
#[path = "entity_tests.rs"]
mod tests;
