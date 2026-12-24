//! ไฟล์พัก MP4 ที่ ffmpeg เพิ่งเขียน เปลี่ยนเนื้อของทุกเฟรมได้โดยเวลาของเฟรมไม่ขยับ (BUGS ข้อ 1169)
//! ทำเองเพราะไม่มีเครื่องมือที่แนบมาตัวไหนใส่ข้อมูลรายเฟรมแล้วคงเวลาเดิมให้ · รับเฉพาะไฟล์แบบที่ ffmpeg เขียน แทร็กเดียว ไม่แบ่งเป็นท่อน
//! เวลาทั้งหมดอยู่ในตารางของแทร็ก ที่ต้องเขียนใหม่มีแค่ขนาดกับที่อยู่ของเฟรม และกล่องบอกโปรไฟล์ Dolby Vision
use std::fs::File;
use std::io::{BufReader, BufWriter, Read, Seek, SeekFrom, Write};
use std::path::Path;

/// ลำดับที่ขึ้นจอกับเนื้อเดิมของเฟรม คืนเนื้อใหม่
type Change<'a> = dyn FnMut(usize, &[u8]) -> Result<Vec<u8>, String> + 'a;

type Name = [u8; 4];

/// กล่องที่ข้างในเป็นกล่องอีกชั้น เฉพาะทางที่ไปถึงตารางของเฟรม
const NESTED: [&Name; 5] = [b"moov", b"trak", b"mdia", b"minf", b"stbl"];
/// ส่วนที่มาก่อนกล่องลูกในรายละเอียดของแทร็กภาพ รวมหัวกล่อง
const VISUAL: usize = 86;
/// สารบัญของหนังยาวสุดไม่กี่สิบ MB เกินนี้คืออ่านผิดที่
const MOST_INDEX: u64 = 512 << 20;

enum Node {
    Leaf(Name, Vec<u8>),
    Branch(Name, Vec<Node>),
}

fn u32_at(b: &[u8], at: usize) -> Option<u32> {
    let four = b.get(at..at.checked_add(4)?)?;
    four.try_into().ok().map(u32::from_be_bytes)
}

fn u64_at(b: &[u8], at: usize) -> Option<u64> {
    let eight = b.get(at..at.checked_add(8)?)?;
    eight.try_into().ok().map(u64::from_be_bytes)
}

fn name_at(b: &[u8], at: usize) -> Option<Name> {
    b.get(at..at.checked_add(4)?)?.try_into().ok()
}

fn parse(mut data: &[u8]) -> Option<Vec<Node>> {
    let mut all = vec![];
    while !data.is_empty() {
        let size = u32_at(data, 0)? as usize;
        let name = name_at(data, 4)?;
        let (whole, rest) = data.split_at_checked(size.max(8))?;
        let body = whole.get(8..)?;
        all.push(if NESTED.contains(&&name) {
            Node::Branch(name, parse(body)?)
        } else {
            Node::Leaf(name, body.to_vec())
        });
        data = rest;
    }
    Some(all)
}

fn write(nodes: &[Node], out: &mut Vec<u8>) {
    for node in nodes {
        let start = out.len();
        out.extend([0; 4]);
        match node {
            Node::Leaf(name, body) => {
                out.extend(name);
                out.extend(body);
            }
            Node::Branch(name, kids) => {
                out.extend(name);
                write(kids, out);
            }
        }
        let size = ((out.len() - start) as u32).to_be_bytes();
        if let Some(head) = out.get_mut(start..start + 4) {
            head.copy_from_slice(&size);
        }
    }
}

fn leaf<'a>(nodes: &'a [Node], want: &Name) -> Option<&'a [u8]> {
    nodes.iter().find_map(|n| match n {
        Node::Leaf(name, body) if name == want => Some(body.as_slice()),
        Node::Leaf(..) => None,
        Node::Branch(_, kids) => leaf(kids, want),
    })
}

/// แทนกล่องชื่อนี้ด้วยกล่องใหม่ บอกว่าเจอไหม
fn swap(nodes: &mut [Node], want: &Name, fresh: &mut Option<Node>) -> bool {
    for node in nodes {
        match node {
            Node::Leaf(name, _) if name == want => {
                if let Some(new) = fresh.take() {
                    *node = new;
                }
                return true;
            }
            Node::Branch(_, kids) => {
                if swap(kids, want, fresh) {
                    return true;
                }
            }
            Node::Leaf(..) => {}
        }
    }
    false
}

