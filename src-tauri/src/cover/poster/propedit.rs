//! สั่ง mkvpropedit แก้ไฟล์หนังตัวจริง แล้วบอกให้ได้ว่าถ้าล้ม ไฟล์ถูกแตะไปแล้วหรือยัง (AUDIT รอบ 1 ข้อ 94 · BUGS ข้อ 1533)
//! เดิมล้มแล้วบอกแค่ว่าไม่สำเร็จ ดิสก์เต็มกลางทางไฟล์เปลี่ยนไปบางส่วน คนใช้คิดว่าไฟล์เหมือนเดิม
use std::ffi::OsString;
use std::path::Path;
use std::process::Output;

use super::{PROPEDIT_CUT, PROPEDIT_LIMIT};
use crate::app::precheck::movie_seen;
use crate::app::tools::{explain_fail, run_tool_timeout, tool_lines, tool_succeeded};

/// แก้ไม่สำเร็จ
#[derive(Debug)]
pub(super) struct Cut {
    why: String,
    /// ขนาดหรือเวลาแก้ไขของไฟล์เปลี่ยนไปแล้ว ผู้เรียกต้องจดลงคลังว่าไฟล์นี้ต้องตรวจ
    pub touched: bool,
}

impl Cut {
    pub fn lines(&self) -> Vec<String> {
        let state = if self.touched {
            PROPEDIT_CUT
        } else {
            "ไฟล์หนังยังไม่ถูกแก้"
        };
        vec![self.why.clone(), state.into()]
    }
}

pub(super) fn edit(tools: &Path, file: &Path, args: &[OsString]) -> Result<(), Cut> {
    watched(file, || {
        run_tool_timeout(tools, "mkvpropedit", args, PROPEDIT_LIMIT)
    })
}

fn watched(file: &Path, run: impl FnOnce() -> Result<Output, String>) -> Result<(), Cut> {
    let before = movie_seen(file).ok();
    let why = match run() {
        Ok(out) if tool_succeeded("mkvpropedit", &out.status) => return Ok(()),
        // ข้อผิดพลาดของ mkvpropedit ออกช่องปกติ ไม่ใช่ stderr (BUGS ข้อ 601.5)
        Ok(out) => {
            let lines = tool_lines(&String::from_utf8_lossy(&out.stdout));
            explain_fail("mkvpropedit", &lines, Some(&out.status)).line()
        }
        Err(why) => why,
    };
    Err(Cut {
        why,
        touched: movie_seen(file).ok() != before,
    })
}

#[cfg(test)]
#[path = "propedit_tests.rs"]
mod tests;
