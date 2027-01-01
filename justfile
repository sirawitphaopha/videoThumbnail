# คำสั่งรวมของ Medikammer · เรียกจากโฟลเดอร์โปรเจกต์ เช่น just check (BUGS ข้อ 502 504)
# ทุกงานหนักผ่านตัวคุม scripts/heavy-guard.mjs ตามกฎ CLAUDE.md · cargo ต้องเรียก dev.ps1 ก่อนเพราะ Rust อยู่ไดรฟ์ D
# rustfmt ใช้กับไฟล์ Rust ที่แก้หรือสร้างใหม่ในงานนั้นเท่านั้น ค่อย ๆ ครบทั้งโปรเจกต์เอง ห้ามรันทั้งโปรเจกต์ทีเดียว (BUGS ข้อ 692 · ROADMAP ข้อ 90)

set shell := ["powershell.exe", "-NoProfile", "-Command"]

# รายการคำสั่ง
default:
    @just --list

# ตรวจก่อนรายงานงาน Rust ทุกครั้ง · ราวกั้น unsafe unwrap · Rust กับหน้าจอคุยตรงกัน · clippy ต้องเป็นศูนย์ · ไม่มีเทส Rust (BUGS ข้อ 1216) เทสส่วนที่เขียนใช้ test-part รอบรวมทุกไฟล์ที่แตะคือ test-file
check: fmt-edit-fix guard contract about clippy

# ── เทสตามระดับ (BUGS ข้อ 852) ตารางเต็มอยู่สกิล rust-guardrails ไฟล์ test-tools.md ข้อ 6 ──

# เทสไฟล์ · พี่กันสั่งเท่านั้น รอบรวมทุกไฟล์ที่แก้ เพิ่ม หรือแบ่ง
test-file *args:
    $env:JUST = '{{just_executable()}}'; node scripts/test/level.mjs file {{args}}

# เทสหน้าจอ · ส่วนหนึ่งของเทสลึก รันเดี่ยวเมื่อพี่กันสั่ง (BUGS ข้อ 929.1) ไม่ใส่ชื่อหน้าเลือกให้จากไฟล์ที่แก้ · รันจากแท็บ Terminal
test-page *args:
    $env:JUST = '{{just_executable()}}'; node scripts/test/level.mjs page {{args}}

# เทสคอมมิต · ย้อนเทสทุกไฟล์ที่เปลี่ยนตั้งแต่รันเทสคอมมิตครั้งล่าสุด รอบเดียว เทสก่อนแล้วค่อย commit · ดูทั้งโปรเจกต์ ปิดโปรแกรมก่อน
test-commit *args:
    $env:JUST = '{{just_executable()}}'; node scripts/test/level.mjs commit {{args}}

# เทสรุ่น · ก่อน commit ที่มีเลขรุ่น เทสคอมมิตบวกช่องโหว่ห้องสมุด ผ่านแล้วสร้างและเทสตัวติดตั้งต่อ · พี่กันบอกไม่ต้องสร้าง ใส่ --no-install
test-release *args:
    $env:JUST = '{{just_executable()}}'; node scripts/test/level.mjs release {{args}}

# เทสลึก · พี่กันสั่งก่อนไปนอนเท่านั้น ทุกอย่างที่เหลือ · เลือกบางอย่างได้ pages install code libs map mutants · failed รันเฉพาะที่ตกรอบก่อน
test-deep *args:
    $env:JUST = '{{just_executable()}}'; node scripts/test/level.mjs deep {{args}}

# ราวกั้น Rust ตัวนับป้าย allow ต่อไฟล์ ไม่กี่วินาที
guard:
    node scripts/check-rust-guard.mjs

# cargo clippy --all-targets ผ่านตัวคุม คำเตือนต้องเป็น 0
clippy:
    node scripts/check-clippy.mjs

# เทส Rust เฉพาะส่วนที่เพิ่งเขียน ต้องบอกชื่อโมดูล เช่น just test-part vencode::proof
test-part +modules:
    node scripts/heavy-guard.mjs --full -- cargo test --manifest-path src-tauri/Cargo.toml --lib -- {{modules}}

# เทส Rust ทั้งชุดผ่านตัวคุม · ใช้ได้ทั้งเครื่องทั้ง 12 เธรด
test:
    node scripts/heavy-guard.mjs --full -- cargo test --manifest-path src-tauri/Cargo.toml

# ไฟล์ Rust ที่แก้หรือสร้างใหม่ในงานนี้ต้องผ่าน rustfmt · ไฟล์อื่นไม่ตรวจ
fmt-edit:
    . '{{justfile_directory()}}\dev.ps1' | Out-Null; node '{{justfile_directory()}}\scripts\fmt-edited.mjs'

# จัดรูปแบบไฟล์ Rust ที่แก้หรือสร้างใหม่ในงานนี้ · เกิน 450 บรรทัดหลังจัด ดูเกณฑ์สกิล file-split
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