/// รายการในตาราง ช่องละสี่ไบต์ แถวละ wide ช่อง · จำนวนแถวอยู่ที่ไบต์ 4
fn rows(body: &[u8], wide: usize) -> Option<Vec<Vec<u32>>> {
    let count = u32_at(body, 4)? as usize;
    let cell = |i: usize| u32_at(body, 8 + i * 4);
    (0..count)
        .map(|row| (0..wide).map(|col| cell(row * wide + col)).collect())
        .collect()
}

/// เฟรมหนึ่งในไฟล์ เรียงตามลำดับที่เก็บ
struct Sample {
    at: u64,
    size: u32,
    /// เป็นเฟรมแรกของก้อนในตาราง
    opens: bool,
}

/// กล่องที่เติมท้ายรายละเอียดของแทร็กภาพ กับชื่อกล่องเดิมที่ต้องเอาออกก่อน
pub struct Badge<'a> {
    pub boxes: &'a [u8],
    pub instead: &'a [Name],
}

/// ไฟล์พักที่เปิดแล้ว
pub struct Film {
    file: BufReader<File>,
    /// กล่องแรกของไฟล์ บอกชนิด
    kind: Vec<u8>,
    index: Vec<Node>,
    samples: Vec<Sample>,
    /// ลำดับที่ขึ้นจอของแต่ละเฟรม ตำแหน่งตรงกับ samples
    pub order: Vec<usize>,
    /// เวลาที่ขึ้นจอ วินาที เรียงตามที่ขึ้นจอ
    pub times: Vec<f64>,
}

/// กล่องบนสุดทีละกล่อง ชื่อ จุดเริ่มของเนื้อ และขนาดของเนื้อ
fn tops(file: &mut BufReader<File>) -> std::io::Result<Vec<(Name, u64, u64)>> {
    let end = file.seek(SeekFrom::End(0))?;
    let mut at = 0;
    let mut all = vec![];
    while at + 8 <= end {
        file.seek(SeekFrom::Start(at))?;
        let mut head = [0; 16];
        let room = (end - at).min(16) as usize;
        file.read_exact(&mut head[..room])?;
        let short = u64::from(u32_at(&head, 0).unwrap_or(0));
        let (size, skip) = match short {
            0 => (end - at, 8),
            1 => (u64_at(&head, 8).unwrap_or(0), 16),
            n => (n, 8),
        };
        if size < skip || size > end - at {
            break;
        }
        all.push((
            name_at(&head, 4).unwrap_or_default(),
            at + skip,
            size - skip,
        ));
        at += size;
    }
    Ok(all)
}

fn body(file: &mut BufReader<File>, at: u64, size: u64) -> Result<Vec<u8>, String> {
    if size > MOST_INDEX {
        return Err("สารบัญของไฟล์พักใหญ่ผิดปกติ".into());
    }
    let mut data = vec![0; size as usize];
    file.seek(SeekFrom::Start(at))
        .and_then(|_| file.read_exact(&mut data))
        .map_err(|e| format!("อ่านไฟล์พักไม่ได้ {e}"))?;
    Ok(data)
}

impl Film {
    pub fn open(path: &Path) -> Result<Self, String> {
        let odd = || "ไฟล์พักไม่ใช่แบบที่โปรแกรมเขียนเอง".to_string();
        let file = File::open(path).map_err(|e| format!("เปิดไฟล์พักไม่ได้ {e}"))?;
        let mut file = BufReader::with_capacity(1 << 20, file);
        let all = tops(&mut file).map_err(|e| format!("อ่านไฟล์พักไม่ได้ {e}"))?;
        let mut find = |want: &Name| {
            let (_, at, size) = all.iter().find(|t| t.0 == *want).ok_or_else(odd)?;
            body(&mut file, *at, *size)
        };
        let kind = find(b"ftyp")?;
        let index = parse(&find(b"moov")?).ok_or_else(odd)?;
        let end = all.iter().map(|(_, at, size)| at + size).max().unwrap_or(0);
        let samples = samples(&index, end).ok_or_else(odd)?;
        let (order, times) = shown(&index, samples.len()).ok_or_else(odd)?;
        Ok(Self {
            file,
            kind,
            index,
            samples,
            order,
            times,
        })
    }

