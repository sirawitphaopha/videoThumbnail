# jacket-split

**English** | [ไทย](README.th.md)

[![crates.io](https://img.shields.io/crates/v/jacket-split?label=crates.io)](https://crates.io/crates/jacket-split)
[![docs](https://img.shields.io/docsrs/jacket-split?label=docs)](https://docs.rs/jacket-split)
[![license](https://img.shields.io/badge/license-MIT%20OR%20Apache--2.0-blue)](#license)

A DVD or Blu-ray jacket is scanned as one wide picture: back cover, spine, front cover. To show it as a poster, you have to cut the front cover off at exactly the right column, and on a thousand jackets nobody wants to do that by hand. `jacket-split` looks at the pixels alone, finds both spine edges, and tells you how sure it is, so your program can crop the clear ones on its own and send only the doubtful few to a person.

```rust
use jacket_split::{crop_front, split, Confidence, Method, Options};

let img = image::open("jacket.jpg")?.to_rgb8();
let s = split(&img, &Options::default());

match (s.method, s.confidence) {
    (Method::Spine, Confidence::High) => crop_front(&img, &s).save("poster.jpg")?,
    (Method::NotCover, _) => { /* a still or a plain photo, not a jacket */ }
    _ => { /* show it to a person: s.sure says how sure the crate was */ }
}
```

- Works on the image alone: no file names, no catalogue data, no network
- Takes decoded pixels (`image::RgbImage`), so any format your program can open works
- Handles 800 px scans and large ones (2184 px wide) alike
- No AI model to download: plain arithmetic over the pixels with a few hundred learned numbers compiled in
- Pure Rust, depends only on the `image` crate

The full guide, with every function, every option, how it works and the version history, is in [GUIDE.md](GUIDE.md).

## What's new

**0.6.0**

- Improved white-on-white spine pairing in `src/native.rs` (tightened width penalty, slightly eased centering penalty, and penalized wide pairs when a strong full-height edge sits inside the standard spine zone): on the 674 hand-checked real covers, 800 px edge errors dropped from 7 to 2 (671/674 within ±1 px, 670/674 at full resolution, 0 regressions)
- Set explicit MSRV `rust-version = "1.88"` in `Cargo.toml` and clarified portrait `NotCover` behaviour in `src/lib.rs`
- Added 3 synthetic tests in `tests/synthetic.rs` (25 synthetic + 2 docs + 17 doctests = 44 passing) covering continuous textured scenes, two-half single-seam covers, and wide outer-frame decoys
- Hardened local tooling: `just audit`, `just fmt-new`, `just build-web`, pre-commit guardrail hook, and multi-line/raw-string stripping plus `examples/` scanning in `scripts/check-rust-guard.mjs`
- Rebuilt the interactive web app as **Web 5.1.0** (`web/` → single-file `tool/app/index.html`, React 19 + Vite 6 + Tailwind 4 + `lucide-react`) ready for offline `file://` and GitHub Pages, with TH/EN language switch, single-file/folder upload, File System Access auto-save (`jacket-split-results.json`), symmetry mirror guide, independent pixel grid toggle, 2-row Sort + Filter bar with live counts, split 50/50 toggles + 4 difficulty tags with synthetic SVG diagrams, and lane-separated overlapping cut lines

**0.5.2**

- Fixed nearly-square large landscape scans (such as 1601×1600) returning a downscaled `front_x1` (800 instead of the full width)
- Guarded zero-height images (`h == 0`) against division by zero and `NaN` in `split` and `edge_density`
- Guaranteed 8-byte alignment for WebAssembly output buffers (`js_alloc`/`js_free`), added pointer/alignment checks in `js_split`, and added source-hash freshness verification (`bindings/wasm/build.mjs --check`)
- Added `#[must_use]` on public functions, `Copy` on `Split`, clamped bounds in `crop_front`, switched `examples/split.rs` to `PathBuf`, and replaced the `HashMap` in `refine_pair` with a small `Vec`
- Split large-scan scaling/refinement into `src/scale.rs`, expanded tests to 24 integration tests + 17 doctests (including big-scan spine refinement and version-sync checks in `tests/docs.rs`), and added a `justfile`

**0.5.1**

- The documentation of `Options::has_spine` had the two values the wrong way round. `Some(false)` means "no spine", as the code always did; only the text changed
- Landscape images narrower than 100 px come back as `NoSpine` with `Low` confidence instead of `Portrait`
- A `poster_ratio` that cannot be a width (zero, negative, NaN, infinite) falls back to 0.71 instead of giving an empty box
- The example program warns about files it cannot open and carries on with the rest of the folder
- API documentation on every public item, and this README and the guide in two languages

**0.5.0**

- Both spine edges are chosen together by looking at the whole jacket: centred spine, common spine widths, edges that run from top to bottom
- `sure` (percent) and `confidence`, fitted on leave-one-set-out results
- Covers that are one picture across, or two halves with no strip between, come back as `NoSpine`

**0.4.1**

- A real spine edge must run long and unbroken from top to bottom

Every version in detail: [GUIDE.md](GUIDE.md), section 9.

## What comes back

| `method` | Meaning | Crop box `front_x0 .. front_x1` |
| --- | --- | --- |
| `Spine` | Both spine edges found | From the end of the spine to the right edge |
| `NoSpine` | Landscape, no spine (one picture across, like many VR covers) | A portrait box at the right, `poster_ratio` wide |
| `Portrait` | Already taller than wide | The whole image |
| `NotCover` | A plain photo or a still, not a printed cover | The whole image |

`sure` is the chance, in percent, that both spine edges are within 1 px (at 800 px wide) of where a person would put them. `confidence` is `High` at 95 % and over, `Medium` from 80 %, `Low` below. If you already know a title has no spine (a VR title, say), pass `Options { has_spine: Some(false), ..Default::default() }`.

## How it works

1. Every column near the middle gets a score from a small learned linear model over edge measurements: how many rows change colour there, in which bands, how evenly, and whether a picture box begins 2 px inside the spine
2. Both edges are chosen together over every allowed pair: the back and front are the same width so the spine is centred, spines come in a few common widths, and a real spine edge runs unbroken from top to bottom
3. A second small model decides whether there is a spine at all, partly by checking whether a picture runs straight across the chosen edges
4. Scans wider than 1000 px are measured on an 800 px copy, then the edges are moved to the sharpest columns at full size

The guide, section 6, has every rule and number.

## Accuracy

Four sets of hand-checked scans. Measured leave-one-set-out (trained on three sets, measured on the fourth, in turn):

| Set | Jackets with a spine | Either edge off by more than 1 px |
| --- | --- | --- |
| 1 | 123 | 0 |
| 2 (many white on white spines) | 151 | 6 |
| 3 | 122 | 0 |
| 4 (wide 52 and 80 px spines) | 177 | 0 |

Run again on 2026-12-17 with `0.6.0` over all 674 real covers (not leave-one-set-out): 671/674 (99.55%) right within ±1 px at 800 px scale (2 edge errors, 1 type error) and 670/674 (99.41%) at full resolution, with 0 regressions and no no-spine cover mistaken for a jacket.

## Example tool

```text
cargo run --release --example split -- path/to/jackets > result.csv
```

One CSV row per image. Files that cannot be opened are reported and skipped; the rest of the folder still runs.

## Tests

- Synthetic jackets drawn in code: a standard and a wide spine, a portrait poster, a plain image, the caller saying there is or is not a spine, a landscape image too small to measure, and poster ratios that cannot be a width (`tests/synthetic.rs`)
- Every code example in the API documentation and in both guides runs as a test
- The compiler and clippy refuse `unwrap`, `expect` and `unsafe` outside one labelled file, and the crate has no clippy warnings
- No real cover art is in this crate: covers are copyrighted, and the hand-checked sets stay with the author

```text
cargo test --release
```

Latest run (2026-12-17): 27 tests (`tests/synthetic.rs` 25, `tests/docs.rs` 2) and 17 code examples (API documentation and both guides) pass; 6 of the examples open files, so they are compiled but not run. Speed on a home laptop, decoding included: about 13 ms per 800 px scan and 100 ms per 2184 px scan.

## How the code is laid out

| File | What it holds |
| --- | --- |
| `src/lib.rs` | Crate documentation, the public types (`Method`, `Confidence`, `Options`, `Split`), `split` and `crop_front` |
| `src/features.rs` | Measuring the image: colour steps between columns, edge statistics per band of rows, `edge_density` |
| `src/native.rs` | Finding the spine at the image's own size (pairing, the spine classifier, `sure`) |
| `src/scale.rs` | Big scans measured on an 800 px wide copy, with each edge snapped back at full size (`refine_pair`) |
| `src/weights.rs` | The learned numbers and the fixed thresholds |
| `examples/split.rs` | The folder-to-CSV example program |
| `tests/synthetic.rs` `tests/docs.rs` | Tests on jackets drawn in code (including large scans and edge cases) and version-sync checks across the READMEs and guides |
| `bindings/wasm/` | A WebAssembly build that decodes the file and calls `split`, so a web page gets the crate's exact result (`node bindings/wasm/build.mjs`, `--check` verifies freshness) |
| `web/` `tool/app/index.html` | Interactive web app (Web 5.1.0: React 19, Vite 6, Tailwind 4, `lucide-react`, TH/EN, folder JSON auto-save) bundled as a single HTML file for offline use or GitHub Pages (`just build-web`) |
| `justfile` | Runs the full local check suite (`just check`: guardrails, clippy, file size, WASM freshness, tests; plus `just audit`, `just fmt-new`, `just build-web`) |
| `scripts/file-size.mjs` | File size watcher: warns when a code file passes 450 or 600 lines or a function passes 200 (warns only, never blocks a commit) |
| `scripts/check-rust-guard.mjs` `scripts/check-clippy.mjs` | Guardrail checks: no `unwrap` `expect` or `unsafe` outside the one labelled file, and no new clippy warnings |

## License

MIT OR Apache-2.0
