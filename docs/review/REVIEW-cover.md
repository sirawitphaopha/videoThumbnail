# รายงานการตรวจโค้ด Rust — โมดูล `cover/` (โฟลเดอร์ราก)

> BUGS ข้อ 601.4 (docs/bugs/BUGS-600-699.md) · ⏳ แคลร์ยังไม่ได้ประเมินกับโค้ด ประเมินทีละข้อก่อนแก้ แล้วจดผลในไฟล์นี้

> รายงานสะสมผลการตรวจโค้ดในโฟลเดอร์ราก `src-tauri/src/cover/` (7 ไฟล์ · แบ่งเป็นชุดที่ 1 และชุดที่ 2)
> *(โฟลเดอร์ย่อยแยกเป็น `REVIEW-cover-poster.md` และ `REVIEW-cover-link.md`)*

### เกณฑ์ระดับความรุนแรงของ Bug (Severity)
| ระดับ | ความหมาย | แนวทางจัดการ |
| :---: | :--- | :--- |
| 🔴 **P0 (วิกฤต)** | ข้อมูลหายหรือเสีย / โปรแกรมแครชทันที / ช่องโหว่ความปลอดภัย | **ต้องแก้ทันที** ห้ามปล่อยผ่าน |
| 🟠 **P1 (สูง)** | ผลลัพธ์ผิดในเคสที่เจอได้จริง / โปรแกรมค้าง / ช้าหรือกินแรมจนใช้งานไม่ได้ | **ควรแก้ก่อนปล่อยเวอร์ชัน** |
| 🟡 **P2 (ปานกลาง/ต่ำ)** | สไตล์ / ความอ่านง่าย / ประสิทธิภาพเล็กน้อย / เคสขอบที่เกิดยาก | **ปรับปรุงเมื่อสะดวก** |
| ⚪ **สงสัย** | ยังไม่เห็นโค้ดปลายทางที่ถูกเรียก ต้องตรวจไฟล์อื่นเพิ่มเพื่อยืนยัน | **ตรวจเพิ่มก่อนตัดสินใจแก้** |

### สรุปภาพรวมทั้งหมด (ครบ 100%: 2 ชุด / 7 ไฟล์ในราก `cover/`)
| ชุด | ไฟล์ที่ตรวจ | คะแนน | 🔴 P0 | 🟠 P1 | 🟡 P2 | ⚪ สงสัย |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: |
| **1** | `mod.rs`, `pairs.rs`, `pairs_tests.rs` | **8.0 / 10** | 0 | 4 | 4 | 0 |
| **2** | `poster_image.rs`, `poster_image_tests.rs`, `rename.rs`, `rename_tests.rs` | **8.4 / 10** | 0 | 5 | 5 | 0 |
| **รวม** | **ครบทั้ง 4 ไฟล์หลัก + 3 ไฟล์เทส (7 / 7 ไฟล์)** | **8.20 / 10** | **0** | **9** | **9** | **0** |

---

## ชุดที่ 1: `mod.rs`, `pairs.rs`, `pairs_tests.rs`

