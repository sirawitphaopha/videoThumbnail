# คำสั่งรวมของ Medikammer · เรียกจากโฟลเดอร์โปรเจกต์ เช่น just check (BUGS ข้อ 502 504)
# ทุกงานหนักผ่านตัวคุม scripts/heavy-guard.mjs ตามกฎ CLAUDE.md · cargo ต้องเรียก dev.ps1 ก่อนเพราะ Rust อยู่ไดรฟ์ D
# ยังไม่ใส่ cargo fmt รอพี่กันเคาะ (BUGS ข้อ 504 ข้อเสนอ 2)

set shell := ["powershell.exe", "-NoProfile", "-Command"]

# รายการคำสั่ง
default:
    @just --list

# ตรวจก่อนรายงานงาน Rust ทุกครั้ง · ราวกั้น unsafe unwrap · clippy ต้องเป็นศูนย์ (ฐาน scripts/clippy-baseline.json) · เทส Rust ทั้งชุด (ปิดโปรแกรมโหมดพัฒนาก่อน)
check: guard clippy test

# ราวกั้น Rust ตัวนับป้าย allow ต่อไฟล์ ไม่กี่วินาที
guard:
    node scripts/check-rust-guard.mjs

# cargo clippy --all-targets ผ่านตัวคุม คำเตือนห้ามเกินฐาน
clippy:
    node scripts/check-clippy.mjs

# เทส Rust ทั้งชุดผ่านตัวคุม · ใช้ได้ทั้งเครื่องทั้ง 12 เธรด
test:
    node scripts/heavy-guard.mjs --full -- cargo test --manifest-path src-tauri/Cargo.toml

# ให้ clippy แก้ที่แก้ได้เอง แล้วตรวจซ้ำ · ดู git diff ก่อน commit ทุกครั้ง
fix:
    node scripts/heavy-guard.mjs --full -- powershell.exe -NoProfile -Command ". '{{justfile_directory()}}\dev.ps1' | Out-Null; Set-Location '{{justfile_directory()}}\src-tauri'; cargo clippy --fix --allow-dirty --allow-staged --all-targets"
    node scripts/check-clippy.mjs

# ตรวจช่องโหว่ของ crate ที่ใช้ เทียบฐาน RustSec · รันทุกครั้งที่เพิ่มหรืออัปเดต crate
audit:
    . '{{justfile_directory()}}\dev.ps1' | Out-Null; Set-Location '{{justfile_directory()}}\src-tauri'; cargo audit
