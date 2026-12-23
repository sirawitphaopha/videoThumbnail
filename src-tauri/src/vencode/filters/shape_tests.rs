use super::super::tests::{Shot, eight, movie, with};
use super::super::{Clock, Picture};
use super::*;
use crate::vencode::spec::{ColorTag, VideoSpec};

fn pic(short: u32, aspect: &str, fit: &str) -> PictureSpec {
    PictureSpec {
        short,
        aspect: aspect.into(),
        aspect_fit: fit.into(),
        ..PictureSpec::default()
    }
}

fn chain(video: &VideoSpec, spec: &PictureSpec, v: &VideoTrack, format: &Format) -> String {
    let mut shot = Shot::of(spec.clone());
    shot.video = video.clone();
    shot.src = v.clone();
    shot.format = format.clone();
    shot.graph()
}

fn vf(p: &PictureSpec, v: &VideoTrack) -> String {
    chain(&VideoSpec::default(), p, v, &eight())
}

fn out_size(p: &PictureSpec, v: &VideoTrack, format: &Format) -> Size {
    shape(p, None, v, format).size
}

fn size(p: &PictureSpec, v: &VideoTrack) -> (u32, u32) {
    let s = out_size(p, v, &eight());
    (s.w, s.h)
}

#[test]
fn nothing_set_touches_nothing() {
    let v = movie(1920, 1080);
    assert_eq!(
        vf(&pic(0, "", ""), &v),
        "setpts=PTS-STARTPTS,format=yuv420p"
    );
    let shot = Shot::of(pic(0, "", ""));
    assert!(!shot.picture().touched());
}

/// เลขที่เลือกคือด้านสั้น แนวตั้ง 1080 × 1920 เลือก 1080 ต้องเท่าเดิม (รายงานข้อ 18.6.5)
#[test]
fn the_number_is_the_short_side_and_never_enlarges() {
    assert_eq!(size(&pic(720, "", ""), &movie(1920, 1080)), (1280, 720));
    assert_eq!(size(&pic(720, "", ""), &movie(1920, 800)), (1728, 720));
    assert_eq!(size(&pic(1080, "", ""), &movie(1080, 1920)), (1080, 1920));
    assert_eq!(
        size(&pic(1080, "", ""), &movie(1280, 720)),
        (1280, 720),
        "ไม่ขยาย"
    );
    assert_eq!(
        size(&pic(718, "", ""), &movie(1917, 803)),
        (1714, 718),
        "ด้านเป็นเลขคู่"
    );
}

#[test]
fn vertical_crop_takes_the_middle() {
    let hd = movie(1920, 1080);
    let p = pic(1080, "9:16", "crop");
    assert_eq!(size(&p, &hd), (606, 1080), "ตัดแล้วเล็กกว่า 1080 ไม่ขยายให้");
    assert!(vf(&p, &hd).contains(",crop=606:1080,"), "{}", vf(&p, &hd));
    let uhd = movie(3840, 2160);
    assert_eq!(size(&p, &uhd), (1080, 1920));
    assert!(vf(&p, &uhd).contains("crop=1214:2160,scale=1080:1920:flags=lanczos"));
    assert_eq!(size(&pic(0, "1:1", ""), &hd), (1080, 1080), "ไม่บอกวิธีคือตัด");
    assert_eq!(size(&pic(0, "4:5", "crop"), &hd), (864, 1080));
}

