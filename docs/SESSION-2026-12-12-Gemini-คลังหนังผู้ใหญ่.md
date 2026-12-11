# บันทึกเซสชั่น 11–12 ธ.ค. 2569 (Gemini / Antigravity) — ระบบคลังหนังผู้ใหญ่ (ROADMAP ข้อ 20)

- **ช่วงเวลา:** 11 ธ.ค. 2569 – 12 ธ.ค. 2569 02:05 น.
- **ขอบเขตงาน:** ตรวจบั๊กโปรเจกต์, เสนอไอเดียลง ROADMAP, ออกแบบมอคอัป 1:1 และลงมือสร้างระบบ **คลังหนังผู้ใหญ่** ครบทุกขั้น (เว้นการสมัคร/ทดสอบคีย์ FANZA API v3 ตามคำสั่งพี่กัน)
- **สถานะ Git:** ยังไม่ได้ commit (รอคำสั่งพี่กัน)

---

## 1. งานที่ทำเสร็จแล้ว

### เอกสารและมอคอัป
- `docs/REVIEW-2026-12-11-Antigravity.md` — รายงานตรวจบั๊ก 21 ข้อ (แคลร์นำไปแก้แล้วใน v0.12.3)
- `docs/ROADMAP.md` — เพิ่มรายละเอียดข้อ `20.3`–`20.9` (รวมแผนต่อยอด `20.9.1`–`20.9.6`: Actress Gallery, แท็กอัตโนมัติ `720p`/`1080p`/`4K`/`-C`/`-UC`/`Uncensored`/`ซับไทย`, ตรวจรหัสซ้ำ/หลายพาร์ต, รวมชื่อเก่านักแสดง, Boss Key/PIN, Scene Markers) และข้อเสนอใหม่ `67`–`72`
- `docs/PLAN-2026-12-11-ข้อมูลหนังผู้ใหญ่.md` — แผนพัฒนา 6 ขั้น + อัปเดตสถานะเสร็จครบทุกขั้น
- `docs/mockups/jav-metadata.html` — มอคอัป 1:1 บน `theme-live-app.html` (ครบทั้ง 5 กรอบ: คลังหนังผู้ใหญ่, ดึงล่าสุด, นักแสดงที่ชอบ, ตารางดึงข้อมูล, หน้าตั้งค่า)

### ฝั่ง Rust (`src-tauri/src/`)
- `media/javcode.rs` + `media/javcode_tests.rs` — ตัวแกะรหัสออฟไลน์ (มาตรฐาน, MGS/Prestige, FC2-PPV, HEYZO, Uncensored 6 หลัก, T28, Tokyo-Hot, DMM `ssis00001`, SOD `1STARS-123`)
- `app/javmeta/mod.rs` — `JavMetaStore` (`AppData/jav_meta.json` แบบ atomic + `.bak` + `updated_at` อัตโนมัติ) และคำสั่ง CRUD + `.nfo`
- `app/javmeta/nfo.rs` — อ่าน/เขียน `.nfo` มาตรฐาน Kodi/Jellyfin ผ่าน `crate::app::xml`
- `app/javmeta/fetch.rs` + `fetch_html.rs` — ตัวดึงข้อมูล Opt-in (`curl.exe` + Proxy + Cache + ตรวจออฟไลน์) รองรับลำดับ Fallback: `MGStage (MGS)` / `FANZA v3` → `r18.dev (2 ขั้น)` → `JavDB` → `JavBus` → `JavLibrary` + `jav_download_cover`, `jav_download_cover_to`, `jav_save_actress_photo`, `jav_cache_clear`
- `app/javmeta/webview.rs` — หน้าต่าง WebView2 สำหรับ JavBus / JavLibrary / JavDB พร้อมบล็อกป๊อปอัป/โฆษณา 3 ชั้น, ล็อกโดเมน, จำคุกกี้ (`webview_profile`), อ่านทั้งหน้า (`jav_web_grab`), **ลากกรอบเลือกส่วน** (`jav_web_region_start` / `jav_web_region_poll`), และล้างคุกกี้ (`jav_web_clear_profile`)
- `app/javmeta/rename.rs` — ตัวเปลี่ยนชื่อไฟล์ตามแพตเทิร์นอย่างปลอดภัย + ย้ายไฟล์ข้างเคียง (`.srt`, `.ass`, `.nfo`, ปก) + `actlog`
- `app/javmeta/tests.rs` — Unit tests ครบทุกตัวแกะ (`.nfo`, Store, `r18.dev`, `FANZA`, `JavDB`, `MGStage`, `JavBus`, `JavLibrary`, pattern/sanitize)
- `app/store.rs`, `app/library/mod.rs`, `app/library/watch.rs`, `app/boot.rs`, `lib.rs` — เชื่อมค่าตั้ง `adult_folders`, `jav_online_enabled`, `jav_name_mode`, `jav_dmm_*`, `jav_proxy`, `jav_rename_pattern`, `jav_fav_actresses`, `jav_actress_photos` และลงทะเบียนคำสั่ง Tauri ครบ

