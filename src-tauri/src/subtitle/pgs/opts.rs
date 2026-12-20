//! ค่าที่หน้าจอส่งมาสร้าง PGS กับผลที่ส่งกลับ (แบ่งจาก mod.rs BUGS ข้อ 850)

use super::*;

#[derive(Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase")]
pub struct PgsReq {
    pub target: String,
    /// ขนาดภาพของ PGS เท่าภาพหนัง
    pub w: u32,
    pub h: u32,
    /// อัตราเฟรมของหนัง ใช้ทั้งรหัสอัตราเฟรมในไฟล์และระยะห่างของภาพตอนวาดเอฟเฟกต์เคลื่อนไหว
    pub fps_num: u32,
    pub fps_den: u32,
    /// หนังที่ซับนี้มาจาก ใช้ฟอนต์ที่ฝังในหนัง
    pub movie: Option<String>,
    /// ตัวสร้าง PGS · shelf ตัวในโปรแกรม (ค่าตั้งต้น) · super ส่งภาพที่วาดแล้วให้ SUPer ทำไฟล์แบบมาตรฐาน Blu-ray
    #[serde(default)]
    pub engine: String,
    #[serde(default)]
    pub opts: PgsOpts,
    /// หน้าตาซับของ SRT VTT ที่ไม่มีสไตล์ · ซับ ASS ไม่ใช้
    #[serde(default)]
    pub style: Option<SrtStyle>,
}

/// ส่วนปรับแต่ง PGS ในหน้าต่างส่งออก (พี่กันสั่ง 14 พ.ย. 2569 "ขอส่วนปรับแต่ง PGS ให้ละเอียด เหมือนโปรแกรมที่เป็นตัวอย่าง") · ค่าตั้งต้นแคลร์ตั้ง
/// ตัวเลือกของ SUPer ยกชื่อกับช่วงค่าจาก SUPer_CLI --help รุ่น 0.3.0
#[derive(Deserialize, Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase", default)]
pub struct PgsOpts {
    /// สีต่อภาพไม่เกิน 2 ถึง 255 (สีที่ 0 เป็นโปร่งใส)
    pub colors: u16,
    /// ตารางสี YCbCr ของจานสี · auto ภาพสูงเกิน 576 ใช้ BT.709 แบบที่ตัวเล่นเดา · 709 · 601
    pub matrix: String,
    /// ทำสีตามบรรทัด YCbCr Matrix ของซับแบบตัวเล่น (mpv ค่าตั้งต้น vsfilter-color-compat=basic)
    /// ซับ TV.601 หรือไม่มีบรรทัดนี้ บนภาพ BT.709 สีเลื่อนนิดหน่อยแบบที่เห็นตอนเล่นใน mpv · ปิดแล้วได้สีตามสไตล์ตรงตัว
    pub vsfilter: bool,
    /// เพิ่มความสดของสี 0 ถึง 100 (%) ดันสีออกจากเทาตามความสว่างเดิม
    pub vivid: u8,
    /// กระจายจุดสี (Floyd–Steinberg) ตอนสีเกินจำนวนที่ตั้ง ขอบไล่โทนเป็นขั้นน้อยลง
    pub dither: bool,
    /// กรอบบนจอพร้อมกันไม่เกิน 1 หรือ 2 (มาตรฐาน Blu-ray ให้สองกรอบ)
    pub windows: u8,
    /// SUPer ระดับบีบอัด 0 ถึง 100 (ค่าตั้งต้นของ SUPer 80)
    pub compression: u8,
    /// SUPer ตัวลดสี 0 QtzrUTC 1 Pillow 2 HexTree 3 libimagequant (ค่าตั้งต้นของ SUPer 3)
    pub quantizer: u8,
    /// SUPer การจัดกรอบ 0 ปลอดภัย 1 ปกติ 2 เต็มที่ (config.ini ของ SUPer ตั้ง 2)
    pub layout: u8,
    /// SUPer วาดซ้ำทุกกี่วินาที ให้กรอไปกลางเรื่องแล้วซับขึ้นเร็ว · 0 ไม่วาดซ้ำ
    pub redraw: f64,
    /// SUPer ตรวจว่าบิตเรตไม่เกินกี่ kbps · 0 ไม่ตรวจ
    pub max_kbps: u32,
    /// SUPer -n ยอมวาดใหม่ทีละกรอบ ลดภาพที่ตกหล่นตอนเอฟเฟกต์ซับซ้อน (README ของ SUPer)
    pub allow_normal: bool,
    /// SUPer -d เตรียมการเปลี่ยนสีล่วงหน้า ลดภาพที่ตกหล่น
    pub ahead: bool,
}

