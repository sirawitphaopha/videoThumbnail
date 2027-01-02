//! ตัดสินว่าไฟล์ที่เจอคือหนังเรื่องเดิม แล้วพาของที่คนตั้งกับประวัติตามไป · ที่เดียวของคลัง (BUGS ข้อ 1518)
//! เรื่องเดิมรู้ได้สามทาง ที่อยู่เดิม เลขประจำไฟล์เดิม หรือชื่อไฟล์ ขนาด และเวลาแก้ไขตรงกันแบบไม่กำกวม (คัดลอกทั้งคลังไปไดรฟ์ใหม่)
//! ระบบอื่นที่จำเลขเรื่องหรือที่อยู่ไว้เอง รับรายการ Moved ไปบอกต่อที่ app/moved.rs
use super::*;

/// เรื่องเดิมที่เลขหรือที่อยู่เปลี่ยนไปแล้ว
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Moved {
    pub was_id: String,
    pub was_path: String,
    pub id: String,
    pub path: String,
}

/// เวลาแก้ไขของไฟล์ที่คัดลอกไป exFAT กับ FAT32 ปัดเป็นเลขคู่ ต่างได้ไม่เกินเท่านี้
const MTIME_SLACK: i64 = 2;

/// ช่องที่คนตั้งเองในโปรแกรม กับวันที่ขึ้นชั้น · เติมเฉพาะช่องที่ปลายทางยังว่าง ที่เติมแล้วออกจากต้นทาง
pub(super) fn take_people(to: &mut Movie, from: &mut Movie) {
    if to.linked.is_empty() && !from.linked.is_empty() {
        to.linked = std::mem::take(&mut from.linked);
        to.cover_pick = std::mem::take(&mut from.cover_pick);
    }
    if to.rating == 0 {
        to.rating = std::mem::take(&mut from.rating);
    }
    if to.likes.is_empty() {
        to.likes = std::mem::take(&mut from.likes);
    }
    if to.frames_saved.is_empty() {
        to.frames_saved = std::mem::take(&mut from.frames_saved);
    }
    if to.pairs.is_empty() {
        to.pairs = std::mem::take(&mut from.pairs);
    }
    if from.added > 0 && (to.added == 0 || from.added < to.added) {
        to.added = from.added;
    }
}

fn has_history(m: &Movie) -> bool {
    m.check.is_some() || m.sha256.is_some() || !matches!(m.status.as_str(), "" | "unchecked")
}

/// ผลตรวจกับค่า hash · เนื้อไฟล์เดิมได้สถานะเดิม ไฟล์ถูกแก้ระหว่างไม่อยู่บนชั้นขึ้นว่าเปลี่ยนหลังตรวจ
pub(super) fn take_history(to: &mut Movie, from: &Movie) {
    if has_history(to) || !has_history(from) {
        return;
    }
    to.check.clone_from(&from.check);
    to.sha256.clone_from(&from.sha256);
    to.status = if to.size == from.size && to.mtime == from.mtime {
        from.status.clone()
    } else {
        "changed".into()
    };
}

fn has_people(m: &Movie) -> bool {
    m.rating > 0
        || !(m.linked.is_empty()
            && m.likes.is_empty()
            && m.frames_saved.is_empty()
            && m.pairs.is_empty())
}

/// เรื่องที่ออกจากชั้น เก็บเฉพาะของที่อ่านจากไฟล์ใหม่ไม่ได้ ไว้คืนเมื่อเรื่องนั้นกลับมา
/// เดิมเก็บแค่ดาว หัวใจ และปกจับคู่ ผลตรวจ ค่า hash คู่เสียงกับซับ และวันที่ขึ้นชั้นหายถาวร
pub(super) fn park(m: Movie) -> Movie {
    Movie {
        id: m.id,
        path: m.path,
        root: m.root,
        name: m.name,
        ext: m.ext,
        size: m.size,
        mtime: m.mtime,
        added: m.added,
        status: m.status,
        check: m.check,
        sha256: m.sha256,
        pairs: m.pairs,
        linked: m.linked,
        cover_pick: m.cover_pick,
        rating: m.rating,
        likes: m.likes,
        frames_saved: m.frames_saved,
        ..Default::default()
    }
}

