//! วัดตัวแกะรหัสด้วยชุดเทส 653 ชื่อไฟล์ของ JavSP (BUGS ข้อ 584.129 พี่กัน "เอาด้วย" · ที่มาและสัญญาอนุญาตอยู่ test-data/javsp/README.md)
//! เทียบแบบไม่สนตัวพิมพ์ FC2 กับ FC2-PPV นับเป็นรหัสเดียวกัน · จำนวนที่แกะถูกห้ามลดจาก FLOOR (แก้ตัวแกะแล้วได้มากขึ้น เลื่อน FLOOR ขึ้น)
//! รันดูรายชื่อที่แกะผิด cargo test --lib javsp_avid -- --nocapture

use super::parse_code;

const DATA: &str = include_str!("../../../test-data/javsp/testdata_avid.txt");
const FLOOR: usize = 569; // วัด 29 ธ.ค. 2569 แกะถูก 569 จาก 653 (87.1%) เดิม 547

/// ธรรมเนียมการเขียนที่ต่างกันไม่นับเป็นผิด · FC2-PPV กับ FC2 · เลขศูนย์นำหน้าของเลขเรื่อง (MCBD-006 กับ MCBD-06)
/// · เลขค่ายนำหน้ารหัสสมัครเล่น (229SCUTE-1014 กับ SCUTE-1014 เราเก็บเลขค่ายไว้ตั้งใจ ค้น MGStage ได้ตรง)
fn norm(s: &str) -> String {
    let u = s
        .trim()
        .to_ascii_uppercase()
        .replace("FC2-PPV-", "FC2-")
        .replace("FC2PPV-", "FC2-");
    match u.rsplit_once('-') {
        Some((pre, num)) => {
            // ตัดเลขค่ายเฉพาะส่วนหน้าที่มีตัวอักษร รหัสตัวเลขล้วน 010120-001 คงเลขไว้ · เดิมตัดทิ้งหมด ทุกรหัสตัวเลขล้วนได้ -1 เท่ากัน นับถูกเกินจริง
            // เลขเรื่องเป็นศูนย์ล้วนเหลือ 0 (Gemini ชุดแรก BUGS ข้อ 588.2)
            let pre = if pre.chars().any(|c| c.is_ascii_alphabetic()) {
                pre.trim_start_matches(|c: char| c.is_ascii_digit())
            } else {
                pre
            };
            let num = match num.trim_start_matches('0') {
                "" => "0",
                n => n,
            };
            format!("{pre}-{num}")
        }
        None => u,
    }
}

#[test]
fn javsp_avid_accuracy_never_drops() {
    let (mut ok, mut total) = (0usize, 0usize);
    let mut miss: Vec<String> = vec![];
    for line in DATA.lines() {
        let Some((name, want)) = line.split_once('\t') else {
            continue;
        };
        if want.trim().is_empty() {
            continue;
        }
        total += 1;
        let got = parse_code(name).code;
        if norm(&got) == norm(want) {
            ok += 1;
        } else {
            miss.push(format!("{want} ← {got:?} ← {name}"));
        }
    }
    println!("JavSP แกะถูก {ok} จาก {total}");
    for m in &miss {
        println!("  {m}");
    }
    assert!(total >= 600, "อ่านชุดเทสได้แค่ {total} บรรทัด");
    assert!(ok >= FLOOR, "แกะถูก {ok} น้อยกว่าที่เคยได้ {FLOOR}");
}

/// ตัวเทียบผลไม่ยุบรหัสตัวเลขล้วนต่างเรื่องให้เท่ากัน (Gemini ชุดแรก BUGS ข้อ 588.2)
#[test]
fn norm_keeps_numeric_codes_apart() {
    assert_ne!(norm("010120-001"), norm("999999-001"));
    assert_eq!(norm("229SCUTE-1014"), norm("SCUTE-1014"));
    assert_eq!(norm("MCBD-006"), norm("MCBD-06"));
    assert_eq!(norm("ABC-000"), "ABC-0");
}
