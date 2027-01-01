//! คำสั่งที่แตะดิสก์ต้องไม่ทำบนเธรดหน้าจอ ไดรฟ์หลับแล้วทั้งหน้าต่างค้าง (BUGS ข้อ 601.5 1526)
//! ตรวจที่ซอร์ส เพราะเธรดที่รันเลือกจากป้ายเหนือคำสั่ง เทสธรรมดามองไม่เห็น

/// คำสั่งที่อ่านหรือแก้ค่าในหน่วยความจำอย่างเดียว ทำบนเธรดหน้าจอได้
const INSTANT: [&str; 6] = [
    "link_cancel",
    "link_state",
    "poster_cancel",
    "poster_clear",
    "poster_restore",
    "dev_fake_free",
];

#[test]
fn disk_commands_leave_the_window_free() {
    let files = [
        ("rename.rs", include_str!("rename.rs")),
        ("pairs.rs", include_str!("pairs.rs")),
        ("link/commands.rs", include_str!("link/commands.rs")),
        ("link/rows.rs", include_str!("link/rows.rs")),
        ("poster/mod.rs", include_str!("poster/mod.rs")),
        ("poster/picture.rs", include_str!("poster/picture.rs")),
        ("poster/oldcover.rs", include_str!("poster/oldcover.rs")),
    ];
    let mut slow = vec![];
    for (file, src) in files {
        for after in src.split("#[tauri::command]").skip(1) {
            let Some(line) = after.lines().find(|l| l.contains("fn ")) else {
                continue;
            };
            let name = line.split("fn ").nth(1).unwrap_or_default();
            let name = name.split(['(', '<']).next().unwrap_or_default();
            if !line.contains("async fn") && !INSTANT.contains(&name) {
                slow.push(format!("{file} {name}"));
            }
        }
    }
    assert!(slow.is_empty(), "ต้องเป็น #[tauri::command(async)] {slow:?}");
}
