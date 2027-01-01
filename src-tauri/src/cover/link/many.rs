//! จับคู่ปกหลายเรื่องในงานเดียว ทำภาพเล็กพร้อมกันหลายเรื่อง แล้วจดคลังครั้งเดียว (BUGS ข้อ 1441.4)
//! เดิมผ่านตารางตรวจผลทีละเรื่อง แต่ละเรื่องเขียนไฟล์คลังกับไฟล์คู่ที่รอใหม่ทั้งไฟล์หลายรอบ 495 เรื่องใช้ 72 นาที
use super::*;
use crate::app::lock::LockExt;
use std::sync::atomic::AtomicUsize;

/// ปกของหนังหนึ่งไฟล์ที่จะจับคู่ · store ที่เก็บปก · ช่องที่ไม่ส่งคงของเดิม
/// ready ปกที่ทำภาพเล็กไว้แล้วตั้งแต่ตอนดึง ใช้ได้เลยไม่ต้องทำใหม่ (BUGS ข้อ 1444)
#[derive(Clone, Serialize)]
pub(crate) struct Pairing {
    pub id: String,
    pub store: String,
    pub tall: Option<Pick>,
    pub wide: Option<Pick>,
    #[serde(skip)]
    pub ready: Option<Vec<LinkedCover>>,
}

/// ผลต่อหนึ่งไฟล์ เลขประจำไฟล์กับหนังที่จับคู่แล้ว หรือเหตุผลที่ไม่สำเร็จ
pub(crate) type Paired = (String, Result<Movie, String>);

/// ทำหลายเรื่องพร้อมกันครึ่งหนึ่งของเครื่อง ถอดรูปปกใบละราว 10 MB ในแรม
fn at_once(list: usize) -> usize {
    let half = std::thread::available_parallelism().map_or(2, |n| n.get() / 2);
    half.clamp(1, 8).min(list)
}

/// ทำภาพเล็กของเรื่องเดียว ยังไม่แตะคลัง
fn make(env: &WriteEnv, m: &Movie, p: &Pairing) -> Result<Vec<LinkedCover>, String> {
    let row = Row {
        id: p.id.clone(),
        tall: p.tall.clone(),
        wide: p.wide.clone(),
        ..Default::default()
    };
    apply_row(env, m, &row, &p.store).map_err(|e| e.msg)
}

/// ค่าที่ตัวเขียนรูปต้องใช้ จากค่าตั้งตอนนี้
fn with_env<T>(app: &AppHandle, work_on: impl FnOnce(&WriteEnv) -> T) -> Result<T, String> {
    let (tools, work, thumbs, covers) = write_env_dirs(app)?;
    let (shrink, format, quality, also_app) = {
        let s = app.state::<crate::app::store::SettingsStore>();
        let s = s.current.lock_or_recover();
        (
            s.shrink_large_posters,
            s.poster_format.clone(),
            s.jpg_quality,
            s.also_app(),
        )
    };
    Ok(work_on(&WriteEnv {
        tools: &tools,
        work: &work,
        thumbs: &thumbs,
        covers: &covers,
        shrink,
        format: &format,
        quality,
        also_app,
    }))
}

/// ทำปกไว้ล่วงหน้าตอนดึง กดบันทึกแล้วเหลือแค่จดทะเบียน · เฉพาะแบบจับคู่อย่างเดียว แบบอื่นเขียนไฟล์ข้างหนัง ต้องรอคนกดบันทึก
pub(crate) fn make_ahead(app: &AppHandle, m: &Movie, p: &Pairing) -> Option<Vec<LinkedCover>> {
    if p.store != "link" {
        return None;
    }
    with_env(app, |env| make(env, m, p)).ok()?.ok()
}

