use super::*;

fn movie(w: u32, h: u32) -> VideoTrack {
    VideoTrack {
        width: w,
        height: h,
        sar: "1:1".into(),
        chroma: "420".into(),
        bits: 8,
        ..Default::default()
    }
}

fn eight() -> Format {
    Format {
        bits: 8,
        chroma: "420".into(),
        pix: "yuv420p".into(),
    }
}

fn pic(short: u32, aspect: &str, fit: &str) -> PictureSpec {
    PictureSpec {
        short,
        aspect: aspect.into(),
        aspect_fit: fit.into(),
    }
}

fn vf(p: &PictureSpec, v: &VideoTrack) -> String {
    chain(&VideoSpec::default(), p, v, &eight())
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
    assert!(!reshapes(&pic(0, "", ""), &v, &eight()));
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
        blur.contains("gblur=") && blur.contains("overlay=(W-w)/2:(H-h)/2:format=yuv420p"),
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
