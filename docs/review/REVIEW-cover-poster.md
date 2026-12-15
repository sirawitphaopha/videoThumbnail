# รายงานการตรวจโค้ด Rust — โมดูล `cover/poster/`

> BUGS ข้อ 601.5 (docs/bugs/BUGS-600-699.md) · ✅ แคลร์ประเมินครบ 15 ข้อกับไอเดีย 5 ข้อแล้ว 15 ธ.ค. 2569 ด้วยการอ่านโค้ด
> ✅ **แก้ครบ 10 ข้อกับที่เจอเพิ่ม 15 ธ.ค. 2569 เครื่องบ้าน (BUGS ข้อ 606)** อ่านรายการปกเดิมไม่ได้ลอง .bak ไม่ได้อีกไม่แก้ไฟล์ (load_strict) · บันทึกรายการก่อนลบรูปเกินโควตา · ปกเดิมผูกกับรหัสเรื่อง เปลี่ยนชื่อแล้วยังคืนได้ (belongs movie_id) · poster_check_name กับ poster_old_covers ทำนอกเธรดหน้าจอ · ดึงปกเดิมไม่ทันไม่ทิ้งไฟล์ค้าง · กดหยุดแล้วไม่ตรวจต่อ · mkvpropedit ล้มใช้ explain_fail · verify_cover ใช้ scopeguard · ถอด unwrap ของ poster_render กับป้าย allow · same_path ไม่สน / กับ \ · เทสลบโฟลเดอร์ชั่วคราว
> เทสใหม่ old_covers_follow_the_movie_id_after_rename broken_index_uses_backup_or_refuses folder_images_put_this_movie_first_and_count_all · ทำโค้ดพังแล้วแดง · ✅ ข้อ 601.5.2 รายการรูปในโฟลเดอร์ทีละหน้า 40 รูป เรื่องนี้ขึ้นก่อน บอกจำนวน ค้นชื่อได้

## ผลประเมินของแคลร์ 15 ธ.ค. 2569

ควรแก้ 10 · ไม่แก้ 5 · ไม่เจอจุดที่ทำไฟล์หนังเสีย ด่านก่อนแตะไฟล์กับตรวจหลังแก้ครบ · ไฟล์อยู่ `src-tauri/src/cover/poster/`

| ข้อ | เรื่อง | พี่กันเจอได้จริงไหม | ตัดสิน |
|---|---|---|---|
| ชุด 2 P1-1 | อ่านรายการปกเดิมไม่ได้ แล้วถือว่าว่าง บันทึกทับ | **เจอได้ แม้ยาก** index.json ถูกล็อกหรือเสียตอนเปลี่ยนปกพอดี คืนปกเดิมของทุกเรื่องไม่ได้ ไฟล์รูปยังอยู่แต่ไม่มีรายการบอกว่าเป็นของเรื่องไหน · สำเนา .bak มีแต่ไม่เคยถูกอ่าน | แก้ก่อนเพื่อน อ่านไม่ได้ลอง .bak ไม่ได้อีกให้บอกแล้วไม่แก้ไฟล์หนัง |
| ชุด 1 P1-2 | พิมพ์ชื่อไฟล์ใหม่แล้วหน้าต่างค้าง | **เจอได้** ตอนไดรฟ์หนังหลับ | แก้ ย้ายไปเบื้องหลัง |
| ชุด 2 P1-2 | คลิกขวาที่หนังแล้วอ่านรูปปกเดิมทุกใบบนเธรดหน้าต่าง · ไฟล์ค้างตอนดึงไม่ทัน | **เจอได้** หน่วงนิดเดียว เรื่องละไม่เกิน 10 ถึง 50 รูป | แก้ ย้ายไปเบื้องหลัง ลบไฟล์ค้าง |
| ชุด 1 P2-5 | กดหยุดช่วงท้ายแล้วยังตรวจไฟล์ใหม่ต่อ | **เจอได้** | แก้ เช็กหยุดก่อนตรวจ · ส่วนจำกัดจำนวนข้อผิดพลาดไม่ใส่ เครื่องมือพิมพ์ไม่กี่บรรทัด |
| ชุด 1 P2-4 · ชุด 2 P2-2 | ข้อความตอน mkvpropedit ล้ม | **เจอได้** เห็นข้อความอังกฤษ หรือว่างเมื่อโปรแกรมพัง · ลองแล้วข้อผิดพลาดออกช่องปกติไม่ใช่ช่อง stderr | แก้ **แต่ใช้ explain_fail ตัวแปลสาเหตุเป็นไทยที่มีอยู่แล้ว** ไม่ใช่อ่าน stderr ตามที่เสนอ |
| ชุด 1 P1-4 | ไฟล์ชั่วคราวค้างตอนตรวจปกไม่ทัน | ไม่เห็น | แก้ ใช้ scopeguard ที่มีอยู่ |
| ชุด 1 P2-1 | unwrap ใน poster_render กับเช็กช่องปกช้าไป | ไม่ | แก้ แล้วถอดป้ายของฟังก์ชัน |
| ชุด 2 P2-1 | เทียบที่อยู่ไม่สน / กับ \\ | ไม่ | แก้ ใช้ same_path ตัวกลาง |
| ชุด 2 P2-3 | เทสไม่ลบโฟลเดอร์ชั่วคราว | เป็นเรื่องเทส | แก้ · unwrap ในเทสไม่แตะ โปรเจกต์อนุญาต |
| ชุด 1 P1-1 | ภาพเล็กสะสมไม่จำกัด | ไม่ สร้างเฉพาะโฟลเดอร์ที่กดปุ่มรูปในโฟลเดอร์หนัง ไม่ใช่ปกบนชั้นวาง โฟลเดอร์ละไม่เกิน 40 รูป ล้างทุกครั้งที่เปิดโปรแกรม | ไม่แก้เรื่องสะสม · **แต่เพดาน 40 รูปเป็นบั๊กอีกตัว** พี่กันทักว่ามีโฟลเดอร์ 900 กว่าเรื่อง (BUGS ข้อ 601.5.2) |
| ชุด 1 P1-3 | ลบเวลา 1 วินาทีแล้วล้ม | **เกิดไม่ได้** ต้องเปิดโปรแกรมภายใน 1 วินาทีหลังเปิดเครื่อง | ไม่แก้ |
| ชุด 1 P2-2 | เช็ก is_file | ไม่ โฟลเดอร์อ่านเป็นรูปไม่ได้ ได้ข้อความบอกอยู่แล้ว | ไม่แก้ |
| ชุด 1 P2-3 | saturating_add ที่ว่าง | เกิดไม่ได้ ใช้ขนาดไฟล์จริงบนดิสก์ ไม่ใช่เลขจากในไฟล์ | ไม่แก้ |
| ชุด 2 P2-4 | unwrap ใน state_tests | เป็นเรื่องเทส | ไม่แก้ clippy.toml อนุญาต |

