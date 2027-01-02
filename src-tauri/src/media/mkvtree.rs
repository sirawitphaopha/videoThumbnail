//! โครงสร้างข้างในไฟล์ MKV แบบ mkvinfo (BUGS ข้อ 131 พี่กันสั่ง "เอา เเละอธิบายเพิ่มด้วย" กับ "เอาเข้าคิว")
//! อ่านแบบ EBML เอง ไม่ต้องแนบ mkvinfo.exe (ชุด MKVToolNix ที่แนบมามีแค่ mkvmerge mkvextract mkvpropedit)
//! 🔴 อ่านอย่างเดียว ไฟล์ไม่ถูกแตะ · ก้อนข้อมูล (Cluster) แสดงแค่สามก้อนแรก ที่เหลือนับจำนวนจากหัวก้อน ไม่อ่านข้อมูลภาพเสียง
//! ชื่อชั้นตามมาตรฐาน Matroska (RFC 9559) · หน้าจออธิบายแต่ละชั้นเป็นภาษาไทยในปุ่ม ⓘ (components/MkvTree.tsx)

use std::fs::File;
use std::io::{BufReader, Read, Seek, SeekFrom};
use std::path::Path;

use serde::Serialize;

#[derive(Serialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase")]
pub struct Node {
    pub name: String,
    /// รหัสชั้นแบบเลขฐานสิบหก เช่น 0x1A45DFA3 · แถวสรุปไม่มี
    pub id: String,
    pub pos: u64,
    /// ขนาดข้อมูล ไม่รู้ขนาด (ไฟล์อัดสด) ได้ None
    pub size: Option<u64>,
    pub value: Option<String>,
    pub kids: Vec<Node>,
}

const MAX_NODES: usize = 6000;
const SHOW_CLUSTERS: usize = 3;
const SHOW_CUES: usize = 5;
const SHOW_BLOCKS: usize = 4;

struct Reader {
    f: BufReader<File>,
    len: u64,
    nodes: usize,
    scale: u64,
    /// ชั้นเยอะเกิน แสดงไม่หมด
    cut: bool,
    /// ไบต์แรกที่อ่านต่อไม่ได้
    lost: Option<u64>,
}

impl Reader {
    fn at(&mut self, pos: u64) -> Option<()> {
        self.f.seek(SeekFrom::Start(pos)).ok().map(|_| ())
    }
    fn byte(&mut self) -> Option<u8> {
        let mut b = [0u8; 1];
        self.f.read_exact(&mut b).ok()?;
        Some(b[0])
    }
    /// รหัสชั้น เก็บบิตนำหน้าไว้ตามแบบ EBML (1 ถึง 4 ไบต์)
    /// อ่านไบต์แรกเพื่อรู้ความยาว แล้วให้ตัวอ่านกลาง media/ebml.rs แปลง (BUGS ข้อ 601.9.2 ④)
    fn id(&mut self) -> Option<(u32, u64)> {
        let b = self.byte()?;
        let n = super::ebml::id_len(b);
        if n > 4 {
            return None;
        }
        let mut buf = vec![b];
        for _ in 1..n {
            buf.push(self.byte()?);
        }
        super::ebml::id(&buf, 0).map(|(v, l)| (v, l as u64))
    }
    /// ขนาดข้อมูล (1 ถึง 8 ไบต์) · ทุกบิตเป็น 1 = ไม่รู้ขนาด
    fn size(&mut self) -> Option<(Option<u64>, u64)> {
        let b = self.byte()?;
        let n = super::ebml::vint_len(b);
        if n > 8 {
            return None;
        }
        let mut buf = vec![b];
        for _ in 1..n {
            buf.push(self.byte()?);
        }
        super::ebml::vint(&buf, 0).map(|(v, l, all)| (if all { None } else { Some(v) }, l as u64))
    }
    fn bytes(&mut self, n: u64) -> Option<Vec<u8>> {
        if n > 1 << 20 {
            return None;
        }
        let mut v = vec![0u8; n as usize];
        self.f.read_exact(&mut v).ok()?;
        Some(v)
    }
}

