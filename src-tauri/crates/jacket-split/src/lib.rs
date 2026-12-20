//! Find the spine on a wide DVD or Blu-ray jacket scan, so the front cover
//! can be cut out as a portrait poster.
//!
//! A jacket scan is one wide picture laid out as **back | spine | front**.
//! [`split`] looks at the pixels alone and tells you
//!
//! - whether the image has a spine, has none (one picture across, like many
//!   VR covers), is already portrait, or is not a cover at all,
//! - which columns the spine and the front cover occupy,
//! - how sure it is, in percent, so your program can ask a person to check
//!   the doubtful ones.
//!
//! It needs no AI model and no files at run time: it is plain arithmetic over
//! the pixels, with a few hundred learned numbers compiled in.
//!
//! # Quick start
//!
//! Decode the image with the [`image`] crate (JPEG, PNG, WebP, whatever you
//! use), turn it into RGB and pass it in:
//!
//! ```
//! use image::{Rgb, RgbImage};
//! use jacket_split::{crop_front, split, Method, Options};
//!
//! // A made-up 800 x 538 jacket: patterned back, dark 41 px spine, light front.
//! let img = RgbImage::from_fn(800, 538, |x, y| match x {
//!     0..=379 if (x / 60 + y / 80) % 2 == 0 => Rgb([200, 180, 170]),
//!     0..=379 => Rgb([120, 90, 80]),
//!     380..=420 => Rgb([20, 20, 30]),
//!     _ if x > 451 && x < 770 && y > 40 && y < 500 => Rgb([180, 120, 140]),
//!     _ => Rgb([240, 220, 230]),
//! });
//!
//! let s = split(&img, &Options::default());
//! assert_eq!(s.method, Method::Spine);
//! assert_eq!(s.spine(), Some((380, 421))); // spine is columns 380 to 420
//! assert_eq!((s.front_x0, s.front_x1), (421, 800));
//!
//! let poster = crop_front(&img, &s); // the front cover, 379 x 538
//! assert_eq!(poster.dimensions(), (379, 538));
//! ```
//!
//! In a real program you would open a file instead:
//!
//! ```ignore
//! let img = image::open("jacket.jpg")?.to_rgb8();
//! let s = jacket_split::split(&img, &Default::default());
//! ```
//!
//! # What comes back
//!
//! Every call returns a [`Split`]. Its [`method`](Split::method) says what
//! kind of image it is, and the crop box `front_x0 .. front_x1` is always
//! filled in, so you can crop without checking the method first.
//!
//! | [`Method`] | Meaning | Crop box `front_x0 .. front_x1` |
//! | --- | --- | --- |
//! | [`Spine`](Method::Spine) | Both spine edges found | From the end of the spine to the right edge |
//! | [`NoSpine`](Method::NoSpine) | Landscape, but no spine (one picture across) | A portrait box at the right edge, [`poster_ratio`](Options::poster_ratio) wide |
//! | [`Portrait`](Method::Portrait) | The image is already taller than it is wide | The whole image |
//! | [`NotCover`](Method::NotCover) | Looks like a plain photo or a still, not a printed cover | The whole image |
//!
//! # How sure it is
//!
//! [`Split::sure`] is the chance, in percent, that both spine edges are within
//! 1 pixel (at 800 px wide) of where a person would put them. It was fitted on
//! hundreds of hand-checked jackets, each one scored by a model that had not
//! seen it. Only [`Spine`](Method::Spine) results get a value; everything else
//! gets 0, because there is no spine cut to trust.
//!
//! [`Split::confidence`] puts it in three steps:
//!
//! | Method | [`High`](Confidence::High) | [`Medium`](Confidence::Medium) | [`Low`](Confidence::Low) |
//! | --- | --- | --- | --- |
//! | `Spine` | `sure` 95 or more | `sure` 80 to 95 | `sure` below 80 |
//! | `NoSpine` | never | you passed [`Options::has_spine`], or the classifier is very sure (`no_spine` 3 or more) | otherwise, and images too small to measure |
//! | `Portrait` | always | never | never |
//! | `NotCover` | never | never | always |
//!
//! A sensible rule: crop `Spine` results with `High` confidence on your own,
//! and show the rest to a person.
//!
//! # When you already know
//!
//! If your catalogue already says whether a title has a spine, pass it in
//! [`Options::has_spine`] and the crate skips that decision:
//!
//! ```
//! use jacket_split::{split, Method, Options};
//! # let img = image::RgbImage::from_pixel(800, 538, image::Rgb([100, 100, 100]));
//! // a VR title: the cover is one picture with no spine
//! let vr = Options { has_spine: Some(false), ..Default::default() };
//! let s = split(&img, &vr);
//! assert_eq!(s.method, Method::NoSpine);
//! assert_eq!(s.front_x1 - s.front_x0, 382); // 538 px tall x 0.71
//! ```
//!
//! # Large scans
//!
//! Scans wider than 1000 px are measured on an 800 px wide copy (the size the
//! numbers were learned at), then each spine edge is moved to the sharpest
//! column nearby at full size. The returned columns are always in the
//! coordinates of the image you passed in.
//!
//! # How it works
//!
//! 1. Every column near the middle gets a score from a small learned linear
//!    model over edge measurements: how many rows change colour there, in
//!    which bands, how evenly, and whether a picture box begins 2 px inside
//!    the spine.
//! 2. Both spine edges are chosen together by looking at the whole jacket.
//!    The back and the front are the same width, so the spine sits in the
//!    middle. Spines come in a few common widths, and a real spine edge runs
//!    long and unbroken from top to bottom.
//! 3. A small classifier decides whether there is a spine at all, partly by
//!    checking whether a picture runs straight across the chosen edges.
//! 4. An image with few strong edges and no clear spine is reported as
//!    [`NotCover`](Method::NotCover).
//!
//! # Limits
//!
//! - It is made for landscape jackets. It does not tell a portrait poster
//!   from a portrait photo (though a very plain portrait image with few strong
//!   edges is reported as [`NotCover`](Method::NotCover) when
//!   [`Options::has_spine`] is `None`).
//! - Landscape images narrower than 100 px are too small to measure. They
//!   come back as [`NoSpine`](Method::NoSpine) with [`Low`](Confidence::Low)
//!   confidence and a portrait box at the right, so a person can look.
//! - A white spine on a white jacket, and pictures that run across the spine,
//!   are the hardest cases. They usually come back with a low `sure`.

