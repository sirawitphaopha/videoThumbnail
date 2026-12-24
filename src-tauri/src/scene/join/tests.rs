use super::*;

fn seam(fade: f64, curve: &str) -> Seam {
    Seam {
        fade,
        curve: curve.into(),
    }
}

#[test]
fn seams_must_fit_the_scenes() {
    let two = [seam(0.0, "tri"), seam(10.0, "exp")];
    assert_eq!(Seam::check(&two, 3), Ok(()));
    assert_eq!(Seam::check(&[], 1), Ok(()));
    assert_eq!(Seam::check(&[], 0), Ok(()));
    assert!(Seam::check(&two, 2).unwrap_err().contains("2 จุด ต้องมี 1"));
    for bad in [
        seam(-0.1, "tri"),
        seam(10.1, "tri"),
        seam(f64::NAN, "tri"),
        // ชื่อโค้งไปอยู่ในคำสั่งของ ffmpeg ตรง ๆ
        seam(1.0, "tri,volume=0"),
        seam(1.0, ""),
    ] {
        assert!(
            Seam::check(std::slice::from_ref(&bad), 2).is_err(),
            "{bad:?}"
        );
    }
}
