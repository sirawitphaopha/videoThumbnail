//! เทสของ winutil.rs
use super::*;

/// AUDIT ข้อ 134 · ข้อความคลิปบอร์ดอ่านถึงตัวจบ 0 ตัวแรก ไม่มีตัวจบก็หยุดที่ขอบก้อน ไม่อ่านเลย
#[test]
fn clipboard_text_stops_at_nul_or_end() {
    let with_nul: Vec<u16> = "abc\0ทิ้ง".encode_utf16().collect();
    assert_eq!(utf16_until_nul(&with_nul), "abc");
    let no_nul: Vec<u16> = "ค่า hash".encode_utf16().collect();
    assert_eq!(utf16_until_nul(&no_nul), "ค่า hash");
    assert_eq!(utf16_until_nul(&[]), "");
}

/// BUGS ข้อ 574.1 · ย่อหน้าต่างลงแถบงานแล้วหน้าเว็บต้องคงขนาดเดิม
/// Windows แนบขนาด 144 × 19 มากับข้อความแบบย่อ (วัดจริง lparam 0x130090) ต้องส่งขนาดล่าสุดก่อนย่อ (1280 × 800 = 0x3200500) แทน
#[test]
fn minimized_size_keeps_last_real_size() {
    let real = 0x0320_0500_isize;
    let mini = 0x0013_0090_isize;
    // ขยายหรือเปลี่ยนขนาดปกติ ส่งของเดิมแล้วจำไว้
    assert_eq!(size_to_pass(false, real, 0), (real, real));
    // ย่อลงแถบงาน ส่งขนาดก่อนย่อแทน 144 × 19 ขนาดที่จำไม่เปลี่ยน
    assert_eq!(size_to_pass(true, mini, real), (real, real));
    // เปิดกลับ ขนาดจริงใหม่ส่งตามเดิม
    let max = 0x0408_0780_isize;
    assert_eq!(size_to_pass(false, max, real), (max, max));
    // ย่อตั้งแต่ยังไม่เคยเห็นขนาดจริง ส่งของเดิม ไม่ส่งขนาดศูนย์
    assert_eq!(size_to_pass(true, mini, 0), (mini, 0));
}

/// AUDIT encode ข้อ 92 · เธรดให้คะแนนต้องหลีกทางให้โปรแกรมอื่น และไม่กระทบเธรดอื่น
#[test]
fn a_lowered_thread_stays_alone() {
    use windows_sys::Win32::System::Threading::{GetCurrentThread, GetThreadPriority};
    let rank = || unsafe { GetThreadPriority(GetCurrentThread()) };
    let ranks = [true, false].map(|idle| {
        let lowered = std::thread::spawn(move || (lower_this_thread(idle), rank()));
        lowered.join().unwrap()
    });
    assert_eq!(ranks, [(true, -2), (true, -1)]);
    assert_eq!(rank(), 0);
}

/// เลขไฟล์จำข้ามวันได้เฉพาะ NTFS กับ ReFS · เครื่องที่รันเทสเป็น NTFS ต้องได้เลขเดียวกับ file_id (BUGS ข้อ 1526)
#[test]
fn only_some_drives_have_lasting_numbers() {
    assert!(lasts("NTFS") && lasts("ReFS"));
    for kind in ["exFAT", "FAT32", "FAT", ""] {
        assert!(!lasts(kind), "{kind}");
    }
    let t = crate::app::testkit::TempDir::new("lasting");
    let file = t.path().join("ก.mkv");
    std::fs::write(&file, "ก").unwrap();
    assert!(file_id(&file).is_some());
    assert_eq!(lasting_id(&file), file_id(&file));
}
