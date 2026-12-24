use super::*;

const GB: u64 = 1 << 30;

#[test]
fn another_piece_needs_its_own_room() {
    assert_eq!(kilobytes(" 9322932\r\n"), Some(9_322_932 * 1024));
    assert_eq!(kilobytes("Get-CimInstance : Access denied"), None);
    assert!(fits(Some(5 * GB), 2, 2 * GB), "สองท่อนกับที่เหลือให้โปรแกรมอื่น");
    assert!(!fits(Some(5 * GB - 1), 2, 2 * GB));
    assert!(fits(None, 4, 100 * GB), "ถามไม่ได้ไม่ขวาง");
    assert!(!fits(Some(GB), usize::MAX, u64::MAX));
}

/// ตรงกับที่วัด และภาพใหญ่ขึ้นใช้แรมมากขึ้นตามจำนวนจุด
#[test]
fn a_bigger_picture_takes_more_memory() {
    let mut src = crate::vencode::testkit::paper();
    let mut job = crate::vencode::spec::EncodeJob::default();
    let mut ask = |encoder: &str, w, h, bits| {
        (src.video.width, src.video.height) = (w, h);
        job.spec.video.encoder = encoder.into();
        job.spec.video.bits = bits;
        each(&VideoJob::new(&job, &src).unwrap()) >> 20
    };
    assert_eq!(ask("x265", 1920, 1080, 8), 820);
    assert_eq!(ask("x264", 1920, 1080, 8), 1081);
    assert_eq!(ask("svt-av1", 1920, 1080, 8), 1890);
    assert_eq!(
        ask("x265", 3840, 2160, 10),
        820 * 8 + 5,
        "4K 10 บิตท่อนเดียวหลาย GB"
    );
}

/// ถาม Windows จริง · เครื่องที่เปิดโปรแกรมนี้ได้มีแรมว่างไม่ถึงศูนย์และไม่เกินหนึ่งเทระไบต์
#[test]
fn windows_tells_how_much_is_free() {
    let free = free().expect("ถามแรมว่างไม่ได้");
    assert!((GB / 16..1024 * GB).contains(&free), "{free}");
}
