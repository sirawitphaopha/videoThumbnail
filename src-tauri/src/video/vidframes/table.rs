//! ตารางเวลาเฟรม อ่านจากไฟล์หนังและเก็บไว้ไม่อ่านซ้ำ (แบ่งจาก vidframes.rs BUGS ข้อ 850)

use super::*;

/// ตารางเฟรมของหนังหนึ่งเรื่อง
#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase")]
pub struct VidTable {
    /// ที่อยู่ ขนาด เวลาแก้ไฟล์ · ไฟล์เปลี่ยนแล้วไม่ตรง
    pub key: String,
    /// เวลาเริ่มแสดงของทุกเฟรม มิลลิวินาที เรียงตามลำดับภาพ เฟรม 0 อยู่ที่ 0
    pub times: Vec<i32>,
    /// เลขเฟรมที่เป็น keyframe เรียงจากน้อยไปมาก
    pub keys: Vec<u32>,
    /// เวลาเฟรมแรกในไฟล์ก่อนลบ มิลลิวินาที (ใช้คิดเวลาที่จะสั่ง ffmpeg ไปหา)
    pub base: i64,
    /// start_time ของไฟล์ วินาที · ffmpeg นับ -ss จากจุดนี้
    pub start: f64,
    pub w: u32,
    pub h: u32,
    /// อัตราส่วนพิกเซลกับอัตราส่วนภาพ เช่น 1:1 กับ 16:9
    pub sar: String,
    pub dar: String,
    pub codec: String,
    /// อัตราเฟรมที่ไฟล์บอก เช่น 24000/1001
    pub rate: String,
    /// อัตราเฟรมเฉลี่ยจากตาราง แบบ Aegisub (จำนวนเฟรมลบหนึ่ง หารเวลาเฟรมสุดท้าย)
    pub fps: f64,
    pub duration: f64,
    /// ffprobe จบโดยรายงานผิดพลาด อ่านไม่ถึงท้ายไฟล์
    pub partial: bool,
}

/// บรรทัดแพ็กเก็ต `pts_time=1.541667|dts_time=1.500000|flags=K__` · คืน (เวลาไมโครวินาที, keyframe, ทิ้ง)
/// ffprobe พิมพ์เวลา 6 ตำแหน่ง ปัดเป็นไมโครวินาทีได้ค่าที่พิมพ์ตรงตัว ไม่เพี้ยนแบบทศนิยมลอย (0.083 × 1000 ต้องได้ 83 ไม่ใช่ 82)
/// ไม่มีเวลาแสดงใช้เวลาถอด · แพ็กเก็ตที่มีป้าย D คือส่วนที่ตัวเล่นทิ้ง ไม่นับเป็นเฟรม
pub(super) fn parse_packet(l: &str) -> Option<(i64, bool, bool)> {
    let (mut pts, mut dts, mut key, mut discard) = (None, None, false, false);
    for kv in l.trim().split('|') {
        let Some((k, v)) = kv.split_once('=') else {
            continue;
        };
        match k {
            "pts_time" => pts = v.parse::<f64>().ok(),
            "dts_time" => dts = v.parse::<f64>().ok(),
            // ป้ายสามตัว K (keyframe) D (ตัวเล่นทิ้ง) C (เสีย) ตัวที่ไม่มีเป็นขีดล่าง · ดู D ทั้งป้าย ไม่ผูกกับตำแหน่ง
            "flags" => {
                key = v.starts_with('K');
                discard = v.contains('D');
            }
            _ => {}
        }
    }
    Some(((pts.or(dts)? * 1e6).round() as i64, key, discard))
}

/// แทร็กภาพแรกที่ไม่ใช่รูปปก
pub(super) fn video_stream(j: &Value) -> Option<&Value> {
    j["streams"].as_array()?.iter().find(|s| {
        s["codec_type"] == "video" && s["disposition"]["attached_pic"].as_i64() != Some(1)
    })
}

pub(super) fn num(v: &Value) -> Option<f64> {
    v.as_f64()
        .or_else(|| v.as_str().and_then(|s| s.parse().ok()))
}