    /// H.265 จดความยาวของแต่ละชิ้นด้วยกี่ไบต์ · ชนิดอื่นไม่มี
    pub fn length_bytes(&self) -> Option<usize> {
        let entry = leaf(&self.index, b"stsd")?.get(8..)?;
        let kids = parse(entry.get(VISUAL..)?)?;
        let set = leaf(&kids, b"hvcC")?.get(21)?;
        Some(usize::from(set & 3) + 1)
    }

    /// เขียนไฟล์ใหม่ · change ได้ลำดับที่ขึ้นจอกับเนื้อเดิม คืนเนื้อใหม่ · badge คือป้ายในรายละเอียดของแทร็ก
    /// tick ถูกเรียกทุกเฟรมด้วยส่วนที่เสร็จ คืน false คือให้หยุด
    pub fn rewrite(
        mut self,
        to: &Path,
        badge: Option<&Badge>,
        change: &mut Change,
        tick: &mut dyn FnMut(f64) -> bool,
    ) -> Result<bool, String> {
        let bad = |e: std::io::Error| format!("เขียนไฟล์พักไม่ได้ {e}");
        let out = File::create_new(to).map_err(bad)?;
        let mut out = BufWriter::with_capacity(1 << 20, out);
        let mut head = vec![];
        write(&[Node::Leaf(*b"ftyp", self.kind)], &mut head);
        let data_at = head.len() as u64;
        // ขนาดแบบยาวแปดไบต์ ใส่ค่าจริงตอนจบ
        head.extend([0, 0, 0, 1]);
        head.extend(b"mdat");
        head.extend([0; 8]);
        out.write_all(&head).map_err(bad)?;

        let mut at = head.len() as u64;
        let (mut sizes, mut chunks) = (vec![], vec![]);
        let total = self.samples.len().max(1) as f64;
        let mut old = vec![];
        for (i, (s, shown)) in self.samples.iter().zip(&self.order).enumerate() {
            old.resize(s.size as usize, 0);
            // เฟรมเรียงติดกันเกือบทั้งไฟล์ เลื่อนจากที่อยู่เดิมจึงไม่ทิ้งของที่อ่านไว้แล้ว
            let here = self.file.stream_position().map_err(bad)?;
            let step = s.at as i64 - here as i64;
            self.file.seek_relative(step).map_err(bad)?;
            self.file.read_exact(&mut old).map_err(bad)?;
            let new = change(*shown, &old)?;
            if s.opens {
                chunks.push(at);
            }
            sizes.push(new.len() as u32);
            at += new.len() as u64;
            out.write_all(&new).map_err(bad)?;
            if !tick(i as f64 / total) {
                return Ok(false);
            }
        }
        if !renumber(&mut self.index, &sizes, &chunks) {
            return Err("ไฟล์พักไม่มีตารางของเฟรม".into());
        }
        if let Some(badge) = badge {
            pin(&mut self.index, badge).ok_or("ไฟล์พักไม่มีรายละเอียดของแทร็กภาพ")?;
        }
        let mut tail = vec![];
        write(&[Node::Branch(*b"moov", self.index)], &mut tail);
        out.write_all(&tail).map_err(bad)?;
        out.seek(SeekFrom::Start(data_at + 8)).map_err(bad)?;
        out.write_all(&(at - data_at).to_be_bytes()).map_err(bad)?;
        out.flush().map_err(bad)?;
        Ok(true)
    }
}

/// ที่อยู่กับขนาดของทุกเฟรม · end คือท้ายไฟล์
/// 🔴 ห้ามจองแรมตามจำนวนที่ไฟล์บอก ไฟล์เสียบอกว่ามีสี่พันล้านเฟรม โปรแกรมขอแรม 64 GB แล้วดับทั้งตัว (BUGS ข้อ 1169)
fn samples(index: &[Node], end: u64) -> Option<Vec<Sample>> {
    let sizes = leaf(index, b"stsz")?;
    let same = u32_at(sizes, 4)?;
    let count = u32_at(sizes, 8)? as usize;
    let chunks: Vec<u64> = match leaf(index, b"co64") {
        Some(b) => (0..u32_at(b, 4)? as usize)
            .map(|i| u64_at(b, 8 + i * 8))
            .collect::<Option<_>>()?,
        None => rows(leaf(index, b"stco")?, 1)?
            .iter()
            .flatten()
            .map(|at| u64::from(*at))
            .collect(),
    };
    let runs = rows(leaf(index, b"stsc")?, 3)?;
    let mut all = vec![];
    let mut run = 0;
    for (i, start) in chunks.iter().enumerate() {
        while runs
            .get(run + 1)
            .is_some_and(|r| r.first().is_some_and(|c| *c as usize <= i + 1))
        {
            run += 1;
        }
        let mut at = *start;
        for nth in 0..*runs.get(run)?.get(1)? {
            if all.len() == count {
                break;
            }
            let size = match same {
                0 => u32_at(sizes, 12 + all.len() * 4)?,
                n => n,
            };
            // เฟรมที่เลยท้ายไฟล์ไม่มีจริง และหยุดก่อนไล่จนแรมหมด
            if at.checked_add(u64::from(size))? > end {
                return None;
            }
            all.push(Sample {
                at,
                size,
                opens: nth == 0,
            });
            at += u64::from(size);
        }
    }
    (all.len() == count && count > 0).then_some(all)
}

