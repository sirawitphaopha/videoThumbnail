use image::{Rgb, RgbImage};
use jacket_split::*;

/// back (blocks) | spine | front (white with a picture), 800x538 like FANZA.
fn jacket(spine_start: u32, spine_w: u32) -> RgbImage {
    let front = spine_start + spine_w;
    RgbImage::from_fn(800, 538, |x, y| {
        if x < spine_start {
            if (x / 60 + y / 80) % 2 == 0 { Rgb([200, 180, 170]) } else { Rgb([120, 90, 80]) }
        } else if x < front {
            Rgb([20, 20, 30])
        } else if x > front + 30 && x < 770 && y > 40 && y < 500 {
            Rgb([180, 120, 140])
        } else {
            Rgb([240, 220, 230])
        }
    })
}

#[test]
fn finds_standard_spine() {
    let s = split(&jacket(380, 41), &Options::default());
    assert_eq!(s.method, Method::Spine);
    assert_eq!(s.spine(), Some((380, 421)));
}

#[test]
fn finds_wide_spine() {
    let s = split(&jacket(378, 44), &Options::default());
    assert_eq!(s.spine(), Some((378, 422)));
}

#[test]
fn portrait_is_kept_whole() {
    // a printed-looking portrait poster (lots of sharp edges)
    let img = RgbImage::from_fn(400, 560, |x, y| if (x / 3 + y / 5) % 2 == 0 { Rgb([250, 250, 250]) } else { Rgb([10, 10, 10]) });
    let s = split(&img, &Options::default());
    assert_eq!((s.method, s.front_x0, s.front_x1), (Method::Portrait, 0, 400));
}

#[test]
fn plain_image_is_not_a_cover() {
    let img = RgbImage::from_pixel(800, 538, Rgb([100, 100, 100]));
    let s = split(&img, &Options::default());
    assert_eq!(s.method, Method::NotCover);
}

#[test]
fn caller_no_spine_gives_portrait_box() {
    let img = RgbImage::from_pixel(800, 538, Rgb([100, 100, 100]));
    let o = Options { has_spine: Some(false), ..Default::default() };
    let s = split(&img, &o);
    assert_eq!(s.method, Method::NoSpine);
    assert_eq!(s.front_x1 - s.front_x0, 382);
}

#[test]
fn caller_can_force_no_spine() {
    let o = Options { has_spine: Some(false), ..Default::default() };
    let s = split(&jacket(380, 41), &o);
    assert_eq!(s.method, Method::NoSpine);
}

#[test]
fn caller_can_force_a_spine() {
    let o = Options { has_spine: Some(true), ..Default::default() };
    let s = split(&jacket(380, 41), &o);
    assert_eq!(s.method, Method::Spine);
    assert_eq!(s.spine(), Some((380, 421)));
}

/// A landscape image narrower than 100 px is too small to measure, but it is
/// still landscape: it must not be reported as an image that is already portrait.
#[test]
fn tiny_landscape_is_not_called_portrait() {
    let img = RgbImage::from_fn(90, 60, |x, y| if (x / 3 + y / 4) % 2 == 0 { Rgb([250, 250, 250]) } else { Rgb([10, 10, 10]) });
    let s = split(&img, &Options::default());
    assert_ne!(s.method, Method::Portrait);
    assert_eq!(s.method, Method::NoSpine);
    assert_eq!(s.confidence, Confidence::Low);
    assert_eq!((s.front_x0, s.front_x1), (90 - 43, 90)); // 60 * 0.71 = 42.6 -> 43
    assert_eq!(s.sure, 0.0);
}

/// A poster ratio that cannot be a width (zero, negative, NaN, infinite) falls
/// back to the default 0.71, and a very wide one is capped at the image width.
#[test]
fn odd_poster_ratio_is_made_safe() {
    let img = RgbImage::from_pixel(800, 538, Rgb([100, 100, 100]));
    for bad in [0.0, -1.0, f32::NAN, f32::INFINITY, f32::NEG_INFINITY] {
        let o = Options { has_spine: Some(false), poster_ratio: bad };
        let s = split(&img, &o);
        assert_eq!(s.front_x1 - s.front_x0, 382, "ratio {bad}");
    }
    let o = Options { has_spine: Some(false), poster_ratio: 5.0 };
    let s = split(&img, &o);
    assert_eq!((s.front_x0, s.front_x1), (0, 800));
}

#[test]
fn odd_poster_ratio_is_made_safe_on_big_scans() {
    let img = RgbImage::from_pixel(2184, 1470, Rgb([100, 100, 100]));
    let o = Options { has_spine: Some(false), poster_ratio: 0.0 };
    let s = split(&img, &o);
    assert_eq!(s.front_x1 - s.front_x0, (1470.0f32 * 0.71).round() as u32);
}

