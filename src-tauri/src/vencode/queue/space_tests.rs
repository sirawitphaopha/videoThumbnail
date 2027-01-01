use std::sync::atomic::Ordering;

use super::super::testkit::*;
use super::super::{EncodeState, edit::Change};
use super::*;

const GB: usize = 1 << 30;

/// ไฟล์เทสเรื่องละ 400 MB · ว่างเหลือเฟือไม่เสียเวลาลอง
#[test]
fn plenty_of_room_starts_at_once() {
    let b = bench("venc-q-roomy");
    b.world.free_gb(4);
    b.add(&["a", "b"]);
    b.queue.start(None).unwrap();
    b.until_idle();
    assert_eq!(b.states(), "a done b done");
    assert!(b.world.tried.lock().unwrap().is_empty());
}

/// แบบไม่เสียคุณภาพได้ไฟล์ใหญ่กว่าต้นฉบับหลายเท่า ที่ว่างที่พอสำหรับชุดปกติยังไม่พอ ต้องลองก่อน
#[test]
fn a_lossless_preset_is_not_judged_by_the_source() {
    let b = bench("venc-q-lossless");
    b.world.free_gb(4);
    b.world.estimate_high.store(3 * GB, Ordering::SeqCst);
    let mut recipe = recipe("lossless");
    recipe.spec.video.encoder = "ffv1".into();
    b.add_as(&["a"], &recipe).unwrap();
    assert_eq!(b.queue.start(None).unwrap_err().kind, "space");
    assert_eq!(b.world.tried.lock().unwrap().len(), 1);
    b.world.free_gb(1000);
    b.queue.start(None).unwrap();
    b.until_idle();
}

/// ตึง ลองคาดก่อน พอก็เริ่ม ไม่พอไม่เริ่มเลยสักเรื่องพร้อมบอกตัวเลข · เรื่องที่คาดแล้วไม่ลองซ้ำ
#[test]
fn a_tight_drive_is_measured_first() {
    let b = bench("venc-q-tight");
    b.world.free_gb(3);
    b.world.estimate_high.store(2 * GB, Ordering::SeqCst);
    b.add(&["a", "b", "c", "d"]);
    let why = b.queue.start(None).unwrap_err();
    assert_eq!(why.kind, "space");
    // สี่เรื่อง 8 GB บวกไฟล์พักของเรื่องใหญ่สุด 2 GB กับที่เผื่อไว้
    assert!(
        why.detail[0].contains("10.1 GB") && why.detail[0].contains("3.0 GB"),
        "{why:?}"
    );
    assert_eq!(b.states(), "a wait b wait c wait d wait");
    assert!(!b.queue.view().running && b.world.log().is_empty());
    assert_eq!(b.world.tried.lock().unwrap().len(), 4);

    b.queue.start(None).unwrap_err();
    assert_eq!(b.world.tried.lock().unwrap().len(), 4, "คาดแล้วจำไว้");

    b.world.free_gb(4);
    b.world.estimate_high.store(GB / 2, Ordering::SeqCst);
    let ids: Vec<String> = b.queue.view().items.into_iter().map(|i| i.id).collect();
    let spec = Some(recipe("size").spec);
    let change = Change {
        spec,
        ..Change::default()
    };
    b.queue.set(&ids, &change).unwrap();
    b.queue.start(None).unwrap();
    b.until_idle();
    assert_eq!(b.states(), "a done b done c done d done");
}

/// ลองคาดเรื่องที่แปลงไม่ได้ ไม่ขวางเรื่องอื่น · กดหยุดระหว่างลอง ไม่เริ่ม
#[test]
fn measuring_can_fail_or_be_stopped() {
    let b = bench("venc-q-try");
    b.world.free_gb(1);
    b.world.estimate_high.store(GB / 10, Ordering::SeqCst);
    b.world.act("a", Act::Fail);
    b.add(&["a", "b"]);
    b.queue.start(None).unwrap();
    b.until_idle();
    assert_eq!(b.states(), "a fail b done");

    b.world.act("c", Act::Hold);
    b.add(&["c"]);
    let queue = b.queue.clone();
    let start = std::thread::spawn(move || queue.start(None));
    b.until("เริ่มลอง", |_| {
        b.world.tried.lock().unwrap().contains(&"c".into())
    });
    assert_eq!(
        b.world.held.load(Ordering::SeqCst),
        1,
        "ลองอยู่ก็ต้องถามก่อนปิดโปรแกรม"
    );
    b.queue.stop(None).unwrap();
    assert_eq!(start.join().unwrap().unwrap_err().kind, "cancelled");
    assert_eq!(b.states(), "a fail b done c wait");
    assert_eq!(b.world.held.load(Ordering::SeqCst), 0);
}

