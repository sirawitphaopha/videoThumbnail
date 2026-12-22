//! ภาพเล็กของรูปบนกระดานกับรายการรูปทั้งหมด · แยกจาก rows.rs ตอนจัดรูปแบบ (BUGS ข้อ 709)
use super::*;

/// ใส่ภาพเล็กที่ทำเสร็จแล้วลงรูปในแถว · คืนว่ามีอะไรเปลี่ยนไหม
pub(super) fn fill_thumbs(
    data: &mut LinkFile,
    cache: &HashMap<String, (PathBuf, u32, u32)>,
) -> bool {
    let mut changed = false;
    for r in &mut data.rows {
        for p in [r.tall.as_mut(), r.wide.as_mut()]
            .into_iter()
            .flatten()
            .chain(r.candidates.iter_mut())
        {
            if p.thumb.is_none()
                && let Some(h) = cache.get(&thumb_key(Path::new(&p.path)))
            {
                p.thumb = Some(h.0.to_string_lossy().to_string());
                if p.width == 0 {
                    p.width = h.1;
                    p.height = h.2;
                }
                changed = true;
            }
        }
    }
    changed
}

/// ทำภาพเล็กของรูปที่ยังไม่มี ทีละ 3 รูปพร้อมกัน แจ้งหน้าจอทีละรูป · กำลังทำอยู่แล้วทำอีกรอบตอนจบ
pub(super) fn start_thumbs(app: &AppHandle) {
    let store = app.state::<Arc<LinkStore>>().inner().clone();
    if store.thumbing.swap(true, Ordering::SeqCst) {
        store.rethumb.store(true, Ordering::SeqCst);
        return;
    }
    let app = app.clone();
    std::thread::spawn(move || {
        while let Ok(d) = dirs(&app) {
            let (folders, mut loose) = {
                let x = store.data.lock_peek();
                (x.image_folders.clone(), x.loose.clone())
            };
            // รูปในแถวที่ไม่ได้อยู่ในโฟลเดอร์ที่เลือก (รูปข้างไฟล์หนัง) ก็ต้องมีภาพเล็ก
            loose.extend(
                store
                    .data
                    .lock_peek()
                    .rows
                    .iter()
                    .flat_map(|r| [&r.tall, &r.wide])
                    .flatten()
                    .map(|p| p.path.clone()),
            );
            loose.extend(
                store
                    .data
                    .lock_peek()
                    .rows
                    .iter()
                    .flat_map(|r| r.candidates.iter())
                    .map(|p| p.path.clone()),
            );
            let todo: Vec<ImgIn> = list_images(&folders, &loose, &d.thumbs)
                .into_iter()
                .filter(|i| i.thumb.is_none())
                .collect();
            let queue = Mutex::new(todo);
            std::thread::scope(|sc| {
                for _ in 0..3 {
                    sc.spawn(|| {
                        loop {
                            let Some(img) = queue.lock_or_recover().pop() else {
                                break;
                            };
                            let done =
                                make_src_thumb(&d.tools, &d.work, &d.thumbs, Path::new(&img.path));
                            let msg = match done {
                                Ok((t, w, h)) => LinkImage {
                                    path: img.path,
                                    name: img.name,
                                    folder: img.folder,
                                    width: w,
                                    height: h,
                                    thumb: Some(t.to_string_lossy().to_string()),
                                    used: false,
                                    error: None,
                                },
                                Err(e) => LinkImage {
                                    path: img.path,
                                    name: img.name,
                                    folder: img.folder,
                                    width: img.width,
                                    height: img.height,
                                    thumb: None,
                                    used: false,
                                    error: Some(e),
                                },
                            };
                            let _ = app.emit("link-thumb", msg);
                        }
                    });
                }
            });
            // จดภาพเล็กลงแถว เปิดโปรแกรมครั้งหน้าไม่ต้องรอแจ้งใหม่ · ไม่จด รูปข้างไฟล์หนังขึ้นช่องว่างหลังเปิดหน้าใหม่
            let cache = cached_thumbs(&d.thumbs);
            if store
                .data
                .lock_strict()
                .is_ok_and(|mut x| fill_thumbs(&mut x, &cache))
            {
                let _ = store.save();
            }
            if !store.rethumb.swap(false, Ordering::SeqCst) {
                break;
            }
        }
        store.thumbing.store(false, Ordering::SeqCst);
    });
}

/// ไฟล์ปกที่โปรแกรมทำเอง ตัวเล็กทั้งหมด
pub(super) fn own_files(movies: &[Movie]) -> HashSet<String> {
    movies
        .iter()
        .flat_map(|m| &m.linked)
        .flat_map(|c| [c.file.as_ref().filter(|_| c.owned), c.app_copy.as_ref()])
        .flatten()
        .map(|f| f.to_lowercase())
        .collect()
}

pub(super) fn images_now(app: &AppHandle, store: &LinkStore) -> Result<Vec<LinkImage>, String> {
    let d = dirs(app)?;
    let (folders, loose, rows) = {
        let x = store.data.lock_strict()?;
        (x.image_folders.clone(), x.loose.clone(), x.rows.clone())
    };
    let mut taken: HashSet<String> = rows
        .iter()
        .flat_map(|r| [&r.tall, &r.wide])
        .flatten()
        .map(|p| p.path.to_lowercase())
        .collect();
    // รูปที่ยืนยันไปรอบก่อนนับว่าใช้แล้ว เปิดโปรแกรมใหม่แล้วไม่กลับมาบนกระดาน · ไฟล์ปกที่โปรแกรมทำเองไม่ขึ้นเลย ไม่ใช่รูปต้นทาง
    let movies = movies_of(&app.state::<Arc<LibraryStore>>());
    taken.extend(
        movies
            .iter()
            .flat_map(|m| &m.linked)
            .map(|c| c.source.to_lowercase()),
    );
    let own = own_files(&movies);
    Ok(list_images(&folders, &loose, &d.thumbs)
        .into_iter()
        .filter(|i| !own.contains(&i.path.to_lowercase()))
        .map(|i| LinkImage {
            used: taken.contains(&i.path.to_lowercase()),
            path: i.path,
            name: i.name,
            folder: i.folder,
            width: i.width,
            height: i.height,
            thumb: i.thumb,
            error: None,
        })
        .collect())
}