#[test]
fn crop_has_front_size() {
    let img = jacket(380, 41);
    let s = split(&img, &Options::default());
    assert_eq!(crop_front(&img, &s).dimensions(), (379, 538));
}

/// Build a scaled synthetic jacket of arbitrary width/height with sharp edges
/// and an optional 1-pixel blend column on both spine boundaries.
fn big_jacket(w: u32, h: u32, spine_start: u32, spine_w: u32, blend: bool) -> RgbImage {
    let front = spine_start + spine_w;
    let bx = (w / 13).max(1);
    let by = (h / 7).max(1);
    RgbImage::from_fn(w, h, |x, y| {
        if blend && (x == spine_start || x == front.saturating_sub(1)) {
            Rgb([110, 100, 105])
        } else if x < spine_start {
            if (x / bx + y / by).is_multiple_of(2) { Rgb([200, 180, 170]) } else { Rgb([120, 90, 80]) }
        } else if x < front {
            Rgb([20, 20, 30])
        } else if x > front + (w / 25) && x < w - (w / 25) && y > (h / 13) && y < h - (h / 13) {
            Rgb([180, 120, 140])
        } else {
            Rgb([240, 220, 230])
        }
    })
}

/// Large scans (> 1000 px wide) must exercise `split_scaled` and `refine_pair`
/// and return spine coordinates in the full-size image.
#[test]
fn finds_spine_on_big_scan() {
    let img = big_jacket(2184, 1470, 1037, 112, false);
    let s = split(&img, &Options::default());
    assert_eq!(s.method, Method::Spine);
    let (l, r) = s.spine().expect("big scan should find a spine");
    assert!(l.abs_diff(1037) <= 2, "left edge {l} too far from 1037");
    assert!(r.abs_diff(1149) <= 2, "right edge {r} too far from 1149");
    assert_eq!((s.width, s.height, s.front_x1), (2184, 1470, 2184));
    assert!(s.sure.is_finite() && s.sure > 0.0);
    assert_eq!(crop_front(&img, &s).dimensions(), (2184 - r, 1470));
}

#[test]
fn finds_spine_on_big_scan_with_blend_column() {
    let img = big_jacket(2184, 1470, 1037, 112, true);
    let s = split(&img, &Options::default());
    assert_eq!(s.method, Method::Spine);
    let (l, r) = s.spine().expect("big scan with blend column should find a spine");
    assert!(l.abs_diff(1037) <= 3, "left edge {l} too far from 1037");
    assert!(r.abs_diff(1149) <= 3, "right edge {r} too far from 1149");
    assert_eq!(s.front_x1, 2184);
}

#[test]
fn big_scan_plain_and_portrait_keep_full_dimensions() {
    let plain = RgbImage::from_pixel(2184, 1470, Rgb([100, 100, 100]));
    let s = split(&plain, &Options::default());
    assert_eq!(s.method, Method::NotCover);
    assert_eq!((s.front_x0, s.front_x1, s.sure), (0, 2184, 0.0));
    assert_eq!(crop_front(&plain, &s).dimensions(), (2184, 1470));

    let portrait = RgbImage::from_fn(1470, 2184, |x, y| {
        if (x / 5 + y / 7) % 2 == 0 { Rgb([250, 250, 250]) } else { Rgb([10, 10, 10]) }
    });
    let sp = split(&portrait, &Options::default());
    assert_eq!(sp.method, Method::Portrait);
    assert_eq!((sp.front_x0, sp.front_x1, sp.sure), (0, 1470, 0.0));
    assert_eq!(crop_front(&portrait, &sp).dimensions(), (1470, 2184));
}

/// Regression test for P1-1: a large landscape image that is nearly square
/// (e.g. 1601x1600) must never return downscaled coordinates like `front_x1 = 800`.
#[test]
fn near_square_big_landscape_keeps_full_width() {
    for (w, h) in [(1601, 1600), (2001, 2000)] {
        let img = RgbImage::from_fn(w, h, |x, y| {
            if (x / 4 + y / 4) % 2 == 0 { Rgb([250, 250, 250]) } else { Rgb([10, 10, 10]) }
        });
        let s = split(&img, &Options::default());
        assert_eq!(s.width, w);
        assert_eq!(s.height, h);
        assert_eq!(s.front_x1, w, "size {w}x{h} returned wrong front_x1 {}", s.front_x1);
        assert!(s.front_x0 < s.front_x1);
        assert_eq!(crop_front(&img, &s).dimensions(), (s.front_x1 - s.front_x0, h));
    }
}

