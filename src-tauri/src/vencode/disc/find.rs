//! โฟลเดอร์ที่ผู้ใช้ชี้มาคือแผ่นไหม (BUGS ข้อ 1170) · ชี้โฟลเดอร์ของแผ่นหรือโฟลเดอร์ข้างในก็ได้
use std::path::Path;

use super::{DiscKind, Place};

const INSIDE: [(&str, &str, DiscKind); 2] = [
    ("BDMV", "PLAYLIST", DiscKind::Bluray),
    ("VIDEO_TS", "VIDEO_TS.IFO", DiscKind::Dvd),
];

pub fn find(path: &Path) -> Option<Place> {
    path.ancestors().take(3).find_map(|root| {
        let mut inside = INSIDE.into_iter();
        let (.., kind) = inside.find(|(folder, must, _)| root.join(folder).join(must).exists())?;
        Some(Place {
            kind,
            root: root.to_path_buf(),
        })
    })
}

#[cfg(test)]
#[path = "find_tests.rs"]
mod tests;