/// ทำภาพเล็กของทุกเรื่อง ยังไม่แตะคลัง · ลำดับผลตรงกับที่ส่งมา
fn write_all(
    env: &WriteEnv,
    movies: &HashMap<String, Movie>,
    list: &[Pairing],
    step: &(dyn Fn(usize) + Sync),
) -> Vec<Result<Vec<LinkedCover>, String>> {
    let (next, done) = (AtomicUsize::new(0), AtomicUsize::new(0));
    let one = |p: &Pairing| {
        let m = movies.get(&p.id).ok_or("หาหนังในคลังไม่เจอ")?;
        p.ready.clone().map_or_else(|| make(env, m, p), Ok)
    };
    let mut out: Vec<(usize, Result<Vec<LinkedCover>, String>)> = std::thread::scope(|s| {
        let work = || {
            let mut mine = vec![];
            while let Some((i, p)) = {
                let i = next.fetch_add(1, Ordering::SeqCst);
                list.get(i).map(|p| (i, p))
            } {
                mine.push((i, one(p)));
                step(done.fetch_add(1, Ordering::SeqCst) + 1);
            }
            mine
        };
        let hands: Vec<_> = (0..at_once(list.len())).map(|_| s.spawn(work)).collect();
        hands
            .into_iter()
            .flat_map(|h| h.join().unwrap_or_default())
            .collect()
    });
    out.sort_by_key(|x| x.0);
    // เธรดที่ล้มทิ้งช่องว่างไว้ เรื่องนั้นนับว่าไม่สำเร็จ ไม่เลื่อนไปใส่ปกผิดเรื่อง
    let mut got = out.into_iter().peekable();
    (0..list.len())
        .map(|i| {
            got.next_if(|x| x.0 == i)
                .map_or_else(|| Err("ทำภาพปกไม่สำเร็จ".into()), |x| x.1)
        })
        .collect()
}

/// ใส่ปกที่ทำเสร็จลงคลัง แล้วจดครั้งเดียว · จดไม่ได้คืนปกเดิมทุกเรื่อง ไม่ลบไฟล์เก่าสักไฟล์
/// คืนผลต่อเรื่องกับปกเก่าที่เอาออกได้แล้ว
pub(crate) fn put_all(
    lib: &LibraryStore,
    list: &[Pairing],
    made: Vec<Result<Vec<LinkedCover>, String>>,
) -> Result<(Vec<Paired>, Vec<LinkedCover>), String> {
    let (mut out, mut gone, mut before) = (vec![], vec![], vec![]);
    for (p, covers) in list.iter().zip(made) {
        let res = covers.and_then(|covers| {
            let had = find_movie(&lib.movies.lock_peek(), &p.id, "").map(|m| m.linked.clone());
            match book(lib, &p.id, "", covers) {
                Ok((m, old)) => {
                    before.push((m.id.clone(), had.unwrap_or_default()));
                    gone.extend(old);
                    Ok(m)
                }
                Err(written) => {
                    undo_written(&Before::of(&had.unwrap_or_default()), &written);
                    Err("หาหนังในคลังไม่เจอ".to_string())
                }
            }
        });
        out.push((p.id.clone(), res));
    }
    if before.is_empty() {
        return Ok((out, gone));
    }
    if let Err(e) = lib.save() {
        // เรื่องเดียวกันอาจถูกจดสองครั้ง คืนจากหลังไปหน้า ได้ของก่อนเริ่มเสมอ
        for (id, linked) in before.into_iter().rev() {
            lib.update_movie(&id, |m| m.linked = linked);
        }
        return Err(e);
    }
    Ok((out, gone))
}

/// จับคู่ปกหลายเรื่อง · step บอกว่าทำภาพเสร็จกี่เรื่องแล้ว
pub(crate) fn pair_many(
    app: &AppHandle,
    list: &[Pairing],
    step: &(dyn Fn(usize) + Sync),
) -> Result<Vec<Paired>, String> {
    if list.is_empty() {
        return Ok(vec![]);
    }
    let jobs = app.state::<Arc<crate::app::jobs::Jobs>>().inner().clone();
    let _guard = jobs.start();
    let store = app.state::<Arc<LinkStore>>().inner().clone();
    let _busy = begin_busy(&store)?;
    let lib = app.state::<Arc<LibraryStore>>().inner().clone();
    let movies: HashMap<String, Movie> = movies_of(&lib)
        .into_iter()
        .map(|m| (m.id.clone(), m))
        .collect();
    let made = with_env(app, |env| write_all(env, &movies, list, step))?;
    let (out, gone) = put_all(&lib, list, made)?;
    for g in &gone {
        if let Some(n) = remove_cover(g) {
            crate::app::actlog::note("เอาปกเก่าออกหลังจับคู่", &n);
        }
    }
    // แถวที่ค้างในตารางตรวจผลของเรื่องที่จับคู่แล้ว ไม่ต้องรออีก
    let ok: HashSet<&String> = out.iter().filter(|x| x.1.is_ok()).map(|x| &x.0).collect();
    let dropped = {
        let mut d = store.data.lock_strict()?;
        let n = d.rows.len();
        d.rows.retain(|r| !ok.contains(&r.id));
        n != d.rows.len()
    };
    if dropped {
        store.save()?;
    }
    Ok(out)
}

#[cfg(test)]
#[path = "many_tests.rs"]
mod tests;