/// Regression test for P1-2 (trap 6): zero-dimension images must never divide
/// by zero, produce NaN, or claim `Method::Spine`.
#[test]
fn zero_dimension_images_never_produce_nan() {
    for (w, h) in [(0, 0), (100, 0), (0, 100), (1200, 0)] {
        let img = RgbImage::new(w, h);
        let d = edge_density(&img);
        assert!(d.is_finite() && d == 0.0, "edge_density({w}x{h}) = {d}");
        let s = split(&img, &Options::default());
        assert_ne!(s.method, Method::Spine, "size {w}x{h} should not report Spine");
        assert!(s.score.is_finite(), "size {w}x{h} score is not finite: {}", s.score);
        assert!(s.no_spine.is_finite(), "size {w}x{h} no_spine is not finite: {}", s.no_spine);
        assert!(s.sure.is_finite() && s.sure == 0.0, "size {w}x{h} sure = {}", s.sure);
        assert!(s.front_x0 <= s.front_x1 && s.front_x1 <= w);
    }
}

#[test]
fn min_width_boundary_and_degenerate_sizes() {
    let tiny_1x1 = RgbImage::from_pixel(1, 1, Rgb([120, 120, 120]));
    let s1 = split(&tiny_1x1, &Options::default());
    assert_eq!(s1.front_x1, 1);

    let below_min = RgbImage::from_fn(MIN_WIDTH - 1, 60, |x, y| {
        if (x / 3 + y / 4) % 2 == 0 { Rgb([250, 250, 250]) } else { Rgb([10, 10, 10]) }
    });
    let s_below = split(&below_min, &Options::default());
    assert_eq!(s_below.method, Method::NoSpine);
    assert_eq!(s_below.confidence, Confidence::Low);

    let at_min = RgbImage::from_fn(MIN_WIDTH, 60, |x, y| {
        if (x / 3 + y / 4) % 2 == 0 { Rgb([250, 250, 250]) } else { Rgb([10, 10, 10]) }
    });
    let s_at = split(&at_min, &Options::default());
    assert!(s_at.score.is_finite() && s_at.no_spine.is_finite() && s_at.sure.is_finite());
    assert!(s_at.front_x0 < s_at.front_x1 && s_at.front_x1 == MIN_WIDTH);

    let thin = RgbImage::from_fn(MIN_WIDTH, 1, |x, _| {
        if x.is_multiple_of(2) { Rgb([250, 250, 250]) } else { Rgb([10, 10, 10]) }
    });
    let s_thin = split(&thin, &Options::default());
    assert!(s_thin.score.is_finite() && s_thin.no_spine.is_finite() && s_thin.sure.is_finite());
    assert_eq!(crop_front(&thin, &s_thin).dimensions(), (s_thin.front_x1 - s_thin.front_x0, 1));
}

#[test]
fn square_image_is_portrait() {
    let sq = RgbImage::from_fn(800, 800, |x, y| {
        if (x / 4 + y / 4) % 2 == 0 { Rgb([250, 250, 250]) } else { Rgb([10, 10, 10]) }
    });
    let s = split(&sq, &Options::default());
    assert_eq!(s.method, Method::Portrait);
    assert_eq!(s.confidence, Confidence::High);
    assert_eq!((s.front_x0, s.front_x1, s.sure), (0, 800, 0.0));
    assert_eq!(s.spine(), None);
}

#[test]
fn edge_density_handles_plain_textured_big_and_narrow_images() {
    let plain = RgbImage::from_pixel(800, 538, Rgb([100, 100, 100]));
    assert_eq!(edge_density(&plain), 0.0);

    let textured = RgbImage::from_fn(800, 538, |x, _| {
        if x.is_multiple_of(2) { Rgb([250, 250, 250]) } else { Rgb([10, 10, 10]) }
    });
    assert!(edge_density(&textured) > 0.5);

    let big_textured = RgbImage::from_fn(2184, 1470, |x, y| {
        if (x / 6 + y / 6) % 2 == 0 { Rgb([250, 250, 250]) } else { Rgb([10, 10, 10]) }
    });
    assert!(edge_density(&big_textured) > 0.03);

    let one_col = RgbImage::from_pixel(1, 100, Rgb([200, 200, 200]));
    assert_eq!(edge_density(&one_col), 0.0);
}

#[test]
fn has_spine_true_forces_spine_even_on_plain_landscape() {
    let plain = RgbImage::from_pixel(800, 538, Rgb([100, 100, 100]));
    let o = Options { has_spine: Some(true), ..Default::default() };
    let s = split(&plain, &o);
    assert_eq!(s.method, Method::Spine);
    assert!(s.spine().is_some());
    assert!(s.front_x0 < s.front_x1 && s.front_x1 == 800);
}

