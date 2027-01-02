use std::sync::Arc;

use super::*;
use crate::vencode::source::{SourceInfo, VideoTrack};

fn size(width: u32, height: u32) -> Size {
    Size { width, height }
}

fn film(width: u32, height: u32, change: impl FnOnce(&mut VideoTrack)) -> Film {
    let mut info = SourceInfo {
        video: VideoTrack {
            width,
            height,
            sar: "1:1".into(),
            matrix: "bt709".into(),
            bits: 8,
            fps: 24.0,
            ..VideoTrack::default()
        },
        ..SourceInfo::default()
    };
    change(&mut info.video);
    Film::new(Arc::new(info))
}

const HD: Size = Size {
    width: 1920,
    height: 1080,
};

const PLAIN: &str = "format=rgb24,setsar=1,format=rgb24";

/// ขนาดเท่ากันไม่แตะภาพ ไม่มีข้อความ
#[test]
fn same_size_is_left_alone() {
    let look = Look::new(&film(1920, 1080, |_| {}), Some(HD), Glow::Real);
    assert_eq!(look.shown, HD);
    assert_eq!(look.filter, PLAIN);
    assert!(look.notes.is_empty());
}

#[test]
fn smaller_film_is_grown_and_says_so() {
    let look = Look::new(&film(1280, 720, |_| {}), Some(HD), Glow::Real);
    assert_eq!(look.shown, HD);
    assert_eq!(
        look.filter,
        "format=rgb24,format=gbrp,zscale=w=1920:h=1080:filter=lanczos,setsar=1,format=rgb24"
    );
    assert_eq!(
        look.notes,
        ["ขยายจาก 1280 × 720 เป็น 1920 × 1080 ด้วย lanczos ให้เท่าต้นฉบับ"]
    );
    let look = Look::new(&film(3840, 2160, |_| {}), Some(HD), Glow::Real);
    assert!(look.notes[0].starts_with("ย่อจาก 3840 × 2160 เป็น 1920 × 1080"));
}

/// ไฟล์ที่ตัดขอบดำต้องไม่ถูกยืดจนเต็ม คนในภาพจะใหญ่ไม่เท่ากัน
#[test]
fn cropped_films_keep_their_shape() {
    for (own, base, want) in [
        (size(1920, 800), HD, size(1920, 800)),
        (size(1280, 534), HD, size(1920, 801)),
        (HD, size(1920, 800), HD),
        // หนังสี่ต่อสามในกรอบจอกว้าง ตัดขอบซ้ายขวาออก
        (size(1440, 1080), HD, size(1440, 1080)),
        (size(960, 720), HD, size(1440, 1080)),
        (size(3840, 2160), HD, HD),
    ] {
        assert_eq!(fitted(own, base), want, "{own} ในต้นฉบับ {base}");
    }
    let look = Look::new(&film(1920, 800, |_| {}), Some(HD), Glow::Real);
    assert_eq!(look.filter, PLAIN);
    assert_eq!(
        look.notes,
        ["ภาพสูงไม่เท่าต้นฉบับ 1920 × 800 กับ 1920 × 1080 วางกลางตรงกัน"]
    );
}

/// DVD จุดภาพไม่จัตุรัส ยืดครั้งเดียวไปขนาดสุดท้ายเลย และบอกทั้งสองเรื่อง
#[test]
fn disc_pixels_are_stretched_once() {
    let dvd = film(720, 480, |v| v.sar = "32:27".into());
    assert_eq!(dvd.square(), size(853, 480));
    let look = Look::new(&dvd, Some(HD), Glow::Real);
    assert_eq!(look.filter.matches("scale=").count(), 1);
    assert_eq!(look.notes.len(), 2, "{:?}", look.notes);
    assert!(look.notes[0].contains("ยืดจาก 720 × 480 เป็น 853 × 480"));
    let turned = film(720, 480, |v| {
        v.sar = "32:27".into();
        v.rotation = 90;
    });
    assert_eq!(turned.size(), size(480, 720));
    assert_eq!(turned.square(), size(480, 853));
}

/// ไม่ติดป้ายเมทริกซ์ ใช้ตัวเดียวกับที่ภาพเฟรมของโปรแกรมใช้ ไม่ขึ้นเป็นข้อความเพราะไม่ใช่การแต่งภาพ
#[test]
fn untagged_film_uses_the_usual_guess() {
    let film = film(1920, 1080, |v| v.matrix.clear());
    let look = Look::new(&film, Some(HD), Glow::Real);
    assert_eq!(
        look.filter,
        format!("scale=in_color_matrix=bt709:in_range=tv,format=rgb24,{PLAIN}")
    );
    assert!(look.notes.is_empty());
}

/// สีที่เห็นไม่ใช่สีของหนัง ต้องบอก ไม่งั้นดูเหมือนไฟล์นี้ทำมาแย่
#[test]
fn dolby_profile_five_is_told() {
    let notes = |dv: &str| {
        let film = film(1920, 1080, |v| v.dv = dv.into());
        Look::new(&film, Some(HD), Glow::Real).notes
    };
    assert!(notes("5.0")[0].contains("Profile 5 "));
    assert!(notes("10.0")[0].contains("Profile 10.0"));
    assert!(notes("8.1").is_empty());
}

#[test]
fn hdr_is_said_in_words() {
    let hdr = |v: &mut VideoTrack| {
        v.transfer = "smpte2084".into();
        v.matrix = "bt2020nc".into();
        v.hdr = "hdr10".into();
    };
    let film = film(1920, 1080, hdr);
    let real = Look::new(&film, Some(HD), Glow::Real);
    assert!(
        real.filter.starts_with("zscale=t=linear"),
        "{}",
        real.filter
    );
    assert_eq!(real.notes, ["แปลงจาก HDR10 เป็นภาพธรรมดาด้วยสูตรเดียวกันทุกไฟล์"]);
    let wrong = Look::new(&film, Some(HD), Glow::Mislabelled);
    assert_eq!(wrong.filter, PLAIN);
    assert_eq!(
        wrong.notes,
        ["ป้ายของไฟล์บอกว่าเป็น HDR10 แต่ภาพข้างในเป็นช่วงธรรมดา จึงไม่ได้แปลง"]
    );
    let dim = Look::new(&film, Some(HD), Glow::Dim);
    assert_eq!(dim.filter, real.filter);
    assert!(dim.notes[0].contains("สว่างเกินภาพธรรมดา"));
}

/// ต้นฉบับสี่ต่อสาม อีกไฟล์ใส่ขอบดำซ้ายขวา เนื้อภาพต้องใหญ่เท่ากัน (BUGS ข้อ 1526)
#[test]
fn added_pillars_are_fitted_by_height() {
    let (disc, web) = (size(1440, 1080), size(1280, 720));
    assert_eq!(fitted(web, disc), size(1920, 1080));
    assert_eq!(fitted(disc, web), size(960, 720));
    assert_eq!(fitted(size(1920, 800), size(1920, 1080)), size(1920, 800));
}
