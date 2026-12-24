//! ซับข้อความใน MKV โดยไม่อ่านทั้งไฟล์ (BUGS ข้อ 1112 แผน encode ชั้น 2.6)
//! mkvextract กับ ffmpeg อ่านทุกไบต์ หนังใหญ่บนฮาร์ดดิสก์ใช้เป็นนาที ทั้งที่ซับทั้งเรื่องมีไม่ถึงหนึ่ง MB
//! สารบัญ (Cues) ของ mkvmerge กับ ffmpeg จดที่อยู่ของทุกประโยค กระโดดไปอ่านเฉพาะตรงนั้น · สารบัญไม่ครบ ไล่ดูหัวก้อนทั้งไฟล์ ข้ามเนื้อภาพกับเสียง
//! 🔴 เจอแบบที่ไม่แน่ใจคืนข้อผิดพลาด ผู้เรียกใช้ mkvextract แทน ไม่เดา
use std::collections::{BTreeSet, HashMap};
use std::path::Path;

use crate::media::ebml;

mod file;
mod track;

use file::{File, Item, kids};
use track::Track;

type Res<T> = Result<T, String>;

const SEGMENT: u32 = 0x1853_8067;
const SEEK_HEAD: u32 = 0x114D_9B74;
const SEEK: u32 = 0x4DBB;
const SEEK_ID: u32 = 0x53AB;
const SEEK_POSITION: u32 = 0x53AC;
const INFO: u32 = 0x1549_A966;
const TIMESTAMP_SCALE: u32 = 0x002A_D7B1;
const TRACKS: u32 = 0x1654_AE6B;
const CUES: u32 = 0x1C53_BB6B;
const CUE_POINT: u32 = 0xBB;
const CUE_TRACK_POSITIONS: u32 = 0xB7;
const CUE_TRACK: u32 = 0xF7;
const CUE_CLUSTER_POSITION: u32 = 0xF1;
const CUE_RELATIVE_POSITION: u32 = 0xF0;
const CLUSTER: u32 = 0x1F43_B675;
const TIMESTAMP: u32 = 0xE7;
const SIMPLE_BLOCK: u32 = 0xA3;
const BLOCK_GROUP: u32 = 0xA0;
const BLOCK: u32 = 0xA1;
const BLOCK_DURATION: u32 = 0x9B;

/// หัวไฟล์กับสารบัญใหญ่กว่านี้ไม่ใช่ของปกติ
const MOST_HEAD: u64 = 64 << 20;
/// ประโยคเดียวใหญ่กว่านี้ไม่ใช่ซับข้อความ
const MOST_LINE: u64 = 1 << 20;

/// แทร็กซับที่อยากได้
pub struct Want {
    /// แทร็กซับที่เท่าไหร่ของไฟล์ นับจากศูนย์ รวมซับภาพ
    pub nth: usize,
    /// กี่ประโยคตามป้ายที่ mkvmerge เขียนไว้
    pub count: Option<usize>,
}

/// หนึ่งก้อนของแทร็กซับ เวลาเป็นวินาทีตามที่เขียนในไฟล์
#[derive(Clone, Debug, PartialEq)]
pub struct Said {
    pub from: f64,
    pub to: f64,
    pub text: Vec<u8>,
}

/// ก้อนของซับที่ยังไม่ได้แปลงหน่วยเวลา
struct Raw {
    from: i64,
    long: Option<u64>,
    body: Vec<u8>,
}

/// ที่อยู่ของประโยคหนึ่งตามสารบัญ
#[derive(Clone, Copy)]
struct Spot {
    cluster: u64,
    inside: u64,
}

struct Mkv {
    file: File,
    /// วินาทีต่อหนึ่งหน่วยเวลา
    tick: f64,
    clusters: u64,
    end: u64,
    /// ลำดับเดียวกับที่ขอ
    tracks: Vec<Track>,
    /// ที่อยู่ของทุกประโยคต่อแทร็ก ไม่มีคือสารบัญบอกไม่ครบ
    spots: Vec<Option<Vec<Spot>>>,
}

/// ทุกประโยคของแทร็กที่ขอ ลำดับเดียวกับที่ขอ
pub fn read(film: &Path, wants: &[Want]) -> Res<Vec<Vec<Said>>> {
    let mut mkv = Mkv::open(film, wants)?;
    // สารบัญที่ชี้ผิดที่ก็ถือว่าไม่ครบ
    let raw = match mkv.jump(wants) {
        Ok(Some(raw)) => raw,
        Ok(None) | Err(_) => mkv.walk_all()?,
    };
    let tick = mkv.tick;
    let said = |(track, raw): (&Track, Vec<Raw>)| {
        let line = |raw: Raw| {
            let long = raw.long.ok_or("ซับไม่บอกว่าแต่ละประโยคยาวเท่าไหร่")?;
            let from = raw.from as f64 * tick;
            Ok(Said {
                from,
                to: from + long as f64 * tick,
                text: track.unpack(raw.body)?,
            })
        };
        raw.into_iter().map(line).collect()
    };
    mkv.tracks.iter().zip(raw).map(said).collect()
}

