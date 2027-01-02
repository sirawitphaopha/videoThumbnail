//! ไล่หาไฟล์หนังในโฟลเดอร์ อ่านข้อมูลทีละเรื่อง คืนปกที่จำไว้
//! แยกจาก library/mod.rs ตอนแบ่งไฟล์ทั้งโปรเจกต์ (BUGS ข้อ 153 ขั้น 12) ย้ายมาทั้งก้อน · ของที่ mod.rs กับไฟล์ข้างกันใช้ร่วม เติม pub(crate) เท่าที่ตัวคอมไพล์ต้องการ
use super::same_film::{park, still_here, take_people};
use super::*;
use crate::app::lock::LockExt;
use crate::app::long_path::same_place;
use crate::app::tools::timed_out;

/// ไฟล์ที่เจอในโฟลเดอร์
#[derive(Debug, Clone)]
pub(crate) struct Found {
    pub(crate) path: PathBuf,
    pub(crate) root: String,
    pub(crate) size: u64,
    pub(crate) mtime: i64,
    /// ไฟล์ที่แปลงเองแล้วกดขึ้นชั้น (encoded.rs)
    pub(crate) tag: Option<EncodeTag>,
}

/// เวลาแก้ไขไฟล์เป็นวินาทีนับจาก 1970
pub(super) fn mtime_of(md: &fs::Metadata) -> i64 {
    md.modified()
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map_or(0, |d| d.as_secs() as i64)
}

pub(crate) fn is_skipped_dir(name: &str) -> bool {
    // "แยกไฟล์" โฟลเดอร์ตั้งต้นของงานแยกไฟล์ตั้งแต่ 15 พ.ย. 2569 · "<ชื่อหนัง> แยกไฟล์" แบบเดิมที่ผู้ใช้มีอยู่แล้วยังข้าม
    name == "ไฟล์เดิม"
        || name == "แยกไฟล์"
        || name.ends_with(" แยกไฟล์")
        || name.starts_with('$')
        || name == "System Volume Information"
        || name.starts_with('.')
}

fn same_path(a: &Path, b: &Path) -> bool {
    same_place(&a.to_string_lossy(), &b.to_string_lossy())
}

/// เดินหาไฟล์หนังใต้โฟลเดอร์หนึ่งของชั้น
struct Walk<'a> {
    root: &'a str,
    skip: &'a [PathBuf],
    out: Vec<Found>,
    /// ไฟล์วิดีโอที่ยังเปิดไม่ได้ นามสกุลกับจำนวน
    unread: BTreeMap<String, usize>,
    /// ที่ที่อ่านไม่ได้ตอนนี้ สิทธิ์ไม่พอหรือไดรฟ์สะดุด · หนังที่เคยอยู่ในนั้นไม่ใช่ถูกลบ (BUGS ข้อ 1518)
    blind: Vec<PathBuf>,
}

impl Walk<'_> {
    fn dir(&mut self, dir: &Path) {
        let list = match fs::read_dir(dir) {
            Ok(list) => list,
            // โฟลเดอร์เพิ่งถูกลบระหว่างเดิน ไม่ใช่อ่านไม่ได้ · ทั้งไดรฟ์หายไปเช็กซ้ำที่ walk_roots
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => return,
            Err(_) => return self.blind.push(dir.to_path_buf()),
        };
        for e in list {
            let Ok(e) = e else {
                self.blind.push(dir.to_path_buf());
                continue;
            };
            let p = e.path();
            let Ok(ft) = e.file_type() else {
                self.blind.push(p);
                continue;
            };
            if ft.is_dir() {
                let name = e.file_name().to_string_lossy().to_string();
                if !is_skipped_dir(&name) && !self.skip.iter().any(|s| same_path(s, &p)) {
                    self.dir(&p);
                }
            } else if ft.is_file() {
                self.file(p, &e);
            }
        }
    }

    fn file(&mut self, p: PathBuf, e: &fs::DirEntry) {
        let ext = p
            .extension()
            .map(|x| x.to_string_lossy().to_lowercase())
            .unwrap_or_default();
        if !ACCEPTED.contains(&ext.as_str()) {
            if UNREADABLE.contains(&ext.as_str()) {
                *self.unread.entry(ext).or_default() += 1;
            }
            return;
        }
        match e.metadata() {
            Ok(md) => self.out.push(Found {
                path: p,
                root: self.root.to_string(),
                size: md.len(),
                mtime: mtime_of(&md),
                tag: None,
            }),
            Err(_) => self.blind.push(p),
        }
    }
}

