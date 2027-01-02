//! เทสเก็บปกเดิมออกจากไฟล์หนังจริง แล้วใส่กลับ (BUGS ข้อ 840.5)
use super::*;
use crate::app::testkit::{TempDir, attach, attached, jpg, movie, tools};
use std::fs;

struct Lab {
    dir: TempDir,
    d: Dirs,
    at: KeepAt,
    movie: PathBuf,
    job: crate::app::jobs::JobGuard,
}

fn lab(keep: usize) -> Lab {
    let dir = TempDir::new("old");
    let movie = movie(dir.path(), "a.mkv");
    Lab {
        d: Dirs {
            tools: tools(),
            work: dir.path().to_path_buf(),
            previews: dir.path().to_path_buf(),
        },
        at: KeepAt {
            root: dir.path().join("ปกเดิม"),
            keep,
            movie: Some("m1".into()),
        },
        dir,
        movie,
        job: Arc::new(crate::app::jobs::Jobs::default()).start(),
    }
}

impl Lab {
    /// เก็บปกทุกอันที่อยู่ในไฟล์ตอนนี้
    fn keep(&self, skip_sha: &str) -> Result<usize, String> {
        let atts = mkv_attachments(&self.d.tools, &self.movie).unwrap();
        let ids: Vec<u64> = atts.iter().map(|a| a.2).collect();
        keep_files(&self.at, &self.d.tools, &self.movie, &atts, &ids, skip_sha)
    }
    fn list(&self) -> Vec<OldCover> {
        load_strict(&self.at.root).unwrap()
    }
    fn images(&self) -> usize {
        fs::read_dir(&self.at.root).map_or(0, |d| {
            d.flatten()
                .filter(|e| e.path().extension().is_some_and(|x| x == "jpg"))
                .count()
        })
    }
}

fn sha(b: &[u8]) -> String {
    crate::media::probe::hex(&Sha256::digest(b))
}

#[test]
fn kept_cover_is_the_same_bytes_and_belongs_to_the_movie() {
    let l = lab(10);
    let old = jpg(40, 60, [1, 2, 3]);
    attach(&l.movie, "cover.jpg", "image/jpeg", &old);
    assert_eq!(l.keep(""), Ok(1));
    let e = &l.list()[0];
    assert_eq!(fs::read(l.at.root.join(&e.file)).unwrap(), old);
    assert_eq!(
        (e.sha.as_str(), e.movie.as_deref()),
        (sha(&old).as_str(), Some("m1"))
    );
    assert_eq!(l.keep(""), Ok(0), "รูปเดิมไม่เก็บซ้ำ");
    assert_eq!(l.images(), 1, "ไม่มีไฟล์ซ้ำค้าง");
}

#[test]
fn same_picture_as_the_new_one_is_not_kept() {
    let l = lab(10);
    let old = jpg(40, 60, [1, 2, 3]);
    attach(&l.movie, "cover.jpg", "image/jpeg", &old);
    assert_eq!(l.keep(&sha(&old)), Ok(0));
    assert_eq!((l.list().len(), l.images()), (0, 0));
}

#[test]
fn over_the_limit_drops_the_oldest_picture_file_too() {
    let l = lab(1);
    let (tall, wide, later) = (
        jpg(40, 60, [1, 2, 3]),
        jpg(60, 40, [9, 9, 9]),
        jpg(40, 60, [200, 0, 0]),
    );
    attach(&l.movie, "cover.jpg", "image/jpeg", &tall);
    attach(&l.movie, "cover_land.jpg", "image/jpeg", &wide);
    assert_eq!(l.keep(""), Ok(2));
    let shas = |l: &Lab| l.list().into_iter().map(|x| x.sha).collect::<Vec<_>>();
    assert_eq!(shas(&l), [sha(&tall), sha(&wide)], "สองรูปของรอบเดียวกันอยู่ครบ");
    // นาฬิกาเครื่องถอยหลัง รูปที่เก็บรอบก่อนมีเวลาใหม่กว่า รูปที่เพิ่งเก็บยังต้องอยู่
    let mut list = l.list();
    list.iter_mut().for_each(|x| x.at += 1_000_000);
    save(&l.at.root, &list).unwrap();
    let other = lab(1);
    fs::copy(&other.movie, &l.movie).unwrap();
    attach(&l.movie, "cover.jpg", "image/jpeg", &later);
    assert_eq!(l.keep(""), Ok(1));
    assert_eq!(shas(&l), [sha(&later)]);
    assert_eq!(l.images(), 1);
}