/// สร้างตารางจากแพ็กเก็ตที่อ่านได้ · แยกจากตัวอ่านไว้เทส
pub(super) fn build(pk: &mut [(i64, bool)]) -> (Vec<i32>, Vec<u32>, i64) {
    // แพ็กเก็ตมาตามลำดับถอด หนังที่มีเฟรม B เวลาแสดงสลับกัน เรียงตามเวลาแสดงก่อน (เรียงแบบคงลำดับ เวลาเท่ากันอยู่ลำดับเดิม)
    pk.sort_by_key(|p| p.0);
    // Aegisub ตัดเศษทศนิยมเป็นมิลลิวินาที (หารจำนวนเต็มปัดเข้าหาศูนย์แบบ C) แล้วลบเวลาเฟรมแรก
    let raw: Vec<i64> = pk.iter().map(|p| p.0 / 1000).collect();
    let base = raw.first().copied().unwrap_or(0);
    let times = raw
        .iter()
        .map(|t| (t - base).clamp(i32::MIN as i64, i32::MAX as i64) as i32)
        .collect();
    let keys = pk
        .iter()
        .enumerate()
        .filter(|(_, p)| p.1)
        .map(|(i, _)| i as u32)
        .collect();
    (times, keys, base)
}

/// อ่านตารางเฟรมทั้งไฟล์ · on(วินาทีที่อ่านถึง) ระหว่างอ่าน · stop() จริง = หยุด คืน None
pub fn scan(
    tools: &Path,
    movie: &Path,
    stop: &dyn Fn() -> bool,
    on: &mut dyn FnMut(f64, f64),
) -> Result<Option<VidTable>, String> {
    let j = crate::app::outfile::ffprobe_json(tools, movie)?;
    let st = video_stream(&j).ok_or("ไฟล์นี้ไม่มีภาพวิดีโอ")?;
    let mut t = VidTable {
        key: key_of(movie),
        start: num(&j["format"]["start_time"]).unwrap_or(0.0),
        w: st["width"].as_u64().unwrap_or(0) as u32,
        h: st["height"].as_u64().unwrap_or(0) as u32,
        sar: st["sample_aspect_ratio"].as_str().unwrap_or("").to_string(),
        dar: st["display_aspect_ratio"]
            .as_str()
            .unwrap_or("")
            .to_string(),
        codec: st["codec_name"].as_str().unwrap_or("").to_string(),
        rate: st["r_frame_rate"].as_str().unwrap_or("").to_string(),
        duration: crate::app::outfile::duration_of(&j).unwrap_or(0.0),
        ..Default::default()
    };
    let mut child = crate::app::tools::tool_command(
        tools,
        "ffprobe",
        [
            "-v".as_ref(),
            "error".as_ref(),
            "-select_streams".as_ref(),
            "V:0".as_ref(),
            "-show_entries".as_ref(),
            "packet=pts_time,dts_time,flags".as_ref(),
            "-of".as_ref(),
            "compact=p=0".as_ref(),
            movie.as_os_str(),
        ],
    )
    .stdin(Stdio::null())
    .stdout(Stdio::piped())
    .stderr(Stdio::piped())
    .spawn()
    .map_err(|e| format!("เรียก ffprobe ไม่ได้: {e}"))?;
    crate::app::winutil::kill_with_app(&child);
    let said = child
        .stderr
        .take()
        .map(|pipe| std::thread::spawn(move || was_torn(pipe)));
    let out = child.stdout.take().ok_or("อ่านผลของ ffprobe ไม่ได้")?;
    let mut pk: Vec<(i64, bool)> = Vec::new();
    let (mut read_to, mut last) = (0i64, Instant::now());
    for line in BufReader::new(out).lines() {
        if stop() {
            let _ = child.kill();
            let _ = child.wait();
            return Ok(None);
        }
        let Ok(line) = line else { break };
        let Some((us, key, discard)) = parse_packet(&line) else {
            continue;
        };
        if discard {
            continue;
        }
        pk.push((us, key));
        read_to = read_to.max(us);
        if last.elapsed() >= Duration::from_millis(150) {
            on(read_to as f64 / 1e6 - t.start, t.duration);
            last = Instant::now();
        }
    }
    // ไดรฟ์หลุดกลางทาง ffprobe ส่งเท่าที่อ่านได้แล้วจบว่าสำเร็จ · เดิมจำตารางครึ่งเรื่องเป็นของทั้งเรื่อง (BUGS ข้อ 1526)
    let torn = said.is_some_and(|said| said.join().unwrap_or(true));
    let short = length_of(st).is_some_and(|end| is_short(read_to as f64 / 1e6 - t.start, end));
    t.partial = !child.wait().is_ok_and(|s| s.success()) || torn || short;
    if pk.is_empty() {
        return Err("อ่านเฟรมวิดีโอไม่ได้".into());
    }
    let (times, keys, base) = build(&mut pk);
    // Aegisub เฟรมน้อยกว่าสองเฟรม ใช้ 25 fps (video_provider_ffmpegsource.cpp)
    t.fps = match times.last() {
        Some(&l) if times.len() >= 2 && l > 0 => (times.len() - 1) as f64 * 1000.0 / l as f64,
        _ => 25.0,
    };
    (t.times, t.keys, t.base) = (times, keys, base);
    Ok(Some(t))
}