/// เก็บเรื่องที่ออกจากชั้นไว้ต่อไหม · ไฟล์ที่ถูกลบและไม่เคยมีใครตั้งอะไรไว้ ไม่ต้องจำ ไม่งั้นรายการโตไม่หยุด
/// โฟลเดอร์ที่ถูกเอาออกจากชั้นจำทุกเรื่อง ใส่กลับแล้ววันที่ขึ้นชั้นต้องเหมือนเดิม
pub fn worth_keeping(p: &Movie, folders: &[String]) -> bool {
    has_people(p) || has_history(p) || !folders.contains(&p.root)
}

fn low(path: &str) -> String {
    path.to_lowercase()
}

fn file_name(path: &str) -> String {
    Path::new(path)
        .file_name()
        .map_or_else(String::new, |n| n.to_string_lossy().to_lowercase())
}

/// ชื่อไฟล์กับขนาด · ไม่รู้ขนาด (ที่เก็บไว้จากรุ่นก่อน) ใช้ตัดสินไม่ได้
fn look(m: &Movie) -> Option<(String, u64)> {
    (m.size > 0).then(|| (file_name(&m.path), m.size))
}

/// เลขประจำไฟล์ตรงกัน ใช่เรื่องเดิมไหม · ไดรฟ์ exFAT เอาเลขของไฟล์ที่ลบแล้วมาใช้ซ้ำ ต้องเหมือนกันอีกอย่างหนึ่ง
fn same_by_id(p: &Movie, path: &str, size: u64) -> bool {
    p.size == 0 || p.size == size || file_name(&p.path) == file_name(path)
}

/// เรื่องที่ไฟล์ของมันยังอยู่ แม้ถูกเปลี่ยนชื่อ · ไฟล์อื่นที่มาวางในชื่อเดิมเป็นคนละเรื่อง
/// เดิมดูแค่ที่อยู่ตรงกัน เก็บไฟล์เก่าไว้อีกชื่อแล้ววางรุ่นใหม่ ข้อมูลที่แก้เองย้ายไปอยู่กับไฟล์ใหม่ (BUGS ข้อ 1525)
/// by_path ที่อยู่ในคลังเดิม · ชื่อใหม่ที่คลังไม่เคยมี นับว่าเปลี่ยนชื่อแม้ขนาดเปลี่ยน (แก้ป้ายในไฟล์เดิมแล้วเปลี่ยนชื่อ)
pub(super) fn still_here(
    by_id: &HashMap<String, Movie>,
    by_path: &HashMap<String, String>,
    found: &[(Found, String)],
) -> HashSet<String> {
    let mine = found.iter().filter(|(f, id)| {
        let path = f.path.to_string_lossy();
        by_id
            .get(id)
            .is_some_and(|m| same_by_id(m, &path, f.size) || !by_path.contains_key(&low(&path)))
    });
    mine.map(|(_, id)| id.clone()).collect()
}