/// อ่านชั้นลูกจาก start ถึง end · คืนรายการชั้นกับตำแหน่งที่หยุด (ก้อนไม่รู้ขนาดหยุดเมื่อเจอชั้นระดับหนึ่ง)
fn parse(r: &mut Reader, start: u64, end: u64, parent: &str, depth: usize) -> (Vec<Node>, u64) {
    let mut out: Vec<Node> = vec![];
    let mut pos = start;
    let (mut clusters, mut cues, mut blocks) = (0usize, 0usize, 0usize);
    let mut cluster_bytes = 0u64;
    while pos < end {
        if r.at(pos).is_none() {
            break;
        }
        let Some((id, il)) = r.id() else {
            r.lost.get_or_insert(pos);
            break;
        };
        // ก้อนที่ไม่รู้ขนาดจบเมื่อเจอชั้นระดับหนึ่งชั้นถัดไป
        if parent == "Cluster" && level1(id) {
            return (finish(out, clusters, cues, blocks, cluster_bytes), pos);
        }
        let Some((size, sl)) = r.size() else {
            r.lost.get_or_insert(pos);
            break;
        };
        let data = pos + il + sl;
        let (name, t) = element(id).map_or_else(
            || (format!("ไม่รู้จัก 0x{id:X}"), T::B),
            |(n, t)| (n.to_string(), t),
        );
        let mut node = Node {
            name: name.clone(),
            id: format!("0x{id:X}"),
            pos,
            size,
            value: None,
            kids: vec![],
        };
        let elem_end = size.map_or(end, |s| data.saturating_add(s)).min(r.len);
        // นับไว้ แต่ไม่แสดงทั้งหมด · ก้อนข้อมูลกับสารบัญกระโดดมีเป็นพัน
        let hide = (name == "Cluster" && clusters >= SHOW_CLUSTERS)
            || (name == "CuePoint" && cues >= SHOW_CUES)
            || ((name == "SimpleBlock" || name == "BlockGroup") && blocks >= SHOW_BLOCKS)
            || r.nodes >= MAX_NODES;
        if r.nodes >= MAX_NODES {
            r.cut = true;
        }
        let mut next = elem_end;
        if t == T::M && depth < 12 {
            if hide {
                if size.is_none() && name == "Cluster" {
                    next = skip_unknown(r, data, end);
                }
            } else {
                let (kids, stop) = parse(r, data, elem_end, &name, depth + 1);
                node.kids = kids;
                if size.is_none() {
                    next = stop;
                }
            }
        } else if !hide && size.is_some() && r.at(data).is_some() {
            node.value = value_of(r, &name, t, size.unwrap_or(0));
        }
        match name.as_str() {
            "Cluster" => {
                clusters += 1;
                cluster_bytes += next - pos;
            }
            "CuePoint" => cues += 1,
            "SimpleBlock" | "BlockGroup" => blocks += 1,
            _ => {}
        }
        if !hide {
            r.nodes += 1;
            out.push(node);
        }
        if next <= pos {
            break;
        }
        pos = next;
    }
    (
        finish(out, clusters, cues, blocks, cluster_bytes),
        pos.min(end),
    )
}

/// แถวสรุปของที่ไม่แสดง
fn finish(
    mut out: Vec<Node>,
    clusters: usize,
    cues: usize,
    blocks: usize,
    cluster_bytes: u64,
) -> Vec<Node> {
    if clusters > SHOW_CLUSTERS {
        out.push(Node {
            name: "Cluster".into(),
            value: Some(format!(
                "ทั้งหมด {} ก้อน ข้อมูลภาพเสียง {} ไบต์ แสดงแค่ {SHOW_CLUSTERS} ก้อนแรก",
                n_text(clusters as u64),
                n_text(cluster_bytes)
            )),
            ..Default::default()
        });
    }
    if cues > SHOW_CUES {
        out.push(Node {
            name: "CuePoint".into(),
            value: Some(format!(
                "ทั้งหมด {} จุด แสดงแค่ {SHOW_CUES} จุดแรก",
                n_text(cues as u64)
            )),
            ..Default::default()
        });
    }
    if blocks > SHOW_BLOCKS {
        out.push(Node {
            name: "SimpleBlock".into(),
            value: Some(format!(
                "ทั้งหมด {} ก้อนใน Cluster นี้ แสดงแค่ {SHOW_BLOCKS} ก้อนแรก",
                n_text(blocks as u64)
            )),
            ..Default::default()
        });
    }
    out
}