/// ลำดับที่ขึ้นจอของทุกเฟรม กับเวลาที่ขึ้นจอเรียงแล้ว นับจากเฟรมแรกที่ขึ้น
fn shown(index: &[Node], count: usize) -> Option<(Vec<usize>, Vec<f64>)> {
    let clock = leaf(index, b"mdhd")?;
    let ticks = u32_at(clock, if clock.first() == Some(&1) { 20 } else { 12 })?;
    let mut at = 0i64;
    let mut when = Vec::with_capacity(count);
    for run in rows(leaf(index, b"stts")?, 2)? {
        let [n, step] = run.try_into().ok()?;
        if n as usize > count - when.len() {
            return None;
        }
        for _ in 0..n {
            when.push(at);
            at += i64::from(step);
        }
    }
    if let Some(late) = leaf(index, b"ctts") {
        let shifts = rows(late, 2)?
            .into_iter()
            .flat_map(|run| std::iter::repeat_n(run[1] as i32, run[0] as usize));
        for (t, shift) in when.iter_mut().zip(shifts) {
            *t += i64::from(shift);
        }
    }
    let mut by_time: Vec<usize> = (0..when.len()).collect();
    by_time.sort_by_key(|i| when[*i]);
    let mut order = vec![0; when.len()];
    for (rank, i) in by_time.iter().enumerate() {
        order[*i] = rank;
    }
    let first = when[*by_time.first()?];
    let times = by_time
        .iter()
        .map(|i| (when[*i] - first) as f64 / f64::from(ticks.max(1)))
        .collect();
    (when.len() == count).then_some((order, times))
}

/// ตารางขนาดกับที่อยู่ชุดใหม่
fn renumber(index: &mut [Node], sizes: &[u32], chunks: &[u64]) -> bool {
    let mut table = vec![0; 8];
    table.extend((sizes.len() as u32).to_be_bytes());
    table.extend(sizes.iter().flat_map(|s| s.to_be_bytes()));
    let mut places = vec![0; 4];
    places.extend((chunks.len() as u32).to_be_bytes());
    places.extend(chunks.iter().flat_map(|at| at.to_be_bytes()));
    let mut places = Some(Node::Leaf(*b"co64", places));
    swap(index, b"stsz", &mut Some(Node::Leaf(*b"stsz", table)))
        && (swap(index, b"stco", &mut places) || swap(index, b"co64", &mut places))
}

/// เปลี่ยนป้ายท้ายรายละเอียดของแทร็กภาพ
fn pin(index: &mut [Node], badge: &Badge) -> Option<()> {
    let mut detail = leaf(index, b"stsd")?.to_vec();
    let size = u32_at(&detail, 8)? as usize;
    let end = 8usize.checked_add(size).filter(|e| *e <= detail.len())?;
    let first = 8 + VISUAL;
    let mut kids = parse(detail.get(first..end)?)?;
    kids.retain(|k| !matches!(k, Node::Leaf(name, _) if badge.instead.contains(name)));
    let mut fresh = vec![];
    write(&kids, &mut fresh);
    fresh.extend(badge.boxes);
    let grown = ((VISUAL + fresh.len()) as u32).to_be_bytes();
    detail.splice(first..end, fresh);
    detail.get_mut(8..12)?.copy_from_slice(&grown);
    swap(index, b"stsd", &mut Some(Node::Leaf(*b"stsd", detail))).then_some(())
}

#[cfg(test)]
#[path = "boxes_tests.rs"]
mod tests;
