//! จดปกที่เพิ่งเขียนลงคลัง และเอาไฟล์ออกให้หมดเมื่อคลังไม่รับ (BUGS ข้อ 1505 · รายงานตรวจรวมข้อ 63)
//! เลขประจำไฟล์ของหนังเปลี่ยนได้ระหว่างเขียนรูป เช่นงานรวมเสียงจบแล้วคลังอ่านใหม่ จึงหาจากที่อยู่ซ้ำเมื่อเลขไม่เจอ
use super::*;
use crate::app::lock::LockExt;

/// หนังของแถว ตามเลขก่อน แล้วค่อยที่อยู่ · ใช้ตัวนี้ทุกที่ที่ต้องหาหนังจากแถวหรืองานที่เริ่มไว้ก่อนหน้า
pub(crate) fn find_movie<'a>(movies: &'a [Movie], id: &str, path: &str) -> Option<&'a Movie> {
    movies.iter().find(|m| m.id == id).or_else(|| {
        movies
            .iter()
            .find(|m| !path.is_empty() && m.path.eq_ignore_ascii_case(path))
    })
}

/// ใส่ปกที่เขียนเสร็จลงคลัง ได้หนังที่จดแล้วกับปกเก่าที่ถูกแทน · หนังไม่อยู่ในคลังแล้ว คืนปกมาให้เอาไฟล์ออก
pub(crate) fn book(
    lib: &LibraryStore,
    id: &str,
    path: &str,
    covers: Vec<LinkedCover>,
) -> Result<(Movie, Vec<LinkedCover>), Vec<LinkedCover>> {
    let Ok(mut movies) = lib.movies.lock_strict() else {
        return Err(covers);
    };
    let Some(now) = find_movie(&movies, id, path).map(|m| m.id.clone()) else {
        return Err(covers);
    };
    let Some(m) = movies.iter_mut().find(|m| m.id == now) else {
        return Err(covers);
    };
    let gone = merge_covers(m, covers);
    Ok((m.clone(), gone))
}

/// ปกที่หนังมีอยู่ก่อนเขียนรอบนี้ กับเนื้อรูปที่โปรแกรมทำไว้ข้างหนัง ไว้คืนเมื่องานไม่สำเร็จ
/// เดิมจำแค่ชื่อไฟล์ รูปใหม่เขียนทับชื่อเดิมไปแล้ว คลังยังจดค่าของรูปเก่า โปรแกรมเลยไม่รู้จักไฟล์ที่ตัวเองทำ (BUGS ข้อ 1526)
pub(crate) struct Before<'a> {
    covers: &'a [LinkedCover],
    bytes: Vec<(PathBuf, Vec<u8>)>,
}

impl<'a> Before<'a> {
    pub(crate) fn of(covers: &'a [LinkedCover]) -> Self {
        let mine = covers.iter().filter(|c| c.owned && c.store == "beside");
        let read = |c: &LinkedCover| {
            let file = PathBuf::from(c.file.as_deref()?);
            let bytes = fs::read(&file).ok()?;
            Some((file, bytes))
        };
        Self {
            covers,
            bytes: mine.filter_map(read).collect(),
        }
    }

    fn put_back(&self) {
        for (file, bytes) in &self.bytes {
            if fs::read(file).is_ok_and(|now| &now == bytes) {
                continue;
            }
            let back = if file.exists() {
                replace_own(file, bytes)
            } else {
                write_new(file, bytes)
            };
            if let Err(why) = back {
                crate::app::actlog::note("คืนรูปเดิมข้างหนังไม่ได้", &format!("{} {why}", file.display()));
            }
        }
    }
}

/// เอาไฟล์ของปกที่เพิ่งเขียนรอบนี้ออก แล้วคืนรูปเดิม · ไฟล์ที่ปกเดิมของหนังใช้อยู่ช่องไหนก็ตามห้ามลบ
/// ไฟล์ในโปรแกรมชื่อตามค่า hash ไฟล์หลักใหม่อาจเป็นสำเนาเดิม (AUDIT 12 พ.ย. 2569 ข้อ 1)
pub(crate) fn undo_written(before: &Before, written: &[LinkedCover]) {
    let in_use = |p: &str| before.covers.iter().any(|o| uses(o, p));
    for c in written {
        let main = c.file.as_deref().filter(|_| c.owned);
        for f in main.into_iter().chain(c.app_copy.as_deref()) {
            if !in_use(f) {
                let _ = fs::remove_file(f);
            }
        }
        let same_thumb = |o: &LinkedCover| same_file(Path::new(&o.thumb), Path::new(&c.thumb));
        if !before.covers.iter().any(same_thumb) {
            let _ = fs::remove_file(&c.thumb);
        }
    }
    if !written.is_empty() {
        before.put_back();
    }
}

/// เขียนปกของหนึ่งแถวแล้วจดลงคลัง ได้หนังที่จดแล้วกับปกเก่าที่ถูกแทน
/// หนังหายจากคลังก่อนหรือระหว่างเขียนรูป นับว่าไม่สำเร็จและไม่ทิ้งไฟล์ค้าง · เดิมขึ้นว่าบันทึกแล้วทั้งที่ชั้นวางไม่มีปก (BUGS ข้อ 1505)
pub(crate) fn confirm_one(
    env: &WriteEnv,
    lib: &LibraryStore,
    row: &Row,
    how: &str,
) -> Result<(Movie, Vec<LinkedCover>), CoverProblem> {
    let gone_away = || CoverProblem {
        msg: "หนังเรื่องนี้ไม่อยู่บนชั้นแล้ว จึงยังไม่ได้ใส่ปก  รอเรื่องกลับขึ้นชั้นแล้วกดยืนยันอีกครั้ง".into(),
        conflict: None,
    };
    let m = find_movie(&lib.movies.lock_peek(), &row.id, &row.movie)
        .cloned()
        .ok_or_else(gone_away)?;
    let before = Before::of(&m.linked);
    let covers = apply_row(env, &m, row, how)?;
    book(lib, &m.id, &m.path, covers).map_err(|written| {
        undo_written(&before, &written);
        gone_away()
    })
}

/// ผลยืนยันลงแถว · สำเร็จปิดแถว ไม่สำเร็จค้างไว้พร้อมเหตุผล
pub(crate) fn settle_row(r: &mut Row, problem: Option<&CoverProblem>) {
    if let Some(e) = problem {
        r.error = Some(e.msg.clone());
        r.conflict.clone_from(&e.conflict);
        r.conflict_wrong_way = e
            .conflict
            .as_deref()
            .is_some_and(|f| wrong_way(Path::new(f)));
        r.ticked = true;
    } else {
        r.status = "saved".into();
        r.ticked = false;
        r.error = None;
        r.conflict = None;
        r.store_override = None;
        r.prev = None;
    }
}

#[cfg(test)]
#[path = "book_tests.rs"]
mod tests;
