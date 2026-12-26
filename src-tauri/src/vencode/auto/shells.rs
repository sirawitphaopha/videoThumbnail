//! โปรแกรมที่เอาทุกช่องมาต่อกันแล้วอ่านเป็นคำสั่งเอง ชื่อหนังที่มี & หรือ ; จึงถูกรันได้ (BUGS ข้อ 1235 · AUDIT encode ข้อ 19)
//! cmd ไม่มีทางปลอดภัย · PowerShell ปลอดภัยเมื่อเป็น -File ชื่อหนังไปถึงสคริปต์เป็นข้อความ
use std::path::Path;

/// ตัวเลือกของ PowerShell ที่มีค่าตามหลังหนึ่งช่อง
const VALUED: [&str; 9] = [
    "executionpolicy",
    "windowstyle",
    "version",
    "psconsolefile",
    "inputformat",
    "outputformat",
    "configurationname",
    "settingsfile",
    "workingdirectory",
];
const PLAIN: [&str; 7] = [
    "noprofile",
    "nologo",
    "noninteractive",
    "noexit",
    "sta",
    "mta",
    "login",
];

/// named บอกว่าช่องไหนเติมชื่อหนัง · คืนเหตุที่ใช้ไม่ได้
pub fn problem(tool: &Path, args: &[String], named: impl Fn(&str) -> bool) -> Option<String> {
    let name = tool.file_stem()?.to_string_lossy().to_lowercase();
    if !args.iter().any(|arg| named(arg)) {
        return None;
    }
    match name.as_str() {
        "cmd" => {
            Some("cmd อ่านอักขระพิเศษในชื่อหนังเป็นคำสั่งได้ จึงเติมชื่อไม่ได้ ใช้ PowerShell แบบ -File แทน".into())
        }
        "powershell" | "pwsh" => {
            let safe = script_args(args).is_some_and(|after| {
                let before = args.len() - after.len();
                !args.iter().take(before).any(|arg| named(arg))
            });
            (!safe).then(|| {
                "PowerShell อ่านอักขระพิเศษในชื่อหนังเป็นคำสั่งได้ ต้องสั่งแบบ -File ตามด้วยที่อยู่สคริปต์ แล้วค่อยเติมชื่อ"
                    .into()
            })
        }
        _ => None,
    }
}

/// ช่องหลังชื่อสคริปต์ของ -File · เจออย่างอื่นก่อนถือว่าเป็นคำสั่ง
fn script_args(args: &[String]) -> Option<&[String]> {
    let mut rest = args;
    while let [first, tail @ ..] = rest {
        let short = first.strip_prefix(['-', '/'])?.to_lowercase();
        // PowerShell รับชื่อย่อ ช่องที่ย่อแล้วเป็น -Command หรือ -EncodedCommand ได้ไม่รับ
        let begins = |full: &str| !short.is_empty() && full.starts_with(&short);
        if begins("command") || begins("encodedcommand") || short == "ec" {
            return None;
        }
        rest = if begins("file") {
            return tail.get(1..);
        } else if short == "ep" || short == "wd" || VALUED.iter().any(|full| begins(full)) {
            tail.get(1..)?
        } else if PLAIN.iter().any(|full| begins(full)) {
            tail
        } else {
            return None;
        };
    }
    None
}

#[cfg(test)]
#[path = "shells_tests.rs"]
mod tests;
