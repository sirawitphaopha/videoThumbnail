//! ตรวจโครง MKV ละเอียดแบบ mkvalidator ไม่ต้องถอดรหัส (AUDIT-2026-12-12 ข้อ 87 · BUGS ข้อ 482.12 พี่กันสั่ง "ทำเลย")
//! ต้นแบบ mkvalidator ของ Matroska ตรวจว่า CRC-32 ของแต่ละชั้นตรง และตำแหน่งใน SeekHead กับ Cues ชี้ไปหัวชั้นจริง
//! ① ชั้นบนสุดของ Segment ที่มีลูกตัวแรกเป็น CRC-32 (0xBF) คิด CRC-32 ของข้อมูลที่เหลือในชั้นนั้น เทียบค่าที่จดไว้ (เก็บแบบ little-endian)
//!    ตัวเขียนของ ffmpeg (HandBrake และโปรแกรมที่ใช้ libavformat) ใส่ CRC-32 ทุกชั้นรวม Cluster · mkvmerge 82 ไม่ใส่ (ลองบนเครื่องคลาวด์แล้ว) ไม่มีก็ข้าม
//! ② SeekHead แต่ละรายการ ตำแหน่งต้องเป็นหัวชั้นที่บอกไว้ · ③ Cues ทุกจุด ตำแหน่ง Cluster ต้องเป็นหัว Cluster
//! ตรวจแบบเร็วตรวจทุกชั้นยกเว้น Cluster (อ่านไม่กี่ MB) · ตรวจละเอียดตรวจ CRC-32 ของ Cluster ด้วย บอกนาทีของ Cluster ที่ไม่ตรง
use std::fs::File;
use std::io::{Read, Seek, SeekFrom};
use std::path::Path;

pub const ID_SEGMENT: u32 = 0x1853_8067;
pub const ID_SEEKHEAD: u32 = 0x114D_9B74;
pub const ID_INFO: u32 = 0x1549_A966;
pub const ID_CLUSTER: u32 = 0x1F43_B675;
pub const ID_CUES: u32 = 0x1C53_BB6B;
/// ชั้นที่ไม่ใช่ Cluster ใหญ่เกินนี้ไม่อ่านทั้งชั้น (กันไฟล์เพี้ยนบอกขนาดหลาย GB)
const META_MAX: u64 = 64 << 20;

/// เลข ID ของ EBML (เก็บบิตนำไว้) · คืน (ID, ยาวกี่ไบต์) · ตัวอ่านกลาง media/ebml.rs (BUGS ข้อ 601.9.2 ④)
pub fn read_id(b: &[u8], i: usize) -> Option<(u32, usize)> {
    crate::media::ebml::id(b, i)
}

/// ขนาดของ EBML · คืน (ค่า, ยาวกี่ไบต์, ไม่ระบุขนาด)
pub fn read_size(b: &[u8], i: usize) -> Option<(u64, usize, bool)> {
    crate::media::ebml::vint(b, i)
}

/// ลูกทุกตัวในข้อมูลของชั้นหนึ่ง (ID, ตำแหน่งข้อมูลนับจากต้น buf, ขนาด) · ข้อมูลเพี้ยนหยุดอ่าน
pub fn children(b: &[u8]) -> Vec<(u32, usize, usize)> {
    let mut out = vec![];
    let mut i = 0;
    while i < b.len() {
        let Some((id, il)) = read_id(b, i) else { break };
        let Some((sz, sl, unknown)) = read_size(b, i + il) else {
            break;
        };
        let d = i + il + sl;
        if unknown || d as u64 + sz > b.len() as u64 {
            break;
        }
        out.push((id, d, sz as usize));
        i = d + sz as usize;
    }
    out
}

