# The jacket-split guide

**English** | [ไทย](GUIDE.th.md)

Everything about `jacket-split` 0.6.0: the functions, the options, what comes back, how sure it is, how it works, and what each version brought.

Every code example in this guide is compiled as a test whenever `cargo test` runs, so if the code ever drifts away from the guide, the tests say so at once.

## Contents

1. Installing
2. Functions
3. Options
4. What comes back
5. Real-world recipes
6. How it works
7. Accuracy
8. Limits
9. Version history

---

## 1. Installing

Add both crates to the `Cargo.toml` of your program. `jacket-split` takes pixels that are already decoded, so you also need the `image` crate to open files, with the formats you use:

```toml
[dependencies]
jacket-split = "0.6"
image = { version = "0.25", default-features = false, features = ["jpeg", "png", "webp"] }
```

`jacket-split` itself depends only on `image` (with no formats turned on) and needs no files at run time.

## 2. Functions

| Function | What it does |
| --- | --- |
| `split(&img, &opts)` | Looks at one jacket and returns a `Split`. This is the one you want |
| `crop_front(&img, &split)` | Cuts the crop box out of the image |
| `Split::spine()` | The spine as `(first column, one past the last)`, or `None` |
| `edge_density(&img)` | How much sharp print the image has, used to tell covers from plain photos |

### split

```rust,no_run
use jacket_split::{split, Options};

let img = image::open("jacket.jpg").expect("cannot open jacket.jpg").to_rgb8();
let s = split(&img, &Options::default());
println!("{:?} {:?}, {:.0} % sure", s.method, s.confidence, s.sure);
```

`split` never fails on a normal image: every image gets a result with a crop box you can use. Scans wider than 1000 px are measured on an 800 px copy and the spine edges are then moved to the sharpest columns at full size, so the columns you get back are always in the coordinates of the image you passed in.

### crop_front

```rust,no_run
use jacket_split::{crop_front, split, Options};

let img = image::open("jacket.jpg").expect("cannot open jacket.jpg").to_rgb8();
let s = split(&img, &Options::default());
crop_front(&img, &s).save("poster.jpg").expect("cannot save poster.jpg");
```

It cuts `front_x0 .. front_x1` at full height. For a jacket with a spine that is the front cover; for a jacket without one, the portrait box at the right; otherwise the whole image. Pass the same image you gave to `split`.

### Split::spine

```rust
use image::{Rgb, RgbImage};
use jacket_split::split;

// patterned back, dark spine from column 380 to 420, light front
let img = RgbImage::from_fn(800, 538, |x, y| match x {
    0..=379 if (x / 60 + y / 80) % 2 == 0 => Rgb([200, 180, 170]),
    0..=379 => Rgb([120, 90, 80]),
    380..=420 => Rgb([20, 20, 30]),
    _ => Rgb([240, 220, 230]),
});
let s = split(&img, &Default::default());
assert_eq!(s.spine(), Some((380, 421)));
```

### edge_density

The share of side-by-side pixel pairs that differ by more than 60 in any colour channel, measured on a copy no larger than 800 px. Printed covers, with their titles and logos, score high; a plain photo or a still from the film scores low. `split` reports `NotCover` below 0.03 when it saw no clear spine.

## 3. Options

`Options` has two fields. Start from `Options::default()` and change what you need.

| Field | Default | Meaning |
| --- | --- | --- |
| `has_spine` | `None` | What you already know about the spine (table below) |
| `poster_ratio` | `0.71` | Width divided by height of the portrait box used when there is no spine |

### has_spine

| Value | Meaning |
| --- | --- |
| `None` | Decide from the image |
| `Some(false)` | The jacket has **no** spine, for example a VR title. Always `NoSpine` |
| `Some(true)` | The jacket **has** a spine. Always look for one; never `NoSpine` or `NotCover` for a landscape scan of normal size |

```rust
use jacket_split::{split, Method, Options};

let img = image::RgbImage::from_pixel(800, 538, image::Rgb([100, 100, 100]));
let vr = Options { has_spine: Some(false), ..Default::default() };
let s = split(&img, &vr);
assert_eq!(s.method, Method::NoSpine);
assert_eq!(s.front_x1 - s.front_x0, 382); // 538 px tall x 0.71
```

