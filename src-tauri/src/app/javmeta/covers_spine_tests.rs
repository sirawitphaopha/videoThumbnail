//! เทสกรอบสันที่เก็บคู่กับปกหน้า (BUGS ข้อ 761 787)
use super::{Spine, beside};
use crate::app::javmeta::jacket::{Kind, Level, Look};

fn look(kind: Kind, level: Level) -> Look {
    Look {
        kind,
        level,
        spine_x: 0.475,
        front_x: 0.526,
        front_w: 0.474,
        ..Default::default()
    }
}

#[test]
fn spine_ends_where_front_begins() {
    let l = look(Kind::Spine, Level::High);
    let near = beside(&l, 0.531).unwrap_or_default();
    assert!(
        near.sure && (near.x + near.w - 0.531).abs() < 1e-6,
        "ชนกับปกหน้าที่คนครอป {near:?}"
    );
    let far = beside(&l, 0.7).unwrap_or_default();
    assert!(
        (far.x + far.w - 0.526).abs() < 1e-6,
        "คนครอปที่อื่น สันยังเป็นของเครต {far:?}"
    );
}

#[test]
fn no_spine_no_frame() {
    for kind in [Kind::NoSpine, Kind::Portrait, Kind::NotCover] {
        assert_eq!(beside(&look(kind, Level::High), 0.526), None);
    }
    let low = beside(&look(Kind::Spine, Level::Low), 0.526);
    assert!(matches!(low, Some(Spine { sure: false, .. })));
}
