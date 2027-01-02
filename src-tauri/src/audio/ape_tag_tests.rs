use super::*;
use crate::app::testkit::TempDir;

/// ดิสก์ที่เต็มหลังเขียนไปได้ไม่กี่ไบต์
struct Full(std::fs::File, usize);

impl std::io::Write for Full {
    fn write(&mut self, data: &[u8]) -> std::io::Result<usize> {
        let n = data.len().min(self.1);
        if n == 0 {
            return Err(std::io::ErrorKind::StorageFull.into());
        }
        self.1 -= n;
        self.0.write(&data[..n])
    }
    fn flush(&mut self) -> std::io::Result<()> {
        Ok(())
    }
}

impl Cut for Full {
    fn cut(&self, size: u64) -> std::io::Result<()> {
        self.0.set_len(size)
    }
}

/// ไดรฟ์เต็มระหว่างเขียนแท็ก ไฟล์เพลงต้องเหมือนก่อนเขียนทุกไบต์ (BUGS ข้อ 1534)
#[test]
fn a_tag_that_does_not_fit_leaves_the_song_as_it_was() {
    let dir = TempDir::new("ape-tag-full");
    let path = dir.path().join("เพลง.ape");
    std::fs::write(&path, b"sound").unwrap();
    let (file, size) = at_end(&path).unwrap();
    let why = write_or_undo(&mut Full(file, 7), &[9; 40], size).unwrap_err();
    assert_eq!(why.kind(), std::io::ErrorKind::StorageFull);
    assert_eq!(std::fs::read(&path).unwrap(), b"sound");
}