impl Default for PgsOpts {
    fn default() -> Self {
        Self {
            colors: 255,
            matrix: "auto".into(),
            vsfilter: true,
            vivid: 0,
            dither: false,
            windows: 2,
            compression: 80,
            quantizer: 3,
            layout: 2,
            redraw: 0.0,
            max_kbps: 0,
            allow_normal: true,
            ahead: true,
        }
    }
}

/// หน้าตาซับ SRT ตอนทำเป็นภาพ (พี่กันสั่ง 14 พ.ย. 2569 "ขอตัวปรับสี ปรับขอบ ความหนาด้วย ถ้าแปลงจาก srt ธรรมดา")
/// ขนาด ขอบ เงา ระยะ คิดที่ภาพสูง 1080 แล้ว libass ย่อขยายตามขนาดจริง (ScaledBorderAndShadow) · ค่าตั้งต้นแคลร์ตั้ง
#[derive(Deserialize, Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase", default)]
pub struct SrtStyle {
    pub font: String,
    pub size: f64,
    pub bold: bool,
    pub italic: bool,
    /// สี #RRGGBB
    pub color: String,
    pub outline_color: String,
    /// ความหนาขอบ
    pub outline: f64,
    /// ระยะเงา
    pub shadow: f64,
    pub shadow_color: String,
    /// ความทึบของเงา 0 ถึง 100 (%)
    pub shadow_opacity: u8,
    /// ระยะจากขอบล่าง
    pub margin_v: f64,
    /// ตำแหน่งบนจอแบบแป้นตัวเลข 1 ถึง 9 (2 กลางล่าง) ใช้ทั้งสามตัวสร้าง
    pub align: u8,
    /// ระยะจากขอบซ้ายขวา ใช้ทั้งสามตัวสร้าง
    pub margin_h: f64,
    // ตัวเลือกที่มีเฉพาะ Subtitle Edit (SeConv) · พี่กันสั่ง 15 พ.ย. 2569 "ก็เอามา ให้ครบเลย"
    /// ระยะเพิ่มระหว่างบรรทัด เป็นเปอร์เซ็นต์ของความสูงบรรทัด
    pub line_spacing: f64,
    /// จัดข้อความหลายบรรทัด left center right from-alignment
    pub content_align: String,
    /// กล่องพื้นหลัง none one-box box-per-line
    pub box_type: String,
    pub box_color: String,
    /// ความทึบของกล่อง 0 ถึง 100 (%)
    pub box_opacity: u8,
    pub box_padding: f64,
    pub box_radius: f64,
}

impl Default for SrtStyle {
    fn default() -> Self {
        Self {
            font: "Tahoma".into(),
            size: 64.0,
            bold: false,
            italic: false,
            color: "#FFFFFF".into(),
            outline_color: "#000000".into(),
            outline: 3.0,
            shadow: 1.5,
            shadow_color: "#000000".into(),
            shadow_opacity: 50,
            margin_v: 50.0,
            align: 2,
            margin_h: 60.0,
            line_spacing: 0.0,
            content_align: "center".into(),
            box_type: "none".into(),
            box_color: "#000000".into(),
            box_opacity: 70,
            box_padding: 5.0,
            box_radius: 0.0,
        }
    }
}

#[derive(Serialize, Debug, Default)]
#[serde(rename_all = "camelCase")]
pub struct PgsOut {
    pub(super) path: String,
    /// จำนวนภาพที่เขียน (ชุดแสดงซับ)
    pub images: usize,
    /// ภาพที่มีสีเกิน 255 สีจึงลดสี
    pub reduced: usize,
    /// ภาพที่ซับอยู่เกินสองที่จึงรวมกรอบ
    pub merged: usize,
    /// สีมากที่สุดในหนึ่งภาพก่อนลด
    pub max_colors: usize,
    pub bytes: u64,
    /// ชุดที่เปลี่ยนแค่จานสี ไม่ส่งภาพซ้ำ (ภาพเฟด สีเปลี่ยนทั้งก้อน · BUGS ข้อ 126)
    pub pal_updates: usize,
    /// ชุดที่ใช้กรอบเดิมของ epoch ไม่ต้องล้างจอใหม่ (จุดเริ่มอ่าน)
    pub reused: usize,
    /// ชุดที่ยังถอดไม่ทันหลังแก้แล้ว ตามแบบจำลองตัวถอดของเครื่องเล่น Blu-ray · ตัวเล่นบนคอมไม่มีปัญหา
    pub late: usize,
    /// ชุดที่ทิ้งเพราะขึ้นจอสั้นกว่าเวลาที่ชุดถัดไปต้องใช้ถอด ให้เครื่องเล่น Blu-ray ถอดทัน (timing.rs · BUGS ข้อ 168)
    pub dropped: usize,
}
