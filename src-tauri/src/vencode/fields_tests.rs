use super::*;
use crate::vencode::codecs;

/// ไฟล์อ่านไม่ได้ ทุกช่องจะขึ้นว่าไม่มีค่าชื่อนี้
#[test]
fn every_sheet_is_readable() {
    for (sheet, least) in SHEETS.iter().zip([
        140, 215, 125, 200, 40, 300, 70, 70, 60, 60, 60, 60, 80, 80, 50,
    ]) {
        let fields = of(sheet.id).unwrap_or_else(|| panic!("{} อ่านไม่ได้", sheet.id));
        assert!(codecs::find(sheet.id).is_some(), "{}", sheet.id);
        assert!(
            fields.fields.len() > least,
            "{} {}",
            sheet.id,
            fields.fields.len()
        );
    }
    assert!(of("vp9").is_none());
}

fn field(encoder: &str, name: &str) -> &'static Field {
    of(encoder).unwrap().get(name).unwrap()
}

#[test]
fn other_names_lead_to_the_main_field() {
    assert_eq!(field("vvenc", "BIO").name, "BDOF");
    assert_eq!(field("hevc_amf", "preset").name, "quality");
    let x264 = of("x264").unwrap();
    assert_eq!(x264.bound("rate.maxKbps").unwrap().name, "vbv-maxrate");
    assert_eq!(x264.embedded["rc_lookahead"], "rc-lookahead");
}

#[test]
fn bad_values_say_what_is_accepted() {
    let bad = |encoder: &str, name: &str, value: &str| field(encoder, name).bad(value);
    for (encoder, name, value) in [
        ("x264", "bframes", "16"),
        ("x264", "keyint", "infinite"),
        ("x264", "deblock", "false"),
        ("x264", "deblock", "-1:-1"),
        ("x264", "partitions", "p8x8,b8x8"),
        ("rav1e", "low-latency", "true"),
        ("svt-av1", "keyint", "-1"),
        ("svt-av1", "force-key-frames", "0,61.5"),
        ("svt-av1", "force-key-frames", "3s, 7.25s"),
    ] {
        assert_eq!(bad(encoder, name, value), None, "{encoder} {name} {value}");
    }
    for (name, value, why) in [
        ("bframes", "17", "รับตั้งแต่ 0 ถึง 16"),
        ("bframes", "2.5", "ใส่ได้เฉพาะเลขจำนวนเต็ม"),
        ("bframes", "สาม", "ใส่ได้เฉพาะตัวเลข"),
        ("bframes", "NaN", "ใส่ได้เฉพาะตัวเลข"),
        ("bframes", "", "ยังไม่ได้ใส่ค่า"),
        ("min-keyint", "0", "รับตั้งแต่ 1 ขึ้นไป"),
        ("cabac", "2", "เลือกได้แค่เปิดกับปิด"),
        ("me", "fast", "ไม่มีตัวเลือก fast"),
        ("partitions", "p8x8,x", "ไม่มีตัวเลือก x"),
        ("deblock", "1", "ต้องใส่ 2 ค่า"),
        ("deblock", "1:9", "beta รับตั้งแต่ -6 ถึง 6"),
        ("cqm4", "16,16", "ต้องใส่ครบ 16 ช่อง"),
    ] {
        assert_eq!(
            bad("x264", name, value).as_deref(),
            Some(why),
            "{name} {value}"
        );
    }
    for wrong in [
        "expr:gte(t,n_forced*5)",
        "มั่ว",
        "1,,2",
        "-3",
        "100f",
        "1.",
        "NaN",
    ] {
        let why = bad("svt-av1", "force-key-frames", wrong);
        assert!(why.is_some_and(|w| w.contains("วินาที")), "{wrong}");
    }
    assert_eq!(typed_times("3s, 7.25").collect::<Vec<_>>(), ["3", "7.25"]);
    let cells = |one: &str| vec![one; 16].join(",");
    assert_eq!(bad("x264", "cqm4", &cells("16")), None);
    assert!(bad("x264", "cqm4", &cells("256")).is_some());
}

/// ค่าแม่กับช่องที่จำกัดกันต้องมีอยู่จริง และไล่ขึ้นไปแล้วจบ ไม่วนกลับ
#[test]
fn parents_and_limits_point_at_real_fields() {
    let mut parents = 0;
    for sheet in &SHEETS {
        let fields = of(sheet.id).unwrap();
        for f in &fields.fields {
            let mut at = f;
            for step in 0.. {
                let Some(p) = &at.parent else { break };
                assert!(step < 5, "{} {} วนกลับ", sheet.id, f.name);
                at = fields
                    .exact(&p.name)
                    .unwrap_or_else(|| panic!("{} {}", sheet.id, p.name));
                parents += 1;
            }
            if let Some(limit) = &f.limit {
                assert!(
                    fields.exact(&limit.name).is_some(),
                    "{} {}",
                    sheet.id,
                    f.name
                );
            }
        }
    }
    assert!(parents > 150, "{parents}");
}

/// ชั้นหลังทับชั้นก่อน เหมือนที่หน้าจอโชว์
#[test]
fn usual_values_follow_speed_and_tune() {
    let x264 = of("x264").unwrap();
    let get = |speed, tune, name: &str| x264.values(speed, tune).get(name).cloned();
    assert_eq!(get("", "", "ref").as_deref(), Some("3"));
    assert_eq!(get("slow", "", "ref").as_deref(), Some("5"));
    assert_eq!(get("slow", "film", "deblock").as_deref(), Some("-1:-1"));
}
