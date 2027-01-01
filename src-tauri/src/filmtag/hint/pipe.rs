//! เครื่องมือที่ส่งข้อมูลออกมาทางท่อ (BUGS ข้อ 1231) · ปิดเองเมื่อเลิกใช้ ไม่ว่าจบ ล้ม หรือถูกสั่งหยุด ไม่มีตัวไหนค้างหลังโปรแกรมปิด
use std::io::Read;
use std::path::Path;
use std::process::{Child, Command, Stdio};
use std::sync::mpsc::{Receiver, RecvTimeoutError, sync_channel};
use std::thread::JoinHandle;
use std::time::Duration;

use super::Miss;
use crate::app::tools::{explain_fail, tool_lines, tool_succeeded, torn};
use crate::app::winutil::kill_with_app;
use crate::scene::shots::drain;

/// เตรียมรอไว้กี่ก้อน เครื่องมือถอดก้อนถัดไประหว่างที่โมเดลคิด
const AHEAD: usize = 3;
const LOOK: Duration = Duration::from_millis(100);

/// โปรเซสลูกที่ตายพร้อมตัวแปรนี้
pub struct Tied(pub Child);

impl Tied {
    pub fn start(command: &mut Command) -> Result<Self, String> {
        let child = command.spawn().map_err(|e| {
            let name = Path::new(command.get_program()).file_stem();
            let name = name.unwrap_or_default().to_string_lossy();
            format!("เรียก {name} ไม่ได้ {e}")
        })?;
        kill_with_app(&child);
        Ok(Self(child))
    }
}

impl Drop for Tied {
    fn drop(&mut self) {
        let _ = self.0.kill();
        let _ = self.0.wait();
    }
}

/// ข้อมูลเป็นก้อน ก้อนสุดท้ายสั้นกว่าที่ขอได้
pub struct Blocks {
    /// ทิ้งก่อนตัวแปรอื่น ท่อปิดแล้วเธรดอ่านจึงจบ
    child: Tied,
    blocks: Receiver<Vec<u8>>,
    log: Option<JoinHandle<Vec<u8>>>,
}

fn read_block(from: &mut impl Read, size: usize) -> Vec<u8> {
    let mut block = Vec::with_capacity(size);
    let _ = from.take(size as u64).read_to_end(&mut block);
    block
}

impl Blocks {
    /// command คือ ffmpeg ที่ส่งผลออกทาง stdout · size ก้อนที่ n ยาวกี่ไบต์ นับจากก้อนแรกที่ส่งออกมา
    pub fn start(
        mut command: Command,
        size: impl Fn(usize) -> usize + Send + 'static,
    ) -> Result<Self, Miss> {
        let command = command.stdout(Stdio::piped()).stderr(Stdio::piped());
        let mut child = Tied::start(command).map_err(Miss::Broken)?;
        let (Some(mut out), Some(log)) = (child.0.stdout.take(), child.0.stderr.take()) else {
            return Err(Miss::Broken("อ่านผลของ ffmpeg ไม่ได้".into()));
        };
        let (send, blocks) = sync_channel(AHEAD);
        std::thread::spawn(move || {
            for size in (0..).map(size) {
                let block = read_block(&mut out, size);
                let last = block.len() < size;
                if (!block.is_empty() && send.send(block).is_err()) || last {
                    break;
                }
            }
        });
        Ok(Self {
            child,
            blocks,
            log: Some(drain(log)),
        })
    }

    /// ก้อนถัดไป หมดแล้วได้ None · เครื่องมือล้มกลางทางบอกเหตุผล
    pub fn next(&mut self, over: &dyn Fn() -> bool) -> Result<Option<Vec<u8>>, Miss> {
        loop {
            if over() {
                return Err(Miss::Stopped);
            }
            match self.blocks.recv_timeout(LOOK) {
                Ok(block) => return Ok(Some(block)),
                Err(RecvTimeoutError::Timeout) => {}
                Err(RecvTimeoutError::Disconnected) => return self.end().map(|()| None),
            }
        }
    }

    fn end(&mut self) -> Result<(), Miss> {
        let status = self
            .child
            .0
            .wait()
            .map_err(|e| Miss::Broken(e.to_string()))?;
        let log = self.log.take().and_then(|log| log.join().ok());
        let log = String::from_utf8_lossy(&log.unwrap_or_default()).into_owned();
        // ไดรฟ์หลุดกลางทาง ffmpeg จบว่าสำเร็จ · ล้มไว้ก่อน ชิ้นที่ทำแล้วยังอยู่ ต่อไดรฟ์แล้วทำต่อได้ (BUGS ข้อ 1526)
        if torn(log.lines()) {
            return Err(Miss::Broken(
                "อ่านหนังต่อไม่ได้กลางเรื่อง ไดรฟ์อาจหลุด ต่อไดรฟ์แล้วเริ่มใหม่ ทำต่อจากเดิมได้".into(),
            ));
        }
        if tool_succeeded("ffmpeg", &status) {
            return Ok(());
        }
        let why = explain_fail("ffmpeg", &tool_lines(&log), Some(&status));
        Err(Miss::Broken(why.line()))
    }
}