use image::RgbImage;

// How the code is laid out (each file says what it does in its first lines):
// lib.rs      the types callers see, `split` and `crop_front`
// features.rs measuring the image (colour steps, edge statistics, features)
// native.rs   finding the spine at the image's own size
// scale.rs    big scans measured on a smaller copy, snapping edges back at full size
// weights.rs  the numbers the models learned
mod features;
mod native;
mod scale;
mod weights;

pub use features::edge_density;
use scale::split_scaled;
use weights::{NOSPINE_T, NOTCOVER_DENSITY};

// Every code example in both guides runs as a test.
#[cfg(doctest)]
#[doc = include_str!("../GUIDE.md")]
pub struct GuideExamples;

#[cfg(doctest)]
#[doc = include_str!("../GUIDE.th.md")]
pub struct GuideExamplesThai;

/// What kind of image [`split`] decided it was looking at.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Method {
    /// The image is already taller than it is wide: use it whole.
    Portrait,
    /// Both spine edges were found. The front cover starts at
    /// [`Split::front_x0`].
    Spine,
    /// Landscape, but there is no spine to cut at (for example a VR cover
    /// that is one picture across). The crop box is a portrait box at the
    /// right edge, [`Options::poster_ratio`] wide.
    NoSpine,
    /// It does not look like a printed cover at all (for example a plain
    /// photo or a still from the film). Better not shown as a cover.
    NotCover,
}

/// How far to trust a [`Split`], in three ordered steps (`c >= Confidence::Medium` works).
///
/// For [`Method::Spine`] it follows [`Split::sure`]. The table on the
/// [crate page](crate#how-sure-it-is) lists the other methods.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum Confidence {
    /// Show it to a person. For `Spine`: below 80 % sure.
    Low,
    /// For `Spine`: 80 to 95 % sure.
    Medium,
    /// For `Spine`: 95 % sure or more. `Portrait` is always `High`.
    High,
}

/// The poster ratio used when [`Options::poster_ratio`] cannot be a width.
pub const DEFAULT_POSTER_RATIO: f32 = 0.71;

/// Landscape images narrower than this many pixels are too small to measure.
pub const MIN_WIDTH: u32 = 100;

/// Settings for [`split`]. Start from [`Options::default`] and change what you need.
///
/// ```
/// use jacket_split::Options;
/// let o = Options { poster_ratio: 0.7, ..Default::default() };
/// assert_eq!(o.has_spine, None);
/// ```
#[derive(Debug, Clone)]
pub struct Options {
    /// Width divided by height of the portrait box used when there is no
    /// spine. Default `0.71`, the shape of a DVD front cover.
    ///
    /// A value that cannot be a width (zero, negative, NaN or infinite) is
    /// replaced by [`DEFAULT_POSTER_RATIO`]. A box wider than the image is cut
    /// down to the image width.
    pub poster_ratio: f32,
    /// What you already know about the spine:
    ///
    /// | Value | Meaning |
    /// | --- | --- |
    /// | `None` (default) | Decide from the image |
    /// | `Some(false)` | The jacket has **no** spine (for example a VR title): always [`Method::NoSpine`] |
    /// | `Some(true)` | The jacket **has** a spine: always look for one, never answer [`Method::NoSpine`] or [`Method::NotCover`] for a landscape scan of normal size |
    ///
    /// Images that are already portrait, or too small to measure, are
    /// reported as such whatever this says.
    pub has_spine: Option<bool>,
}

impl Default for Options {
    fn default() -> Self {
        Options { poster_ratio: DEFAULT_POSTER_RATIO, has_spine: None }
    }
}