/// ตั้งทำพร้อมกันสองเรื่องแต่ที่ว่างพอทีละเรื่อง รอเรื่องแรกจบก่อน ไม่ล้มทั้งคู่
#[test]
fn a_tight_drive_runs_one_at_a_time() {
    let b = bench("venc-q-turns");
    b.world.act("a", Act::Hold);
    b.world.jobs(2);
    b.world.free_gb(4);
    for id in b.add(&["a", "b"]) {
        // ระหว่างทำใช้เรื่องละ 3 GB
        let made = Estimate {
            high: 3 * GB as u64 / 2,
            ..Estimate::default()
        };
        let job = b.item(&id).job;
        b.queue.estimated(&id, &job, &made);
    }
    b.queue.start(None).unwrap();
    b.until("a เริ่ม", |q| is(EncodeState::Work)(&q.items[0]));
    std::thread::sleep(std::time::Duration::from_millis(50));
    assert_eq!(b.states(), "a work b wait");
    b.world.act("a", Act::Done);
    b.until_idle();
    assert_eq!(b.states(), "a done b done");
    assert_eq!(b.world.most_at_once.load(Ordering::SeqCst), 1);
}

#[test]
fn room_counts_the_scratch_file_too() {
    assert_eq!(total(&[5, 9, 1], 1), 24);
    assert_eq!(total(&[5, 9, 1], 2), 29);
    assert_eq!(total(&[5], 8), 10);
    assert_eq!(total(&[], 1), 0);
}

/// ช่วงที่ตัดใช้ที่ตามความยาวของช่วง ไม่ใช่ทั้งเรื่อง
#[test]
fn a_cut_needs_only_its_share() {
    let item = |cut, estimate| EncodeItem {
        source: Some(serde_json::json!({ "size": 1000, "duration": 100.0 })),
        estimate,
        job: crate::vencode::spec::EncodeJob {
            cut,
            ..Default::default()
        },
        ..EncodeItem::default()
    };
    assert_eq!(item(None, None).room(), 1500);
    assert_eq!(item(Some([10.0, 30.0]), None).room(), 300);
    assert_eq!(item(Some([f64::NAN, 30.0]), None).room(), 0);
    let known = Estimate {
        high: 70,
        ..Estimate::default()
    };
    let mut join = item(None, Some(known.clone()));
    assert_eq!(item(None, Some(known)).room(), 140);
    assert_eq!(EncodeItem::default().room(), 0);
    join.job.scene = Some(crate::scene::SceneJob::Join(Default::default()));
    assert_eq!(join.room(), 210, "งานรวมฉากมีไฟล์ที่ต่อแล้วอีกชุด");
}

#[test]
fn a_shared_folder_is_its_own_drive() {
    assert_eq!(drive_of("D:\\a\\b"), drive_of("d:\\c"));
    assert_ne!(drive_of("D:\\a"), drive_of("E:\\a"));
    assert_eq!(drive_of("\\\\nas\\หนัง\\a"), drive_of("\\\\NAS\\หนัง\\b"));
    assert_ne!(drive_of("\\\\nas\\หนัง\\a"), drive_of("\\\\nas\\เพลง\\a"));
}

/// ไดรฟ์ระบบต้องอยู่ในรายการ ไดรฟ์เดียวขึ้นแถวเดียว
#[test]
fn every_local_drive_is_offered_once() {
    let home = std::env::temp_dir();
    let folders = [home.to_string_lossy().to_string(), "Q:\\ไม่มี".into()];
    let drives = writable(folders.iter(), Some(&home));
    let app: Vec<_> = drives.iter().filter(|d| d.app).collect();
    assert_eq!(app.len(), 1);
    assert!(app[0].total > app[0].free && app[0].free > 0);
    let mut roots: Vec<_> = drives.iter().map(|d| d.root.to_lowercase()).collect();
    let n = roots.len();
    roots.dedup();
    assert_eq!(roots.len(), n);
    let json = serde_json::to_value(&drives[0]).unwrap();
    assert_eq!(json.as_object().unwrap().len(), 4);
}
