//! Run `jacket_split::split` on every image in a folder and print one CSV row each.
//!
//! ```text
//! cargo run --release --example split -- <folder> > result.csv
//! ```
//!
//! Columns: file,width,height,spine_start,front_x0,front_x1,method,confidence,score,no_spine,sure
//!
//! A file that cannot be opened or decoded is reported on stderr and skipped;
//! the rest of the folder still runs. A summary line goes to stderr at the end.
use std::{env, fs, process};

/// Quote a CSV field when it holds a comma, a quote or a line break.
fn csv(field: &str) -> String {
    if field.contains([',', '"', '\n', '\r']) {
        format!("\"{}\"", field.replace('"', "\"\""))
    } else {
        field.to_string()
    }
}

fn main() {
    let Some(dir) = env::args().nth(1) else {
        eprintln!("usage: split <folder>");
        process::exit(2);
    };
    let entries = match fs::read_dir(&dir) {
        Ok(e) => e,
        Err(e) => {
            eprintln!("error: cannot read folder {dir}: {e}");
            process::exit(2);
        }
    };
    let mut paths: Vec<std::path::PathBuf> = Vec::new();
    for entry in entries {
        let entry = match entry {
            Ok(e) => e,
            Err(e) => {
                eprintln!("warning: skipped unreadable folder entry ({e})");
                continue;
            }
        };
        let path = entry.path();
        let is_image = path
            .extension()
            .and_then(|ext| ext.to_str())
            .is_some_and(|ext| matches!(ext.to_ascii_lowercase().as_str(), "jpg" | "jpeg" | "png" | "webp"));
        if is_image {
            paths.push(path);
        }
    }
    paths.sort_by(|a, b| a.file_name().cmp(&b.file_name()));

    println!("file,width,height,spine_start,front_x0,front_x1,method,confidence,score,no_spine,sure");
    let (mut done, mut skipped) = (0usize, 0usize);
    for path in paths {
        let name = path.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
        let img = match image::open(&path) {
            Ok(i) => i.to_rgb8(),
            Err(e) => {
                eprintln!("warning: skipped {name}: cannot open it as an image ({e})");
                skipped += 1;
                continue;
            }
        };
        let s = jacket_split::split(&img, &jacket_split::Options::default());
        println!("{},{},{},{},{},{},{:?},{:?},{:.3},{:.3},{:.0}", csv(&name), s.width, s.height,
            s.spine_start.map(|v| v.to_string()).unwrap_or_default(),
            s.front_x0, s.front_x1, s.method, s.confidence, s.score, s.no_spine, s.sure);
        done += 1;
    }
    eprintln!("{done} image(s) done, {skipped} skipped");
}