#[test]
fn pad_and_blur_keep_the_whole_picture() {
    let hd = movie(1920, 1080);
    let pad = pic(1080, "9:16", "pad");
    assert_eq!(size(&pad, &hd), (1080, 1920));
    assert!(
        vf(&pad, &hd)
            .contains("scale=1080:608:flags=lanczos,setsar=1,pad=1080:1920:(ow-iw)/2:(oh-ih)/2")
    );
    let blur = vf(&pic(1080, "9:16", "blur"), &hd);
    assert!(
        blur.contains("gblur=")
            && blur.contains("overlay=(W-w)/2:(H-h)/2:format=yuv420,format=yuv420p"),
        "{blur}"
    );
    let ten = Format {
        bits: 10,
        chroma: "420".into(),
        pix: "yuv420p10le".into(),
    };
    let deep = chain(&VideoSpec::default(), &pic(1080, "9:16", "blur"), &hd, &ten);
    assert!(
        deep.contains("format=yuv420p10,"),
        "ภาพ 10 บิตต้องไม่ลดเหลือ 8 ตอนวางทับ {deep}"
    );
}

/// ดีวีดีเก็บจุดภาพไม่เป็นสี่เหลี่ยมจัตุรัส ย่อแล้วต้องได้สัดส่วนที่เห็นบนจอ
#[test]
fn wide_pixels_and_rotation_are_seen_as_shown() {
    let mut dvd = movie(720, 480);
    dvd.sar = "32:27".into();
    assert_eq!(
        size(&pic(0, "", ""), &dvd),
        (720, 480),
        "ไม่ได้สั่งย่อ คงจุดภาพเดิม"
    );
    assert_eq!(size(&pic(360, "", ""), &dvd), (640, 360));
    let mut phone = movie(1920, 1080);
    phone.rotation = -90;
    assert_eq!(size(&pic(0, "", ""), &phone), (1080, 1920));
    assert_eq!(size(&pic(720, "", ""), &phone), (720, 1280));
}

/// ด้านเป็นเลขคี่กับสีครึ่งความละเอียดเข้ารหัสไม่ได้
#[test]
fn odd_sides_lose_one_pixel_only_when_needed() {
    let odd = movie(853, 480);
    assert_eq!(size(&pic(0, "", ""), &odd), (852, 480));
    let full = Format {
        bits: 8,
        chroma: "444".into(),
        pix: "yuv444p".into(),
    };
    assert_eq!(
        out_size(&pic(0, "", ""), &odd, &full),
        Size { w: 853, h: 480 }
    );
}

#[test]
fn sdr_uses_the_shared_formula_and_drops_screen_data() {
    let mut v = movie(3840, 2160);
    v.hdr = "hdr10".into();
    v.transfer = "smpte2084".into();
    let spec = VideoSpec {
        hdr: "sdr".into(),
        ..VideoSpec::default()
    };
    let f = chain(&spec, &pic(0, "", ""), &v, &eight());
    // สูตรของหน้าเฟรมเปลี่ยนเมื่อไหร่ ตรงนี้ต้องรู้ ไม่ใช่หลุดเป็นภาพ RGB
    assert!(
        f.contains(
            "tonemap=tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv,format=yuv420p,sidedata="
        ),
        "{f}"
    );
    assert!(!f.contains("gbrp,") && !f.contains("r=pc"), "{f}");
    let plain = movie(1920, 1080);
    assert!(
        !chain(&spec, &pic(0, "", ""), &plain, &eight()).contains("zscale"),
        "ไม่ใช่ HDR ไม่ต้องแปลง"
    );
}

#[test]
fn relabelling_only_writes_labels() {
    let spec = VideoSpec {
        color: ColorTag {
            primaries: "bt709".into(),
            matrix: "bt709".into(),
            ..ColorTag::default()
        },
        ..VideoSpec::default()
    };
    let f = chain(&spec, &pic(0, "", ""), &movie(1920, 1080), &eight());
    assert_eq!(
        f,
        "setpts=PTS-STARTPTS,format=yuv420p,setparams=color_primaries=bt709:colorspace=bt709"
    );
}

#[test]
fn nonsense_aspects_are_ignored() {
    for bad in ["9", "0:16", "a:b", "9:0", "-9:16"] {
        assert_eq!(
            size(&pic(0, bad, "crop"), &movie(1920, 1080)),
            (1920, 1080),
            "{bad}"
        );
    }
}