### ฝั่งหน้าจอ React / TypeScript (`src/`)
- `lib/api/jav.ts`, `lib/api/types.ts`, `lib/javMeta.tsx` — API + Store กลาง + ตัวช่วยกดหัวใจ/รูปนักแสดง/ตรวจออฟไลน์/บันทึกรูปปก
- `components/Sidebar.tsx`, `App.tsx` — แยกเมนูซ้าย 3 หน้าชัดเจน: **`คลังหนังผู้ใหญ่`**, **`ดึงล่าสุด`**, **`นักแสดงที่ชอบ`**
- `pages/shelf/ShelfPage.tsx`, `ShelfGrid.tsx`, `Detail.tsx`, `JavParts.tsx`, `FolderMenu.tsx`, `useTtlAlign.ts` — ชั้นวางคลังหนังผู้ใหญ่ 1:1 กับชั้นวางหลัก + ปกสะอาด + ใต้ปก 4 บรรทัด + แถบกรองครบ (นักแสดง, นักแสดงที่ชอบ, สตูดิโอ, แท็ก, สถานะ, `ดูแค่รูป`)
- `pages/shelf/JavRecentPage.tsx`, `JavRecentView.tsx` — หน้าแยก `ดึงล่าสุด` เรียงตามเวลาดึง + `เล็ก/กลาง/ใหญ่/ปกตั้ง/ปกนอน/ดูแค่รูป`
- `pages/shelf/JavActressesPage.tsx`, `JavActressesView.tsx`, `JavActressDetail.tsx`, `JavActressCrop.tsx` — หน้าแยก `นักแสดงที่ชอบ` กดเลือกแล้วขึ้นลิสต์หนังฝั่งซ้าย + รูปใหญ่ฝั่งขวา + สร้างรูปนักแสดงจากภาพปกผ่าน `CropDialog`
- `pages/shelf/JavBatchDialog.tsx`, `JavRenameDialog.tsx`, `JavWebDialog.tsx` — ตารางดึงข้อมูล (มีสวิตช์เปิด–ปิดเน็ต + ปุ่ม `ดึง / ไม่ดึง`), หน้าต่างเปลี่ยนชื่อ, และหน้าต่าง WebView2 + ลากกรอบเลือกส่วน
- `pages/shelf/MovieMenu.tsx`, `useMovieMenu.tsx` — เมนูคลิกขวาครบทุกจุด + ดาวน์โหลดรูปปก (`Save As`) + สร้างรูปนักแสดงจากปก
- `pages/settings/SetAdult.tsx`, `data.tsx`, `SettingsPage.tsx` — หน้าตั้งค่าแยก `คลังหนังผู้ใหญ่` ครบชุด + หัวข้อใหม่ในหน้า `ขอบคุณ` ให้เครดิต Stash/CommunityScrapers, MetaTube, Javinizer และแหล่งข้อมูลทั้งหมด

---

## 2. ผลตรวจและการทดสอบจริง

- **ทดสอบยิงดึงข้อมูลสด:**
  - `r18.dev` (2 ขั้น `dvd_id` → `combined`): ผ่านสำหรับค่ายหลัก (`SSIS-001` ได้ Romaji/Kanji + ปกใหญ่)
  - `JavDB`: ผ่าน 100% ดึงรหัสใหม่ล่าสุดของพี่กันเจอครบ (`HEZ-945`, `GNS-169`, `DROP-144`, `ACZD-267`)
  - `MGStage`: ติดบล็อกโซน 403 นอกญี่ปุ่น (ใช้งานได้เมื่อต่อ VPN/Proxy ญี่ปุ่น)
  - `JavBus` / `JavLibrary`: ติดหน้ายืนยันอายุ / Cloudflare เมื่อยิง `curl` ตรง → รองรับผ่านหน้าต่าง **WebView2 บล็อกโฆษณา** ให้ผู้ใช้กดยืนยันเองแล้วดึงข้อมูล/ลากกรอบเลือกส่วนได้
- **ผลตรวจโค้ด:**
  - `tsc --noEmit` → ผ่าน (`0` error)
  - `node scripts/file-size.mjs` → ผ่าน (`0` ไฟล์เกิน 600 บรรทัด)
  - `node scripts/check-rust-guard.mjs` → ผ่าน (`✅ ราวกั้น Rust ผ่าน`)
  - `cargo test --lib jav` → รอบล่าสุดที่รันผ่าน 12/12 เทสต์ (0 error, 0 warning · หลังเพิ่ม `jav_save_actress_photo` ยังไม่ได้รันซ้ำตามคำสั่ง "ไม่ต้องเทสนะ")

---

## 3. สิ่งที่ค้างไว้รอบหน้า

1. รัน `cargo test --lib jav` / เปิด `tauri dev` ลองใช้งานจริงทุกหน้าหลังเพิ่ม `jav_save_actress_photo`
2. สมัครและทดสอบคีย์ DMM / FANZA Affiliate API v3 (ถ้าต้องการใช้ในอนาคต)
3. แยก/รวม commit ไฟล์ระบบคลังหนังผู้ใหญ่เมื่อพี่กันสั่งครับ
