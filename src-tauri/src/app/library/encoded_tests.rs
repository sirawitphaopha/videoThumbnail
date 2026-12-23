use super::*;

struct Temp(PathBuf);
impl Drop for Temp {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}
static N: std::sync::atomic::AtomicU32 = std::sync::atomic::AtomicU32::new(0);
fn temp() -> Temp {
    let n = N.fetch_add(1, Ordering::Relaxed);
    let d = std::env::temp_dir().join(format!("ms-encoded-{}-{n}", std::process::id()));
    fs::create_dir_all(&d).unwrap();
    Temp(d)
}
fn found(root: &Path, path: &Path) -> Found {
    Found {
        path: path.to_path_buf(),
        root: root.to_string_lossy().into(),
        size: 1,
        mtime: 1,
        tag: None,
    }
}
fn movie(path: &Path) -> Movie {
    Movie {
        path: path.to_string_lossy().into(),
        ..Movie::default()
    }
}
fn names(list: &[Found]) -> Vec<String> {
    list.iter()
        .map(|f| f.path.file_name().unwrap().to_string_lossy().into())
        .collect()
}
fn paths(t: &Temp) -> (PathBuf, PathBuf) {
    let root = t.0.join("หนัง");
    let dir = root.join("ที่แปลง");
    fs::create_dir_all(&dir).unwrap();
    (root, dir)
}

#[test]
fn encode_folder_is_not_read_but_films_already_on_the_shelf_stay() {
    let t = temp();
    let (root, dir) = paths(&t);
    let (old, new, out) = (
        dir.join("เดิม.mkv"),
        dir.join("ใหม่.mkv"),
        root.join("นอก.mkv"),
    );
    let e = Encodes {
        dir: dir.to_string_lossy().into(),
        ..Encodes::default()
    };
    let list = vec![found(&root, &old), found(&root, &new), found(&root, &out)];
    assert_eq!(names(&e.sort(list, &[movie(&old)])), ["เดิม.mkv", "นอก.mkv"]);
}

#[test]
fn a_folder_with_a_similar_name_is_still_read() {
    let t = temp();
    let (root, dir) = paths(&t);
    let other = root.join("ที่แปลงแล้ว").join("เรื่อง.mkv");
    let e = Encodes {
        dir: format!("{}\\", dir.display()),
        ..Encodes::default()
    };
    assert_eq!(e.sort(vec![found(&root, &other)], &[]).len(), 1);
}

#[test]
fn a_shelf_folder_used_as_encode_folder_hides_only_encoded_files() {
    let t = temp();
    let (root, _) = paths(&t);
    let (film, made) = (root.join("หนัง.mkv"), root.join("หนัง (encode).mkv"));
    let e = Encodes {
        dir: root.to_string_lossy().into(),
        made: vec![made.to_string_lossy().to_uppercase()],
        ..Encodes::default()
    };
    let list = vec![found(&root, &film), found(&root, &made)];
    assert_eq!(names(&e.sort(list, &[])), ["หนัง.mkv"]);
}

#[test]
fn shown_file_goes_on_the_shelf_once_with_its_tag() {
    let t = temp();
    let (root, dir) = paths(&t);
    let made = dir.join("หนัง.mkv");
    fs::write(&made, b"12345").unwrap();
    let tag = EncodeTag {
        id: "7".into(),
        again: 2,
        line: "x265 crf 20".into(),
        adult: true,
    };
    let e = Encodes {
        dir: dir.to_string_lossy().into(),
        made: vec![made.to_string_lossy().into()],
        shown: vec![Shown {
            path: made.clone(),
            root: root.to_string_lossy().into(),
            tag: tag.clone(),
        }],
    };
    let out = e.sort(vec![found(&root, &made)], &[]);
    assert_eq!(out.len(), 1);
    assert_eq!((out[0].size, out[0].tag.as_ref()), (5, Some(&tag)));
    // ไดรฟ์ถอดอยู่ ไม่อ่านแต่ยังรอเรื่องนี้อยู่ · เอาลงแล้วไม่รอ
    let mut m = movie(&made);
    m.encode = Some(tag);
    fs::remove_file(&made).unwrap();
    assert!(e.sort(vec![], &[]).is_empty());
    assert!(e.waits_for(&m));
    assert!(!Encodes::default().waits_for(&m));
}

#[test]
fn library_without_the_tag_opens_and_saves_unchanged() {
    let old = r#"{"id":"1","path":"D:\\a.mkv","name":"a"}"#;
    let m: Movie = serde_json::from_str(old).unwrap();
    assert!(m.encode.is_none());
    assert!(!serde_json::to_string(&m).unwrap().contains("encode"));
}