/// รูปแรกดึงได้ รูปที่สองดึงไม่ได้ ต้องไม่มีรูปค้างที่ไม่มีใครรู้จัก (AUDIT รอบ 1 ข้อ 92 · BUGS ข้อ 1533)
#[test]
fn a_failure_halfway_leaves_no_orphan_picture() {
    let l = lab(10);
    attach(&l.movie, "cover.jpg", "image/jpeg", &jpg(40, 60, [1, 2, 3]));
    let mut atts = mkv_attachments(&l.d.tools, &l.movie).unwrap();
    atts.push(("cover_land.jpg".into(), "image/jpeg".into(), 99));
    let ids: Vec<u64> = atts.iter().map(|a| a.2).collect();
    let r = keep_files(&l.at, &l.d.tools, &l.movie, &atts, &ids, "");
    assert!(r.is_err());
    assert_eq!((l.list().len(), l.images()), (0, 0));
}

/// ส่งลงถังขยะไม่ได้รูปหนึ่ง รูปนั้นต้องยังอยู่ในรายการ และบอกจำนวนที่ค้าง
#[test]
fn a_picture_that_cannot_be_binned_stays_listed() {
    let l = lab(10);
    for (name, shade) in [("cover.jpg", 1), ("cover_land.jpg", 90)] {
        attach(&l.movie, name, "image/jpeg", &jpg(40, 60, [shade, 2, 3]));
    }
    l.keep("").unwrap();
    let stuck = l.list()[0].file.clone();
    let keys = [group_key(&l.list()[0])].into();
    let trash = |p: &Path| {
        if p.ends_with(&stuck) {
            return Err("ถูกจับอยู่".to_string());
        }
        fs::remove_file(p).map_err(|e| e.to_string())
    };
    assert_eq!(
        bin(&l.at.root, &keys, &trash),
        Ok(Binned { sent: 1, left: 1 })
    );
    let left: Vec<String> = l.list().into_iter().map(|x| x.file).collect();
    assert_eq!(left, [stuck]);
    assert_eq!(l.images(), 1);
}

#[test]
fn broken_list_stops_before_anything_changes() {
    let l = lab(10);
    attach(&l.movie, "cover.jpg", "image/jpeg", &jpg(40, 60, [1, 2, 3]));
    fs::create_dir_all(&l.at.root).unwrap();
    fs::write(l.at.root.join("index.json"), b"{broken").unwrap();
    assert!(l.keep("").is_err());
    assert_eq!(
        fs::read(l.at.root.join("index.json")).unwrap(),
        b"{broken",
        "ไม่เขียนทับรายการที่อ่านไม่ได้"
    );
    assert_eq!(l.images(), 0);
}

#[test]
fn unreadable_attachment_is_an_error_not_a_missing_cover() {
    let l = lab(10);
    let ghost = [("cover.jpg".to_string(), "image/jpeg".to_string(), 99)];
    let r = keep_files(&l.at, &l.d.tools, &l.movie, &ghost, &[99], "");
    assert!(r.is_err(), "{r:?}");
    assert_eq!(l.images(), 0, "ไม่ทิ้งไฟล์ค้าง");
}

#[test]
fn put_back_swaps_and_keeps_the_current_cover() {
    let l = lab(10);
    let (old, new) = (jpg(40, 60, [1, 2, 3]), jpg(50, 70, [200, 0, 0]));
    attach(&l.movie, "cover.jpg", "image/jpeg", &old);
    l.keep("").unwrap();
    let l2 = lab(10);
    fs::copy(&l2.movie, &l.movie).unwrap();
    attach(&l.movie, "cover.jpg", "image/jpeg", &new);
    attach(&l.movie, "ฟอนต์.ttf", "font/ttf", b"font");
    let e = l.list().remove(0);
    let (name, checked) = put_back(&l.job, &l.at, &l.d, &l.movie, &e).unwrap();
    assert_eq!((name.as_str(), checked), ("cover.jpg", Ok(())));
    assert_eq!(attached(&l.movie, "cover.jpg"), Some(old), "ได้ปกเดิมคืน");
    assert_eq!(attached(&l.movie, "ฟอนต์.ttf"), Some(b"font".to_vec()));
    assert!(
        l.list().iter().any(|x| x.sha == sha(&new)),
        "ปกที่ถูกแทนเก็บไว้ คืนกลับได้อีกทาง"
    );
}

#[test]
fn put_back_refuses_when_picture_is_gone_or_movie_is_open() {
    let l = lab(10);
    attach(&l.movie, "cover.jpg", "image/jpeg", &jpg(40, 60, [1, 2, 3]));
    l.keep("").unwrap();
    let e = l.list().remove(0);
    let before = fs::read(&l.movie).unwrap();
    {
        let _held = fs::File::open(&l.movie).unwrap();
        assert!(
            put_back(&l.job, &l.at, &l.d, &l.movie, &e)
                .unwrap_err()
                .contains("ถูกเปิดอยู่")
        );
    }
    fs::remove_file(l.at.root.join(&e.file)).unwrap();
    assert!(
        put_back(&l.job, &l.at, &l.d, &l.movie, &e)
            .unwrap_err()
            .contains("หายไปแล้ว")
    );
    assert!(fs::read(&l.movie).unwrap() == before && l.dir.path().exists());
}
