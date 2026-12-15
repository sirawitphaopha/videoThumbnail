# รายงานการตรวจโค้ด Rust — โมดูล `grab/`

> BUGS ข้อ 601.1 (docs/bugs/BUGS-600-699.md) · ⏳ แคลร์ยังไม่ได้ประเมินกับโค้ด ประเมินทีละข้อก่อนแก้ แล้วจดผลในไฟล์นี้

> รายงานสะสมผลการตรวจโค้ดในโฟลเดอร์ `src-tauri/src/grab/` (ตรวจทีละกลุ่มพร้อมไฟล์เทส)

### เกณฑ์ระดับความรุนแรงของ Bug (Severity)
| ระดับ | ความหมาย | แนวทางจัดการ |
| :---: | :--- | :--- |
| 🔴 **P0 (วิกฤต)** | ข้อมูลหายหรือเสีย / โปรแกรมแครชทันที / ช่องโหว่ความปลอดภัย | **ต้องแก้ทันที** ห้ามปล่อยผ่าน |
| 🟠 **P1 (สูง)** | ผลลัพธ์ผิดในเคสที่เจอได้จริง / โปรแกรมค้าง / ช้าหรือกินแรมจนใช้งานไม่ได้ | **ควรแก้ก่อนปล่อยเวอร์ชัน** |
| 🟡 **P2 (ปานกลาง/ต่ำ)** | สไตล์ / ความอ่านง่าย / ประสิทธิภาพเล็กน้อย / เคสขอบที่เกิดยาก | **ปรับปรุงเมื่อสะดวก** |
| ⚪ **สงสัย** | ยังไม่เห็นโค้ดปลายทางที่ถูกเรียก ต้องตรวจไฟล์อื่นเพิ่มเพื่อยืนยัน | **ตรวจเพิ่มก่อนตัดสินใจแก้** |

### สรุปภาพรวมทั้งหมด (ครบ 100%: 4 ชุด / 20 ไฟล์ใน `grab/`)
| ชุด | ไฟล์ที่ตรวจ | คะแนน | 🔴 P0 | 🟠 P1 | 🟡 P2 | ⚪ สงสัย |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: |
| **1** | `calc.rs`, `full.rs`, `hdr.rs` *(+ `hdr_tests.rs`, `tests.rs`)* | **8.0 / 10** | 0 | 5 | 8 | 1 |
| **2** | `mod.rs`, `names.rs`, `names_tests.rs`, `png16.rs`, `png16_tests.rs` | **8.3 / 10** | 0 | 4 | 7 | 0 |
| **3** | `pngopt.rs`, `pngopt_tests.rs`, `save.rs`, `sheet.rs`, `sheet_tests.rs` | **8.0 / 10** | 0 | 6 | 8 | 0 |
| **4** | `space.rs`, `space_tests.rs`, `thumbs.rs`, `trick.rs`, `trick_tests.rs`, `tests.rs` | **7.8 / 10** | 0 | 6 | 5 | 0 |
| **รวม** | **ครบทั้ง 12 ไฟล์หลัก + 8 ไฟล์เทส (20 / 20 ไฟล์)** | **8.03 / 10** | **0** | **21** | **28** | **1** |

---

## ชุดที่ 1: `calc.rs`, `full.rs`, `hdr.rs`

