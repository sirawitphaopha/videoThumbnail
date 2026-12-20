//! เทสว่าปกบนชั้นเป็นของที่คนทำไว้หรือระบบทำให้ (BUGS ข้อ 794)
use super::*;

fn shelf(source: &str, x: f64) -> LinkedCover {
    LinkedCover {
        orient: "tall".into(),
        source: source.into(),
        geo: Some(frame(x)),
        ..Default::default()
    }
}

fn frame(x: f64) -> Geometry {
    Geometry {
        x,
        w: 1.0 - x,
        h: 1.0,
        ..Default::default()
    }
}

#[test]
fn tells_person_from_program() {
    let dir = Path::new("D:/data/jav_covers");
    let ours = shelf("D:/data/jav_covers/ABC-1-c0.jpg", 0.526);
    let auto = CoverRec {
        linked: true,
        ..Default::default()
    };
    let put = frame(0.526);
    assert!(!by_person(dir, &auto, &ours, Some(&put)), "ระบบจับคู่ให้เอง");
    assert!(
        by_person(dir, &auto, &shelf("D:/รูปของฉัน/a.jpg", 0.526), Some(&put)),
        "คนเอารูปของตัวเองมาจับคู่"
    );
    assert!(
        by_person(dir, &auto, &shelf(&ours.source, 0.48), Some(&put)),
        "คนขยับกรอบในหน้าจับคู่ปก"
    );
    let confirmed = CoverRec {
        confirmed: true,
        ..auto.clone()
    };
    assert!(
        !by_person(dir, &confirmed, &ours, Some(&put)),
        "เวอร์ชันเก่ายืนยันให้เองได้ ไม่นับว่าคนจับคู่"
    );
    let cut = CoverRec {
        method: "manual".into(),
        ..auto.clone()
    };
    assert!(by_person(dir, &cut, &ours, Some(&put)), "คนครอปด้วยมือ");
    let again = CoverRec {
        linked: false,
        by_user: true,
        ..Default::default()
    };
    assert!(by_person(dir, &again, &ours, None), "ดึงซ้ำรอบสองยังจำได้");
    // เรื่องที่รอจับคู่อยู่ กรอบในทะเบียนยังไม่เคยขึ้นชั้น ไม่เอามาเทียบ
    let waiting = CoverRec::default();
    assert!(!by_person(dir, &waiting, &ours, Some(&frame(0.0))));
}