impl Options {
    /// The poster ratio actually used: [`DEFAULT_POSTER_RATIO`] when the one
    /// given cannot be a width.
    fn ratio(&self) -> f32 {
        if self.poster_ratio.is_finite() && self.poster_ratio > 0.0 { self.poster_ratio } else { DEFAULT_POSTER_RATIO }
    }
}

/// Width of the portrait box for an image `w` x `h`: at least 1 px, at most the image width.
fn poster_width(w: usize, h: usize, opts: &Options) -> usize {
    ((h as f32 * opts.ratio()).round() as usize).clamp(1, w.max(1))
}

/// What [`split`] found in one image.
///
/// The crop box `front_x0 .. front_x1` is always filled in, whatever the
/// [`method`](Split::method), so [`crop_front`] can always be called.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Split {
    /// Width of the image that was passed in.
    pub width: u32,
    /// Height of the image that was passed in.
    pub height: u32,
    /// First column of the spine. `None` unless the method is [`Method::Spine`].
    pub spine_start: Option<u32>,
    /// First column of the front cover (for [`Method::Spine`], the first
    /// column after the spine).
    pub front_x0: u32,
    /// One past the last column of the front cover (the end is not included).
    pub front_x1: u32,
    /// What kind of image this is.
    pub method: Method,
    /// [`sure`](Split::sure) in three steps.
    pub confidence: Confidence,
    /// Joint score of the chosen pair of spine edges. Higher means clearer
    /// edges. Useful for sorting, not for a fixed threshold.
    pub score: f32,
    /// Output of the spine or no-spine classifier: 1 or more means it saw no spine.
    pub no_spine: f32,
    /// How sure the crate is, in percent, that both spine edges are within
    /// 1 px (at 800 px wide) of where a person would put them. Only
    /// [`Method::Spine`] results get a value; every other method gets 0,
    /// because there is no spine cut to trust and a person should look.
    pub sure: f32,
}

impl Split {
    /// The spine as `(first column, one past the last column)`, or `None`
    /// when there is no spine.
    ///
    /// ```
    /// # use image::{Rgb, RgbImage};
    /// # let img = RgbImage::from_fn(800, 538, |x, y| if x < 380 { if (x / 60 + y / 80) % 2 == 0 { Rgb([200, 180, 170]) } else { Rgb([120, 90, 80]) } } else if x < 421 { Rgb([20, 20, 30]) } else { Rgb([240, 220, 230]) });
    /// let s = jacket_split::split(&img, &Default::default());
    /// if let Some((a, b)) = s.spine() {
    ///     println!("the spine is {} px wide", b - a);
    /// }
    /// ```
    #[must_use]
    pub fn spine(&self) -> Option<(u32, u32)> {
        self.spine_start.map(|s| (s, self.front_x0))
    }
}

/// Look at one jacket image and find its spine and front cover.
///
/// This is the function you want. It never fails and never panics on a
/// normal image: every image gets a [`Split`] with a crop box you can use.
///
/// - Scans wider than 1000 px are measured on an 800 px wide copy, then each
///   spine edge is moved to the sharpest column nearby at full size. The
///   columns in the result are always in the coordinates of `img`.
/// - An image with few strong edges and no clear spine comes back as
///   [`Method::NotCover`], unless you set [`Options::has_spine`].
///
/// ```
/// use jacket_split::{split, Confidence, Method, Options};
/// # let img = image::RgbImage::from_pixel(800, 538, image::Rgb([100, 100, 100]));
/// let s = split(&img, &Options::default());
/// match s.method {
///     Method::Spine if s.confidence == Confidence::High => { /* crop on your own */ }
///     Method::NotCover => { /* not a cover: skip it */ }
///     _ => { /* show it to a person */ }
/// }
/// ```
#[must_use]
pub fn split(img: &RgbImage, opts: &Options) -> Split {
    let (w, h) = img.dimensions();
    let res = split_scaled(img, opts);
    // the classifier saw a spine: it is a jacket. Otherwise a plain photo
    // (few strong edges, no printed text or logos) is not a cover.
    let clear_spine = res.method == Method::Spine && res.no_spine < NOSPINE_T;
    if !clear_spine && opts.has_spine.is_none() && edge_density(img) < NOTCOVER_DENSITY {
        return Split { width: w, height: h, spine_start: None, front_x0: 0, front_x1: w,
            method: Method::NotCover, confidence: Confidence::Low, score: res.score, no_spine: res.no_spine, sure: 0.0 };
    }
    res
}

/// Cut the crop box `front_x0 .. front_x1` (full height) out of the image.
///
/// Pass the same image you gave to [`split`]. For [`Method::Spine`] this is
/// the front cover, for [`Method::NoSpine`] the portrait box at the right,
/// and for the other methods the whole image.
#[must_use]
pub fn crop_front(img: &RgbImage, s: &Split) -> RgbImage {
    let (iw, ih) = img.dimensions();
    let x0 = s.front_x0.min(iw);
    let x1 = s.front_x1.min(iw);
    let cw = x1.saturating_sub(x0);
    let ch = s.height.min(ih);
    image::imageops::crop_imm(img, x0, 0, cw, ch).to_image()
}