impl Mkv {
    fn open(film: &Path, wants: &[Want]) -> Res<Self> {
        let mut file = File::open(film)?;
        let head = file.item()?;
        file.skip(&head)?;
        let segment = file.item()?;
        if segment.id != SEGMENT {
            return Err("ไม่ใช่ไฟล์ MKV".into());
        }
        let end = segment.end().map_or(file.len, |end| end.min(file.len));
        let (mut tick, mut tracks, mut cues, mut index) = (0.001, None, None, None);
        let clusters = loop {
            if file.pos >= end {
                return Err("ไฟล์ MKV ไม่มีเนื้อหนัง".into());
            }
            let item = file.item()?;
            match item.id {
                CLUSTER => break item.at,
                INFO => {
                    let body = file.body(&item, MOST_HEAD)?;
                    if let Some(scale) = number(&body, TIMESTAMP_SCALE) {
                        tick = scale as f64 / 1e9;
                    }
                }
                TRACKS => tracks = Some(file.body(&item, MOST_HEAD)?),
                CUES => cues = Some(file.body(&item, MOST_HEAD)?),
                SEEK_HEAD => {
                    let body = file.body(&item, MOST_HEAD)?;
                    index = index.or(place_of(&body, CUES));
                }
                _ => file.skip(&item)?,
            }
        };
        if cues.is_none()
            && let Some(at) = index
        {
            file.seek(segment.start + at)?;
            // สารบัญที่ชี้ผิดที่ถือว่าไม่มี ยังไล่ดูทั้งไฟล์ได้
            let item = file.item().ok().filter(|item| item.id == CUES);
            cues = item.and_then(|item| file.body(&item, MOST_HEAD).ok());
        }
        let tracks = Track::pick(&tracks.ok_or("ไฟล์ MKV ไม่มีรายการแทร็ก")?, wants)?;
        let cues = cues.unwrap_or_default();
        let spots = tracks.iter().map(|t| spots(&cues, t, segment.start));
        Ok(Self {
            spots: spots.collect(),
            file,
            tick,
            clusters,
            end,
            tracks,
        })
    }

    /// อ่านตามสารบัญ · ไม่แน่ใจว่าสารบัญครบได้ None
    fn jump(&mut self, wants: &[Want]) -> Res<Option<Vec<Vec<Raw>>>> {
        let mut all = vec![];
        for (n, want) in wants.iter().enumerate() {
            let some = |spots: &Vec<Spot>| !spots.is_empty() || want.count == Some(0);
            let Some(spots) = self.spots[n].take().filter(some) else {
                return Ok(None);
            };
            let whole = match want.count {
                Some(count) => count == spots.len(),
                None => self.sampled(n, &spots)?,
            };
            if !whole {
                return Ok(None);
            }
            all.push(self.gather(n, &spots)?);
        }
        Ok(Some(all))
    }

    /// ก้อนต้นเรื่อง กลางเรื่อง ท้ายเรื่อง มีซับเท่าที่สารบัญบอก
    fn sampled(&mut self, track: usize, spots: &[Spot]) -> Res<bool> {
        let picks = [0, spots.len() / 2, spots.len() - 1].map(|n| spots[n].cluster);
        for cluster in BTreeSet::from(picks) {
            self.file.seek(cluster)?;
            let item = self.file.item()?;
            let Some(end) = item.end().filter(|_| item.id == CLUSTER) else {
                return Ok(false);
            };
            let mut raw = self.empty();
            self.walk(end, 0, &mut raw)?;
            let told = spots.iter().filter(|s| s.cluster == cluster).count();
            if raw[track].len() != told {
                return Ok(false);
            }
        }
        Ok(true)
    }

    fn gather(&mut self, track: usize, spots: &[Spot]) -> Res<Vec<Raw>> {
        let mut raw = self.empty();
        let mut clusters: HashMap<u64, (u64, i64)> = HashMap::new();
        for (n, spot) in spots.iter().enumerate() {
            let (start, clock) = match clusters.get(&spot.cluster) {
                Some(known) => *known,
                None => self.clock_of(spot.cluster)?,
            };
            clusters.insert(spot.cluster, (start, clock));
            let at = start + spot.inside;
            self.file.seek(at)?;
            let item = self.file.item()?;
            let end = item.end().ok_or("ก้อนของซับไม่บอกขนาด")?;
            self.file.seek(at)?;
            self.walk(end, clock, &mut raw)?;
            if raw[track].len() != n + 1 {
                return Err("สารบัญชี้ไปที่ที่ไม่ใช่ซับ".into());
            }
        }
        Ok(raw.swap_remove(track))
    }