/// จับคู่เรื่องที่จำไว้กับหนังบนชั้น · คืน (ลำดับที่จำไว้, ลำดับหนัง)
fn pair_up(movies: &[Movie], parked: &[Movie]) -> Vec<(usize, usize)> {
    let by_path: HashMap<String, usize> = parked
        .iter()
        .enumerate()
        .map(|(i, p)| (low(&p.path), i))
        .collect();
    let by_id: HashMap<&str, usize> = parked
        .iter()
        .enumerate()
        .map(|(i, p)| (p.id.as_str(), i))
        .collect();
    // ไฟล์ของเรื่องที่จำไว้กลับมาในชื่อใหม่ ไฟล์ที่อยู่ชื่อเดิมเป็นคนละเรื่อง
    let renamed = |i: usize| {
        let p = &parked[i];
        let own = movies.iter().find(|m| m.id == p.id);
        own.is_some_and(|m| {
            low(&m.path) != low(&p.path)
                && (same_by_id(p, &m.path, m.size) || !by_path.contains_key(&low(&m.path)))
        })
    };
    let mut used: HashSet<usize> = HashSet::new();
    let mut out = vec![];
    let mut rest: HashMap<(String, u64), Vec<usize>> = HashMap::new();
    for (at, m) in movies.iter().enumerate().filter(|(_, m)| !m.missing) {
        let here = by_path.get(&low(&m.path)).copied();
        let hit = here.filter(|&i| !renamed(i)).or_else(|| {
            by_id
                .get(m.id.as_str())
                .copied()
                .filter(|&i| same_by_id(&parked[i], &m.path, m.size))
        });
        match hit {
            Some(i) if used.insert(i) => out.push((i, at)),
            _ => {
                if let Some(k) = look(m) {
                    rest.entry(k).or_default().push(at);
                }
            }
        }
    }
    // ที่เหลือดูจากชื่อ ขนาด และเวลาแก้ไข ต้องตรงกันหนึ่งต่อหนึ่ง มีสองเรื่องที่เข้าข่ายไม่เดา
    let close = |i: usize, at: usize| (parked[i].mtime - movies[at].mtime).abs() <= MTIME_SLACK;
    let mut homeless: HashMap<(String, u64), Vec<usize>> = HashMap::new();
    for (i, p) in parked.iter().enumerate().filter(|(i, _)| !used.contains(i)) {
        if let Some(k) = look(p) {
            homeless.entry(k).or_default().push(i);
        }
    }
    for (k, olds) in homeless {
        let Some(news) = rest.get(&k) else { continue };
        for &i in &olds {
            let mut fits = news.iter().copied().filter(|&at| close(i, at));
            let (Some(at), None) = (fits.next(), fits.next()) else {
                continue;
            };
            if olds.iter().filter(|&&j| close(j, at)).count() == 1 {
                used.insert(i);
                out.push((i, at));
            }
        }
    }
    renamed_without_number(movies, parked, &used, &mut out);
    out
}

/// ไดรฟ์ที่เลขไฟล์เชื่อไม่ได้ เปลี่ยนชื่อเองแล้วเหลือแค่ขนาดกับเวลาแก้ไขที่ยังเท่าเดิม · ต้องตรงกันคู่เดียวในโฟลเดอร์หนังเดียวกัน (BUGS ข้อ 1526)
fn renamed_without_number(
    movies: &[Movie],
    parked: &[Movie],
    used: &HashSet<usize>,
    out: &mut Vec<(usize, usize)>,
) {
    let by_place = |m: &Movie| m.id.starts_with("path:") && m.size > 0;
    let mark = |m: &Movie| (low(&m.root), m.size, m.mtime);
    let taken: HashSet<usize> = out.iter().map(|(_, at)| *at).collect();
    // ลำดับของเรื่องที่พักไว้กับเรื่องในคลังที่ลักษณะตรงกัน
    type Both = (Vec<usize>, Vec<usize>);
    let mut fits: HashMap<(String, u64, i64), Both> = HashMap::new();
    for (i, p) in parked.iter().enumerate() {
        if by_place(p) && !used.contains(&i) {
            fits.entry(mark(p)).or_default().0.push(i);
        }
    }
    for (at, m) in movies.iter().enumerate() {
        if by_place(m) && !m.missing && !taken.contains(&at) {
            fits.entry(mark(m)).or_default().1.push(at);
        }
    }
    for (olds, news) in fits.into_values() {
        if let ([i], [at]) = (olds.as_slice(), news.as_slice()) {
            out.push((*i, *at));
        }
    }
}

