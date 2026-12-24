//! ขอบดำที่ Dolby Vision จดไว้ในข้อมูลรายเฟรม (ระดับ 5) แก้ให้ตรงกับภาพที่ตัดขอบ ย่อ หรือเติมขอบแล้ว (BUGS ข้อ 1169)
//! จอใช้ตัวเลขนี้แยกแถบดำออกจากภาพ ตัดขอบดำแล้วไม่แก้ จอจะคิดว่าภาพส่วนบนกับล่างเป็นแถบดำ
use dolby_vision::rpu::dovi_rpu::DoviRpu;
use dolby_vision::rpu::extension_metadata::blocks::ExtMetadataBlock;

use crate::vencode::filters::Placed;
use crate::vencode::picture::Borders;

/// ระยะของขอบดำในไฟล์ใหม่ เรียง บน ขวา ล่าง ซ้าย · turn คือป้ายหมุนของต้นฉบับ ซึ่งภาพถูกหมุนตามไปแล้วตอนถอด
pub fn moved(old: [u16; 4], turn: i32, at: &Placed) -> [u16; 4] {
    let quarter = (-turn / 90).rem_euclid(4) as usize;
    let mut sides = old.map(f64::from);
    sides.rotate_right(quarter);
    let around = |b: Borders| [b.top, b.right, b.bottom, b.left].map(f64::from);
    let (gone, pad) = (around(at.gone), around(at.pad));
    let [across, down] = at.scale;
    let scale = [down, across, down, across];
    std::array::from_fn(|i| {
        let side = (sides[i] - gone[i]).max(0.0) * scale[i] + pad[i];
        side.round().min(8191.0) as u16
    })
}

/// แก้ในก้อนข้อมูลของเฟรมหนึ่ง · ไม่ได้จดขอบดำไว้และไม่ได้เติมขอบ ไม่ต้องแก้
pub fn settle(rpu: &mut DoviRpu, turn: i32, at: &Placed) -> Result<(), String> {
    let block = rpu.vdr_dm_data.as_ref().and_then(|d| d.get_block(5));
    let old = match block {
        Some(ExtMetadataBlock::Level5(b)) => [
            b.active_area_top_offset,
            b.active_area_right_offset,
            b.active_area_bottom_offset,
            b.active_area_left_offset,
        ],
        _ if at.pad.any() => [0; 4],
        _ => return Ok(()),
    };
    let new = moved(old, turn, at);
    if new == old {
        return Ok(());
    }
    let [top, right, bottom, left] = new;
    rpu.set_active_area_offsets(left, right, top, bottom)
        .map_err(|e| e.to_string())
}

#[cfg(test)]
#[path = "area_tests.rs"]
mod tests;
