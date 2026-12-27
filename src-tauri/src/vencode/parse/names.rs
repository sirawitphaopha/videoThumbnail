//! ชื่อค่าที่คนเขียนได้หลายแบบ หาช่องที่ตรงกัน แล้วแปลงค่าให้เป็นแบบที่ช่องรับ (BUGS ข้อ 1075)
//! no-sao คือปิด sao · subq ของ ffmpeg คือ subme · deblock=-1 คือ -1:-1
use super::super::codecs::Codec;
use super::super::fields::{Field, Fields, Kind, same_word};
use super::super::params;

/// ช่องที่ตรงกับชื่อ กับค่าที่แปลงแล้ว
pub struct Hit {
    pub field: &'static Field,
    pub value: String,
}

/// ชื่อย่อกับชื่อเก่าที่ตัวเข้ารหัสเองก็รับ · ชื่อของ ffmpeg ที่ไม่ตรงกับของตัวเข้ารหัส
/// ชื่อเดียวชี้ได้หลายช่อง ใช้ช่องแรกที่ตัวเข้ารหัสนั้นมี
const ALIASES: &[(&str, &[&str])] = &[
    ("frameref", &["ref"]),
    ("refs", &["ref"]),
    ("filter", &["deblock"]),
    ("subq", &["subme"]),
    ("me-range", &["merange"]),
    ("motion-est", &["me"]),
    ("direct-pred", &["direct"]),
    ("weight-b", &["weightb"]),
    ("analyse", &["partitions"]),
    ("level", &["level-idc"]),
    ("rdoq", &["rdoq-level"]),
    ("g", &["keyint"]),
    ("keyint-min", &["min-keyint"]),
    ("bf", &["bframes"]),
    ("b-strategy", &["b-adapt"]),
    ("sc-threshold", &["scenecut"]),
    ("qmin", &["qpmin", "min-qp"]),
    ("qmax", &["qpmax", "max-qp"]),
    ("qdiff", &["qpstep"]),
    ("pools", &["numa-pools"]),
    ("max-cll", &["cll"]),
    ("master-display", &["mastering-display"]),
];

/// ช่องของชื่อนี้ ไม่คิดเรื่อง no- · เลือกตามตัวก่อนชื่ออื่นเสมอ
fn find(codec: &Codec, fields: &'static Fields, name: &str) -> Option<&'static Field> {
    let dashed = name.replace('_', "-");
    if let Some(f) = fields.get(name).or_else(|| fields.get(&dashed)) {
        return Some(f);
    }
    if let Some(f) = params::name_of_key(codec, name).and_then(|n| fields.get(n)) {
        return Some(f);
    }
    if let Some(f) = fields.get(&name.replace('-', "_")) {
        return Some(f);
    }
    let (_, ways) = ALIASES.iter().find(|(alias, _)| *alias == dashed)?;
    ways.iter().find_map(|n| fields.get(n))
}

/// value ไม่มีคือเขียนชื่อเปล่า แปลว่าเปิด
pub fn resolve(
    codec: &Codec,
    fields: &'static Fields,
    name: &str,
    value: Option<&str>,
) -> Option<Hit> {
    if let Some(field) = find(codec, fields, name) {
        let value = value.map_or_else(|| on_value(field), |v| tidy(field, v));
        return Some(Hit { field, value });
    }
    if name == "nf" {
        return resolve(codec, fields, "no-deblock", value);
    }
    let positive = name
        .strip_prefix("no-")
        .or_else(|| name.strip_prefix("no_"))?;
    let field = find(codec, fields, positive)?;
    let still_on = value.is_some_and(|v| truth(v) == Some(false));
    let value = if still_on {
        on_value(field)
    } else {
        off_value(field)
    };
    Some(Hit { field, value })
}

fn on_value(field: &Field) -> String {
    match field.kind {
        Kind::Switch => field.on.clone(),
        Kind::Choice | Kind::Number => tidy(field, "1"),
        _ => String::new(),
    }
}

/// ค่าที่แปลว่าปิดของช่องที่ไม่ใช่สวิตช์ เช่น no-scenecut คือ 0 · no-deblock คือ false
fn off_value(field: &Field) -> String {
    if field.kind == Kind::Switch {
        return field.off.clone();
    }
    ["false", "0", "none", "disabled"]
        .into_iter()
        .find(|v| field.bad(v).is_none())
        .unwrap_or("0")
        .into()
}

fn truth(value: &str) -> Option<bool> {
    match value.trim().to_lowercase().as_str() {
        "1" | "true" | "yes" | "on" => Some(true),
        "0" | "false" | "no" | "off" => Some(false),
        _ => None,
    }
}

/// ค่าแบบที่ช่องรับ · แปลงไม่ได้คืนตามเดิม ให้ตัวตรวจของช่องบอกเหตุผล
pub fn tidy(field: &Field, value: &str) -> String {
    let v = value.trim();
    if field.is_word(v) {
        return v.into();
    }
    match field.kind {
        Kind::Switch => match truth(v) {
            Some(true) => field.on.clone(),
            Some(false) => field.off.clone(),
            None => v.into(),
        },
        Kind::Choice if field.many => v
            .split(',')
            .map(|one| choice(field, one))
            .collect::<Vec<_>>()
            .join(","),
        Kind::Choice => choice(field, v),
        Kind::Number => v.strip_prefix('+').unwrap_or(v).into(),
        Kind::Parts => parts(field, v),
        Kind::Matrix | Kind::Times => v.replace(' ', ""),
        Kind::Text | Kind::File => v.into(),
    }
}

/// เขียนได้หลายแบบ 41 กับ 4.1 · 5.0 กับ 5 · true กับ 1
fn choice(field: &Field, v: &str) -> String {
    let mut ways = vec![v.to_string()];
    ways.extend(v.strip_suffix(".0").map(String::from));
    ways.push(format!("{v}.0"));
    ways.extend(truth(v).map(|on| u8::from(on).to_string()));
    if let Some((head, tail)) = v.split_at_checked(1)
        && field.name.starts_with("level")
        && tail.parse::<u8>().is_ok_and(|n| n < 10)
    {
        ways.push(format!("{head}.{tail}"));
        ways.extend((tail == "0").then(|| head.to_string()));
    }
    ways.into_iter()
        .find_map(|w| field.choices.iter().find(|c| same_word(&c.value, &w)))
        .map_or_else(|| v.into(), |c| c.value.clone())
}

/// คั่นด้วยจุลภาคก็ได้ · ใส่ตัวเดียว ค่าขอบบล็อกใช้เลขเดียวกันทั้งคู่ ตัวอื่นที่เหลือเป็น 0 ตามที่ x264 กับ x265 อ่าน
fn parts(field: &Field, v: &str) -> String {
    let given: Vec<&str> = v.split([',', '|', ':']).map(str::trim).collect();
    let [one] = given.as_slice() else {
        return given.join(&field.join);
    };
    match truth(one) {
        Some(false) if *one != "0" && field.is_word("false") => return "false".into(),
        Some(true) if *one != "1" => return v.into(),
        _ => {}
    }
    let rest = if field.name == "deblock" { *one } else { "0" };
    let mut all = vec![*one];
    all.resize(field.parts.len().max(1), rest);
    all.join(&field.join)
}
