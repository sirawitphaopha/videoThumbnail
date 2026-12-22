//! ค่าที่หน้าจอส่งมาแปลงซับภาพ กับผลที่ส่งกลับ (แบ่งจาก mod.rs BUGS ข้อ 850)

use super::*;

#[derive(Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase", default)]
pub struct ImgReq {
    /// ไฟล์หนังหรือไฟล์ซับ
    pub src: String,
    pub in_movie: bool,
    /// เลขแทร็กของ mkvmerge กับเลขสตรีมของ ffprobe (ซับในหนัง)
    pub tid: u64,
    pub ff: u64,
    /// ชนิดซับต้นทาง pgs หรือ vobsub
    pub kind: String,
    /// ปลายทาง นามสกุลบอกชนิด .sup .idx .xml
    pub target: String,
    /// bdsup หรือ seconv
    pub engine: String,
    /// keep 1080 1440x1080 720 576 480
    pub resolution: String,
    /// อัตราเฟรมของต้นทาง auto หรือตัวเลขแบบดรอปดาวน์ของ BDSup2Sub · ปลายทาง keep หรือตัวเลข (SubtitleProcessor::getFPS)
    pub fps_source: String,
    pub fps_target: String,
    /// เลื่อนเวลา ms (ลบได้)
    pub delay: i64,
    /// ตัวย่อขยายภาพ bilinear bicubic lanczos3 …
    pub filter: String,
    /// จานสี keep create dither
    pub palette: String,
    /// แก้ภาพที่ขึ้นสั้นเกิน ให้ขึ้นอย่างน้อย min_time ms · ส่ง --minimum-time เฉพาะตอนเปิด เพราะตัวเลือกนี้เปิดการแก้ไปด้วยในตัว
    pub fix_short: bool,
    pub min_time: u32,
    /// ย้ายแนวตั้ง none inside outside up down · ratio สัดส่วนภาพของหนังตอน inside outside (ต้องเกิน 16:9) · move_y_offset จุด
    pub move_y: String,
    pub ratio: f64,
    pub move_y_offset: i32,
    /// ย้ายแนวนอน none left right center origin
    pub move_x: String,
    pub move_x_offset: i32,
    /// ตัดภาพบนล่างกี่จุด
    pub crop_y: u32,
    /// จัดซับชิดล่างให้เส้นฐานเท่ากันหลังแปลง (imgconv/baseline.rs)
    pub align_base: bool,
    /// เกณฑ์ของ VobSub ปลายทาง · alpha_thr 0 ถึง 255 (ค่าตั้งต้น 80) · lum_low lum_hi 0 คือใช้ค่าของโปรแกรม
    pub alpha_thr: u32,
    pub lum_low: u32,
    pub lum_hi: u32,
    /// all only exclude
    pub forced: String,
    /// ว่าง set clear
    pub force_all: String,
    /// ภาษาของ VobSub ปลายทาง สองตัวอักษร
    pub language: String,
    /// ย่อขยายภาพซับเทียบภาพหนัง 1 คือเท่าเดิม
    pub scale_x: f64,
    pub scale_y: f64,
    /// แก้ภาพที่จานสีโปร่งใสทั้งหมดจนมองไม่เห็น
    pub fix_invisible: bool,
}

impl Default for ImgReq {
    fn default() -> Self {
        ImgReq {
            src: String::new(),
            in_movie: false,
            tid: 0,
            ff: 0,
            kind: "pgs".into(),
            target: String::new(),
            engine: "bdsup".into(),
            resolution: "keep".into(),
            fps_source: "auto".into(),
            fps_target: "keep".into(),
            delay: 0,
            filter: "bilinear".into(),
            palette: "create".into(),
            fix_short: false,
            min_time: 500,
            move_y: "none".into(),
            ratio: 2.35,
            move_y_offset: 0,
            move_x: "none".into(),
            move_x_offset: 0,
            crop_y: 0,
            align_base: false,
            alpha_thr: 80,
            lum_low: 0,
            lum_hi: 0,
            forced: "all".into(),
            force_all: String::new(),
            language: "th".into(),
            scale_x: 1.0,
            scale_y: 1.0,
            fix_invisible: false,
        }
    }
}

#[derive(Serialize, Debug, Default)]
#[serde(rename_all = "camelCase")]
pub struct ImgOut {
    /// ไฟล์หรือโฟลเดอร์ที่ได้ (VobSub ได้สองไฟล์ BDN XML ได้โฟลเดอร์)
    pub files: Vec<String>,
    pub images: usize,
    pub w: u32,
    pub h: u32,
    pub bytes: u64,
    /// คำเตือนจาก BDSup2Sub++ เช่นเวลาจบไม่เกินเวลาเริ่ม แก้ให้แล้ว
    pub warnings: Vec<String>,
}