    /// เนื้อของก้อนเริ่มที่ไหน กับเวลาของก้อน
    fn clock_of(&mut self, cluster: u64) -> Res<(u64, i64)> {
        self.file.seek(cluster)?;
        let item = self.file.item()?;
        if item.id != CLUSTER {
            return Err("สารบัญชี้ไปที่ที่ไม่ใช่ก้อนข้อมูล".into());
        }
        loop {
            let inner = self.file.item()?;
            match inner.id {
                TIMESTAMP => return Ok((item.start, self.time(&inner)?)),
                SIMPLE_BLOCK | BLOCK_GROUP | CLUSTER => return Err("ก้อนข้อมูลไม่บอกเวลา".into()),
                _ => self.file.skip(&inner)?,
            }
        }
    }

    fn time(&mut self, item: &Item) -> Res<i64> {
        let body = self.file.body(item, 8)?;
        i64::try_from(ebml::uint(&body)).map_err(|_| "เวลาในไฟล์เสีย".into())
    }

    fn empty(&self) -> Vec<Vec<Raw>> {
        self.tracks.iter().map(|_| vec![]).collect()
    }

    fn walk_all(&mut self) -> Res<Vec<Vec<Raw>>> {
        let mut raw = self.empty();
        self.file.seek(self.clusters)?;
        self.walk(self.end, 0, &mut raw)?;
        Ok(raw)
    }

    /// ไล่จากตรงนี้ถึง end เก็บเฉพาะก้อนของแทร็กที่ขอ · เข้าไปในก้อนใหญ่โดยไม่นับชั้น ก้อนที่ไม่บอกขนาดจึงไล่ได้เหมือนกัน
    fn walk(&mut self, end: u64, mut clock: i64, raw: &mut [Vec<Raw>]) -> Res<()> {
        // แทร็กที่เพิ่งได้ประโยคจากกลุ่มนี้ ความยาวของประโยคเขียนตามหลัง
        let mut open: Option<usize> = None;
        while self.file.pos < end {
            let item = self.file.item()?;
            match item.id {
                CLUSTER => {}
                BLOCK_GROUP => open = None,
                TIMESTAMP => clock = self.time(&item)?,
                SIMPLE_BLOCK | BLOCK => open = self.block(&item, clock, raw)?,
                BLOCK_DURATION if open.is_some() => {
                    let long = ebml::uint(&self.file.body(&item, 8)?);
                    if let Some(last) = open.and_then(|n| raw[n].last_mut()) {
                        last.long = Some(long);
                    }
                }
                _ => self.file.skip(&item)?,
            }
        }
        Ok(())
    }

    /// คืนว่าเป็นของแทร็กไหนที่ขอ
    fn block(&mut self, item: &Item, clock: i64, raw: &mut [Vec<Raw>]) -> Res<Option<usize>> {
        let head = self.file.peek(item, 11)?;
        let (number, len, _) = ebml::vint(&head, 0).ok_or("หัวของก้อนภาพเสียงเสีย")?;
        let mine = self.tracks.iter().position(|t| t.number == number);
        let Some(n) = mine else {
            self.file.skip(item)?;
            return Ok(None);
        };
        let Some([hi, lo, flags]) = head.get(len..len + 3) else {
            return Err("หัวของก้อนซับเสีย".into());
        };
        if flags & 0x06 != 0 {
            return Err("ซับหลายประโยครวมในก้อนเดียว".into());
        }
        let mut body = self.file.body(item, MOST_LINE)?;
        body.drain(..len + 3);
        raw[n].push(Raw {
            from: clock.saturating_add(i16::from_be_bytes([*hi, *lo]).into()),
            long: None,
            body,
        });
        Ok(Some(n))
    }
}

fn number(body: &[u8], want: u32) -> Option<u64> {
    let found = kids(body).find(|(id, _)| *id == want);
    found.map(|(_, body)| ebml::uint(body))
}

/// ชั้นนี้อยู่ตรงไหน นับจากต้นเนื้อของ Segment
fn place_of(seek_head: &[u8], want: u32) -> Option<u64> {
    let seeks = kids(seek_head).filter(|(id, _)| *id == SEEK);
    seeks
        .map(|(_, seek)| seek)
        .find(|seek| number(seek, SEEK_ID) == Some(want.into()))
        .and_then(|seek| number(seek, SEEK_POSITION))
}

/// ที่อยู่ของทุกประโยคที่สารบัญจดไว้ · จดไม่ถึงตัวประโยคได้ None
fn spots(cues: &[u8], track: &Track, origin: u64) -> Option<Vec<Spot>> {
    let points = kids(cues).filter(|(id, _)| *id == CUE_POINT);
    let places = points
        .flat_map(|(_, point)| kids(point))
        .filter(|(id, _)| *id == CUE_TRACK_POSITIONS)
        .map(|(_, place)| place)
        .filter(|place| number(place, CUE_TRACK) == Some(track.number));
    let spot = |place| {
        Some(Spot {
            cluster: origin.checked_add(number(place, CUE_CLUSTER_POSITION)?)?,
            inside: number(place, CUE_RELATIVE_POSITION)?,
        })
    };
    places.map(spot).collect()
}

#[cfg(test)]
#[path = "mkv_tests.rs"]
mod tests;
