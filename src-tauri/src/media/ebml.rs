//! ตัวอ่านเลขของ EBML (Matroska) ชุดเดียวของทั้งโปรแกรม (BUGS ข้อ 601.9.2 ④ · รายงาน docs/review/REVIEW-media-check.md ชุด 2 ข้อ 1)
//! เดิมมีสามชุด mkvtree.rs (ต้นไม้โครง MKV) · check/mkvcheck.rs (ตรวจแบบ mkvalidator) · check/structure.rs (ตรวจขาดท้าย) อ่านรหัส ขนาด และเลขแบบเดียวกันคนละชุด
use std::fs::File;
use std::io::{Read, Seek, SeekFrom};

/// ความยาวของรหัสชั้นจากไบต์แรก (1 ถึง 4) · มากกว่า 4 ไม่ใช่รหัสที่ถูก
pub(crate) fn id_len(first: u8) -> usize {
    first.leading_zeros() as usize + 1
}

/// ความยาวของเลขยาวแปรผันจากไบต์แรก (1 ถึง 8) · ไบต์แรกเป็น 0 ได้ 9 แปลว่าเสีย
pub(crate) fn vint_len(first: u8) -> usize {
    first.leading_zeros() as usize + 1
}

/// รหัสชั้น เก็บบิตนำไว้ตามแบบ EBML · คืน (รหัส, ยาวกี่ไบต์)
pub(crate) fn id(b: &[u8], i: usize) -> Option<(u32, usize)> {
    let len = id_len(*b.get(i)?);
    if len > 4 || i + len > b.len() {
        return None;
    }
    Some((
        b[i..i + len].iter().fold(0u32, |v, x| (v << 8) | *x as u32),
        len,
    ))
}

/// เลขยาวแปรผัน (ขนาดชั้น เลขแทร็กในก้อนข้อมูล) · คืน (ค่า, ยาวกี่ไบต์, บิตเป็น 1 ทั้งหมด = ไม่ระบุขนาด)
pub(crate) fn vint(b: &[u8], i: usize) -> Option<(u64, usize, bool)> {
    let first = *b.get(i)?;
    if first == 0 {
        return None;
    }
    let len = vint_len(first);
    if i + len > b.len() {
        return None;
    }
    let mask = (0xFFu16 >> len) as u8;
    let mut v = (first & mask) as u64;
    let mut ones = first & mask == mask;
    for k in 1..len {
        v = (v << 8) | b[i + k] as u64;
        ones &= b[i + k] == 0xFF;
    }
    Some((v, len, ones))
}

/// เลขไม่มีเครื่องหมาย ยาว 1 ถึง 8 ไบต์ (ส่วนเกิน 8 ไบต์ไม่นับ)
pub(crate) fn uint(b: &[u8]) -> u64 {
    b.iter().take(8).fold(0u64, |v, x| (v << 8) | *x as u64)
}

/// อ่าน n ไบต์จากตำแหน่ง pos · ไฟล์จบก่อนได้เท่าที่มี
pub(crate) fn read_at(f: &mut File, pos: u64, n: usize) -> std::io::Result<Vec<u8>> {
    f.seek(SeekFrom::Start(pos))?;
    let mut found = Vec::with_capacity(n);
    f.by_ref().take(n as u64).read_to_end(&mut found)?;
    Ok(found)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_ids_sizes_and_numbers() {
        assert_eq!(id(&[0x1A, 0x45, 0xDF, 0xA3], 0), Some((0x1A45_DFA3, 4)));
        assert_eq!(id(&[0xBF], 0), Some((0xBF, 1)));
        assert_eq!(id(&[0x08, 0, 0, 0, 0], 0), None, "ยาวเกิน 4 ไบต์");
        assert_eq!(id(&[0, 0x1A, 0x45, 0xDF], 1), None, "รหัส 4 ไบต์แต่เหลือ 3 ไบต์");
        assert_eq!(vint(&[0x81], 0), Some((1, 1, false)));
        assert_eq!(vint(&[0x40, 0x02], 0), Some((2, 2, false)));
        assert_eq!(vint(&[0xFF], 0), Some((0x7F, 1, true)), "ไม่ระบุขนาด");
        assert_eq!(vint(&[0x01, 0, 0, 0, 0, 0, 1, 0], 0), Some((256, 8, false)));
        assert_eq!(vint(&[0x00], 0), None);
        assert_eq!(vint(&[0x40], 0), None, "ข้อมูลขาด");
        assert_eq!(uint(&[0x01, 0x5F, 0x90]), 90_000);
        assert_eq!(uint(&[1, 0, 0, 0, 0, 0, 0, 0, 9]), 1 << 56, "เกิน 8 ไบต์ไม่นับ");
    }
}