- **วันที่ตรวจ:** 15 ธันวาคม 2026
- **สรุปความรุนแรงที่พบ:** 🔴 P0: **0** | 🟠 P1: **5** | 🟡 P2: **8** | ⚪ สงสัย: **1**
- **ขอบเขตไฟล์ที่ตรวจ (3 ไฟล์หลัก + เทสที่เกี่ยวข้อง):**
  1. [calc.rs](file:///D:/movie-shelf/src-tauri/src/grab/calc.rs) (`src-tauri/src/grab/calc.rs` — 101 บรรทัด)
  2. [full.rs](file:///D:/movie-shelf/src-tauri/src/grab/full.rs) (`src-tauri/src/grab/full.rs` — 134 บรรทัด)
  3. [hdr.rs](file:///D:/movie-shelf/src-tauri/src/grab/hdr.rs) (`src-tauri/src/grab/hdr.rs` — 178 บรรทัด)
  - *ไฟล์เทสที่ตรวจควบคู่ในด่าน 7:* [hdr_tests.rs](file:///D:/movie-shelf/src-tauri/src/grab/hdr_tests.rs) (`src-tauri/src/grab/hdr_tests.rs`), [tests.rs](file:///D:/movie-shelf/src-tauri/src/grab/tests.rs) (`src-tauri/src/grab/tests.rs` เฉพาะส่วนของ `calc` และ `full`)

---

## 1. สรุปบริบทโค้ด

ทั้ง 3 ไฟล์เป็นส่วนหนึ่งของฝั่งหลังบ้าน **Tauri 2 (Rust)** บน **Windows** สำหรับฟีเจอร์แตกเฟรมภาพจากวิดีโอของโปรแกรม Medikammer:
- `calc.rs` เป็นฟังก์ชันคำนวณล้วน (Pure functions) จัดการชื่อไฟล์ภาพ, เวลา, การแกะเลขเฟรม, ที่เก็บภาพ และตัวกรอง `scale` ของ `ffmpeg`
- `full.rs` จัดการแคชภาพเต็มขนาดจริง (PNG) โดยเรียก `ffmpeg` แบบเบื้องหลัง (`spawn_blocking`) ส่งความคืบหน้าผ่าน Tauri `Channel`, สั่งหยุดงาน และกวาดแคช
- `hdr.rs` อ่านค่าสีวิดีโอด้วย `ffprobe` (พร้อม Cache ในหน่วยความจำ), สร้างตัวกรองแปลงสี HDR→SDR สำหรับแสดงผล, คำนวณสูตรแสง PQ/HLG, แปะซับลงภาพ 16-bit และส่งออกภาพ 16-bit/HEIC

---

## 2. คะแนนภาพรวม: **8.0 / 10**

- **`calc.rs` (9.0 / 10):** โค้ดสะอาด อ่านง่าย ไม่มี `.unwrap()` ไม่มี slice ที่เสี่ยง panic มีจุดเล็กน้อยเรื่องชื่อไฟล์จองของ Windows และความแตกต่างของตัวพิมพ์เล็ก-ใหญ่
- **`full.rs` (7.5 / 10):** มีการออกแบบที่ดี (Atomic writing, Job Object ผูก `ffmpeg` ให้ตายตามแอป, `run_ok` กันหลุดโฟลเดอร์) แต่ยังมี **Race Condition (จังหวะทำงานชนกัน)** ของตัวหยุดงานที่แยก 2 Mutex, ลูปอ่าน `stdout` บล็อกการหยุด `ffmpeg`, และการจดจำ `ALLOWED` แคชแม้ตั้งสิทธิ์ไม่สำเร็จ
- **`hdr.rs` (7.5 / 10):** คณิตศาสตร์สี HDR (BT.2408 / PQ / HLG / CICP) เขียนชัดเจนและมีเทสจุดอ้างอิงดีมาก แต่มีบั๊กจริงเรื่อง **จดจำผล `ffprobe` ที่ล้มเหลวลง Cache ถาวร**, **Cache โตไม่จำกัด (Unbounded Growth)** และ **ความเสี่ยงหน่วยความจำเต็ม (OOM)** ใน `overlay16` ถ้าค่าสัดส่วนผืนซับผิดปกติ

---

## 3. ตารางสรุปด่าน 1 ถึง 7

| ด่าน | หัวข้อ | สถานะ | หมายเหตุ |
| :---: | :--- | :---: | :--- |
| **1** | ความปลอดภัย ตัวเลข เวลา และการจัดการ Error | **มีปัญหา** | โค้ดหลักไม่มี `.unwrap()` แต่ `full.rs`/`hdr.rs` ยังไม่เช็ก `ss.is_finite()`, `full.rs` กลบ error ใน `cache_root`, และไฟล์เทสยังมี `.unwrap()` หลายจุด |
| **2** | ข้อมูลและไฟล์ | **มีปัญหา** | `hdr.rs` มี Cache โตไม่จำกัด, คีย์ไม่ normalize ตัวพิมพ์บน Windows, และจำผล error ลง Cache ถาวร; `calc.rs` ยังไม่กรองชื่อจองของ Windows (`CON`, `NUL`) ใน `run_ok` |
| **3** | Concurrency และ Async | **มีปัญหา** | `full.rs` แยก `RUNNING` และ `STOPPED` คนละ `Mutex` ทำให้เกิด Race Condition และไม่ใช้ RAII Drop Guard (ตัวล้างสถานะอัตโนมัติเมื่อจบงาน) |
| **4** | Input Unicode และการแกะข้อความ | **ผ่าน** | การตัดและแกะชื่อไฟล์ใน `calc.rs` ใช้ `strip_prefix`/`rsplit_once`/`split_once` ไม่มีการตัดด้วย byte index ที่เสี่ยงพังกลางอักขระไทย |
| **5** | เครือข่ายและโปรแกรมภายนอก | **มีปัญหา** | ไม่มีส่วนเครือข่าย (ไม่เกี่ยว) · ส่วนโปรแกรมภายนอก (`ffmpeg`/`ffprobe`): `full.rs` ลูปอ่าน `stdout` บล็อกการสั่งหยุดและไม่มี timeout กัน `ffmpeg` ค้าง |
| **6** | Rust Idioms Performance และ API | **มีปัญหา** | จุดปรับเล็กน้อย เช่น `bits_of_pix` สร้าง `String` ใหม่ในลูปทุกครั้งและยังไม่รองรับ `p010le`, และใช้ `!p.exists()` แทน `!p.is_file()` |
| **7** | Test Audit | **มีปัญหา** | เทสหลักแน่นดี แต่ใช้ `.unwrap()` ในเทส, มีเทสเช็กโค้ดด้วย `include_str!` ที่เปราะ, และขาดเทสคุมตัวหยุดงาน `grab_full_stop` / Cache ของ `hdr.rs` / error paths |

---

## 4. บั๊กจริงและจุดเสี่ยง (P0 และ P1)

*(ไม่พบ P0 ที่ทำลายไฟล์หนังต้นฉบับโดยตรง แต่พบจุดเสี่ยงระดับ **P1** จำนวน 5 จุด ที่ส่งผลให้ทำงานผิดพลาด ค้าง หรือกินแรมจนแอปดับได้ในสถานการณ์จริง)*

### 🟠 [P1-1] จดจำผล `ffprobe` ที่ล้มเหลวลง Cache ถาวร + Cache โตไม่จำกัด + คีย์แยกตัวพิมพ์เล็ก-ใหญ่บน Windows
- **ระดับความรุนแรง:** 🟠 **P1 (สูง)** — ทำให้หนัง HDR ถูกจำผิดเป็น SDR สีซีดถาวรจนกว่าจะปิดเปิดแอป + กิน RAM ค้างไม่จำกัด
- **ไฟล์ / ฟังก์ชัน / บรรทัด:** [hdr.rs](file:///D:/movie-shelf/src-tauri/src/grab/hdr.rs#L63-L78) — `color_of` (`static CACHE`)
- **สาเหตุ:**
  1. **Negative Caching ถาวร:** บรรทัด 72–76 เมื่อ `ffprobe` ล้มเหลว (เช่น ไดรฟ์หนังหลุดชั่วคราว, ไฟล์ถูกล็อก, หรือ timeout 30 วินาที) โค้ดแปลงเป็น `ColorInfo::default()` แล้ว **บันทึกลง `CACHE` ทันที** ทำให้แม้ผู้ใช้เสียบไดรฟ์กลับเข้ามาใหม่ โปรแกรมจะจำว่าหนัง HDR 4K เรื่องนั้นเป็นหนัง 8-bit SD (`width: 0, height: 0` → เดาเป็น BT.601) ไปตลอดจนกว่าจะปิดเปิดโปรแกรมใหม่
  2. **Unbounded Growth (โตไม่จำกัด):** `CACHE` เป็น `HashMap` ที่เพิ่มอย่างเดียวไม่มีเพดานและไม่มีการล้าง หากเปิดดูหนังหลายพันเรื่องจะค้างอยู่ใน RAM ตลอด
  3. **Case-sensitive key บน Windows:** ใช้ `movie.to_string_lossy().to_string()` ตรงๆ ทำให้ `D:\Movie.mkv` กับ `d:\movie.mkv` (หรือ `D:/Movie.mkv`) ถูกเก็บซ้ำหลายช่อง
- **ตัวอย่าง Input ที่ทำให้พัง:** เปิดหน้าเฟรมตอน External HDD กำลังหมุนตื่นไม่ทัน (`ffprobe` timeout) → `color_of` แคช `ColorInfo::default()` ไว้ → กดลองใหม่หลัง HDD พร้อมแล้ว หนัง HDR ก็ยังถูกมองเป็น SDR สีซีดตลอดไป
- **วิธีแก้:**
  - บันทึกลง `CACHE` เฉพาะกรณีที่ `ffprobe` สำเร็จและ parse JSON ได้จริงเท่านั้น (ถ้าล้มให้คืน `ColorInfo::default()` โดยไม่แคช)
  - Normalize คีย์ให้เป็นรูปแบบเดียวกันบน Windows (เช่น แปลง `/` เป็น `\` และ `.to_lowercase()` เหมือน `calc::same_path`)
  - จำกัดขนาด Cache (เช่น สูงสุด 500 รายการ ถ้าเต็มให้ล้างหรือสุ่ม/วนลบรายการเก่า)

### 🟠 [P1-2] Race Condition ของตัวหยุดงานใน `full.rs` (แยก 2 Mutex และไม่มี Drop Guard)
- **ระดับความรุนแรง:** 🟠 **P1 (สูง)** — เสี่ยงเลขงานค้างในสถานะหยุด ทำให้งานใหม่ในอนาคตถูกตัดจบทันที
- **ไฟล์ / ฟังก์ชัน / บรรทัด:** [full.rs](file:///D:/movie-shelf/src-tauri/src/grab/full.rs#L22-L25), [L79](file:///D:/movie-shelf/src-tauri/src/grab/full.rs#L79), [L103-L104](file:///D:/movie-shelf/src-tauri/src/grab/full.rs#L103-L104), [L110-L112](file:///D:/movie-shelf/src-tauri/src/grab/full.rs#L110-L112) — `grab_full`, `grab_full_stop`
- **สาเหตุ:**
  1. แยก `RUNNING` และ `STOPPED` เป็น `Mutex` 2 ตัวคนละตัว ใน `grab_full_stop` มีการเช็ก `running(job)` แล้วปล่อยล็อก ก่อนจะไปล็อก `STOPPED` เพื่อใส่ `job` — ถ้า `grab_full` จบงานพอดีในเสี้ยววินาทีระหว่างนั้นและรัน `r.remove(&job); s.remove(&job);` ไปก่อน `job` จะถูกใส่ค้างใน `STOPPED` ตลอดกาล และหากหน้าจอรีเฟรชแล้วเริ่มเลข `job` เดิมซ้ำ งานใหม่จะถูกตัดจบตั้งแต่วินาทีแรก
  2. การลบ `job` ออกจาก `RUNNING`/`STOPPED` อยู่ที่บรรทัด 103–104 หลัง `.await` หาก Future ของคำสั่ง Tauri ถูกยกเลิกกลางทาง เลข `job` จะค้างใน `RUNNING` ตลอดไป
- **ตัวอย่าง Input ที่ทำให้พัง:** ผู้ใช้กดสลับช่วงเฟรมเร็วๆ จน `grab_full_stop(1)` ชนกับจังหวะที่งาน `job = 1` จบพอดี → รีโหลดหน้าจอแล้วเริ่มงาน `job = 1` ใหม่ → งานใหม่โดน `stopped(1) == true` สั่ง `child.kill()` ทันที
- **วิธีแก้:** รวมสถานะ `running` และ `stopped` ให้อยู่ใน `struct` เดียวใต้ `Mutex` เดียว (แบบ `Jobs` ใน `trick.rs`), ล้างค่าเก่าของ `job` ใน `stopped` ตอนเริ่มงานใหม่, และใช้ RAII Drop Guard ภายใน `spawn_blocking` เพื่อล้างสถานะอัตโนมัติทุกกรณี

### 🟠 [P1-3] `grab_full` บล็อกอยู่ที่ลูปอ่าน `stdout` ทำให้สั่งหยุด `ffmpeg` ไม่ได้ทันที และไม่มี Timeout
- **ระดับความรุนแรง:** 🟠 **P1 (สูง)** — โปรเซส `ffmpeg` ค้างกิน CPU/ดิสก์ต่อเนื่องเมื่อไฟล์เสียหรือ seek ช้า และกดยกเลิกไม่หยุดทันที
- **ไฟล์ / ฟังก์ชัน / บรรทัด:** [full.rs](file:///D:/movie-shelf/src-tauri/src/grab/full.rs#L85-L95) — `grab_full`, `grab_full_stop`
- **สาเหตุ:** ลูป `for line in BufReader::new(stdout).lines()` จะหยุดรอจนกว่า `ffmpeg` จะส่งข้อความขึ้นบรรทัดใหม่ จึงจะวนมาตรวจ `if stopped(job)` ได้ หาก `ffmpeg` กำลัง seek ไฟล์ 4K ขนาดใหญ่บนฮาร์ดดิสก์ช้าๆ หรือค้างที่เฟรมเสีย คำสั่ง `grab_full_stop` จะไม่สามารถฆ่าโปรเซส `ffmpeg` ได้ทันที แถมไม่มีเพดานเวลา (timeout) จึงอาจกิน CPU/thread ค้างตลอดไป
- **ตัวอย่าง Input ที่ทำให้พัง:** เปิดไฟล์หนังที่มีจุดเสียหรือ seek ช้ามาก แล้วผู้ใช้กดเปลี่ยนช่วงเวลาหรือปิดหน้าเฟรม → `ffmpeg` ตัวเก่ายังวิ่งค้างกินทรัพยากรเบื้องหลังไม่หยุด
- **วิธีแก้:** เก็บตัวควบคุมการสั่งปิดโปรเซสลูก (เช่น PID หรือ kill handle ที่ผูกกับ `job`) ไว้ใน `struct` ใต้ `Mutex` เดียวกัน เพื่อให้ `grab_full_stop(job)` สั่ง kill โปรเซส `ffmpeg` ได้ทันที (ซึ่งจะปิด pipe และปลดล็อก `BufReader::lines()` ทันที) และควรพิจารณา timeout กันค้างถาวรด้วย

### 🟠 [P1-4] ความเสี่ยงหน่วยความจำเต็ม (OOM) ใน `overlay16` เมื่อสัดส่วนผืนซับ (`OvGeo`) ผิดปกติ
- **ระดับความรุนแรง:** 🟠 **P1 (สูง)** — เสี่ยงจองแรมระดับหลายสิบ GB จนโปรแกรมแครชทันทีหากค่า `cw`/`ch` หลุดมาเป็น 0 หรือ 1
- **ไฟล์ / ฟังก์ชัน / บรรทัด:** [hdr.rs](file:///D:/movie-shelf/src-tauri/src/grab/hdr.rs#L142-L148) — `overlay16`
- **สาเหตุ:**
  ```rust
  let (sx, sy) = (w as f64 / g.cw.max(1) as f64, h as f64 / g.ch.max(1) as f64);
  let (nw, nh) = (((sub.width() as f64 * sx).round() as u32).max(1), ((sub.height() as f64 * sy).round() as u32).max(1));
  let sub = if (nw, nh) != (sub.width(), sub.height()) { crate::app::imgresize::rgba(&sub, nw, nh, ...) } else { sub };
  ```
  หาก Frontend ส่ง `g.cw = 0` หรือ `1` (เช่น หน้าจอยังวัดขนาดผืนซับไม่เสร็จ) แต่ภาพฐาน `base` เป็น 4K (`3840x2160`) และภาพซับกว้าง `1920` พิกเซล ค่า `nw` จะพุ่งเป็น `1920 * 3840 = 7,372,800` พิกเซล ส่งผลให้ `imgresize::rgba` จองหน่วยความจำระดับหลายสิบ GB จนโปรแกรมแครช (OOM)
- **ตัวอย่าง Input ที่ทำให้พัง:** `base` = `3840x2160`, `sub` = `1920x200`, `OvGeo { x: 0, y: 0, cw: 0, ch: 0 }`
- **วิธีแก้:** ดัก `if g.cw == 0 || g.ch == 0 { return Err("ขนาดผืนซับไม่ถูกต้อง".into()); }` และตั้งเพดานขนาด `nw`/`nh` (เช่น ไม่เกิน `w.saturating_mul(4)` และไม่เกิน `16_384` พิกเซล) ก่อนเรียก `imgresize::rgba`

### 🟠 [P1-5] `cache_root` กลบ Error ตอนสร้างโฟลเดอร์/เปิดสิทธิ์ Asset Protocol แล้วจำค่า `ALLOWED` ค้างไว้
- **ระดับความรุนแรง:** 🟠 **P1 (สูง)** — ทำให้หน้าจอโหลดรูปแคชไม่ได้ถาวรจนกว่าจะปิดเปิดแอป หากไดรฟ์แคชไม่พร้อมในครั้งแรก
- **ไฟล์ / ฟังก์ชัน / บรรทัด:** [full.rs](file:///D:/movie-shelf/src-tauri/src/grab/full.rs#L38-L45) — `cache_root`
- **สาเหตุ:**
  ```rust
  let _ = std::fs::create_dir_all(&root);
  let _ = app.asset_protocol_scope().allow_directory(&root, true);
  *a = Some(root.clone());
  ```
  หากผู้ใช้ตั้งโฟลเดอร์แคชไว้ที่ไดรฟ์อื่น (เช่น `E:\cache`) แล้วไดรฟ์นั้นยังไม่พร้อมใช้งานในครั้งแรกที่เรียก `cache_root` ทั้ง `create_dir_all` และ `allow_directory` จะล้มเหลวเงียบๆ แต่บรรทัด 43 ยังจำ `*a = Some(root.clone())` ไว้ ทำให้หลังจากเสียบไดรฟ์กลับเข้ามาแล้ว โค้ดจะข้ามบล็อก `if` นี้ไปเลยและไม่เปิดสิทธิ์ `allow_directory` ให้อีก ส่งผลให้หน้าจอโหลดรูปแคชไม่ได้ (403/blocked)
- **ตัวอย่าง Input ที่ทำให้พัง:** ตั้ง `cache_dir = "E:\\cache"` → เปิดโปรแกรมตอนยังไม่ได้เสียบไดรฟ์ `E:` → เสียบไดรฟ์ `E:` แล้วกดแตกเฟรม → ภาพเต็มไม่ขึ้นบนจอเพราะ asset protocol ยังไม่ได้รับสิทธิ์
- **วิธีแก้:** เช็กผลลัพธ์ของ `create_dir_all` และ `allow_directory` ให้สำเร็จก่อนจึงค่อยอัปเดต `*a = Some(root.clone())` (หรือคืน `Err` พร้อมข้อความบอก path ที่สร้าง/เปิดสิทธิ์ไม่ได้)

### ⚪ [สงสัย — ต้องดูไฟล์เพิ่ม] การรับค่า `ss: f64` จาก Frontend โดยไม่เช็ก `is_finite()`
- **ระดับความรุนแรง:** ⚪ **สงสัย (ต้องตรวจ `vidframes.rs` เพิ่ม)** — อาจทำให้ `ffmpeg` รับค่า `NaN`/`inf` ถ้าปลายทางไม่ได้ดักไว้
- **ไฟล์ / ฟังก์ชัน / บรรทัด:** [full.rs#L76-L85](file:///D:/movie-shelf/src-tauri/src/grab/full.rs#L76-L85) (`grab_full`), [hdr.rs#L162-L163](file:///D:/movie-shelf/src-tauri/src/grab/hdr.rs#L162-L163) (`frame_png16`)
- **หมายเหตุ:** ทั้งสองจุดส่ง `ss: f64` เข้า `crate::video::vidframes::seek_args` โดยตรงโดยยังไม่ได้เช็ก `ss.is_finite()` (ดัก `NaN`/`Infinity`) แนะนำให้ตรวจใน `vidframes.rs` เพิ่ม หรือดัก `!ss.is_finite()` ตั้งแต่ทางเข้า `grab_full` และ `frame_png16` เลยเพื่อความชัวร์ตามกฎด่าน 1

---

## 5. จุดปรับสไตล์และโครงสร้าง (P2)

1. **[calc.rs#L93-L95](file:///D:/movie-shelf/src-tauri/src/grab/calc.rs#L93-L95) (`run_ok`):** ยังไม่ได้กรองชื่อจองของระบบ Windows (`CON`, `PRN`, `AUX`, `NUL`, `COM1`..`COM9`, `LPT1`..`LPT9`) ซึ่งผ่านเงื่อนไข `is_ascii_alphanumeric()` ควรเพิ่มการดักชื่อจองเหล่านี้ไว้เพื่อกัน path ผิดปกติบน Windows
2. **[calc.rs#L56](file:///D:/movie-shelf/src-tauri/src/grab/calc.rs#L56) (`parse_frame_of`):** ใช้ `name.strip_prefix(stem)` แบบสนตัวพิมพ์เล็ก-ใหญ่ (case-sensitive) หากไฟล์ภาพบน Windows ถูกเปลี่ยนตัวพิมพ์ชื่อไฟล์จะหาไม่เจอ (ต่างจาก `same_path` ที่ไม่สนตัวพิมพ์)
3. **[calc.rs#L74-L77](file:///D:/movie-shelf/src-tauri/src/grab/calc.rs#L74-L77) (`same_path`):** ถ้า path หนึ่งมาจาก `std::fs::canonicalize()` บน Windows จะมีคำนำหน้า `\\?\` ทำให้เทียบกับ path ปกติแล้วได้ `false` ควร `.strip_prefix(r"\\?\")` ก่อนเทียบ
4. **[full.rs#L82](file:///D:/movie-shelf/src-tauri/src/grab/full.rs#L82) (`grab_full`):** ใช้ `!p.exists()` เปลี่ยนเป็น `!p.is_file()` เพื่อกันกรณีได้รับ path ของโฟลเดอร์แทนไฟล์หนัง
5. **[hdr.rs#L55-L58](file:///D:/movie-shelf/src-tauri/src/grab/hdr.rs#L55-L58) (`bits_of_pix`):**
   - `format!("p{b}")` จอง Heap (`String`) 4 ครั้งทุกการเรียก สามารถใช้ array คงที่ `[(16, "p16"), (12, "p12"), (10, "p10"), (9, "p9")]` แทนได้
   - รูปแบบพิกเซล 10-bit แบบ `p010le` / `p010be` (เจอบ่อยบน Windows/HEVC) จะหลุดเงื่อนไข `"p10"` แล้วคืน `8` แทน `10` ควรเพิ่มการตรวจ `"p010"` (และ `"p016"`/`"p012"` ถ้าต้องการ)
6. **[hdr.rs#L50](file:///D:/movie-shelf/src-tauri/src/grab/hdr.rs#L50) (`parse_color`):** เปลี่ยน `v as u32` เป็น `u32::try_from(v).unwrap_or(0)` เพื่อไม่ให้ตัดบิตเงียบ
7. **[hdr.rs#L114-L125](file:///D:/movie-shelf/src-tauri/src/grab/hdr.rs#L114-L125) (`pq`, `hlg`):** เป็น `pub fn` ที่รับ `f64` ควรดัก `if !nits.is_finite() { return 0.0; }` และ `if !e.is_finite() { return 0.0; }` เพราะ `f64::clamp` คืน `NaN` เมื่อ input เป็น `NaN`
8. **[hdr.rs#L166](file:///D:/movie-shelf/src-tauri/src/grab/hdr.rs#L166) (`frame_png16`):** ข้อความ error `"ถอดภาพเฟรม HDR จากไฟล์หนังไม่ได้"` ยังไม่ได้แนบชื่อไฟล์หรือรายละเอียด `stderr` ช่วยไล่บั๊ก

---

## 6. จุดโหว่ของเทส (Test Audit)

1. **ใช้ `.unwrap()` ในไฟล์เทส (ขัดกฎ Zero Tolerance ด่าน 1):**
   - [hdr_tests.rs](file:///D:/movie-shelf/src-tauri/src/grab/hdr_tests.rs): บรรทัด `10, 14, 16, 70, 72`
   - [tests.rs](file:///D:/movie-shelf/src-tauri/src/grab/tests.rs) (ส่วนของ `calc`/`full`): บรรทัด `53, 54, 55, 57, 168, 263, 266, 268, 271`
   - *แนวทางแก้:* เปลี่ยนเป็น `.expect("เหตุผลที่ต้องไม่พัง...")` หรือให้ฟังก์ชันเทสคืน `Result<(), Box<dyn std::error::Error>>` แล้วใช้ `?`
2. **เทสเช็กโค้ดด้วย `include_str!` เปราะบาง:**
   - [hdr_tests.rs#L94-L97](file:///D:/movie-shelf/src-tauri/src/grab/hdr_tests.rs#L94-L97) (`color_probe_skips_cover_art`) ใช้ `include_str!("hdr.rs").contains("\"-select_streams\", COLOR_STREAM,")` ถ้า `cargo fmt` ตัดขึ้นบรรทัดใหม่เทสนี้จะพังทันที ควรแยกฟังก์ชัน `probe_args(movie: &Path) -> Vec<OsString>` แล้วเทสจากค่าที่คืนจริง (เหมือน `full_args`)
3. **เคสขอบและ Error Path ที่ยังขาดเทสคุม:**
   - `full.rs`: ยังไม่มีเทสคุมสถานะ `RUNNING`/`STOPPED` ตอนกดหยุดแล้วเริ่ม `job` เดิมใหม่ (regression test สำหรับ P1-2) และเทส `ss = f64::NAN`
   - `hdr.rs`: ยังไม่มีเทสคุม `color_of` (ไม่แคชผล error, normalize คีย์, และเพดานขนาด cache), `overlay16` กรณี PNG เสียหรือ `OvGeo { cw: 0, ch: 0 }`, `pq(f64::NAN)`/`hlg(f64::NAN)`, และ `bits_of_pix("p010le")`
   - `calc.rs`: ยังไม่มีเทส `run_ok("CON")`/`run_ok("NUL")` และ `same_path` กรณีมี `\\?\` prefix

---

## 7. Actionable Checklist (สำหรับส่งให้ AI ลงมือแก้)

> **ข้อกำหนด:** แก้เฉพาะรายการด้านล่าง ห้ามรีแฟกเตอร์นอกรายการ ห้ามเปลี่ยน public API ที่ไม่จำเป็น และห้ามเพิ่ม crate ใหม่

1. **[P1] แก้ Cache ใน `hdr.rs` ไม่ให้แคชผลล้มเหลว + จำกัดขนาด + Normalize คีย์**
   - **ไฟล์:** `src-tauri/src/grab/hdr.rs`, `src-tauri/src/grab/hdr_tests.rs`
   - **ฟังก์ชัน:** `color_of` (และแยก helper `cache_key`, `cache_insert`, `probe_args`)
   - **สิ่งที่ต้องเปลี่ยน:** แยกฟังก์ชัน `probe_args(movie: &Path) -> Vec<OsString>`, บันทึกลง `CACHE` เฉพาะเมื่อ `ffprobe` สำเร็จและ parse JSON ได้เท่านั้น, normalize คีย์ให้ไม่สนตัวพิมพ์เล็ก-ใหญ่และ `/` vs `\` บน Windows, และจำกัดจำนวนสูงสุดใน `CACHE` (เช่น 500 รายการ)
   - **ผลที่ต้องได้:** `ffprobe` ล้มเหลวจะไม่ถูกจำค้างถาวร, Cache ไม่โตเกินเพดาน, และเทส `color_probe_skips_cover_art` ตรวจจาก `probe_args` แทน `include_str!`
   - **ชื่อเทสที่ต้องเพิ่ม:** `color_cache_normalizes_key_caps_size_and_skips_errors`

2. **[P1] รวม `RUNNING` และ `STOPPED` ใน `full.rs` ใต้ Mutex เดียว + Drop Guard + สั่ง Kill โปรเซสได้ทันที**
   - **ไฟล์:** `src-tauri/src/grab/full.rs`, `src-tauri/src/grab/tests.rs`
   - **ฟังก์ชัน:** `grab_full`, `grab_full_stop` (และเพิ่ม `struct FullJobs` + RAII Guard)
   - **สิ่งที่ต้องเปลี่ยน:** รวม `RUNNING` และ `STOPPED` ไว้ใน `Mutex<FullJobs>` เดียว, ล้างสถานะเก่าตอนเริ่ม `job`, ใช้ Drop Guard ล้างสถานะใน `spawn_blocking`, และให้ `grab_full_stop` สั่ง kill โปรเซสลูก `ffmpeg` ที่กำลังรันอยู่ได้ทันทีโดยไม่ต้องรอ `stdout` พ่นบรรทัดใหม่ พร้อมเช็ก `!ss.is_finite()` และ `!p.is_file()`
   - **ผลที่ต้องได้:** ไม่มี Race Condition ค้างใน `STOPPED`, สั่งหยุดระหว่าง `ffmpeg` ทำงานหนักหยุดได้ทันที, และดัก `NaN`/`Infinity` กับ path โฟลเดอร์ตั้งแต่ต้นทาง
   - **ชื่อเทสที่ต้องเพิ่ม:** `full_jobs_stop_and_restart_same_id_does_not_cancel_new_job`

3. **[P1] ป้องกัน OOM ใน `overlay16` และดัก `NaN`/`Infinity` ใน `hdr.rs`**
   - **ไฟล์:** `src-tauri/src/grab/hdr.rs`, `src-tauri/src/grab/hdr_tests.rs`
   - **ฟังก์ชัน:** `overlay16`, `pq`, `hlg`, `frame_png16`, `bits_of_pix`, `parse_color`
   - **สิ่งที่ต้องเปลี่ยน:** ใน `overlay16` คืน `Err` เมื่อ `g.cw == 0 || g.ch == 0` และตรวจเพดานขนาด `nw`/`nh` ก่อน resize; ดัก `!is_finite()` ใน `pq`, `hlg`, และ `frame_png16`; เปลี่ยน `bits_of_pix` ไม่ให้ allocate `String` และรองรับ `"p010"`; ใช้ `u32::try_from` ใน `parse_color`
   - **ผลที่ต้องได้:** ไม่เกิด OOM จากค่า `OvGeo` ผิดปกติ, ไม่คืน `NaN`, และอ่าน 10-bit `p010le` ถูกต้อง
   - **ชื่อเทสที่ต้องเพิ่ม:** `overlay16_rejects_zero_canvas_and_bad_png`, `pq_hlg_handle_non_finite_and_p010_is_10bit`

4. **[P1] แก้ `cache_root` ไม่ให้จดจำ `ALLOWED` เมื่อสร้างโฟลเดอร์หรือเปิดสิทธิ์ไม่สำเร็จ**
   - **ไฟล์:** `src-tauri/src/grab/full.rs`
   - **ฟังก์ชัน:** `cache_root`
   - **สิ่งที่ต้องเปลี่ยน:** ตรวจผลลัพธ์ของ `std::fs::create_dir_all(&root)` และ `app.asset_protocol_scope().allow_directory(&root, true)` ก่อนอัปเดต `*a = Some(root.clone())` (หากล้มให้คืน `Err` พร้อมระบุ path)
   - **ผลที่ต้องได้:** หากไดรฟ์แคชยังไม่พร้อมในครั้งแรก จะไม่ล็อกสถานะ `ALLOWED` ค้างจนเปิดสิทธิ์รอบถัดไปไม่ได้
   - **ชื่อเทสที่ต้องเพิ่ม:** *(ตรวจสอบผ่าน `cargo clippy` และเทส integration ของ Tauri ถ้ามี)*

5. **[P2 / Test Audit] ปิดช่องชื่อจอง Windows ใน `calc.rs` และลบ `.unwrap()` ออกจากไฟล์เทส**
   - **ไฟล์:** `src-tauri/src/grab/calc.rs`, `src-tauri/src/grab/hdr_tests.rs`, `src-tauri/src/grab/tests.rs`
   - **ฟังก์ชัน:** `run_ok`, `same_path`, และฟังก์ชันเทสทั้งหมดใน `hdr_tests.rs` + ส่วน `calc`/`full` ใน `tests.rs`
   - **สิ่งที่ต้องเปลี่ยน:** กรองชื่อจอง Windows (`CON`, `PRN`, `AUX`, `NUL`, `COM1`..`COM9`, `LPT1`..`LPT9`) ใน `run_ok`, ตัด prefix `\\?\` ใน `same_path`, และเปลี่ยน `.unwrap()` ในไฟล์เทสที่เกี่ยวข้องเป็น `.expect("...")` หรือ `?`
   - **ผลที่ต้องได้:** `run_ok` ปฏิเสธชื่ออุปกรณ์จองของ Windows และไม่มี `.unwrap()` เหลือในส่วนเทสของ 3 ไฟล์นี้
   - **ชื่อเทสที่ต้องเพิ่ม:** `run_ok_rejects_windows_reserved_names`, `same_path_handles_extended_prefix`

### คำสั่งตรวจสอบหลังแก้ (ต้องผ่าน 0 warning)
```bash
cargo fmt
cargo clippy --all-targets --all-features -- -D warnings
cargo test --all-features
cargo audit
```

### 8. มุมมองที่อาจตกหล่น & ไอเดียต่อยอด (Blind Spots & Nice-to-Have)
- **ย้ายโฟลเดอร์แคชแล้ว แคชเก่าในที่เดิมอาจค้างกินพื้นที่ (`full.rs`):** ตอนเปิดแอป โปรแกรมกวาดเฉพาะโฟลเดอร์ `grab` ใน `cache_root` ปัจจุบัน ถ้าผู้ใช้เปลี่ยน `cache_dir` จากไดรฟ์ C ไปไดรฟ์ D แคชเก่าที่ค้างอยู่ในที่เดิมจะไม่ถูกตามไปลบ ควรล้างแคชที่เดิมตอนกดเปลี่ยนที่เก็บแคชด้วย
- **หนัง Dolby Vision Profile 5 ที่ไม่มีป้าย `smpte2084` (`hdr.rs`):** ตอนนี้ `hdr` เช็กแค่ `smpte2084` และ `arib-std-b67` ถ้าเจอไฟล์ Dolby Vision (เช่น Profile 5 ที่ใช้สีแบบ IPTPQc2) ภาพบนจออาจออกสีม่วง/เขียวเพี้ยน ควรเช็ก `side_data_list` ของ `ffprobe` เพิ่มเพื่อรู้ว่าเป็น DV และแจ้งเตือนหรือจัดการสีให้ถูก
- **Cache สีไม่รู้ตัวเมื่อเปลี่ยนไฟล์หนังชื่อเดิม (`hdr.rs`):** ถ้าเอาไฟล์ใหม่ชื่อเดิมมาวางทับ (เช่น อัปเกรดจาก 1080p SDR เป็น 4K HDR) `color_of` ยังจำค่าสีเดิมจนกว่าจะปิดเปิดแอป ควรผูกคีย์กับ `(ขนาดไฟล์ + mtime)` แบบที่ `trick.rs` ทำ
- **ล็อก `-threads 4` ตายตัวใน `full_args` (`full.rs`):** เครื่องที่มีหลายคอร์ (8–16 คอร์) อาจแตกภาพ 4K ช้ากว่าที่ควร หากปรับตาม `available_parallelism() / 2` (ขั้นต่ำ 2–4 เธรด) จะเร็วขึ้นชัดเจนโดยยังไม่ทำให้คอมค้าง


---

## ชุดที่ 2: `mod.rs`, `names.rs` (+ `names_tests.rs`), `png16.rs` (+ `png16_tests.rs`)

- **วันที่ตรวจ:** 15 ธันวาคม 2026
- **สรุปความรุนแรงที่พบ:** 🔴 P0: **0** | 🟠 P1: **4** | 🟡 P2: **7** | ⚪ สงสัย: **0**
- **ขอบเขตไฟล์ที่ตรวจ (5 ไฟล์หลัก/เทส + ส่วนของ `mod.rs` ใน `tests.rs`):**
  1. [mod.rs](file:///D:/movie-shelf/src-tauri/src/grab/mod.rs) (`src-tauri/src/grab/mod.rs` — 221 บรรทัด)
  2. [names.rs](file:///D:/movie-shelf/src-tauri/src/grab/names.rs) (`src-tauri/src/grab/names.rs` — 100 บรรทัด)
  3. [names_tests.rs](file:///D:/movie-shelf/src-tauri/src/grab/names_tests.rs) (`src-tauri/src/grab/names_tests.rs` — 157 บรรทัด)
  4. [png16.rs](file:///D:/movie-shelf/src-tauri/src/grab/png16.rs) (`src-tauri/src/grab/png16.rs` — 55 บรรทัด)
  5. [png16_tests.rs](file:///D:/movie-shelf/src-tauri/src/grab/png16_tests.rs) (`src-tauri/src/grab/png16_tests.rs` — 36 บรรทัด)
  - *ไฟล์เทสเพิ่มเติมของ `mod.rs`:* [tests.rs](file:///D:/movie-shelf/src-tauri/src/grab/tests.rs#L65-L135) (`src-tauri/src/grab/tests.rs` บรรทัด 65–135)

---

### 1. สรุปบริบทโค้ด

ทั้ง 3 โมดูลเป็นส่วนจัดการข้อมูลหลัก ชื่อไฟล์ และการเข้ารหัสภาพ 16-bit ของฝั่งหลังบ้าน **Tauri 2 (Rust)** บน **Windows**:
- `mod.rs` กำหนดโครงสร้างค่าตั้ง (`FrameImg`), ข้อมูลหัวใจ (`FrameLike`), รายการภาพที่บันทึก (`SavedFrame`), การรวมรายการในคลังกับไฟล์จริงบนดิสก์ (`merge_saved`, `grab_saved`) และคำสั่งกดหัวใจ (`set_frame_like`)
- `names.rs` ตรวจชื่อหนังชนกันก่อนบันทึก (`clashes`, `grab_clash`) และย้าย/เปลี่ยนชื่อโฟลเดอร์กับไฟล์ภาพเฟรมตามชื่อหนังใหม่แบบไม่เขียนทับ (`rename_frames`, `remap_saved`)
- `png16.rs` เข้ารหัสภาพ RGB 16-bit เป็นไฟล์ PNG 16-bit พร้อมแทรกก้อนข้อมูลสี `cICP` (PNG ฉบับที่ 3) และมีตัวอ่าน `cICP` สำหรับเทส

---

### 2. คะแนนภาพรวม: **8.3 / 10**

- **`mod.rs` (8.0 / 10):** โครงสร้างข้อมูลและ backward compatibility (`#[serde(default)]`, `skip_serializing_if`) ทำได้ดีมาก แต่ `set_frame_like` ยังไม่ rollback ค่าใน RAM เมื่อ `lib.save()` ล้มเหลว และ `grab_saved` ทำ File I/O แบบ synchronous ซึ่งเสี่ยงทำให้หน้าจอกระตุก/ค้างบนไดรฟ์ช้า
- **`names.rs` (8.5 / 10):** ออกแบบการย้ายแบบไม่เขียนทับรอบคอบดีมาก มีจุดเสี่ยงเรื่อง byte-index slicing ใน `renamed_file`, การกลบ error ตอนล็อกใน `clashes_now` และรายละเอียดการเปลี่ยนแค่ตัวพิมพ์บน Windows
- **`png16.rs` (8.5 / 10):** โค้ดสั้น กระชับ และเทส `png16_tests.rs` ไม่มี `.unwrap()` เลย (ยอดเยี่ยม!) แต่ยังมีช่อง Integer Overflow ใน `read_cicp` และมีการ `.clone()` บัฟเฟอร์ภาพ 16-bit ทั้งภาพ (~50 MB สำหรับ 4K) โดยไม่จำเป็นใน `png16_bytes`

---

### 3. ตารางสรุปด่าน 1 ถึง 7

| ด่าน | หัวข้อ | สถานะ | หมายเหตุ |
| :---: | :--- | :---: | :--- |
| **1** | ความปลอดภัย ตัวเลข เวลา และการจัดการ Error | **มีปัญหา** | `png16.rs` (`read_cicp`) มีจุดเสี่ยง Integer Overflow; `names.rs` ใช้ `&name[old_stem.len()..]` และกลบ error ตอนล็อกใน `clashes_now`; ไฟล์เทส `names_tests.rs` และ `tests.rs` ยังใช้ `.unwrap()` |
| **2** | ข้อมูลและไฟล์ | **มีปัญหา** | `mod.rs` (`set_frame_like`) ไม่ rollback สถานะในหน่วยความจำถ้า `lib.save()` ล้มเหลว; `FrameImg::sanitized` เช็ก path `cache_dir` ยังไม่กรองตัวอักษรไดรฟ์กับ UNC ว่าง |
| **3** | Concurrency และ Async | **มีปัญหา** | `mod.rs` (`grab_saved`) เป็น sync Tauri command ที่สแกนโฟลเดอร์ + อ่าน metadata ของไฟล์ทุกภาพบน main thread เสี่ยงทำหน้าจอค้างถ้าไดรฟ์ช้า/หลับ |
| **4** | Input Unicode และการแกะข้อความ | **ผ่าน** | การจัดการชื่อไฟล์ภาษาไทยและแท็กซับใช้เมธอดมาตรฐาน (ยกเว้นจุด slice ที่แนะนำให้เปลี่ยนเป็น `strip_prefix` ใน `names.rs`) |
| **5** | เครือข่ายและโปรแกรมภายนอก | **ไม่เกี่ยว** | ทั้ง 3 ไฟล์ไม่ได้เรียกเครือข่ายหรือโปรแกรมภายนอก (`ffmpeg`/`ffprobe`) |
| **6** | Rust Idioms Performance และ API | **มีปัญหา** | `png16_bytes` ทำ `img.clone()` กินแรมเพิ่ม ~50 MB ต่อเฟรม 4K โดยไม่จำเป็น; `FrameImg::sanitized` ใช้ `keys().next().cloned().unwrap_or_default()` แทน `pop_first()` |
| **7** | Test Audit | **มีปัญหา** | `png16_tests.rs` สะอาดดี (ไม่มี `.unwrap()`), แต่ `names_tests.rs` ใช้ `.unwrap()` 15+ จุด และยังขาดเทส error path / เคสขอบหลายจุด |

---

### 4. บั๊กจริงและจุดเสี่ยง (P0 และ P1)

*(ไม่พบ P0 ที่ทำลายไฟล์หนังต้นฉบับ แต่พบจุดเสี่ยงระดับ **P1** จำนวน 4 จุด)*

#### 🟠 [P1-1] `set_frame_like` ไม่ Rollback สถานะในหน่วยความจำเมื่อ `lib.save()` ล้มเหลว
- **ระดับความรุนแรง:** 🟠 **P1 (สูง)** — ข้อมูลใน RAM ไม่ตรงกับหน้าจอและดิสก์ อาจเผลอบันทึกข้อมูลที่เคยแจ้งว่าล้มเหลวลงไฟล์ภายหลัง
- **ไฟล์ / ฟังก์ชัน / บรรทัด:** [mod.rs](file:///D:/movie-shelf/src-tauri/src/grab/mod.rs#L151-L161) — `set_frame_like`
- **สาเหตุ:** โค้ดแก้ไข `m.likes` ใน `LibraryStore` ตั้งแต่บรรทัด 153–156 แล้วค่อยเรียก `lib.save()?` ที่บรรทัด 158 หากบันทึกไฟล์ลงดิสก์ล้มเหลว (เช่น ดิสก์เต็ม หรือไฟล์ถูกล็อก) คำสั่งจะคืน `Err` กลับหน้าจอโดยไม่ส่งอีเวนต์ `movie-updated` แต่ข้อมูลในหน่วยความจำ (`LibraryStore`) ถูกเปลี่ยนไปแล้ว ทำให้หน้าจอกับข้อมูลในคลังไม่ตรงกัน และหากมีการเซฟเรื่องอื่นทีหลัง ค่าที่ล้มเหลวจะถูกเขียนลงไฟล์ตามไปด้วย
- **ตัวอย่าง Input ที่ทำให้พัง:** ผู้ใช้กดหัวใจเฟรมขณะไดรฟ์เก็บคลังเต็ม → แอปแจ้งว่าบันทึกไม่ได้ → แต่ใน RAM กดหัวใจไปแล้ว พอแก้ไขเรื่องอื่นแล้วเซฟ หัวใจที่ล้มเหลวกลับโผล่มาเอง
- **วิธีแก้:** เก็บสำเนา `prev = m.likes.clone()` ก่อนแก้ใน `update_movie` และถ้า `lib.save()` คืน `Err(e)` ให้ย้อนคืน `m.likes = prev` ก่อนส่ง `Err(e)` กลับไป

#### 🟠 [P1-2] `grab_saved` ทำงาน File I/O แบบ Synchronous บน Main Thread เสี่ยงทำให้หน้าจอค้าง
- **ระดับความรุนแรง:** 🟠 **P1 (สูง)** — หน้าต่างแอปค้างขณะอ่านโฟลเดอร์/ไฟล์บน External HDD ที่หลับอยู่หรือไดรฟ์เครือข่าย
- **ไฟล์ / ฟังก์ชัน / บรรทัด:** [mod.rs](file:///D:/movie-shelf/src-tauri/src/grab/mod.rs#L202-L211) — `grab_saved` (เรียก `found_in` และ `merge_saved` ที่เรียก `Path::is_file()` + `std::fs::metadata()`)
- **สาเหตุ:** ใน Tauri 2 คำสั่ง `#[tauri::command]` ที่ไม่ใช่ `async fn` จะรันบน Main UI Thread การเรียก `read_dir` + เช็ก `is_file()` + อ่าน `metadata()` ทีละไฟล์สำหรับภาพเฟรมทั้งหมดของหนัง (อาจมีหลายร้อยไฟล์) บน External HDD ที่กำลังหลับอยู่ หรือ NAS/โฟลเดอร์เครือข่าย จะทำให้หน้าต่างโปรแกรมค้างจนกว่าดิสก์จะตอบกลับ
- **ตัวอย่าง Input ที่ทำให้พัง:** เปิดแท็บเฟรมของหนังที่เก็บภาพไว้ 300 ภาพบน External HDD ที่เพิ่งเข้าโหมดประหยัดพลังงาน → หน้าจอ UI ค้าง 3–5 วินาที
- **วิธีแก้:** เปลี่ยน `grab_saved` เป็น `pub async fn` แล้วโยนงานอ่านโฟลเดอร์ (`found_in` + `merge_saved`) เข้า `tauri::async_runtime::spawn_blocking` และเปลี่ยน `lib.movies.lock().ok()?` ที่บรรทัด 209 ให้คืน `Err("อ่านคลังหนังไม่ได้")` แทนการกลบ error เงียบ

#### 🟠 [P1-3] Integer Overflow และ Bounds Check ไม่ครบใน `png16::read_cicp`
- **ระดับความรุนแรง:** 🟠 **P1 (สูง — เฉพาะโหมดเทสตอนนี้)** — เสี่ยง panic หรือวนลูปไม่รู้จบเมื่ออ่านไฟล์ PNG ผิดรูปที่ก้อนยาวเกินจริง
- **ไฟล์ / ฟังก์ชัน / บรรทัด:** [png16.rs](file:///D:/movie-shelf/src-tauri/src/grab/png16.rs#L45-L55) — `read_cicp` *(ปัจจุบันติด `#[cfg(test)]`)*
- **สาเหตุ:**
  1. บรรทัด 52: `i += 12 + len;` หากไฟล์ PNG ผิดรูปมีค่า `len` ใหญ่ระดับ `u32::MAX` จะเกิด arithmetic overflow (panic ใน debug หรือวนลูปไม่รู้จบใน release บนระบบ 32-bit / ค่า `i` ล้น)
  2. บรรทัด 50: ก้อน `cICP` ขนาด 4 ไบต์ต้องใช้พื้นที่ทั้งหมด `16` ไบต์ (length 4 + type 4 + data 4 + CRC 4) แต่โค้ดเช็กแค่ `i + 12 <= png.len()` และไม่ได้เช็กหัวไฟล์ `png[..8] == SIG` ก่อนเริ่มอ่านที่ `i = 8`
- **ตัวอย่าง Input ที่ทำให้พัง:** ไบต์ PNG ผิดรูปที่ก้อนแรกใส่ความยาว `0xFFFF_FFFF` (`u32::MAX`)
- **วิธีแก้:** เช็ก `if png.len() < 8 || png[..8] != SIG { return None; }`, เช็ก `i.checked_add(16).is_some_and(|end| end <= png.len())` สำหรับ `cICP`, และเลื่อนตำแหน่งด้วย `i = i.checked_add(12)?.checked_add(len)?;`

#### 🟠 [P1-4] Byte-index Slicing ใน `names::renamed_file` เสี่ยง Panic หาก `parse_frame_of` เปลี่ยนพฤติกรรมในอนาคต
- **ระดับความรุนแรง:** 🟠 **P1 (สูง — ความเสี่ยงแฝง)** — เสี่ยง panic กลางอักขระ Unicode หากอนาคตปรับ `parse_frame_of` ให้ไม่สนตัวพิมพ์เล็ก-ใหญ่
- **ไฟล์ / ฟังก์ชัน / บรรทัด:** [names.rs](file:///D:/movie-shelf/src-tauri/src/grab/names.rs#L44-L47) — `renamed_file`
- **สาเหตุ:** โค้ดใช้ `&name[old_stem.len()..]` โดยพึ่งพาข้อสมมติภายในของ `calc::parse_frame_of` ว่าต้องตรงตัวพิมพ์และ byte length เท่ากันเป๊ะ หากมีการแก้ `parse_frame_of` ให้ไม่สนตัวพิมพ์เล็ก-ใหญ่บน Windows (เช่น ตัวอักษร Unicode ที่ความยาวไบต์เปลี่ยนเมื่อแปลงตัวพิมพ์) บรรทัดนี้จะ **panic ทันที**
- **ตัวอย่าง Input ที่ทำให้พัง:** หาก `parse_frame_of` รองรับ case-insensitive ในอนาคต และชื่อไฟล์มีอักขระที่ความยาวไบต์ต่างจาก `old_stem`
- **วิธีแก้:** ใช้ `let rest = name.strip_prefix(old_stem)?; Some(format!("{new_stem}{rest}"))` แทนการ slice ด้วย byte index ตรงๆ (ปลอดภัย 100% ไม่มีวัน panic)

---

### 5. จุดปรับสไตล์และโครงสร้าง (P2)

1. **[png16.rs#L14](file:///D:/movie-shelf/src-tauri/src/grab/png16.rs#L14) (`png16_bytes`):** `image::DynamicImage::ImageRgb16(img.clone()).write_to(...)` ทำการ `.clone()` บัฟเฟอร์ภาพทั้งภาพ (4K 16-bit ≈ **50 MB**) โดยไม่จำเป็น สามารถใช้ `image::codecs::png::PngEncoder::new(&mut buf).write_image(img.as_raw(), img.width(), img.height(), image::ExtendedColorType::Rgb16)` เข้ารหัสจาก `&ImageBuffer` ได้โดยตรงแบบไม่เสียแรมเพิ่ม
2. **[mod.rs#L82](file:///D:/movie-shelf/src-tauri/src/grab/mod.rs#L82) (`FrameImg::sanitized`):** เปลี่ยน `while self.hdr_pick.len() > 5000 { let k = self.hdr_pick.keys().next().cloned().unwrap_or_default(); self.hdr_pick.remove(&k); }` เป็น `while self.hdr_pick.len() > 5000 { self.hdr_pick.pop_first(); }` สั้นกว่า ไม่ต้อง clone และไม่มี `unwrap_or_default()`
3. **[mod.rs#L78-L79](file:///D:/movie-shelf/src-tauri/src/grab/mod.rs#L78-L79) (`FrameImg::sanitized`):**
   - `c.as_bytes()[0]` ยังไม่ได้เช็ก `.is_ascii_alphabetic()` (ค่าอย่าง `"1:\\cache"` หลุดผ่านได้)
   - `c.starts_with("\\\\")` ยอมรับ `"\\\\"` เปล่าๆ ที่ไม่มีชื่อเครื่อง/แชร์
   - `!c.contains("..")` จะปฏิเสธชื่อโฟลเดอร์ที่มีจุดสองจุดติดกันแบบถูกกฎหมาย เช่น `D:\cache..v2` เปลี่ยนไปเช็ก `!Path::new(c).components().any(|p| matches!(p, std::path::Component::ParentDir))` จะแม่นกว่า
4. **[mod.rs#L196-L199](file:///D:/movie-shelf/src-tauri/src/grab/mod.rs#L196-L199) (`found_in`):** ควรเช็ก `e.file_type().is_ok_and(|t| t.is_file())` กันกรณีมีโฟลเดอร์ย่อยที่ชื่อบังเอิญตรงรูปแบบชื่อไฟล์เฟรม
5. **[names.rs#L24-L34](file:///D:/movie-shelf/src-tauri/src/grab/names.rs#L24-L34) (`clashes_now`, `grab_clash`):** กลบ error เมื่อ `Mutex` ถูก poison (`.ok()` / `.unwrap_or_default()`) ทำให้คืน `vec![]` เหมือนไม่มีชื่อชน ทั้งที่จริงอ่านคลังไม่ได้ หากเป็นไปได้ควร log หรือส่ง error แทนการคืนค่าว่าง
6. **[names.rs#L52](file:///D:/movie-shelf/src-tauri/src/grab/names.rs#L52) (`rename_frames`):** ใช้ `.unwrap_or_default()` (ได้ `""`) กรณีไม่มี `file_stem` ต่างจาก `calc::save_dir` ที่ fallback เป็น `"video"`
7. **[names.rs#L57-L63](file:///D:/movie-shelf/src-tauri/src/grab/names.rs#L57-L63) (`rename_frames`):** กรณีเปลี่ยนเฉพาะตัวพิมพ์เล็ก-ใหญ่บน Windows (เช่น `movie.mkv` → `Movie.mkv`) ตัวแปร `same` เป็น `true` จึงข้ามการเปลี่ยนชื่อโฟลเดอร์ `movie frames` ไป ทำให้ชื่อโฟลเดอร์บนดิสก์ยังเป็นตัวพิมพ์เดิมไม่ตรงกับ `new_dir` ที่รายงานใน `out.moved`

---

### 6. จุดโหว่ของเทส (Test Audit)

1. **ใช้ `.unwrap()` ในไฟล์เทส (ขัดกฎ Zero Tolerance ด่าน 1):**
   - [names_tests.rs](file:///D:/movie-shelf/src-tauri/src/grab/names_tests.rs): บรรทัด `8, 40, 42, 44, 47, 63, 64, 65, 66, 67, 68, 69, 75, 136, 138` (15 จุด)
   - [tests.rs](file:///D:/movie-shelf/src-tauri/src/grab/tests.rs) (ส่วนของ `mod.rs`): บรรทัด `99, 101, 104, 109, 110, 112, 113` (7 จุด)
   - *ชมเชย:* [png16_tests.rs](file:///D:/movie-shelf/src-tauri/src/grab/png16_tests.rs) ไม่มี `.unwrap()` เลย แต่บรรทัด 12 และ 22 ใช้ `.unwrap_or_default()` ซึ่งถ้า `png16_bytes` ล้มจะไปพังที่บรรทัดอื่นแทน แนะนำเปลี่ยนเป็น `.expect("png16_bytes ต้องเข้ารหัสสำเร็จ")`
2. **เคสขอบและ Error Path ที่ยังขาดเทสคุม:**
   - `mod.rs`: ขาดเทส `FrameImg::sanitized` กรณี `hdr_pick` เกิน 5,000 รายการ, กรณี `cache_dir` เป็น `"1:\\cache"` หรือ `"\\\\"`, และกรณี `merge_saved` มีไฟล์นามสกุลต่างกันของเฟรมเดียวกัน
   - `names.rs`: ขาดเทส `rename_frames` กรณีเปลี่ยนแค่ตัวพิมพ์เล็ก-ใหญ่ และกรณีย้ายโฟลเดอร์สำเร็จแต่เปลี่ยนชื่อไฟล์ข้างในไม่สำเร็จ (แขน `if at != old_dir` บรรทัด 76)
   - `png16.rs`: ขาดเทส `read_cicp` กับก้อน PNG ที่ `len = u32::MAX` หรือไฟล์สั้นกว่า 16 ไบต์ และ `insert_cicp` ที่ก้อนแรกไม่ใช่ `IHDR` หรือยาวไม่เท่ากับ 13

---

### 7. Actionable Checklist (ชุดที่ 2 — สำหรับส่งให้ AI ลงมือแก้)

> **ข้อกำหนด:** แก้เฉพาะรายการด้านล่าง ห้ามรีแฟกเตอร์นอกรายการ ห้ามเปลี่ยน public API ที่ไม่จำเป็น และห้ามเพิ่ม crate ใหม่

1. **[P1] เพิ่ม Rollback ใน `set_frame_like` และเปลี่ยน `grab_saved` เป็น Async `spawn_blocking`**
   - **ไฟล์:** `src-tauri/src/grab/mod.rs`, `src-tauri/src/grab/tests.rs`
   - **ฟังก์ชัน:** `set_frame_like`, `grab_saved`, `found_in`
   - **สิ่งที่ต้องเปลี่ยน:** ใน `set_frame_like` เก็บ `prev_likes` ก่อนแก้แล้วคืนค่าเดิมหาก `lib.save()` ล้ม; เปลี่ยน `grab_saved` เป็น `pub async fn` โดยโยน `found_in` + `merge_saved` เข้า `spawn_blocking` และไม่กลบ lock error ที่ `lib.movies.lock()`; เช็ก `is_file()` ใน `found_in`
   - **ผลที่ต้องได้:** สถานะใน RAM ไม่เพี้ยนเมื่อเซฟล้ม, UI ไม่ค้างตอนเปิดแท็บเฟรมบนไดรฟ์ช้า
   - **ชื่อเทสที่ต้องเพิ่ม:** `merge_saved_dedups_same_frame_and_tag`

2. **[P1] ป้องกัน Integer Overflow ใน `png16::read_cicp` และตัด `.clone()` ภาพ 16-bit ใน `png16_bytes`**
   - **ไฟล์:** `src-tauri/src/grab/png16.rs`, `src-tauri/src/grab/png16_tests.rs`
   - **ฟังก์ชัน:** `png16_bytes`, `read_cicp`
   - **สิ่งที่ต้องเปลี่ยน:** ใช้ `PngEncoder::new(&mut buf).write_image(...)` แทน `DynamicImage::ImageRgb16(img.clone()).write_to(...)`; ใน `read_cicp` เช็ก PNG signature, เช็ก `i.checked_add(16)`, และใช้ `checked_add` เลื่อน `i`; เปลี่ยน `.unwrap_or_default()` ใน `png16_tests.rs` เป็น `.expect(...)`
   - **ผลที่ต้องได้:** ไม่คัดลอกบัฟเฟอร์ภาพ ~50 MB ตอนเซฟ 4K และ `read_cicp` ไม่ล้น/ไม่ค้างเมื่อเจอไฟล์ PNG เสีย
   - **ชื่อเทสที่ต้องเพิ่ม:** `read_cicp_rejects_overflowing_and_truncated_chunks`

3. **[P1] เลิกใช้ Byte-index Slicing ใน `names::renamed_file`**
   - **ไฟล์:** `src-tauri/src/grab/names.rs`, `src-tauri/src/grab/names_tests.rs`
   - **ฟังก์ชัน:** `renamed_file`
   - **สิ่งที่ต้องเปลี่ยน:** เปลี่ยน `&name[old_stem.len()..]` เป็น `name.strip_prefix(old_stem)?`
   - **ผลที่ต้องได้:** ไม่มีโอกาส panic จาก byte index และเพิ่มเทสครอบคลุมแขน `at != old_dir` เมื่อย้ายไฟล์ข้างในไม่สำเร็จ
   - **ชื่อเทสที่ต้องเพิ่ม:** `rename_records_moved_folder_when_inner_file_rename_fails`

4. **[P2 / Test Audit] ปรับ `FrameImg::sanitized` และลบ `.unwrap()` ออกจาก `names_tests.rs` + `tests.rs` (ส่วน `mod.rs`)**
   - **ไฟล์:** `src-tauri/src/grab/mod.rs`, `src-tauri/src/grab/names_tests.rs`, `src-tauri/src/grab/tests.rs`
   - **ฟังก์ชัน:** `FrameImg::sanitized` และฟังก์ชันเทสที่เกี่ยวข้อง
   - **สิ่งที่ต้องเปลี่ยน:** ใช้ `self.hdr_pick.pop_first()` แทน `keys().next().cloned().unwrap_or_default()`, เช็ก `c.as_bytes()[0].is_ascii_alphabetic()` และ `Component::ParentDir` ใน `cache_dir`; เปลี่ยน `.unwrap()` ทั้งหมดใน `names_tests.rs` และส่วน `mod.rs` ของ `tests.rs` เป็น `.expect("...")` หรือ `?`
   - **ผลที่ต้องได้:** `cache_dir` กรอง path ผิดรูปแม่นยำขึ้น และไม่มี `.unwrap()` เหลือในเทสชุดนี้
   - **ชื่อเทสที่ต้องเพิ่ม:** `frame_img_sanitized_caps_hdr_pick_and_rejects_bad_drive`

### คำสั่งตรวจสอบหลังแก้ (ต้องผ่าน 0 warning)
```bash
cargo fmt
cargo clippy --all-targets --all-features -- -D warnings
cargo test --all-features
cargo audit
```

### 8. มุมมองที่อาจตกหล่น & ไอเดียต่อยอด (Blind Spots & Nice-to-Have)
- **รายการผี (`exists: false`) สะสมในคลังเมื่อผู้ใช้ลบภาพเองใน Explorer (`mod.rs`):** `merge_saved` แสดงรายการที่ไฟล์หายไปแล้วเป็น `exists: false` แต่ยังไม่มีปุ่ม/ระบบเก็บกวาดรายการที่ไฟล์หายออกจาก `Movie.frames_saved` ใช้ไปนานๆ ข้อมูลคลังจะบวมด้วยรายการเก่าที่ลบไปแล้ว
- **PNG 16-bit ข้ามการบีบ `oxipng` เงียบๆ (`png16.rs`):** คนที่เปิด `png_optimize` ในหน้าตั้งค่ามักเข้าใจว่า PNG 16-bit จะถูกบีบด้วย แต่ตอนนี้ข้ามไปเงียบๆ — ถ้าตั้ง `oxipng` แบบ `StripChunks::None` (ไม่ลบ `cICP`) จะลดขนาดไฟล์ PNG 16-bit 4K (ที่ปกติใหญ่ 20–35 MB) ลงได้ 15–30% โดยที่สี HDR อยู่ครบทุกบิต
- **เปลี่ยนชื่อหนังเฉพาะตัวพิมพ์เล็ก-ใหญ่บน Windows (`names.rs`):** บน Windows โฟลเดอร์ `godzilla frames` กับ `Godzilla frames` ถือเป็นชื่อเดียวกัน โค้ดปัจจุบันจึงข้ามการเปลี่ยนชื่อโฟลเดอร์ไป ทำให้ชื่อโฟลเดอร์บนดิสก์ไม่ตรงกับชื่อหนังใหม่ (แก้ได้ด้วยการย้ายผ่านชื่อชั่วคราว 1 ขั้น)


---

## ชุดที่ 3: `pngopt.rs` (+ `pngopt_tests.rs`), `save.rs`, `sheet.rs` (+ `sheet_tests.rs`)

- **วันที่ตรวจ:** 15 ธันวาคม 2026
- **สรุปความรุนแรงที่พบ:** 🔴 P0: **0** | 🟠 P1: **6** | 🟡 P2: **8** | ⚪ สงสัย: **0**
- **ขอบเขตไฟล์ที่ตรวจ (5 ไฟล์หลัก/เทส + ส่วนของ `save.rs` ใน `tests.rs`):**
  1. [pngopt.rs](file:///D:/movie-shelf/src-tauri/src/grab/pngopt.rs) (`src-tauri/src/grab/pngopt.rs` — 15 บรรทัด)
  2. [pngopt_tests.rs](file:///D:/movie-shelf/src-tauri/src/grab/pngopt_tests.rs) (`src-tauri/src/grab/pngopt_tests.rs` — 33 บรรทัด)
  3. [save.rs](file:///D:/movie-shelf/src-tauri/src/grab/save.rs) (`src-tauri/src/grab/save.rs` — 312 บรรทัด)
  4. [sheet.rs](file:///D:/movie-shelf/src-tauri/src/grab/sheet.rs) (`src-tauri/src/grab/sheet.rs` — 105 บรรทัด)
  5. [sheet_tests.rs](file:///D:/movie-shelf/src-tauri/src/grab/sheet_tests.rs) (`src-tauri/src/grab/sheet_tests.rs` — 18 บรรทัด)
  - *ไฟล์เทสเพิ่มเติมของ `save.rs`:* [tests.rs](file:///D:/movie-shelf/src-tauri/src/grab/tests.rs#L176-L201) (`src-tauri/src/grab/tests.rs` บรรทัด 176–201 และ 304–316)

---

### 1. สรุปบริบทโค้ด

ทั้ง 3 โมดูลเป็นส่วนส่งออกและบันทึกไฟล์ภาพของฝั่งหลังบ้าน **Tauri 2 (Rust)** บน **Windows**:
- `pngopt.rs` บีบอัดไฟล์ PNG แบบไม่เสียคุณภาพ (Lossless) ด้วย `oxipng` ระดับ 2
- `save.rs` เป็นหัวใจของการบันทึก/คัดลอกเฟรม (ทั้ง 8-bit SDR และ 16-bit HDR/10-bit), วางซับข้อความ/ซับรูป, ตรวจชื่อหนังชน, แปลงฟอร์แมต (`png`/`jpg`/`webp`/`heic`/`tiff`), เขียนไฟล์แบบไม่ทับ และจดรายการลงคลัง (`LibraryStore`)
- `sheet.rs` สร้างภาพสรุปทั้งเรื่อง (Contact Sheet) โดยถอดภาพเล็กกระจายทั้งเรื่องด้วย `ffmpeg` ส่งกลับหน้าจอเป็น data URL และรับภาพที่หน้าจอประกอบเสร็จมาเขียนลงโฟลเดอร์เฟรมแบบไม่ทับไฟล์เดิม

---

### 2. คะแนนภาพรวม: **8.0 / 10**

- **`pngopt.rs` (9.0 / 10):** สั้น กระชับ ปลอดภัย ไม่มี `.unwrap()` ทั้งโค้ดหลักและไฟล์เทส มีจุดปรับเล็กน้อยเรื่องการสำเนาหน่วยความจำเมื่อบีบแล้วไม่เล็กลง
- **`save.rs` (7.5 / 10):** ลอจิกแยกแทร็กซับ (`pick_tag`), รองรับหลายฟอร์แมต และไม่เขียนทับไฟล์เดิมออกแบบมาดีมาก แต่ยังมีจุดเสี่ยงเรื่อง OOM ใน `overlay_sub`, การกลบ error สำคัญหลายจุด (`lib.save()`, `lib.movies.lock()`, และ `bg` base64 เสียแล้วแอบเซฟภาพไม่มีซับ), ไม่จำกัดจำนวน `items` และ `cache_ok` สนตัวพิมพ์เล็ก-ใหญ่บน Windows
- **`sheet.rs` (7.5 / 10):** การคำนวณเวลา `shot_times` และไม่ทับไฟล์เดิมทำได้ดี แต่ `grab_sheet_frames` วนเรียก `ffmpeg` สูงสุด 100 รอบแบบยกเลิกไม่ได้ และ `grab_sheet_save` ยังไม่จำกัดขนาดข้อมูล `data` / ขนาดภาพที่ส่งมาจากหน้าจอ

---

### 3. ตารางสรุปด่าน 1 ถึง 7

| ด่าน | หัวข้อ | สถานะ | หมายเหตุ |
| :---: | :--- | :---: | :--- |
| **1** | ความปลอดภัย ตัวเลข เวลา และการจัดการ Error | **มีปัญหา** | `save.rs` กลบ error เงียบใน `lib.save()`, `lib.movies.lock()` และ `unb64` ของซับรูป (`bg`); `tests.rs` ส่วนของ `save.rs` ยังมี `.unwrap()` 12 จุด |
| **2** | ข้อมูลและไฟล์ | **มีปัญหา** | `overlay_sub` และ `grab_sheet_save` เสี่ยง OOM จาก input ขนาดผิดปกติ; `cache_ok` ใช้ `strip_prefix` แบบสนตัวพิมพ์บน Windows และไม่ `canonicalize` กัน symlink |
| **3** | Concurrency และ Async | **มีปัญหา** | `grab_sheet_frames` และ `grab_save` ทำงานหนักหลายสิบถึงร้อยรอบใน `spawn_blocking` โดยไม่มีกลไกยกเลิก (Cancellation) เมื่อผู้ใช้ปิดหน้าต่าง |
| **4** | Input Unicode และการแกะข้อความ | **ผ่าน** | การจัดการชื่อไฟล์และแท็กซับปลอดภัย ไม่มี byte-index slicing |
| **5** | เครือข่ายและโปรแกรมภายนอก | **มีปัญหา** | ไม่มีส่วนเครือข่าย (ไม่เกี่ยว) · โปรแกรมภายนอก (`ffmpeg`): `frame_png` และ `grab_sheet_frames` ใช้ `run_tool_timeout` ดีแล้ว แต่ไม่ยกเลิกกลางคันได้และไม่แนบ stderr ในข้อความ error |
| **6** | Rust Idioms Performance และ API | **มีปัญหา** | `save.rs` ถอดรหัสพิกเซล PNG 4K ทั้งภาพแค่เพื่ออ่าน `(w, h)` ทั้งที่ไม่ได้คัดลอก; มี `write_new` ซ้ำกันใน `save.rs` และ `sheet.rs` |
| **7** | Test Audit | **มีปัญหา** | `pngopt_tests.rs` และ `sheet_tests.rs` สะอาดไม่มี `.unwrap()`, แต่ `sheet_tests.rs` มีแค่ 2 เทส (ขาด error path เยอะ) และส่วน `save.rs` ใน `tests.rs` ยังมี `.unwrap()` 12 จุด |

---

### 4. บั๊กจริงและจุดเสี่ยง (P0 และ P1)

*(ไม่พบ P0 ที่ทำลายไฟล์หนังต้นฉบับ แต่พบจุดเสี่ยงระดับ **P1** จำนวน 6 จุด)*

#### 🟠 [P1-1] ความเสี่ยงหน่วยความจำเต็ม (OOM) ใน `save::overlay_sub` เมื่อ `OvGeo` ผิดปกติ
- **ระดับความรุนแรง:** 🟠 **P1 (สูง)** — เสี่ยงจองแรมระดับหลายสิบ GB จนโปรแกรมแครชทันทีหาก `cw`/`ch` เป็น 0 หรือ 1
- **ไฟล์ / ฟังก์ชัน / บรรทัด:** [save.rs](file:///D:/movie-shelf/src-tauri/src/grab/save.rs#L156-L163) — `overlay_sub`
- **สาเหตุ:** เหมือนกับ `hdr::overlay16` ในชุดที่ 1 — ใช้ `g.cw.max(1)` ทำให้หากหน้าจอส่ง `cw: 0` บนภาพ 4K (`3840x2160`) กับภาพซับกว้าง `1920` พิกเซล ค่า `nw` จะพุ่งเป็น `7,372,800` พิกเซลก่อนเรียก `imgresize::rgba`
- **ตัวอย่าง Input ที่ทำให้พัง:** `base` = `3840x2160`, `sub` = `1920x200`, `OvGeo { x: 0, y: 0, cw: 0, ch: 0 }`
- **วิธีแก้:** ดัก `if g.cw == 0 || g.ch == 0 { return Err("ขนาดผืนซับไม่ถูกต้อง".into()); }` และจำกัดเพดานขนาด `nw`/`nh` (เช่น ไม่เกิน `w.saturating_mul(4).min(16_384)`)

#### 🟠 [P1-2] `grab_save` กลบ Error สำคัญ 3 จุด (ซับรูปหายเงียบ / ข้ามตรวจชื่อชน / บันทึกรายการลงคลังล้มเงียบ)
- **ระดับความรุนแรง:** 🟠 **P1 (สูง)** — ภาพที่ตั้งใจบันทึกพร้อมซับอาจถูกเซฟแบบ **ไม่มีซับ** โดยไม่แจ้งเตือน, ข้ามการตรวจชื่อหนังชน, และรายการที่จดในคลังหายเมื่อปิดแอป
- **ไฟล์ / ฟังก์ชัน / บรรทัด:** [save.rs#L218](file:///D:/movie-shelf/src-tauri/src/grab/save.rs#L218), [L253](file:///D:/movie-shelf/src-tauri/src/grab/save.rs#L253), [L305-L307](file:///D:/movie-shelf/src-tauri/src/grab/save.rs#L305-L307) — `grab_save`
- **สาเหตุ:**
  1. **ซับรูปหายเงียบ (L253):** `unb64(...).ok()` แปลง error ของ base64 เป็น `None` ทำให้หากข้อมูลซับรูปที่ส่งมามีปัญหา โค้ดจะตกไปแขน `_ => Ok(base)` (L277) แล้วบันทึกภาพ **ไม่มีซับ** พร้อมตอบ `status: "saved"` และตั้งชื่อไฟล์ว่ามีซับ (`sub tha`) ทั้งที่ภาพจริงไม่มีซับ!
  2. **ข้ามตรวจชื่อชน (L218):** `lib.movies.lock().map(...).unwrap_or_default()` หาก lock ถูก poison จะได้ `paths` ว่างแล้วข้ามการตรวจชื่อหนังชนไปเลย
  3. **เซฟคลังล้มเงียบ (L306):** `let _ = lib.save();` หากเขียนไฟล์คลังไม่สำเร็จ โค้ดไม่แจ้งเตือนและยังยิง `movie-updated` ไปหน้าจอ พอปิดเปิดโปรแกรมใหม่รายการที่บันทึกไว้จะหาย
- **ตัวอย่าง Input ที่ทำให้พัง:** หน้าจอส่ง `it.ov = Some(...)` คู่กับ `bg[i] = Some("data:image/png;base64,!!!เสีย")` → ได้ไฟล์ `Movie ... frame 10 sub tha.png` ที่ไม่มีซับอยู่บนภาพเลย
- **วิธีแก้:**
  - หาก `it.ov.is_some()` แต่ไม่มี `bg[i]` หรือ `unb64` ล้มเหลว ให้ถือว่าเฟรมนั้น `fail(...)` ห้ามเซฟภาพเปล่าแทน
  - เปลี่ยน L218 ให้ใช้ `.map_err(|_| "อ่านคลังหนังไม่ได้")?`
  - ตรวจสอบผล `lib.save()` ที่ L306 (หากล้มให้คืน error หรือ log + rollback ไม่ยิง `movie-updated` ปลอม)

#### 🟠 [P1-3] `grab_save` ไม่จำกัดจำนวน `req.items` และยกเลิกกลางคันไม่ได้
- **ระดับความรุนแรง:** 🟠 **P1 (สูง)** — หากส่งคำขอบันทึกจำนวนมากจะรันค้างยาวในเบื้องหลังและหยุดไม่ได้
- **ไฟล์ / ฟังก์ชัน / บรรทัด:** [save.rs#L225-L243](file:///D:/movie-shelf/src-tauri/src/grab/save.rs#L225-L243) — `grab_save`
- **สาเหตุ:** ตรวจแค่ `req.items.is_empty()` แต่ไม่จำกัดเพดาน (เช่น `calc::MAX_FRAMES`) และไม่มีธงยกเลิก (Cancellation) ขณะที่แต่ละเฟรมอาจเรียก `ffmpeg` ได้สูงสุด 90 วินาที
- **ตัวอย่าง Input ที่ทำให้พัง:** Frontend ส่ง `items` 500 เฟรมที่อยู่นอกแคช → ผู้ใช้ปิดหน้าเฟรมแล้วแต่เบื้องหลังยังรัน `ffmpeg` และเขียนไฟล์ลงดิสก์ต่อจนครบ
- **วิธีแก้:** จำกัดจำนวน `req.items.len() <= calc::MAX_FRAMES as usize` (คืน `Err` ถ้าเกิน) และพิจารณาเพิ่มกลไกยกเลิกงานสำหรับชุดบันทึกขนาดใหญ่

#### 🟠 [P1-4] `cache_ok` ใช้ `strip_prefix` แบบสนตัวพิมพ์เล็ก-ใหญ่บน Windows และไม่ตรวจ Symlink
- **ระดับความรุนแรง:** 🟠 **P1 (สูง)** — บน Windows อาจพลาดแคช (Cache Miss) จนต้องถอด `ffmpeg` ใหม่ทุกเฟรม และไม่กัน Symlink/Junction
- **ไฟล์ / ฟังก์ชัน / บรรทัด:** [save.rs#L142-L144](file:///D:/movie-shelf/src-tauri/src/grab/save.rs#L142-L144) — `cache_ok`
- **สาเหตุ:** `p.strip_prefix(root)` เปรียบเทียบแบบตรงตัวอักษร (case-sensitive) และไม่รวมตัวคั่น `/` กับ `\` แถมไม่ใช้ `canonicalize()` ตรวจไฟล์จริง ทำให้ถ้าหน้าจอส่ง path ที่ตัวพิมพ์ไดรฟ์ต่างกัน (`c:\...` vs `C:\...`) แคชจะใช้ไม่ได้ หรือหากมี Symlink ภายในโฟลเดอร์แคชจะหลุดการตรวจ `Component::Normal`
- **ตัวอย่าง Input ที่ทำให้พัง:** `root = "C:\\Users\\PKH\\grab"`, `p = "c:\\Users\\PKH\\grab\\r1\\5.png"` → `cache_ok` คืน `false`
- **วิธีแก้:** เรียก `std::fs::canonicalize(root)` และ `std::fs::canonicalize(p)` ก่อนเทียบ `cp.starts_with(&cr)` (ควบคู่กับการตรวจ `Component::Normal` บน relative path)

#### 🟠 [P1-5] `grab_sheet_frames` วนเรียก `ffmpeg` สูงสุด 100 รอบต่อเนื่องโดยยกเลิกไม่ได้
- **ระดับความรุนแรง:** 🟠 **P1 (สูง)** — หากผู้ใช้ปิดหน้าต่างภาพสรุปกลางคัน `ffmpeg` จะยังถูกรันซ้ำอีกหลายสิบรอบกิน CPU/ดิสก์ไปเรื่อยๆ
- **ไฟล์ / ฟังก์ชัน / บรรทัด:** [sheet.rs#L48-L67](file:///D:/movie-shelf/src-tauri/src/grab/sheet.rs#L48-L67) — `grab_sheet_frames`
- **สาเหตุ:** ลูป `for (i, t) in shot_times(duration, count)` เรียก `ffmpeg` ทีละภาพ (สูงสุด `MAX_SHOTS = 100` รอบ, รอบละ timeout 60 วินาที) โดยไม่มีคำสั่ง/ธงหยุดงาน (Cancellation token)
- **ตัวอย่าง Input ที่ทำให้พัง:** ผู้ใช้กดสร้างภาพสรุป 10×10 (100 ภาพ) บนหนัง 4K แล้วเปลี่ยนใจกดปิดหน้าต่างทันที → เบื้องหลังยังรัน `ffmpeg` ครบ 100 ครั้งจนกว่าจะเสร็จ
- **วิธีแก้:** เพิ่มระบบยกเลิกงาน (เช่น `AtomicBool` หรือเลขงาน + `grab_sheet_stop`) และเช็กก่อนรัน `ffmpeg` ในทุกรอบของลูป

#### 🟠 [P1-6] `grab_sheet_save` ไม่จำกัดขนาด `data` / ขนาดภาพที่รับจาก Frontend (เสี่ยง OOM) และไม่ตรวจ `cols`/`rows`
- **ระดับความรุนแรง:** 🟠 **P1 (สูง)** — ข้อมูล base64 หรือภาพขนาดมหึมาอาจทำให้หน่วยความจำเต็ม (OOM) และค่า `cols`/`rows` เป็น 0 ได้ชื่อไฟล์ผิดปกติ
- **ไฟล์ / ฟังก์ชัน / บรรทัด:** [sheet.rs#L71-L84](file:///D:/movie-shelf/src-tauri/src/grab/sheet.rs#L71-L84) — `grab_sheet_save`
- **สาเหตุ:** รับ `data: String` แล้วส่งเข้า `unb64` และ `image::load_from_memory(&bytes)` โดยไม่มีการจำกัดขนาดไบต์ (Unbounded Read) หรือจำกัดขนาดกว้าง×สูงของภาพก่อนถอดรหัส และไม่ได้ตรวจว่า `cols` กับ `rows` อยู่ในช่วง `1..=10`
- **ตัวอย่าง Input ที่ทำให้พัง:** ส่ง `data` ขนาด 500 MB หรือภาพ decompression bomb, หรือส่ง `cols = 0, rows = 0` → เขียนไฟล์ `Movie ภาพสรุป 0x0.png`
- **วิธีแก้:** ตั้งเพดานขนาด `b64.len()` / `bytes.len()` (เช่น ไม่เกิน 100 MB), ตรวจขนาดมิติภาพผ่าน `ImageReader::into_dimensions()` (เช่น ไม่เกิน 16,384 × 16,384) ก่อนถอดรหัสเต็ม, และตรวจ `(1..=10).contains(&cols)` / `(1..=10).contains(&rows)`

---

### 5. จุดปรับสไตล์และโครงสร้าง (P2)

1. **[save.rs#L280-L293](file:///D:/movie-shelf/src-tauri/src/grab/save.rs#L280-L293) (`grab_save`):** ถอดรหัสพิกเซล PNG ทั้งภาพด้วย `image::load_from_memory_with_format(&png, Png)` แม้ตอนบันทึกเป็น `"png"` ที่ไม่ได้คัดลอก (กินเวลาและแรม ~25 MB ต่อเฟรม 4K แค่เพื่อเอา `(w, h)`) สามารถอ่านเฉพาะขนาดจากหัวไฟล์ (`image::ImageReader::with_format(..., Png).into_dimensions()`) เมื่อ `!copy` ได้
2. **[pngopt.rs#L6-L11](file:///D:/movie-shelf/src-tauri/src/grab/pngopt.rs#L6-L11) (`optimize`):** รับ `&[u8]` แล้วคืน `png.to_vec()` เมื่อบีบไม่ได้/ไม่เล็กลง ทำให้สำเนาไฟล์ PNG ขนาดใหญ่ซ้ำโดยไม่จำเป็น หากเปลี่ยนรับ `Vec<u8>` หรือคืน `Option<Vec<u8>>` จะไม่ต้องคัดลอกเมื่อ fallback
3. **[save.rs#L222](file:///D:/movie-shelf/src-tauri/src/grab/save.rs#L222) (`grab_save`) และ [sheet.rs#L52](file:///D:/movie-shelf/src-tauri/src/grab/sheet.rs#L52) (`grab_sheet_frames`):** ใช้ `!movie.exists()` เปลี่ยนเป็น `!movie.is_file()` เพื่อกันกรณีรับ path โฟลเดอร์
4. **[save.rs#L202-L206](file:///D:/movie-shelf/src-tauri/src/grab/save.rs#L202-L206) และ [sheet.rs#L96-L105](file:///D:/movie-shelf/src-tauri/src/grab/sheet.rs#L96-L105) (`write_new`):** โค้ดซ้ำกันระหว่างสองไฟล์ ควรรวมเป็น helper กลางใน `grab` (และหากต้องการความทนทานไฟดับเต็มรูปแบบ ควรเขียนลงไฟล์ชั่วคราวแล้ว `sync_all` + hard-link/rename แบบไม่ทับ)
5. **[sheet.rs#L76-L79](file:///D:/movie-shelf/src-tauri/src/grab/sheet.rs#L76-L79) (`grab_sheet_save`):** เช็กแค่ `head.contains("image/jpeg")` แต่ไม่ได้ตรวจว่าไบต์ภาพที่ `image` ถอดรหัสได้ตรงกับนามสกุลจริงหรือไม่ (ไบต์ PNG ที่ส่งหัว `data:image/jpeg` จะถูกบันทึกเป็นไฟล์ `.jpg` ที่มีไส้ในเป็น PNG) ควรใช้ `ImageReader::new(...).with_guessed_format()` ตรวจชนิดจริงให้ตรงกัน
6. **[save.rs#L147-L153](file:///D:/movie-shelf/src-tauri/src/grab/save.rs#L147-L153) (`frame_png`):** ยังไม่เช็ก `ss.is_finite()` และข้อความ error ยังไม่แนบรายละเอียดจาก `stderr`
7. **[sheet.rs#L53, L62](file:///D:/movie-shelf/src-tauri/src/grab/sheet.rs#L53):** กลบสาเหตุ error จริงของ `probe()` ด้วย `.ok()` และ error `"ถอดภาพที่ {} ไม่ได้"` ยังไม่แนบเวลา `t` หรือข้อความจาก `ffmpeg`
8. **[save.rs#L191-L194](file:///D:/movie-shelf/src-tauri/src/grab/save.rs#L191-L194) (`save_rich`):** เมื่อตั้งค่า `png_optimize = true` และบันทึก 16-bit PNG จะข้าม `pngopt::optimize` เงียบๆ (ซึ่งดีต่อก้อน `cICP` ที่ไม่เสี่ยงโดนตัดทิ้ง) ควรใส่คอมเมนต์อธิบายเหตุผลไว้ให้ชัดเจน

---

### 6. จุดโหว่ของเทส (Test Audit)

1. **สถานะ Zero Tolerance (`.unwrap()`):**
   - *ชมเชย:* [pngopt_tests.rs](file:///D:/movie-shelf/src-tauri/src/grab/pngopt_tests.rs) และ [sheet_tests.rs](file:///D:/movie-shelf/src-tauri/src/grab/sheet_tests.rs) **ไม่มี `.unwrap()` เลย!**
   - *ต้องแก้:* [tests.rs](file:///D:/movie-shelf/src-tauri/src/grab/tests.rs) ส่วนที่เทส `save.rs` (`overlay_sub_scales_to_frame`, `existing_finds_any_extension`, `cache_path_must_stay_inside_cache`) ยังมี `.unwrap()` **12 จุด** (บรรทัด `179, 180, 181, 182, 192, 193, 308, 309, 310, 312, 315`)
2. **เคสขอบและ Error Path ที่ยังขาดเทสคุม:**
   - `save.rs`: ขาดเทส `overlay_sub` กับ `OvGeo { cw: 0, ch: 0 }` / PNG เสีย, ขาดเทส `write_new` ไม่ทับไฟล์ที่มีอยู่แล้ว, และขาดเทส `cache_ok` กรณีตัวพิมพ์ต่างกันบน Windows
   - `sheet.rs`: `sheet_tests.rs` มีแค่ 2 เทส ยังขาดเทส `shot_times` กับค่าลบและ `f64::INFINITY`, เทส `write_new` ไม่ทับไฟล์เดิม, และเทสตรวจความถูกต้องของ `data` / `cols` / `rows` ใน `grab_sheet_save`

---

### 7. Actionable Checklist (ชุดที่ 3 — สำหรับส่งให้ AI ลงมือแก้)

> **ข้อกำหนด:** แก้เฉพาะรายการด้านล่าง ห้ามรีแฟกเตอร์นอกรายการ ห้ามเปลี่ยน public API ที่ไม่จำเป็น และห้ามเพิ่ม crate ใหม่

1. **[P1] ป้องกัน OOM ใน `save::overlay_sub` และแก้การกลบ Error ใน `grab_save`**
   - **ไฟล์:** `src-tauri/src/grab/save.rs`, `src-tauri/src/grab/tests.rs`
   - **ฟังก์ชัน:** `overlay_sub`, `grab_save`
   - **สิ่งที่ต้องเปลี่ยน:** ใน `overlay_sub` คืน `Err` เมื่อ `g.cw == 0 || g.ch == 0` และจำกัดขนาด `nw`/`nh`; ใน `grab_save` คืน `Err` เมื่อ `lib.movies.lock()` ล้ม, ถือว่าเฟรมนั้นล้มหาก `it.ov.is_some()` แต่ถอด `bg[i]` ไม่ได้ (ห้ามเซฟภาพไม่มีซับแทน), จำกัด `req.items.len() <= calc::MAX_FRAMES as usize`, ตรวจผล `lib.save()` แทน `let _ =`, และอ่าน `(w, h)` จากหัวไฟล์ PNG เมื่อ `!copy`
   - **ผลที่ต้องได้:** ไม่เกิด OOM, ซับรูปไม่หายเงียบ, ไม่ข้ามการตรวจชื่อชน และลดการถอดรหัสภาพ 4K ซ้ำซ้อน
   - **ชื่อเทสที่ต้องเพิ่ม:** `overlay_sub_rejects_zero_canvas_and_bad_png`

2. **[P1] ปรับ `save::cache_ok` ให้ใช้ `canonicalize` (รองรับตัวพิมพ์ Windows และกัน Symlink)**
   - **ไฟล์:** `src-tauri/src/grab/save.rs`, `src-tauri/src/grab/tests.rs`
   - **ฟังก์ชัน:** `cache_ok`
   - **สิ่งที่ต้องเปลี่ยน:** ใช้ `std::fs::canonicalize` กับทั้ง `root` และ `p` แล้วตรวจว่า `cp.starts_with(&cr)` ควบคู่กับ `p.is_file()`
   - **ผลที่ต้องได้:** ไม่พลาดแคชจากความต่างของตัวพิมพ์ใหญ่-เล็กบน Windows และกัน Symlink ออกนอกโฟลเดอร์แคช
   - **ชื่อเทสที่ต้องเพิ่ม:** `cache_ok_handles_windows_case_and_blocks_escape`

3. **[P1] เพิ่มการยกเลิกใน `grab_sheet_frames` และจำกัดขนาด/ตรวจสอบภาพใน `grab_sheet_save`**
   - **ไฟล์:** `src-tauri/src/grab/sheet.rs`, `src-tauri/src/grab/sheet_tests.rs`
   - **ฟังก์ชัน:** `grab_sheet_frames`, `grab_sheet_save` (และเพิ่ม helper ตรวจขนาด/ชนิดภาพ + กลไกยกเลิก)
   - **สิ่งที่ต้องเปลี่ยน:** เพิ่มธง/คำสั่งยกเลิกเช็กก่อนรัน `ffmpeg` ทุกรอบใน `grab_sheet_frames`; ใน `grab_sheet_save` จำกัดขนาด `data`/ไบต์ (ไม่เกิน 100 MB), ตรวจขนาดกว้าง×สูงไม่เกิน 16,384 ก่อนถอดรหัสเต็ม, ตรวจว่าชนิดไฟล์ภาพจริงตรงกับ `ext`, และตรวจ `cols`/`rows` ในช่วง `1..=10`; เปลี่ยน `!movie.exists()` เป็น `!movie.is_file()`
   - **ผลที่ต้องได้:** ยกเลิกการสร้างภาพสรุปกลางคันได้ทันที ไม่เสี่ยง OOM และไม่เขียนไฟล์ผิดชนิดหรือชื่อ `0x0`
   - **ชื่อเทสที่ต้องเพิ่ม:** `sheet_save_rejects_oversized_bad_dims_and_mismatched_format`, `shot_times_rejects_negative_and_infinity`

4. **[P2 / Test Audit] รวม `write_new` ที่ซ้ำกันและลบ `.unwrap()` ส่วน `save.rs` ใน `tests.rs`**
   - **ไฟล์:** `src-tauri/src/grab/save.rs`, `src-tauri/src/grab/sheet.rs`, `src-tauri/src/grab/tests.rs`
   - **ฟังก์ชัน:** `write_new` และฟังก์ชันเทสส่วน `save.rs` ใน `tests.rs`
   - **สิ่งที่ต้องเปลี่ยน:** รวม `write_new` เป็นฟังก์ชันกลางในโมดูล `grab` และเปลี่ยน `.unwrap()` ทั้ง 12 จุดในส่วน `save.rs` ของ `tests.rs` เป็น `.expect("...")` หรือ `?`
   - **ผลที่ต้องได้:** ลดโค้ดซ้ำและไม่มี `.unwrap()` เหลือในส่วนเทสของชุดที่ 3

### คำสั่งตรวจสอบหลังแก้ (ต้องผ่าน 0 warning)
```bash
cargo fmt
cargo clippy --all-targets --all-features -- -D warnings
cargo test --all-features
cargo audit
```

### 8. มุมมองที่อาจตกหล่น & ไอเดียต่อยอด (Blind Spots & Nice-to-Have)
- **รายละเอียดของ JPEG / WebP ที่อาจตกหล่น (`save.rs`):** ตอนนี้ `FrameImg::graph_img()` ล็อก `subsampling: "444"` ไว้ตายตัว (ยืมมาจากกราฟเสียงที่ต้องการเส้นตัวหนังสือคมๆ) แต่สำหรับภาพหนังจริง `4:2:0` ให้ไฟล์เล็กกว่าพอสมควรโดยตาแยกแทบไม่ออก แถมยังไม่มีตัวเลือก **Lossless WebP** หรือ **MozJPEG / Progressive JPEG** สำหรับคนที่อยากได้ไฟล์เล็กแต่ชัด
- **คัดลอก (`copy`) เฟรมหนัง HDR ได้ภาพ SDR 8-bit โดยไม่ได้บอกผู้ใช้ (`save.rs`):** โค้ดบังคับ `rich = req.hdr && !copy` เพื่อให้วางลงคลิปบอร์ด Windows ได้ (ซึ่งถูกต้องแล้ว) แต่ควรมีแจ้งเตือนเล็กๆ บนหน้าจอตอนกดคัดลอกหนัง HDR ว่า *"คัดลอกเป็นภาพ SDR 8-bit สำหรับคลิปบอร์ด"* ผู้ใช้จะได้ไม่สงสัยว่าทำไมสีต่างจากไฟล์ที่เซฟ
- **ภาพเฟรมที่เซฟออกไปยังไม่มี Metadata ต้นทางฝังในไฟล์ (`save.rs`):** ถ้าเอาภาพไปเปลี่ยนชื่อหรือส่งต่อให้เพื่อน ข้อมูลว่ามาจากหนังเรื่องไหน/วินาทีไหน/ซับแทร็กไหนจะหายไปทันที หากฝังข้อมูลเบาๆ ลง PNG `tEXt` chunk (หรือ EXIF) จะตรวจสอบย้อนกลับได้ตลอด
- **Contact Sheet ยังไม่สตรีมความคืบหน้า & ยังคัดลอกเข้าคลิปบอร์ดไม่ได้ (`sheet.rs`):** เวลาสร้างตาราง 10×10 (100 ภาพ) ต้องรอจนครบทุกภาพถึงเห็นผล ถ้าส่งทีละภาพผ่าน Tauri `Channel` (เหมือน `full.rs`) จะเห็นภาพขึ้นทีละช่องแบบเรียลไทม์ + เพิ่มปุ่มคัดลอกภาพสรุปเข้าคลิปบอร์ดได้ทันที (ใช้ `winutil::clipboard_image` ที่มีอยู่แล้ว)
- **ตัวเลือกความแรง `oxipng` หรือบีบขนานเมื่อเซฟหลายเฟรม (`pngopt.rs`):** ตอนนี้ถ้าเปิด `png_optimize` แล้วเซฟทีละ 30 เฟรม ระบบจะบีบทีละภาพเรียงกันไปเรื่อยๆ ถ้าเพิ่มการบีบขนานหรือให้เลือกระดับ (เร็ว / สมดุล / เล็กสุด) จะประหยัดเวลารอไปได้เยอะมาก


---

## ชุดที่ 4: `space.rs` (+ `space_tests.rs`), `thumbs.rs`, `trick.rs` (+ `trick_tests.rs`), `tests.rs` (ส่วนที่เหลือ)

- **วันที่ตรวจ:** 15 ธันวาคม 2026
- **สรุปความรุนแรงที่พบ:** 🔴 P0: **0** | 🟠 P1: **6** | 🟡 P2: **5** | ⚪ สงสัย: **0**
- **ขอบเขตไฟล์ที่ตรวจ (6 ไฟล์สุดท้ายของโมดูล `grab/`):**
  1. [space.rs](file:///D:/movie-shelf/src-tauri/src/grab/space.rs) (`src-tauri/src/grab/space.rs` — 68 บรรทัด)
  2. [space_tests.rs](file:///D:/movie-shelf/src-tauri/src/grab/space_tests.rs) (`src-tauri/src/grab/space_tests.rs` — 54 บรรทัด)
  3. [thumbs.rs](file:///D:/movie-shelf/src-tauri/src/grab/thumbs.rs) (`src-tauri/src/grab/thumbs.rs` — 117 บรรทัด)
  4. [trick.rs](file:///D:/movie-shelf/src-tauri/src/grab/trick.rs) (`src-tauri/src/grab/trick.rs` — 191 บรรทัด)
  5. [trick_tests.rs](file:///D:/movie-shelf/src-tauri/src/grab/trick_tests.rs) (`src-tauri/src/grab/trick_tests.rs` — 108 บรรทัด)
  6. [tests.rs](file:///D:/movie-shelf/src-tauri/src/grab/tests.rs) (`src-tauri/src/grab/tests.rs` — ส่วนของ `thumbs` และภาพรวมท้ายไฟล์)

---

### 1. สรุปบริบทโค้ด

ชุดสุดท้ายของโมดูล `grab/` เป็นระบบเช็กพื้นที่ดิสก์และถอดภาพขนาดเล็กสำหรับหน้าเส้นเวลา (Timeline) บน **Tauri 2 (Rust / Windows)**:
- `space.rs` ประมาณขนาดไฟล์ PNG และเช็กพื้นที่ว่างดิสก์รวมสำรอง 2 GB ก่อนแตกเฟรมหรือบันทึก
- `thumbs.rs` ถอดภาพเล็กของช่วงเวลา (บีบ JPEG คุณภาพ 50 ส่งทีละภาพผ่าน `Channel`) และถอดภาพเล็กตอนชี้เส้นเวลาแบบด่วน (`grab_peek`)
- `trick.rs` ถอดภาพตัวอย่างทั้งเรื่องเบื้องหลัง 2 รอบ (คีย์เฟรม + ทุก 2 วินาทีตรงฉาก) แบบ Plex/Jellyfin พร้อมลดลำดับความสำคัญของโปรเซสและลบแคชเมื่อปิดหนัง

---

### 2. คะแนนภาพรวม: **7.8 / 10**

- **`space.rs` (8.0 / 10):** โค้ดสั้น ชัดเจน มีตัวเลขวัดจริงรองรับ แต่ยังมีช่อง Integer Overflow ใน `est_png`/`need_of` และรันเช็กดิสก์แบบ sync บน Main Thread
- **`thumbs.rs` (7.5 / 10):** ออกแบบสตรีม `rawvideo` → JPEG คุณภาพ 50 ได้ดี แต่ยังมีบั๊ก Race Condition (แยก 2 Mutex เหมือน `full.rs`), ลูป `read_exact` บล็อกการ kill, และกลบกรณี `ffmpeg` ล้มกลางคันหลังส่งไปแล้วบางภาพ
- **`trick.rs` (8.0 / 10):** แก้เรื่องรวม `Jobs` ใต้ Mutex เดียวและผูก `kill_with_app` มาดีมากแล้ว แต่ยังมีจังหวะ TOCTOU ตอนลบโฟลเดอร์หลังปล่อยล็อก, รัน `color_of` ก่อน `spawn`, คีย์ใน `Jobs` ยังสนตัวพิมพ์เล็ก-ใหญ่ไม่ตรงกับ `key_of` และยังขาด Drop Guard กันค้างถ้า thread แครช

---

### 3. ตารางสรุปด่าน 1 ถึง 7

| ด่าน | หัวข้อ | สถานะ | หมายเหตุ |
| :---: | :--- | :---: | :--- |
| **1** | ความปลอดภัย ตัวเลข เวลา และการจัดการ Error | **มีปัญหา** | `space.rs` มีโอกาส Integer Overflow; `thumbs.rs` ไม่เช็ก `is_finite()` (`f64::INFINITY` หลุดเข้า `-ss`) และไม่เช็ก exit status หลัง `ffmpeg` หยุดกลางคัน; ไฟล์เทสทั้ง 3 ไฟล์ยังมี `.unwrap()` |
| **2** | ข้อมูลและไฟล์ | **มีปัญหา** | `trick.rs` มีจังหวะ TOCTOU ลบโฟลเดอร์หลังปล่อยล็อก และคีย์ใน `Jobs` สนตัวพิมพ์ต่างจาก `key_of` |
| **3** | Concurrency และ Async | **มีปัญหา** | `thumbs.rs` แยก `RUNNING`/`STOPPED` 2 Mutex ไม่มี Drop Guard; `trick.rs` รัน `color_of` (สูงสุด 30s) ก่อน `spawn` และไม่มี Drop Guard; `space.rs` (`grab_space`) เป็น sync command แตะดิสก์ |
| **4** | Input Unicode และการแกะข้อความ | **มีปัญหา** | `space.rs` เช็ก `if target == "save" else` รับค่าพิมพ์ผิดทุกอย่างเป็น `"cache"` เงียบๆ |
| **5** | เครือข่ายและโปรแกรมภายนอก | **มีปัญหา** | ไม่มีส่วนเครือข่าย (ไม่เกี่ยว) · โปรแกรมภายนอก (`ffmpeg`): `thumbs.rs` ลูป `read_exact` บล็อกการสั่งหยุดและไม่มี timeout; `thumb_args` ไม่จำกัด `-threads` |
| **6** | Rust Idioms Performance และ API | **มีปัญหา** | `trick.rs` สแกนและเรียงไฟล์ `.jpg` ทั้งโฟลเดอร์ทุก 1 วินาที; ใช้ `!p.exists()` แทน `!p.is_file()` |
| **7** | Test Audit | **มีปัญหา** | เทสสื่อจริงดีมาก แต่ยังพบ `.unwrap()` ใน `space_tests.rs` (3 จุด), `trick_tests.rs` (12 จุด), และส่วนที่เหลือของ `tests.rs` (17 จุด) + ขาดเทส overflow และตัวหยุดงาน `thumbs.rs` |

---

### 4. บั๊กจริงและจุดเสี่ยง (P0 และ P1)

*(ไม่พบ P0 ที่ทำลายไฟล์หนังต้นฉบับ แต่พบจุดเสี่ยงระดับ **P1** จำนวน 6 จุด)*

#### 🟠 [P1-1] Integer Overflow ใน `space::est_png` และ `space::need_of`
- **ระดับความรุนแรง:** 🟠 **P1 (สูง)** — เสี่ยง panic ใน debug หรือตัวเลขวนกลับเป็นค่าน้อยใน release จนหลอกโปรแกรมว่าพื้นที่ดิสก์พอ
- **ไฟล์ / ฟังก์ชัน / บรรทัด:** [space.rs](file:///D:/movie-shelf/src-tauri/src/grab/space.rs#L15-L24) — `est_png`, `need_of`
- **สาเหตุ:** `w as u64 * h as u64 * if deep { 4 } else { 2 }` และ `frames as u64 * est_png(...) + RESERVE` ใช้การคูณ/บวกแบบธรรมดา หากรับค่ามิติภาพหรือจำนวนเฟรมสูงผิดปกติจากหน้าจอจะล้น `u64`
- **ตัวอย่าง Input ที่ทำให้พัง:** `est_png(u32::MAX, u32::MAX, true)` หรือ `need_of(u32::MAX, 3840, 2160, true)`
- **วิธีแก้:** เปลี่ยนเป็น `.saturating_mul(...)` และ `.saturating_add(RESERVE)` ทั้งหมด

#### 🟠 [P1-2] Race Condition ของตัวหยุดงานใน `thumbs.rs` (แยก 2 Mutex และไม่มี Drop Guard)
- **ระดับความรุนแรง:** 🟠 **P1 (สูง)** — เลขงานอาจค้างใน `STOPPED` ทำให้งานใหม่ในอนาคตถูกตัดจบทันที หรือค้างใน `RUNNING` ถ้า Future ถูกยกเลิก
- **ไฟล์ / ฟังก์ชัน / บรรทัด:** [thumbs.rs](file:///D:/movie-shelf/src-tauri/src/grab/thumbs.rs#L20-L27), [L61](file:///D:/movie-shelf/src-tauri/src/grab/thumbs.rs#L61), [L85](file:///D:/movie-shelf/src-tauri/src/grab/thumbs.rs#L85), [L91-L94](file:///D:/movie-shelf/src-tauri/src/grab/thumbs.rs#L91-L94) — `grab_thumbs`, `grab_thumbs_stop`
- **สาเหตุ:** แยก `RUNNING` และ `STOPPED` คนละ `Mutex` (ปัญหาเดียวกับ `full.rs`) และเรียก `end(job)` หลัง `.await` โดยไม่มี RAII Drop Guard
- **ตัวอย่าง Input ที่ทำให้พัง:** ผู้ใช้กดเลื่อนช่วงเวลาเร็วๆ จน `grab_thumbs_stop(job)` ชนจังหวะ `end(job)` → เลข `job` ค้างใน `STOPPED`
- **วิธีแก้:** รวม `running` และ `stopped` ใต้ `Mutex` เดียว ล้างค่าเก่าตอนเริ่มงาน และใช้ RAII Drop Guard ใน `spawn_blocking`

#### 🟠 [P1-3] `grab_thumbs` บล็อกอยู่ที่ `stdout.read_exact` ทำให้สั่งหยุด `ffmpeg` ไม่ได้ทันที และไม่มี Timeout
- **ระดับความรุนแรง:** 🟠 **P1 (สูง)** — โปรเซส `ffmpeg` ค้างกิน CPU/ดิสก์ต่อเนื่องเมื่อไฟล์เสียหรือ seek ช้า และกดหยุดไม่ได้ทันที
- **ไฟล์ / ฟังก์ชัน / บรรทัด:** [thumbs.rs](file:///D:/movie-shelf/src-tauri/src/grab/thumbs.rs#L74-L80) — `grab_thumbs`, `grab_thumbs_stop`
- **สาเหตุ:** `stdout.read_exact(&mut buf)` บล็อกรอจนกว่า `ffmpeg` จะส่งภาพดิบครบทั้งเฟรมจึงจะวนกลับมาเช็ก `if stopped(job)` และไม่มี timeout กันค้าง
- **ตัวอย่าง Input ที่ทำให้พัง:** ไฟล์หนังมีจุดเสียที่ทำให้ `ffmpeg` ค้างไม่พ่นเฟรม → กดเปลี่ยนช่วงหรือปิดหน้าเฟรมแล้ว `ffmpeg` ยังไม่ตาย
- **วิธีแก้:** เก็บตัวสั่งปิดโปรเซสลูก (PID / kill handle) ใต้ `Mutex` เดียวกับสถานะงาน เพื่อให้ `grab_thumbs_stop` สั่ง kill `ffmpeg` ได้ทันที

#### 🟠 [P1-4] `grab_thumbs` กลบกรณี `ffmpeg` ล้มกลางทางว่าเป็นสำเร็จ และ `grab_peek`/`grab_thumbs` ไม่ดัก `f64::INFINITY`
- **ระดับความรุนแรง:** 🟠 **P1 (สูง)** — ภาพเล็กขาดหายกลางช่วงโดยไม่แจ้ง error และค่า `Infinity` หลุดเข้าพารามิเตอร์ `-ss` ของ `ffmpeg`
- **ไฟล์ / ฟังก์ชัน / บรรทัด:** [thumbs.rs#L76-L83](file:///D:/movie-shelf/src-tauri/src/grab/thumbs.rs#L76-L83) (`grab_thumbs`), [L101](file:///D:/movie-shelf/src-tauri/src/grab/thumbs.rs#L101) (`peek_args`), [L108](file:///D:/movie-shelf/src-tauri/src/grab/thumbs.rs#L108) (`grab_peek`)
- **สาเหตุ:**
  1. หาก `ffmpeg` ล้มหลังส่งไปแล้ว 1 เฟรมจาก 120 เฟรม `read_exact` ได้ `Err` แล้ว `break` จากนั้นบรรทัด 81 ทิ้ง exit status (`let _ = child.wait();`) แล้วคืน `Ok(1)` โดยไม่แจ้ง error (ต่างจาก `full.rs` ที่เช็ก `!ok && !stopped(job)`)
  2. ใน `peek_args` ใช้ `t.max(0.0)` ซึ่งกัน `NaN` ได้ แต่ถ้า `t = f64::INFINITY` จะได้ `"inf"` ส่งเข้า `-ss inf`
- **ตัวอย่าง Input ที่ทำให้พัง:** `ffmpeg` ตายกลางทางที่เฟรมที่ 5 จาก 100 เฟรม → คืน `Ok(5)` เหมือนสำเร็จ · หรือ `grab_peek(..., f64::INFINITY, 108)`
- **วิธีแก้:** เช็ก `let ok = child.wait().map(|s| s.success()).unwrap_or(false);` และคืน `Err` เมื่อ `!ok && !stopped(job)` (แบบ `full.rs`) และเช็ก `if !ss.is_finite()` / `if !t.is_finite()` ตั้งแต่ต้นฟังก์ชัน

#### 🟠 [P1-5] `trick_start` รัน `color_of` ก่อน `spawn`, มีจังหวะ TOCTOU ลบโฟลเดอร์หลังปล่อยล็อก และไม่มี Drop Guard
- **ระดับความรุนแรง:** 🟠 **P1 (สูง)** — คำสั่ง `trick_start` ค้างได้ถึง 30 วินาที, ปิดแล้วเปิดเรื่องเดิมทันทีอาจโดนลบโฟลเดอร์แคชที่เพิ่งสร้าง, และถ้า thread แครชชื่อหนังจะติดค้างใน `JOBS.running` ถาวร
- **ไฟล์ / ฟังก์ชัน / บรรทัด:** [trick.rs](file:///D:/movie-shelf/src-tauri/src/grab/trick.rs#L146-L168) — `trick_start`
- **สาเหตุ:**
  1. บรรทัด 150 เรียก `color_of(&tools, &p)` (รัน `ffprobe` สูงสุด 30 วิ) หลัง `j.start(&movie)` แต่ก่อน `std::thread::spawn` ทำให้ `trick_start` ตอบกลับช้า และถ้าผู้ใช้กดปิดหนังระหว่างนั้นก็ยังไปเริ่ม `ffmpeg` ต่อ
  2. บรรทัด 165–166 ปล่อยล็อก `JOBS` ด้วย `j.finish(&m2)` แล้วค่อยสั่ง `std::fs::remove_dir_all(&d2)` หากผู้ใช้เปิดเรื่องเดิมทันทีในเสี้ยววินาทีนั้น เธรดเก่าจะลบโฟลเดอร์ของเธรดใหม่ทิ้ง
  3. ไม่มี RAII Drop Guard หากเกิด panic ระหว่างบรรทัด 146–165 ชื่อเรื่องจะค้างใน `running` ตลอดไปจนกว่าจะปิดแอป
- **ตัวอย่าง Input ที่ทำให้พัง:** เปิดหนัง → ปิดหนัง → เปิดหนังเรื่องเดิมซ้ำอย่างรวดเร็ว
- **วิธีแก้:** ย้าย `color_of` เข้าไปใน `std::thread::spawn`, เช็ก `is_dropped` ก่อนรัน `run_ff`, ใช้ RAII Drop Guard เรียก `finish(&m2)`, และลบโฟลเดอร์ `d2` ให้เสร็จก่อนปลดชื่อออกจาก `JOBS.running`

#### 🟠 [P1-6] คีย์ของ `trick::Jobs` สนตัวพิมพ์เล็ก-ใหญ่ไม่ตรงกับ `key_of` บน Windows
- **ระดับความรุนแรง:** 🟠 **P1 (สูง)** — หากส่ง path ตัวพิมพ์หรือ `/` ต่างกันตอน `trick_drop` จะข้ามการหยุด `ffmpeg` แล้วสั่งลบโฟลเดอร์ทั้งที่ `ffmpeg` ยังเขียนไฟล์อยู่
- **ไฟล์ / ฟังก์ชัน / บรรทัด:** [trick.rs#L43-L58](file:///D:/movie-shelf/src-tauri/src/grab/trick.rs#L43-L58) (`Jobs`), [L68-L70](file:///D:/movie-shelf/src-tauri/src/grab/trick.rs#L68-L70) (`key_of`), [L179-L181](file:///D:/movie-shelf/src-tauri/src/grab/trick.rs#L179-L181) (`trick_drop`)
- **สาเหตุ:** `key_of` แปลง path เป็นตัวพิมพ์เล็ก (`.to_lowercase()`) แต่ `Jobs::running` และ `Jobs::dropped` เก็บ `movie` ดิบๆ แบบสนตัวพิมพ์ ทำให้ `trick_start("D:\\A.mkv")` แล้ว `trick_drop("d:\\a.mkv")` จะไม่เจอใน `running` และ `trick_drop` จะสั่ง `remove_dir_all(&dir)` ชนกับ `ffmpeg` ที่กำลังรันอยู่
- **ตัวอย่าง Input ที่ทำให้พัง:** `trick_start` รับ `"D:\\Movie.mkv"` แต่ `trick_drop` รับ `"d:\\movie.mkv"` หรือ `"D:/Movie.mkv"`
- **วิธีแก้:** Normalize คีย์ `movie` ภายในเมธอดของ `Jobs` (เช่น `movie.replace('/', "\\").to_lowercase()`) ให้สอดคล้องกับ `key_of` และ `calc::same_path`

---

### 5. จุดปรับสไตล์และโครงสร้าง (P2)

1. **[space.rs#L53-L64](file:///D:/movie-shelf/src-tauri/src/grab/space.rs#L53-L64) (`grab_space`):** เป็น sync Tauri command ที่เรียก `is_dir()` และ `free_space()` บน Main Thread (เสี่ยงกระตุกถ้าไดรฟ์หลับ) ควรเปลี่ยนเป็น `async fn` + `spawn_blocking` และเปลี่ยน `if target == "save"` เป็น `match target.as_str() { "save" => ..., "cache" => ..., _ => return Err(...) }` กันพิมพ์ผิดเงียบ
2. **[thumbs.rs#L34-L38](file:///D:/movie-shelf/src-tauri/src/grab/thumbs.rs#L34-L38) (`thumb_args`):** ไม่ได้ใส่ `-threads` (ต่างจาก `full_args` ที่จำกัด 4 เธรด และ `peek_args`/`trick.rs` ที่จำกัด 3 เธรด) ทำให้ `ffmpeg` อาจกิน CPU 100% ตอนแตกภาพเล็กหลายร้อยเฟรม
3. **[thumbs.rs#L64, L112](file:///D:/movie-shelf/src-tauri/src/grab/thumbs.rs#L64) และ [trick.rs#L142](file:///D:/movie-shelf/src-tauri/src/grab/trick.rs#L142):** ใช้ `!p.exists()` เปลี่ยนเป็น `!p.is_file()`
4. **[trick.rs#L120-L129, L157](file:///D:/movie-shelf/src-tauri/src/grab/trick.rs#L120-L129) (`run_ff`, `trick_start`):**
   - `send()` เรียก `times_of` สแกนและเรียงไฟล์ `.jpg` ทั้งโฟลเดอร์ (อาจมีเกือบ 4,000 ไฟล์) ทุก 1 วินาที ตลอด 12 นาที ควรขยับช่วงเป็น 2–3 วินาทีหรือส่งเฉพาะเมื่อจำนวนไฟล์เปลี่ยน
   - `run_ff` ยังไม่มีเพดานเวลาสูงสุด (timeout) กันกรณี `ffmpeg` ค้างถาวรกับไฟล์เสีย
5. **[tests.rs](file:///D:/movie-shelf/src-tauri/src/grab/tests.rs):** ภาพรวมทั้งไฟล์มี `.unwrap()` กระจายอยู่หลายฟังก์ชัน (รวมเฉพาะส่วนชุดที่ 4 อีก 17 จุด) ควรเก็บกวาดให้หมดทั้งไฟล์ในรอบเดียวกัน

---

### 6. จุดโหว่ของเทส (Test Audit)

1. **ใช้ `.unwrap()` ในไฟล์เทส (ขัดกฎ Zero Tolerance ด่าน 1):**
   - [space_tests.rs](file:///D:/movie-shelf/src-tauri/src/grab/space_tests.rs): **3 จุด** (บรรทัด `31, 47, 53`)
   - [trick_tests.rs](file:///D:/movie-shelf/src-tauri/src/grab/trick_tests.rs): **12 จุด** (บรรทัด `6, 7, 9, 15, 22, 28, 30, 44, 45, 52, 104, 105`)
   - [tests.rs](file:///D:/movie-shelf/src-tauri/src/grab/tests.rs) (ส่วนที่เหลือของชุดที่ 4): **17 จุด** (บรรทัด `141, 142, 145, 157 (×2), 160, 162, 209, 210, 211, 212, 284 (×2), 285, 289, 290`)
2. **เคสขอบและ Error Path ที่ยังขาดเทสคุม:**
   - `space.rs`: ขาดเทส `est_png` และ `need_of` กับค่าสูงสุด `u32::MAX` (regression test สำหรับ P1-1)
   - `thumbs.rs`: ขาดเทสสถานะ `RUNNING`/`STOPPED` (กดหยุดแล้วเริ่มเลข `job` เดิมใหม่), ขาดเทส `even()` ที่ค่าขอบ (`0`, `31`, `33`, `5000`), และขาดเทส `peek_args` กับ `f64::INFINITY`
   - `trick.rs`: ขาดเทส `Jobs` ที่ทดสอบ path ตัวพิมพ์ต่างกัน / `/` vs `\` บน Windows (`D:\A.mkv` vs `d:/a.mkv`)

---

### 7. Actionable Checklist (ชุดที่ 4 — สำหรับส่งให้ AI ลงมือแก้)

> **ข้อกำหนด:** แก้เฉพาะรายการด้านล่าง ห้ามรีแฟกเตอร์นอกรายการ ห้ามเปลี่ยน public API ที่ไม่จำเป็น และห้ามเพิ่ม crate ใหม่

1. **[P1] ป้องกัน Integer Overflow ใน `space.rs` และปรับ `grab_space` เป็น Async + ตรวจ `target`**
   - **ไฟล์:** `src-tauri/src/grab/space.rs`, `src-tauri/src/grab/space_tests.rs`
   - **ฟังก์ชัน:** `est_png`, `need_of`, `grab_space`
   - **สิ่งที่ต้องเปลี่ยน:** ใช้ `saturating_mul`/`saturating_add` ใน `est_png` และ `need_of`; เปลี่ยน `grab_space` เป็น `pub async fn` + `spawn_blocking` และตรวจ `target` ด้วย `match` (`"save"` | `"cache"`, ค่าอื่นคืน `Err`)
   - **ผลที่ต้องได้:** ไม่มีวัน overflow เมื่อรับค่าสุดขอบ, UI ไม่ค้างตอนเช็กไดรฟ์ที่หลับอยู่ และดัก `target` พิมพ์ผิดได้
   - **ชื่อเทสที่ต้องเพิ่ม:** `need_of_saturates_on_extreme_dimensions`

2. **[P1] รวม Mutex + Drop Guard + สั่ง Kill ทันที + เช็ก Exit Status ใน `thumbs.rs`**
   - **ไฟล์:** `src-tauri/src/grab/thumbs.rs`, `src-tauri/src/grab/tests.rs`
   - **ฟังก์ชัน:** `grab_thumbs`, `grab_thumbs_stop`, `grab_peek`, `thumb_args`
   - **สิ่งที่ต้องเปลี่ยน:** รวม `RUNNING`/`STOPPED` ใต้ `Mutex` เดียวพร้อมเก็บ kill handle และใช้ Drop Guard; เช็ก `child.wait()` exit status หลังลูป (คืน `Err` เมื่อ `!ok && !stopped(job)`); ดัก `!ss.is_finite()` / `!t.is_finite()` และ `!p.is_file()`; เพิ่ม `-threads 4` ใน `thumb_args`
   - **ผลที่ต้องได้:** ไม่มี Race Condition, กดหยุดแล้ว `ffmpeg` ตายทันที, ไม่กลบการล้มกลางคัน และไม่กิน CPU 100%
   - **ชื่อเทสที่ต้องเพิ่ม:** `thumbs_jobs_stop_and_restart_same_id_does_not_cancel_new_job`

3. **[P1] แก้ Race/TOCTOU, Normalize คีย์ `Jobs`, และย้าย `color_of` เข้า Thread ใน `trick.rs`**
   - **ไฟล์:** `src-tauri/src/grab/trick.rs`, `src-tauri/src/grab/trick_tests.rs`
   - **ฟังก์ชัน:** `Jobs::start`, `Jobs::finish`, `Jobs::drop_movie`, `trick_start`, `trick_drop`
   - **สิ่งที่ต้องเปลี่ยน:** Normalize คีย์ `movie` ภายใน `Jobs` (lowercase + `\` แทน `/`); ย้าย `color_of` เข้าไปใน `std::thread::spawn` และเช็ก `is_dropped` ก่อนรัน `ffmpeg`; ใช้ RAII Drop Guard และลบโฟลเดอร์ `d2` ก่อนปลดชื่อออกจาก `JOBS.running`; เปลี่ยน `!p.exists()` เป็น `!p.is_file()`
   - **ผลที่ต้องได้:** `trick_start` ตอบกลับทันที, ไม่มี TOCTOU ลบโฟลเดอร์ของรอบใหม่, และ `trick_drop` จับคู่ path บน Windows ได้แม่นยำไม่สนตัวพิมพ์
   - **ชื่อเทสที่ต้องเพิ่ม:** `jobs_normalize_windows_case_and_slashes`

4. **[P2 / Test Audit] ลบ `.unwrap()` ทั้งหมดใน `space_tests.rs`, `trick_tests.rs` และส่วนที่เหลือของ `tests.rs`**
   - **ไฟล์:** `src-tauri/src/grab/space_tests.rs`, `src-tauri/src/grab/trick_tests.rs`, `src-tauri/src/grab/tests.rs`
   - **ฟังก์ชัน:** ฟังก์ชันเทสทั้งหมดที่ยังมี `.unwrap()`
   - **สิ่งที่ต้องเปลี่ยน:** เปลี่ยน `.unwrap()` ทั้งหมดเป็น `.expect("เหตุผลที่ต้องไม่พัง...")` หรือให้ฟังก์ชันเทสคืน `Result<(), Box<dyn std::error::Error>>` แล้วใช้ `?`
   - **ผลที่ต้องได้:** ไฟล์เทสทั้งหมดในโมดูล `grab/` ผ่านกฎ Zero Tolerance (0 `.unwrap()`)

### คำสั่งตรวจสอบหลังแก้ (ต้องผ่าน 0 warning)
```bash
cargo fmt
cargo clippy --all-targets --all-features -- -D warnings
cargo test --all-features
cargo audit
```

### 8. มุมมองที่อาจตกหล่น & ไอเดียต่อยอด (Blind Spots & Nice-to-Have)
- **เช็กที่ว่าง `space.rs` ประมาณด้วยขนาด PNG เสมอ แม้ผู้ใช้ตั้งค่าเซฟเป็น JPG/WebP/HEIC:** ตอนนี้ `grab_space(target: "save")` คิดที่ 4.1 MB/ภาพ (1080p) เหมือน PNG ทุกฟอร์แมต ทั้งที่ JPG/WebP/HEIC เล็กกว่า 5–10 เท่า ทำให้ผู้ใช้ที่ไดรฟ์เหลือที่น้อยอาจโดนบล็อกไม่ให้เซฟ JPG ทั้งที่จริงๆ เหลือที่อีกเยอะ (ควรคูณสัดส่วนตาม `FrameImg.format`)
- **`thumb_args` ลืมจำกัด `-threads` เหมือนโมดูลอื่น (`thumbs.rs`):** `full.rs` จำกัด 4 เธรด, `peek_args` และ `trick.rs` จำกัด 3 เธรด เพื่อไม่ให้คอมค้าง แต่ `thumb_args` ไม่ได้จำกัดไว้ เวลาแตกภาพเล็กช่วง 10 วินาที (240–600 เฟรม) อาจทำให้เสียงหรือวิดีโอที่เปิดพร้อมกันกระตุกได้
- **`trick.rs` สแกนโฟลเดอร์และเรียงชื่อไฟล์ทุก 1 วินาทีตลอด 12 นาที:** หนัง 2 ชั่วโมงมีภาพตัวอย่างเกือบ 4,000 ไฟล์ การเรียก `read_dir` + `sort_unstable` ทุกวินาทีเป็นงานซ้ำที่หนักโดยไม่จำเป็น ถ้าขยับเป็นทุก 2–3 วินาทีหรือส่ง event เฉพาะเมื่อจำนวนไฟล์เปลี่ยนจะเบาเครื่องและประหยัด I/O ดิสก์ขึ้นมาก
- **รองรับการล้างแคช `trick2` เมื่อย้ายโฟลเดอร์แคช:** เหมือนกับ `full.rs` — หากผู้ใช้เปลี่ยน `cache_dir` ระหว่างเปิดโปรแกรม โฟลเดอร์ `trick2` ในไดรฟ์เก่าอาจค้างอยู่ไม่ถูกลบจนกว่าผู้ใช้จะเข้าไปลบเอง