/// ความยาวของแทร็กภาพเอง ไม่ใช่ของทั้งไฟล์ เสียงที่ยาวกว่าภาพทำให้เข้าใจผิดว่าอ่านไม่ครบ · MKV เก็บไว้ในแท็ก 01:02:03.456
fn length_of(stream: &Value) -> Option<f64> {
    if let Some(plain) = num(&stream["duration"]) {
        return Some(plain);
    }
    let tags = stream["tags"].as_object()?;
    let (_, text) = tags
        .iter()
        .find(|(name, _)| name.to_ascii_uppercase().starts_with("DURATION"))?;
    text.as_str()?.split(':').try_fold(0.0, |all, part| {
        Some(all * 60.0 + part.trim().parse::<f64>().ok()?)
    })
}

/// อ่านถึงแค่นี้ทั้งที่แทร็กภาพยาวกว่านั้น · เผื่อหัวไฟล์ปัดเศษ
fn is_short(read: f64, video: f64) -> bool {
    video - read > (video * 0.01).max(5.0)
}

/// อ่านข้อความของ ffprobe จนจบ ไม่เก็บ ไฟล์เสียพิมพ์ได้เป็นแสนบรรทัด
fn was_torn(pipe: impl std::io::Read) -> bool {
    let lines = BufReader::new(pipe).split(b'\n').map_while(Result::ok);
    let torn = lines.filter(|l| crate::app::tools::torn([&*String::from_utf8_lossy(l)]));
    torn.count() > 0
}

pub(crate) fn key_of(p: &Path) -> String {
    let m = std::fs::metadata(p).ok();
    let size = m.as_ref().map_or(0, std::fs::Metadata::len);
    let mt = m
        .and_then(|m| m.modified().ok())
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map_or(0, |d| d.as_millis());
    format!("vid|{}|{size}|{mt}", p.display())
}

/// รุ่นของไฟล์ที่เก็บ · เปลี่ยนวิธีคิดเวลาเมื่อไหร่ เพิ่มเลข ของเก่าไม่ถูกใช้
pub(super) const CACHE_VER: u32 = 1;

/// หนังสองชั่วโมงราว 2.5 MB รวมกันเกินนี้ลบอันที่ไม่ได้ใช้นานที่สุดก่อน
pub(super) const CACHE_LIMIT: u64 = 60 * 1024 * 1024;

/// จำในหน่วยความจำไม่เกินเท่านี้เรื่อง
pub(super) const MEM_MAX: usize = 4;

pub(super) static MEM: OnceLock<Mutex<Vec<Arc<VidTable>>>> = OnceLock::new();

#[derive(Serialize, Deserialize)]
pub(super) struct Cached {
    pub(super) ver: u32,
    pub(super) key: String,
    pub(super) t: VidTable,
}

pub(super) fn cache_dir(app: &AppHandle) -> Option<PathBuf> {
    app.path()
        .app_local_data_dir()
        .ok()
        .map(|d| d.join("vidcache"))
}

