//! ค่าละเอียดเป็นตัวเลือกของ exe (BUGS ข้อ 1154) · ชื่อกับชนิดอ่านจากข้อมูลช่องชุดเดียวกับหน้าจอ (fields.rs) วิธีเขียนอ่านจากตาราง (tongue.rs)
//! exe รับได้มากกว่าตัวที่แนบ ค่าที่ ffmpeg ส่งให้ไม่ได้ (later encoder) กับค่าที่ mod เพิ่มเอง ใช้ได้ที่นี่ที่เดียว
use super::super::fields::{self, Field, Kind, Usable};
use super::super::parse::FILE_WHY;
use super::super::side_files::WRITES_WHY;
use super::Engine;
use super::tongue::Switches;

/// ไฟล์เข้าออกของตัวเข้ารหัสทั้งห้า · หลายชื่อไม่มีในข้อมูลช่อง ปล่อยผ่านแล้วพิมพ์ --recon ทับหนังได้
const IN_OUT: [&str; 11] = [
    "input",
    "output",
    "recon",
    "reconstruction",
    "config",
    "stats",
    "stat-file",
    "fpf",
    "first-pass",
    "second-pass",
    "log-file",
];

fn field(e: &Engine, name: &str) -> Option<&'static Field> {
    fields::of(e.tongue.codec)?.exact(name)
}

/// เหตุที่ตัวนี้ใช้ค่านี้ไม่ได้
pub fn why_not(e: &Engine, name: &str) -> Option<String> {
    const OURS: &str = "โปรแกรมตั้งให้เองจากช่องอื่น";
    if e.exe.adds(name) {
        return None;
    }
    if e.tongue.missing.contains(&name) {
        return Some(format!("ไม่มีใน {} มีแต่ในตัวที่แนบ", e.exe.name));
    }
    let Some(field) = field(e, name) else {
        return Some(format!("ไม่มีใน {}", e.exe.name));
    };
    match field.usable {
        _ if !field.bind.is_empty() => Some(OURS.into()),
        Usable::Yes => None,
        Usable::No if field.needs_exe() => None,
        Usable::No => Some(field.why.clone()),
        Usable::Program => Some(OURS.into()),
    }
}

/// เปิดหรือปิดสวิตช์นี้อยู่ ไม่ใช่สวิตช์ได้ None
fn switched(e: &Engine, name: &str, value: &str) -> Option<bool> {
    if e.tongue.valued.contains(&name) {
        return None;
    }
    match field(e, name) {
        Some(f) => (f.kind == Kind::Switch).then(|| value == f.on),
        None => (e.exe.switches.iter().any(|s| s == name))
            .then(|| !matches!(value.trim(), "" | "0" | "false" | "no" | "off")),
    }
}

/// ค่าหนึ่งตัวเป็นคำในคำสั่ง · ว่างคือตัวนี้ไม่มีคำสั่งแบบนั้น ค่าตั้งต้นของมันเป็นอย่างที่ขออยู่แล้ว (dropped)
pub fn words(e: &Engine, name: &str, value: &str) -> Vec<String> {
    let t = e.tongue;
    let flag = format!("--{name}");
    let one_way = t.only_on.contains(&name) || t.only_off.contains(&name);
    match switched(e, name, value) {
        Some(on) if one_way || t.switches == Switches::Bare => {
            let has = if on {
                !t.only_off.contains(&name)
            } else {
                t.only_off.contains(&name)
            };
            match (has, on) {
                (true, true) => vec![flag],
                (true, false) => vec![format!("--no-{name}")],
                _ => vec![],
            }
        }
        Some(on) if t.switches == Switches::Pair => {
            vec![if on { flag } else { format!("--no-{name}") }]
        }
        _ => {
            let value = shown(e, name, value);
            if t.glued {
                vec![format!("{flag}={value}")]
            } else {
                vec![flag, value]
            }
        }
    }
}

fn shown(e: &Engine, name: &str, value: &str) -> String {
    let tens = value
        .parse::<u32>()
        .ok()
        .filter(|n| *n >= 10 && e.tongue.tenths.contains(&name));
    tens.map_or_else(|| value.into(), |n| format!("{}.{}", n / 10, n % 10))
}

/// ค่าที่ขอหายไปโดยไม่มีผล · usual คือค่าที่ตัวเข้ารหัสใช้เองกับความเร็วและ tune นี้ ตรงกับที่ขออยู่แล้วไม่นับว่าหาย
pub fn dropped(e: &Engine, name: &str, value: &str, usual: Option<&str>) -> bool {
    words(e, name, value).is_empty() && usual.is_some_and(|u| u != value)
}

/// พิมพ์ชื่อนี้เองไม่ได้เพราะอะไร
fn kept(e: &Engine, name: &str) -> Option<String> {
    match field(e, name) {
        Some(field) if field.writes => Some(WRITES_WHY.into()),
        Some(_) => why_not(e, name),
        None => IN_OUT.contains(&name).then(|| FILE_WHY.into()),
    }
}

/// แยกช่องพิมพ์ค่าเพิ่มเอง · ต่อท้ายคำสั่งของ exe จึงใช้ชื่อของ exe ไม่ใช่ของ ffmpeg
pub fn extra(e: &Engine, text: &str) -> Result<Vec<String>, String> {
    let words = super::super::params::split_words(text)?;
    let mut free = false;
    for word in &words {
        let number = word.parse::<f64>().is_ok();
        if let Some(long) = word.strip_prefix("--") {
            let name = long.split('=').next().unwrap_or(long);
            let name = name.strip_prefix("no-").unwrap_or(name);
            if let Some(why) = kept(e, name) {
                return Err(format!("--{name} {why}"));
            }
            // แบบที่คั่นด้วย = ค่ามากับชื่อแล้ว
            free = !long.contains('=');
        } else if word.starts_with('-') && !number {
            return Err(format!("{word} เขียนชื่อเต็มที่ขึ้นต้นด้วยขีดคู่ เช่น --{}", example(e)));
        } else if !std::mem::take(&mut free) {
            return Err(format!(
                "{word} ไม่ได้อยู่หลังตัวเลือก ค่าทุกตัวต้องมีชื่อนำหน้า เช่น --{}",
                example(e)
            ));
        }
    }
    Ok(words)
}

fn example(e: &Engine) -> &'static str {
    match e.tongue.codec {
        "aom" => "kf-max-dist=240",
        "rav1e" => "keyint 240",
        _ => "keyint 240",
    }
}

#[cfg(test)]
#[path = "params_tests.rs"]
mod tests;