**แคลร์เจอเพิ่ม** keep_old ลบรูปเก่าที่เกินโควตาก่อนบันทึกรายการ บันทึกไม่สำเร็จรูปเก่าหายไปแล้ว · ควรบันทึกก่อนแล้วค่อยลบ แก้พร้อมชุด 2 P1-1

### มุมมองที่ตกหล่นกับไอเดีย (หัวข้อ 8)

| ข้อ | เจมเสนอ | ตัดสิน | เหตุผล |
|---|---|---|---|
| ชุด 2 ข้อ 1 | เปลี่ยนชื่อหนังแล้วปกเดิมหลุด | ✅ **ทำแล้ว 15 ธ.ค. 2569** ควรทำ เป็นบั๊กจริงที่เจอง่ายสุดในรายงานนี้ | ยืนยันจากโค้ด รายการปกเดิมผูกกับที่อยู่ไฟล์ และไม่มีที่ไหนแก้ตามตอนเปลี่ยนชื่อ · เปลี่ยนปกแล้วเปลี่ยนชื่อหนัง คืนปกเดิมหาไม่เจอ · โดนทั้งเปลี่ยนชื่อในโปรแกรม เปลี่ยนชื่อหนังผู้ใหญ่ และย้ายไฟล์นอกโปรแกรม · แก้ด้วยการผูกกับรหัสเรื่องในคลังที่ตามไฟล์ไปเอง ดีกว่าไล่แก้ที่อยู่ทุกทาง เก็บที่อยู่ไว้ใช้กับรายการเก่า |
| ชุด 2 ข้อ 2 | ปุ่มล้างปกเดิมของหนังที่ไม่มีแล้ว | ✅ **ทำแล้ว 15 ธ.ค. 2569** แบบเลือกเอง พี่กันเคาะ (BUGS ข้อ 601.5.1 · ปุ่ม ล้างปกเดิม… ในหน้าตั้งค่า แยกสถานะไดรฟ์ไม่ได้เสียบกับหาไฟล์ไม่เจอ ลงถังขยะ) | มีประโยชน์ แต่ไม่เจอไฟล์ไม่ได้แปลว่าลบแล้ว ไดรฟ์นอกอาจแค่ไม่ได้เสียบ ปกที่สะสมจะหาย · ถ้าทำ ให้เห็นรายชื่อก่อน เลือกเอง แล้วลงถังขยะ |
| ชุด 1 ข้อ 3 | เช็กหยุดก่อนตรวจไฟล์ใหม่ | ทำ | รวมกับชุด 1 P2-5 |
| ชุด 1 ข้อ 2 | อ่าน stderr ของ mkvpropedit | ทำแบบอื่น | รวมกับชุด 1 P2-4 |
| ชุด 1 ข้อ 1 | ภาพเล็กค้างข้ามโฟลเดอร์ | ไม่ทำ | เหตุผลเดียวกับชุด 1 P1-1 |

> รายงานสะสมผลการตรวจโค้ดในโฟลเดอร์ `src-tauri/src/cover/poster/` (11 ไฟล์ · แบ่งเป็นชุดที่ 3 และชุดที่ 4 ของกลุ่ม `cover/`)

### เกณฑ์ระดับความรุนแรงของ Bug (Severity)
| ระดับ | ความหมาย | แนวทางจัดการ |
| :---: | :--- | :--- |
| 🔴 **P0 (วิกฤต)** | ข้อมูลหายหรือเสียจริง / โปรแกรมแครชทันทีจากอินพุตหรือการใช้งานปกติ / ช่องโหว่ความปลอดภัยจริง | **ต้องแก้ทันที** ห้ามปล่อยผ่าน |
| 🟠 **P1 (สูง)** | ผลลัพธ์ผิดในเคสที่เจอได้จริง / โปรแกรมค้าง / ช้าหรือกินแรมจนใช้งานไม่ได้ / `.unwrap()` ในโค้ดหลักที่พึ่งเงื่อนไขยาก | **ควรแก้ก่อนปล่อยเวอร์ชัน** |
| 🟡 **P2 (ปานกลาง/ต่ำ)** | สไตล์ / ความอ่านง่าย / ประสิทธิภาพเล็กน้อย / `.unwrap()` ในไฟล์เทส / เคสขอบที่เกิดยาก | **ปรับปรุงเมื่อสะดวก** |
| ⚪ **สงสัย** | ยังไม่เห็นโค้ดปลายทางที่ถูกเรียก ต้องตรวจไฟล์อื่นเพิ่มเพื่อยืนยัน | **ตรวจเพิ่มก่อนตัดสินใจแก้** |

