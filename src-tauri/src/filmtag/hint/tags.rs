//! แท็กของ JoyTag ที่ใช้ กับสูตรรวมเป็นท่าหลักสี่ท่าและใช้ปาก (ยกจากสูตร base ของ v6.mjs)
//! ไม่เสนอ Lotus Scissors และแบบย่อย โมเดลแยกไม่ออก (แผนใหญ่ข้อ 1.62)
use super::vote::Scores;
use crate::filmtag::book::Kind;

/// ลำดับนี้คือลำดับช่องที่เก็บในไฟล์ เติมได้เฉพาะท้ายสุด · สี่ตัวท้ายเก็บไว้ก่อน ยังไม่ได้ใช้เสนอ
pub const NAMES: [&str; 16] = [
    "missionary",
    "cowgirl_position",
    "girl_on_top",
    "straddling",
    "reverse_cowgirl_position",
    "doggystyle",
    "sex_from_behind",
    "fellatio",
    "oral",
    "nude",
    "completely_nude",
    "bottomless",
    "handjob",
    "fingering",
    "sex_toy",
    "vibrator",
];

/// คะแนนหนึ่งภาพ หน่วยหนึ่งในพัน
pub type Shot = [u16; NAMES.len()];

/// คะแนนต่ำกว่านี้นับเป็นศูนย์ ค่าโหวตจูนมาจากคะแนนที่ตัดแบบนี้
const SEEN: f32 = 0.1;

pub const GROUPS: usize = 5;
/// ชื่อเดียวกับ lib/scene/adultTags.json
pub const LABELS: [(Kind, &str); GROUPS] = [
    (Kind::Pose, "Missionary"),
    (Kind::Pose, "Cowgirl"),
    (Kind::Pose, "Reverse Cowgirl"),
    (Kind::Pose, "Doggy Style"),
    (Kind::Act, "Blowjob"),
];

/// ผลดิบของโมเดลเป็นคะแนนหนึ่งในพัน
pub fn score(raw: f32) -> u16 {
    let chance = 1.0 / (1.0 + (-raw).exp());
    if chance >= SEEN {
        (chance * 1000.0).round() as u16
    } else {
        0
    }
}

/// คะแนนของทุกกลุ่มในภาพนี้ · ท่าที่อยู่ข้างบนหรือข้างหลังแบบกว้าง ๆ นับแค่แปดในสิบ
pub fn groups(shot: &Shot) -> Scores<GROUPS> {
    let [
        missionary,
        cowgirl,
        on_top,
        straddling,
        reverse,
        doggy,
        behind,
        fellatio,
        oral,
        ..,
    ] = shot.map(|score| f64::from(score) / 1000.0);
    [
        missionary,
        cowgirl.max(0.8 * on_top.max(straddling)),
        reverse,
        doggy.max(0.8 * behind),
        fellatio.max(oral),
    ]
}

/// เห็นว่าเปลือยแค่ไหน รวมภาพที่ไม่ใส่เฉพาะท่อนล่าง (รายงานข้อ 8.2)
pub fn bare(shot: &Shot) -> Scores<1> {
    let [.., nude, all, below, _, _, _, _] = shot.map(|score| f64::from(score) / 1000.0);
    [nude.max(all).max(below)]
}
