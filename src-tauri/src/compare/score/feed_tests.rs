use std::sync::atomic::{AtomicUsize, Ordering};
use std::time::Instant;

use super::*;
use crate::app::testkit::{TempDir, tools};

/// ท่อที่ไม่มีวันหมด นับว่าถูกอ่านไปกี่ไบต์
struct Endless(Arc<AtomicUsize>);

impl Read for Endless {
    fn read(&mut self, room: &mut [u8]) -> std::io::Result<usize> {
        self.0.fetch_add(room.len(), Ordering::SeqCst);
        Ok(room.len())
    }
}

/// คนให้คะแนนช้า ตัวถอดต้องรอ ไม่อ่านหนังทั้งเรื่องมากองในแรม
#[test]
fn only_a_few_frames_wait_in_memory() {
    let read = Arc::new(AtomicUsize::new(0));
    let pipe = Endless(read.clone());
    let (tell, times) = mpsc::channel();
    for n in 0..1000 {
        tell.send(f64::from(n)).unwrap();
    }
    let (send, frames) = mpsc::sync_channel(AHEAD);
    let pouring = std::thread::spawn(move || pour(pipe, 1000, &times, &send));
    std::thread::sleep(Duration::from_millis(300));
    let waiting = read.load(Ordering::SeqCst) / 1000;
    assert_eq!(waiting, AHEAD + 1, "ที่รอในช่องกับที่กำลังจะส่ง");
    assert_eq!(frames.recv().unwrap().at, 0.0);
    // ไม่มีใครรับแล้ว เธรดต้องเลิกเอง
    drop(frames);
    pouring.join().unwrap();
}

fn args(text: &str) -> Vec<OsString> {
    text.split(' ').map(OsString::from).collect()
}

/// เฟรมที่ n ได้เวลาที่ n · ข้อความปนกันแค่ไหนก็ไม่เลื่อน
#[test]
fn every_frame_has_its_own_time() {
    let dir = TempDir::new("feed");
    let line = "-nostdin -hide_banner -nostats -v info -f lavfi -i testsrc2=s=64x48:r=25:d=2 -vf settb=1/90000,setpts=PTS+90000,format=gray,showinfo=checksum=0 -fps_mode passthrough -f rawvideo -";
    let mut feed = Feed::open((&tools(), "idle"), dir.path(), &args(line), 64 * 48).unwrap();
    let mut times = vec![];
    while let Some(frame) = feed.next(&|| false).unwrap() {
        assert_eq!(frame.dots.len(), 64 * 48);
        times.push(frame.at);
    }
    assert_eq!(times.len(), 50);
    for (n, at) in times.iter().enumerate() {
        assert!((at - n as f64 / 25.0).abs() < 1e-4, "{n} {at}");
    }
}

/// ล้มตั้งแต่เปิดต้องบอกเหตุ ไม่ใช่เงียบแล้วได้ศูนย์เฟรม
#[test]
fn a_broken_start_is_an_error() {
    let dir = TempDir::new("feed-bad");
    let line = "-nostdin -hide_banner -v info -i ไม่มีไฟล์นี้.mkv -f rawvideo -";
    let mut feed = Feed::open((&tools(), "idle"), dir.path(), &args(line), 100).unwrap();
    let Err(Miss::Broken(why)) = feed.next(&|| false) else {
        panic!("ต้องล้ม");
    };
    assert!(why.starts_with("ถอดภาพไม่ได้"), "{why}");
}

/// ทิ้งกลางทางแล้ว ffmpeg ตายทันที ลบโฟลเดอร์ที่มันยืนอยู่ได้
#[test]
fn dropping_ends_the_process() {
    let dir = TempDir::new("feed-drop");
    let inside = dir.path().join("ทำงาน");
    std::fs::create_dir(&inside).unwrap();
    let line = "-nostdin -hide_banner -nostats -v info -f lavfi -i testsrc2=s=640x360:r=25 -vf settb=1/90000,showinfo=checksum=0,format=gray -f rawvideo -";
    let mut feed = Feed::open((&tools(), "idle"), &inside, &args(line), 640 * 360).unwrap();
    assert!(feed.next(&|| false).unwrap().is_some());
    let begun = Instant::now();
    assert!(matches!(feed.next(&|| true), Err(Miss::Stopped)));
    drop(feed);
    std::fs::remove_dir_all(&inside).unwrap();
    assert!(begun.elapsed() < Duration::from_secs(3));
}
