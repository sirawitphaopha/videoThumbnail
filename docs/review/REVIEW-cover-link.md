# รายงานการตรวจโค้ด Rust — โมดูล `cover/link/`

> BUGS ข้อ 601.6 (docs/bugs/BUGS-600-699.md) · ⏳ แคลร์ยังไม่ได้ประเมินกับโค้ด ประเมินทีละข้อก่อนแก้ แล้วจดผลในไฟล์นี้

> รายงานสะสมผลการตรวจโค้ดในโฟลเดอร์ `src-tauri/src/cover/link/` (10 ไฟล์ · แบ่งเป็นชุดที่ 5 และชุดที่ 6 ของกลุ่ม `cover/`)

### เกณฑ์ระดับความรุนแรงของ Bug (Severity)
| ระดับ | ความหมาย | แนวทางจัดการ |
| :---: | :--- | :--- |
| 🔴 **P0 (วิกฤต)** | ข้อมูลหายหรือเสียจริง / โปรแกรมแครชทันทีจากอินพุตหรือการใช้งานปกติ / ช่องโหว่ความปลอดภัยจริง | **ต้องแก้ทันที** ห้ามปล่อยผ่าน |
| 🟠 **P1 (สูง)** | ผลลัพธ์ผิดในเคสที่เจอได้จริง / โปรแกรมค้าง / ช้าหรือกินแรมจนใช้งานไม่ได้ / `.unwrap()` ในโค้ดหลักที่พึ่งเงื่อนไขยาก | **ควรแก้ก่อนปล่อยเวอร์ชัน** |
| 🟡 **P2 (ปานกลาง/ต่ำ)** | สไตล์ / ความอ่านง่าย / ประสิทธิภาพเล็กน้อย / `.unwrap()` ในไฟล์เทส / เคสขอบที่เกิดยาก | **ปรับปรุงเมื่อสะดวก** |
| ⚪ **สงสัย** | ยังไม่เห็นโค้ดปลายทางที่ถูกเรียก ต้องตรวจไฟล์อื่นเพิ่มเพื่อยืนยัน | **ตรวจเพิ่มก่อนตัดสินใจแก้** |

### สรุปภาพรวมทั้งหมด (ครบ 100%: 2 ชุด / 10 ไฟล์ใน `cover/link/`)
| ชุด | ไฟล์ที่ตรวจ | คะแนน | 🔴 P0 | 🟠 P1 | 🟡 P2 | ⚪ สงสัย |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: |
| **1 (ชุด 5)** | `mod.rs`, `commands.rs`, `images.rs`, `manual.rs`, `matcher.rs` | **8.1 / 10** | 0 | 6 | 6 | 0 |
| **2 (ชุด 6)** | `names.rs`, `pending.rs`, `rows.rs`, `save.rs`, `tests.rs` | **8.5 / 10** | 0 | 5 | 6 | 0 |
| **รวม** | **ครบทั้ง 9 ไฟล์หลัก + 1 ไฟล์เทส (10 / 10 ไฟล์)** | **8.30 / 10** | **0** | **11** | **12** | **0** |

---

## ชุดที่ 1 (ชุด 5): `mod.rs`, `commands.rs`, `images.rs`, `manual.rs`, `matcher.rs`

