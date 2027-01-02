//! ป้อนภาพจากม้วนทางท่อเข้าเครื่องมือที่ทำไฟล์ (BUGS ข้อ 1113)
//! สองโปรแกรมต่อกัน ตัวหนึ่งล้มอีกตัวต้องจบ และข้อความต้องเป็นของตัวที่ล้มจริง · โปรแกรมนี้อยู่ตรงกลางท่อ จึงรู้ว่าฝั่งไหนหยุดก่อน
//! ป้อนในเธรดของตัวเอง ตัวเข้ารหัสที่ช้าทำให้การเขียนค้างได้เป็นนาที กดหยุดแล้วปิดตัวเข้ารหัส การเขียนที่ค้างจึงหลุดทันที
use std::ffi::OsString;
use std::io::Write;
use std::path::Path;
use std::process::{ExitStatus, Stdio};
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::Duration;

use super::Miss;
use super::feed::{Cut, Kin, Lens, feed, y4m_head};
use super::roll::Roll;
use super::spec::Play;
use crate::app::last_words::last_words;
use crate::app::tools::{explain_fail, tool_command, tool_succeeded};

const LOOK: Duration = Duration::from_millis(20);

/// เครื่องมือหนึ่งตัวกับภาพแบบที่มันรับ
#[derive(Clone, Debug, PartialEq)]
pub struct Machine {
    pub tool: &'static str,
    pub args: Vec<OsString>,
    pub lens: Lens,
    /// ใส่หัว y4m ให้ภาพ ไม่ใส่คือภาพดิบล้วน
    pub y4m: bool,
}

pub struct Bench<'a> {
    pub tools: &'a Path,
    /// โฟลเดอร์ทำงานของเครื่องมือ ของพักชื่อสั้นอยู่ในนี้
    pub cwd: &'a Path,
    pub stop: &'a (dyn Fn() -> bool + Sync),
    /// 0 ถึง 1
    pub done: &'a dyn Fn(f64),
}

/// คืนจำนวนเฟรมที่ป้อน
pub fn press(bench: &Bench, roll: &Roll, play: Play, machine: &Machine) -> Result<u64, Miss> {
    let tool = machine.tool;
    let mut command = tool_command(bench.tools, tool, &machine.args);
    let command = command
        .current_dir(bench.cwd)
        .stdin(Stdio::piped())
        .stderr(Stdio::piped());
    let spawned = command.stdout(Stdio::null()).spawn();
    let mut child = Kin(spawned.map_err(|e| format!("เรียก {tool} ไม่ได้ {e}"))?);
    crate::app::winutil::kill_with_app(&child.0);
    let (Some(mut into), Some(err)) = (child.0.stdin.take(), child.0.stderr.take()) else {
        return Err(format!("ส่งภาพให้ {tool} ไม่ได้").into());
    };
    let said = last_words(err);
    let total = play.frames(roll.frames).max(1) as f64;
    let sent = AtomicU64::new(0);
    let fed = std::thread::scope(|s| {
        let feeder = s.spawn(|| {
            let fed = pour(bench.tools, roll, play, machine, &mut into, &sent);
            // ปิดท่อก่อน เครื่องมือถึงรู้ว่าภาพหมดแล้ว
            drop(into);
            fed
        });
        while !feeder.is_finished() {
            if (bench.stop)() {
                let _ = child.0.kill();
            }
            (bench.done)(sent.load(Ordering::Relaxed) as f64 / total * 0.95);
            std::thread::sleep(LOOK);
        }
        feeder.join()
    });
    let fed = fed.map_err(|_| Miss::Broken("ส่งภาพให้เครื่องมือไม่สำเร็จ".into()))?;
    if let Err(Cut::Roll(why)) = &fed {
        return Err(if (bench.stop)() {
            Miss::Stopped
        } else {
            Miss::Broken(why.clone())
        });
    }
    let status = finish(&mut child, bench)?;
    if !tool_succeeded(tool, &status) {
        let why = explain_fail(tool, &said.join().unwrap_or_default(), Some(&status));
        return Err(Miss::Broken(why.line()));
    }
    fed.map_err(|_| Miss::Broken(format!("{tool} หยุดรับภาพก่อนครบทุกเฟรม")))
}

/// รอเครื่องมือเขียนไฟล์จนจบ
fn finish(child: &mut Kin, bench: &Bench) -> Result<ExitStatus, Miss> {
    loop {
        if (bench.stop)() {
            return Err(Miss::Stopped);
        }
        if let Some(status) = child.0.try_wait().map_err(|e| e.to_string())? {
            return Ok(status);
        }
        std::thread::sleep(LOOK);
    }
}

fn pour(
    tools: &Path,
    roll: &Roll,
    play: Play,
    machine: &Machine,
    into: &mut impl Write,
    sent: &AtomicU64,
) -> Result<u64, Cut> {
    let mut fed = 0;
    let mut write = |bytes: &[u8]| into.write_all(bytes).map_err(|_| Cut::Sink);
    if machine.y4m {
        write(y4m_head(machine.lens.size, roll.rate).as_bytes())?;
    }
    feed(tools, roll, &machine.lens, play, &mut |frame| {
        if machine.y4m {
            write(b"FRAME\n")?;
        }
        write(frame)?;
        fed += 1;
        sent.store(fed, Ordering::Relaxed);
        Ok(())
    })?;
    Ok(fed)
}
