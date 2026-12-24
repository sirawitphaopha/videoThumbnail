//! ข้อมูลรายเฟรมในสตรีม H.265 (BUGS ข้อ 1169) · Dolby Vision อยู่ใน NAL ชนิด 62 ท้ายเฟรม HDR10+ อยู่ในข้อความ SEI หน้าเฟรม
//! ตำแหน่งที่ใส่กลับตรงกับที่ dovi_tool กับ hdr10plus_tool ใส่ · ไม่แตะตัวภาพแม้ไบต์เดียว
use dolby_vision::utils::{
    add_start_code_emulation_prevention_3_byte as escape,
    clear_start_code_emulation_prevention_3_byte as unescape,
};

use super::{Meta, is_plus};

const SEI_BEFORE: u8 = 39;
const RPU: u8 = 62;
/// ชั้นเสริมของโปรไฟล์ 7
const EXTRA_LAYER: u8 = 63;
/// จบลำดับภาพกับจบสตรีม ต้องอยู่ท้ายสุดเสมอ
const LAST: [u8; 2] = [36, 37];
/// ข้อความ SEI แบบขึ้นทะเบียน T.35
const REGISTERED: u32 = 4;

fn kind(nal: &[u8]) -> u8 {
    nal.first().map_or(0, |b| (b >> 1) & 0x3f)
}

/// ชิ้นของภาพจริง ไม่ใช่หัวหรือข้อมูลประกอบ
fn is_picture(nal: &[u8]) -> bool {
    kind(nal) < 32
}

/// แยก NAL จากสตรีมที่คั่นด้วยรหัสเริ่ม 00 00 01
pub fn split_marked(data: &[u8]) -> Vec<&[u8]> {
    let mut starts = vec![];
    let mut at = 0;
    while let Some(three) = data.get(at..at + 3) {
        if three == [0, 0, 1] {
            starts.push(at + 3);
            at += 3;
        } else {
            at += 1;
        }
    }
    let ends = starts
        .iter()
        .skip(1)
        .map(|next| next - 3)
        .chain([data.len()]);
    starts
        .iter()
        .zip(ends)
        .filter_map(|(from, to)| {
            let nal = data.get(*from..to)?;
            // รหัสเริ่มแบบสี่ไบต์มีศูนย์นำหน้าอีกตัว NAL เองไม่มีวันจบด้วยศูนย์
            let used = nal.iter().rposition(|b| *b != 0)? + 1;
            nal.get(..used)
        })
        .collect()
}

/// แยก NAL ที่มีความยาวนำหน้า แบบที่อยู่ใน MP4 · width คือความยาวใช้กี่ไบต์ · ความยาวไม่ลงตัวได้ None
pub fn split_sized(mut data: &[u8], width: usize) -> Option<Vec<&[u8]>> {
    let mut all = vec![];
    while !data.is_empty() {
        let (head, rest) = data.split_at_checked(width)?;
        let size = head
            .iter()
            .fold(0usize, |sum, b| (sum << 8) | usize::from(*b));
        let (nal, after) = rest.split_at_checked(size)?;
        all.push(nal);
        data = after;
    }
    Some(all)
}

/// ข้อความใน SEI ทีละข้อความ ชนิดกับเนื้อ · ข้อความที่ยาวเกินที่มีจริงไม่นับ
fn messages(nal: &[u8]) -> Vec<(u32, Vec<u8>)> {
    let body = unescape(nal.get(2..).unwrap_or_default());
    // บิตปิดท้ายอยู่หลังข้อความสุดท้าย
    let end = body.iter().rposition(|b| *b != 0).unwrap_or(0);
    let mut rest = body.get(..end).unwrap_or_default();
    let mut all = vec![];
    while !rest.is_empty() {
        let Some((what, after)) = long_number(rest) else {
            break;
        };
        let Some((size, after)) = long_number(after) else {
            break;
        };
        let Some((text, after)) = after.split_at_checked(size as usize) else {
            break;
        };
        all.push((what, text.to_vec()));
        rest = after;
    }
    all
}