# ตรวจห้องสมุดที่ใช้ รันทุกครั้งที่เพิ่ม อัปเดต หรือถอด · ช่องโหว่ Rust กับหน้าจอ · สัญญากับรุ่นซ้ำ (src-tauri/deny.toml) · crate ที่ไม่มีใครเรียก (BUGS ข้อ 722.2)
deps: audit
    npm audit
    node scripts/check-thanks-versions.mjs
    . '{{justfile_directory()}}\dev.ps1' | Out-Null; Set-Location '{{justfile_directory()}}\src-tauri'; cargo deny check licenses bans sources
    . '{{justfile_directory()}}\dev.ps1' | Out-Null; Set-Location '{{justfile_directory()}}\src-tauri'; cargo machete

# ถามรุ่นล่าสุดของเครื่องมือทุกตัวจากที่ทางการ ออกเน็ต อ่านอย่างเดียว รันเมื่อพี่กันสั่ง (BUGS ข้อ 729.2)
new-versions:
    node scripts/new-versions.mjs

# Rust กับหน้าจอคุยตรงกันไหม ชื่อคำสั่ง ช่องที่ส่ง ช่องที่รอ อยู่ใน check กับ ui (BUGS ข้อ 729.2)
contract:
    node scripts/check-contract.mjs

# โค้ด Rust ส่วนไหนเทสไม่เคยวิ่งผ่าน ผลเป็นหน้าเว็บใน src-tauri/target/llvm-cov · ก่อนออกรุ่นใหญ่ ปิดโปรแกรมก่อน
cov:
    node scripts/heavy-guard.mjs --full -- powershell.exe -NoProfile -Command ". '{{justfile_directory()}}\dev.ps1' | Out-Null; Set-Location '{{justfile_directory()}}\src-tauri'; cargo llvm-cov --html"

# แกล้งแก้โค้ดให้ผิดดูว่าเทสจับได้ไหม · ไม่ใส่ชื่อจุดบอกรายชื่ออย่างเดียว · just mutants ปก · just mutants all
mutants *point:
    node scripts/mutants.mjs {{point}}

# รันทุกครั้งที่แก้หน้าจอ เฉพาะไฟล์ที่แก้ในงานนั้น · จัดบรรทัด จับโค้ดน่าสงสัย ตัวนับที่ห้ามเพิ่ม และชนิดข้อมูล (BUGS ข้อ 726)
ui: fmt-ui-fix lint-ui debt-ui contract about test-ui
    npx tsc --noEmit -p .

# จับโค้ดน่าสงสัยเฉพาะไฟล์หน้าจอกับสคริปต์ที่แก้ในงานนี้ เหมือน clippy ของ Rust (BUGS ข้อ 722.3)
lint-ui:
    node scripts/lint-edited-ui.mjs
    node scripts/check-no-popup.mjs
    node scripts/check-stale-selectors.mjs

# ไฟล์ใหม่ต้องมีคำแปลของชื่อกับคำอธิบายว่าทำอะไร ขึ้นในกล่องรายละเอียดของผังไฟล์ (BUGS ข้อ 1214.3 1225.7)
about:
    node scripts/check-name-words.mjs
    node scripts/check-file-about.mjs

# เทสตัวคิดฝั่งหน้าจอด้วย Vitest เฉพาะเทสที่เกี่ยวกับไฟล์ที่แก้ (BUGS ข้อ 729.2)
test-ui:
    node scripts/test-edited-ui.mjs

# เทสตัวคิดฝั่งหน้าจอทุกไฟล์
test-ui-all:
    npx vitest run

# จับโค้ดน่าสงสัยทั้งโปรเจกต์ รันก่อนออกรุ่น
lint-ui-all:
    npx oxlint src scripts

# ไฟล์ ฟังก์ชัน และห้องสมุดหน้าจอที่ไม่มีใครเรียก · ตรวจก่อนลบ ตัวตรวจในโฟลเดอร์ scripts อาจเรียกอยู่
dead-ui:
    npx knip

# ไฟล์หน้าจอกับสคริปต์ (scripts/*.mjs) ที่แก้หรือสร้างใหม่ในงานนี้ต้องผ่าน Prettier · ไฟล์อื่นไม่ตรวจ (BUGS ข้อ 725.3)
fmt-ui:
    node scripts/fmt-edited-ui.mjs

# จัดรูปแบบไฟล์หน้าจอกับสคริปต์ที่แก้หรือสร้างใหม่ในงานนี้ · เกิน 450 บรรทัดหลังจัด ดูเกณฑ์สกิล file-split
fmt-ui-fix:
    node scripts/fmt-edited-ui.mjs --fix

# ของที่ลดได้ เพิ่มไม่ได้ฝั่งหน้าจอ สไตล์ฝังในหน้า กับหยิบของในรายการโดยไม่เช็ก (ฐาน scripts/ui-debt-baseline.json)
debt-ui:
    node scripts/check-ui-debt.mjs

# โค้ดที่เขียนซ้ำกันหลายที่ ทั้งหน้าจอและ Rust
dup:
    npx jscpd src src-tauri/src --min-lines 8 --min-tokens 80

# คำอังกฤษสะกดผิดในโค้ด (_typos.toml)
typos:
    . '{{justfile_directory()}}\dev.ps1' | Out-Null; typos src scripts src-tauri/src