/// ข้อมูลของชั้นนี้ขึ้นต้นด้วย CRC-32 ไหม และตรงไหม · None = ไม่มี CRC-32 · Some(true) ตรง
pub fn crc_ok(data: &[u8]) -> Option<bool> {
    if data.len() < 6 || data[0] != 0xBF || data[1] != 0x84 {
        return None;
    }
    let stored = u32::from_le_bytes([data[2], data[3], data[4], data[5]]);
    Some(crc32fast::hash(&data[6..]) == stored)
}

/// เลขไม่มีเครื่องหมายของลูก (ตำแหน่ง เวลา) ยาว 1 ถึง 8 ไบต์ · ตัวอ่านกลาง
pub fn uint(b: &[u8]) -> u64 {
    crate::media::ebml::uint(b)
}

/// ชื่อชั้นที่บอกพี่กัน
pub fn name_of(id: u32) -> &'static str {
    match id {
        ID_SEEKHEAD => "SeekHead",
        ID_INFO => "Info",
        0x1654_AE6B => "Tracks",
        ID_CUES => "Cues",
        ID_CLUSTER => "Cluster",
        0x1254_C367 => "Tags",
        0x1043_A770 => "Chapters",
        0x1941_A469 => "Attachments",
        _ => "ชั้นที่ไม่รู้จัก",
    }
}

