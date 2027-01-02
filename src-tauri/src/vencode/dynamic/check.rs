//! อ่านข้อมูลรายเฟรมจากไฟล์ที่เสร็จแล้วกลับมาเทียบกับที่ใส่ไปทุกเฟรม (BUGS ข้อ 1169)
//! จำนวนหรือเนื้อไม่ตรงแม้เฟรมเดียวไม่ปล่อยไฟล์ออก · เครื่องเล่นที่ได้ข้อมูลผิดเฟรมทำภาพสว่างวูบวาบ
use crate::app::finish::Trouble;
use std::path::Path;

use super::Pulled;
use super::pull::{Reach, take};
use crate::app::finish::{ApplyProblem, fail};
use crate::vencode::run::Work;

/// from คือข้อมูลของเฟรมไหนอยู่ที่เฟรมไหน ได้จาก put
pub fn check(w: &Work, file: &Path, pulled: &Pulled, from: &[usize]) -> Result<(), ApplyProblem> {
    let bad = |e: String| {
        let title = "ข้อมูล Dolby Vision กับ HDR10+ ในไฟล์ใหม่ไม่ครบ";
        fail(
            Trouble::Verify,
            title,
            vec![e, "ลบไฟล์ใหม่แล้ว".into(), w.untouched.into()],
        )
    };
    let reach = Reach {
        path: file,
        map: "0:V:0".into(),
        codec: w.video.codec.codec,
        part: None,
    };
    let phase = "กำลังตรวจข้อมูลความสว่างรายฉาก";
    let on = &mut |p: &crate::vencode::proc::Progress| {
        w.meter
            .show(phase, w.meter.light, p.secs / w.secs.max(0.1), None, 0);
    };
    let Some(new) = take(w, &reach, "partial-reread", on, &mut |m| m).map_err(bad)? else {
        return Err(w.stopped());
    };
    w.meter.finish(w.meter.light);
    if new.len() != from.len() {
        let (got, want) = (new.len(), from.len());
        return Err(bad(format!(
            "อ่านกลับได้ {got} ชุด ควรได้ {want} ชุดเท่าจำนวนเฟรม"
        )));
    }
    for (i, source) in from.iter().enumerate() {
        let (put, got) = (
            pulled.meta(*source).map_err(bad)?,
            new.meta(i).map_err(bad)?,
        );
        if put != got {
            return Err(bad(format!("ข้อมูลของเฟรมที่ {i} ไม่ตรงกับที่ใส่")));
        }
    }
    Ok(())
}