/// อยู่ใต้ที่ที่อ่านไม่ได้ไหม
fn under(path: &str, blind: &[String]) -> bool {
    let path = path.to_lowercase();
    blind.iter().any(|b| {
        path.strip_prefix(b.as_str())
            .is_some_and(|rest| rest.is_empty() || rest.starts_with(['\\', '/']))
    })
}

pub(crate) fn split_name(p: &Path) -> (String, String) {
    let ext = p
        .extension()
        .map(|x| x.to_string_lossy().to_lowercase())
        .unwrap_or_default();
    let name = p
        .file_stem()
        .map(|x| x.to_string_lossy().to_string())
        .unwrap_or_default();
    (name, ext)
}

/// ทางที่ตัวอ่านใช้คุยกับข้างนอก · แยกไว้ให้เทสได้โดยไม่ต้องเปิดหน้าต่าง
pub struct ScanEnv<'a> {
    pub tools: &'a Path,
    pub thumbs: &'a Path,
    pub work: &'a Path,
    pub folders: &'a [String],
    pub originals: &'a str,
    pub workers: usize,
    pub encodes: &'a Encodes,
}

pub struct ScanResult {
    pub movies: Vec<Movie>,
    pub folders: Vec<FolderState>,
    /// หนังที่หายจากชั้นรอบนี้ เก็บไว้คืนให้เมื่อเรื่องนั้นกลับมา
    pub parked: Vec<Movie>,
    /// เรื่องเดิมที่เลขเปลี่ยน เพราะมีไฟล์ใหม่ทับที่เดิม หรือเปลี่ยนแค่นามสกุล
    pub moved: Vec<Moved>,
}

/// ที่อยู่ไฟล์ไม่รวมนามสกุล ตัวเล็ก · ไฟล์ปกข้างหนังตั้งชื่อตามนี้
fn stem_key(p: &str) -> String {
    Path::new(p)
        .with_extension("")
        .to_string_lossy()
        .to_lowercase()
}

/// ไฟล์ไม่เปลี่ยนตั้งแต่อ่านครั้งก่อน ไม่ต้องเรียกเครื่องมืออ่านใหม่
/// ปกที่ทำภาพเล็กไม่ได้ (cover_error) ไม่นับว่าต้องอ่านใหม่ อ่านใหม่เฉพาะเมื่อไฟล์เปลี่ยน · เว้นที่ดึงไม่ทันเวลา รอบหน้าลองใหม่ (BUGS ข้อ 1109)
/// (AUDIT ข้อ 47 · เดิมเก็บปัญหาปกในช่อง error แล้วนับเป็นต้องอ่านใหม่ทุกรอบ เรียก ffprobe mkvextract ffmpeg ซ้ำทุกครั้ง)
pub(crate) fn unchanged(m: &Movie, size: u64, mtime: i64) -> bool {
    m.size == size
        && m.mtime == mtime
        && m.error.is_none()
        && (!m.has_cover
            || m.cover_error.as_deref().is_some_and(|e| !timed_out(e))
            || m.thumb.as_deref().is_some_and(probe::thumb_is_current))
        && m.thumb2.as_deref().is_none_or(probe::thumb_is_current)
}