- **วันที่ตรวจ:** 15 ธันวาคม 2026
- **สรุปความรุนแรงที่พบ:** 🔴 P0: **0** | 🟠 P1: **4** | 🟡 P2: **4** | ⚪ สงสัย: **0**
- **ขอบเขตไฟล์ที่ตรวจ (3 ไฟล์):**
  1. [mod.rs](file:///D:/movie-shelf/src-tauri/src/cover/mod.rs) (`src-tauri/src/cover/mod.rs` — 9 บรรทัด)
  2. [pairs.rs](file:///D:/movie-shelf/src-tauri/src/cover/pairs.rs) (`src-tauri/src/cover/pairs.rs` — 185 บรรทัด)
  3. [pairs_tests.rs](file:///D:/movie-shelf/src-tauri/src/cover/pairs_tests.rs) (`src-tauri/src/cover/pairs_tests.rs` — 74 บรรทัด)

---

### 1. สรุปบริบทโค้ด

กลุ่มนี้เป็นส่วนเริ่มต้นของโมดูล `cover/` และระบบ **จับคู่เสียง/ซับแบบไม่รวมไฟล์ (`pairs.rs`)** บน **Tauri 2 (Rust / Windows)**:
- `mod.rs` ประกาศโมดูลย่อยของ `cover/`
- `pairs.rs` เก็บรายการไฟล์เสียง/ซับที่จับคู่กับหนังในคลัง (`pair_set`), เช็กว่าไฟล์ยังอยู่ไหม (`pair_check`), และสร้างอาร์กิวเมนต์เปิดโปรแกรมเล่นภายนอก (`mpv`, `VLC`, `MPC-HC`, `MPC-BE`, `PotPlayer`, หรือโปรแกรมหลัก Windows) พร้อมแจ้งข้อจำกัดของแต่ละโปรแกรม (`pair_play`)

---

### 2. คะแนนภาพรวม: **8.0 / 10**

- **`mod.rs` (10 / 10):** ประกาศโมดูลเรียบร้อย ไม่มีปัญหา
- **`pairs.rs` (7.8 / 10):** การสร้างคำสั่งของโปรแกรมเล่นแต่ละตัวละเอียดมากและมีข้อความเตือนข้อจำกัด (เช่น `#` ใน VLC, ดีเลย์ของ MPC) ที่ใส่ใจผู้ใช้สุดๆ แต่ยังมี **🟠 P1 `.unwrap()` ในโค้ดหลัก 2 จุด** (lock poisoned), ไม่มี rollback ใน `pair_set`, ทำ File I/O + `Command::spawn` แบบ sync บน Main Thread, และมีกับดัก `i64::MIN.abs()` กับ `secs(0)`

---

### 3. ตารางสรุปด่าน 1 ถึง 7

| ด่าน | หัวข้อ | สถานะ | หมายเหตุ |
| :---: | :--- | :---: | :--- |
| **1** | ความปลอดภัย ตัวเลข เวลา และการจัดการ Error | **มีปัญหา** | พบ **🟠 P1 `.unwrap()` ในโค้ดหลัก** 2 จุด (`pairs.rs#L133, L152`) + `p.delay.abs()` เสี่ยง overflow กับ `i64::MIN` + `pairs_tests.rs` มี `.unwrap()` 4 จุด |
| **2** | ข้อมูลและไฟล์ | **มีปัญหา** | `pair_set` ไม่ rollback ค่าใน RAM เมื่อ `lib.save()` ล้มเหลว; เทียบ path ไม่ normalize `/` vs `\` บน Windows; ใช้ `.exists()` แทน `.is_file()` |
| **3** | Concurrency และ Async | **มีปัญหา** | `pair_check` และ `pair_play` เป็น sync Tauri command ที่เช็กไฟล์และ `Command::spawn` บน Main UI Thread เสี่ยงทำให้หน้าจอค้างถ้าไดรฟ์หลับ/NAS ช้า |
| **4** | Input Unicode และการแกะข้อความ | **ผ่าน** | รองรับชื่อไฟล์ภาษาไทยและส่งอาร์กิวเมนต์แยก `OsString` ทีละตัวปลอดภัย |
| **5** | เครือข่ายและโปรแกรมภายนอก | **ผ่าน** | ไม่มีส่วนเครือข่าย · โปรแกรมเล่นภายนอกส่ง argument แยกทีละตัวผ่าน `Command::new(exe).args(a)` ไม่ต่อ shell string |
| **6** | Rust Idioms Performance และ API | **มีปัญหา** | `secs(0)` คืนสตริงว่าง `""`; `sent_count` ใช้ `.contains()` ซึ่งอาจนับเกินหาก path ซ้อนกันหรือเป็นค่าว่าง; ใช้ `audio[0]` ตรงๆ |
| **7** | Test Audit | **มีปัญหา** | เทสครอบคลุมโปรแกรมเล่นทุกตัวดีมาก แต่ยังมี `.unwrap()` 4 จุดใน `pairs_tests.rs` และขาดเทสขอบเขตของ `secs()` / `i64::MIN` / `sent_count` |

---

### 4. บั๊กจริงและจุดเสี่ยง (P0 และ P1)

*(ไม่พบ P0 ที่ทำลายไฟล์หนังต้นฉบับหรือแครชทันทีจากอินพุตปกติ แต่พบจุดเสี่ยงระดับ **P1** จำนวน 4 จุด)*

#### 🟠 [P1-0] พบ `.unwrap()` ในโค้ดหลักของ `pair_set` และ `pair_play` (เสี่ยงแครชลูกโซ่เมื่อ Mutex Poisoned)
- **ระดับความรุนแรง:** 🟠 **P1 (สูง — ฝ่าฝืนกฎ Zero Tolerance ด่าน 1)** — ไม่เกิดในการใช้งานปกติ แต่หากเธรดอื่นเคย panic จน `lib.movies` lock ติดพิษ โค้ดจะ panic ตามทันทีตอนบันทึกหรือกดเล่นไฟล์ที่จับคู่
- **ไฟล์ / ฟังก์ชัน / บรรทัด:** [pairs.rs#L9](file:///D:/movie-shelf/src-tauri/src/cover/pairs.rs#L9), [L133](file:///D:/movie-shelf/src-tauri/src/cover/pairs.rs#L133) (`pair_set`), [L152](file:///D:/movie-shelf/src-tauri/src/cover/pairs.rs#L152) (`pair_play`)
- **วิธีแก้:** ลบ `#![allow(clippy::unwrap_used)]` ที่บรรทัด 9 และเปลี่ยน `lib.movies.lock().unwrap()` เป็น `lib.movies.lock_or_recover()` (จาก `crate::app::lock::LockExt`) หรือ `.lock().map_err(|_| "อ่านคลังหนังไม่ได้")?`

#### 🟠 [P1-1] `pair_set` ไม่ Rollback ค่าในหน่วยความจำเมื่อ `lib.save()` ล้มเหลว และไม่ตรวจขอบเขต `pairs`
- **ระดับความรุนแรง:** 🟠 **P1 (สูง)** — หากเซฟคลังลงดิสก์ล้ม ข้อมูลใน RAM ถูกเปลี่ยนทับไปแล้วไม่ตรงกับดิสก์และหน้าจอ
- **ไฟล์ / ฟังก์ชัน / บรรทัด:** [pairs.rs#L131-L139](file:///D:/movie-shelf/src-tauri/src/cover/pairs.rs#L131-L139) — `pair_set`
- **วิธีแก้:** เก็บ `prev = m.pairs.clone()` ก่อนแก้แล้วคืนค่าเดิมเมื่อ `lib.save()` คืน `Err`; จำกัดจำนวน `pairs` (เช่น ไม่เกิน 100 รายการ) และคัดกรอง `kind` (`"audio"` | `"subtitle"`), `path` ไม่ว่าง, และ `delay` ให้อยู่ในช่วงสมเหตุสมผล

#### 🟠 [P1-2] `pair_check` และ `pair_play` ทำงาน File I/O และ `Command::spawn` แบบ Sync บน Main Thread
- **ระดับความรุนแรง:** 🟠 **P1 (สูง)** — หากไฟล์หนังหรือไฟล์ซับที่จับคู่อยู่บน External HDD ที่หลับอยู่หรือ NAS ที่หลุดการเชื่อมต่อ หน้าต่างโปรแกรมจะค้างหลายวินาที
- **ไฟล์ / ฟังก์ชัน / บรรทัด:** [pairs.rs#L142-L145](file:///D:/movie-shelf/src-tauri/src/cover/pairs.rs#L142-L145) (`pair_check`), [L148-L181](file:///D:/movie-shelf/src-tauri/src/cover/pairs.rs#L148-L181) (`pair_play`)
- **วิธีแก้:** เปลี่ยนทั้ง `pair_check` และ `pair_play` เป็น `pub async fn` แล้วโยนส่วนเช็กไฟล์และ `Command::spawn` เข้า `tauri::async_runtime::spawn_blocking`

#### 🟠 [P1-3] `p.delay.abs()` เสี่ยง Panic กับ `i64::MIN` และ `sent_count` ใช้ `.contains()` อาจนับผิดพลาด
- **ระดับความรุนแรง:** 🟠 **P1 (สูง)** — `i64::MIN.abs()` panic ใน debug mode และ `sent_count` นับ `p.path == ""` หรือ path ที่เป็นส่วนย่อยของ path อื่นว่าส่งไปแล้ว
- **ไฟล์ / ฟังก์ชัน / บรรทัด:** [pairs.rs#L99](file:///D:/movie-shelf/src-tauri/src/cover/pairs.rs#L99) (`player_args`), [L120-L122](file:///D:/movie-shelf/src-tauri/src/cover/pairs.rs#L120-L122) (`sent_count`)
- **วิธีแก้:** เปลี่ยน `p.delay.abs()` เป็น `p.delay.unsigned_abs()` และใน `sent_count` ข้าม `!p.path.is_empty()` พร้อมตรวจแบบตรงตัว/ตรงส่วนหลัง `=` หรือ `#` แทน `.contains()` กว้างๆ

---

### 5. จุดปรับสไตล์และโครงสร้าง (P2)

1. **[pairs.rs#L132, L151](file:///D:/movie-shelf/src-tauri/src/cover/pairs.rs#L132) (`pair_set`, `pair_play`):** เทียบ path ด้วย `movie.to_lowercase() == m.path.to_lowercase()` โดยไม่แปลง `/` เป็น `\` เหมือน `grab::calc::same_path` (ถ้าส่ง `/` มาจะหาหนังไม่เจอ)
2. **[pairs.rs#L144, L154, L157](file:///D:/movie-shelf/src-tauri/src/cover/pairs.rs#L144):** เปลี่ยน `.exists()` เป็น `.is_file()`
3. **[pairs.rs#L50-L54](file:///D:/movie-shelf/src-tauri/src/cover/pairs.rs#L50-L54) (`secs`):** `secs(0)` คืนสตริงว่าง `""` เพราะ `.trim_end_matches('0').trim_end_matches('.')` ตัด `"0.000"` จนเกลี้ยง ควรคืน `"0"` เมื่อ `ms == 0` (กันกับดักในอนาคต)
4. **[pairs.rs#L74, L90](file:///D:/movie-shelf/src-tauri/src/cover/pairs.rs#L74) (`player_args`):** ใช้ `audio.first().is_some_and(|f| audio.iter().skip(1).any(|p| p.delay != f.delay))` แทนการอ้าง `audio[0]` / `subs[0]` ตรงๆ

---

### 6. จุดโหว่ของเทส (Test Audit)

1. **ใช้ `.unwrap()` ในไฟล์เทส (ขัดกฎ Zero Tolerance ด่าน 1):**
   - [pairs_tests.rs](file:///D:/movie-shelf/src-tauri/src/cover/pairs_tests.rs): **4 จุด** (บรรทัด `11, 53, 57 (×2)`) — เปลี่ยนเป็น `.expect("เหตุผล...")` หรือ `?`
2. **เคสขอบที่ยังขาดเทสคุม:**
   - ขาดเทส `secs(0)`, `secs(-120)`, `secs(1000)`
   - ขาดเทส `player_args` กับ `delay: i64::MIN` และ `sent_count` กับ `path: ""`

---

### 7. Actionable Checklist (ชุดที่ 1 — สำหรับส่งให้ AI ลงมือแก้)

> **ข้อกำหนด:** แก้เฉพาะรายการด้านล่าง ห้ามรีแฟกเตอร์นอกรายการ ห้ามเปลี่ยน public API ที่ไม่จำเป็น และห้ามเพิ่ม crate ใหม่

1. **[P1] ลบ `.unwrap()` ใน `pairs.rs` + เพิ่ม Rollback ใน `pair_set`**
   - **ไฟล์:** `src-tauri/src/cover/pairs.rs`
   - **ฟังก์ชัน:** `pair_set`, `pair_play`
   - **สิ่งที่ต้องเปลี่ยน:** ลบ `#![allow(clippy::unwrap_used)]`, เปลี่ยน `lib.movies.lock().unwrap()` เป็น `lib.movies.lock_or_recover()`, เก็บ `prev_pairs` แล้ว rollback ใน `pair_set` หาก `lib.save()` ล้ม, และเทียบ path ด้วย `crate::grab::calc::same_path` (normalize `/` vs `\`)
   - **ผลที่ต้องได้:** ไม่มี `.unwrap()` ในโค้ดหลัก, RAM ไม่เพี้ยนเมื่อเซฟล้ม, และรองรับ path ทั้ง `/` และ `\`

2. **[P1] เปลี่ยน `pair_check`/`pair_play` เป็น Async และแก้ `i64::MIN.abs()` + `sent_count` + `secs(0)`**
   - **ไฟล์:** `src-tauri/src/cover/pairs.rs`, `src-tauri/src/cover/pairs_tests.rs`
   - **ฟังก์ชัน:** `pair_check`, `pair_play`, `player_args`, `sent_count`, `secs`
   - **สิ่งที่ต้องเปลี่ยน:** ทำ `pair_check` และ `pair_play` เป็น `pub async fn` + `spawn_blocking` และใช้ `.is_file()`; เปลี่ยน `p.delay.abs()` เป็น `p.delay.unsigned_abs()`; แก้ `secs(0)` ให้คืน `"0"`; และแก้ `sent_count` ไม่ให้นับ path ว่างหรือ prefix ซ้อน
   - **ผลที่ต้องได้:** UI ไม่ค้างบนไดรฟ์ช้า, ไม่มี overflow panic, และ `sent_count`/`secs` แม่นยำทุกเคส
   - **ชื่อเทสที่ต้องเพิ่ม:** `secs_and_extreme_delay_do_not_panic_and_empty_path_not_counted`

3. **[P2 / Test Audit] ลบ `.unwrap()` ทั้ง 4 จุดใน `pairs_tests.rs`**
   - **ไฟล์:** `src-tauri/src/cover/pairs_tests.rs`
   - **ฟังก์ชัน:** `s`, `pairs_round_trip`
   - **สิ่งที่ต้องเปลี่ยน:** เปลี่ยน `.unwrap()` ทั้ง 4 จุดเป็น `.expect("เหตุผล...")` หรือ `?`
   - **ผลที่ต้องได้:** `pairs_tests.rs` ผ่านกฎ Zero Tolerance (0 `.unwrap()`)

### คำสั่งตรวจสอบหลังแก้ (ต้องผ่าน 0 warning)
```bash
cargo fmt
cargo clippy --all-targets --all-features -- -D warnings
cargo test --all-features
cargo audit
```

### 8. มุมมองที่อาจตกหล่น & ไอเดียต่อยอด (Blind Spots & Nice-to-Have)
- **path แบบ `/` vs `\` ใน `pair_set`/`pair_play`:** หน้าจอบางหน้าส่ง path เป็น `/` ทำให้เทียบกับคลังที่เก็บเป็น `\` ไม่ตรงแล้วตอบว่า "หาหนังในคลังไม่เจอ"
- **VLC `--input-slave=` กับชื่อไฟล์ภาษาไทย/ช่องว่างบน Windows:** VLC บางเวอร์ชันต้องการรูปแบบ URI (`file:///...`) ใน `--input-slave=` (ต่างจาก `--sub-file=` ที่รับ path ตรงได้) ควรลองเทสกับไฟล์เสียงชื่อไทย+ช่องว่างบน VLC จริงสักรอบเพื่อความชัวร์
- **เปิดเล่นไฟล์ที่จับคู่ด้วยตัวเล่นในโปรแกรม (`mpvwatch`) ได้เลย:** ตอนนี้ `pair_play` เปิดผ่านโปรแกรมภายนอกอย่างเดียว ถ้าในอนาคตให้กดเล่นในหน้าดูหนังของ Medikammer พร้อมไฟล์เสียงและซับที่จับคู่ไว้ได้ด้วย จะสะดวกขึ้นมาก (โดยเฉพาะสำหรับคนที่ไม่ได้ลง VLC/MPC-HC ไว้ในเครื่อง)


---

## ชุดที่ 2: `poster_image.rs` (+ `poster_image_tests.rs`), `rename.rs` (+ `rename_tests.rs`)

- **วันที่ตรวจ:** 15 ธันวาคม 2026
- **สรุปความรุนแรงที่พบ:** 🔴 P0: **0** | 🟠 P1: **5** | 🟡 P2: **5** | ⚪ สงสัย: **0**
- **ขอบเขตไฟล์ที่ตรวจ (4 ไฟล์สุดท้ายของราก `cover/`):**
  1. [poster_image.rs](file:///D:/movie-shelf/src-tauri/src/cover/poster_image.rs) (`src-tauri/src/cover/poster_image.rs` — 341 บรรทัด)
  2. [poster_image_tests.rs](file:///D:/movie-shelf/src-tauri/src/cover/poster_image_tests.rs) (`src-tauri/src/cover/poster_image_tests.rs` — 199 บรรทัด)
  3. [rename.rs](file:///D:/movie-shelf/src-tauri/src/cover/rename.rs) (`src-tauri/src/cover/rename.rs` — 222 บรรทัด)
  4. [rename_tests.rs](file:///D:/movie-shelf/src-tauri/src/cover/rename_tests.rs) (`src-tauri/src/cover/rename_tests.rs` — 170 บรรทัด)

---

### 1. สรุปบริบทโค้ด

กลุ่มนี้เป็นหัวใจด้านการประมวลผลรูปโปสเตอร์และการเปลี่ยนชื่อไฟล์หนังอย่างปลอดภัยบน **Tauri 2 (Rust / Windows)**:
- `poster_image.rs` อ่านรูป 9 ฟอร์แมต (รวม HEIC พร้อมดึงโปรไฟล์สี ICC Display P3 เองแล้วแปลงเป็น sRGB ด้วย `qcms`), หมุนตาม EXIF, ปรับเอียง (`tilt_fill`), ครอป/เติมขอบ/คงสัดส่วนเดิม, และเข้ารหัส JPG/PNG
- `rename.rs` ตรวจความถูกต้องของชื่อไฟล์บน Windows (อักขระต้องห้าม, ตัวอักษรล่องหน/Bidi, ชื่อสงวน 30 ชื่อ, `MAX_PATH` แบบ UTF-16), ย้ายชื่อด้วย Win32 `MoveFileExW` แบบไม่เขียนทับ (รองรับ `\\?\` long path), เปลี่ยนชื่อปกและภาพเฟรมตาม, และกันชนกับการสแกนคลังด้วย `Exclusive` Drop Guard

---

### 2. คะแนนภาพรวม: **8.4 / 10**

- **`poster_image.rs` (8.3 / 10):** งานประมวลผลภาพและสี ICC/EXIF ทำได้ละเอียดและคุณภาพสูงมาก มีจุดต้องเสริมเรื่องจำกัดขนาดอ่านไฟล์ `.heic` ใน `decode`, ใช้ `scopeguard` ลบไฟล์ชั่วคราวใน `decode_ffmpeg`, และดัก `NaN`/`Infinity` กับภาพ 0×0 ใน `render`/`tilt_fill`
- **`rename.rs` (8.5 / 10):** ออกแบบความปลอดภัยต่อไฟล์หนังได้ยอดเยี่ยมมาก (`MoveFileExW` ไม่ทับเด็ดขาด, `Exclusive` Drop Guard, `wide_long`, `file_id` ยอมให้เปลี่ยนแค่ตัวพิมพ์) เหลือแค่เก็บ `.unwrap()` 3 จุด, ทำ `check_rename`/`rename_movie` เป็น async, และใส่ `// SAFETY:` กำกับ `MoveFileExW`

---

### 3. ตารางสรุปด่าน 1 ถึง 7

| ด่าน | หัวข้อ | สถานะ | หมายเหตุ |
| :---: | :--- | :---: | :--- |
| **1** | ความปลอดภัย ตัวเลข เวลา และการจัดการ Error | **มีปัญหา** | `rename.rs` มี `.lock().unwrap()` 3 จุด และ `unsafe { MoveFileExW(...) }` ยังไม่มี `// SAFETY:`; `poster_image.rs` ยังไม่ดัก `NaN`/`Infinity` และภาพ 0×0 ใน `render`/`tilt_fill` |
| **2** | ข้อมูลและไฟล์ | **มีปัญหา** | `rename.rs` ป้องกันการเขียนทับดีมาก; `poster_image.rs` มี `std::fs::read` ไม่จำกัดขนาดกับ `.heic` และ `decode_ffmpeg` ไม่ลบไฟล์ชั่วคราวถ้า `ffmpeg` timeout |
| **3** | Concurrency และ Async | **มีปัญหา** | `check_rename` (เรียกทุกครั้งที่พิมพ์) และ `rename_movie` เป็น sync command ที่ทำ File I/O บน Main Thread เสี่ยงพิมพ์กระตุกหรือหน้าจอค้างบนไดรฟ์ช้า/NAS |
| **4** | Input Unicode และการแกะข้อความ | **ผ่าน** | `rename.rs` ตรวจอักขระต้องห้าม, ชื่อสงวน 30 ชื่อ, อักขระล่องหน/Bidi และนับความยาวด้วย UTF-16 ได้รอบคอบมาก |
| **5** | เครือข่ายและโปรแกรมภายนอก | **ผ่าน** | ไม่มีส่วนเครือข่าย · `decode_ffmpeg` ส่งอาร์กิวเมนต์แยก `OsStr`, ใช้ `-n` และมี timeout 90s |
| **6** | Rust Idioms Performance และ API | **มีปัญหา** | จุดเล็กน้อย เช่น `write_preview` ทำ `img.clone()` โดยไม่จำเป็นเมื่อ `scale >= 1.0`, `default_crop`/`default_crop_wide` โค้ดซ้ำกัน |
| **7** | Test Audit | **มีปัญหา** | คุณภาพเทสดีมาก (จำลอง file lock จริง, เช็ก SHA-256 ทุกไฟล์ในโฟลเดอร์, เทส HEIC Display P3 จริง) แต่ยังมี `.unwrap()` ใน `poster_image_tests.rs` (19 จุด) และ `rename_tests.rs` (32 จุด) |

---

### 4. บั๊กจริงและจุดเสี่ยง (P0 และ P1)

*(ไม่พบ P0 ที่ทำลายไฟล์หนังต้นฉบับหรือแครชจากอินพุตปกติ แต่พบจุดเสี่ยงระดับ **P1** จำนวน 5 จุด)*

#### 🟠 [P1-1] พบ `.unwrap()` ในโค้ดหลักของ `rename.rs` 3 จุด (เสี่ยงแครชลูกโซ่เมื่อ Mutex Poisoned)
- **ระดับความรุนแรง:** 🟠 **P1 (สูง — ฝ่าฝืนกฎ Zero Tolerance ด่าน 1)** — ไม่เกิดในการใช้งานปกติ แต่หากเธรดอื่นเคย panic จน `lib.movies` lock ติดพิษ คำสั่ง `check_rename`, `rename_in_library`, และ `rename_movie` จะ panic ตามทันที
- **ไฟล์ / ฟังก์ชัน / บรรทัด:** [rename.rs#L8](file:///D:/movie-shelf/src-tauri/src/cover/rename.rs#L8), [L146](file:///D:/movie-shelf/src-tauri/src/cover/rename.rs#L146) (`check_rename`), [L160](file:///D:/movie-shelf/src-tauri/src/cover/rename.rs#L160) (`rename_in_library`), [L190](file:///D:/movie-shelf/src-tauri/src/cover/rename.rs#L190) (`rename_movie`)
- **วิธีแก้:** ลบ `#![allow(clippy::unwrap_used)]` ที่บรรทัด 8 และเปลี่ยน `lib.movies.lock().unwrap()` ทั้ง 3 จุดเป็น `lib.movies.lock_or_recover()` (จาก `crate::app::lock::LockExt`)

#### 🟠 [P1-2] `check_rename` และ `rename_movie` ทำ File I/O แบบ Sync บน Main Thread
- **ระดับความรุนแรง:** 🟠 **P1 (สูง)** — `check_rename` ถูกเรียกทุกครั้งที่ผู้ใช้พิมพ์ชื่อไฟล์ หากหนังอยู่บน HDD ที่หลับอยู่หรือ NAS การเรียก `symlink_metadata` และ `file_id` บน Main Thread จะทำให้ช่องพิมพ์กระตุกหรือค้าง เช่นเดียวกับ `rename_movie` ที่ย้ายไฟล์หนัง + โฟลเดอร์เฟรม + เซฟคลังบน Main Thread
- **ไฟล์ / ฟังก์ชัน / บรรทัด:** [rename.rs#L144-L148](file:///D:/movie-shelf/src-tauri/src/cover/rename.rs#L144-L148) (`check_rename`), [L184-L218](file:///D:/movie-shelf/src-tauri/src/cover/rename.rs#L184-L218) (`rename_movie`)
- **วิธีแก้:** เปลี่ยน `check_rename` และ `rename_movie` เป็น `pub async fn` และโยนส่วน File I/O เข้า `tauri::async_runtime::spawn_blocking`

#### 🟠 [P1-3] `poster_image::decode` อ่านไฟล์ `.heic` ไม่จำกัดขนาด และ `decode_ffmpeg` ทิ้งไฟล์ชั่วคราวเมื่อ Timeout
- **ระดับความรุนแรง:** 🟠 **P1 (สูง)** — การเรียก `std::fs::read(path)` เพื่อดึง ICC จาก `.heic` ไม่มีเพดานขนาด (เสี่ยง OOM หากไฟล์ใหญ่ผิดปกติ) และใน `decode_ffmpeg` หาก `run_tool_timeout` คืน `Err` ก่อนถึงบรรทัด 131 ไฟล์ชั่วคราว `decode-*.png` จะไม่ถูกลบทิ้ง
- **ไฟล์ / ฟังก์ชัน / บรรทัด:** [poster_image.rs#L81](file:///D:/movie-shelf/src-tauri/src/cover/poster_image.rs#L81) (`decode`), [L115-L132](file:///D:/movie-shelf/src-tauri/src/cover/poster_image.rs#L115-L132) (`decode_ffmpeg`)
- **วิธีแก้:** อ่านส่วนต้นของ `.heic` ด้วย `File::open` + `.take(32 << 20)` (32 MB) แทน `std::fs::read`, และใช้ `let _guard = crate::app::outfile::scopeguard(png.clone());` ใน `decode_ffmpeg` ก่อนเรียก `run_tool_timeout`

#### 🟠 [P1-4] `poster_image::render` / `tilt_fill` / `default_crop` ไม่ดัก `NaN`/`Infinity` และภาพ 0×0
- **ระดับความรุนแรง:** 🟠 **P1 (สูง)** — หากรับ `Geometry` ที่มี `tilt = f64::INFINITY` หรือ `x/y/w/h = NaN` จากหน้าจอจะคำนวณพิกัดเพี้ยน และหาก `src` เป็นภาพ 0×0 บรรทัด `w - 1` (L189, L246) จะ panic (underflow)
- **ไฟล์ / ฟังก์ชัน / บรรทัด:** [poster_image.rs#L172-L200](file:///D:/movie-shelf/src-tauri/src/cover/poster_image.rs#L172-L200) (`tilt_fill`), [L214-L257](file:///D:/movie-shelf/src-tauri/src/cover/poster_image.rs#L214-L257) (`render`), [L260-L283](file:///D:/movie-shelf/src-tauri/src/cover/poster_image.rs#L260-L283) (`default_crop*`), [L307](file:///D:/movie-shelf/src-tauri/src/cover/poster_image.rs#L307) (`aspect_label`)
- **วิธีแก้:** ดัก `if w == 0 || h == 0` ตั้งแต่ต้น `tilt_fill`/`render`/`default_crop*`/`aspect_label` และเช็ก `.is_finite()` บน `g.tilt`, `g.x`, `g.y`, `g.w`, `g.h`

#### 🟠 [P1-5] บล็อก `unsafe { MoveFileExW(...) }` ใน `rename.rs` ขาดคอมเมนต์ `// SAFETY:`
- **ระดับความรุนแรง:** 🟠 **P1 (สูง — ฝ่าฝืนกฎด่าน 1 เรื่อง `unsafe`)** — โค้ดปลอดภัยดีอยู่แล้ว (buffer UTF-16 มี NUL ปิดท้ายและมีอายุตลอดการเรียก) แต่ยังไม่มีคอมเมนต์ `// SAFETY:` กำกับ
- **ไฟล์ / ฟังก์ชัน / บรรทัด:** [rename.rs#L126](file:///D:/movie-shelf/src-tauri/src/cover/rename.rs#L126) — `move_no_replace`
- **วิธีแก้:** เพิ่มคอมเมนต์ `// SAFETY:` อธิบายเงื่อนไขของพอยน์เตอร์ UTF-16 NUL-terminated ก่อนบรรทัด `unsafe`

---

### 5. จุดปรับสไตล์และโครงสร้าง (P2)

1. **[poster_image.rs#L328-L333](file:///D:/movie-shelf/src-tauri/src/cover/poster_image.rs#L328-L333) (`write_preview`):** เมื่อ `scale >= 1.0` มีการเรียก `img.clone()` ทั้งภาพแค่เพื่อส่ง `&small` เข้า `encode()` สามารถส่ง `img` ตรงๆ ได้โดยไม่ต้อง clone
2. **[poster_image.rs#L259-L283](file:///D:/movie-shelf/src-tauri/src/cover/poster_image.rs#L259-L283) (`default_crop_wide`, `default_crop`):** สูตรเดียวกันเป๊ะ ต่างกันแค่ `target` สามารถรวมเป็น helper เดียวได้
3. **[rename.rs#L190-L195](file:///D:/movie-shelf/src-tauri/src/cover/rename.rs#L190-L195) (`rename_movie`):** อ่าน `old_path` ก่อนเข้า `Exclusive` lock และเรียก `take_rescan()` ก่อน `rename_beside`/`rename_frames`/`lib.save()` (ควรให้ `rename_in_library` คืน `old_path` มาด้วย และสั่ง `take_rescan()` ท้ายสุดหลังย้ายปก/เฟรมเสร็จ)
4. **[poster_image.rs#L135-L140](file:///D:/movie-shelf/src-tauri/src/cover/poster_image.rs#L135-L140) (`unique`):** `N.fetch_add(1) % 1000` วนซ้ำหากเรียกเกิน 1,000 ครั้งภายใน 1 มิลลิวินาที (โอกาสเกิดน้อยมาก)
5. **[poster_image_tests.rs](file:///D:/movie-shelf/src-tauri/src/cover/poster_image_tests.rs) & [rename_tests.rs](file:///D:/movie-shelf/src-tauri/src/cover/rename_tests.rs):** มี `.unwrap()` ในไฟล์เทส (19 จุด และ 32 จุดตามลำดับ)

---

### 6. จุดโหว่ของเทส (Test Audit)

1. **ใช้ `.unwrap()` ในไฟล์เทส (Test Audit):**
   - [poster_image_tests.rs](file:///D:/movie-shelf/src-tauri/src/cover/poster_image_tests.rs): **19 จุด** (บรรทัด `13, 51, 52, 62, 73 (×2), 93, 121, 124, 126, 127, 129, 130, 136, 140, 180, 190, 191, 195`)
   - [rename_tests.rs](file:///D:/movie-shelf/src-tauri/src/cover/rename_tests.rs): **32 จุด** (บรรทัด `12, 16, 18, 21, 23, 36, 41, 42, 53, 75, 76, 79, 80, 88, 89, 90, 99, 100, 101, 103, 115, 117, 118, 127, 129, 130, 143, 144, 146, 150, 156, 167`)
   - *แนวทางแก้:* เปลี่ยนเป็น `.expect("เหตุผล...")` หรือให้ฟังก์ชันเทสคืน `Result` แล้วใช้ `?`
2. **เคสขอบที่ยังขาดเทสคุม:**
   - `poster_image.rs`: ขาดเทส `render` กับ `tilt = f64::NAN`/`f64::INFINITY` และ `heic_icc` กับข้อมูลผิดรูป (`size < 12`, `end > len`)
   - `rename.rs`: ขาดเทส `wide_long` กับ UNC path (`\\server\share\...` ยาวเกิน 248 ตัวอักษร)

---

### 7. Actionable Checklist (ชุดที่ 2 — สำหรับส่งให้ AI ลงมือแก้)

> **ข้อกำหนด:** แก้เฉพาะรายการด้านล่าง ห้ามรีแฟกเตอร์นอกรายการ ห้ามเปลี่ยน public API ที่ไม่จำเป็น และห้ามเพิ่ม crate ใหม่

1. **[P1] ลบ `.unwrap()` ใน `rename.rs`, ใส่ `// SAFETY:`, และทำ `check_rename`/`rename_movie` เป็น Async**
   - **ไฟล์:** `src-tauri/src/cover/rename.rs`, `src-tauri/src/cover/rename_tests.rs`
   - **ฟังก์ชัน:** `move_no_replace`, `check_rename`, `rename_in_library`, `rename_movie`
   - **สิ่งที่ต้องเปลี่ยน:** ลบ `#![allow(clippy::unwrap_used)]`, เปลี่ยน `lib.movies.lock().unwrap()` ทั้ง 3 จุดเป็น `lib.movies.lock_or_recover()`, ใส่ `// SAFETY:` เหนือ `MoveFileExW`, เปลี่ยน `check_rename` และ `rename_movie` เป็น `pub async fn` + `spawn_blocking`, และย้าย `take_rescan()` ไปทำหลัง `rename_beside`/`rename_frames`/`lib.save()`
   - **ผลที่ต้องได้:** ไม่มี `.unwrap()` ในโค้ดหลัก, ช่องพิมพ์เปลี่ยนชื่อไม่กระตุกบนไดรฟ์ช้า, และตัวสแกนคลังไม่ชนจังหวะย้ายไฟล์เฟรม
   - **ชื่อเทสที่ต้องเพิ่ม:** `wide_long_prefixes_long_unc_path`

2. **[P1] จำกัดขนาดอ่าน `.heic`, ใช้ `scopeguard` ใน `decode_ffmpeg`, และดัก `NaN`/`0×0` ใน `poster_image.rs`**
   - **ไฟล์:** `src-tauri/src/cover/poster_image.rs`, `src-tauri/src/cover/poster_image_tests.rs`
   - **ฟังก์ชัน:** `decode`, `decode_ffmpeg`, `tilt_fill`, `render`, `write_preview`
   - **สิ่งที่ต้องเปลี่ยน:** อ่านส่วนต้นของ `.heic` ด้วย `File::open` + `.take(32 << 20)`; ใช้ `scopeguard(png.clone())` ใน `decode_ffmpeg`; ดัก `w == 0 || h == 0` และ `is_finite()` ใน `tilt_fill`/`render`; ตัด `img.clone()` ใน `write_preview`
   - **ผลที่ต้องได้:** ไม่เสี่ยง OOM จาก `.heic`, ไม่ทิ้งไฟล์ชั่วคราวเมื่อ timeout, และไม่ panic เมื่อรับค่า `Geometry` ผิดปกติ
   - **ชื่อเทสที่ต้องเพิ่ม:** `heic_icc_rejects_malformed_and_render_handles_non_finite_geometry`

3. **[P2 / Test Audit] ลบ `.unwrap()` ใน `poster_image_tests.rs` และ `rename_tests.rs`**
   - **ไฟล์:** `src-tauri/src/cover/poster_image_tests.rs`, `src-tauri/src/cover/rename_tests.rs`
   - **ฟังก์ชัน:** ฟังก์ชันเทสทั้งหมดที่ยังมี `.unwrap()`
   - **สิ่งที่ต้องเปลี่ยน:** เปลี่ยน `.unwrap()` ทั้งหมดเป็น `.expect("เหตุผล...")` หรือ `?`
   - **ผลที่ต้องได้:** ไฟล์เทสทั้งหมดในราก `cover/` ผ่านกฎ Zero Tolerance (0 `.unwrap()`)

### คำสั่งตรวจสอบหลังแก้ (ต้องผ่าน 0 warning)
```bash
cargo fmt
cargo clippy --all-targets --all-features -- -D warnings
cargo test --all-features
cargo audit
```

### 8. มุมมองที่อาจตกหล่น & ไอเดียต่อยอด (Blind Spots & Nice-to-Have)
- **ช่องพิมพ์เปลี่ยนชื่อกระตุกบน NAS/HDD ที่หลับอยู่ (`rename.rs`):** เพราะ `check_rename` ถูกเรียกทุกครั้งที่พิมพ์และแตะดิสก์แบบ sync บน Main Thread พอแก้เป็น `async` + `spawn_blocking` จะพิมพ์ลื่นขึ้นทันที
- **จังหวะ `take_rescan()` ใน `rename_movie`:** ตอนนี้สั่ง `scan_library` ทันทีหลังเปลี่ยนชื่อไฟล์หนัง แต่ก่อนเปลี่ยนชื่อปก (`rename_beside`) และโฟลเดอร์เฟรม (`rename_frames`) ถ้าย้ายไปสั่งท้ายสุดหลัง `lib.save()` จะลดโอกาสสแกนชนไฟล์ที่กำลังย้ายอยู่
- **ไฟล์ HEIC จากกล้องบางรุ่นที่ใส่กล่อง `colrprof` หลังข้อมูลภาพ (`poster_image.rs`):** การอ่านด้วย `.take(32 << 20)` ครอบคลุมรูปมือถือทั่วไป 99.9% อยู่แล้ว (รูป iPhone 12–48MP ปกติ 2–8 MB) และช่วยกัน OOM หากผู้ใช้เผลอส่งไฟล์ขนาดหลาย GB ที่ตั้งนามสกุล `.heic`
