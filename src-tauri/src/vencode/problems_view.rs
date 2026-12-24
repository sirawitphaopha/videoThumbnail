//! ป้ายสามมิติกับ 360 องศาที่จะไม่ตรงกับภาพหรือไม่มีที่จด (BUGS ข้อ 1170)
use super::args::VideoJob;
use super::problems::Found;
use super::spec::{Borders, EncodeJob};
use super::view::{View, has_room};

pub(super) fn check_view(f: &mut Found, job: &EncodeJob, v: &VideoJob) {
    let own = View::named(&job.view);
    let view = own.unwrap_or(v.src.video.view);
    if view.is_empty() {
        return;
    }
    // ตั้งเองแล้วทำไม่ได้ ห้ามเริ่ม · ตามต้นฉบับแค่บอก
    let mut lost = |text: String| {
        if own.is_some() {
            f.block("view", text);
        } else {
            f.tell("view", text);
        }
    };
    let label = v.container.label;
    if !has_room(v.container.id) {
        lost(format!("{label} ไม่มีที่จดป้ายสามมิติกับ 360 องศา ใช้ MKV หรือ MP4"));
    } else if v.container.id != "mkv" && !view.fits_mp4() {
        lost(format!("{label} จดแบบตาขวาก่อนไม่ได้ ใช้ MKV"));
    }
    let p = &v.spec.picture;
    let moved = p.filters.rotate != 0 || !p.filters.flip.is_empty();
    if v.crop.is_some_and(Borders::any) || p.filters.pad.any() || moved {
        f.tell(
            "view",
            "ตัดขอบ เติมขอบ หรือหมุนภาพแล้ว ภาพของสองตาหรือภาพรอบตัวจะไม่ตรงตำแหน่งเดิม",
        );
    }
}