fn edges(top: u32, bottom: u32, left: u32, right: u32) -> Option<Borders> {
    Some(Borders {
        top,
        bottom,
        left,
        right,
    })
}

/// ตัดขอบก่อนย่อ เลขด้านสั้นนับจากภาพที่เหลือ
#[test]
fn cropping_comes_before_scaling() {
    let hd = movie(1920, 1080);
    let cut = shape(&pic(0, "", ""), edges(138, 134, 6, 10), &hd, &eight());
    assert_eq!(cut.crop.as_deref(), Some("crop=1904:808:6:138"));
    assert_eq!(cut.size, Size { w: 1904, h: 808 });
    let small = shape(&pic(720, "", ""), edges(138, 134, 6, 10), &hd, &eight());
    assert_eq!(small.size, Size { w: 1696, h: 720 });
    let tall = shape(
        &pic(0, "9:16", "crop"),
        edges(138, 134, 6, 10),
        &hd,
        &eight(),
    );
    assert_eq!(tall.size, Size { w: 454, h: 808 });
    // ส่วนที่หายไปทั้งหมดนับจากภาพเต็ม ซับที่วางตำแหน่งไว้เลื่อนตามเลขนี้
    assert_eq!(
        (
            tall.gone.top,
            tall.gone.bottom,
            tall.gone.left + tall.gone.right
        ),
        (138, 134, 1466)
    );
    let none = shape(&pic(0, "", ""), edges(0, 0, 0, 0), &hd, &eight());
    assert!(!none.any(), "ขอบศูนย์ทุกด้านคือไม่ตัด");
}