Images that are already portrait, or too small to measure, are reported as such whatever `has_spine` says.

### poster_ratio

A value that cannot be a width (zero, negative, NaN or infinite) is replaced by the default 0.71, and a box wider than the image is cut down to the image width, so the crop box is always at least 1 px and never outside the image.

```rust
use jacket_split::{split, Options};

let img = image::RgbImage::from_pixel(800, 538, image::Rgb([100, 100, 100]));
let odd = Options { has_spine: Some(false), poster_ratio: -1.0 };
assert_eq!(split(&img, &odd).front_x1 - split(&img, &odd).front_x0, 382);
```

## 4. What comes back

### Split

| Field | Meaning |
| --- | --- |
| `width`, `height` | Size of the image you passed in |
| `method` | What kind of image it is (next table) |
| `spine_start` | First column of the spine; `None` unless the method is `Spine` |
| `front_x0 .. front_x1` | The crop box, end not included. Always filled in |
| `sure` | Percent sure that both spine edges are within 1 px (at 800 px wide) of where a person would put them. 0 for every method except `Spine` |
| `confidence` | `High`, `Medium` or `Low` (table further down) |
| `score` | Joint score of the chosen spine edges. Higher is clearer; good for sorting |
| `no_spine` | Output of the spine classifier. 1 or more means it saw no spine |

### Method

| Method | Meaning | Crop box |
| --- | --- | --- |
| `Spine` | Both spine edges found | From the end of the spine to the right edge |
| `NoSpine` | Landscape but no spine (one picture across) | A portrait box at the right, `poster_ratio` wide |
| `Portrait` | Already taller than wide | The whole image |
| `NotCover` | Looks like a plain photo or a still, not a printed cover | The whole image |

### Confidence

| Method | High | Medium | Low |
| --- | --- | --- | --- |
| `Spine` | `sure` 95 or more | `sure` 80 to 95 | `sure` below 80 |
| `NoSpine` | never | you passed `has_spine`, or `no_spine` is 3 or more | otherwise, and images too small to measure |
| `Portrait` | always | never | never |
| `NotCover` | never | never | always |

## 5. Real-world recipes

### Crop the sure ones, show the rest to a person

```rust,no_run
use jacket_split::{crop_front, split, Confidence, Method, Options};

let img = image::open("jacket.jpg").expect("cannot open jacket.jpg").to_rgb8();
let s = split(&img, &Options::default());
match (s.method, s.confidence) {
    (Method::Spine, Confidence::High) => {
        crop_front(&img, &s).save("poster.jpg").expect("cannot save poster.jpg");
    }
    (Method::NotCover, _) => { /* not a cover: leave it out of the shelf */ }
    _ => { /* put it on a list for a person to crop by hand */ }
}
```

On the hand-checked jackets, the cuts below 95 % sure were about one in twenty, and they held 6 of the 7 cuts that were off by 2 px or more (section 7).

### Titles you already know are VR

Pass `has_spine: Some(false)`. The result is a portrait box at the right edge. If you have a face detector, move the box so the face is in the middle; the crate leaves that to you.

### A whole folder to CSV

The crate comes with an example program:

```text
cargo run --release --example split -- path/to/jackets > result.csv
```

It writes one row per image (`file,width,height,spine_start,front_x0,front_x1,method,confidence,score,no_spine,sure`). A file that cannot be opened as an image is reported on the error output and skipped, the rest of the folder still runs, and a summary line comes at the end. File names with a comma or a quote are quoted, so the columns stay in place.

## 6. How it works

