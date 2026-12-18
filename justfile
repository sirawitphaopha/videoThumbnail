# คำสั่งรวมของ Medikammer · เรียกจากโฟลเดอร์โปรเจกต์ เช่น just check (BUGS ข้อ 502 504)
# ทุกงานหนักผ่านตัวคุม scripts/heavy-guard.mjs ตามกฎ CLAUDE.md · cargo ต้องเรียก dev.ps1 ก่อนเพราะ Rust อยู่ไดรฟ์ D
# rustfmt ใช้กับไฟล์ Rust ที่แก้หรือสร้างใหม่ในงานนั้นเท่านั้น ค่อย ๆ ครบทั้งโปรเจกต์เอง ห้ามรันทั้งโปรเจกต์ทีเดียว (BUGS ข้อ 692 · ROADMAP ข้อ 90)

set shell := ["powershell.exe", "-NoProfile", "-Command"]

# รายการคำสั่ง
default:
    @just --list

# ตรวจก่อนรายงานงาน Rust ทุกครั้ง · ราวกั้น unsafe unwrap · clippy ต้องเป็นศูนย์ (ฐาน scripts/clippy-baseline.json) · เทส Rust ทั้งชุด (ปิดโปรแกรมโหมดพัฒนาก่อน)
check: guard fmt-edit clippy test

# ราวกั้น Rust ตัวนับป้าย allow ต่อไฟล์ ไม่กี่วินาที
guard:
    node scripts/check-rust-guard.mjs

# cargo clippy --all-targets ผ่านตัวคุม คำเตือนห้ามเกินฐาน
clippy:
    node scripts/check-clippy.mjs

# เทส Rust ทั้งชุดผ่านตัวคุม · ใช้ได้ทั้งเครื่องทั้ง 12 เธรด
test:
    node scripts/heavy-guard.mjs --full -- cargo test --manifest-path src-tauri/Cargo.toml

# ไฟล์ Rust ที่แก้หรือสร้างใหม่ในงานนี้ต้องผ่าน rustfmt · ไฟล์อื่นไม่ตรวจ
fmt-edit:
    . '{{justfile_directory()}}\dev.ps1' | Out-Null; node '{{justfile_directory()}}\scripts\fmt-edited.mjs'

# จัดรูปแบบไฟล์ Rust ที่แก้หรือสร้างใหม่ในงานนี้ · เกิน 450 บรรทัดหลังจัดให้แบ่งไฟล์
fmt-edit-fix:
    . '{{justfile_directory()}}\dev.ps1' | Out-Null; node '{{justfile_directory()}}\scripts\fmt-edited.mjs' --fix

# ไฟล์ Rust ที่สร้างใหม่ (ยังไม่อยู่ใน git หรือเพิ่มหลัง commit ล่าสุด) ต้องผ่าน rustfmt · ไฟล์เดิมไม่ตรวจ
fmt-new:
    . '{{justfile_directory()}}\dev.ps1' | Out-Null; Set-Location '{{justfile_directory()}}'; $f = @(git ls-files --others --exclude-standard -- 'src-tauri/*.rs') + @(git diff --name-only --diff-filter=A HEAD -- 'src-tauri/*.rs') | Sort-Object -Unique; if ($f.Count -eq 0) { 'ไม่มีไฟล์ Rust ใหม่' } else { $f; rustfmt --edition 2024 --check $f; if ($LASTEXITCODE -ne 0) { exit 1 } }

# จัดรูปแบบไฟล์ Rust ใหม่ให้ผ่าน fmt-new
fmt-new-fix:
    . '{{justfile_directory()}}\dev.ps1' | Out-Null; Set-Location '{{justfile_directory()}}'; $f = @(git ls-files --others --exclude-standard -- 'src-tauri/*.rs') + @(git diff --name-only --diff-filter=A HEAD -- 'src-tauri/*.rs') | Sort-Object -Unique; if ($f.Count -gt 0) { rustfmt --edition 2024 $f; $f }

# ให้ clippy แก้ที่แก้ได้เอง แล้วตรวจซ้ำ · ดู git diff ก่อน commit ทุกครั้ง
fix:
    node scripts/heavy-guard.mjs --full -- powershell.exe -NoProfile -Command ". '{{justfile_directory()}}\dev.ps1' | Out-Null; Set-Location '{{justfile_directory()}}\src-tauri'; cargo clippy --fix --allow-dirty --allow-staged --all-targets"
    node scripts/check-clippy.mjs

# ตรวจช่องโหว่ของ crate ที่ใช้ เทียบฐาน RustSec · รันทุกครั้งที่เพิ่มหรืออัปเดต crate
audit:
    . '{{justfile_directory()}}\dev.ps1' | Out-Null; Set-Location '{{justfile_directory()}}\src-tauri'; cargo audit
