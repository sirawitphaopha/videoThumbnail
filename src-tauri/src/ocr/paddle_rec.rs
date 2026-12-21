//! ตัวอ่านบรรทัดของ PaddleOCR (rec) พจนานุกรมตัวอักษร และถอดผลแบบ CTC
//! แยกจาก paddle.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R2 (BUGS ข้อ 977.2) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด
use super::*;

/// พจนานุกรมตัวอักษรจาก inference.yml · บรรทัดใต้ character_dict ที่ขึ้นต้นด้วย "- " · ค่าในเครื่องหมายคำพูดเดี่ยวหรือคู่ถอดแบบ YAML
pub fn read_dict(yml: &str) -> Vec<String> {
    let lines: Vec<&str> = yml.lines().collect();
    let Some(i) = lines.iter().position(|l| l.trim() == "character_dict:") else {
        return vec![];
    };
    let mut out = vec![];
    for l in &lines[i + 1..] {
        let t = l.trim_start();
        let Some(v) = t.strip_prefix("- ").or_else(|| (t == "-").then_some("")) else {
            break;
        };
        let v = if v.len() >= 2 && v.starts_with('\'') && v.ends_with('\'') {
            v[1..v.len() - 1].replace("''", "'")
        } else if v.len() >= 2 && v.starts_with('"') && v.ends_with('"') {
            unescape(&v[1..v.len() - 1])
        } else {
            v.to_string()
        };
        out.push(v);
    }
    out
}

/// ถอดตัวหนีแบบ YAML ในเครื่องหมายคำพูดคู่ (\\ \" \n \t \uXXXX \UXXXXXXXX \xXX)
fn unescape(s: &str) -> String {
    let mut out = String::new();
    let mut it = s.chars().peekable();
    while let Some(c) = it.next() {
        if c != '\\' {
            out.push(c);
            continue;
        }
        let hex = |it: &mut std::iter::Peekable<std::str::Chars>, n: usize| -> Option<char> {
            let h: String = (0..n).filter_map(|_| it.next()).collect();
            u32::from_str_radix(&h, 16).ok().and_then(char::from_u32)
        };
        match it.next() {
            Some('n') => out.push('\n'),
            Some('t') => out.push('\t'),
            Some('0') => out.push('\0'),
            Some('x') => {
                if let Some(c) = hex(&mut it, 2) {
                    out.push(c)
                }
            }
            Some('u') => {
                if let Some(c) = hex(&mut it, 4) {
                    out.push(c)
                }
            }
            Some('U') => {
                if let Some(c) = hex(&mut it, 8) {
                    out.push(c)
                }
            }
            Some(o) => out.push(o),
            None => {}
        }
    }
    out
}

/// โมเดลอ่านหนึ่งตัว
pub struct Rec {
    session: Mutex<Session>,
    /// ตัวที่ 0 คือช่องว่างของ CTC · ตัวท้ายคือเว้นวรรค
    chars: Vec<String>,
    pub name: String,
}

/// ผลอ่านหนึ่งบรรทัด
#[derive(Debug, Clone, PartialEq, serde::Serialize)]
pub struct LineText {
    pub text: String,
    /// 0–1
    pub conf: f32,
}

impl Rec {
    pub fn load(ocr: &Path, model: &Path) -> Result<Rec, String> {
        ensure_env(ocr)?;
        let yml = std::fs::read_to_string(model.join("inference.yml"))
            .map_err(|_| format!("ไม่มีไฟล์ตั้งค่าของโมเดล {} ลองติดตั้งโปรแกรมใหม่", model.display()))?;
        let dict = read_dict(&yml);
        if dict.is_empty() {
            return Err("อ่านพจนานุกรมตัวอักษรของโมเดลไม่ได้".into());
        }
        let mut chars = Vec::with_capacity(dict.len() + 2);
        chars.push(String::new());
        chars.extend(dict);
        chars.push(" ".into());
        Ok(Rec {
            session: Mutex::new(open_session(model)?),
            chars,
            name: model
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_default(),
        })
    }