1. **Measure.** For every column in the two windows where spine edges can be (43.5 to 49.5 % and 50.5 to 58.5 % of the width) it measures 34 things: how many rows change colour strongly at four thresholds, in which of eight horizontal bands, in the top logo strip and the bottom price strip, how much the column stands out from its neighbours, the average colour step between the four columns on each side, whether brightness changes in one direction along the whole line, and whether a picture box starts 2 px inside the spine (many spines leave a thin margin around their pictures).
2. **Score each column.** A logistic model per side turns those numbers into a score. The column models do not know where the spine usually is; that is judged in the next step.
3. **Choose both edges together**, over every allowed pair, by looking at the whole jacket:
   - the back and the front are the same width, so the spine is centred (566 of 573 checked jackets within 1 px at 800 px wide). A pair whose centre is more than about 0.75 px off pays 4 points per pixel;
   - spines come in a few common widths (at 800 px wide): 40 to 45, 50 to 54 and 78 to 84 px. Outside a group costs 1 point per pixel, wider than 46 px pays 5 points, and widths from 34 to 90 px are allowed. The usual 14 mm box gives about 41.5 px, so between 38 and 46 px a pair also pays 0.5 points per pixel away from 41 to 42 px;
   - a real spine edge runs long and unbroken from top to bottom, a text box inside the spine does not: 5 times the longest unbroken run of the weaker edge is added;
   - a column with no edge at all counts as no evidence rather than evidence against (its score is floored at -3), because a spine edge is invisible when the spine and the cover beside it share a colour. The rules above then place it.
4. **Spine or not.** A second small logistic model looks at 13 numbers of the chosen pair, including how often a picture runs straight across either edge. On a jacket the print changes at the spine edge, so textured rows break there; on a VR style cover that is one picture, or two halves with no strip between, the picture runs across.
5. **Faint spines.** If almost nothing crosses either edge (under 3 % of rows), the strip is kept as a spine even when its edges are faint, for example a pale spine on a pale jacket where only the hue changes.
6. **How sure.** `sure` is a logistic over the joint score, how far the winning pair is ahead of the best pair that differs by 2 px or more, and the spine classifier, fitted on results where every jacket was scored by a model that had not seen it.
7. **Not a cover.** An image the classifier saw no spine in, with very few sharp edges (under 3 % of pixel pairs differ by more than 60), is reported as `NotCover`: jackets carry printed text and logos, plain photos and stills do not.
8. **Large scans.** Scans wider than 1000 px are analysed on an 800 px copy, then both edges are moved together to the sharpest nearby columns at full size. Each edge may also look around the mirror image of the other (the spine is centred), and a pair off the centre pays a little. Large scans usually show a one pixel blend column at the edge; the front starts after it and the spine starts on it.
9. **Too small.** A landscape image narrower than 100 px is too small to measure. It comes back as `NoSpine` with `Low` confidence and a portrait box at the right.

## 7. Accuracy

Four sets of hand-checked scans, 800 px and 2184 px wide. Measured leave-one-set-out: the models are trained on three sets and measured on the fourth, in turn.

| Set | Jackets with a spine | Either edge off by more than 1 px |
| --- | --- | --- |
| 1 | 123 | 0 |
| 2 (many white on white spines) | 151 | 6 |
| 3 | 122 | 0 |
| 4 (wide 52 and 80 px spines) | 177 | 0 |

Spine or not, same test: 572 of 573 jackets with a spine kept their spine, and 2 of 72 images without one were taken for jackets.

Run again on 2026-12-13 with the shipped model over all four sets (674 images; this is not leave-one-set-out, so it looks better than real life): 666 right. Of the 8 misses, 7 are cuts off by 2 to 6 px and one is a jacket answered as `NoSpine`. 6 of the 7 bad cuts were below 95 % sure; the one that slipped through was a jacket whose spine picture spills 1 px over its own edge. No image without a spine was taken for a jacket.

## 8. Limits

- It is made for landscape jackets. It was not trained to tell a portrait poster from a portrait photo, so a portrait poster with very little printed text may come back as `NotCover`.
- The hardest cases are a spine the same colour as the back or the front (white on white), a back cover background that runs on into the spine, and pictures that cross the spine. They usually come back with a low `sure`.
- Landscape images narrower than 100 px are not measured (section 6, step 9).

## 9. Version history

### 0.6.0 (2026-12-17)