/// ไล่ทุกโฟลเดอร์ในชั้น เก็บไฟล์หนังที่เจอ สถานะของแต่ละโฟลเดอร์ และที่ที่อ่านไม่ได้ (ตัวเล็ก) · ข้ามโฟลเดอร์เก็บไฟล์เดิมที่ตั้งไว้
/// แยกจาก scan_core ตอนแยกฟังก์ชันที่ยาวเกิน 200 บรรทัด (BUGS ข้อ 980)
fn walk_roots(env: &ScanEnv) -> (Vec<Found>, Vec<FolderState>, Vec<String>) {
    let mut skip: Vec<PathBuf> = vec![];
    if !env.originals.trim().is_empty() {
        skip.push(PathBuf::from(env.originals));
    }
    let (mut found, mut folders, mut blind) = (vec![], vec![], vec![]);
    for root in env.folders {
        let rp = Path::new(root);
        let mut w = Walk {
            root,
            skip: &skip,
            out: vec![],
            unread: BTreeMap::new(),
            blind: vec![],
        };
        if rp.is_dir() {
            w.dir(rp);
        }
        // ถามซ้ำหลังเดินจบ · เดิมถามครั้งเดียวก่อนเดิน ไดรฟ์หลุดกลางทาง หนังที่ยังเดินไม่ถึงถูกนับว่าถูกลบ ประวัติหาย (BUGS ข้อ 1518)
        if !rp.is_dir() {
            folders.push(FolderState {
                path: root.clone(),
                ok: false,
                count: 0,
                error: Some(format!("หาโฟลเดอร์ {root} ไม่เจอ")),
                skipped: BTreeMap::new(),
            });
            continue;
        }
        folders.push(FolderState {
            path: root.clone(),
            ok: true,
            count: w.out.len(),
            error: w.blind.first().map(|b| {
                format!(
                    "อ่านไม่ได้ {} แห่ง หนังในนั้นยังอยู่บนชั้นแบบจาง เช่น {}",
                    w.blind.len(),
                    b.display()
                )
            }),
            skipped: w.unread,
        });
        found.append(&mut w.out);
        blind.extend(w.blind.iter().map(|b| b.to_string_lossy().to_lowercase()));
    }
    (found, folders, blind)
}