pub(super) fn mem_get(key: &str) -> Option<Arc<VidTable>> {
    let mut m = MEM.get_or_init(Default::default).lock_or_recover();
    let i = m.iter().position(|t| t.key == key)?;
    let t = m.remove(i);
    m.push(t.clone());
    Some(t)
}

impl VidTable {
    /// วินาทีของคีย์เฟรมสุดท้ายที่มาไม่ช้ากว่า at นับจากต้นไฟล์
    fn key_before(&self, at: f64) -> Option<f64> {
        // เวลาในตารางตัดเศษเป็นมิลลิวินาที
        let ms = ((at + self.start) * 1000.0 + 1.0) as i64 - self.base;
        let time = |frame: &u32| self.times.get(*frame as usize).map(|t| i64::from(*t));
        let shown = self
            .keys
            .partition_point(|k| time(k).is_some_and(|t| t <= ms));
        let key = time(self.keys.get(shown.checked_sub(1)?)?)?;
        Some((key + self.base) as f64 / 1000.0 - self.start)
    }
}

/// คีย์เฟรมก่อนเวลานี้ รู้เฉพาะหนังที่อ่านตารางเฟรมไว้แล้ว ไม่อ่านไฟล์เพิ่ม
pub(crate) fn key_before(movie: &Path, at: f64) -> Option<f64> {
    mem_get(&key_of(movie))?.key_before(at)
}

pub(super) fn mem_put(t: Arc<VidTable>) {
    let mut m = MEM.get_or_init(Default::default).lock_or_recover();
    m.retain(|x| x.key != t.key);
    m.push(t);
    while m.len() > MEM_MAX {
        m.remove(0);
    }
}

pub(super) fn disk_load(dir: &Path, key: &str) -> Option<VidTable> {
    let f = crate::audio::audiograph::cache_file(dir, key);
    let c: Cached = serde_json::from_slice(&std::fs::read(&f).ok()?).ok()?;
    if c.ver != CACHE_VER || c.key != key {
        return None;
    }
    let _ = std::fs::File::options()
        .write(true)
        .open(&f)
        .and_then(|h| h.set_modified(std::time::SystemTime::now()));
    Some(c.t)
}

pub(super) fn disk_save(dir: &Path, t: &VidTable) {
    if std::fs::create_dir_all(dir).is_err() {
        return;
    }
    let f = crate::audio::audiograph::cache_file(dir, &t.key);
    let tmp = f.with_extension("tmp");
    let Ok(bytes) = serde_json::to_vec(&Cached {
        ver: CACHE_VER,
        key: t.key.clone(),
        t: t.clone(),
    }) else {
        return;
    };
    if std::fs::write(&tmp, &bytes).is_ok() && std::fs::rename(&tmp, &f).is_err() {
        let _ = std::fs::remove_file(&tmp);
    }
    crate::audio::audiograph::prune(dir, CACHE_LIMIT);
}

/// ตารางของหนัง · หน่วยความจำ ไฟล์ที่เก็บไว้ หรืออ่านใหม่ · ffprobe จบไม่ครบไม่เก็บลงเครื่อง เปิดครั้งหน้าลองอ่านใหม่
pub(super) fn table_of(
    tools: &Path,
    dir: Option<&Path>,
    movie: &Path,
    stop: &dyn Fn() -> bool,
    on: &mut dyn FnMut(f64, f64),
) -> Result<Option<Arc<VidTable>>, String> {
    let key = key_of(movie);
    if let Some(t) = mem_get(&key) {
        return Ok(Some(t));
    }
    if let Some(t) = dir.and_then(|d| disk_load(d, &key)) {
        let t = Arc::new(t);
        mem_put(t.clone());
        return Ok(Some(t));
    }
    let Some(t) = scan(tools, movie, stop, on)? else {
        return Ok(None);
    };
    if let (Some(d), false) = (dir, t.partial) {
        disk_save(d, &t);
    }
    let t = Arc::new(t);
    mem_put(t.clone());
    Ok(Some(t))
}

#[cfg(test)]
#[path = "table_tests.rs"]
mod tests;