/// ข้าม Cluster ที่ไม่รู้ขนาดโดยไม่เก็บชั้นลูก · คืนตำแหน่งของชั้นระดับหนึ่งถัดไป
fn skip_unknown(r: &mut Reader, start: u64, end: u64) -> u64 {
    let mut pos = start;
    while pos < end {
        if r.at(pos).is_none() {
            break;
        }
        let Some((id, il)) = r.id() else {
            r.lost.get_or_insert(pos);
            break;
        };
        if level1(id) {
            return pos;
        }
        let Some((Some(size), sl)) = r.size() else {
            r.lost.get_or_insert(pos);
            break;
        };
        pos += il + sl + size;
    }
    end
}

/// อ่านโครงสร้างทั้งไฟล์ · ไม่ใช่ไฟล์ Matroska (ชั้นแรกไม่ใช่ EBML) บอกตรง ๆ
pub fn tree(path: &Path) -> Result<Node, String> {
    let f = File::open(path).map_err(|e| format!("เปิดไฟล์ไม่ได้ {e}"))?;
    let len = f.metadata().map_err(|e| e.to_string())?.len();
    let mut r = Reader {
        f: BufReader::with_capacity(1 << 16, f),
        len,
        nodes: 0,
        scale: 1_000_000,
        cut: false,
        lost: None,
    };
    r.at(0).ok_or("อ่านไฟล์ไม่ได้")?;
    if r.id().map(|x| x.0) != Some(0x1A45DFA3) {
        return Err("ไฟล์นี้ไม่ใช่ไฟล์ Matroska (MKV MKA MKS หรือ WebM)".into());
    }
    let (kids, _) = parse(&mut r, 0, len, "", 0);
    let mut root = Node {
        name: path
            .file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_default(),
        id: String::new(),
        pos: 0,
        size: Some(len),
        value: None,
        kids,
    };
    if r.cut {
        root.kids.push(Node {
            name: "แสดงไม่หมด".into(),
            value: Some(format!(
                "ไฟล์นี้มีชั้นเกิน {} ชั้น โปรแกรมแสดงแค่ส่วนแรก",
                n_text(MAX_NODES as u64)
            )),
            ..Default::default()
        });
    }
    // เดิมหยุดเฉย ๆ ดูเหมือนไฟล์ไม่มี Cues ไม่มี Tags (BUGS ข้อ 1534)
    if let Some(at) = r.lost {
        root.kids.push(Node {
            name: "อ่านต่อไม่ได้".into(),
            pos: at,
            value: Some(format!(
                "ข้อมูลที่ไบต์ {} ไม่ใช่ชั้นของ Matroska ไฟล์อาจเสีย ของที่อยู่หลังจากนั้นอาจไม่ได้แสดง",
                n_text(at)
            )),
            ..Default::default()
        });
    }
    Ok(root)
}

#[tauri::command]
pub async fn mkv_tree(path: String) -> Result<Node, String> {
    tauri::async_runtime::spawn_blocking(move || tree(Path::new(&path)))
        .await
        .map_err(|e| e.to_string())?
}

#[cfg(test)]
#[path = "mkvtree_tests.rs"]
mod tests;

/// ตารางชนิดของ element (แยกไฟล์ BUGS ข้อ 977.5)
#[path = "mkvtree_ids.rs"]
mod ids;
use ids::*;

/// แปลงค่าเป็นข้อความ (แยกไฟล์ BUGS ข้อ 977.5)
#[path = "mkvtree_value.rs"]
mod value;
pub use value::*;
