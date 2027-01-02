use super::*;
use crate::app::testkit::TempDir;
use crate::compare::testkit::{film, with_tool};
use crate::grab::hdr::pq;
use crate::scene::testkit::ffmpeg;

fn bright(peak: f64, area: f64) -> Bright {
    Bright {
        peak: pq(peak),
        area: pq(area),
    }
}

#[test]
fn nits_is_the_way_back_from_pq() {
    for light in [0.1, 100.0, 203.0, 1000.0, 10_000.0] {
        assert!((nits(pq(light)) - light).abs() < light * 0.001, "{light}");
    }
}

#[test]
fn judged_by_the_brightest_parts() {
    let dark = bright(90.0, 40.0);
    // ประกายเดียวในเรื่องก็เป็น HDR จริง
    assert_eq!(
        judge(&[dark, bright(800.0, 150.0), dark], false),
        Glow::Real
    );
    assert_eq!(judge(&[dark, bright(203.0, 190.0)], false), Glow::Dim);
    // ขาวของภาพธรรมดาอ่านแบบ PQ ได้หนึ่งหมื่น nit
    assert_eq!(
        judge(&[dark, bright(10_000.0, 9_000.0)], false),
        Glow::Mislabelled
    );
    // จุดเล็ก ๆ ที่สว่างเกินไม่ใช่ป้ายผิด
    assert_eq!(judge(&[bright(9_000.0, 900.0)], false), Glow::Real);
    assert_eq!(judge(&[], false), Glow::Real);
    let hlg = |peak: f64| Bright { peak, area: 0.5 };
    assert_eq!(judge(&[hlg(0.7), hlg(0.75)], true), Glow::Dim);
    assert_eq!(judge(&[hlg(0.7), hlg(0.95)], true), Glow::Real);
}

/// ไฟล์จริงสามแบบ ติดป้าย HDR10 เหมือนกันหมด
#[test]
fn three_films_with_the_same_label() {
    let dir = TempDir::new("cmp-glow");
    let label = "-c:v libx265 -preset ultrafast -crf 14 -g 24 -x265-params log-level=error:colorprim=bt2020:transfer=smpte2084:colormatrix=bt2020nc:range=limited -color_primaries bt2020 -color_trc smpte2084 -colorspace bt2020nc -color_range tv";
    // ขาวสุดของภาพเป็นกี่ nit
    let lit = |npl: u32| {
        format!(
            "zscale=pin=bt709:tin=bt709:min=bt709:rin=limited:t=linear:npl={npl},format=gbrpf32le,zscale=p=bt2020:t=smpte2084:m=bt2020nc:r=limited:npl={npl},format=yuv420p10le"
        )
    };
    for (name, light, want) in [
        ("real.mkv", lit(1000), Glow::Real),
        ("dim.mkv", lit(100), Glow::Dim),
        (
            "wrong.mkv",
            "format=yuv420p10le,setparams=color_primaries=bt2020:color_trc=smpte2084:colorspace=bt2020nc".into(),
            Glow::Mislabelled,
        ),
    ] {
        let path = dir.path().join(name);
        let source = "color=white:s=320x180:r=24:d=4,drawbox=w=200:h=180:color=gray:t=fill,setparams=range=tv:color_primaries=bt709:color_trc=bt709:colorspace=bt709,format=yuv420p";
        ffmpeg(&format!("-f lavfi -i {source} -vf {light} {label}"), &path);
        let film = film(&path);
        assert!(film.color().hdr, "{name}");
        let got = with_tool(|tool| measure(tool, &film)).unwrap().unwrap();
        assert_eq!(got, want, "{name}");
    }
}

/// ไดรฟ์เพิ่งตื่น ถอดไม่ได้สักจุด ต้องบอกว่าไม่รู้ ไม่ใช่บอกว่าจริงแล้วจำไว้จนปิดโปรแกรม (BUGS ข้อ 1534)
#[test]
fn unreadable_film_is_unknown() {
    let dir = TempDir::new("cmp-glow-lost");
    let path = dir.path().join("หาย.mkv");
    let label = "-c:v libx265 -preset ultrafast -x265-params log-level=error:colorprim=bt2020:transfer=smpte2084:colormatrix=bt2020nc -color_primaries bt2020 -color_trc smpte2084 -colorspace bt2020nc";
    let source = "testsrc2=s=320x180:r=24:d=1,format=yuv420p10le";
    ffmpeg(&format!("-f lavfi -i {source} {label}"), &path);
    let film = film(&path);
    std::fs::remove_file(&path).unwrap();
    assert_eq!(with_tool(|tool| measure(tool, &film)).ok(), Some(None));
}