/// หมุนจากป้ายในไฟล์ก่อน แล้วค่อยหมุนตามที่ผู้ใช้เลือก
#[test]
fn turning_adds_to_the_label_in_the_file() {
    let mut phone = movie(1920, 1080);
    phone.rotation = -90;
    let quarter = with(r#"{ "rotate": 90 }"#);
    assert_eq!(
        size(&quarter, &phone),
        (1920, 1080),
        "ป้ายหมุนตั้งขึ้นแล้ว หมุนอีกครั้งกลับมานอน"
    );
    assert_eq!(size(&quarter, &movie(1920, 1080)), (1080, 1920));
    assert!(vf(&quarter, &movie(1920, 1080)).contains(",transpose=clock,"));
    let s = |json: &str| {
        shape(&with(json), None, &movie(1920, 1080), &eight())
            .turn
            .join(",")
    };
    assert_eq!(s(r#"{ "rotate": 180 }"#), "hflip,vflip");
    assert_eq!(
        s(r#"{ "rotate": 270, "flip": "v" }"#),
        "transpose=cclock,vflip"
    );
    assert_eq!(s(r#"{ "rotate": 45 }"#), "", "หมุนได้ทีละมุมฉาก");
    // ขอบที่ตัดเป็นของภาพก่อนผู้ใช้หมุน
    let cut = shape(&quarter, edges(100, 0, 0, 0), &movie(1920, 1080), &eight());
    assert_eq!(cut.size, Size { w: 980, h: 1920 });
    let mut wide = movie(1920, 1080);
    wide.chroma = "422".into();
    wide.bits = 10;
    let turn = shape(&quarter, None, &wide, &eight()).turn;
    assert_eq!(turn[0], "format=yuv444p10le", "สี 4:2:2 ตั้งฉากไม่ได้");
}

/// ดีวีดีจุดไม่จัตุรัส ตัดกับหมุนแล้วสัดส่วนบนจอต้องไม่เพี้ยน
#[test]
fn wide_pixels_survive_cropping_and_turning() {
    let mut dvd = movie(720, 480);
    dvd.sar = "32:27".into();
    let cut = shape(&pic(0, "", ""), edges(60, 60, 0, 0), &dvd, &eight());
    assert_eq!(cut.size, Size { w: 720, h: 360 });
    assert_eq!(cut.canvas.on_screen(), Size { w: 853, h: 360 });
    let small = shape(&pic(240, "", ""), edges(60, 60, 0, 0), &dvd, &eight());
    assert_eq!(small.size, Size { w: 568, h: 240 });
    let turned = shape(&with(r#"{ "rotate": 90 }"#), None, &dvd, &eight());
    assert_eq!(
        turned.canvas.on_screen(),
        Size { w: 405, h: 720 },
        "กลับข้างแล้วจุดภาพแคบแทนที่จะกว้าง"
    );
}

#[test]
fn only_an_explicit_choice_enlarges() {
    let mut p = pic(1080, "", "");
    assert_eq!(size(&p, &movie(1280, 720)), (1280, 720));
    p.filters.enlarge = true;
    p.filters.scaler = "spline".into();
    assert_eq!(size(&p, &movie(1280, 720)), (1920, 1080));
    assert!(vf(&p, &movie(1280, 720)).contains("scale=1920:1080:flags=spline"));
    p.filters.scaler = "xyz;rm".into();
    assert!(
        vf(&p, &movie(1280, 720)).contains("flags=lanczos,"),
        "วิธีที่ไม่รู้จักใช้ lanczos"
    );
    let mut tall = pic(1080, "9:16", "crop");
    assert_eq!(size(&tall, &movie(1920, 1080)), (606, 1080));
    tall.filters.enlarge = true;
    assert_eq!(size(&tall, &movie(1920, 1080)), (1080, 1920));
}

/// ทำเป็นแนวตั้งแล้วเลือกได้ว่าเอาส่วนไหน กลางภาพคือคำสั่งเดิม
#[test]
fn the_kept_part_of_a_vertical_crop_can_move() {
    let hd = movie(1920, 1080);
    let at = |x: f64| {
        let mut p = pic(1080, "9:16", "crop");
        p.filters.aspect_x = x;
        shape(&p, None, &hd, &eight()).fit[0].clone()
    };
    assert_eq!(at(0.5), "crop=606:1080");
    assert_eq!(at(0.0), "crop=606:1080:0:0");
    assert_eq!(at(1.0), "crop=606:1080:1314:0");
    assert_eq!(at(0.25), "crop=606:1080:328:0", "เลื่อนทีละสองจุดตามสี");
    assert_eq!(at(9.0), at(1.0));
    assert_eq!(at(f64::NAN), at(0.5));
}

#[test]
fn added_borders_grow_the_file_not_the_canvas() {
    let p = with(r#"{ "pad": { "top": 140, "bottom": 140, "left": 2, "right": 0 } }"#);
    let s = shape(&p, None, &movie(1920, 800), &eight());
    assert_eq!(s.size, Size { w: 1922, h: 1080 });
    assert_eq!(s.pad.as_deref(), Some("pad=1922:1080:2:140"));
    assert_eq!(s.canvas.on_screen(), Size { w: 1920, h: 800 });
}

/// ด้านเป็นเลขคู่ทำให้สัดส่วนเพี้ยนกี่เปอร์เซ็นต์ (รายงานข้อ 8.2.3)
#[test]
fn rounding_to_even_sides_is_measured() {
    let bent = |p: &PictureSpec, v: &VideoTrack| {
        let shot = Shot {
            src: v.clone(),
            ..Shot::of(p.clone())
        };
        let picture: Picture = shot.picture();
        assert_eq!(shot.clock.lead, Clock::default().lead);
        picture.stretch()
    };
    assert_eq!(
        bent(&pic(0, "", ""), &movie(1920, 804)),
        0.0,
        "ไม่ได้ย่อ ไม่เพี้ยน"
    );
    assert!(bent(&pic(720, "", ""), &movie(1920, 1080)).abs() < 1e-9);
    let off = bent(&pic(100, "", ""), &movie(1920, 804));
    assert!(
        (off - (238.0 / 100.0 / (1920.0 / 804.0) - 1.0) * 100.0).abs() < 1e-6,
        "{off}"
    );
}
