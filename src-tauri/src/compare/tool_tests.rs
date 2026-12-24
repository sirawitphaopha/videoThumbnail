use super::*;

#[test]
fn many_keeps_the_order_and_skips_what_failed() {
    let one = |n: usize| {
        // ชิ้นแรก ๆ เสร็จทีหลัง ลำดับต้องไม่เปลี่ยน
        std::thread::sleep(Duration::from_millis(20_u64.saturating_sub(n as u64)));
        if n.is_multiple_of(5) {
            Err("ช่วงนี้เสีย".into())
        } else {
            Ok(n)
        }
    };
    let want: Vec<usize> = (0..20_usize).filter(|n| !n.is_multiple_of(5)).collect();
    assert_eq!(many(20, one), Ok(want));
    assert_eq!(many(0, |_| Ok(1)), Ok(vec![]));
}

#[test]
fn many_fails_when_nothing_works_or_someone_stops() {
    let all: Result<Vec<u8>, Miss> = many(9, |_| Err("เสียทั้งเรื่อง".into()));
    assert_eq!(all, Err("เสียทั้งเรื่อง".into()));
    let started = AtomicUsize::new(0);
    let stopped = many(500, |n| {
        started.fetch_add(1, Ordering::SeqCst);
        std::thread::sleep(Duration::from_millis(1));
        if n == 3 { Err(Miss::Stopped) } else { Ok(n) }
    });
    assert_eq!(stopped, Err(Miss::Stopped));
    assert!(started.load(Ordering::SeqCst) < 100, "หยุดแล้วต้องไม่ทำต่อจนครบ");
}

/// ชิ้นที่ล้มหลังถูกสั่งหยุดต้องไม่ทำให้ได้ผลครึ่งเดียวเหมือนทำเสร็จ
#[test]
fn a_late_failure_does_not_hide_the_stop() {
    let got = many(3, |n| match n {
        0 => Ok(n),
        1 => Err(Miss::Stopped),
        _ => {
            std::thread::sleep(Duration::from_millis(200));
            Err("เสียทีหลัง".into())
        }
    });
    assert_eq!(got, Err(Miss::Stopped));
}

/// หยุดแล้วโปรเซสต้องตายทันที ไม่รอจนถอดเสร็จ
#[test]
fn a_stopped_tool_ends_at_once() {
    let dir = crate::app::testkit::tools();
    let started = Instant::now();
    let tool = Tool {
        dir: &dir,
        stop: &|| started.elapsed() > Duration::from_millis(300),
        hurry: true,
    };
    let endless = "-nostdin -v error -f lavfi -i testsrc2=s=1920x1080:r=60:d=100000 -f null -";
    let args: Vec<OsString> = words(endless).collect();
    assert!(matches!(tool.ffmpeg(&args), Err(Miss::Stopped)));
    assert!(started.elapsed() < Duration::from_secs(5));
}

#[test]
fn a_tool_that_fails_says_why_in_thai() {
    let dir = crate::app::testkit::tools();
    let tool = Tool {
        dir: &dir,
        stop: &|| false,
        hurry: true,
    };
    let args: Vec<OsString> = words("-nostdin -v error -i Z:/ไม่มีไฟล์นี้.mkv -f null -").collect();
    let Err(Miss::Broken(why)) = tool.ffmpeg(&args) else {
        panic!("ต้องล้ม")
    };
    assert!(why.starts_with("ถอดภาพไม่ได้"), "{why}");
}