/// ผลตรวจโครง · crc_bad (ชื่อชั้น, ตำแหน่งไบต์, วินาทีของ Cluster) · seek_bad ชื่อชั้นที่ SeekHead ชี้ผิด · cue_bad จำนวนจุดใน Cues ที่ไม่ชี้หัว Cluster
#[derive(Debug, Default, Clone, PartialEq)]
pub struct Report {
    pub crc_checked: usize,
    pub crc_bad: Vec<(&'static str, u64, Option<f64>)>,
    pub seek_bad: Vec<&'static str>,
    pub cue_bad: usize,
    pub cue_checked: usize,
    /// เดินโครงต่อไม่ได้ที่ราวกี่ส่วนของไฟล์ 0 ถึง 1 · หลังจากนั้นเป็นศูนย์หรือขยะ
    pub stuck_at: Option<f64>,
}

impl Report {
    /// ข้อความเหตุผลของโครงที่เสีย (ไม่นับ Cluster ซึ่งตรวจละเอียดบอกเป็นจุดเสียแยก) · ไม่เสียได้ None
    pub fn meta_problem(&self) -> Option<String> {
        let meta: Vec<&str> = self
            .crc_bad
            .iter()
            .filter(|c| c.0 != "Cluster")
            .map(|c| c.0)
            .collect();
        let mut why = vec![];
        if !meta.is_empty() {
            why.push(format!("CRC-32 ของ {} ไม่ตรง", meta.join(" ")));
        }
        if !self.seek_bad.is_empty() {
            why.push(format!("SeekHead ชี้ {} ผิดที่", self.seek_bad.join(" ")));
        }
        if self.cue_bad > 0 {
            why.push(format!(
                "Cues ชี้หัว Cluster ผิด {} จาก {} จุด",
                self.cue_bad, self.cue_checked
            ));
        }
        if let Some(at) = self.stuck_at {
            why.push(format!(
                "โครงขาดที่ราว {:.0}% ของไฟล์ ข้อมูลตรงนั้นว่างหรืออ่านไม่ออก",
                at * 100.0
            ));
        }
        (!why.is_empty()).then(|| why.join(" "))
    }
}

fn read_at(f: &mut File, pos: u64, n: usize) -> std::io::Result<Vec<u8>> {
    f.seek(SeekFrom::Start(pos))?;
    let mut b = vec![0u8; n];
    let mut got = 0;
    while got < n {
        let k = f.read(&mut b[got..])?;
        if k == 0 {
            break;
        }
        got += k;
    }
    b.truncate(got);
    Ok(b)
}

/// ID ของชั้นที่ตำแหน่งนี้ (นับจากต้นไฟล์) · อ่านดิสก์ไม่ได้เป็นข้อผิดพลาด ไม่ใช่ชี้ผิดที่
/// เดิมไดรฟ์หลุดกลางทางแล้วหนังดีขึ้นว่าโครงไฟล์เสีย (BUGS ข้อ 1526)
pub(super) fn id_at(f: &mut File, pos: u64) -> Result<Option<u32>, String> {
    let head = read_at(f, pos, 4).map_err(|e| lost(&e))?;
    Ok(read_id(&head, 0).map(|x| x.0))
}

/// อ่านดิสก์ไม่ได้กลางทาง
fn lost(e: &std::io::Error) -> String {
    format!("{} ({e})", super::IO_FAIL)
}

/// ตรวจโครง · clusters = ตรวจ CRC-32 ของ Cluster ด้วย (อ่านทั้งไฟล์) · stop กดหยุดได้ None
/// ไม่ส่งความคืบหน้า เหลือให้เทสเรียก
#[cfg(test)]
pub fn check(
    path: &Path,
    clusters: bool,
    stop: &dyn Fn() -> bool,
) -> Result<Option<Report>, String> {
    check_with(path, clusters, &|_| {}, stop)
}

/// ส่วนหัวของ Cluster ที่อ่านเข้าแรม (CRC-32 กับ Timestamp อยู่ต้นชั้นเสมอ) ที่เหลืออ่านทีละก้อนคิด CRC ไปเรื่อย ๆ
const CLUSTER_HEAD: u64 = 64 << 10;
/// ขนาดก้อนที่อ่านต่อรอบตอนคิด CRC ของ Cluster
const CHUNK: usize = 1 << 20;

/// ตำแหน่งข้อมูลของ Segment จากหัวไฟล์ · อ่านหัว EBML ก่อน แล้วอ่านหัว Segment ที่ตำแหน่งจริง
/// (BUGS ข้อ 601.8 · เดิมอ่านหัวไฟล์ 256 ไบต์ตายตัว หัว EBML ยาวกว่านั้นขึ้นว่าหัวไฟล์เสียทั้งที่ไฟล์ดี)
/// คืน (ตำแหน่งเริ่มข้อมูลของ Segment, ขนาด, ไม่ระบุขนาด)
pub(crate) fn segment_at(f: &mut File, size: u64) -> Result<(u64, u64, bool), String> {
    let head = read_at(f, 0, 16).map_err(|e| e.to_string())?;
    let Some((_, hl)) = read_id(&head, 0) else {
        return Err("หัวไฟล์ไม่ใช่ EBML".into());
    };
    let Some((hs, hsl, _)) = read_size(&head, hl) else {
        return Err("หัวไฟล์เสีย".into());
    };
    let i = ((hl + hsl) as u64)
        .checked_add(hs)
        .filter(|i| *i < size)
        .ok_or("หัวไฟล์เสีย")?;
    let sh = read_at(f, i, 12).map_err(|e| e.to_string())?;
    let Some((sid, sil)) = read_id(&sh, 0) else {
        return Err("หัวไฟล์เสีย".into());
    };
    if sid != ID_SEGMENT {
        return Err("ไม่เจอ Segment".into());
    }
    let Some((ss, ssl, unknown)) = read_size(&sh, sil) else {
        return Err("หัวไฟล์เสีย".into());
    };
    Ok((i + (sil + ssl) as u64, ss, unknown))
}

/// CRC-32 ของ Cluster แบบอ่านทีละก้อน ไม่โหลดทั้งชั้นเข้าแรม · คืน (ผล CRC, ส่วนหัวที่อ่านไว้ใช้หา Timestamp)
/// None ในผล CRC = ชั้นนี้ไม่มี CRC-32 · Err = กดหยุด
/// (BUGS ข้อ 601.8 · เดิมอ่านทั้ง Cluster เข้าแรม เพดาน 2 GB ไฟล์เสียที่บอกขนาด Cluster ใหญ่ เครื่องแรม 8 GB ค้างได้)
/// ผล CRC ของ Cluster กับส่วนหัวที่อ่านไว้ · Err(()) = กดหยุด
type ClusterCrc = Result<(Option<bool>, Vec<u8>), ()>;

fn cluster_crc(
    f: &mut File,
    data: u64,
    sz: u64,
    stop: &dyn Fn() -> bool,
) -> std::io::Result<ClusterCrc> {
    let head = read_at(f, data, sz.min(CLUSTER_HEAD) as usize)?;
    if head.len() < 6 || head[0] != 0xBF || head[1] != 0x84 {
        return Ok(Ok((None, head)));
    }
    let stored = u32::from_le_bytes([head[2], head[3], head[4], head[5]]);
    let mut h = crc32fast::Hasher::new();
    h.update(&head[6..]);
    let mut left = sz - head.len() as u64;
    let mut buf = vec![0u8; CHUNK];
    while left > 0 {
        if stop() {
            return Ok(Err(()));
        }
        let n = left.min(CHUNK as u64) as usize;
        let k = f.read(&mut buf[..n])?;
        if k == 0 {
            break;
        }
        h.update(&buf[..k]);
        left -= k as u64;
    }
    // ไฟล์สั้นกว่าที่ชั้นบอก (ขาดท้าย) ไม่ตัดสินว่า CRC ไม่ตรง ตัวตรวจโครงบอกขาดท้ายแล้ว
    Ok(Ok((
        if left > 0 {
            None
        } else {
            Some(h.finalize() == stored)
        },
        head,
    )))
}

/// ตรวจโครงพร้อมความคืบหน้า 0–100 ตามตำแหน่งที่อ่านถึง (BUGS ข้อ 601.9.2 ② · เดิมแถบค้างที่ 90% ระหว่างอ่าน Cluster ทั้งไฟล์)
pub fn check_with(
    path: &Path,
    clusters: bool,
    on: &dyn Fn(f64),
    stop: &dyn Fn() -> bool,
) -> Result<Option<Report>, String> {
    let mut f = File::open(path).map_err(|e| format!("เปิดไฟล์ไม่ได้ {e}"))?;
    let size = f.metadata().map_err(|e| e.to_string())?.len();
    let (seg0, ss, unknown) = segment_at(&mut f, size)?;
    let seg_end = if unknown {
        size
    } else {
        seg0.saturating_add(ss).min(size)
    };
    let mut r = Report::default();
    let (mut seeks, mut cues): (Vec<(u32, u64)>, Vec<u64>) = (vec![], vec![]);
    let mut scale = 1_000_000u64;
    let mut pos = seg0;
    let mut walked = false;
    while pos + 2 < seg_end {
        if stop() {
            return Ok(None);
        }
        on(pos as f64 / seg_end.max(1) as f64 * 100.0);
        let h = read_at(&mut f, pos, 12).map_err(|e| lost(&e))?;
        let Some((id, il)) = read_id(&h, 0) else {
            break;
        };
        let Some((sz, sl, unk)) = read_size(&h, il) else {
            break;
        };
        let data = pos + (il + sl) as u64;
        // ไฟล์ถ่ายทอดสดไม่บอกขนาดของชั้น เดินต่อไม่ได้แต่ไม่ได้เสีย
        if unk {
            walked = true;
            break;
        }
        if data.checked_add(sz).is_none_or(|e| e > seg_end) {
            break;
        }
        let is_cluster = id == ID_CLUSTER;
        if is_cluster && clusters {
            let Ok((ok, head)) = cluster_crc(&mut f, data, sz, stop).map_err(|e| lost(&e))? else {
                return Ok(None);
            };
            if let Some(ok) = ok {
                r.crc_checked += 1;
                if !ok {
                    // นาทีของ Cluster จาก Timestamp (0xE7) คูณ TimestampScale ของ Info
                    let t = children(&head)
                        .iter()
                        .find(|c| c.0 == 0xE7)
                        .map(|c| uint(&head[c.1..c.1 + c.2]) as f64 * scale as f64 / 1e9);
                    r.crc_bad.push((name_of(id), pos, t));
                }
            }
        } else if !is_cluster && sz <= META_MAX {
            let b = read_at(&mut f, data, sz as usize).map_err(|e| lost(&e))?;
            if let Some(ok) = crc_ok(&b) {
                r.crc_checked += 1;
                if !ok {
                    r.crc_bad.push((name_of(id), pos, None));
                }
            }
            match id {
                ID_INFO => {
                    if let Some(c) = children(&b).iter().find(|c| c.0 == 0x2AD7B1) {
                        scale = uint(&b[c.1..c.1 + c.2]).max(1);
                    }
                }
                ID_SEEKHEAD => {
                    for s in children(&b).iter().filter(|c| c.0 == 0x4DBB) {
                        let kids = children(&b[s.1..s.1 + s.2]);
                        let sub = &b[s.1..s.1 + s.2];
                        let sid = kids
                            .iter()
                            .find(|k| k.0 == 0x53AB)
                            .and_then(|k| read_id(&sub[k.1..k.1 + k.2], 0))
                            .map(|x| x.0);
                        let sp = kids
                            .iter()
                            .find(|k| k.0 == 0x53AC)
                            .map(|k| uint(&sub[k.1..k.1 + k.2]));
                        if let (Some(sid), Some(sp)) = (sid, sp) {
                            seeks.push((sid, sp));
                        }
                    }
                }
                ID_CUES => {
                    for cp in children(&b).iter().filter(|c| c.0 == 0xBB) {
                        let sub = &b[cp.1..cp.1 + cp.2];
                        for tp in children(sub).iter().filter(|k| k.0 == 0xB7) {
                            let tsub = &sub[tp.1..tp.1 + tp.2];
                            if let Some(cc) = children(tsub).iter().find(|k| k.0 == 0xF1) {
                                cues.push(uint(&tsub[cc.1..cc.1 + cc.2]));
                            }
                        }
                    }
                }
                _ => {}
            }
        }
        pos = data + sz;
    }
    // ไฟล์ที่จองขนาดเต็มไว้ก่อนแล้วโหลดไม่ครบ ตรงกลางเป็นศูนย์ เดิมหยุดเดินเงียบ ๆ แล้วขึ้นว่าโครงครบ (BUGS ข้อ 1526)
    // ขนาดรวมไม่ระบุหรือไฟล์สั้นกว่าที่บอก ตัวตรวจขาดท้ายเป็นคนบอก
    let whole = !unknown && seg0.saturating_add(ss) <= size;
    if whole && !walked && pos + 2 < seg_end {
        r.stuck_at = Some(pos as f64 / size.max(1) as f64);
    }
    on(100.0);
    // ตำแหน่งใน SeekHead กับ Cues เป็นเลข 64 บิตเต็ม ไฟล์เพี้ยนบวกแล้วล้นได้ นับว่าชี้ผิด (BUGS ข้อ 601.8)
    for (sid, sp) in seeks {
        // ตำแหน่งเลยท้ายไฟล์ ตัวตรวจโครงบอกว่าขาดท้ายอยู่แล้ว ไม่นับซ้ำ
        match seg0.checked_add(sp) {
            Some(at) if at >= size => {}
            Some(at) if id_at(&mut f, at)? == Some(sid) => {}
            _ => r.seek_bad.push(name_of(sid)),
        }
    }
    cues.sort_unstable();
    cues.dedup();
    for c in cues {
        if stop() {
            return Ok(None);
        }
        r.cue_checked += 1;
        let found = seg0
            .checked_add(c)
            .map(|at| id_at(&mut f, at))
            .transpose()?;
        if found.flatten() != Some(ID_CLUSTER) {
            r.cue_bad += 1;
        }
    }
    Ok(Some(r))
}