/// คืนของที่จำไว้ให้เรื่องที่กลับมาหรือย้ายบ้าน · คืนรายการว่าเรื่องไหนไปเป็นเลขไหนที่อยู่ไหน
/// เรื่องที่มีของใหม่อยู่แล้วไม่ถูกทับ ปกหรือหัวใจที่ยังไม่ได้ใช้จำไว้ต่อ (BUGS ข้อ 170)
pub fn restore_parked(movies: &mut [Movie], parked: &mut Vec<Movie>) -> Vec<Moved> {
    let pairs = pair_up(movies, parked);
    let mut back = vec![];
    let mut done: HashSet<usize> = HashSet::new();
    for (i, at) in pairs {
        let (Some(p), Some(m)) = (parked.get_mut(i), movies.get_mut(at)) else {
            continue;
        };
        take_people(m, p);
        take_history(m, p);
        back.push(Moved {
            was_id: p.id.clone(),
            was_path: p.path.clone(),
            id: m.id.clone(),
            path: m.path.clone(),
        });
        let left = Movie {
            rating: 0,
            ..p.clone()
        };
        if !has_people(&left) {
            done.insert(i);
        }
    }
    let mut i = 0;
    parked.retain(|_| {
        i += 1;
        !done.contains(&(i - 1))
    });
    back
}

/// ไฟล์ที่โปรแกรมเพิ่งเปลี่ยนชื่อ ย้าย หรือห่อใหม่เอง เปลี่ยนที่อยู่กับเลขของเรื่องนั้นในคลังทันที ทุกอย่างของเรื่องตามไปด้วยกัน
/// เดิมรออ่านโฟลเดอร์แล้วเดาจากชื่อ ตั้งชื่อไฟล์ใหม่แล้วเดาไม่ออก ดาว ปก หัวใจ และคู่เสียงกับซับหาย · คืนเรื่องที่ย้าย
pub(crate) fn relocate(movies: &mut [Movie], moves: &[Moved]) -> Vec<(String, Movie)> {
    // หาครบทุกเรื่องก่อนแก้ สองไฟล์สลับชื่อกันในชุดเดียวจะได้ไม่ปนกัน
    let found: Vec<(usize, &Moved)> = moves
        .iter()
        .filter_map(|mv| {
            let at = movies
                .iter()
                .position(|m| low(&m.path) == low(&mv.was_path))?;
            Some((at, mv))
        })
        .collect();
    let mut out = vec![];
    for (at, mv) in found {
        let Some(m) = movies.get_mut(at) else {
            continue;
        };
        if m.id == mv.id && m.path == mv.path {
            continue;
        }
        let was = std::mem::replace(&mut m.id, mv.id.clone());
        let path = Path::new(&mv.path);
        m.path.clone_from(&mv.path);
        (m.name, m.ext) = split_name(path);
        m.year = probe::year_of(&m.name);
        crate::cover::link::rename_beside(m, path);
        out.push((was, m.clone()));
    }
    out
}

/// เรื่องที่ถูกย้ายด้วย relocate ระหว่างอ่านโฟลเดอร์ ผลอ่านยังถือเลขเก่า · ใช้ของในคลังแทน ของที่คนตั้งจะได้ไม่หลุด
pub(super) fn follow_relocated(scanned: &mut Vec<Movie>, before: &[Movie], now: &[Movie]) {
    let ids = |list: &[Movie]| -> HashSet<String> { list.iter().map(|m| m.id.clone()).collect() };
    let (was, is) = (ids(before), ids(now));
    for cur in now.iter().filter(|m| !was.contains(&m.id)) {
        scanned.retain(|m| m.id != cur.id);
        scanned.push(cur.clone());
    }
    scanned.retain(|m| is.contains(&m.id) || !was.contains(&m.id));
}

#[cfg(test)]
#[path = "same_film_tests.rs"]
mod tests;