### สรุปภาพรวมทั้งหมด (ครบ 100%: 2 ชุด / 11 ไฟล์ใน `cover/poster/`)
| ชุด | ไฟล์ที่ตรวจ | คะแนน | 🔴 P0 | 🟠 P1 | 🟡 P2 | ⚪ สงสัย |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: |
| **1 (ชุด 3)** | `mod.rs`, `apply.rs`, `apply_cover.rs`, `apply_new.rs`, `prev.rs` | **8.7 / 10** | 0 | 4 | 5 | 0 |
| **2 (ชุด 4)** | `cover_plan.rs`, `cover_plan_tests.rs`, `oldcover.rs`, `oldcover_tests.rs`, `name_tests.rs`, `state_tests.rs` | **8.8 / 10** | 0 | 2 | 4 | 0 |
| **รวม** | **ครบทั้ง 7 ไฟล์หลัก + 4 ไฟล์เทส (11 / 11 ไฟล์)** | **8.75 / 10** | **0** | **6** | **9** | **0** |

---

## ชุดที่ 1 (ชุด 3): `mod.rs`, `apply.rs`, `apply_cover.rs`, `apply_new.rs`, `prev.rs`

- **วันที่ตรวจ:** 15 ธันวาคม 2026
- **สรุปความรุนแรงที่พบ:** 🔴 P0: **0** | 🟠 P1: **4** | 🟡 P2: **5** | ⚪ สงสัย: **0**
- **ขอบเขตไฟล์ที่ตรวจ (5 ไฟล์):**
  1. [mod.rs](file:///D:/movie-shelf/src-tauri/src/cover/poster/mod.rs) (`src-tauri/src/cover/poster/mod.rs` — 453 บรรทัด)
  2. [apply.rs](file:///D:/movie-shelf/src-tauri/src/cover/poster/apply.rs) (`src-tauri/src/cover/poster/apply.rs` — 300 บรรทัด)
  3. [apply_cover.rs](file:///D:/movie-shelf/src-tauri/src/cover/poster/apply_cover.rs) (`src-tauri/src/cover/poster/apply_cover.rs` — 106 บรรทัด)
  4. [apply_new.rs](file:///D:/movie-shelf/src-tauri/src/cover/poster/apply_new.rs) (`src-tauri/src/cover/poster/apply_new.rs` — 127 บรรทัด)
  5. [prev.rs](file:///D:/movie-shelf/src-tauri/src/cover/poster/prev.rs) (`src-tauri/src/cover/poster/prev.rs` — 55 บรรทัด)
  - *หมายเหตุ:* ไฟล์เทส (`name_tests.rs`, `state_tests.rs`, `cover_plan_tests.rs`, `oldcover_tests.rs`) อยู่ในชุด 4

---

### 1. สรุปบริบทโค้ด

กลุ่มนี้เป็นระบบหลักของหน้า **ใส่โปสเตอร์** บน **Tauri 2 (Rust / Windows)** ที่ผ่านการปรับปรุงและเก็บงานจาก audit รอบก่อนๆ มาแล้วอย่างเข้มข้น:
- `mod.rs` จัดการสถานะของหน้า (`PosterState`), เปิดรูป (`poster_open`), ครอป/เข้ารหัส (`poster_render`), ดูรูปเต็มจอ (`poster_view`), สแกนรูปในโฟลเดอร์หนัง (`poster_folder_images`), อ่านข้อมูลหนัง (`poster_inspect`), และตัวคุม `poster_apply` พร้อม `Running` Drop Guard
- `apply.rs` ตรวจสอบเงื่อนไขก่อนลงมือ (ลายนิ้วมือรูป `chosen_sha`, ไฟล์ถูกเปิดอยู่, ที่ว่างดิสก์, ตรวจไฟล์ต้นทาง `read_all`, ตรวจปกหลังแนบ `verify_cover`)
- `apply_cover.rs` แก้รูปแนบในไฟล์ MKV เดิมด้วย `mkvpropedit` (เก็บปกเดิมก่อนแก้, ตรวจ SHA-256 ปก, และอ่านตรวจทุกแพ็กเก็ตหลังแก้)
- `apply_new.rs` ห่อเป็น MKV (`mkvmerge`) หรือส่งออก MP4 (`ffmpeg`) ลงไฟล์ `.partial` พร้อมลงทะเบียน `inflight` และตรวจเทียบต้นทาง
- `prev.rs` จำรูปที่กดใช้ไว้ก่อนเปิดรูปใหม่เพื่อคืนค่าได้เมื่อกดยกเลิกหน้าครอป

---

### 2. คะแนนภาพรวม: **8.7 / 10**

โค้ดกลุ่มนี้ **แข็งแรงและรอบคอบมาก** ค่ะ — จุดเสี่ยงหนักๆ (เช่น Drop Guard ของ `running`, `chosen_sha` กันรูปทับข้ามหน้า, `inflight::track`, เก็บปกเดิมก่อน `mkvpropedit`, และลำดับล็อกใน `prev.rs`) ถูกปิดไว้หมดแล้ว เหลือแค่จุดปลีกย่อยระดับ P1/P2 ดังนี้:
- **`prev.rs` (9.5 / 10):** สะอาดมาก รักษาลำดับล็อก (`rendered` → `source`) ตรงกับ `poster_render` ไม่มีช่องว่างให้เกิด race
- **`apply_cover.rs` (9.2 / 10):** รอบคอบมากทั้งการสำรองปกเดิม การเช็ก `not_in_use` ซ้ำ และการอ่านตรวจทั้งไฟล์หลังแก้
- **`apply.rs` (8.5 / 10)** และ **`apply_new.rs` (8.5 / 10):** คุมโฟลว์ได้ดี มีจุดปรับเรื่อง `Instant` subtraction และ `scopeguard` ใน `verify_cover`
- **`mod.rs` (8.2 / 10):** โครงสร้างชัดเจน แต่มี `PosterState.thumbs` โตไม่จำกัดและ `poster_check_name` ทำ File I/O บน Main Thread

---

### 3. ตารางสรุปด่าน 1 ถึง 7

| ด่าน | หัวข้อ | สถานะ | หมายเหตุ |
| :---: | :--- | :---: | :--- |
| **1** | ความปลอดภัย ตัวเลข เวลา และการจัดการ Error | **มีปัญหา** | `Instant::now() - Duration::from_secs(1)` เสี่ยง panic (underflow) ใน `apply.rs`/`apply_new.rs`; มี `cache.as_ref().unwrap()` 1 จุดใน `mod.rs` (ไม่ panic จริงแต่ควรลบ `#[allow(clippy::unwrap_used)]`) |
| **2** | ข้อมูลและไฟล์ | **มีปัญหา** | Atomic/inflight write และ `keep_old` ดีมาก; แต่ `PosterState.thumbs` โตไม่จำกัด (`Unbounded Growth`) และ `verify_cover` ไม่ใช้ `scopeguard` ลบไฟล์ชั่วคราวเมื่อ `mkvextract` timeout |
| **3** | Concurrency และ Async | **มีปัญหา** | `poster_apply` ใช้ `Running` Drop Guard และ `prev.rs` คุมลำดับล็อกดีมาก; แต่ `poster_check_name` เป็น sync command แตะดิสก์บน Main Thread ทุกครั้งที่พิมพ์ |
| **4** | Input Unicode และการแกะข้อความ | **ผ่าน** | การตัดข้อความ error ด้วย `.chars().take(...)` และนับ `MAX_PATH_LEN` ด้วย UTF-16 ปลอดภัย |
| **5** | เครือข่ายและโปรแกรมภายนอก | **ผ่าน** | ไม่มีส่วนเครือข่าย · `mkvpropedit`/`mkvmerge`/`ffmpeg`/`mkvextract` ส่งอาร์กิวเมนต์แยก `OsString`, ใช้ `-n`, และมี timeout ครบ |
| **6** | Rust Idioms Performance และ API | **มีปัญหา** | จุดเล็กน้อย เช่น `tool_errors` ไม่จำกัดขนาดใน `apply_new.rs`, `poster_render` เช็ก `slot` หลัง encode แล้ว, และ `apply_cover.rs` กรองเฉพาะคำว่า `"Error"` ใน stdout |
| **7** | Test Audit | **ตรวจไม่ได้เพราะไม่มีไฟล์** | ไฟล์เทสของ `cover/poster/` ทั้ง 4 ไฟล์อยู่ในชุด 4 — จะตรวจให้ครบในชุดถัดไป |

---

### 4. บั๊กจริงและจุดเสี่ยง (P0 และ P1)

*(ไม่พบ P0 ที่ทำลายไฟล์หนังต้นฉบับหรือแครชจากอินพุตปกติ พบจุดเสี่ยงระดับ **P1** จำนวน 4 จุด)*

#### 🟠 [P1-1] `PosterState.thumbs` โตไม่จำกัด (Unbounded Growth) และไม่ล้างไฟล์ `th-*.jpg` ระหว่างเซสชัน
- **ระดับความรุนแรง:** 🟠 **P1 (สูง)** — หากผู้ใช้เปิดดูรูปในโฟลเดอร์หนังหลายสิบถึงหลายร้อยโฟลเดอร์ `HashMap` ใน RAM และไฟล์ภาพเล็ก `th-*.jpg` ใน `previews/folder/` จะสะสมเพิ่มขึ้นเรื่อยๆ ไม่ถูกจำกัดหรือล้างจนกว่าจะปิดเปิดโปรแกรม
- **ไฟล์ / ฟังก์ชัน / บรรทัด:** [mod.rs#L47](file:///D:/movie-shelf/src-tauri/src/cover/poster/mod.rs#L47), [L316-L334](file:///D:/movie-shelf/src-tauri/src/cover/poster/mod.rs#L316-L334) — `poster_folder_images`
- **วิธีแก้:** ตั้งเพดานจำนวนรายการใน `st.thumbs` (เช่น สูงสุด 300–500 รายการ) เมื่อเกินให้ล้างรายการเก่าพร้อมลบไฟล์ `thumb` เก่าใน `previews/folder/`

#### 🟠 [P1-2] `poster_check_name` เป็น Sync Command ที่ทำ File I/O บน Main Thread ทุกครั้งที่พิมพ์
- **ระดับความรุนแรง:** 🟠 **P1 (สูง)** — เรียก `rename::check_name` (`symlink_metadata`, `file_id`) และ `target.exists()` บน Main UI Thread ทุกครั้งที่ผู้ใช้พิมพ์ชื่อไฟล์ใหม่ หากไฟล์หนังอยู่บน HDD ที่หลับอยู่หรือ NAS ช่องพิมพ์จะกระตุก/ค้าง
- **ไฟล์ / ฟังก์ชัน / บรรทัด:** [mod.rs#L391-L398](file:///D:/movie-shelf/src-tauri/src/cover/poster/mod.rs#L391-L398) — `poster_check_name`
- **วิธีแก้:** เปลี่ยนเป็น `pub async fn` + `tauri::async_runtime::spawn_blocking`

#### 🟠 [P1-3] `Instant::now() - Duration::from_secs(1)` เสี่ยง Panic (Underflow) และไม่เช็ก `is_finite()` บน `pct`/`us`
- **ระดับความรุนแรง:** 🟠 **P1 (สูง)** — การลบ `Instant` ตรงๆ อาจ panic หากเวลาทำงานเครื่องสั้นกว่า 1 วินาที และค่า `pct`/`us` จาก `parse::<f64>()` ยังไม่ได้กรอง `.is_finite()`
- **ไฟล์ / ฟังก์ชัน / บรรทัด:** [apply.rs#L249-L255](file:///D:/movie-shelf/src-tauri/src/cover/poster/apply.rs#L249-L255) (`read_all`), [apply_new.rs#L49, L54-L57](file:///D:/movie-shelf/src-tauri/src/cover/poster/apply_new.rs#L49) (`make_new`)
- **วิธีแก้:** ใช้ `Instant::now().checked_sub(Duration::from_secs(1)).unwrap_or_else(Instant::now)` และเพิ่ม `.filter(|v| v.is_finite())`

#### 🟠 [P1-4] `verify_cover` ไม่ใช้ `scopeguard` ลบไฟล์ชั่วคราวเมื่อ `mkvextract` คืน `Err` (Timeout)
- **ระดับความรุนแรง:** 🟠 **P1 (สูง)** — หาก `run_tool_timeout` ล้มเหลวหรือ timeout หลังเริ่มเขียนไฟล์ `verify-*` แล้ว ตัวดำเนินการ `?` จะออกจากฟังก์ชันก่อนถึงบรรทัดลบไฟล์ ทิ้งไฟล์ชั่วคราวค้างในโฟลเดอร์ `tmp`
- **ไฟล์ / ฟังก์ชัน / บรรทัด:** [apply.rs#L289-L295](file:///D:/movie-shelf/src-tauri/src/cover/poster/apply.rs#L289-L295) — `verify_cover`
- **วิธีแก้:** ใส่ `let _guard = scopeguard(out.clone());` ก่อนเรียก `run_tool_timeout`

---

### 5. จุดปรับสไตล์และโครงสร้าง (P2)

1. **[mod.rs#L169, L184, L207-L218](file:///D:/movie-shelf/src-tauri/src/cover/poster/mod.rs#L169) (`poster_render`):** เปลี่ยน `cache.as_ref().unwrap()` เป็น `cache.as_ref().ok_or("ยังไม่ได้เลือกรูปโปสเตอร์")?` แล้วลบ `#[allow(clippy::unwrap_used)]`; และตรวจความถูกต้องของ `slot` (`cover` / `cover_land`) ก่อน encode เพื่อไม่เสียเวลาและไม่เขียนไฟล์ preview ฟรีหาก `slot` ผิด
2. **[mod.rs#L104, L248, L368](file:///D:/movie-shelf/src-tauri/src/cover/poster/mod.rs#L104):** เช็ก `meta.is_file()` แทน `metadata(&p)` เฉยๆ
3. **[apply.rs#L155](file:///D:/movie-shelf/src-tauri/src/cover/poster/apply.rs#L155) (`apply`):** ใช้ `.saturating_add(...)` ในการคำนวณ `need`
4. **[apply_cover.rs#L68](file:///D:/movie-shelf/src-tauri/src/cover/poster/apply_cover.rs#L68) (`replace_cover`):** หาก `stdout` ของ `mkvpropedit` ไม่มีบรรทัดที่มีคำว่า `"Error"` ให้ fallback ไปดึงข้อความจาก `stderr` หรือบรรทัดแรกของ `stdout` เพื่อไม่ให้รายละเอียด error ว่างเปล่า
5. **[apply_new.rs#L59, L89](file:///D:/movie-shelf/src-tauri/src/cover/poster/apply_new.rs#L59) (`make_new`):** จำกัดขนาด `tool_errors` (เช่น `if tool_errors.len() < 10`) และเช็ก `if stop()` ก่อนเข้าขั้นตอน `verify` เพื่อไม่เสียเวลาตรวจไฟล์หลังผู้ใช้กดยกเลิก

---

### 6. จุดโหว่ของเทส (Test Audit)

*(รอตรวจไฟล์เทสทั้ง 4 ไฟล์ของ `cover/poster/` ในชุด 4)*

---

### 7. Actionable Checklist (ชุด 3 — สำหรับส่งให้ AI ลงมือแก้)

> **ข้อกำหนด:** แก้เฉพาะรายการด้านล่าง ห้ามรีแฟกเตอร์นอกรายการ ห้ามเปลี่ยน public API ที่ไม่จำเป็น และห้ามเพิ่ม crate ใหม่

1. **[P1] จำกัดขนาด `PosterState.thumbs` และทำ `poster_check_name` เป็น Async**
   - **ไฟล์:** `src-tauri/src/cover/poster/mod.rs`
   - **ฟังก์ชัน:** `poster_folder_images`, `poster_check_name`, `poster_render`
   - **สิ่งที่ต้องเปลี่ยน:** ตั้งเพดาน `st.thumbs` (เช่น 300 รายการ) พร้อมลบไฟล์ `thumb` เก่าเมื่อเกิน; เปลี่ยน `poster_check_name` เป็น `pub async fn` + `spawn_blocking`; และลบ `#[allow(clippy::unwrap_used)]` ใน `poster_render` โดยใช้ `ok_or(...)` แทน `.unwrap()`
   - **ผลที่ต้องได้:** Cache ไม่โตไม่จำกัด, ช่องพิมพ์ชื่อไม่กระตุกบนไดรฟ์ช้า, และไม่มี `#[allow(clippy::unwrap_used)]` เหลือใน `poster/mod.rs`

2. **[P1] แก้ `Instant` Underflow, กรอง `is_finite()`, และใช้ `scopeguard` ใน `verify_cover`**
   - **ไฟล์:** `src-tauri/src/cover/poster/apply.rs`, `src-tauri/src/cover/poster/apply_new.rs`, `src-tauri/src/cover/poster/apply_cover.rs`
   - **ฟังก์ชัน:** `read_all`, `verify_cover`, `make_new`, `replace_cover`
   - **สิ่งที่ต้องเปลี่ยน:** ใช้ `checked_sub` แทน `Instant::now() - Duration::from_secs(1)` และกรอง `.is_finite()` บน `pct`/`us`; ใส่ `scopeguard(out.clone())` ใน `verify_cover`; จำกัด `tool_errors.len() < 10` และเช็ก `stop()` ก่อน `verify` ใน `make_new`; และเพิ่ม fallback `stderr` ใน `replace_cover#L68`
   - **ผลที่ต้องได้:** ไม่มี panic จาก `Instant`, ไม่ทิ้งไฟล์ชั่วคราวค้างเมื่อ timeout, และข้อความ error ครบถ้วนขึ้น

### คำสั่งตรวจสอบหลังแก้ (ต้องผ่าน 0 warning)
```bash
cargo fmt
cargo clippy --all-targets --all-features -- -D warnings
cargo test --all-features
cargo audit
```

### 8. มุมมองที่อาจตกหล่น & ไอเดียต่อยอด (Blind Spots & Nice-to-Have)
- **ไฟล์ภาพเล็ก `th-*.jpg` ใน `previews/folder/` ค้างข้ามโฟลเดอร์ (`mod.rs`):** การเปิดปุ่ม "เปลี่ยนรูป" หลายๆ เรื่องจะสะสมไฟล์ภาพเล็กไว้ตลอดเซสชัน พอใส่เพดานและเก็บกวาดไฟล์เก่าใน `PosterState.thumbs` จะช่วยให้โฟลเดอร์ `previews` สะอาดอยู่เสมอ
- **ข้อความ error ของ `mkvpropedit` ตอนไม่เจอคำว่า `"Error"` (`apply_cover.rs`):** บางเคสข้อผิดพลาดของ `mkvpropedit` ออกทาง `stderr` หรือข้อความเตือนอื่น การ fallback อ่าน `stderr` จะช่วยให้พี่กันเห็นสาเหตุจริงทันทีโดยไม่ต้องไปไล่เปิด log
- **กดยกเลิกช่วงท้ายของ `make_new` (`apply_new.rs`):** เช็ก `stop()` อีกรอบก่อนเข้าขั้น `ffprobe` + `verify_cover` จะช่วยให้กดหยุดแล้วตอบสนองไวขึ้นโดยไม่ต้องรอตรวจไฟล์ที่กำลังจะลบทิ้ง


---

## ชุดที่ 2 (ชุด 4): `cover_plan.rs` (+ `cover_plan_tests.rs`), `oldcover.rs` (+ `oldcover_tests.rs`), `name_tests.rs`, `state_tests.rs`

- **วันที่ตรวจ:** 15 ธันวาคม 2026
- **สรุปความรุนแรงที่พบ:** 🔴 P0: **0** | 🟠 P1: **2** | 🟡 P2: **4** | ⚪ สงสัย: **0**
- **ขอบเขตไฟล์ที่ตรวจ (6 ไฟล์สุดท้ายของ `cover/poster/`):**
  1. [cover_plan.rs](file:///D:/movie-shelf/src-tauri/src/cover/poster/cover_plan.rs) (`src-tauri/src/cover/poster/cover_plan.rs` — 83 บรรทัด)
  2. [cover_plan_tests.rs](file:///D:/movie-shelf/src-tauri/src/cover/poster/cover_plan_tests.rs) (`src-tauri/src/cover/poster/cover_plan_tests.rs` — 58 บรรทัด)
  3. [oldcover.rs](file:///D:/movie-shelf/src-tauri/src/cover/poster/oldcover.rs) (`src-tauri/src/cover/poster/oldcover.rs` — 188 บรรทัด)
  4. [oldcover_tests.rs](file:///D:/movie-shelf/src-tauri/src/cover/poster/oldcover_tests.rs) (`src-tauri/src/cover/poster/oldcover_tests.rs` — 37 บรรทัด)
  5. [name_tests.rs](file:///D:/movie-shelf/src-tauri/src/cover/poster/name_tests.rs) (`src-tauri/src/cover/poster/name_tests.rs` — 91 บรรทัด)
  6. [state_tests.rs](file:///D:/movie-shelf/src-tauri/src/cover/poster/state_tests.rs) (`src-tauri/src/cover/poster/state_tests.rs` — 96 บรรทัด)

---

### 1. สรุปบริบทโค้ด

ครึ่งหลังของ `cover/poster/` เป็นส่วนวางแผนแทนที่ไฟล์แนบแบบคง UID (`cover_plan.rs`), ระบบสำรองและคืนปกเดิม (`oldcover.rs`), และชุดไฟล์เทสทั้งหมดของ `cover/poster/` บน **Tauri 2 (Rust / Windows)**:
- `cover_plan.rs` เป็นฟังก์ชันคำนวณล้วน วางแผน `--replace-attachment` / `--delete-attachment` / `--update-attachment` ของ `mkvpropedit` ด้วยเลข ID
- `oldcover.rs` ดึงปกเดิมออกมาสำรองใน `<app_local_data>/cover-backup/` พร้อม `index.json` (เขียนแบบ atomic), คืนปกเดิมเข้าไฟล์ MKV, และคำนวณสถิติปกสำรอง

---

### 2. คะแนนภาพรวม: **8.8 / 10**

- **`cover_plan.rs` + `cover_plan_tests.rs` (10 / 10 🌟):** สะอาดกริ๊บ 0 บั๊ก 0 `.unwrap()` ออกแบบดีมาก
- **`oldcover.rs` + `oldcover_tests.rs` (8.3 / 10):** การออกแบบสำรองปกก่อนแก้และการเขียน `index.json` แบบ `write_atomic` ทำได้ดีมาก เจอจุดสำคัญ 2 จุดคือ `load()` คืนค่าว่างเงียบแล้วเสี่ยงเซฟทับ `index.json` เดิมเมื่ออ่านไม่สำเร็จ, และคำสั่งอ่านรายการ/สถิติรันแบบ sync บน Main Thread

---

### 3. ตารางสรุปด่าน 1 ถึง 7

| ด่าน | หัวข้อ | สถานะ | หมายเหตุ |
| :---: | :--- | :---: | :--- |
| **1** | ความปลอดภัย ตัวเลข เวลา และการจัดการ Error | **ผ่าน** | โค้ดหลักไม่มี `.unwrap()` ไม่มี `unsafe` ไม่มีเลขล้น (มีเฉพาะ `.unwrap()` ในไฟล์เทสเก่า 2 ไฟล์ซึ่งสรุปในด่าน 7) |
| **2** | ข้อมูลและไฟล์ | **มีปัญหา** | `oldcover::load` คืน `vec![]` เงียบเมื่ออ่าน/parse `index.json` ล้ม แล้ว `keep_old` เอาไป `save()` ทับของเดิม (Load Failure); `keep_old` ไม่ใช้ `scopeguard` ลบไฟล์เมื่อ `mkvextract` timeout |
| **3** | Concurrency และ Async | **มีปัญหา** | `poster_old_covers` และ `poster_old_cover_stats` เป็น sync command ที่อ่าน `index.json` และเปิดไฟล์รูปอ่านขนาดบน Main Thread |
| **4** | Input Unicode และการแกะข้อความ | **ผ่าน** | จัดการชื่อไฟล์แนบและนามสกุลปลอดภัย |
| **5** | เครือข่ายและโปรแกรมภายนอก | **ผ่าน** | ไม่มีส่วนเครือข่าย · `mkvextract` / `mkvpropedit` ส่ง `OsString` แยกทีละตัวและมี timeout ครบ |
| **6** | Rust Idioms Performance และ API | **มีปัญหา** | จุดเล็กน้อย: `oldcover::same_path` ไม่ normalize `/` vs `\`, `restore_old#L161` ไม่มี fallback `stderr` |
| **7** | Test Audit | **มีปัญหา** | `cover_plan_tests.rs` และ `oldcover_tests.rs` **สะอาด 0 `.unwrap()`!** แต่ไฟล์เทสเก่า `name_tests.rs` (11 จุด) และ `state_tests.rs` (26 จุด) ยังมี `.unwrap()` |

---

### 4. บั๊กจริงและจุดเสี่ยง (P0 และ P1)

*(ไม่พบ P0 ที่ทำลายไฟล์หนังต้นฉบับ พบจุดเสี่ยงระดับ **P1** จำนวน 2 จุด)*

#### 🟠 [P1-1] `oldcover::load` กลบ Error ตอนโหลด `index.json` แล้ว `keep_old` เซฟทับของเดิม (Load Failure)
- **ระดับความรุนแรง:** 🟠 **P1 (สูง)** — หาก `index.json` อ่านไม่ได้ชั่วคราว (เช่น แอนตี้ไวรัสล็อกไฟล์ชั่วขณะ) หรือไฟล์ JSON เสียหาย `load(&root)` จะคืน `vec![]` เงียบๆ แล้ว `keep_old` จะเขียนทับ `index.json` ด้วยรายการใหม่แค่ 1 รูป ทำให้ประวัติปกเดิมของหนังทุกเรื่องก่อนหน้าหายจากดัชนี (ไฟล์รูปค้างเป็นขยะบนดิสก์)
- **ไฟล์ / ฟังก์ชัน / บรรทัด:** [oldcover.rs#L56-L58](file:///D:/movie-shelf/src-tauri/src/cover/poster/oldcover.rs#L56-L58) (`load`), [L84, L111](file:///D:/movie-shelf/src-tauri/src/cover/poster/oldcover.rs#L84) (`keep_old`)
- **วิธีแก้:** เพิ่ม `load_strict(root: &Path) -> Result<Vec<OldCover>, String>` ที่คืน `Ok(vec![])` เฉพาะกรณี `ErrorKind::NotFound` เท่านั้น หากเป็น I/O error หรือ JSON เสียให้คืน `Err(...)` และไม่เขียนทับ `index.json`

#### 🟠 [P1-2] `keep_old` ทิ้งไฟล์ค้างเมื่อ `mkvextract` Timeout และ `poster_old_covers`/`poster_old_cover_stats` ทำ File I/O แบบ Sync บน Main Thread
- **ระดับความรุนแรง:** 🟠 **P1 (สูง)** — หาก `mkvextract` timeout ไฟล์ที่เขียนค้างใน `cover-backup/` จะไม่ถูกลบ และคำสั่งดูรายการ/สถิติปกเดิมเปิดไฟล์รูปอ่านมิติภาพทีละไฟล์บน Main UI Thread
- **ไฟล์ / ฟังก์ชัน / บรรทัด:** [oldcover.rs#L94-L99](file:///D:/movie-shelf/src-tauri/src/cover/poster/oldcover.rs#L94-L99) (`keep_old`), [L117-L126](file:///D:/movie-shelf/src-tauri/src/cover/poster/oldcover.rs#L117-L126) (`poster_old_covers`), [L180-L188](file:///D:/movie-shelf/src-tauri/src/cover/poster/oldcover.rs#L180-L188) (`poster_old_cover_stats`)
- **วิธีแก้:** ใช้ `scopeguard(out.clone())` (ปลดเมื่อเก็บสำเร็จ) ใน `keep_old` และเปลี่ยน `poster_old_covers` / `poster_old_cover_stats` เป็น `pub async fn` + `spawn_blocking`

---

### 5. จุดปรับสไตล์และโครงสร้าง (P2)

1. **[oldcover.rs#L48-L50](file:///D:/movie-shelf/src-tauri/src/cover/poster/oldcover.rs#L48-L50) (`same_path`):** ไม่ได้แปลง `/` เป็น `\` ก่อนเทียบ ควรใช้ `crate::grab::calc::same_path` เพื่อความสอดคล้องทั้งโปรเจกต์
2. **[oldcover.rs#L161](file:///D:/movie-shelf/src-tauri/src/cover/poster/oldcover.rs#L161) (`restore_old`):** กรอง error ของ `mkvpropedit` เฉพาะคำว่า `"Error"` ใน `stdout` ควรมี fallback อ่าน `stderr` เผื่อกรณีอื่น
3. **[name_tests.rs](file:///D:/movie-shelf/src-tauri/src/cover/poster/name_tests.rs):** มี `.unwrap()` 11 จุด และโฟลเดอร์ชั่วคราวที่ `folder()` สร้างไม่ได้ลบหลังจบเทส
4. **[state_tests.rs](file:///D:/movie-shelf/src-tauri/src/cover/poster/state_tests.rs):** มี `.unwrap()` 26 จุด

---

### 6. จุดโหว่ของเทส (Test Audit)

1. **สถานะ Zero Tolerance (`.unwrap()`):**
   - *ชมเชย:* [cover_plan_tests.rs](file:///D:/movie-shelf/src-tauri/src/cover/poster/cover_plan_tests.rs) และ [oldcover_tests.rs](file:///D:/movie-shelf/src-tauri/src/cover/poster/oldcover_tests.rs) **สะอาด 0 `.unwrap()`!**
   - *ต้องแก้ (ไฟล์เทสเก่า):* [name_tests.rs](file:///D:/movie-shelf/src-tauri/src/cover/poster/name_tests.rs) (11 จุด) และ [state_tests.rs](file:///D:/movie-shelf/src-tauri/src/cover/poster/state_tests.rs) (26 จุด) เปลี่ยนเป็น `.expect("...")` หรือ `?`
2. **เคสขอบที่ควรเพิ่ม:**
   - เทส `oldcover::load_strict` เมื่อ `index.json` เสียหายต้องคืน `Err` ไม่คืน `Ok(vec![])`

---

### 7. Actionable Checklist (ชุด 4 — สำหรับส่งให้ AI ลงมือแก้)

> **ข้อกำหนด:** แก้เฉพาะรายการด้านล่าง ห้ามรีแฟกเตอร์นอกรายการ ห้ามเปลี่ยน public API ที่ไม่จำเป็น และห้ามเพิ่ม crate ใหม่

1. **[P1] แก้ Load Failure ใน `oldcover::load`, ใช้ `scopeguard` ใน `keep_old`, และทำคำสั่งอ่านปกเดิมเป็น Async**
   - **ไฟล์:** `src-tauri/src/cover/poster/oldcover.rs`, `src-tauri/src/cover/poster/oldcover_tests.rs`
   - **ฟังก์ชัน:** `load`, `keep_old`, `poster_old_covers`, `poster_old_cover_stats`, `same_path`, `restore_old`
   - **สิ่งที่ต้องเปลี่ยน:** เพิ่ม `load_strict` ที่คืน `Err` เมื่ออ่าน/parse `index.json` ล้ม (คืน `Ok(vec![])` เฉพาะ `NotFound`) แล้วใช้ใน `keep_old`; จัดการลบไฟล์ค้างเมื่อ `mkvextract` timeout; เปลี่ยน `poster_old_covers` และ `poster_old_cover_stats` เป็น `pub async fn` + `spawn_blocking`; และ normalize `/` vs `\` ใน `same_path`
   - **ผลที่ต้องได้:** ไม่เขียนทับ `index.json` ด้วยรายการว่างเมื่ออ่านพลาด, ไม่ทิ้งไฟล์ค้าง, และไม่บล็อก Main Thread
   - **ชื่อเทสที่ต้องเพิ่ม:** `load_strict_refuses_corrupted_index_instead_of_returning_empty`

2. **[P2 / Test Audit] ลบ `.unwrap()` ใน `name_tests.rs` และ `state_tests.rs`**
   - **ไฟล์:** `src-tauri/src/cover/poster/name_tests.rs`, `src-tauri/src/cover/poster/state_tests.rs`
   - **ฟังก์ชัน:** ฟังก์ชันเทสทั้งหมดที่ยังมี `.unwrap()`
   - **สิ่งที่ต้องเปลี่ยน:** เปลี่ยน `.unwrap()` ทั้งหมดเป็น `.expect("เหตุผล...")` หรือ `?` (และเพิ่ม Drop Guard ลบโฟลเดอร์ชั่วคราวใน `name_tests.rs`)
   - **ผลที่ต้องได้:** ไฟล์เทสทั้งหมดใน `cover/poster/` ผ่านกฎ Zero Tolerance (0 `.unwrap()`)

### คำสั่งตรวจสอบหลังแก้ (ต้องผ่าน 0 warning)
```bash
cargo fmt
cargo clippy --all-targets --all-features -- -D warnings
cargo test --all-features
cargo audit
```

### 8. มุมมองที่อาจตกหล่น & ไอเดียต่อยอด (Blind Spots & Nice-to-Have)
- **เปลี่ยนชื่อไฟล์หนัง (`rename_movie`) แล้วประวัติปกเดิมใน `cover-backup/index.json` หลุดการเชื่อม (`oldcover.rs`):** ตอนนี้ `OldCover` ผูกกับ `path` ของไฟล์หนัง ถ้าผู้ใช้เปลี่ยนปกแล้วต่อมาเปลี่ยนชื่อไฟล์หนังบนชั้นวาง เมนูคลิกขวา "คืนปกเดิม" จะหาปกเดิมของเรื่องนั้นไม่เจอเพราะ `path` ใน `index.json` ยังเป็นชื่อเก่า — ถ้าให้ `rename_movie` อัปเดต `path` ใน `cover-backup/index.json` ตาม (หรือผูกด้วย `movie.id` / `file_id`) ปกเดิมจะตามชื่อใหม่ไปเสมอ!
- **ปุ่มล้างปกเดิมของหนังที่ลบออกจากเครื่องไปแล้ว (`oldcover.rs`):** ในหน้าตั้งค่ามีสถิติ `poster_old_cover_stats` แล้ว ถ้าเพิ่มปุ่ม "ล้างปกเดิมทั้งหมด" หรือ "เก็บกวาดปกของไฟล์ที่ไม่มีในเครื่องแล้ว" จะช่วยให้โฟลเดอร์ `cover-backup` บนไดรฟ์ C ไม่บวมในระยะยาว