#[test]
fn confidence_ordering_and_non_spine_invariants() {
    assert!(Confidence::Low < Confidence::Medium);
    assert!(Confidence::Medium < Confidence::High);

    let plain = RgbImage::from_pixel(800, 538, Rgb([100, 100, 100]));
    let s_nc = split(&plain, &Options::default());
    assert_eq!(s_nc.method, Method::NotCover);
    assert_eq!(s_nc.confidence, Confidence::Low);
    assert_eq!(s_nc.sure, 0.0);
    assert_eq!(s_nc.spine(), None);

    let s_ns = split(&plain, &Options { has_spine: Some(false), ..Default::default() });
    assert_eq!(s_ns.method, Method::NoSpine);
    assert_eq!(s_ns.confidence, Confidence::Medium);
    assert_eq!(s_ns.sure, 0.0);
    assert_eq!(s_ns.spine(), None);
}

#[test]
fn crop_front_clamps_out_of_bounds_and_inverted_split() {
    let img = RgbImage::from_pixel(100, 60, Rgb([50, 50, 50]));
    let bad = Split {
        width: 500,
        height: 400,
        spine_start: None,
        front_x0: 80,
        front_x1: 20, // inverted
        method: Method::NoSpine,
        confidence: Confidence::Low,
        score: 0.0,
        no_spine: 99.0,
        sure: 0.0,
    };
    assert_eq!(crop_front(&img, &bad).dimensions(), (0, 60));

    let wide = Split { front_x0: 50, front_x1: 999, ..bad };
    assert_eq!(crop_front(&img, &wide).dimensions(), (50, 60));
}

/// A heavily textured continuous scene (high edge density, no spine) must not
/// be mistaken for a jacket with a spine.
#[test]
fn textured_continuous_scene_without_spine_is_not_spine() {
    let img = RgbImage::from_fn(800, 538, |x, y| {
        let diag = (x + y) / 14;
        let stripe = (x.wrapping_mul(3) + y.wrapping_mul(5)) / 19;
        if (diag + stripe).is_multiple_of(2) {
            Rgb([235, 210, 190])
        } else {
            Rgb([45, 65, 95])
        }
    });
    assert!(edge_density(&img) > 0.05, "scene should have high edge density");
    let s = split(&img, &Options::default());
    assert_ne!(s.method, Method::Spine, "continuous scene must not report Spine: {s:?}");
    assert_eq!(s.sure, 0.0);
}

/// A two-half image with one sharp vertical seam near the centre and continuous
/// texture across the other side must not be classified as a spine.
#[test]
fn two_half_image_with_single_seam_is_not_spine() {
    let img = RgbImage::from_fn(800, 538, |x, y| {
        if x < 422 {
            // continuous diagonal texture running across the left spine zone
            if ((x + y) / 12).is_multiple_of(2) {
                Rgb([210, 170, 150])
            } else {
                Rgb([70, 50, 60])
            }
        } else if ((x + y * 2) / 16).is_multiple_of(2) {
            Rgb([240, 240, 245])
        } else {
            Rgb([90, 130, 180])
        }
    });
    let s = split(&img, &Options::default());
    assert_ne!(s.method, Method::Spine, "two-half image must not report Spine: {s:?}");
}

/// A standard 42 px white spine (379..421) whose right edge blends into a white
/// margin, surrounded by a strong 53 px outer frame (373..426), should pick the
/// real standard spine rather than the false wide frame.
#[test]
fn standard_white_spine_with_outer_frame_is_not_fooled_into_wide_spine() {
    let img = RgbImage::from_fn(800, 538, |x, y| {
        if x < 373 {
            if (x / 50 + y / 70).is_multiple_of(2) { Rgb([190, 150, 140]) } else { Rgb([95, 70, 65]) }
        } else if x < 379 {
            // back margin strip next to the spine
            Rgb([140, 120, 125])
        } else if x < 426 {
            // white spine (379..421) blending seamlessly into white front margin (421..426)
            Rgb([250, 250, 250])
        } else if y > 70 && y < 460 {
            // front cover picture starting at 426 (with white top/bottom margin like real jackets)
            if (x / 40 + y / 60).is_multiple_of(2) { Rgb([60, 110, 170]) } else { Rgb([210, 140, 160]) }
        } else {
            Rgb([250, 250, 250])
        }
    });
    let s = split(&img, &Options::default());
    assert_eq!(s.method, Method::Spine);
    let (l, r) = s.spine().expect("should detect spine");
    assert!(l.abs_diff(379) <= 1, "left edge {l} should be near 379 (not outer frame 373)");
    assert!(r.abs_diff(421) <= 2, "right edge {r} should be near 421 (not outer frame 426)");
}
