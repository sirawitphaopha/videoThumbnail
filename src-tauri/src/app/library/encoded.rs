//! ไฟล์ที่โปรแกรมแปลงเอง (encode) กับชั้นหนัง (แผน encode ชั้น 1.5 · รายงานข้อ 1.34 1.36 1.38)
//! ชั้นหนังไม่อ่านโฟลเดอร์ของ encode ไฟล์ที่แปลงขึ้นชั้นเฉพาะเรื่องที่พี่กันกดเอง ไฟล์จริงไม่ขยับ
//! หนังที่อยู่บนชั้นก่อนตั้งโฟลเดอร์นั้นเป็นที่เก็บไฟล์ที่แปลงยังอยู่ต่อ ไม่งั้นเลือกโฟลเดอร์ผิดทีเดียวหนังหายจากชั้น
use super::*;

/// ป้ายบนเรื่องที่มาจาก encode · หน้าจอใช้บอกใต้ปกและในแผงรายละเอียด
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(default, rename_all = "camelCase")]
pub struct EncodeTag {
    /// เลขรายการใน encodes.json
    pub id: String,
    /// แปลงเรื่องนี้ครั้งที่เท่าไหร่ นับจาก 1
    pub again: u32,
    /// ค่าที่ใช้แบบย่อ เช่น x265 crf 20 preset slow 10 บิต
    pub line: String,
    /// คลังของเรื่องต้นทาง · ไฟล์ที่แปลงอยู่นอกโฟลเดอร์ของคลัง ดูจากที่อยู่ไฟล์ไม่ได้
    pub adult: bool,
}

/// ไฟล์ที่แปลงแล้วกดขึ้นชั้นไว้หนึ่งไฟล์
pub struct Shown {
    pub path: PathBuf,
    /// โฟลเดอร์หนังของเรื่องต้นทาง เรื่องที่ขึ้นชั้นนับอยู่ในโฟลเดอร์นี้
    pub root: String,
    pub tag: EncodeTag,
}

/// ที่ตัวอ่านโฟลเดอร์ต้องรู้เรื่องไฟล์ที่แปลงเอง
#[derive(Default)]
pub struct Encodes {
    /// โฟลเดอร์เก็บไฟล์ที่แปลง ว่างคือยังไม่ได้ตั้ง
    pub dir: String,
    /// ที่อยู่ของทุกไฟล์ที่เคยแปลง ทั้งที่ขึ้นและไม่ขึ้นชั้น
    pub made: Vec<String>,
    pub shown: Vec<Shown>,
}

fn low(p: &Path) -> String {
    p.to_string_lossy()
        .replace('/', "\\")
        .trim_end_matches('\\')
        .to_lowercase()
}
/// p อยู่ในโฟลเดอร์ dir หรือเป็นโฟลเดอร์นั้นเอง · เทียบทีละชั้น D:\หนัง ไม่ครอบ D:\หนังเก่า
fn inside(p: &str, dir: &str) -> bool {
    p.strip_prefix(dir)
        .is_some_and(|rest| rest.is_empty() || rest.starts_with('\\'))
}

impl Encodes {
    /// คัดไฟล์ที่เจอในโฟลเดอร์หนังให้เหลือที่ควรขึ้นชั้น แล้วเติมไฟล์ที่แปลงซึ่งกดขึ้นชั้นไว้
    pub(super) fn sort(&self, found: Vec<Found>, existing: &[Movie]) -> Vec<Found> {
        if self.made.is_empty() && self.dir.trim().is_empty() {
            return found;
        }
        let made: HashSet<String> = self.made.iter().map(|p| low(Path::new(p))).collect();
        let before: HashSet<String> = existing
            .iter()
            .filter(|m| m.encode.is_none())
            .map(|m| low(Path::new(&m.path)))
            .collect();
        let dir = low(Path::new(self.dir.trim()));
        let mut out: Vec<Found> = found
            .into_iter()
            .filter(|f| {
                let p = low(&f.path);
                // โฟลเดอร์ของชั้นที่ตั้งเองว่าให้อ่าน อยู่ในโฟลเดอร์ encode ก็ยังอ่าน
                let hidden =
                    !dir.is_empty() && inside(&p, &dir) && !inside(&low(Path::new(&f.root)), &dir);
                !made.contains(&p) && (!hidden || before.contains(&p))
            })
            .collect();
        for s in &self.shown {
            let Ok(md) = fs::metadata(&s.path) else {
                continue;
            };
            out.push(Found {
                path: s.path.clone(),
                root: s.root.clone(),
                size: md.len(),
                mtime: super::scan::mtime_of(&md),
                tag: Some(s.tag.clone()),
            });
        }
        out
    }

    /// กดขึ้นชั้นไว้แต่ตอนนี้หาไฟล์ไม่เจอ ไดรฟ์ถอดอยู่ ยังอยู่บนชั้นแบบจาง
    pub(super) fn waits_for(&self, m: &Movie) -> bool {
        m.encode.is_some()
            && self
                .shown
                .iter()
                .any(|s| low(&s.path) == low(Path::new(&m.path)))
    }
}

#[cfg(test)]
#[path = "encoded_tests.rs"]
mod tests;