- **วันที่ตรวจ:** 15 ธันวาคม 2026
- **สรุปความรุนแรงที่พบ:** 🔴 P0: **0** | 🟠 P1: **6** | 🟡 P2: **6** | ⚪ สงสัย: **0**
- **ขอบเขตไฟล์ที่ตรวจ (5 ไฟล์):**
  1. [mod.rs](file:///D:/movie-shelf/src-tauri/src/cover/link/mod.rs) (`src-tauri/src/cover/link/mod.rs` — 143 บรรทัด)
  2. [commands.rs](file:///D:/movie-shelf/src-tauri/src/cover/link/commands.rs) (`src-tauri/src/cover/link/commands.rs` — 390 บรรทัด)
  3. [images.rs](file:///D:/movie-shelf/src-tauri/src/cover/link/images.rs) (`src-tauri/src/cover/link/images.rs` — 192 บรรทัด)
  4. [manual.rs](file:///D:/movie-shelf/src-tauri/src/cover/link/manual.rs) (`src-tauri/src/cover/link/manual.rs` — 50 บรรทัด)
  5. [matcher.rs](file:///D:/movie-shelf/src-tauri/src/cover/link/matcher.rs) (`src-tauri/src/cover/link/matcher.rs` — 179 บรรทัด)
  - *หมายเหตุ:* ไฟล์ส่วนที่เหลือและไฟล์เทส (`names.rs`, `pending.rs`, `rows.rs`, `save.rs`, `tests.rs`) อยู่ในชุด 6

---

### 1. สรุปบริบทโค้ด

กลุ่มนี้เป็นแกนหลักของระบบ **จับคู่รูปปกกับไฟล์หนังโดยไม่ต้อง merge** บน **Tauri 2 (Rust / Windows)**:
- `mod.rs` นิยามโครงสร้างข้อมูล `Pick` และ `Row` สำหรับตารางตรวจผล, คำสั่งช่วย `link_titles` / `link_is_dir`, และฟังก์ชัน `assign` จัดรูปลงช่องปกตั้ง/ปกนอนตามสัดส่วนภาพ
- `commands.rs` รวมคำสั่งที่หน้าจอเรียกหลังการจับคู่ (`link_confirm`, `link_cancel`, `link_resolve`, `link_unsave`, `link_remove`, `link_open_row`, `link_cover_pick`, `link_migrate`) พร้อมฟังก์ชัน `migrate_movie` สำหรับย้ายรูปแบบที่เก็บรูปปก
- `images.rs` จัดการอ่านขนาดหัวไฟล์รูป (`header_size`), เดินสแกนรูปในโฟลเดอร์ (`walk_images`, `list_images`), แคชภาพเล็ก (`thumb_key`, `cached_thumbs`, `make_src_thumb`), และแคชรูปข้างไฟล์หนัง (`BesideCache`, `movie_in`)
- `manual.rs` ตรรกะการจับคู่เองลงแถว (`pair_row`, `pair_into`) และการกดย้อนกลับ (`undo_row`)
- `matcher.rs` เครื่องยนต์จับคู่อัตโนมัติแบบ pure function (`match_core`) ที่ไล่จับคู่ตามลำดับความมั่นใจ 5 ขั้น (รูปข้างไฟล์ → IMDb → รหัส JAV → ชื่อ+ปี → ชื่อตรงไม่มีปี → ชื่อคล้าย)

---

### 2. คะแนนภาพรวม: **8.1 / 10**

| ไฟล์ | คะแนน | จุดเด่น / เหตุผลหลัก |
| :--- | :---: | :--- |
| `matcher.rs` | **9.2 / 10** | ฟังก์ชันล้วนที่สะอาดมาก ไม่มี `.unwrap()` ไม่มีจุด panic กฎ 5 ขั้นชัดเจนและแก้บั๊กเคสขอบมาแล้วหลายรอบ |
| `mod.rs` | **8.5 / 10** | โครงสร้าง `Pick`/`Row` ใส่ `#[serde(default, rename_all = "camelCase")]` ครบ มีแค่ `link_is_dir` ที่เป็น sync I/O |
| `manual.rs` | **8.5 / 10** | สั้น กระชับ จัดการ `prev` และ `from_pair` ตอนกดย้อนได้ดี มี `.unwrap()` ค้างแค่ 1 จุดที่เอาออกได้ง่าย |
| `images.rs` | **7.5 / 10** | `BesideCache` ออกแบบลด I/O ซ้ำได้ดี แต่มี `fs::read(&nfo)` อ่านทั้งไฟล์ก่อนตัด, `walk_images` ไม่จำกัดความลึก/จำนวน และ `make_src_thumb` ไม่เขียนแบบ atomic |
| `commands.rs` | **7.0 / 10** | จดคลังก่อนลบไฟล์และรองรับหยุดกลางทางดี แต่ยังมี `.lock().unwrap()` ค้างถึง 12 จุด, มี 3 คำสั่งทำ File I/O บน Main Thread, เรียก `lib.save()` ซ้ำ 2 รอบ และไม่มี rollback เมื่อบันทึกคลังล้มเหลว |

---

### 3. ตารางสรุปด่าน 1 ถึง 7

| ด่าน | หัวข้อตรวจ | สถานะ | สรุปสั้น |
| :---: | :--- | :---: | :--- |
| **1** | ความถูกต้อง & Edge Cases | **มีปัญหา** | `commands.rs` ไม่ rollback สถานะใน RAM เมื่อ `lib.save()?` ล้มเหลว; `link_resolve` ไม่ validate ค่า `how` |
| **2** | ความปลอดภัยจาก Panic & Error Handling | **มีปัญหา** | `commands.rs` มี `.lock().unwrap()` ค้าง 12 จุด (ของเดิมก่อนตั้งราวกั้น); `manual.rs` มี `.unwrap()` 1 จุด |
| **3** | ความปลอดภัยด้านระบบ (Security / I/O) | **มีปัญหา** | `images.rs` อ่านไฟล์ `.nfo` ทั้งไฟล์เข้าแรมก่อนตัด 64 KB; `walk_images` ไม่มีเพดานความลึก/จำนวนไฟล์; `migrate_movie` เรียก `fs::read` โดยไม่เช็คขนาดไฟล์ |
| **4** | การทำงานพร้อมกัน & UI Thread (Tauri) | **มีปัญหา** | `link_is_dir`, `link_unsave`, `link_remove`, `link_cover_pick` เป็น synchronous `#[tauri::command]` ที่ทำ File I/O บน Main UI Thread |
| **5** | ประสิทธิภาพ & หน่วยความจำ | **มีปัญหา** | `link_unsave`/`link_remove` เรียก `lib.save()` ซ้ำ 2 รอบต่อคลิก; `matcher.rs` นับ `dup` แบบ $O(N \times M)$ |
| **6** | โครงสร้าง, Idiomatic Rust & Maintainability | **มีปัญหา** | `make_src_thumb` ไม่ใช้ `write_atomic`; การเทียบ path key ไม่ normalize `/` กับ `\` |
| **7** | คุณภาพของเทส (Test Audit) | **ตรวจไม่ได้เพราะไม่มีไฟล์** | ไฟล์เทส `cover/link/tests.rs` อยู่ในชุด 6 (จะตรวจละเอียดในชุดถัดไป) |

---

### 4. บั๊กจริงและจุดเสี่ยง (P0 และ P1)

> ชุดนี้ไม่พบ 🔴 **P0** — พบ 🟠 **P1** จำนวน **6 รายการ**

#### 1) [🟠 P1] มี `.lock().unwrap()` ค้างอยู่ในโค้ดหลัก 12 จุด (`commands.rs`)
- **ตำแหน่ง:** [commands.rs](file:///D:/movie-shelf/src-tauri/src/cover/link/commands.rs#L3), [L58](file:///D:/movie-shelf/src-tauri/src/cover/link/commands.rs#L58), [L63](file:///D:/movie-shelf/src-tauri/src/cover/link/commands.rs#L63), [L65](file:///D:/movie-shelf/src-tauri/src/cover/link/commands.rs#L65), [L68](file:///D:/movie-shelf/src-tauri/src/cover/link/commands.rs#L68), [L120](file:///D:/movie-shelf/src-tauri/src/cover/link/commands.rs#L120), [L123](file:///D:/movie-shelf/src-tauri/src/cover/link/commands.rs#L123), [L172](file:///D:/movie-shelf/src-tauri/src/cover/link/commands.rs#L172), [L177](file:///D:/movie-shelf/src-tauri/src/cover/link/commands.rs#L177), [L188](file:///D:/movie-shelf/src-tauri/src/cover/link/commands.rs#L188), [L198](file:///D:/movie-shelf/src-tauri/src/cover/link/commands.rs#L198), [L204](file:///D:/movie-shelf/src-tauri/src/cover/link/commands.rs#L204), [L219](file:///D:/movie-shelf/src-tauri/src/cover/link/commands.rs#L219)
- **สาเหตุ:** เป็นไฟล์เก่าที่ติด `#![allow(clippy::unwrap_used)]` ทั้งที่บรรทัดที่ 4 นำเข้า `LockExt` แล้ว และในไฟล์เดียวกัน (`L53`, `L277`) ก็ใช้ `.lock_or_recover()` แล้ว หากเธรดอื่นเคย panic ระหว่างถือ lock (`PoisonError`) คำสั่งเหล่านี้จะ panic ตาม
- **ทางแก้:** เปลี่ยน `.lock().unwrap()` ทั้ง 12 จุดเป็น `.lock_or_recover()` แล้วลบ `#![allow(clippy::unwrap_used)]` ที่หัวไฟล์ออก

#### 2) [🟠 P1] คำสั่ง Tauri แบบ Synchronous ทำ File I/O บน Main UI Thread (`mod.rs`, `commands.rs`)
- **ตำแหน่ง:**
  - `link_is_dir` ที่ [mod.rs](file:///D:/movie-shelf/src-tauri/src/cover/link/mod.rs#L97-L100)
  - `link_unsave` ที่ [commands.rs](file:///D:/movie-shelf/src-tauri/src/cover/link/commands.rs#L167-L190)
  - `link_remove` ที่ [commands.rs](file:///D:/movie-shelf/src-tauri/src/cover/link/commands.rs#L193-L206)
  - `link_cover_pick` ที่ [commands.rs](file:///D:/movie-shelf/src-tauri/src/cover/link/commands.rs#L249-L255)
- **สาเหตุ:** ทั้ง 4 คำสั่งประกาศเป็น `pub fn` (ไม่ `async`) ทำให้ Tauri รันบน Main Thread โดยตรง — `link_is_dir` เรียก `Path::is_dir()` ส่วนอีก 3 คำสั่งเขียนไฟล์คลัง (`lib.save()`), เขียน `pending.json` (`store.save()`), ตรวจ `Path::exists()` และส่งไฟล์ลงถังขยะ (`remove_cover`)
- **ตัวอย่างเคสที่เจอปัญหา:** ลากไฟล์จาก External HDD ที่กำลังหลับอยู่ หรือกดเอาปกออกบนไดรฟ์ที่ช้า/NAS หน้าต่างโปรแกรมจะค้าง (UI freeze) จนกว่า I/O จะเสร็จ
- **ทางแก้:** เปลี่ยนทั้ง 4 คำสั่งเป็น `pub async fn` แล้วห่อด้วย `tauri::async_runtime::spawn_blocking(move || ...)` ให้เหมือน `link_confirm` และ `link_open_row`

#### 3) [🟠 P1] อ่านไฟล์ `.nfo` ทั้งก้อนเข้าแรมก่อนตัดความยาว (`images.rs`)
- **ตำแหน่ง:** [images.rs](file:///D:/movie-shelf/src-tauri/src/cover/link/images.rs#L173-L174)
- **สาเหตุ:** โค้ดเขียน `fs::read(&nfo)` แล้วค่อย slice `&b[..b.len().min(65536)]` ซึ่งแปลว่าต้องโหลดไฟล์ `.nfo` **ทั้งไฟล์** เข้าแรมก่อนถึงจะตัดเหลือ 64 KB
- **ตัวอย่างเคสที่เจอปัญหา:** หากโฟลเดอร์หนังมีไฟล์ `.nfo` ที่เสียหายหรือมีไฟล์ขนาดใหญ่ถูกตั้งชื่อลงท้าย `.nfo` (เช่น หลายร้อย MB) แอปจะดึงไฟล์ทั้งก้อนเข้าแรมทันที
- **ทางแก้:** เปลี่ยนเป็น `File::open(&nfo)` แล้วใช้ `.take(65536)` อ่านลง `Vec<u8>` แทน `fs::read`

#### 4) [🟠 P1] `walk_images` ไม่มีเพดานความลึกของโฟลเดอร์และจำนวนไฟล์ (`images.rs`)
- **ตำแหน่ง:** [images.rs](file:///D:/movie-shelf/src-tauri/src/cover/link/images.rs#L21-L36)
- **สาเหตุ:** ฟังก์ชันเรียกตัวเองแบบ recursive (`walk_images(&p, out)`) โดยไม่มี `max_depth` และไม่มีเพดานจำนวนไฟล์สูงสุด (และไม่มีตัวเช็คยกเลิก)
- **ตัวอย่างเคสที่เจอปัญหา:** หากผู้ใช้เผลอลากโฟลเดอร์ใหญ่หรือไดรฟ์ทั้งลูก (เช่น `D:\`) เข้ามาจับคู่ปก โปรแกรมจะเดินสแกนทุกโฟลเดอร์ย่อยและเปิดหัวไฟล์รูปทั้งหมดไม่หยุด ทำให้ค้างยาวและกินแรมสูง
- **ทางแก้:** เพิ่มพารามิเตอร์ `depth: usize` (เช่น จำกัดความลึกไม่เกิน 16 ชั้น) และเพดานจำนวนรูป (เช่น 50,000 ไฟล์) หรือแจ้งเตือนผู้ใช้หากเกินเพดาน

#### 5) [🟠 P1] สถานะใน RAM ไม่ถูก Rollback เมื่อ `lib.save()?` ล้มเหลว (`commands.rs`)
- **ตำแหน่ง:**
  - `link_confirm` ที่ [commands.rs](file:///D:/movie-shelf/src-tauri/src/cover/link/commands.rs#L71-L83)
  - `drop_covers` ที่ [commands.rs](file:///D:/movie-shelf/src-tauri/src/cover/link/commands.rs#L140-L150)
  - `link_cover_pick` ที่ [commands.rs](file:///D:/movie-shelf/src-tauri/src/cover/link/commands.rs#L250-L255)
- **สาเหตุ:** ใน `link_confirm` โค้ดเปลี่ยน `r.status = "saved"` ใน `LinkStore` (L72) และอัปเดต `LibraryStore` (L80) **ก่อน** เรียก `lib.save()?` (L83) — หาก `lib.save()?` ล้มเหลว (เช่น ดิสก์เต็มหรือแอนตี้ไวรัสล็อกไฟล์) คำสั่งจะ `return Err` ออกไปทันทีโดยที่ `LinkStore` และ `LibraryStore` ใน RAM ถูกแก้เป็นสถานะใหม่ไปแล้ว (และ `store.save()` ก็ไม่ถูกเรียก) ทำให้ข้อมูลบนจอไม่ตรงกับไฟล์บนดิสก์ (ปัญหาเดียวกันเกิดกับ `drop_covers` และ `link_cover_pick`)
- **ทางแก้:** เก็บ snapshot ของ `Movie` (และ `Row` ใน `link_confirm`) ก่อนแก้ หาก `lib.save()` คืน `Err` ให้คืนค่าเดิมกลับเข้า store ก่อนส่ง error กลับหน้าจอ และควร emit `"movie-updated"` **หลัง** `lib.save()?` สำเร็จแล้วเท่านั้น (ปัจจุบัน L81 emit ก่อน `lib.save()?`)

#### 6) [🟠 P1] `migrate_movie` อ่านไฟล์รูปเข้าแรมด้วย `fs::read` โดยไม่จำกัดขนาด (`commands.rs`)
- **ตำแหน่ง:** [commands.rs](file:///D:/movie-shelf/src-tauri/src/cover/link/commands.rs#L324) และ [L371](file:///D:/movie-shelf/src-tauri/src/cover/link/commands.rs#L371)
- **สาเหตุ:** ใช้ `fs::read(&f)` และ `fs::read(&from)` อ่านไฟล์ทั้งก้อนเข้าแรมตรงๆ โดยไม่ได้ตรวจ `metadata.len()` ก่อน
- **ตัวอย่างเคสที่เจอปัญหา:** หากไฟล์ปลายทางที่ชี้ไว้ถูกแทนที่ด้วยไฟล์ขนาดใหญ่มาก (เช่น ไฟล์วิดีโอที่เผลอตั้งชื่อซ้ำ) การย้ายที่เก็บปกจะดึงไฟล์ทั้งก้อนเข้าแรมจนเสี่ยง OOM (Out of Memory — แรมเต็มจนแอปปิดตัวเอง)
- **ทางแก้:** สร้าง helper `read_image_bytes(path, max_bytes)` ที่เช็ค `metadata.len()` ก่อนอ่าน (เช่น เพดาน 100 MB) หากใหญ่เกินให้คืน `Err` พร้อมข้อความแจ้งผู้ใช้และข้ามช่องนั้นไป

---

### 5. จุดปรับสไตล์และโครงสร้าง (P2)

1. **[🟡 P2] เรียก `lib.save()?` ซ้ำ 2 รอบติดกันใน `link_unsave` และ `link_remove`** — [commands.rs](file:///D:/movie-shelf/src-tauri/src/cover/link/commands.rs#L175), [L187](file:///D:/movie-shelf/src-tauri/src/cover/link/commands.rs#L187), [L196](file:///D:/movie-shelf/src-tauri/src/cover/link/commands.rs#L196), [L203](file:///D:/movie-shelf/src-tauri/src/cover/link/commands.rs#L203)
   - `drop_covers` เรียก `lib.save()?` ไปแล้วที่ L148 แต่ `link_unsave` (L187) และ `link_remove` (L203) เรียก `lib.save()?` ซ้ำอีกรอบโดยไม่มีการแก้ข้อมูลใน `lib` เพิ่มเลย ทำให้เขียนไฟล์ `library.json` ลงดิสก์ 2 ครั้งต่อ 1 คลิก ลบบรรทัด `lib.save()?;` ที่ L187 และ L203 ออกได้เลย
2. **[🟡 P2] `link_resolve` ไม่ได้ตรวจสอบค่า `how` ที่ส่งเข้ามา** — [commands.rs](file:///D:/movie-shelf/src-tauri/src/cover/link/commands.rs#L121-L130)
   - ใช้ `if how == "use" { ... } else { ... }` ทำให้หาก frontend ส่งค่าพิมพ์ผิด (เช่น `"Use"` หรือ `"beside"`) จะไหลเข้าสาขา `"app"` เงียบๆ ควรใช้ `match how.as_str()` รับเฉพาะ `"use"` / `"app"` และคืน `Err` สำหรับค่าอื่น
3. **[🟡 P2] `make_src_thumb` เขียนไฟล์ตรงๆ แทนที่จะใช้ `write_atomic`** — [images.rs](file:///D:/movie-shelf/src-tauri/src/cover/link/images.rs#L73)
   - ใช้ `fs::write(&out, ...)` ทั้งที่ `write_atomic` ถูกนำเข้าไว้แล้วใน `mod.rs` (L22) หากแอปดับกลางทางขณะเขียนภาพเล็ก จะได้ไฟล์ `.jpg` ครึ่งใบที่ชื่อมี `-WxH.jpg` ครบ ทำให้ `cached_thumbs` อ่านติดแคชไปแสดงเป็นภาพเสียตลอดไป
4. **[🟡 P2] ลบ `#![allow(clippy::unwrap_used)]` ออกจาก `manual.rs` ได้ทันที** — [manual.rs](file:///D:/movie-shelf/src-tauri/src/cover/link/manual.rs#L3), [L31-L37](file:///D:/movie-shelf/src-tauri/src/cover/link/manual.rs#L31-L37)
   - ทั้งไฟล์มี `.unwrap()` แค่จุดเดียวที่ L35 (`rows.iter_mut().find(...).unwrap()`) ซึ่งไม่มีทาง panic เพราะ L32-L34 เพิ่ง push เข้าไป แค่เขียนเป็น `if let Some(r) = rows.iter_mut().find(...) { pair_row(r, picks, via); } else { let mut r = Row { from_pair: true, ..blank_row(m) }; pair_row(&mut r, picks, via); rows.push(r); }` ก็ปลด `#![allow(clippy::unwrap_used)]` ออกจากไฟล์นี้ได้เลย
5. **[🟡 P2] `match_core` คำนวณ `dup` ซ้ำแบบ $O(N \times M)$ และ `pct` ไม่ตรวจ `is_finite()`** — [matcher.rs](file:///D:/movie-shelf/src-tauri/src/cover/link/matcher.rs#L42-L44), [L72](file:///D:/movie-shelf/src-tauri/src/cover/link/matcher.rs#L72)
   - `dup` วนนับ `shelf.iter().filter(|t| t.key == key).count()` ใหม่ทุกรอบที่จับคู่ ควรสร้าง `HashMap<&str, usize>` นับความถี่จาก `shelf` ครั้งเดียวก่อนเข้าลูป
   - `pct` ควรเพิ่ม `if !s.is_finite() { return 0; }` เพื่อกันค่า `NaN` / `Infinity` อย่างชัดเจน
6. **[🟡 P2] การสร้าง key สำหรับเทียบ path ซ้ำยังไม่ normalize `/` กับ `\`** — [images.rs](file:///D:/movie-shelf/src-tauri/src/cover/link/images.rs#L97), [L135](file:///D:/movie-shelf/src-tauri/src/cover/link/images.rs#L135), [L143](file:///D:/movie-shelf/src-tauri/src/cover/link/images.rs#L143), [L165](file:///D:/movie-shelf/src-tauri/src/cover/link/images.rs#L165), [L187](file:///D:/movie-shelf/src-tauri/src/cover/link/images.rs#L187)
   - ใช้ `.to_lowercase()` อย่างเดียว หากฝั่งหนึ่งส่ง path ที่ใช้ `/` (เช่น จากหน้าเว็บ/JSON) มาเทียบกับผลจาก `fs::read_dir` บน Windows ที่ใช้ `\` จะมองว่าเป็นคนละไฟล์ ควรมี helper `norm_path_key` ที่แปลง `\` และ `/` ให้เหมือนกันพร้อม `.to_lowercase()`

---

### 6. จุดโหว่ของเทส (Test Audit)

- ไฟล์เทส `src-tauri/src/cover/link/tests.rs` อยู่ในขอบเขตของ **ชุด 6** จึงยังไม่ได้ตรวจในรอบนี้ (จะสรุปผล Test Audit ของทั้งโมดูล `cover/link/` ในรายงานชุด 6)

---

### 7. Actionable Checklist (สำหรับส่งต่อให้แคลร์แก้)

- [ ] **[P1]** เปลี่ยน `.lock().unwrap()` ทั้ง 12 จุดใน `commands.rs` เป็น `.lock_or_recover()` แล้วลบ `#![allow(clippy::unwrap_used)]` ที่หัวไฟล์
- [ ] **[P1]** เปลี่ยน `link_is_dir` (`mod.rs`), `link_unsave`, `link_remove`, `link_cover_pick` (`commands.rs`) เป็น `async fn` + `spawn_blocking`
- [ ] **[P1]** แก้ `movie_in` (`images.rs` L173) จาก `fs::read(&nfo)` เป็น `File::open` + `.take(65536)`
- [ ] **[P1]** เพิ่มเพดานความลึก (เช่น 16 ชั้น) และเพดานจำนวนไฟล์ให้ `walk_images` (`images.rs`)
- [ ] **[P1]** เพิ่มการ rollback สถานะใน RAM เมื่อ `lib.save()` ล้มเหลวใน `link_confirm`, `drop_covers`, `link_cover_pick` และย้าย `app.emit("movie-updated", ...)` มาไว้หลัง `lib.save()?`
- [ ] **[P1]** จำกัดขนาดไฟล์ก่อนอ่านใน `migrate_movie` (`commands.rs` L324, L371) แทน `fs::read` แบบไร้เพดาน
- [ ] **[P2]** ลบ `lib.save()?` ที่เรียกซ้ำใน `link_unsave` (L187) และ `link_remove` (L203)
- [ ] **[P2]** Validate ค่า `how` (`"use"` / `"app"`) ใน `link_resolve` (`commands.rs`)
- [ ] **[P2]** เปลี่ยน `fs::write` เป็น `write_atomic` ใน `make_src_thumb` (`images.rs` L73)
- [ ] **[P2]** แก้ `pair_into` (`manual.rs` L31-L37) ให้ไม่ต้องใช้ `.unwrap()` แล้วลบ `#![allow(clippy::unwrap_used)]`
- [ ] **[P2]** ใช้ `HashMap` นับความถี่ชื่อหนังใน `shelf` แทน `dup` closure ใน `match_core` และเพิ่ม `is_finite()` ใน `pct` (`matcher.rs`)
- [ ] **[P2]** ทำ helper normalize path (`/` ↔ `\`) + lowercase สำหรับเทียบ path ซ้ำใน `images.rs`

**คำสั่งตรวจยืนยันหลังแก้ (ต้องผ่าน 0 warning):**
```powershell
cargo fmt --check
cargo clippy --all-targets --all-features -- -D warnings
cargo test --all-features
cargo audit
```

---

### 8. มุมมองที่อาจตกหล่น & ไอเดียต่อยอด (Blind Spots & Nice-to-Have)

1. **ไฟล์ภาพเล็กเสียครึ่งใบใน `thumbs/` จะติดแคชตลอดกาล:**
   - ใน `images.rs` ฟังก์ชัน `cached_thumbs` เชื่อใจไฟล์ใน `thumbs/` จาก **ชื่อไฟล์** (`key-WxH.jpg`) อย่างเดียว ไม่ได้เช็คว่าไฟล์สมบูรณ์หรือขนาด > 0 ไบต์ ดังนั้นถ้าเปลี่ยน `make_src_thumb` มาใช้ `write_atomic` แล้ว ยังควรเช็คเพิ่มว่าไฟล์มีขนาด > 0 ไบต์ด้วย เผื่อกรณีดิสก์มีไฟล์ 0 ไบต์ค้างอยู่จากเวอร์ชันก่อนหน้า
2. **Event `"movie-updated"` ถูกยิงก่อน `lib.save()` สำเร็จ:**
   - ใน `link_confirm` (L81) และ `link_migrate` (L292) โปรแกรมส่ง event `"movie-updated"` ไปอัปเดตหน้าจอก่อนเรียก `lib.save()?` ถ้าระบบบันทึกไฟล์คลังไม่ผ่าน หน้าจอจะโชว์ว่ามีปกใหม่แล้วทั้งที่จริงๆ บันทึกล้มเหลวและไม่ได้ลงดิสก์ ย้าย `emit` ไปไว้หลัง `lib.save()?` จะตรงความจริงกว่า
3. **การลากไดรฟ์ใหญ่เข้ามาสแกนใน `walk_images` ควรหยุดกลางทางได้:**
   - ตอนนี้ `link_confirm` และ `link_migrate` รองรับการกดยกเลิก (`store.stop` / `jobs.cancelled()`) อย่างดีแล้ว แต่ `walk_images` ยังไม่มี `AtomicBool` สำหรับหยุด ถ้าอนาคตผู้ใช้เผลอเลือกโฟลเดอร์ที่มีรูปเป็นหมื่นไฟล์ จะได้กดยกเลิกได้ทันทีไม่ต้องรอสแกนจนจบ
4. **ความเร็วการจับคู่เมื่อคลังหนังโตระดับหลายพันเรื่อง:**
   - `match_core` ตอนนี้สะอาดและอ่านง่ายมาก แต่ในขั้น ②–⑤ ยังวนลูปซ้อน `movies × images` (เช่น หนัง 2,000 เรื่อง × รูป 2,000 รูป = 4 ล้านรอบต่อขั้น) สำหรับขั้น ② (IMDb), ②ข (รหัส JAV), ③ (ชื่อ+ปี) และ ④ (ชื่อตรง) สามารถทำ index เป็น `HashMap` ล่วงหน้าได้ จะลดจาก $O(N \times M)$ เหลือ $O(N + M)$ ทำให้จับคู่อัตโนมัติเสร็จในเสี้ยววินาทีแม้คลังใหญ่ขึ้นมาก

---

## ชุดที่ 2 (ชุด 6): `names.rs`, `pending.rs`, `rows.rs`, `save.rs`, `tests.rs`

- **วันที่ตรวจ:** 15 ธันวาคม 2026
- **สรุปความรุนแรงที่พบ:** 🔴 P0: **0** | 🟠 P1: **5** | 🟡 P2: **6** | ⚪ สงสัย: **0**
- **ขอบเขตไฟล์ที่ตรวจ (5 ไฟล์):**
  1. [names.rs](file:///D:/movie-shelf/src-tauri/src/cover/link/names.rs) (`src-tauri/src/cover/link/names.rs` — 196 บรรทัด)
  2. [pending.rs](file:///D:/movie-shelf/src-tauri/src/cover/link/pending.rs) (`src-tauri/src/cover/link/pending.rs` — 88 บรรทัด)
  3. [rows.rs](file:///D:/movie-shelf/src-tauri/src/cover/link/rows.rs) (`src-tauri/src/cover/link/rows.rs` — 412 บรรทัด)
  4. [save.rs](file:///D:/movie-shelf/src-tauri/src/cover/link/save.rs) (`src-tauri/src/cover/link/save.rs` — 340 บรรทัด)
  5. [tests.rs](file:///D:/movie-shelf/src-tauri/src/cover/link/tests.rs) (`src-tauri/src/cover/link/tests.rs` — 825 บรรทัด)

---

### 1. สรุปบริบทโค้ด

กลุ่มนี้เป็นครึ่งหลังของโมดูล `cover/link/` ที่ดูแลการแยกชื่อหนัง, การเก็บสถานะรอยืนยัน, คำสั่งจัดการแถว/กระดาน, การเขียนไฟล์ปกจริงลงดิสก์ และชุดเทสทั้งหมดของโมดูล:
- `names.rs` แยกชื่อเรื่อง/ปี/เลข IMDb จากชื่อไฟล์ (`parse_title`, `movie_title`, `find_imdb`), วัดความคล้ายชื่อภาษาไทย+อังกฤษ (`similarity`, `dice`), และนิยาม `LinkedCover`
- `pending.rs` จัดการ `LinkStore` (`pending.json`) พร้อมสำรอง `.json.bak`, `BusyGuard` กันงานซ้อน และเงื่อนไข `is_waiting`
- `rows.rs` คำสั่งหน้าจอสำหรับอ่านสถานะ, โหลดรูปบนกระดาน, ทำภาพเล็กเบื้องหลัง 3 เธรด (`start_thumbs`), จับคู่อัตโนมัติ (`link_auto`), จับคู่เอง (`link_pair`), ย้อนกลับ (`link_undo`), บันทึกครอป (`link_set_crop`) และแก้แถว (`link_row_update`)
- `save.rs` ระบบเขียนปกจริงลงดิสก์ตาม 3 โหมด (`beside`, `app`, `link`) พร้อม `also_app`, ตรวจชื่อชนก่อนเขียน (`conflict_of`), เขียนผ่าน `.partial` + `inflight` + `move_no_replace`, ส่งรุ่นเก่าลงถังขยะ (`trash_own`), และเปลี่ยนชื่อปกตามชื่อหนัง (`rename_beside`)
- `tests.rs` ชุดเทส 23 ฟังก์ชันครอบคลุมทั้ง unit test และ integration test บนดิสก์จริง

---

### 2. คะแนนภาพรวม: **8.5 / 10**

| ไฟล์ | คะแนน | จุดเด่น / เหตุผลหลัก |
| :--- | :---: | :--- |
| `names.rs` | **9.2 / 10** | ฟังก์ชันล้วนที่สะอาดมาก ไม่มี `.unwrap()` และแก้ปัญหาภาษาไทยใน `dice` (นับเป็น `char` แทนไบต์) ได้เฉียบขาด |
| `tests.rs` | **9.0 / 10** | ครอบคลุมเคสจริงและเคส regression จาก audit เยอะมาก (23 เทส) มี `Lab` พร้อม `Drop` เก็บกวาดเรียบร้อย |
| `save.rs` | **8.8 / 10** | ออกแบบความปลอดภัยไฟล์ดีมาก (ตรวจ SHA-256, `move_no_replace`, `inflight`, ไม่เขียนทับไฟล์คนอื่น, rollback ช่องก่อนหน้าเมื่อช่องหลังล้ม) มีแค่เรื่อง `file_sha` โหลดทั้งไฟล์และ `same_file` |
| `pending.rs` | **8.2 / 10** | กระชับ ชัดเจน มี `BusyGuard` และ fallback `.json.bak` ดี มีแค่ `.lock().unwrap()` ค้าง 2 จุด |
| `rows.rs` | **7.3 / 10** | ตรรกะครบและแก้ race condition มาแล้วหลายจุด แต่ยังมี `.lock().unwrap()` ค้างถึง 16 จุด, 4 คำสั่ง sync I/O บน Main Thread, `link_remove_images` ลืม `store.idle()?` และ `start_thumbs` ไม่มี Drop Guard |

---

### 3. ตารางสรุปด่าน 1 ถึง 7

| ด่าน | หัวข้อตรวจ | สถานะ | สรุปสั้น |
| :---: | :--- | :---: | :--- |
| **1** | ความถูกต้อง & Edge Cases | **มีปัญหา** | `link_remove_images` ลืมเช็ค `store.idle()?`; `same_file` ไม่ normalize `/` กับ `\`; `marked` ใน `names.rs` ติดเครื่องหมายหน้าชื่อ |
| **2** | ความปลอดภัยจาก Panic & Error Handling | **มีปัญหา** | `.lock().unwrap()` ค้าง 16 จุดใน `rows.rs` และ 2 จุดใน `pending.rs` (ของเดิมก่อนตั้งราวกั้น); `start_thumbs` ไม่มี Drop Guard กัน `thumbing` ค้าง `true` |
| **3** | ความปลอดภัยด้านระบบ (Security / I/O) | **มีปัญหา** | `save.rs` (`file_sha`, `write_cover` L227) ใช้ `fs::read` โหลดทั้งไฟล์เข้าแรมโดยไม่จำกัดขนาด |
| **4** | การทำงานพร้อมกัน & UI Thread (Tauri) | **มีปัญหา** | `link_add_images`, `link_remove_images`, `link_undo`, `link_row_update` ใน `rows.rs` เป็น sync ทำ File I/O บน Main Thread |
| **5** | ประสิทธิภาพ & หน่วยความจำ | **มีปัญหา** | `pending.rs` อ่าน+parse JSON ซ้ำทุกครั้งที่ `save()`; `refresh_rows` / `carry_crops` ค้นหาแบบ $O(N \times M)$; `start_thumbs` ล็อก `store.data` 3 รอบติดกัน |
| **6** | โครงสร้าง, Idiomatic Rust & Maintainability | **มีปัญหา** | `link_set_crop` (`rows.rs`) และ `write_thumb` (`save.rs`) เขียนภาพเล็กด้วย `fs::write` แทน `write_atomic` |
| **7** | คุณภาพของเทส (Test Audit) | **ผ่าน (มีจุดเติมเล็กน้อย)** | เทสหลักแน่นมาก (23 เทส) มีจุดเติม 2 เทสที่ไม่มี Drop Guard สำหรับ temp dir และยังไม่มีเทสของ `refresh_rows` / `.nfo` |

---

### 4. บั๊กจริงและจุดเสี่ยง (P0 และ P1)

> ชุดนี้ไม่พบ 🔴 **P0** — พบ 🟠 **P1** จำนวน **5 รายการ**

#### 1) [🟠 P1] มี `.lock().unwrap()` ค้างอยู่ใน `rows.rs` ถึง 16 จุด
- **ตำแหน่ง:** [rows.rs](file:///D:/movie-shelf/src-tauri/src/cover/link/rows.rs#L3), [L45](file:///D:/movie-shelf/src-tauri/src/cover/link/rows.rs#L45), [L52](file:///D:/movie-shelf/src-tauri/src/cover/link/rows.rs#L52), [L103](file:///D:/movie-shelf/src-tauri/src/cover/link/rows.rs#L103), [L105](file:///D:/movie-shelf/src-tauri/src/cover/link/rows.rs#L105), [L106](file:///D:/movie-shelf/src-tauri/src/cover/link/rows.rs#L106), [L124](file:///D:/movie-shelf/src-tauri/src/cover/link/rows.rs#L124), [L138](file:///D:/movie-shelf/src-tauri/src/cover/link/rows.rs#L138), [L166](file:///D:/movie-shelf/src-tauri/src/cover/link/rows.rs#L166), [L190](file:///D:/movie-shelf/src-tauri/src/cover/link/rows.rs#L190), [L223](file:///D:/movie-shelf/src-tauri/src/cover/link/rows.rs#L223), [L254](file:///D:/movie-shelf/src-tauri/src/cover/link/rows.rs#L254), [L304](file:///D:/movie-shelf/src-tauri/src/cover/link/rows.rs#L304), [L315](file:///D:/movie-shelf/src-tauri/src/cover/link/rows.rs#L315), [L348](file:///D:/movie-shelf/src-tauri/src/cover/link/rows.rs#L348), [L363](file:///D:/movie-shelf/src-tauri/src/cover/link/rows.rs#L363), [L384](file:///D:/movie-shelf/src-tauri/src/cover/link/rows.rs#L384)
- **สาเหตุ:** เป็นไฟล์เดิมก่อนตั้งราวกั้น (`#![allow(clippy::unwrap_used)]`) ทั้งที่นำเข้า `LockExt` แล้วที่ L4 และใช้ `.lock_or_recover()` แล้วที่ L112 หากเธรดใด panic ระหว่างถือ lock คำสั่งทั้งหมดในไฟล์นี้จะ panic ตาม
- **ทางแก้:** เปลี่ยนทั้ง 16 จุดเป็น `.lock_or_recover()` แล้วลบ `#![allow(clippy::unwrap_used)]` ที่หัวไฟล์ออก

#### 2) [🟠 P1] มี `.lock().unwrap()` ค้างอยู่ใน `pending.rs` 2 จุด
- **ตำแหน่ง:** [pending.rs](file:///D:/movie-shelf/src-tauri/src/cover/link/pending.rs#L3), [L67](file:///D:/movie-shelf/src-tauri/src/cover/link/pending.rs#L67), [L75](file:///D:/movie-shelf/src-tauri/src/cover/link/pending.rs#L75)
- **สาเหตุ:** ใน `save()` (L67) และ `waiting()` (L75) ใช้ `self.data.lock().unwrap()` ทั้งที่บรรทัด L66 ข้างๆ กันใช้ `.unwrap_or_else(|e| e.into_inner())` อยู่แล้ว
- **ทางแก้:** นำเข้า `LockExt` แล้วเปลี่ยนทั้ง 2 จุดเป็น `.lock_or_recover()` (และลบ `#![allow(clippy::unwrap_used)]` ที่ L3 ออก)

#### 3) [🟠 P1] คำสั่ง Tauri แบบ Synchronous ทำ File I/O บน Main UI Thread (`rows.rs`)
- **ตำแหน่ง:**
  - `link_add_images` ที่ [rows.rs](file:///D:/movie-shelf/src-tauri/src/cover/link/rows.rs#L161-L184) (เช็ค `path.is_dir()` / `path.is_file()` + `store.save()?`)
  - `link_remove_images` ที่ [rows.rs](file:///D:/movie-shelf/src-tauri/src/cover/link/rows.rs#L187-L196) (`store.save()?`)
  - `link_undo` ที่ [rows.rs](file:///D:/movie-shelf/src-tauri/src/cover/link/rows.rs#L311-L319) (`store.save()?`)
  - `link_row_update` ที่ [rows.rs](file:///D:/movie-shelf/src-tauri/src/cover/link/rows.rs#L380-L411) (`store.save()?`)
- **สาเหตุ:** ทั้ง 4 คำสั่งรันบน Main UI Thread โดยตรงและเรียก `store.save()?` (ซึ่งอ่าน+parse `pending.json` ตรวจความสมบูรณ์ + เขียนไฟล์แบบ atomic) รวมถึง `link_add_images` ที่แตะดิสก์เช็ค path ทุกตัวที่ลากเข้ามา
- **ทางแก้:** เปลี่ยนทั้ง 4 คำสั่งเป็น `pub async fn` + `tauri::async_runtime::spawn_blocking` ให้เหมือน `link_images`, `link_auto`, `link_pair`, `link_set_crop`

#### 4) [🟠 P1] `link_remove_images` ลืมเช็ค `store.idle()?` และ `start_thumbs` ไม่มี Drop Guard (`rows.rs`)
- **ตำแหน่ง:**
  - `link_remove_images` ที่ [rows.rs](file:///D:/movie-shelf/src-tauri/src/cover/link/rows.rs#L188-L196)
  - `start_thumbs` ที่ [rows.rs](file:///D:/movie-shelf/src-tauri/src/cover/link/rows.rs#L94-L129)
- **สาเหตุ:**
  - คำสั่งอื่นที่แก้ `LinkStore` เรียก `store.idle()?` เพื่อกันข้อมูลทับกันขณะ `link_auto` / `link_confirm` ทำงานอยู่ แต่ `link_remove_images` ไม่ได้เรียก
  - ใน `start_thumbs` ตั้ง `store.thumbing.swap(true, ...)` ที่ L96 แล้วปล่อยเธรดใหม่ไปปลด `false` ตอนจบที่ L127 โดยไม่มี Drop Guard หากเธรดนั้น panic กลางทาง `thumbing` จะค้าง `true` ถาวร ทำให้โปรแกรมหยุดสร้างภาพเล็กไปตลอดจนกว่าจะปิดเปิดใหม่
- **ทางแก้:** เพิ่ม `store.idle()?;` ที่บรรทัดแรกของ `link_remove_images` และสร้าง struct `ThumbGuard(Arc<LinkStore>)` ที่ตั้ง `thumbing = false` ใน `impl Drop` สำหรับ `start_thumbs`

#### 5) [🟠 P1] `file_sha` และ `write_cover` โหลดไฟล์ทั้งก้อนเข้าแรมด้วย `fs::read` โดยไม่จำกัดขนาด (`save.rs`)
- **ตำแหน่ง:** [save.rs](file:///D:/movie-shelf/src-tauri/src/cover/link/save.rs#L69-L71) และ [L227](file:///D:/movie-shelf/src-tauri/src/cover/link/save.rs#L227)
- **สาเหตุ:**
  - `file_sha` อ่านไฟล์ทั้งก้อนลง `Vec<u8>` เพื่อคำนวณ SHA-256 ทั้งที่การคำนวณ hash ไม่จำเป็นต้องเก็บทั้งไฟล์ไว้ในแรม
  - `write_cover` L227 อ่าน `src` ทั้งก้อนด้วย `fs::read(src)` โดยไม่ตรวจขนาดไฟล์ก่อน
- **ทางแก้:** แก้ `file_sha` ให้ใช้ `File::open(p)` + `std::io::copy(&mut file, &mut hasher)` (ใช้แรมคงที่แค่ ~8 KB ไม่ว่าไฟล์จะใหญ่แค่ไหน) และเช็คขนาดไฟล์สูงสุดก่อนอ่านใน L227

---

### 5. จุดปรับสไตล์และโครงสร้าง (P2)

1. **[🟡 P2] `same_file` เทียบ path โดยไม่ normalize `/` กับ `\`** — [save.rs](file:///D:/movie-shelf/src-tauri/src/cover/link/save.rs#L49-L51)
   - ใช้ `to_string_lossy().to_lowercase()` อย่างเดียว หาก path หนึ่งมาจาก JSON/frontend ที่ใช้ `/` และอีกฝั่งมาจาก `PathBuf` บน Windows ที่ใช้ `\` จะคืน `false` ซึ่งกระทบถึง `holds`, `uses`, `merge_covers`, `carry_crops` และ `is_existing_art` ควรแปลง `/` เป็น `\` (หรือกลับกัน) ก่อนเทียบ
2. **[🟡 P2] `link_set_crop` และ `write_thumb` เขียนภาพเล็กด้วย `fs::write` แทน `write_atomic`** — [rows.rs](file:///D:/movie-shelf/src-tauri/src/cover/link/rows.rs#L361), [save.rs](file:///D:/movie-shelf/src-tauri/src/cover/link/save.rs#L84)
   - เช่นเดียวกับ `make_src_thumb` ในชุด 5 หากแอปดับกลางทางขณะเขียนไฟล์ภาพเล็ก จะได้ไฟล์ `.jpg` ครึ่งใบค้างใน `thumbs/`
3. **[🟡 P2] `LinkStore::save` อ่าน+parse `pending.json` ทั้งไฟล์ซ้ำทุกครั้งก่อนเซฟ** — [pending.rs](file:///D:/movie-shelf/src-tauri/src/cover/link/pending.rs#L69)
   - บรรทัด `let ok = read_file(&self.path).is_some();` อ่านและ deserialize JSON ทั้งไฟล์ใหม่ทุกครั้งที่กดติ๊ก/แก้แถว/ยืนยันทีละคู่ เพื่อให้รู้ว่าควรทำ `.bak` ไหม — หาก `pending.json` มีหลายร้อยแถวจะเพิ่มงาน I/O+CPU ซ้ำ 2 เท่าโดยไม่จำเป็น (เก็บ flag `last_saved_ok: AtomicBool` หรือเช็คแค่ตอน `load()` ได้)
4. **[🟡 P2] `marked` ใน `parse_name` ตรวจเครื่องหมายทั้งสตริง** — [names.rs](file:///D:/movie-shelf/src-tauri/src/cover/link/names.rs#L83), [L95](file:///D:/movie-shelf/src-tauri/src/cover/link/names.rs#L95)
   - หากชื่อหนังมีขีดหรือจุดอยู่ข้างหน้าแต่ปีท้ายชื่อคั่นด้วยช่องว่างล้วน เช่น `Spider-Man 1984` หรือ `Dr. Who 2005` ตัวแปร `marked` จะเป็น `true` ทำให้ไม่ถูกจัดเป็น `loose_year` (เคสขอบเล็กน้อย)
5. **[🟡 P2] `refresh_rows` / `carry_crops` ค้นหาแบบ $O(N \times M)$ และ `start_thumbs` ล็อก `store.data` 3 รอบติดกัน** — [rows.rs](file:///D:/movie-shelf/src-tauri/src/cover/link/rows.rs#L29), [L59](file:///D:/movie-shelf/src-tauri/src/cover/link/rows.rs#L59), [L103-L106](file:///D:/movie-shelf/src-tauri/src/cover/link/rows.rs#L103-L106)
   - ใน `start_thumbs` สามารถล็อก `store.data` เพียงครั้งเดียวเพื่อดึง `folders`, `loose`, และ path รูปใน `rows` ออกมาพร้อมกันได้ และใน `refresh_rows` / `carry_crops` สามารถทำ `HashMap` ดัชนี `id -> &Movie` แทนการวน `movies.iter().find(...)` ทุกรอบ
6. **[🟡 P2] 2 เทสใน `tests.rs` สร้างโฟลเดอร์ชั่วคราวโดยไม่มี Drop Guard** — [tests.rs](file:///D:/movie-shelf/src-tauri/src/cover/link/tests.rs#L717-L746), [L774-L784](file:///D:/movie-shelf/src-tauri/src/cover/link/tests.rs#L774-L784)
   - `store_survives_restart` และ `replace_own_moves_old_out_of_folder` ลบ `dir` ที่บรรทัดสุดท้ายของเทส หาก `assert!` ล้มกลางทางโฟลเดอร์จะค้างใน `%TEMP%` ควรใช้ struct Drop Guard แบบเดียวกับ `Lab` (L254-L255)

---

### 6. จุดโหว่ของเทส (Test Audit — ครอบคลุมทั้งโมดูล `cover/link/`)

- **จุดแข็ง:** `tests.rs` ทำได้ยอดเยี่ยมมาก (23 เทส) ครอบคลุมเกือบทุกเคสสำคัญ ทั้งตัวตัดชื่อภาษาไทย/อังกฤษ, กฎจับคู่ 5 ขั้น, รหัส JAV, โหมดเก็บปกทั้ง 3 แบบ + `also_app`, การย้ายที่เก็บปกทั้งไป-กลับ, การไม่เขียนทับไฟล์คนอื่น, `BusyGuard`, และเคส regression จาก audit รอบก่อนๆ
- **จุดที่ควรเติมเทสเพิ่ม:**
  1. **เทสของ `refresh_rows` (`rows.rs`):** เคส `Movie.id` เปลี่ยนแต่ `path` เดิม (หลังรวมเสียงเข้าไฟล์) ว่าแถวตามไปได้ไม่หาย และเคสหนังถูกลบออกจากคลังแล้วแถวหายตาม
  2. **เทสของ `movie_in` กับไฟล์ `.nfo` (`images.rs`):** เคสโฟลเดอร์มีหนังเรื่องเดียวอ่าน `movie.nfo` ได้ vs โฟลเดอร์รวมหลายเรื่องต้องไม่อ่าน `movie.nfo` (อ่านเฉพาะ `{stem}.nfo`)
  3. **เทส `same_file` กับ path ผสม `/` และ `\`:** ยืนยันว่า `merge_covers` และ `carry_crops` ไม่พลาดเมื่อ path มาคนละรูปแบบตัวคั่น

---

### 7. Actionable Checklist (สำหรับส่งต่อให้แคลร์แก้)

- [ ] **[P1]** เปลี่ยน `.lock().unwrap()` ทั้ง 16 จุดใน `rows.rs` และ 2 จุดใน `pending.rs` เป็น `.lock_or_recover()` แล้วลบ `#![allow(clippy::unwrap_used)]` ออกจากทั้งสองไฟล์
- [ ] **[P1]** เปลี่ยน `link_add_images`, `link_remove_images`, `link_undo`, `link_row_update` (`rows.rs`) เป็น `async fn` + `spawn_blocking`
- [ ] **[P1]** เพิ่ม `store.idle()?;` ใน `link_remove_images` และเพิ่ม Drop Guard (`ThumbGuard`) ปลด `store.thumbing` ใน `start_thumbs` (`rows.rs`)
- [ ] **[P1]** แก้ `file_sha` (`save.rs` L69) ให้คำนวณ SHA-256 แบบ streaming (`io::copy` ลง `Sha256`) แทน `fs::read` และเช็คขนาดไฟล์ก่อนอ่านใน `write_cover` (L227)
- [ ] **[P2]** Normalize `/` และ `\` ใน `same_file` (`save.rs` L49)
- [ ] **[P2]** เปลี่ยน `fs::write` เป็น `write_atomic` ใน `link_set_crop` (`rows.rs` L361) และ `write_thumb` (`save.rs` L84)
- [ ] **[P2]** ลดการล็อกซ้ำ 3 รอบใน `start_thumbs` (`rows.rs` L103-L106) และพิจารณาเก็บสถานะ `last_saved_ok` แทนการอ่าน+parse `pending.json` ซ้ำทุกรอบใน `LinkStore::save` (`pending.rs` L69)
- [ ] **[P2]** ใส่ Drop Guard ให้ temp dir ใน `store_survives_restart` / `replace_own_moves_old_out_of_folder` และเพิ่มเทส `refresh_rows` + `.nfo` ใน `tests.rs`

**คำสั่งตรวจยืนยันหลังแก้ (ต้องผ่าน 0 warning):**
```powershell
cargo fmt --check
cargo clippy --all-targets --all-features -- -D warnings
cargo test --all-features
cargo audit
```

---

### 8. มุมมองที่อาจตกหล่น & ไอเดียต่อยอด (Blind Spots & Nice-to-Have)

1. **ความต่างของพฤติกรรมถังขยะบนแฟลชไดรฟ์/NAS ระหว่าง `trash_own` กับ `replace_own`:**
   - ใน `save.rs` ฟังก์ชัน `trash_own` (L271) ตั้งใจไม่ลบไฟล์บนไดรฟ์ที่ไม่มีถังขยะ (เช่น USB/NAS) เพื่อความปลอดภัย แต่ใน `replace_own` (L130) เมื่อส่งไฟล์ `.old` ลงถังขยะไม่สำเร็จ โค้ด fallback ไปเรียก `fs::remove_file(&old)` (ลบถาวร) แทน — แม้จะเกิดหลังไฟล์ใหม่ถูกวางเรียบร้อยแล้ว แต่ถ้าตั้งใจยึดหลัก "ไดรฟ์ไม่มีถังขยะห้ามลบถาวร" ควรตัดสินใจให้ชัดว่าจะยอมลบไฟล์ `.old` ชั่วคราวนี้ หรือเก็บไว้/แจ้งเตือนผู้ใช้
2. **ขยะไฟล์ภาพเล็กเก่าใน `thumbs/link-src/`:**
   - ทุกครั้งที่แก้รูปต้นทาง (`thumb_key` เปลี่ยน) หรือครอปใหม่ใน `link_set_crop` (`crop-{sha}-WxH.jpg`) โปรแกรมสร้างไฟล์ `.jpg` ใหม่ใน `thumbs/link-src/` เรื่อยๆ โดยไม่เห็นจุดล้างไฟล์ภาพเล็กที่ไม่มีใครอ้างถึงแล้ว หากใช้งานไปนานๆ โฟลเดอร์ `thumbs/link-src/` จะโตขึ้นเรื่อยๆ (น่ามีงานเก็บกวาดแบบ background ตอนเปิดโปรแกรมหรือตอนกดล้างแคช)
3. **การปลด `#![allow(clippy::unwrap_used)]` ทั้งโมดูล `cover/link/` เหลืออีกนิดเดียว!**
   - ทั้งโมดูล `cover/link/` มีไฟล์ที่ยังติด `#![allow(clippy::unwrap_used)]` อยู่แค่ 4 ไฟล์ (`commands.rs`, `manual.rs`, `pending.rs`, `rows.rs`) และเกือบทั้งหมดคือ `.lock().unwrap()` ที่แก้เป็น `.lock_or_recover()` ได้ทันที แค่เก็บชุดนี้รอบเดียวก็จะได้ `cover/link/` ที่ปลอด `.unwrap()` ในโค้ดหลักครบ 100% ค่ะ

