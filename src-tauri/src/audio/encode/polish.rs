//! ตัวกรองแต่งเสียง ลดเสียงแตก ลดซ่า ดันเสียงพูด บีบช่วงดังเบา (แผน encode ชั้น 5.5 · BUGS ข้อ 1175 · รายงานข้อ 7.6.3)
//! ใช้ร่วมกันทั้งหน้าเสียงและซับ หน้าแปลงเสียง และหน้า encode · ปิดทุกตัวเป็นค่าตั้งต้น เพราะทุกตัวเปลี่ยนเสียงที่ผู้มิกซ์ตั้งใจ
//! ลำดับตายตัว ซ่อมก่อนแต่ง · ลดซ่าหลังดันเสียง เสียงซ่าจะถูกดันขึ้นไปด้วย · ความดังมาตรฐานวัดหลังแต่งเสร็จ (filters.rs)
use serde::{Deserialize, Serialize};

/// ระดับ 0 คือปิด 1 เบา 2 กลาง 3 แรง
#[derive(Serialize, Deserialize, Clone, Copy, Debug, Default, PartialEq, Eq)]
#[serde(rename_all = "camelCase", default)]
pub struct Polish {
    /// ซ่อมยอดคลื่นที่ถูกตัดจนแตก
    pub declip: bool,
    pub denoise: u8,
    pub voice: u8,
    pub squeeze: u8,
}

/// ช่วงคิดปกติ 55 มิลลิวินาทีช้ามากกับเสียงที่แตกหนัก สามวินาทีเกินนาทีครึ่ง ช่วง 10 ใช้สองวินาที ได้ยอดคลื่นคืนใกล้กัน
/// ยอดที่ซ่อมคืนสูงกว่าเพดานของไฟล์ ไม่ลดลงก่อนจะแตกซ้ำตอนเขียน
const REPAIR: &str = "adeclip=w=10:o=50:a=2,volume=-6dB";

/// ค่าของแต่ละระดับ เลขที่เกินใช้ระดับแรงสุด
fn at<T: Copy>(level: u8, steps: [T; 3]) -> Option<T> {
    let n = usize::from(level).checked_sub(1)?;
    steps.get(n.min(2)).copied()
}

impl Polish {
    pub fn is_off(self) -> bool {
        self == Self::default()
    }

    pub(super) fn filters(self) -> Vec<String> {
        let denoise = at(self.denoise, [6, 12, 20]);
        let voice = at(self.voice, [2, 4, 8]);
        let squeeze = at(self.squeeze, [("-18", "2"), ("-22", "3"), ("-26", "4")]);
        [
            self.declip.then(|| REPAIR.to_string()),
            // tn ตามเสียงซ่าที่เปลี่ยนไประหว่างเรื่อง ไม่ยึดค่าจากต้นเรื่อง
            denoise.map(|nr| format!("afftdn=nr={nr}:nf=-50:tn=1")),
            // l=1 ทุกช่องขยับเท่ากัน ตำแหน่งของเสียงซ้ายขวาไม่แกว่ง
            voice.map(|e| format!("speechnorm=e={e}:r=0.0001:l=1")),
            squeeze.map(|(th, ratio)| {
                format!(
                    "acompressor=threshold={th}dB:ratio={ratio}:attack=20:release=250:link=maximum"
                )
            }),
        ]
        .into_iter()
        .flatten()
        .collect()
    }
}

#[cfg(test)]
#[path = "polish_tests.rs"]
mod tests;