/// อ่านทุกโฟลเดอร์ เทียบกับคลังเดิม คืนคลังใหม่ · `on_movie` ถูกเรียกทุกครั้งที่หนังเรื่องหนึ่งอ่านเสร็จ (ปกขึ้นทีละเรื่อง)
pub fn scan_core(
    env: &ScanEnv,
    existing: Vec<Movie>,
    on_movie: &(dyn Fn(&Movie, usize, usize) + Sync),
) -> ScanResult {
    let (found, mut folders, blind) = walk_roots(env);
    let found = env.encodes.sort(found, &existing);
    let missing_roots: HashSet<&str> = folders
        .iter()
        .filter(|f| !f.ok)
        .map(|f| f.path.as_str())
        .collect();
    let wanted_roots: HashSet<&str> = env.folders.iter().map(String::as_str).collect();

    // คลังเดิม ค้นได้ทั้งจากเลขประจำไฟล์และที่อยู่
    let by_id: HashMap<String, Movie> =
        existing.iter().map(|m| (m.id.clone(), m.clone())).collect();
    let by_path: HashMap<String, String> = existing
        .iter()
        .map(|m| (m.path.to_lowercase(), m.id.clone()))
        .collect();

    let found: Vec<(Found, String)> = found
        .into_iter()
        .map(|f| {
            let id = id_of(&f.path);
            (f, id)
        })
        .collect();
    let taken = still_here(&by_id, &by_path, &found);

    let total = found.len();
    let mut keep: Vec<Movie> = vec![];
    let mut todo: VecDeque<(Found, String, Option<Movie>)> = VecDeque::new();
    let mut seen: HashSet<String> = HashSet::new();
    let mut moved: Vec<Moved> = vec![];
    for (f, fid) in found {
        if !seen.insert(fid.clone()) {
            continue; // ฮาร์ดลิงก์ไฟล์เดียวกัน ขึ้นชั้นครั้งเดียว
        }
        let old = by_id.get(&fid).cloned().or_else(|| {
            let id = by_path.get(&f.path.to_string_lossy().to_lowercase())?;
            by_id.get(id).filter(|_| !taken.contains(id)).cloned()
        });
        if let Some(o) = old.as_ref().filter(|o| o.id != fid) {
            moved.push(Moved {
                was_id: o.id.clone(),
                was_path: o.path.clone(),
                id: fid.clone(),
                path: f.path.to_string_lossy().to_string(),
            });
        }
        let (name, ext) = split_name(&f.path);
        match old {
            Some(mut m) if unchanged(&m, f.size, f.mtime) => {
                // ไม่เปลี่ยน · อาจแค่เปลี่ยนชื่อหรือย้ายใน Explorer
                m.id = fid;
                m.path = f.path.to_string_lossy().to_string();
                m.root.clone_from(&f.root);
                m.name.clone_from(&name);
                m.ext = ext;
                m.year = probe::year_of(&name);
                m.missing = false;
                m.encode.clone_from(&f.tag);
                keep.push(m);
            }
            old => todo.push_back((f, fid, old)),
        }
    }
    let done = Mutex::new(keep.len());
    for m in &keep {
        on_movie(m, *done.lock_or_recover(), total);
    }

    // อ่านข้อมูลไฟล์ใหม่หรือไฟล์ที่เปลี่ยน หลายไฟล์พร้อมกัน
    let queue = Mutex::new(todo);
    let fresh: Mutex<Vec<Movie>> = Mutex::new(vec![]);
    std::thread::scope(|sc| {
        for _ in 0..env.workers.max(1) {
            sc.spawn(|| {
                loop {
                    let Some((f, fid, old)) = queue.lock_or_recover().pop_front() else {
                        break;
                    };
                    let m = read_one(env, &f, &fid, old);
                    let n = {
                        let mut d = done.lock_or_recover();
                        *d += 1;
                        *d
                    };
                    on_movie(&m, n, total);
                    fresh.lock_or_recover().push(m);
                }
            });
        }
    });
    let mut movies = keep;
    movies.extend(
        fresh
            .into_inner()
            .unwrap_or_else(std::sync::PoisonError::into_inner),
    );
    let present: HashSet<String> = movies.iter().map(|m| m.id.clone()).collect();
    let old_ids: HashSet<String> = existing.iter().map(|m| m.id.clone()).collect();
    // ของที่คลังใหม่ยังชี้อยู่ ห้ามลบ · เลขประจำไฟล์เปลี่ยนแต่เป็นเรื่องเดิม (รวมเสียงเข้าไฟล์ ได้ไฟล์ใหม่ชื่อเดิม) รายการเก่าจะดูเหมือนหนังหาย (ผู้ช่วยตรวจขั้น 8)
    let in_use: HashSet<String> = movies
        .iter()
        .flat_map(|m| {
            [m.thumb.clone(), m.thumb2.clone()]
                .into_iter()
                .flatten()
                .chain(m.linked.iter().map(|c| c.thumb.clone()))
        })
        .map(|t| t.to_lowercase())
        .collect();
    let paths_now: HashSet<String> = movies.iter().map(|m| m.path.to_lowercase()).collect();
    let mut parked: Vec<Movie> = vec![];
    // เรื่องใหม่ที่ชื่อเดิมคนละนามสกุล (รวมเข้าไฟล์จาก MP4 ได้ MKV จากโปรแกรมอื่น) ของที่คนตั้งตามไป
    let mut by_stem: HashMap<String, usize> = movies
        .iter()
        .enumerate()
        .filter(|(_, n)| !old_ids.contains(&n.id))
        .map(|(i, n)| (stem_key(&n.path), i))
        .collect();

    // หนังในคลังที่ไม่เจอรอบนี้
    // หนังที่หายจากคลังรอบนี้ ภาพเล็กของมันลบทิ้ง
    for mut m in existing {
        if present.contains(&m.id) {
            continue;
        }
        if (wanted_roots.contains(m.root.as_str()) && missing_roots.contains(m.root.as_str()))
            || env.encodes.waits_for(&m)
            || under(&m.path, &blind)
        {
            // ไดรฟ์ถอดออก หรือโฟลเดอร์ย่อยอ่านไม่ได้ตอนนี้ · ยังอยู่บนชั้นแบบจาง
            movies.push(Movie { missing: true, ..m });
        } else {
            // ไฟล์ถูกลบหรือย้ายออกไป หรือโฟลเดอร์ถูกเอาออกจากชั้น
            for t in [&m.thumb, &m.thumb2].into_iter().flatten() {
                if !in_use.contains(&t.to_lowercase()) {
                    let _ = fs::remove_file(t);
                }
            }
            // เรื่องเดิมที่อยู่เดิม เลขเปลี่ยน (รวมเสียงเข้าไฟล์) คลังใหม่รับไปทั้งเรื่องแล้วจาก by_path
            if paths_now.contains(&m.path.to_lowercase()) {
                continue;
            }
            if let Some(n) = by_stem
                .remove(&stem_key(&m.path))
                .and_then(|i| movies.get_mut(i))
            {
                take_people(n, &mut m);
                moved.push(Moved {
                    was_id: m.id,
                    was_path: m.path,
                    id: n.id.clone(),
                    path: n.path.clone(),
                });
            } else {
                // หายจริง · ไม่ลบอะไร เก็บไว้คืนให้เมื่อเรื่องนั้นกลับมา
                parked.push(park(m));
            }
        }
    }
    // ปกข้างหนังที่ย้ายไปพร้อมหนัง จดที่อยู่ใหม่ให้ ไม่งั้นเปลี่ยนหรือเอาปกออกไม่ได้ (BUGS ข้อ 1526)
    for m in movies.iter_mut().filter(|m| !m.missing) {
        crate::cover::link::follow_beside(m);
    }
    for f in folders.iter_mut().filter(|f| !f.ok) {
        f.count = movies.iter().filter(|m| m.root == f.path).count();
    }
    ScanResult {
        movies,
        folders,
        parked,
        moved,
    }
}