    /// อ่านภาพหนึ่งบรรทัด (RGBA จากซับ) · ภาพเปล่าคืนข้อความว่างความมั่นใจ 0
    pub fn line(&self, img: &RgbaImage) -> Result<LineText, String> {
        if img.width() == 0 || img.height() == 0 {
            return Ok(LineText {
                text: String::new(),
                conf: 0.0,
            });
        }
        // ตัดเหลือส่วนที่มีหมึกก่อน · บรรทัดสั้นที่ได้ภาพกว้างเท่าบรรทัดยาว พื้นดำว่างสองข้าง โมเดลไทยอ่านเป็นขีด "-----" (เจอตอนเทส 16 พ.ย. 2569)
        // เกณฑ์ alpha 40 เท่าตัวแบ่งบรรทัด · จุดจางของบรรทัดอื่นที่ตัวแบ่งไม่ลบ ไม่ยืดกรอบจนเหลือพื้นดำข้างเดียว (ผู้ช่วยตรวจทาน T11)
        let Some((x, y, w, h)) = crate::ocr::ocrprep::ink_bounds(img, 40)
            .or_else(|| crate::ocr::ocrprep::ink_bounds(img, 0))
        else {
            return Ok(LineText {
                text: String::new(),
                conf: 0.0,
            });
        };
        let ink = image::imageops::crop_imm(img, x, y, w, h).to_image();
        let rgb = crate::ocr::ocrprep::on_black(&ink, 8);
        self.line_rgb(&rgb)
    }

    /// อ่านภาพหนึ่งบรรทัดที่วางบนพื้นแล้ว · ย่อขยายสูง 48 กว้างตามสัดส่วนอย่างน้อย 16 · BGR · (ค่า/255 − 0.5)/0.5
    pub fn line_rgb(&self, rgb: &image::RgbImage) -> Result<LineText, String> {
        let (w, h) = rgb.dimensions();
        let nw = ((w as f64 * 48.0 / h as f64).round() as u32).max(16);
        let im = image::imageops::resize(rgb, nw, 48, image::imageops::FilterType::Triangle);
        let plane = (48 * nw) as usize;
        let mut data = vec![0f32; 3 * plane];
        for (x, y, p) in im.enumerate_pixels() {
            let i = (y * nw + x) as usize;
            // BGR ตามที่โมเดลของ PaddleOCR อ่านภาพด้วย OpenCV
            for (c, v) in [p[2], p[1], p[0]].into_iter().enumerate() {
                data[c * plane + i] = (v as f32 / 255.0 - 0.5) / 0.5;
            }
        }
        let input =
            Tensor::from_array(([1usize, 3, 48, nw as usize], data)).map_err(|e| e.to_string())?;
        let mut s = self.session.lock_or_recover();
        let out = s
            .run(ort::inputs![input])
            .map_err(|e| format!("PaddleOCR อ่านภาพไม่สำเร็จ ({e})"))?;
        let (shape, probs) = out[0]
            .try_extract_tensor::<f32>()
            .map_err(|e| e.to_string())?;
        let (t, c) = (shape[1] as usize, shape[2] as usize);
        Ok(ctc_decode(probs, t, c, &self.chars))
    }
}

/// ถอดผลแบบ CTC · ทีละช่วงเวลาเลือกตัวที่ค่าสูงสุด ตัดตัวที่ซ้ำกับช่วงก่อนและช่องว่าง (ตัวที่ 0)
/// ความมั่นใจ = ค่าเฉลี่ยของค่าสูงสุดในช่วงที่เลือกตัว · ตาม CTCLabelDecode ของ PaddleOCR
pub fn ctc_decode(probs: &[f32], t: usize, c: usize, chars: &[String]) -> LineText {
    let mut text = String::new();
    let (mut sum, mut n) = (0f32, 0usize);
    let mut prev = 0usize;
    for k in 0..t {
        let row = &probs[k * c..(k + 1) * c];
        let (best, p) =
            row.iter().enumerate().fold(
                (0usize, f32::MIN),
                |a, (i, v)| if *v > a.1 { (i, *v) } else { a },
            );
        if best != 0 && best != prev && best < chars.len() {
            text.push_str(&chars[best]);
            sum += p;
            n += 1;
        }
        prev = best;
    }
    LineText {
        text: text.trim().to_string(),
        conf: if n > 0 { sum / n as f32 } else { 0.0 },
    }
}
