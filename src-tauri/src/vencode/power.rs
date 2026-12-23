//! กันเครื่องหลับระหว่างคิวเดิน กับให้เครื่องหลับหรือปิดหลังคิวจบ (BUGS ข้อ 1069)
//! 🔴 ตัวสร้างคำสั่งแยกจากตัวสั่งจริง เทสดูแค่คำสั่ง ห้ามเทสเรียก run
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

use serde::{Deserialize, Serialize};

use crate::app::actlog;
use crate::app::tools::CREATE_NO_WINDOW;

/// คิวจบแล้วทำอะไร · ไม่จำข้ามการเปิดโปรแกรม
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum After {
    #[default]
    #[serde(rename = "")]
    Nothing,
    Sleep,
    Shutdown,
}

/// กันเครื่องหลับจนกว่าจะทิ้งค่าที่ได้ · Windows จำตามเธรด ต้องสร้างกับทิ้งในเธรดเดียวกัน · ทำไม่ได้คิวเดินต่อ
pub fn stay_awake() -> Option<keepawake::KeepAwake> {
    keepawake::Builder::default()
        .idle(true)
        .reason("กำลังแปลงไฟล์วิดีโอ")
        .app_name("Medikammer")
        .create()
        .inspect_err(|e| actlog::note("กันเครื่องหลับระหว่างแปลงวิดีโอไม่ได้", &e.to_string()))
        .ok()
}

/// SetSuspendState ผ่าน rundll32 ส่งค่าผิด เครื่องที่เปิด hibernate ไว้จะจำศีลแทนการหลับ จึงเรียกผ่าน .NET
const SLEEP: &str = "Add-Type -AssemblyName System.Windows.Forms; \
    if (-not [System.Windows.Forms.Application]::SetSuspendState('Suspend', $false, $false)) { exit 1 }";

struct Order {
    tool: PathBuf,
    args: &'static [&'static str],
}

/// คำสั่งของ Windows ที่จะใช้ · windows คือโฟลเดอร์ของ Windows
fn order(kind: After, windows: &Path) -> Option<Order> {
    let system = windows.join("System32");
    match kind {
        After::Nothing => None,
        After::Sleep => Some(Order {
            tool: system.join("WindowsPowerShell\\v1.0\\powershell.exe"),
            args: &["-NoProfile", "-NonInteractive", "-Command", SLEEP],
        }),
        // เวลาเป็น 0 Windows ไม่บังคับปิด โปรแกรมที่มีงานยังไม่บันทึกยังรั้งไว้ถามได้
        After::Shutdown => Some(Order {
            tool: system.join("shutdown.exe"),
            args: &["/s", "/t", "0"],
        }),
    }
}

/// สั่งจริง · สั่งหลับแล้วคืนค่าตอนเครื่องตื่น
pub fn run(kind: After) -> Result<(), String> {
    let windows = std::env::var_os("SystemRoot").unwrap_or_else(|| "C:\\Windows".into());
    let Some(order) = order(kind, Path::new(&windows)) else {
        return Ok(());
    };
    actlog::note("สั่งเครื่องหลังแปลงวิดีโอเสร็จ", &format!("{kind:?}"));
    let end = Command::new(&order.tool)
        .args(order.args)
        .stdin(Stdio::null())
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .map_err(|e| format!("เรียกคำสั่งของ Windows ไม่ได้ {e}"))?;
    if end.status.success() {
        return Ok(());
    }
    let said = String::from_utf8_lossy(&end.stderr).trim().to_string();
    Err(format!("Windows ไม่รับคำสั่ง {said}").trim_end().into())
}

#[cfg(test)]
#[path = "power_tests.rs"]
mod tests;