- Refined spine-pair scoring in `src/native.rs` (`width_pen` weight `0.5 → 1.0`, centering penalty `4.0 → 3.0`, and an inner-edge penalty of `8.0` for wide candidates `dk > 46` when a strong full-height `s30` edge sits in the standard spine zone): on all 674 real covers, 800 px edge errors dropped from 7 to 2 (`671/674` within ±1 px, `670/674` at full resolution, 0 regressions)
- Declared explicit MSRV `rust-version = "1.88"` in `Cargo.toml` and documented very plain portrait `NotCover` behaviour in `src/lib.rs`
- Added 3 synthetic tests in `tests/synthetic.rs` (25 synthetic + 2 docs + 17 doctests) covering continuous textured scenes, two-half single-seam covers, and wide outer-frame decoys
- Added `just audit`, `just fmt-new`, `just build-web`, pre-commit guardrail hook, and multi-line comment / raw-string / `examples/` support in `scripts/check-rust-guard.mjs`
- Rebuilt the interactive web tool as **Web 5.1.0** (`web/` → single-file `tool/app/index.html`, React 19 + Vite 6 + Tailwind 4 + `lucide-react`) for offline use and GitHub Pages, adding TH/EN switch, single-file/folder upload, File System Access auto-save (`jacket-split-results.json`), symmetry mirror guide, independent pixel grid toggle, 2-row Sort + Filter bar with live counts, split 50/50 + 4 difficulty tags with SVG diagrams, and lane-separated overlapping cut lines

### 0.5.2 (2026-12-16)

- Fixed large nearly-square landscape scans (such as 1601×1600) returning a downscaled `front_x1` (800) instead of the full image width
- Guarded zero-height images (`h == 0`) against division by zero and `NaN` in `split`, `edge_density`, and internal helpers
- Guaranteed 8-byte alignment for WebAssembly allocations (`js_alloc`/`js_free` backed by `Vec<u64>`), added null/length/alignment checks in `js_split`, and added `--check` source-hash verification to `bindings/wasm/build.mjs`
- Added `#[must_use]` on `split`, `crop_front`, `edge_density` and `Split::spine`, derived `Copy` for `Split`, clamped `crop_front` against out-of-bounds or inverted `Split` values, updated `examples/split.rs` to use `PathBuf`, and replaced `HashMap` in `refine_pair` with a compact `Vec`
- Split large-scan scaling and refinement into `src/scale.rs`, expanded tests to 22 synthetic tests (including large-scan spine refinement) plus `tests/docs.rs` version checks, and added a `justfile`

### 0.5.1 (2026-12-13)

- The documentation of `Options::has_spine` said `Some(true)` meant "no spine". It is the other way round, as the code, the tests and the README always did: `Some(false)` means no spine. Only the text changed
- A landscape image narrower than 100 px used to come back as `Portrait`, which it is not. It now comes back as `NoSpine` with `Low` confidence and a portrait box at the right
- `poster_ratio` values that cannot be a width (zero, negative, NaN, infinite) used to give an empty crop box. They now fall back to 0.71 (`DEFAULT_POSTER_RATIO`)
- New public constants `DEFAULT_POSTER_RATIO` and `MIN_WIDTH`
- The example program skips files it cannot open, with a warning, instead of stopping, and quotes file names that hold a comma
- Full API documentation on every public item, this guide in two languages, and its examples run as tests
- A WebAssembly build (`bindings/wasm`) that decodes the file and splits it with the crate itself, for use from a web page

### 0.5.0

- Both spine edges are chosen together from every allowed pair by looking at the whole jacket: the spine is centred, comes in a few common widths, and the usual 14 mm box gives about 41.5 px at 800 px wide. The column models no longer see where the spine usually is
- The spine classifier also checks whether a picture runs straight across the chosen edges, so a cover that is one picture, or two halves with no strip between, comes back as `NoSpine`
- A strip that almost nothing crosses is kept as a spine even when its edges are faint
- A column with no edge at all is no evidence either way (its score is floored at -3), so a spine the same colour as its neighbour can still be placed
- `sure` and `confidence`, fitted on leave-one-set-out results
- On large scans both edges are snapped together, each also looking around the mirror image of the other

### 0.4.1

- A real spine edge runs long and unbroken from top to bottom, while a text box inside the spine does not: the longest unbroken run of the weaker edge now adds to a pair's score
- The spine classifier was retrained for the new pairing
- The first version kept in the repository
