//! สคริปต์ AviSynth กับ VapourSynth ที่เปิดเป็นหนัง (แผน encode ชั้น 5.5 · BUGS ข้อ 1175 · รายงานข้อ 7.4.15)
//! ffmpeg ที่แนบมาอ่านได้ แต่ต้องมีตัว AviSynth+ หรือ VapourSynth ลงในเครื่อง และต้องบอกชนิดก่อนชื่อไฟล์ทุกครั้ง
//! ทำที่ทางเข้ากลาง tools::tool_command ทุกหน้าที่เรียก ffmpeg กับ ffprobe จึงเปิดสคริปต์ได้เหมือนไฟล์หนัง
//! 🔴 สคริปต์สั่งงานเครื่องได้เหมือนโปรแกรม เปิดเฉพาะไฟล์ที่คนเลือกเอง ใส่ทั้งโฟลเดอร์กับเฝ้าโฟลเดอร์ไม่หยิบ
use std::ffi::{OsStr, OsString};
use std::path::Path;

struct Kind {
    ext: &'static str,
    format: &'static str,
    name: &'static str,
    page: &'static str,
}

const KINDS: [Kind; 2] = [
    Kind {
        ext: "avs",
        format: "avisynth",
        name: "AviSynth+",
        page: "https://github.com/AviSynth/AviSynthPlus/releases",
    },
    Kind {
        ext: "vpy",
        format: "vapoursynth",
        name: "VapourSynth",
        page: "https://github.com/vapoursynth/vapoursynth/releases",
    },
];

fn kind(path: &OsStr) -> Option<&'static Kind> {
    let ext = Path::new(path).extension()?;
    KINDS.iter().find(|k| ext.eq_ignore_ascii_case(k.ext))
}

pub fn is_script(path: &Path) -> bool {
    kind(path.as_os_str()).is_some()
}

/// คำสั่งเดิม เติมชนิดไว้หน้าไฟล์ที่เป็นสคริปต์ · ffprobe รับชื่อไฟล์เป็นคำสุดท้ายโดยไม่มี -i
pub fn named(tool: &str, args: &[OsString]) -> Vec<OsString> {
    let last = args.len().saturating_sub(1);
    let script = |at: usize| match args.get(at) {
        Some(a) if a == "-i" => args.get(at + 1).and_then(|f| kind(f)),
        Some(a) if tool == "ffprobe" && at == last && (at == 0 || args[at - 1] != "-i") => kind(a),
        _ => None,
    };
    let mut out = Vec::with_capacity(args.len() + 2);
    for (at, arg) in args.iter().enumerate() {
        if let Some(k) = script(at) {
            out.extend(["-f".into(), k.format.into()]);
        }
        out.push(arg.clone());
    }
    out
}

/// เปิดสคริปต์ไม่ได้เพราะอะไร จากที่เครื่องมือบอก · ไม่ใช่สคริปต์ได้ None ให้ใช้ข้อความเดิม
pub fn reason(path: &Path, said: &str) -> Option<String> {
    let k = kind(path.as_os_str())?;
    // สคริปต์ผิด ตัวอ่านขึ้นชื่อของมันเองหน้าข้อความ · ไม่มี AviSynth ไม่ขึ้นอะไรเลย ส่วน VapourSynth บอกว่าเปิด VSScript ไม่ได้
    let own = format!("[{}", k.format);
    let mut lines = said.lines().map(str::trim);
    let told = lines.find_map(|l| Some(l.strip_prefix(&own)?.split_once("] ")?.1));
    Some(match told {
        Some(why) if !why.contains("VSScript") => {
            let more: Vec<&str> = lines.take(2).filter(|l| l.starts_with('(')).collect();
            format!("สคริปต์ {} มีที่ผิด {why} {}", k.name, more.join(" "))
                .trim_end()
                .to_string()
        }
        _ => format!(
            "เครื่องนี้ยังไม่มี {} แบบ 64 บิตที่ใช้ได้ ลงจาก {} แล้วกดอ่านไฟล์ใหม่",
            k.name, k.page
        ),
    })
}

#[cfg(test)]
#[path = "frameserver_tests.rs"]
mod tests;
