//! อ่านไฟล์ฟอนต์ ชื่อตระกูล หน้าตัวหนาตัวเอียงจากตาราง name กับ OS/2 และสารบัญฟอนต์ในเครื่อง
//! แยกจาก subtitle/fonts.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R6 (BUGS ข้อ 977.6) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด
use super::*;

pub(super) fn read_at(f: &mut File, off: u64, len: usize) -> Option<Vec<u8>> {
    f.seek(SeekFrom::Start(off)).ok()?;
    let mut b = vec![0u8; len];
    f.read_exact(&mut b).ok()?;
    Some(b)
}
pub(super) fn u16be(b: &[u8], i: usize) -> usize {
    u16::from_be_bytes([b[i], b[i + 1]]) as usize
}
pub(super) fn u32be(b: &[u8], i: usize) -> u64 {
    u32::from_be_bytes([b[i], b[i + 1], b[i + 2], b[i + 3]]) as u64
}

/// ฟอนต์หนึ่งตัวในไฟล์ (ไฟล์ TTC มีหลายตัว) · ชื่อ น้ำหนัก 100 ถึง 900 (OS/2 usWeightClass) เอียงไหม (fsSelection บิต 0 หรือชื่อแบบ Italic Oblique)
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Face {
    pub names: Vec<String>,
    pub weight: u16,
    pub italic: bool,
}

pub(super) fn faces_inner(path: &Path) -> Option<Vec<Face>> {
    let mut f = File::open(path).ok()?;
    let head = read_at(&mut f, 0, 12)?;
    // ไฟล์รวมหลายฟอนต์ (TTC) มีหัว ttcf ตามด้วยตำแหน่งของแต่ละฟอนต์
    let offsets: Vec<u64> = if &head[0..4] == b"ttcf" {
        let n = (u32be(&head, 8) as usize).min(64);
        let b = read_at(&mut f, 12, 4 * n)?;
        (0..n).map(|i| u32be(&b, 4 * i)).collect()
    } else {
        vec![0]
    };
    let mut faces = vec![];
    for off in offsets {
        let mut out = vec![];
        let (mut weight, mut italic) = (400u16, false);
        let h = read_at(&mut f, off, 12)?;
        let num = u16be(&h, 4).min(128);
        let recs = read_at(&mut f, off + 12, 16 * num)?;
        // ตาราง OS/2 น้ำหนักกับบิตเอียง (AUDIT-2026-12-12 ข้อ 24 · BUGS ข้อ 447.2)
        if let Some(r) = (0..num)
            .map(|i| i * 16)
            .find(|&r| &recs[r..r + 4] == b"OS/2")
            && let Some(os2) = read_at(&mut f, u32be(&recs, r + 8), 64)
        {
            weight = u16be(&os2, 4).clamp(1, 1000) as u16;
            italic = u16be(&os2, 62) & 1 == 1;
        }
        let Some(r) = (0..num)
            .map(|i| i * 16)
            .find(|&r| &recs[r..r + 4] == b"name")
        else {
            continue;
        };
        let (t_off, t_len) = (
            u32be(&recs, r + 8),
            (u32be(&recs, r + 12) as usize).min(1 << 20),
        );
        let t = read_at(&mut f, t_off, t_len)?;
        if t.len() < 6 {
            continue;
        }
        let (count, base) = (u16be(&t, 2), u16be(&t, 4));
        for i in 0..count {
            let p = 6 + 12 * i;
            if p + 12 > t.len() {
                break;
            }
            let (plat, enc, id, len, so) = (
                u16be(&t, p),
                u16be(&t, p + 2),
                u16be(&t, p + 6),
                u16be(&t, p + 8),
                u16be(&t, p + 10),
            );
            // 1 ชื่อครอบครัว · 2 ชื่อแบบ (Bold Italic) ใช้ดูความเอียงเท่านั้น · 4 ชื่อเต็ม · 16 ชื่อครอบครัวแบบพิมพ์
            if !matches!(id, 1 | 2 | 4 | 16) {
                continue;
            }
            let Some(s) = t.get(base + so..base + so + len) else {
                continue;
            };
            let name = match (plat, enc) {
                (0, _) | (3, 0 | 1 | 10) => String::from_utf16_lossy(
                    &s.as_chunks::<2>()
                        .0
                        .iter()
                        .map(|c| u16::from_be_bytes([c[0], c[1]]))
                        .collect::<Vec<_>>(),
                ),
                (1, 0) => s.iter().map(|&c| c as char).collect(),
                _ => continue,
            };
            if id == 2 {
                let l = name.to_lowercase();
                if l.contains("italic") || l.contains("oblique") {
                    italic = true;
                }
                continue;
            }
            push_name(&mut out, &name);
        }
        if !out.is_empty() {
            faces.push(Face {
                names: out,
                weight,
                italic,
            });
        }
    }
    Some(faces)
}

pub(super) fn names_inner(path: &Path) -> Option<Vec<String>> {
    let mut out = vec![];
    for f in faces_inner(path)? {
        for n in f.names {
            push_name(&mut out, &n);
        }
    }
    Some(out)
}

/// ฟอนต์ทุกตัวในไฟล์ พร้อมน้ำหนักกับความเอียง · อ่านไม่ได้ = ว่าง
pub fn font_faces(path: &Path) -> Vec<Face> {
    faces_inner(path).unwrap_or_default()
}

/// ชื่อของฟอนต์ในไฟล์ (ครอบครัว ชื่อเต็ม) · ไม่ใช่ไฟล์ฟอนต์หรืออ่านไม่ได้ = ว่าง
pub fn font_names(path: &Path) -> Vec<String> {
    names_inner(path).unwrap_or_default()
}

pub(super) fn font_files(dir: &Path) -> Vec<PathBuf> {
    std::fs::read_dir(dir)
        .map(|rd| {
            rd.filter_map(|e| e.ok().map(|e| e.path()))
                .filter(|p| {
                    p.extension().is_some_and(|e| {
                        FONT_EXT.contains(&e.to_string_lossy().to_lowercase().as_str())
                    })
                })
                .collect()
        })
        .unwrap_or_default()
}

pub(super) type Index = Vec<(PathBuf, Face)>;

pub(super) fn index_of(dirs: &[PathBuf]) -> Index {
    dirs.iter()
        .flat_map(|d| font_files(d))
        .flat_map(|p| font_faces(&p).into_iter().map(move |f| (p.clone(), f)))
        .collect()
}

/// ฟอนต์ที่ลงเฉพาะผู้ใช้ กับฟอนต์ของ Windows · อ่านครั้งแรกที่ใช้แล้วจำไว้ (ลงฟอนต์ใหม่ระหว่างเปิดโปรแกรม ต้องปิดเปิดใหม่)
pub(super) fn system_index() -> &'static (Index, Index) {
    static IDX: OnceLock<(Index, Index)> = OnceLock::new();
    IDX.get_or_init(|| {
        let user = std::env::var_os("LOCALAPPDATA").map(|d| {
            PathBuf::from(d)
                .join("Microsoft")
                .join("Windows")
                .join("Fonts")
        });
        let win =
            PathBuf::from(std::env::var_os("SystemRoot").unwrap_or_else(|| "C:\\Windows".into()))
                .join("Fonts");
        (
            index_of(&user.into_iter().collect::<Vec<_>>()),
            index_of(&[win]),
        )
    })
}
