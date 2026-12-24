//! คิวอัตโนมัติของหน้า encode (แผน encode ชั้น 5.4 · BUGS ข้อ 1171)
//! watch.rs เฝ้าโฟลเดอร์ ripe.rs ไฟล์นิ่งหรือยัง · command.rs คำสั่งของผู้ใช้หลังแปลงเสร็จ · keep.rs ไฟล์ encode-auto.json
//! line.rs สั่งจากบรรทัดคำสั่ง · names.rs แม่แบบชื่อแยกโฟลเดอร์ · real.rs ของจริงของตัวเฝ้า · cmds.rs คำสั่งของหน้าจอ
//! ตั้งเวลาเริ่มกับจุดพักอยู่ในคิวเอง queue/timer.rs
pub mod cmds;
mod command;
mod keep;
mod line;
pub mod names;
mod real;
mod ripe;
mod watch;

pub use cmds::command_for;
pub use command::{Done, When};
