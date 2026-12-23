use super::*;

fn set(json: &str) -> ColorAdjust {
    serde_json::from_str(json).unwrap()
}

const TV: Tone = Tone {
    pix: "yuv420p",
    bits: 8,
    full: false,
};

#[test]
fn untouched_colours_add_nothing() {
    assert!(adjust(&set("{}"), " ", TV).is_empty());
    let odd = ColorAdjust {
        brightness: f64::NAN,
        temperature: f64::INFINITY,
        ..ColorAdjust::default()
    };
    assert!(adjust(&odd, "", TV).is_empty(), "ค่าเพี้ยนนับเป็นไม่แตะ");
}

/// ค่าคงที่ของภาพแต่ละแบบ ทีวีกับช่วงเต็ม 8 กับ 10 บิต
#[test]
fn levels_follow_the_depth_and_range() {
    let c = set(r#"{ "saturation": 50, "brightness": 20 }"#);
    let of = |tone| adjust(&c, "", tone).remove(0);
    let eight = of(TV);
    assert!(
        eight.contains("(val-16)/219") && eight.contains("u=(val-128)*1.5+128"),
        "{eight}"
    );
    let ten = of(Tone { bits: 10, ..TV });
    assert!(
        ten.contains("(val-64)/876") && ten.contains("u=(val-512)*1.5+512"),
        "{ten}"
    );
    let full = of(Tone { full: true, ..TV });
    assert!(full.contains("(val-0)/255"), "{full}");
}

/// อุณหภูมิ เกรด และ LUT ไปกลับ RGB รอบเดียว
#[test]
fn rgb_work_shares_one_round_trip() {
    let c = set(r#"{ "temperature": 100, "shadows": [10, 0, -20], "highs": [0, 200, 0] }"#);
    let steps = adjust(&c, "D:\\a.cube", TV);
    assert_eq!(steps.len(), 5, "{steps:?}");
    assert!(steps[0].contains("gbrp16le") && steps[4].ends_with("format=yuv420p"));
    assert_eq!(steps[1], "colortemperature=3500:pl=1");
    assert!(
        steps[2].starts_with("lutrgb=r=val+65535*((0.025)*(1-val/65535)"),
        "{}",
        steps[2]
    );
    assert!(
        steps[2].contains(":g=val+65535*((0.25)*val/65535*val/65535)"),
        "เกินร้อยใช้ร้อย {}",
        steps[2]
    );
    assert!(steps[2].contains(":b=val+65535*((-0.05)*"), "{}", steps[2]);
}