/// เลขเรื่องของไฟล์นี้ในคลัง · เปลี่ยนชื่อหรือย้ายในไดรฟ์เดิมได้เลขเดิม ห่อใหม่ได้เลขใหม่ · ไดรฟ์ที่ไม่มีเลขประจำไฟล์ใช้ที่อยู่
pub fn id_of(path: &Path) -> String {
    let place = || format!("path:{}", path.to_string_lossy().to_lowercase());
    crate::app::winutil::lasting_id(path).unwrap_or_else(place)
}

/// อ่านข้อมูลไฟล์หนึ่งไฟล์ และดึงปก
pub(crate) fn read_one(env: &ScanEnv, f: &Found, fid: &str, old: Option<Movie>) -> Movie {
    let (name, ext) = split_name(&f.path);
    let changed = old
        .as_ref()
        .is_some_and(|o| o.size != f.size || o.mtime != f.mtime);
    let mut m = old.unwrap_or_else(|| Movie {
        added: now(),
        status: "unchecked".into(),
        ..Default::default()
    });
    m.id = fid.to_string();
    m.path = f.path.to_string_lossy().to_string();
    m.root.clone_from(&f.root);
    m.year = probe::year_of(&name);
    m.name = name;
    m.ext = ext;
    m.size = f.size;
    m.mtime = f.mtime;
    m.missing = false;
    m.encode.clone_from(&f.tag);
    if changed && m.status != "unchecked" {
        m.status = "changed".into();
    }
    match probe::probe(env.tools, &f.path) {
        Ok(p) => {
            m.error = None;
            m.cover_error = None;
            m.duration = p.duration;
            m.video = p.video;
            m.video_short = p.video_short;
            m.audio = p.audio;
            m.subs = p.subs;
            m.images = p.images;
            m.has_cover = p.cover.is_some() || p.cover_land.is_some();
            let old_thumbs = [m.thumb.take(), m.thumb2.take()];
            m.cover_name = None;
            m.cover_sha256 = None;
            m.cover_aspect = None;
            m.cover2_name = None;
            m.cover2_aspect = None;
            // ปกหลัก (cover) กับปกนอน (cover_land) ทำภาพเล็กทั้งคู่ · ปกตั้งขึ้นก่อนเสมอ ดูจากสัดส่วนจริงของรูป ไม่ใช่ชื่อ
            // (ไฟล์ที่แนบรูปแนวนอนไว้ชื่อ cover.jpg ก่อนมีระบบนี้ ก็ยังนับเป็นปกนอน)
            let mut made: Vec<probe::Thumb> = vec![];
            for src in [p.cover, p.cover_land].into_iter().flatten() {
                match probe::make_thumb(
                    env.tools,
                    &f.path,
                    &src,
                    env.work,
                    env.thumbs,
                    &safe_id(fid),
                ) {
                    Ok(t) => made.push(t),
                    // ปกเสียไม่ใช่อ่านไฟล์ไม่ได้ ข้อมูลภาพ เสียง ซับ อ่านได้ครบ (AUDIT ข้อ 47)
                    Err(e) => m.cover_error = Some(e),
                }
            }
            made.sort_by_key(|t| t.aspect >= 1.0);
            let mut it = made.into_iter();
            if let Some(t) = it.next() {
                m.thumb = Some(t.path.to_string_lossy().to_string());
                m.cover_name = Some(t.cover_name);
                m.cover_sha256 = Some(t.cover_sha256);
                m.cover_aspect = Some(t.aspect);
            }
            if let Some(t) = it.next() {
                m.thumb2 = Some(t.path.to_string_lossy().to_string());
                m.cover2_name = Some(t.cover_name);
                m.cover2_aspect = Some(t.aspect);
            }
            for t in old_thumbs.into_iter().flatten() {
                if m.thumb.as_deref() != Some(t.as_str()) && m.thumb2.as_deref() != Some(t.as_str())
                {
                    let _ = fs::remove_file(t);
                }
            }
        }
        Err(e) => m.error = Some(e),
    }
    m
}
