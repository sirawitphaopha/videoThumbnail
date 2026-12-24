//! ข้อมูลรายเฟรมในสตรีม AV1 (BUGS ข้อ 1169) · ทั้ง Dolby Vision และ HDR10+ อยู่ใน OBU ข้อมูลประกอบแบบ T.35
//! ใส่ไว้หน้าหัวเฟรมที่ขึ้นจอ ตัวเล่นผูกข้อมูลกับเฟรมถัดจากมัน เฟรมที่ซ่อนไว้ให้เฟรมอื่นอ้างถึงจึงต้องไม่โดน
use dolby_vision::av1::convert_regular_rpu_to_av1_payload;
use dolby_vision::rpu::dovi_rpu::DoviRpu;

use super::{Meta, is_plus};

const FRAME_HEADER: u8 = 3;
const METADATA: u8 = 5;
const FRAME: u8 = 6;
/// ข้อมูลประกอบแบบขึ้นทะเบียน T.35
const REGISTERED: u64 = 4;
/// สหรัฐ ทะเบียนที่ทั้งสองแบบใช้
const COUNTRY: u8 = 0xb5;
const DOLBY: [u8; 7] = [COUNTRY, 0x00, 0x3b, 0x00, 0x00, 0x08, 0x00];

/// หน่วยหนึ่งของสตรีม · whole รวมหัว body เฉพาะเนื้อ
struct Obu<'a> {
    kind: u8,
    whole: &'a [u8],
    body: &'a [u8],
}

/// เลขความยาวไม่คงที่ของ AV1 ไบต์ละเจ็ดบิต
fn number(data: &[u8]) -> Option<(u64, &[u8])> {
    let mut value = 0;
    for (i, b) in data.iter().enumerate().take(8) {
        value |= u64::from(b & 0x7f) << (7 * i);
        if b & 0x80 == 0 {
            return Some((value, data.get(i + 1..)?));
        }
    }
    None
}

fn put_number(out: &mut Vec<u8>, mut value: usize) {
    loop {
        let low = (value & 0x7f) as u8;
        value >>= 7;
        if value == 0 {
            out.push(low);
            return;
        }
        out.push(low | 0x80);
    }
}

/// แยกหน่วยของเฟรมหนึ่ง · หน่วยสุดท้ายไม่จดความยาวได้ กินถึงท้าย
fn split(mut data: &[u8]) -> Option<Vec<Obu<'_>>> {
    let mut all = vec![];
    while let Some(head) = data.first() {
        let skip = if head & 0x04 == 0 { 1 } else { 2 };
        let after = data.get(skip..)?;
        let (body, rest) = if head & 0x02 == 0 {
            (after, &[][..])
        } else {
            let (size, after) = number(after)?;
            after.split_at_checked(usize::try_from(size).ok()?)?
        };
        let whole = data.get(..data.len() - rest.len())?;
        all.push(Obu {
            kind: (head >> 3) & 0x0f,
            whole,
            body,
        });
        data = rest;
    }
    Some(all)
}

/// ก้อน T.35 ข้างในหน่วยข้อมูลประกอบ ตัดบิตปิดท้ายออกแล้ว
fn registered<'a>(o: &Obu<'a>) -> Option<&'a [u8]> {
    let (what, text) = number(o.body).filter(|_| o.kind == METADATA)?;
    let end = text.iter().rposition(|b| *b != 0)?;
    text.get(..end).filter(|_| what == REGISTERED)
}

fn is_dolby(text: &[u8]) -> bool {
    text.starts_with(&DOLBY)
}

/// เฟรมนี้ขึ้นจอ อ่านจากบิตแรก ๆ ของหัวเฟรม แสดงเฟรมที่ถอดไว้แล้ว หรือเฟรมใหม่ที่ให้แสดงเลย
fn on_screen(o: &Obu) -> bool {
    matches!(o.kind, FRAME_HEADER | FRAME) && o.body.first().is_some_and(|b| b & 0x90 != 0)
}

/// ข้อมูลของเฟรมหนึ่ง · อ่านหน่วยไม่ออกถือว่าไม่มี
pub fn read(data: &[u8]) -> Meta {
    let mut found = Meta::default();
    for o in split(data).unwrap_or_default() {
        let Some(text) = registered(&o) else { continue };
        if is_plus(text) {
            found.plus = Some(text.to_vec());
        } else if is_dolby(text) {
            found.rpu = DoviRpu::parse_itu_t35_dovi_metadata_obu(text)
                .and_then(|rpu| rpu.write_rpu())
                .ok();
        }
    }
    found
}

/// หน่วยข้อมูลประกอบใหม่จากก้อน T.35
fn metadata(text: &[u8]) -> Vec<u8> {
    let mut out = vec![(METADATA << 3) | 0x02];
    put_number(&mut out, text.len() + 2);
    out.push(REGISTERED as u8);
    out.extend(text);
    out.push(0x80);
    out
}

/// เฟรมเดิมที่ใส่ข้อมูลใหม่แล้ว · ของเดิมชนิดเดียวกันถูกแทน · อ่านหน่วยไม่ออกหรือไม่มีเฟรมที่ขึ้นจอได้ None
pub fn rebuilt(data: &[u8], meta: &Meta) -> Option<Vec<u8>> {
    let units = split(data)?;
    let shown = units.iter().position(on_screen)?;
    let mut fresh = vec![];
    if let Some(rpu) = &meta.rpu {
        let mut text = vec![COUNTRY];
        text.extend(convert_regular_rpu_to_av1_payload(rpu).ok()?);
        fresh.extend(metadata(&text));
    }
    if let Some(text) = &meta.plus {
        fresh.extend(metadata(text));
    }
    let mut out = Vec::with_capacity(data.len() + fresh.len());
    for (i, o) in units.iter().enumerate() {
        if i == shown {
            out.append(&mut fresh);
        }
        let old = registered(o).is_some_and(|text| {
            (meta.plus.is_some() && is_plus(text)) || (meta.rpu.is_some() && is_dolby(text))
        });
        if !old {
            out.extend(o.whole);
        }
    }
    Some(out)
}

#[cfg(test)]
#[path = "av1_tests.rs"]
mod tests;