/// เลขของ SEI ไบต์ 255 แปลว่ายังมีต่อ
fn long_number(data: &[u8]) -> Option<(u32, &[u8])> {
    let full = data.iter().take_while(|b| **b == 0xff).count();
    let last = *data.get(full)?;
    let value = u32::try_from(full).ok()?.checked_mul(255)? + u32::from(last);
    Some((value, data.get(full + 1..)?))
}

fn put_long_number(out: &mut Vec<u8>, value: usize) {
    out.extend(std::iter::repeat_n(0xff, value / 255));
    out.push((value % 255) as u8);
}

/// SEI ก้อนใหม่จากข้อความที่ให้
fn sei(all: &[(u32, Vec<u8>)]) -> Vec<u8> {
    let mut body = vec![];
    for (what, text) in all {
        put_long_number(&mut body, *what as usize);
        put_long_number(&mut body, text.len());
        body.extend(text);
    }
    body.push(0x80);
    escape(&mut body);
    let mut nal = vec![SEI_BEFORE << 1, 1];
    nal.append(&mut body);
    nal
}

fn carries_plus((what, text): &(u32, Vec<u8>)) -> bool {
    *what == REGISTERED && is_plus(text)
}

/// ข้อมูลของเฟรมที่ประกอบด้วย NAL พวกนี้
pub fn read(nals: &[&[u8]]) -> Meta {
    let mut found = Meta::default();
    for nal in nals {
        match kind(nal) {
            RPU => found.rpu = nal.get(2..).map(unescape),
            SEI_BEFORE => {
                let plus = messages(nal).into_iter().find(carries_plus);
                found.plus = plus.map(|(_, text)| text).or(found.plus);
            }
            _ => {}
        }
    }
    found
}

/// SEI เดิมที่เอาข้อความ HDR10+ ออกแล้ว · ไม่มี HDR10+ อยู่ข้างในคืนไบต์เดิม ไม่เหลือข้อความได้ None
fn without_plus(nal: &[u8]) -> Option<Vec<u8>> {
    let all = messages(nal);
    if !all.iter().any(carries_plus) {
        return Some(nal.to_vec());
    }
    let kept: Vec<_> = all.into_iter().filter(|m| !carries_plus(m)).collect();
    (!kept.is_empty()).then(|| sei(&kept))
}

/// เฟรมเดิมที่ใส่ข้อมูลใหม่แล้ว เขียนแบบมีความยาวนำหน้า · ของเดิมชนิดเดียวกันถูกแทน ไม่ซ้ำสองชุด
pub fn rebuilt(nals: &[&[u8]], meta: &Meta, width: usize) -> Vec<u8> {
    let mut out = vec![];
    let mut put = |nal: &[u8]| {
        let size = (nal.len() as u64).to_be_bytes();
        out.extend(&size[size.len() - width.min(size.len())..]);
        out.extend(nal);
    };
    let mut plus = meta
        .plus
        .as_ref()
        .map(|text| sei(&[(REGISTERED, text.clone())]));
    let mut rpu = meta.rpu.as_ref().map(|raw| {
        let mut body = raw.clone();
        escape(&mut body);
        let mut nal = vec![RPU << 1, 1];
        nal.append(&mut body);
        nal
    });
    let (new_plus, new_rpu) = (plus.is_some(), rpu.is_some());
    for nal in nals {
        if is_picture(nal)
            && let Some(made) = plus.take()
        {
            put(&made);
        }
        if LAST.contains(&kind(nal))
            && let Some(made) = rpu.take()
        {
            put(&made);
        }
        match kind(nal) {
            RPU | EXTRA_LAYER if new_rpu => {}
            SEI_BEFORE if new_plus => {
                if let Some(kept) = without_plus(nal) {
                    put(&kept);
                }
            }
            _ => put(nal),
        }
    }
    if let Some(made) = rpu {
        put(&made);
    }
    out
}

#[cfg(test)]
#[path = "hevc_tests.rs"]
mod tests;
