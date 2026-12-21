//! ไฟล์โมเดล PaddleOCR หาที่อยู่โมเดลตามภาษากับขนาด ตั้งค่า onnxruntime และเปิดโมเดล
//! แยกจาก paddle.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R2 (BUGS ข้อ 977.2) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด
#![allow(
    clippy::unwrap_used,
    reason = "ของเดิมก่อนตั้งราวกั้น เก็บทีละไฟล์ จำนวนต่อไฟล์ห้ามเพิ่ม scripts/check-rust-guard.mjs BUGS ข้อ 195.4"
)]
use super::*;

/// ขนาดโมเดลของ PP-OCRv6 (คำเคาะ ㉒ ค่าตั้งต้น small)
pub const SIZES: [&str; 3] = ["tiny", "small", "medium"];

/// ภาษาที่มีโมเดลอ่านเฉพาะของ PP-OCRv5 · ภาษาอื่น (ญี่ปุ่น จีน อังกฤษ) ใช้ PP-OCRv6 ที่อ่านได้หลายภาษาในตัวเดียว
pub const V5_LANGS: [(&str, &str); 11] = [
    ("th", "th"),
    ("en", "en"),
    ("latin", "latin"),
    ("ko", "korean"),
    ("ru", "cyrillic"),
    ("ar", "arabic"),
    ("hi", "devanagari"),
    ("el", "el"),
    ("uk", "eslav"),
    ("ta", "ta"),
    ("te", "te"),
];

/// โฟลเดอร์โมเดลที่ผู้ใช้โหลดเอง (BUGS ข้อ 152) · ตัวคุมงานตั้งตอนเปิดคำสั่ง OCR (ocrjob::Dirs::of)
static USER_DIR: OnceLock<PathBuf> = OnceLock::new();
pub fn set_user_dir(p: PathBuf) {
    let _ = USER_DIR.set(p);
}

/// โมเดลชื่อนี้ หาในที่แนบมาก่อน แล้วในที่ผู้ใช้โหลด · ไม่มีทั้งสองที่คืนที่แนบมา (ข้อความผิดพลาดบอกให้โหลด)
fn resolve(paddle: &Path, name: &str) -> PathBuf {
    let b = paddle.join(name);
    if b.join("inference.onnx").is_file() {
        return b;
    }
    match USER_DIR.get().map(|u| u.join(name)) {
        Some(u) if u.join("inference.onnx").is_file() => u,
        _ => b,
    }
}

/// โฟลเดอร์โมเดลอ่านของภาษาและขนาดนี้ · ไทยใช้ th_PP-OCRv5_mobile_rec เสมอ (PP-OCRv6 ไม่มีตัวอักษรไทย)
/// ภาษาอังกฤษเลือกได้ทั้ง PP-OCRv6 (ค่าตั้งต้น แม่นกว่าในผลเทียบ) หรือ en_PP-OCRv5 ผ่านรหัส en5
pub fn rec_dir(paddle: &Path, lang: &str, size: &str) -> PathBuf {
    let size = if SIZES.contains(&size) { size } else { "small" };
    let lang = lang.to_ascii_lowercase();
    let v5 = |code: &str| {
        V5_LANGS
            .iter()
            .find(|(l, _)| *l == code)
            .map(|(_, d)| resolve(paddle, &format!("{d}_PP-OCRv5_mobile_rec")))
    };
    match lang.as_str() {
        "th" | "tha" => v5("th").unwrap(),
        "en5" => v5("en").unwrap(),
        "ja" | "jpn" | "zh" | "chi" | "en" | "eng" | "" => {
            paddle.join(format!("PP-OCRv6_{size}_rec"))
        }
        l => v5(l).unwrap_or_else(|| paddle.join(format!("PP-OCRv6_{size}_rec"))),
    }
}

pub fn det_dir(paddle: &Path, size: &str) -> PathBuf {
    let size = if SIZES.contains(&size) { size } else { "small" };
    paddle.join(format!("PP-OCRv6_{size}_det"))
}

/// โหลด ONNX Runtime ครั้งเดียวทั้งโปรแกรม · ไฟล์ DLL หาย หรือเปิดไม่ได้ บอกสาเหตุเป็นประโยคไทย
/// จำเฉพาะตอนโหลดสำเร็จ ไม่สำเร็จครั้งแรก (ไฟล์ยังแตกไม่ครบ) ลองใหม่ได้โดยไม่ต้องปิดเปิดโปรแกรม (ผู้ช่วยตรวจทาน R16 · BUGS ข้อ 162.7)
static ENV: Mutex<bool> = Mutex::new(false);

pub(crate) fn ensure_env(ocr: &Path) -> Result<(), String> {
    let mut ok = ENV.lock_or_recover();
    if *ok {
        return Ok(());
    }
    let dll = ocr.join("onnxruntime").join("onnxruntime.dll");
    if !dll.is_file() {
        return Err("ไม่มี onnxruntime.dll ในโฟลเดอร์เครื่องมือ ลองติดตั้งโปรแกรมใหม่".into());
    }
    let b = ort::init_from(&dll)
        .map_err(|e| format!("เปิด ONNX Runtime ไม่ได้ ลองติดตั้งโปรแกรมใหม่ ({e:?})"))?;
    b.with_name("medikammer").commit();
    *ok = true;
    Ok(())
}

/// จำนวนเธรดของตัวอ่านต่อโมเดล · เครื่องพี่กันแรม 8 GB 12 เธรด ใช้ไม่เกินครึ่งแบบ dev.ps1 และไม่เกิน 4
fn threads() -> usize {
    std::thread::available_parallelism()
        .map_or(4, std::num::NonZero::get)
        .div_ceil(2)
        .clamp(1, 4)
}

pub(super) fn open_session(model: &Path) -> Result<Session, String> {
    let file = model.join("inference.onnx");
    if !file.is_file() {
        return Err(format!(
            "ไม่มีโมเดล {} ในโฟลเดอร์เครื่องมือ ลองติดตั้งโปรแกรมใหม่",
            model
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_default()
        ));
    }
    let fail = |e: String| {
        format!(
            "เปิดโมเดล {} ไม่ได้ ไฟล์อาจเสีย ลองติดตั้งโปรแกรมใหม่ ({e})",
            model
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_default()
        )
    };
    Session::builder()
        .map_err(|e| fail(e.to_string()))?
        .with_optimization_level(GraphOptimizationLevel::Level3)
        .map_err(|e| fail(e.to_string()))?
        .with_intra_threads(threads())
        .map_err(|e| fail(e.to_string()))?
        .commit_from_file(&file)
        .map_err(|e| fail(e.to_string()))
}

/// รายชื่อโมเดลที่มี (ชื่อโฟลเดอร์ที่มี inference.onnx) ทั้งที่แนบมาและที่ผู้ใช้โหลด ให้หน้าต่างตัวอ่านแสดงว่ามีอะไรบ้าง
pub fn models(ocr: &Path) -> Vec<String> {
    let list = |p: &Path| {
        std::fs::read_dir(p)
            .map(|d| {
                d.filter_map(Result::ok)
                    .filter(|e| e.path().join("inference.onnx").is_file())
                    .map(|e| e.file_name().to_string_lossy().to_string())
                    .collect::<Vec<_>>()
            })
            .unwrap_or_default()
    };
    let mut v = list(&ocr.join("paddle"));
    if let Some(u) = USER_DIR.get() {
        for m in list(u) {
            if !v.contains(&m) {
                v.push(m);
            }
        }
    }
    v.sort();
    v
}
