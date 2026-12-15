# รายงานการตรวจโค้ด Rust — โมดูล `media/`

> BUGS ข้อ 601.7 (docs/bugs/BUGS-600-699.md) · ⏳ แคลร์ยังไม่ได้ประเมินกับโค้ด ประเมินทีละข้อก่อนแก้ แล้วจดผลในไฟล์นี้

> รายงานสะสมผลการตรวจโค้ดในโฟลเดอร์ `src-tauri/src/media/` (22 ไฟล์ที่ root · แบ่งเป็นชุดที่ 1–4 ของกลุ่ม `media/`)

### เกณฑ์ระดับความรุนแรงของ Bug (Severity)
| ระดับ | ความหมาย | แนวทางจัดการ |
| :---: | :--- | :--- |
| 🔴 **P0 (วิกฤต)** | ข้อมูลหายหรือเสียจริง / โปรแกรมแครชทันทีจากอินพุตหรือการใช้งานปกติ / ช่องโหว่ความปลอดภัยจริง | **ต้องแก้ทันที** ห้ามปล่อยผ่าน |
| 🟠 **P1 (สูง)** | ผลลัพธ์ผิดในเคสที่เจอได้จริง / โปรแกรมค้าง / ช้าหรือกินแรมจนใช้งานไม่ได้ / `.unwrap()` ในโค้ดหลักที่พึ่งเงื่อนไขยาก | **ควรแก้ก่อนปล่อยเวอร์ชัน** |
| 🟡 **P2 (ปานกลาง/ต่ำ)** | สไตล์ / ความอ่านง่าย / ประสิทธิภาพเล็กน้อย / `.unwrap()` ในไฟล์เทส / เคสขอบที่เกิดยาก | **ปรับปรุงเมื่อสะดวก** |
| ⚪ **สงสัย** | ยังไม่เห็นโค้ดปลายทางที่ถูกเรียก ต้องตรวจไฟล์อื่นเพิ่มเพื่อยืนยัน | **ตรวจเพิ่มก่อนตัดสินใจแก้** |

### สรุปภาพรวมทั้งหมด (ครบ 100%: 4 ชุด / 22 ไฟล์ใน `media/` root)
| ชุด | ไฟล์ที่ตรวจ | คะแนน | 🔴 P0 | 🟠 P1 | 🟡 P2 | ⚪ สงสัย |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: |
| **1** | `mod.rs`, `probe.rs`, `probe_tests.rs`, `fileinfo.rs`, `fileinfo_tests.rs` | **8.1 / 10** | 0 | 7 | 7 | 0 |
| **2** | `bitrate.rs`, `bitrate_tests.rs`, `chapters.rs`, `chapters_tests.rs`, `encinfo.rs`, `encinfo_tests.rs` | **8.6 / 10** | 0 | 5 | 6 | 0 |
| **3** | `mkvtree.rs`, `mkvtree_tests.rs`, `players.rs`, `players_tests.rs`, `imghash.rs` | **8.6 / 10** | 0 | 4 | 7 | 0 |
| **4** | `javcode.rs`, `javcode_match.rs`, `javcode_tail.rs`, `javcode_tests.rs`, `javcode_javsp_tests.rs`, `javname.rs` | **9.1 / 10** | 0 | 1 | 4 | 0 |
| **รวม** | **ครบทั้ง 13 ไฟล์หลัก + 9 ไฟล์เทส (22 / 22 ไฟล์)** | **8.60 / 10** | **0** | **17** | **24** | **0** |

---

## ชุดที่ 1: `mod.rs`, `probe.rs`, `probe_tests.rs`, `fileinfo.rs`, `fileinfo_tests.rs`

- **วันที่ตรวจ:** 15 ธันวาคม 2026
- **สรุปความรุนแรงที่พบ:** 🔴 P0: **0** | 🟠 P1: **7** | 🟡 P2: **7** | ⚪ สงสัย: **0**
- **ขอบเขตไฟล์ที่ตรวจ (5 ไฟล์):**
  1. [mod.rs](file:///D:/movie-shelf/src-tauri/src/media/mod.rs) (`src-tauri/src/media/mod.rs` — 16 บรรทัด)
  2. [probe.rs](file:///D:/movie-shelf/src-tauri/src/media/probe.rs) (`src-tauri/src/media/probe.rs` — 365 บรรทัด)
  3. [probe_tests.rs](file:///D:/movie-shelf/src-tauri/src/media/probe_tests.rs) (`src-tauri/src/media/probe_tests.rs` — 79 บรรทัด)
  4. [fileinfo.rs](file:///D:/movie-shelf/src-tauri/src/media/fileinfo.rs) (`src-tauri/src/media/fileinfo.rs` — 269 บรรทัด)
  5. [fileinfo_tests.rs](file:///D:/movie-shelf/src-tauri/src/media/fileinfo_tests.rs) (`src-tauri/src/media/fileinfo_tests.rs` — 48 บรรทัด)

---

### 1. สรุปบริบทโค้ด

กลุ่มนี้เป็นโมดูลพื้นฐานด้านการอ่านข้อมูลไฟล์สื่อที่หลายส่วนของโปรแกรมเรียกใช้ร่วมกัน:
- `mod.rs` ประกาศโมดูลย่อยทั้งหมดใน `media/`
- `probe.rs` เรียก `ffprobe` อ่านความยาว/วิดีโอ/เสียง/ซับ/รูปแนบ แปลงชื่อ codec และภาษาเป็นภาษาไทย พร้อมดึงรูปปกจาก MKV (`mkvextract`) และ MP4 (`ffmpeg`) มาย่อเป็นภาพเล็ก (`make_thumb`)
- `fileinfo.rs` เรียก `MediaInfo` แยกข้อความข้อมูลไฟล์เป็นหัวข้อ (`Section`), อ่านไฟล์แนบ MKV เพิ่มด้วย `mkvmerge` + `mkvextract`, คำนวณค่า hash (`hash_file` พร้อมตัวกันงานซ้อนและบันทึก SHA-256 ลงคลัง), และดึงรายละเอียด codec ของแทร็กเสียง (`audio_codec_detail`)
- `probe_tests.rs` และ `fileinfo_tests.rs` เป็นไฟล์เทสของทั้งสองโมดูล

---

### 2. คะแนนภาพรวม: **8.1 / 10**

| ไฟล์ | คะแนน | จุดเด่น / เหตุผลหลัก |
| :--- | :---: | :--- |
| `mod.rs` | **10.0 / 10** | ประกาศโมดูล 16 บรรทัด สะอาดเรียบร้อย |
| `probe_tests.rs` | **8.2 / 10** | เทสฟังก์ชันหลัก (`parse`, `cover_land`, `attached_pic`, `res_label`, `cover_fail`) ชัดเจน ไม่มี external dependency |
| `probe.rs` | **8.0 / 10** | สะอาด ไม่มี `.unwrap()` และมี timeout 60s ครบทุกคำสั่ง แต่ `make_thumb` ยังมีจุดเสี่ยงชื่อไฟล์ชั่วคราวชนกัน, เขียนภาพเล็กตรงๆ ไม่ atomic, อ่านปกเข้าแรมทั้งก้อน และ `mkv_attachment_id` ไม่เช็ค exit status |
| `fileinfo.rs` | **8.0 / 10** | แยกงานหนักเข้า `spawn_blocking` และมี `Release` Drop Guard ดี มี `.lock().unwrap()` ค้างแค่จุดเดียว, `hash_save` เป็น sync I/O และ `audio_codec_detail` ไม่เช็ค exit status |
| `fileinfo_tests.rs` | **7.5 / 10** | มีเทสดีแต่ `mediainfo_text_splits_into_sections` ไม่เช็ค `MOVIE_SHELF_SKIP_MEDIA` และยังขาด pure unit test ของ `parse()` กับ `hash_file` logic |

---

### 3. ตารางสรุปด่าน 1 ถึง 7

| ด่าน | หัวข้อตรวจ | สถานะ | สรุปสั้น |
| :---: | :--- | :---: | :--- |
| **1** | ความถูกต้อง & Edge Cases | **มีปัญหา** | `mkv_attachment_id` และ `audio_codec_detail` ไม่เช็ค exit status ก่อน parse JSON; `make_thumb` เสี่ยงชื่อไฟล์ชั่วคราวชนกันและทิ้งไฟล์ค้าง |
| **2** | ความปลอดภัยจาก Panic & Error Handling | **มีปัญหา** | `fileinfo.rs` มี `.lock().unwrap()` ค้าง 1 จุด (L192) ทำให้ต้องติด `#![allow(clippy::unwrap_used)]` ทั้งไฟล์ |
| **3** | ความปลอดภัยด้านระบบ (Security / I/O) | **มีปัญหา** | `probe.rs` อ่านไฟล์ปกที่ดึงออกมาด้วย `fs::read` แบบไม่จำกัดขนาด และไม่ได้ sanitize `ext` จากชื่อไฟล์แนบใน MKV |
| **4** | การทำงานพร้อมกัน & UI Thread (Tauri) | **มีปัญหา** | `hash_save` (`fileinfo.rs` L219) เป็น synchronous `#[tauri::command]` ที่เขียนไฟล์ลงดิสก์บน Main UI Thread |
| **5** | ประสิทธิภาพ & หน่วยความจำ | **มีปัญหา** | `probe.rs` L298 โหลดรูปทั้งก้อนเข้าแรมเพื่อทำ SHA-256; `fileinfo.rs` L106-L115 เรียก `mkvextract` แยกทีละรูปแนบ |
| **6** | โครงสร้าง, Idiomatic Rust & Maintainability | **มีปัญหา** | `make_thumb` เขียนไฟล์ภาพเล็กปลายทางตรงๆ ไม่ผ่านไฟล์ชั่วคราว+rename; `short_lang` รองรับภาษาน้อยกว่า `lang_th` |
| **7** | คุณภาพของเทส (Test Audit) | **มีปัญหา** | `fileinfo_tests.rs` ไม่รองรับ `MOVIE_SHELF_SKIP_MEDIA`; ยังขาดเทสของ `make_thumb`, `parse()` แบบ offline, และ `remember` hash logic |

---

### 4. บั๊กจริงและจุดเสี่ยง (P0 และ P1)

> ชุดนี้ไม่พบ 🔴 **P0** — พบ 🟠 **P1** จำนวน **7 รายการ**

#### 1) [🟠 P1] ไฟล์ชั่วคราว `raw` ใน `make_thumb` เสี่ยงชื่อชนกันและค้างใน `work/` เมื่อเกิด error (`probe.rs`)
- **ตำแหน่ง:** [probe.rs](file:///D:/movie-shelf/src-tauri/src/media/probe.rs#L272), [L284](file:///D:/movie-shelf/src-tauri/src/media/probe.rs#L284), [L298](file:///D:/movie-shelf/src-tauri/src/media/probe.rs#L298), [L319](file:///D:/movie-shelf/src-tauri/src/media/probe.rs#L319)
- **สาเหตุ:**
  - ชื่อไฟล์ชั่วคราวใช้ `{id}-ปก.{ext}` ไม่มีเลขสุ่ม/ตัวนับ (`unique()`) หากมีการเรียก `make_thumb` พร้อมกันสำหรับหนัง `id` เดียวกัน (เช่น ดึงปกตั้ง `cover.jpg` และปกนอน `cover_land.jpg` พร้อมกัน หรือสแกนหลายเธรด) จะเขียนทับและลบไฟล์ชั่วคราวของกันและกัน
  - หาก `fs::read(&raw)` ที่ L298 ล้มเหลว หรือ `mkvextract`/`ffmpeg` ล้มหลังสร้างไฟล์บางส่วน โค้ดจะ `return Err` ก่อนถึงบรรทัด `fs::remove_file(&raw)` (L319) ทำให้ไฟล์ค้างในโฟลเดอร์ชั่วคราว
- **ทางแก้:** เติม `poster_image::unique()` ในชื่อไฟล์ชั่วคราว (เหมือนที่ `fileinfo.rs` L142 ทำอยู่แล้ว) และใช้ Drop Guard ลบ `raw` อัตโนมัติเมื่อออกจากฟังก์ชัน

#### 2) [🟠 P1] `make_thumb` เขียนลงไฟล์ภาพเล็กปลายทางตรงๆ เสี่ยงติดแคชภาพเสีย (`probe.rs`)
- **ตำแหน่ง:** [probe.rs](file:///D:/movie-shelf/src-tauri/src/media/probe.rs#L303-L318)
- **สาเหตุ:** สั่ง `ffmpeg` เขียนผลลัพธ์ตรงลง `thumb` (`{id}-{sha}-a.jpg`) และรอบถัดไปเช็คแค่ `if thumb.exists()` (L304) และ `thumb_is_current` (L333) — หาก `ffmpeg` ล้มเหลว/ถูกตัดกลางทางแล้วทิ้งไฟล์ 0 ไบต์หรือไฟล์เสียไว้ ครั้งถัดไปโปรแกรมจะเห็นว่าไฟล์มีอยู่แล้วและไม่สร้างใหม่ให้
- **ทางแก้:** ให้ `ffmpeg` เขียนลงไฟล์ชั่วคราว `.partial.jpg` ใน `thumbs` ก่อน เมื่อสำเร็จและไฟล์มีขนาด > 0 ไบต์ค่อยย้าย (`rename`) เข้าชื่อจริง `thumb` และลบ `.partial.jpg` ทิ้งหากล้มเหลว

#### 3) [🟠 P1] `make_thumb` อ่านไฟล์แนบที่ดึงออกมาเข้าแรมทั้งก้อนเพื่อหา SHA-256 (`probe.rs`)
- **ตำแหน่ง:** [probe.rs](file:///D:/movie-shelf/src-tauri/src/media/probe.rs#L298-L299)
- **สาเหตุ:** ใช้ `std::fs::read(&raw)` โหลดไฟล์ทั้งก้อนเข้าแรมเพื่อคำนวณ `Sha256::digest(&bytes)` โดยไม่จำกัดขนาด หากไฟล์ MKV จากภายนอกมีไฟล์แนบ `image/*` ขนาดใหญ่มาก จะกินแรมพุ่งโดยไม่จำเป็น
- **ทางแก้:** คำนวณ SHA-256 แบบ streaming (`File::open(&raw)` + `std::io::copy(&mut file, &mut hasher)`) ซึ่งใช้แรมคงที่ ~8 KB

#### 4) [🟠 P1] `mkv_attachment_id` ไม่ตรวจสอบ exit status ของ `mkvmerge` (`probe.rs`)
- **ตำแหน่ง:** [probe.rs](file:///D:/movie-shelf/src-tauri/src/media/probe.rs#L337-L344)
- **สาเหตุ:** เรียก `run_tool_timeout(..., "mkvmerge", ...)` แล้วส่ง `out.stdout` เข้า `serde_json::from_slice` ทันทีโดยไม่เช็ค `tool_succeeded("mkvmerge", &out.status)` — หาก `mkvmerge` เปิดไฟล์ไม่ได้หรือล้มเหลว ข้อความ error จะกลายเป็น `"อ่านรายการไฟล์แนบไม่ได้: EOF..."` แทนสาเหตุจริงจาก `mkvmerge`
- **ทางแก้:** เพิ่ม `if !tool_succeeded("mkvmerge", &out.status) { return Err(format!("อ่านรายการไฟล์แนบไม่ได้ {}", fail_line("mkvmerge", &out, true))); }` ก่อน parse JSON

#### 5) [🟠 P1] มี `.lock().unwrap()` ค้าง 1 จุดใน `fileinfo.rs` (`hash_file`)
- **ตำแหน่ง:** [fileinfo.rs](file:///D:/movie-shelf/src-tauri/src/media/fileinfo.rs#L5), [L192](file:///D:/movie-shelf/src-tauri/src/media/fileinfo.rs#L192)
- **สาเหตุ:** ทั้งไฟล์มี `.unwrap()` แค่จุดเดียวคือ `lib.movies.lock().unwrap()` ที่ L192 ซึ่งทำให้ไฟล์นี้ต้องแปะ `#![allow(clippy::unwrap_used)]` ค้างไว้
- **ทางแก้:** นำเข้า `crate::app::lock::LockExt` เปลี่ยน L192 เป็น `lib.movies.lock_or_recover()` แล้วลบ `#![allow(clippy::unwrap_used)]` ที่ L5 ออกได้เลย

#### 6) [🟠 P1] `hash_save` เป็น synchronous `#[tauri::command]` ที่เขียนไฟล์บน Main UI Thread (`fileinfo.rs`)
- **ตำแหน่ง:** [fileinfo.rs](file:///D:/movie-shelf/src-tauri/src/media/fileinfo.rs#L218-L221)
- **สาเหตุ:** เรียก `hashes::save_sha256(...)` ซึ่งทำ File I/O บนดิสก์ (อาจเป็นไดรฟ์หนังที่หลับอยู่หรือ NAS) บน Main Thread โดยตรง ทำให้ UI ค้างได้
- **ทางแก้:** เปลี่ยนเป็น `pub async fn hash_save(...)` แล้วห่อด้วย `tauri::async_runtime::spawn_blocking`

#### 7) [🟠 P1] `audio_codec_detail` ไม่ตรวจสอบ exit status ของ `MediaInfo` (`fileinfo.rs`)
- **ตำแหน่ง:** [fileinfo.rs](file:///D:/movie-shelf/src-tauri/src/media/fileinfo.rs#L260-L261)
- **สาเหตุ:** ต่างจาก `media_info` (L99) ที่เช็ค `if !out.status.success()` ใน `audio_codec_detail` ไม่ได้เช็ค หาก `MediaInfo` ล้มเหลวจะไปพลาดตอน `serde_json::from_slice` แล้วคืนข้อความกลางๆ `"อ่านผลของ MediaInfo ไม่ได้"` โดยไม่แนบ stderr
- **ทางแก้:** เพิ่มการตรวจ `if !out.status.success()` พร้อมแนบข้อความจาก `out.stderr` ก่อน parse JSON

---

### 5. จุดปรับสไตล์และโครงสร้าง (P2)

1. **[🟡 P2] ไม่ได้ sanitize `ext` และ `id` ก่อนสร้างชื่อไฟล์ใน `make_thumb`** — [probe.rs](file:///D:/movie-shelf/src-tauri/src/media/probe.rs#L271-L272), [L303](file:///D:/movie-shelf/src-tauri/src/media/probe.rs#L303)
   - `ext` มาจากชื่อไฟล์แนบใน MKV ภายนอก ซึ่งอาจมีอักขระพิเศษ/ช่องว่าง ควรกรองให้เหลือเฉพาะ `is_ascii_alphanumeric()` (และถ้าว่างใช้ `"img"`) ส่วน `id` ควรผ่าน helper กรองอักขระเหมือน `safe_id` ใน `cover/link/save.rs`
2. **[🟡 P2] `res_label` มีช่องว่างตัวเลขเล็กน้อย (1900 vs 1260) และไม่แยก 480p/576p กรณี aspect แปลก** — [probe.rs](file:///D:/movie-shelf/src-tauri/src/media/probe.rs#L163-L172)
   - กรณี `w = 0, h = 0` (เช่น สตรีมที่ไม่มีข้อมูลขนาด) จะคืน `"0p"` (`"AVC 0p"`) และ `p.video` จะเป็น `"0 × 0 H.264"` ควรซ่อนป้ายขนาดเมื่อ `w == 0 || h == 0`
3. **[🟡 P2] `media_info` เรียก `mkvextract` แยกทีละคำสั่งตามจำนวนรูปที่แนบใน MKV** — [fileinfo.rs](file:///D:/movie-shelf/src-tauri/src/media/fileinfo.rs#L106-L115)
   - หากไฟล์ MKV มีรูปแนบหลายรูป จะเปิดไฟล์ MKV ซ้ำหลายรอบ (แต่ละรอบ timeout 60s) สามารถส่ง argument `id1:path1 id2:path2 ...` ให้ `mkvextract attachments` ดึงพร้อมกันในรอบเดียวได้
4. **[🟡 P2] `hash_file` ยิง event `"movie-updated"` ก่อน `lib.save()` และไม่ rollback หากเซฟคลังล้มเหลว** — [fileinfo.rs](file:///D:/movie-shelf/src-tauri/src/media/fileinfo.rs#L199-L202)
   - หาก `lib.save()` คืน `Err` หน้าจอได้รับ `"movie-updated"` ไปแล้วก่อนจะได้รับ `"library-error"` และค่า `m.sha256` / `m.status` ใน RAM ไม่ถูกคืนค่าเดิม
5. **[🟡 P2] `short_lang` ใน `fileinfo.rs` รองรับภาษาไม่ครบเท่า `lang_th` ใน `probe.rs`** — [fileinfo.rs](file:///D:/movie-shelf/src-tauri/src/media/fileinfo.rs#L58-L61)
   - แปลงแค่ 6 ภาษา (`thai`, `english`, `japanese`, `korean`, `chinese`, `french`) ภาษาอื่นอย่าง German/Spanish/Vietnamese/Indonesian จะได้ชื่อเต็มตัวเล็กแทนรหัส 2 ตัวอักษร
6. **[🟡 P2] `mediainfo_text_splits_into_sections` ไม่รองรับ `MOVIE_SHELF_SKIP_MEDIA`** — [fileinfo_tests.rs](file:///D:/movie-shelf/src-tauri/src/media/fileinfo_tests.rs#L20-L24)
   - ต่างจากเทสอื่นในโปรเจกต์ที่เช็ค `std::env::var("MOVIE_SHELF_SKIP_MEDIA").is_ok()` เพื่อข้ามเมื่อไม่มี `test-media`
7. **[🟡 P2] `parse` ใน `fileinfo.rs` อ้างอิง `split_once(" : ")` โดยไม่รองรับค่าที่มี `:` ด้านหน้าหรือไม่มีช่องว่างรอบ `:`** — [fileinfo.rs](file:///D:/movie-shelf/src-tauri/src/media/fileinfo.rs#L69)
   - ใช้งานได้ตรงกับรูปแบบ Text output ของ MediaInfo ปัจจุบัน แต่ถ้ามี pure unit test ครอบไว้จะมั่นใจกว่าหากอัปเดตเวอร์ชัน MediaInfo ในอนาคต

---

### 6. จุดโหว่ของเทส (Test Audit)

- **`probe_tests.rs`:**
  - มีเทสดีสำหรับ `year_of`, `parse`, `cover_land`, `attached_pic`, `res_label`, `cover_fail`
  - **ควรเติม:** เทสของ `att_stem`, `audio_name` (โดยเฉพาะ `"dts"` + `"MA"` vs ธรรมดา, `"pcm_s24le"`), `layout`, `lang_th`, และเคสสตรีมวิดีโอที่ `width`/`height` เป็น 0
- **`fileinfo_tests.rs`:**
  - มีเทสดีสำหรับ `codec_detail`, `audio_ext`, `text_ext` และ integration test กับ `MediaInfo`
  - **ควรเติม:**
    1. รองรับ `MOVIE_SHELF_SKIP_MEDIA` ใน `mediainfo_text_splits_into_sections`
    2. เพิ่ม pure unit test ของ `parse()` ด้วยตัวอย่างข้อความ MediaInfo แบบ inline (ไม่ต้องพึ่งไฟล์จริง)
    3. แยก closure `remember` ใน `hash_file` ออกเป็นฟังก์ชันล้วนแล้วเขียนเทสยืนยัน 3 เคสสำคัญ (ยังไม่มี hash → จด, มีแล้วไม่ตรง → `changed`, `status == "bad"` → ห้ามจดทับ)

---

### 7. Actionable Checklist (สำหรับส่งต่อให้แคลร์แก้)

- [ ] **[P1]** ใส่ `poster_image::unique()` ในชื่อไฟล์ชั่วคราว `raw` ของ `make_thumb` (`probe.rs`) พร้อม Drop Guard ลบไฟล์ชั่วคราวอัตโนมัติ
- [ ] **[P1]** แก้ `make_thumb` (`probe.rs` L303-L318) ให้ `ffmpeg` เขียนลง `.partial.jpg` แล้วค่อย `rename` เข้า `thumb` และเช็คขนาด > 0 ไบต์ใน `thumb_is_current`
- [ ] **[P1]** แก้ `probe.rs` L298-L299 จาก `fs::read(&raw)` เป็น streaming SHA-256 (`io::copy`)
- [ ] **[P1]** เช็ค `tool_succeeded("mkvmerge", &out.status)` ใน `mkv_attachment_id` (`probe.rs` L338)
- [ ] **[P1]** เปลี่ยน `lib.movies.lock().unwrap()` ใน `fileinfo.rs` L192 เป็น `.lock_or_recover()` แล้วลบ `#![allow(clippy::unwrap_used)]` ที่หัวไฟล์ออก
- [ ] **[P1]** เปลี่ยน `hash_save` (`fileinfo.rs` L219) เป็น `async fn` + `spawn_blocking`
- [ ] **[P1]** เช็ค `out.status.success()` ใน `audio_codec_detail` (`fileinfo.rs` L260)
- [ ] **[P2]** Sanitize `ext` และ `id` ใน `make_thumb`, กัน `0 × 0` / `"0p"` ใน `probe::parse`, และเพิ่ม `MOVIE_SHELF_SKIP_MEDIA` + pure unit test ใน `fileinfo_tests.rs`

**คำสั่งตรวจยืนยันหลังแก้ (ต้องผ่าน 0 warning):**
```powershell
cargo fmt --check
cargo clippy --all-targets --all-features -- -D warnings
cargo test --all-features
cargo audit
```

---

### 8. มุมมองที่อาจตกหล่น & ไอเดียต่อยอด (Blind Spots & Nice-to-Have)

1. **`make_thumb` กับไฟล์แนบใน MKV ที่เป็น HEIC/AVIF หรือมี EXIF หมุนรูป:**
   - ใน `probe.rs` L310 ย่อรูปด้วย `ffmpeg -vf scale=-2:450` ซึ่งทำงานได้ดีกับ JPG/PNG/WebP แต่ถ้าปกใน MKV เป็นรูปที่มีป้าย EXIF Orientation แปลกๆ หรือขนาดความกว้างเป็นเลขคี่มากๆ (`-2` จะปัดเป็นเลขคู่) โดยรวมโอเคมาก แต่ถ้าอนาคตมีปกแบบ animated WebP/GIF ที่แนบมา `-frames:v 1` จะดึงเฟรมแรกให้เรียบร้อยแล้ว (ดีมาก)
2. **ดึงรูปแนบหลายรูปใน `media_info` รอบเดียวแทนที่จะเปิด MKV หลายรอบ:**
   - ไฟล์ MKV ยุคใหม่ (เช่น อนิเมะหรือหนังที่แนบทั้ง cover, cover_land, small_cover, fanart) อาจมีรูปแนบ 4–6 รูป การเรียก `mkvextract` แยกทีละรูปทำให้หน้า "ข้อมูลไฟล์" เปิดช้าลงหลายเท่าบน HDD จานหมุน ทั้งที่ `mkvextract <file> attachments 1:p1 2:p2 ...` รองรับดึงทุกไฟล์ในคำสั่งเดียวอยู่แล้ว
3. **ขยาย `short_lang` ให้ใช้ตารางภาษากลางร่วมกัน:**
   - ตอนนี้มีตารางรหัสภาษาอยู่ทั้งใน `probe.rs` (`lang_th`) และ `fileinfo.rs` (`short_lang`) ถ้ารวมเป็นตารางเดียว (เช่น `tha`/`thai` → `("ไทย", "th")`) จะได้ชื่อภาษาและรหัสย่อตรงกันทั้งแอปและไม่ต้องคอยอัปเดตหลายที่ค่ะ

---

## ชุดที่ 2: `bitrate.rs`, `bitrate_tests.rs`, `chapters.rs`, `chapters_tests.rs`, `encinfo.rs`, `encinfo_tests.rs`

- **วันที่ตรวจ:** 15 ธันวาคม 2026
- **สรุปความรุนแรงที่พบ:** 🔴 P0: **0** | 🟠 P1: **5** | 🟡 P2: **6** | ⚪ สงสัย: **0**
- **ขอบเขตไฟล์ที่ตรวจ (6 ไฟล์):**
  1. [bitrate.rs](file:///D:/movie-shelf/src-tauri/src/media/bitrate.rs) (`src-tauri/src/media/bitrate.rs` — 274 บรรทัด)
  2. [bitrate_tests.rs](file:///D:/movie-shelf/src-tauri/src/media/bitrate_tests.rs) (`src-tauri/src/media/bitrate_tests.rs` — 92 บรรทัด)
  3. [chapters.rs](file:///D:/movie-shelf/src-tauri/src/media/chapters.rs) (`src-tauri/src/media/chapters.rs` — 113 บรรทัด)
  4. [chapters_tests.rs](file:///D:/movie-shelf/src-tauri/src/media/chapters_tests.rs) (`src-tauri/src/media/chapters_tests.rs` — 32 บรรทัด)
  5. [encinfo.rs](file:///D:/movie-shelf/src-tauri/src/media/encinfo.rs) (`src-tauri/src/media/encinfo.rs` — 152 บรรทัด)
  6. [encinfo_tests.rs](file:///D:/movie-shelf/src-tauri/src/media/encinfo_tests.rs) (`src-tauri/src/media/encinfo_tests.rs` — 52 บรรทัด)

---

### 1. สรุปบริบทโค้ด

กลุ่มนี้เป็นเครื่องมือวิเคราะห์เชิงลึกของไฟล์สื่อแบบอ่านอย่างเดียว (ไม่แตะไฟล์เดิม):
- `bitrate.rs` อ่านบิตเรตวิดีโอและเสียงแบบ Bitrate Viewer ผ่าน `ffprobe` แบบ streaming (ส่ง event `bitrate-progress` ทุก 120ms พร้อมล้างก้อนที่ส่งแล้วเพื่อไม่กินแรม และตรวจ `exit_ok` เผื่อไฟล์เสียกลางทาง)
- `chapters.rs` อ่านบทของหนังด้วย `ffprobe -show_chapters` และแปลงเป็น 3 รูปแบบ: OGM (`mkvmerge --chapters`), FFMETADATA1 (`ffmpeg`), และ Matroska XML
- `encinfo.rs` แกะร่องรอยตัวเข้ารหัสเสียงจาก `MediaInfo --Output=JSON` (LAME / qaac / iTunes / FDK / libFLAC / ffmpeg) และตรวจความสมบูรณ์ไฟล์ FLAC ด้วย `flac -t`

---

### 2. คะแนนภาพรวม: **8.6 / 10**

| ไฟล์ | คะแนน | จุดเด่น / เหตุผลหลัก |
| :--- | :---: | :--- |
| `chapters.rs` + `chapters_tests.rs` | **9.4 / 10** | สะอาดมาก ไม่มี `.unwrap()` ไม่มี P1 จัดการ escape อักขระพิเศษใน XML/FFMETADATA และ `spawn_blocking` ครบถ้วน |
| `encinfo.rs` + `encinfo_tests.rs` | **8.4 / 10** | ไม่มี `.unwrap()` แปลผล `flac -t` ได้แม่นยำ (รวมเคสไม่มี MD5 แล้วถอดล้ม) มีแค่ไม่เช็ค exit status ของ MediaInfo กับ `flac_verify` ยังไม่เชื่อม `Jobs` / ยกเลิกกลางทาง |
| `bitrate.rs` + `bitrate_tests.rs` | **8.0 / 10** | ออกแบบ streaming + `drain()` กันแรมระเบิดได้ดีมาก มี `.unwrap()` ค้างแค่ 1 จุดที่ลบออกได้ง่ายมาก, `info()` ไม่เช็ค exit status และมี race เล็กน้อยตอนหยุดระหว่าง `info()` |

---

### 3. ตารางสรุปด่าน 1 ถึง 7

| ด่าน | หัวข้อตรวจ | สถานะ | สรุปสั้น |
| :---: | :--- | :---: | :--- |
| **1** | ความถูกต้อง & Edge Cases | **มีปัญหา** | `bitrate::info` และ `encinfo::audio_encoder_info` ไม่เช็ค exit status ก่อน parse JSON; `parse_line` ไม่กัน `NaN`/`Infinity`; `encinfo` ไม่กรอง MD5 ศูนย์ล้วน 32 ตัวตามคอมเมนต์ |
| **2** | ความปลอดภัยจาก Panic & Error Handling | **มีปัญหา** | `bitrate.rs` มี `.unwrap()` ค้าง 1 จุด (L167) ทำให้ต้องติด `#![allow(clippy::unwrap_used)]` ทั้งไฟล์ |
| **3** | ความปลอดภัยด้านระบบ (Security / I/O) | **ผ่าน** | อ่านอย่างเดียว ไม่เขียนทับไฟล์เดิม ทุกคำสั่งภายนอกส่ง argument เป็น slice (ไม่ผ่าน shell) และมี timeout |
| **4** | การทำงานพร้อมกัน & UI Thread (Tauri) | **มีปัญหา** | `bitrate_start` ไม่เช็ค `RUN == run` หลัง `info()` ก่อน spawn เธรด; `flac_verify` รันได้สูงสุด 1 ชม. โดยไม่ลงทะเบียน `Jobs` และยกเลิกกลางทางไม่ได้ |
| **5** | ประสิทธิภาพ & หน่วยความจำ | **ผ่าน** | `bitrate.rs` ใช้ `drain()` ส่งทีละก้อนไม่เก็บทั้งไฟล์ไว้ในแรม และ `chapters.rs` / `encinfo.rs` เบามาก |
| **6** | โครงสร้าง, Idiomatic Rust & Maintainability | **ผ่าน (มี P2 เล็กน้อย)** | โครงสร้างสะอาด อ่านง่าย คอมเมนต์อธิบายเหตุผลชัดทุกไฟล์ |
| **7** | คุณภาพของเทส (Test Audit) | **ผ่าน (มีจุดเติมเล็กน้อย)** | เทสครอบคลุมดีมาก (`bitrate_tests` สร้างคลิปเองด้วย lavfi ไม่พึ่ง `test-media`) มีแค่ temp dir ไม่มี Drop Guard ใน `bitrate_tests.rs` |

---

### 4. บั๊กจริงและจุดเสี่ยง (P0 และ P1)

> ชุดนี้ไม่พบ 🔴 **P0** — พบ 🟠 **P1** จำนวน **5 รายการ** (`chapters.rs` ปลอดทั้ง P0 และ P1)

#### 1) [🟠 P1] มี `.unwrap()` ค้าง 1 จุดใน `bitrate.rs` ที่ลบออกได้ทันที
- **ตำแหน่ง:** [bitrate.rs](file:///D:/movie-shelf/src-tauri/src/media/bitrate.rs#L12), [L167](file:///D:/movie-shelf/src-tauri/src/media/bitrate.rs#L167)
- **สาเหตุ:** บรรทัด L167 เขียน `"pict_type" => typ = match v { "I" | "P" | "B" => v.chars().next().unwrap(), _ => '?' },` ทำให้ทั้งไฟล์ต้องแปะ `#![allow(clippy::unwrap_used)]` ค้างไว้
- **ทางแก้:** เปลี่ยนเป็น `"I" => 'I', "P" => 'P', "B" => 'B', _ => '?'` แล้วลบ `#![allow(clippy::unwrap_used)]` ที่ L12 ออกได้เลย

#### 2) [🟠 P1] `bitrate::info` ไม่ตรวจสอบ exit status ของ `ffprobe` ก่อน parse JSON (`bitrate.rs`)
- **ตำแหน่ง:** [bitrate.rs](file:///D:/movie-shelf/src-tauri/src/media/bitrate.rs#L89-L92)
- **สาเหตุ:** เรียก `run_tool_timeout(..., "ffprobe", ...)` แล้ว parse `out.stdout` ทันทีโดยไม่ตรวจ `tool_succeeded("ffprobe", &out.status)` — หาก `ffprobe` ล้มเหลว (ไฟล์เปิดไม่ได้/เสีย/สิทธิ์ไม่พอ) จะคืนแค่ `"อ่านข้อมูลไฟล์ไม่ได้"` โดยไม่แนบสาเหตุจริงจาก `out.stderr`
- **ทางแก้:** ตรวจ `if !tool_succeeded("ffprobe", &out.status)` ก่อน parse JSON และคืนข้อความจาก `output_fail` เหมือนใน `probe.rs`

#### 3) [🟠 P1] `bitrate_start` ไม่เช็คว่ารอบถูกยกเลิกไปแล้วระหว่างรอ `info()` (`bitrate.rs`)
- **ตำแหน่ง:** [bitrate.rs](file:///D:/movie-shelf/src-tauri/src/media/bitrate.rs#L232-L247)
- **สาเหตุ:** ตั้ง `RUN` ที่ L232 แล้วรอ `spawn_blocking(info(...))` (ซึ่งอาจใช้เวลาหลายวินาทีบน HDD/NAS) หากผู้ใช้กดหยุด (`bitrate_stop`) หรือเปิดไฟล์อื่นระหว่างนั้น พอ `info()` เสร็จ L240 จะยัง spawn เธรดใหม่และเปิด process `ffprobe` ขึ้นมาอีกตัวก่อนจะไปเช็ค `stop()` ในบรรทัดแรก
- **ทางแก้:** เพิ่ม `if RUN.load(Ordering::SeqCst) != run { return Ok(inf); }` (หรือคืน `Err`/ไม่ spawn เธรด) ทันทีหลัง `info()` จบ ก่อน `std::thread::spawn`

#### 4) [🟠 P1] `audio_encoder_info` ไม่ตรวจสอบ exit status ของ `MediaInfo` (`encinfo.rs`)
- **ตำแหน่ง:** [encinfo.rs](file:///D:/movie-shelf/src-tauri/src/media/encinfo.rs#L100-L101)
- **สาเหตุ:** เช่นเดียวกับ `fileinfo::audio_codec_detail` ไม่ได้เช็ค `out.status.success()` ก่อน parse `out.stdout` ทำให้เมื่อ `MediaInfo` ล้มเหลวจะคืนข้อความกลางๆ `"อ่านผลของ MediaInfo ไม่ได้"` โดยไม่บอกสาเหตุจาก stderr
- **ทางแก้:** ตรวจ `if !out.status.success()` และแนบ `stderr` ก่อนเรียก `serde_json::from_slice`

#### 5) [🟠 P1] `flac_verify` รันได้สูงสุด 1 ชั่วโมงโดยไม่ลงทะเบียน `Jobs` และยกเลิกกลางทางไม่ได้ (`encinfo.rs`)
- **ตำแหน่ง:** [encinfo.rs](file:///D:/movie-shelf/src-tauri/src/media/encinfo.rs#L134-L148)
- **สาเหตุ:** เรียก `run_tool_timeout(..., "flac", ["-t", ...], Duration::from_secs(3600))` โดยไม่ได้เรียก `jobs.start()` และไม่มีตัวหยุด (cancel) — หากผู้ใช้ตรวจไฟล์ FLAC ขนาดใหญ่ (เช่น อัลบั้ม rip 24-bit/192kHz ยาวหลายชั่วโมง) จะกดหยุดไม่ได้ และระบบแจ้งเตือนก่อนปิดโปรแกรม (`Jobs`) จะไม่รู้ว่ากำลังมีงานรันอยู่
- **ทางแก้:** ลงทะเบียน `jobs.start()` และหากต้องการให้กดหยุดได้ (เหมือน `hash_file`) ให้ spawn `flac -t` แบบมีตัวเช็ค `stop` / `jobs.cancelled()` แล้ว kill process เมื่อยกเลิก

---

### 5. จุดปรับสไตล์และโครงสร้าง (P2)

1. **[🟡 P2] `parse_line` ไม่กรองค่า `NaN` / `Infinity` และ `info()` รับค่า `track` แปลกๆ เงียบๆ** — [bitrate.rs](file:///D:/movie-shelf/src-tauri/src/media/bitrate.rs#L100), [L158-L172](file:///D:/movie-shelf/src-tauri/src/media/bitrate.rs#L158-L172)
   - ใน `parse_line`: หากค่าเวลาจาก `ffprobe` เป็น `"nan"` หรือ `"inf"` จะผ่าน `parse::<f64>()` แล้วกลายเป็น `null` ตอน serialize JSON ควรกรองด้วย `.filter(|x| x.is_finite())`
   - ใน `info()` L100: ถ้าส่ง `track` ที่ไม่ใช่ `"v"`, `"auto"`, `""` หรือ `"a<ตัวเลข>"` จะตกไปเลือก `a0` เงียบๆ ควรคืน `Err` หากรูปแบบไม่ถูกต้อง
2. **[🟡 P2] `BrInfo` ใช้ `snake_case` แทน `camelCase`** — [bitrate.rs](file:///D:/movie-shelf/src-tauri/src/media/bitrate.rs#L34-L67)
   - แตกต่างจาก struct อื่นในโปรเจกต์ที่ใช้ `#[serde(rename_all = "camelCase")]` (ไม่ต้องรีบแก้หากหน้าจออ่าน snake_case อยู่แล้ว แค่โน้ตไว้ให้ระวังตอนแก้ frontend)
3. **[🟡 P2] `chapters.rs`: `ffmetadata_text` ไม่ได้ใส่ `.max(0.0)` และ `parse_ffprobe` ไม่เช็ค `is_finite()`** — [chapters.rs](file:///D:/movie-shelf/src-tauri/src/media/chapters.rs#L25), [L63-L65](file:///D:/movie-shelf/src-tauri/src/media/chapters.rs#L63-L65)
   - เติม `.filter(|x| x.is_finite())` ใน `parse_ffprobe` และ `.max(0.0)` ใน `ffmetadata_text` ให้สม่ำเสมอกับ `hms` และ `xml_text`
4. **[🟡 P2] `encinfo.rs` ไม่ได้กรอง MD5 ที่เป็นศูนย์ทั้งหมด 32 ตัวให้เป็น `None`** — [encinfo.rs](file:///D:/movie-shelf/src-tauri/src/media/encinfo.rs#L27), [L81](file:///D:/movie-shelf/src-tauri/src/media/encinfo.rs#L81)
   - คอมเมนต์ที่ L27 ระบุว่า *"ศูนย์ทั้งหมดคือไม่ได้ฝัง"* แต่ L81 ส่ง `"00000000000000000000000000000000"` กลับไปตรงๆ ควรเพิ่ม `.filter(|m| !m.chars().all(|c| c == '0'))` ให้ตรงกับ doc comment
5. **[🟡 P2] เทสทั้ง 3 ตัวใน `bitrate_tests.rs` สร้าง temp dir โดยไม่มี Drop Guard** — [bitrate_tests.rs](file:///D:/movie-shelf/src-tauri/src/media/bitrate_tests.rs#L21), [L54](file:///D:/movie-shelf/src-tauri/src/media/bitrate_tests.rs#L54), [L84](file:///D:/movie-shelf/src-tauri/src/media/bitrate_tests.rs#L84)
   - หาก `assert!` ล้มกลางทาง โฟลเดอร์ชั่วคราวจะค้างใน `%TEMP%` ควรครอบด้วย struct ที่มี `impl Drop`
6. **[🟡 P2] `bitrate::read_frames` โยน `stderr` ทิ้ง (`Stdio::null()`)** — [bitrate.rs](file:///D:/movie-shelf/src-tauri/src/media/bitrate.rs#L198)
   - เมื่อ `f.total == 0` หรือ `exit_ok == false` จะไม่สามารถแนบข้อความผิดพลาดจาก `ffprobe` มาบอกผู้ใช้ได้ว่าเป็นเพราะอะไร

---

### 6. จุดโหว่ของเทส (Test Audit)

- **`bitrate_tests.rs`:**
  - จุดเด่น: สร้างไฟล์วิดีโอ/เสียงทดสอบเองด้วย `ffmpeg -f lavfi` ไม่ต้องพึ่ง `test-media` และเทสทั้งโหมด `pkt`, `frm`, `keep=false` (`drain`), แทร็กเสียง, และ `stop`
  - **ควรเติม:** ใส่ Drop Guard ให้ temp dir และเติมเทส `parse_line` กรณี `NaN`/`inf` + `rate("24000/1001")` / `rate("0/0")`
- **`chapters_tests.rs`:**
  - **ควรเติม:** เคสบทว่าง `[]`, บทเดียวที่ `duration = None`, และบทที่มี `start` ติดลบหรือซ้ำกัน
- **`encinfo_tests.rs`:**
  - **ควรเติม:** เทส `opt_num` รูปแบบติดกัน (`-V0`), `--abr 192`, และ `MD5_Unencoded` ศูนย์ทั้งหมด 32 ตัว

---

### 7. Actionable Checklist (สำหรับส่งต่อให้แคลร์แก้)

- [ ] **[P1]** แก้ `bitrate.rs` L167 ไม่ใช้ `.unwrap()` แล้วลบ `#![allow(clippy::unwrap_used)]` ที่หัวไฟล์ออก
- [ ] **[P1]** เช็ค `tool_succeeded("ffprobe", &out.status)` ใน `bitrate::info` (L91) และ `out.status.success()` ใน `encinfo::audio_encoder_info` (L100)
- [ ] **[P1]** เช็ค `RUN.load(Ordering::SeqCst) == run` หลัง `info()` จบใน `bitrate_start` (L238) ก่อน spawn เธรดอ่านเฟรม
- [ ] **[P1]** ลงทะเบียน `jobs.start()` (และพิจารณาเพิ่มปุ่มหยุด/kill process) ใน `encinfo::flac_verify` (L134)
- [ ] **[P2]** กรอง `.filter(|x| x.is_finite())` ใน `bitrate::parse_line` และ `chapters::parse_ffprobe`, กรอง MD5 ศูนย์ล้วนใน `encinfo.rs` L81, และใส่ Drop Guard ให้ temp dir ใน `bitrate_tests.rs`

**คำสั่งตรวจยืนยันหลังแก้ (ต้องผ่าน 0 warning):**
```powershell
cargo fmt --check
cargo clippy --all-targets --all-features -- -D warnings
cargo test --all-features
cargo audit
```

---

### 8. มุมมองที่อาจตกหล่น & ไอเดียต่อยอด (Blind Spots & Nice-to-Have)

1. **`bitrate_start` เมื่อผู้ใช้กดหยุดตอน `ffprobe` กำลังค้างอ่านไฟล์เสียบน NAS:**
   - ตอนนี้ `read_frames` เช็ค `if stop()` ภายในลูป `BufReader::lines()` ซึ่งหมายความว่าถ้า `ffprobe` ค้างไม่พ่นบรรทัดใหม่ออกมา การกดหยุด (`bitrate_stop`) จะยังไม่ kill `ffprobe` จนกว่าจะมีบรรทัดใหม่โผล่มา หากอนาคตเจอไฟล์เสียหนักๆ การเก็บ PID หรือ child handle ไว้ให้ `bitrate_stop()` สั่ง kill ทันทีจะทำให้ปุ่มหยุดตอบสนองไว 100% ค่ะ
2. **`encinfo::flac_verify` ยังไม่รองรับไฟล์ `.mkv` ที่มีแทร็ก FLAC ข้างใน (ซึ่งคอมเมนต์บอกไว้ชัดเจนแล้ว):**
   - ตัวโค้ดเขียนอธิบายเหตุผลให้ผู้ใช้เข้าใจดีมากแล้ว (`"ปุ่มนี้ตรวจได้เฉพาะไฟล์ .flac..."`) แต่ถ้าอนาคตอยากต่อยอดให้ตรวจ FLAC ใน MKV ได้ ก็สามารถใช้ `ffmpeg -v error -i file.mkv -map 0:a:N -f null -` เพื่อตรวจว่าถอดเสียงได้ครบไม่เสียได้เช่นกันค่ะ
3. **`chapters::ogm_text` เมื่อมีบทมากกว่า 99 บท:**
   - รูปแบบ `CHAPTER{n:02}` จะพิมพ์ `CHAPTER100=...` สำหรับบทที่ 100 ขึ้นไป ซึ่ง `mkvmerge` รุ่นใหม่รองรับได้ แต่บางโปรแกรมเก่าคาดหวัง 2 หลัก (สำหรับหนังทั่วไปแทบไม่เกิน 99 บทอยู่แล้ว แต่ถ้าเป็นคอนเสิร์ตหรือซีรีส์รวมตอนอาจเจอได้ ถือว่าน่าทึ่งที่ `mkvmerge` รับได้ค่ะ)

---

## ชุดที่ 3: `mkvtree.rs`, `mkvtree_tests.rs`, `players.rs`, `players_tests.rs`, `imghash.rs`

- **วันที่ตรวจ:** 15 ธันวาคม 2026
- **สรุปความรุนแรงที่พบ:** 🔴 P0: **0** | 🟠 P1: **4** | 🟡 P2: **7** | ⚪ สงสัย: **0**
- **ขอบเขตไฟล์ที่ตรวจ (5 ไฟล์):**
  1. [mkvtree.rs](file:///D:/movie-shelf/src-tauri/src/media/mkvtree.rs) (`src-tauri/src/media/mkvtree.rs` — 292 บรรทัด)
  2. [mkvtree_tests.rs](file:///D:/movie-shelf/src-tauri/src/media/mkvtree_tests.rs) (`src-tauri/src/media/mkvtree_tests.rs` — 66 บรรทัด)
  3. [players.rs](file:///D:/movie-shelf/src-tauri/src/media/players.rs) (`src-tauri/src/media/players.rs` — 247 บรรทัด)
  4. [players_tests.rs](file:///D:/movie-shelf/src-tauri/src/media/players_tests.rs) (`src-tauri/src/media/players_tests.rs` — 114 บรรทัด)
  5. [imghash.rs](file:///D:/movie-shelf/src-tauri/src/media/imghash.rs) (`src-tauri/src/media/imghash.rs` — 180 บรรทัด · รวม inline tests)

---

### 1. สรุปบริบทโค้ด

กลุ่มนี้เป็นโมดูลยูทิลิตี้อ่านโครงสร้างและวิเคราะห์สื่อแบบไม่พึ่งโปรแกรมภายนอก:
- `mkvtree.rs` ตัวอ่านโครงสร้าง EBML / Matroska (RFC 9559) ด้วย Rust ล้วนแบบ `mkvinfo` โดยไม่ต้องแนบ `mkvinfo.exe` (จำกัดจำนวน node, แสดง 3 Cluster แรก + สรุปที่เหลือ, รองรับไฟล์อัดสดที่ไม่รู้ขนาด)
- `players.rs` ค้นหาโปรแกรมเล่นหนังในเครื่อง Windows (สแกน Program Files ลึก 2 ชั้น, App Paths, Default App, PATH) และดึงไอคอนจากไฟล์ `.exe` ผ่าน Win32 API (`LoadLibraryExW` โหมด `LOAD_LIBRARY_AS_DATAFILE`) เป็น data URL
- `imghash.rs` คำนวณลายนิ้วมือภาพคู่ (`dHash` + `aHash`) เพื่อเทียบความเหมือนของรูปปก และฟังก์ชัน `find_horizontal` หาตำแหน่งปกหน้าบนปกเต็มกล่องแบบ 2 รอบ (หยาบ → ละเอียด)

---

### 2. คะแนนภาพรวม: **8.6 / 10**

| ไฟล์ | คะแนน | จุดเด่น / เหตุผลหลัก |
| :--- | :---: | :--- |
| `imghash.rs` | **9.2 / 10** | สะอาดมาก ไม่มี `.unwrap()` ไม่มี P1 อัลกอริทึม 2 รอบชัดเจนและมีเทสสร้างภาพเองใน RAM |
| `players.rs` + `players_tests.rs` | **8.4 / 10** | `unsafe` Win32 ระมัดระวังดีมาก (เปิดเป็น `DATAFILE` ไม่รันโค้ด, คืน `FreeLibrary` ครบ) และเทสแน่น มีแค่ `SizeofResource == 0` กับ `spawn_blocking` |
| `mkvtree.rs` + `mkvtree_tests.rs` | **8.3 / 10** | เขียน EBML parser เองได้สวย สั้น และรองรับ unknown size ได้ดี ไม่มี `.unwrap()` แต่ยังมีจุดกันไฟล์เสีย 2 จุดใน `int()` และ `skip_unknown()` |

---

### 3. ตารางสรุปด่าน 1 ถึง 7

| ด่าน | หัวข้อตรวจ | สถานะ | สรุปสั้น |
| :---: | :--- | :---: | :--- |
| **1** | ความถูกต้อง & Edge Cases | **มีปัญหา** | `mkvtree::int` underflow เมื่อ element ชนิด `I`/`D` ในไฟล์เสียมีขนาด > 8 ไบต์; `skip_unknown` เสี่ยง overflow/ลูปไม่จบ; `players::resource` คืน `Some(vec![])` เมื่อ `SizeofResource == 0` |
| **2** | ความปลอดภัยจาก Panic & Error Handling | **ผ่าน (มี P1 จากด่าน 1)** | ทั้ง 3 ไฟล์หลักปลอด `.unwrap()` ทั้งหมด (ไม่มี `#![allow(clippy::unwrap_used)]`) |
| **3** | ความปลอดภัยด้านระบบ (Security / I/O) | **มีปัญหา** | `players::resource` (`unsafe`) ยังไม่จำกัดขนาดสูงสุดของ resource ก่อน `from_raw_parts().to_vec()` |
| **4** | การทำงานพร้อมกัน & UI Thread (Tauri) | **มีปัญหา** | `players::list_players` ใช้ `#[tauri::command(async)]` บน `fn` ซิงค์ที่สแกนดิสก์+อ่านไอคอน (บล็อก Tokio async worker thread แทนที่จะใช้ `spawn_blocking`) |
| **5** | ประสิทธิภาพ & หน่วยความจำ | **ผ่าน (มี P2 เล็กน้อย)** | `imghash::find_horizontal` แปลง `small.to_luma8()` ซ้ำ 25 รอบในลูป; `players::list_players` เรียก `exe_icon` แม้ไฟล์ไม่ exist |
| **6** | โครงสร้าง, Idiomatic Rust & Maintainability | **ผ่าน** | โค้ดอ่านง่าย กระชับ คอมเมนต์อธิบายที่มาและสเปกครบถ้วน |
| **7** | คุณภาพของเทส (Test Audit) | **ผ่าน (มีจุดเติมเล็กน้อย)** | เทสดีมาก แต่ `mkvtree_tests` ไม่เช็ค `MOVIE_SHELF_SKIP_MEDIA` และบางเทสสร้าง temp file/dir โดยไม่มี Drop Guard |

---

### 4. บั๊กจริงและจุดเสี่ยง (P0 และ P1)

> ชุดนี้ไม่พบ 🔴 **P0** — พบ 🟠 **P1** จำนวน **4 รายการ** (`imghash.rs` ปลอดทั้ง P0 และ P1)

#### 1) [🟠 P1] `mkvtree::int` เกิด integer underflow หากไฟล์ MKV เสียมี element ชนิด `I` หรือ `D` ขนาดเกิน 8 ไบต์
- **ตำแหน่ง:** [mkvtree.rs](file:///D:/movie-shelf/src-tauri/src/media/mkvtree.rs#L154), [L173](file:///D:/movie-shelf/src-tauri/src/media/mkvtree.rs#L173), [L189](file:///D:/movie-shelf/src-tauri/src/media/mkvtree.rs#L189), [L195](file:///D:/movie-shelf/src-tauri/src/media/mkvtree.rs#L195)
- **สาเหตุ:** `value_of` ยอมให้ `size` สูงสุดถึง `4096` ไบต์แล้วส่งเข้า `int(&b)` ซึ่งคำนวณ `let bits = 64 - 8 * b.len() as u32;` — หากไฟล์ MKV เสียมีขนาดของ `ReferenceBlock`, `DiscardPadding`, หรือ `DateUTC` ตั้งแต่ 9 ไบต์ขึ้นไป `64 - 72` จะ **underflow panic** ใน debug build และ shift ผิดพลาดใน release build
- **ตัวอย่างอินพุตที่พัง:** ไฟล์ MKV ที่ element `0x4461` (`DateUTC`) ระบุขนาดเป็น 9 ไบต์
- **ทางแก้:** เช็คขนาดใน `int(b)` เป็น `if b.is_empty() || b.len() > 8 { return 0; }` (และเช่นเดียวกันใน `uint(b)` หากเกิน 8 ไบต์)

#### 2) [🟠 P1] `mkvtree::skip_unknown` เสี่ยง integer overflow และวนลูปไม่จบเมื่อไฟล์เสีย
- **ตำแหน่ง:** [mkvtree.rs](file:///D:/movie-shelf/src-tauri/src/media/mkvtree.rs#L260-L270)
- **สาเหตุ:** บรรทัด L267 เขียน `pos += il + sl + size;` แบบไม่ใช้ `saturating_add` (ต่างจาก `parse` L227 ที่ใช้ `data.saturating_add(s)` ไว้ดีแล้ว) หากไฟล์เสียระบุ `size` ใกล้ `u64::MAX` จะเกิด overflow panic ใน debug mode หรือ wrap กลับไปตำแหน่งเดิมใน release mode จนวนลูปไม่รู้จบ
- **ทางแก้:** เปลี่ยนเป็น `let next = pos.saturating_add(il).saturating_add(sl).saturating_add(size); if next <= pos { break; } pos = next;`

#### 3) [🟠 P1] `players::resource` (`unsafe`) ไม่เช็ค `SizeofResource == 0` และไม่จำกัดขนาดสูงสุด
- **ตำแหน่ง:** [players.rs](file:///D:/movie-shelf/src-tauri/src/media/players.rs#L208-L219)
- **สาเหตุ:** `SizeofResource(h, r)` คืน `0` เมื่อล้มเหลวหรือ resource ว่าง โค้ดไม่ได้เช็ค `len == 0` จึงส่ง `Some(vec![])` ไปให้ `build_ico` สร้างไฟล์ `.ico` ว่างเปล่า (22 ไบต์) ส่งกลับหน้าจอเป็นไอคอนเสีย และไม่ได้จำกัดขนาดสูงสุดก่อน `from_raw_parts(p, len).to_vec()` เผื่อเจอ `.exe` ที่มี resource ใหญ่ผิดปกติ
- **ทางแก้:** เพิ่ม `let len = SizeofResource(h, r) as usize; if len == 0 || len > 2 * 1024 * 1024 { return None; }` ก่อนเรียก `std::slice::from_raw_parts`

#### 4) [🟠 P1] `players::list_players` ใช้ `#[tauri::command(async)]` บล็อก Tokio async worker thread
- **ตำแหน่ง:** [players.rs](file:///D:/movie-shelf/src-tauri/src/media/players.rs#L170-L182)
- **สาเหตุ:** การใช้ `#[tauri::command(async)]` บน `fn` ซิงค์จะรันงาน I/O หนัก (`scan()` เดิน `Program Files` + `PATH` + เรียก Win32 registry + `LoadLibraryExW` อ่านไอคอนทุกโปรแกรม) บน Tokio async worker thread pool โดยตรง แทนที่จะแยกเข้า blocking thread pool
- **ทางแก้:** เปลี่ยนเป็น `pub async fn list_players(app: AppHandle) -> Result<PlayerList, String>` แล้วห่อด้วย `tauri::async_runtime::spawn_blocking` ให้เป็นมาตรฐานเดียวกับคำสั่งอื่นในโปรเจกต์

---

### 5. จุดปรับสไตล์และโครงสร้าง (P2)

1. **[🟡 P2] `mkvtree::parse` คำนวณ `next - pos` ก่อนเช็ค `if next <= pos { break; }`** — [mkvtree.rs](file:///D:/movie-shelf/src-tauri/src/media/mkvtree.rs#L243-L245)
   - ใช้ `next.saturating_sub(pos)` ที่ L243 เพื่อกัน underflow เผื่อกรณี `end < pos`
2. **[🟡 P2] `players::list_players` เรียก `exe_icon` แม้กับโปรแกรมที่ `p.exists == false`** — [players.rs](file:///D:/movie-shelf/src-tauri/src/media/players.rs#L176-L178)
   - เพิ่ม `if p.exists { p.icon = exe_icon(Path::new(&p.path)); }` เพื่อไม่ต้องเรียก `LoadLibraryExW` ซ้ำกับไฟล์ที่รู้แล้วว่าไม่มีอยู่
3. **[🟡 P2] `imghash::find_horizontal` แปลง `small.to_luma8()` ซ้ำถึง 25 รอบในลูป** — [imghash.rs](file:///D:/movie-shelf/src-tauri/src/media/imghash.rs#L79), [L84](file:///D:/movie-shelf/src-tauri/src/media/imghash.rs#L84), [L103](file:///D:/movie-shelf/src-tauri/src/media/imghash.rs#L103), [L110](file:///D:/movie-shelf/src-tauri/src/media/imghash.rs#L110)
   - แปลง `let big_luma = big.to_luma8();` และ `let small_luma = small.to_luma8();` ครั้งเดียวก่อนเข้าลูป จะลดการจัดสรรแรมและเวลาทำงานของ `find_horizontal` ได้ชัดเจน
4. **[🟡 P2] `imghash::find_horizontal` ไม่ได้ตรวจ `width == 0` หรือสัดส่วนภาพประหลาด** — [imghash.rs](file:///D:/movie-shelf/src-tauri/src/media/imghash.rs#L76-L78)
   - L76 เช็คแค่ `big.height() == 0 || small.height() == 0` ควรเช็ค `width == 0` ด้วย และกัน `bw == 0 || bw > 4096` เผื่อเจอรูปแนวนอนยาวผิดปกติ (เช่น `10000 × 1`)
5. **[🟡 P2] `mkvtree_tests.rs` ไม่รองรับ `MOVIE_SHELF_SKIP_MEDIA`** — [mkvtree_tests.rs](file:///D:/movie-shelf/src-tauri/src/media/mkvtree_tests.rs#L11-L13), [L41](file:///D:/movie-shelf/src-tauri/src/media/mkvtree_tests.rs#L41)
   - ควรเช็ค `MOVIE_SHELF_SKIP_MEDIA` เหมือนไฟล์เทสอื่นในโปรเจกต์ (และแยกส่วน pure unit test ของ `ns_time`/`date_text`/`int`/`block_text` ออกจากเทสที่ต้องอ่าน `.mp4` จริง)
6. **[🟡 P2] เทสที่สร้างไฟล์/โฟลเดอร์ชั่วคราวใน `mkvtree_tests.rs` และ `players_tests.rs` ไม่มี Drop Guard** — [mkvtree_tests.rs](file:///D:/movie-shelf/src-tauri/src/media/mkvtree_tests.rs#L57-L65), [players_tests.rs](file:///D:/movie-shelf/src-tauri/src/media/players_tests.rs#L80-L83), [L89-L98](file:///D:/movie-shelf/src-tauri/src/media/players_tests.rs#L89-L98)
   - หาก `assert!` ล้มกลางทางจะทิ้งไฟล์/โฟลเดอร์ค้างใน `%TEMP%`
7. **[🟡 P2] `players::exe_icon` เรียก `FreeLibrary(h)` โดยไม่มี Drop Guard** — [players.rs](file:///D:/movie-shelf/src-tauri/src/media/players.rs#L235-L240)
   - ปัจจุบันไม่มีจุด panic ระหว่างกลางจึงปลอดภัย แต่ห่อ `HMODULE` ด้วย Drop Guard (`struct Lib(HMODULE)`) จะปลอดภัยกว่าในระยะยาวหากมีการแก้โค้ดเพิ่ม

---

### 6. จุดโหว่ของเทส (Test Audit)

- **`mkvtree_tests.rs`:**
  - **ควรเติม:** เทสไฟล์ MKV เสีย (element ชนิด `I` ขนาด > 8 ไบต์, `skip_unknown` ที่ `size` เป็น `u64::MAX - 1`), เทส `r.cut == true` (เกิน `MAX_NODES`), และแยก pure unit test ออกจากไฟล์ใน `test-media`
- **`players_tests.rs`:**
  - เทสครอบคลุมดีมากอยู่แล้ว แค่เติม Drop Guard ให้ temp file/dir ใน 2 เทส
- **`imghash.rs` (`mod tests`):**
  - **ควรเติม:** เคสภาพสีล้วน (ภาพดำ/ขาวล้วน) และเคส `find_horizontal` ที่ `small` กว้างกว่า `big` หรือขนาดเป็น 0

---

### 7. Actionable Checklist (สำหรับส่งต่อให้แคลร์แก้)

- [ ] **[P1]** เพิ่มการเช็ค `b.len() > 8` ใน `mkvtree::int` (และ `uint`) ที่ `mkvtree.rs` L153-L154
- [ ] **[P1]** แก้ `pos += il + sl + size` ใน `mkvtree::skip_unknown` (L267) เป็น `saturating_add` พร้อมเช็ค `next <= pos`
- [ ] **[P1]** เช็ค `len == 0 || len > 2 * 1024 * 1024` หลัง `SizeofResource` ใน `players::resource` (L217)
- [ ] **[P1]** เปลี่ยน `players::list_players` (L170) เป็น `pub async fn` + `tauri::async_runtime::spawn_blocking`
- [ ] **[P2]** แปลง `to_luma8()` ครั้งเดียวก่อนเข้าลูปใน `imghash::find_horizontal` + เช็ค `width == 0` / `bw > 4096`
- [ ] **[P2]** ใช้ `next.saturating_sub(pos)` ใน `mkvtree::parse` L243, ข้าม `exe_icon` เมื่อ `!p.exists` ใน `players.rs` L176, และเพิ่ม `MOVIE_SHELF_SKIP_MEDIA` + Drop Guard ในไฟล์เทส

**คำสั่งตรวจยืนยันหลังแก้ (ต้องผ่าน 0 warning):**
```powershell
cargo fmt --check
cargo clippy --all-targets --all-features -- -D warnings
cargo test --all-features
cargo audit
```

---

### 8. มุมมองที่อาจตกหล่น & ไอเดียต่อยอด (Blind Spots & Nice-to-Have)

1. **`imghash::compare` กับภาพพื้นเรียบ / ปกมืดมาก:**
   - ภาพที่มืดสนิทหรือสีเรียบเกือบทั้งภาพจะได้ `dhash = 0` และ `ahash = 0` เหมือนกันหมด ทำให้ภาพดำล้วน 2 รูปที่ไม่เกี่ยวข้องกันอาจได้ `verdict = "same"` (ระยะห่าง 0 บิต) — ถ้าอนาคตเจอภาพหน้าจอเสีย/ปกสีพื้นดำมาเทียบกัน อาจเช็คเพิ่มว่าภาพมี variance (ความต่างของความสว่าง) ต่ำเกินไปไหม
2. **`players::scan` บนเครื่องที่มีโปรแกรมใน `PATH` เยอะหรือมีไดรฟ์เครือข่ายใน `PATH`:**
   - ใน `players.rs` L108-L117 วนเช็ค `PATH` ทุกตัว × 14 โปรแกรม ถ้าเครื่องผู้ใช้มีโฟลเดอร์บน network drive อยู่ใน `PATH` อาจทำให้หน้าตั้งค่าหมุนนานเวลาเปิดดูรายชื่อโปรแกรมเล่น (การย้ายไป `spawn_blocking` จะช่วยไม่ให้ UI ค้าง และอาจแคชผล `scan()` ไว้สักครู่พร้อมปุ่ม "ค้นหาใหม่")
3. **ความสม่ำเสมอของชื่อชั้น MKV ที่ไม่รู้จักกับข้อมูลใน `mkvtree`:**
   - `mkvtree.rs` รองรับ Element ตาม RFC 9559 เยอะมากแล้ว (รวม HDR MasteringMetadata และ Encryption) ถ้าอนาคตเจอไฟล์ WebM/MKV ที่มี `Void` (ช่องว่าง padding) หลายร้อยก้อนติดกัน ตอนนี้ `Void` ยังไม่ได้ถูกสรุปรวมเหมือน `Cluster`/`CuePoint` จึงอาจกินโควต้า `MAX_NODES` ได้เล็กน้อยค่ะ

---

## ชุดที่ 4: `javcode.rs`, `javcode_match.rs`, `javcode_tail.rs`, `javcode_tests.rs`, `javcode_javsp_tests.rs`, `javname.rs`

- **วันที่ตรวจ:** 15 ธันวาคม 2026
- **สรุปความรุนแรงที่พบ:** 🔴 P0: **0** | 🟠 P1: **1** | 🟡 P2: **4** | ⚪ สงสัย: **0**
- **ขอบเขตไฟล์ที่ตรวจ (6 ไฟล์):**
  1. [javcode.rs](file:///D:/movie-shelf/src-tauri/src/media/javcode.rs) (`src-tauri/src/media/javcode.rs` — 445 บรรทัด)
  2. [javcode_match.rs](file:///D:/movie-shelf/src-tauri/src/media/javcode_match.rs) (`src-tauri/src/media/javcode_match.rs` — 89 บรรทัด)
  3. [javcode_tail.rs](file:///D:/movie-shelf/src-tauri/src/media/javcode_tail.rs) (`src-tauri/src/media/javcode_tail.rs` — 73 บรรทัด)
  4. [javcode_tests.rs](file:///D:/movie-shelf/src-tauri/src/media/javcode_tests.rs) (`src-tauri/src/media/javcode_tests.rs` — 207 บรรทัด)
  5. [javcode_javsp_tests.rs](file:///D:/movie-shelf/src-tauri/src/media/javcode_javsp_tests.rs) (`src-tauri/src/media/javcode_javsp_tests.rs` — 64 บรรทัด)
  6. [javname.rs](file:///D:/movie-shelf/src-tauri/src/media/javname.rs) (`src-tauri/src/media/javname.rs` — 160 บรรทัด · รวม inline tests)

---

### 1. สรุปบริบทโค้ด

กลุ่มนี้เป็นระบบแกะรหัสและป้ายเวอร์ชันหนังผู้ใหญ่แบบออฟไลน์ 100% (ไม่ใช้ regex ภายนอก):
- `javcode.rs` แกนกลางของตัวแกะรหัส (`parse_code`) รองรับแปลงอักษรเต็มความกว้างญี่ปุ่น (`to_halfwidth`), ล้างโดเมน/วงเล็บ, จับรหัส FC2, HEYZO, MGS แบบมีเลขนำหน้า, Uncensored แบบวันที่ (คง `-`/`_` แยกค่าย Caribbeancom/1Pondo), Tokyo-Hot, และรหัสมาตรฐาน + DMM content_id
- `javcode_match.rs` จับชื่อรูปปก FANZA (`*PL`/`*PS`/`*JP-N`), รหัสภายในมีเลขค่าย (`h_`/`n_`), แยก content_id (`split_cid`), และเทียบรหัสเรื่องเดียวกัน (`same_code`)
- `javcode_tail.rs` ตัวช่วยตามแนว Javinizer (`strip_fhd`, `norm_num`, `id_tail` รองรับ `Z`/`E`/`CH`/แผ่น `A..Y`, `match_t28_r18`)
- `javname.rs` แกะป้ายเวอร์ชัน (`uncensored`, `leak`, `chinese-sub`, `thai-sub`, `4k`, `1080p`, `reduced-mosaic`, `bluray`, `debut`) และเลขแผ่น (`disc`, `c_ambiguous`)
- `javcode_tests.rs` และ `javcode_javsp_tests.rs` ชุดเทสหลักและชุดวัดความแม่นยำกับชื่อไฟล์จริง 653 รายการจาก JavSP (มีค่า `FLOOR = 547` กันความแม่นยำถอยหลัง)

---

### 2. คะแนนภาพรวม: **9.1 / 10**

| ไฟล์ | คะแนน | จุดเด่น / เหตุผลหลัก |
| :--- | :---: | :--- |
| `javcode_tests.rs` + `javcode_javsp_tests.rs` | **9.5 / 10** | ชุดเทสแข็งแกร่งมาก มีทั้งเคสขอบจริงจาก audit และ benchmark 653 ชื่อไฟล์จาก JavSP พร้อมเพดานกันถอยหลัง |
| `javcode.rs` + `javcode_match.rs` + `javcode_tail.rs` | **9.3 / 10** | สะอาดมาก ปลอด `.unwrap()` และ `unsafe` 100% ตรวจการหั่นสตริง UTF-8 ทุกจุดปลอดภัยหมด |
| `javname.rs` | **8.3 / 10** | ตรรกะแยกป้ายละเอียดและกัน false positive ได้ดี แต่มี 1 จุดที่หาป้ายท้ายรหัสไม่เจอเมื่อเลขรหัสถูก normalize หรืออยู่ในวงเล็บ `[...]` |

---

### 3. ตารางสรุปด่าน 1 ถึง 7

| ด่าน | หัวข้อตรวจ | สถานะ | สรุปสั้น |
| :---: | :--- | :---: | :--- |
| **1** | ความถูกต้อง & Edge Cases | **มีปัญหา** | `javname::parse_name` หาป้ายท้ายรหัส (`-UC`, `-C`, `-4K`, `-CD2`) ไม่เจอเมื่อเลขรหัสถูกเติมศูนย์ (`SSIS-1-UC.mp4`) หรือรหัสอยู่ในวงเล็บ (`[SSIS-001-UC].mp4`) |
| **2** | ความปลอดภัยจาก Panic & Error Handling | **ผ่าน** | ปลอด `.unwrap()`, ปลอด `unsafe`, ทุก byte slice อยู่ในขอบเขต ASCII / char boundary เสมอ |
| **3** | ความปลอดภัยด้านระบบ (Security / I/O) | **ไม่เกี่ยว** | ฟังก์ชันล้วนประมวลผลสตริงในหน่วยความจำ 100% |
| **4** | การทำงานพร้อมกัน & UI Thread (Tauri) | **ไม่เกี่ยว** | ไม่มี I/O หรือ state ที่ใช้ร่วมกัน |
| **5** | ประสิทธิภาพ & หน่วยความจำ | **ผ่าน (มี P2 เล็กน้อย)** | เร็วมากเพราะไม่ใช้ regex มีแค่ `cleaned.to_string()` ที่เกินความจำเป็นใน `parse_cleaned` |
| **6** | โครงสร้าง, Idiomatic Rust & Maintainability | **ผ่าน** | แบ่งไฟล์ย่อยชัดเจนตามเกณฑ์ 450 บรรทัด คอมเมนต์อธิบายเหตุผลทุกเคสขอบครบมาก |
| **7** | คุณภาพของเทส (Test Audit) | **ผ่าน (มีจุดเติมเล็กน้อย)** | `javcode` เทสแน่นมาก (รวม 653 เคส JavSP); `javname.rs` ควรเติมเทสสำหรับฟีเจอร์ที่เพิ่มทีหลัง (`Debut`, `[Uncensored]`, `_2.ts`, `I Love U`, `Ch.1`) |

---

### 4. บั๊กจริงและจุดเสี่ยง (P0 และ P1)

> ชุดนี้ไม่พบ 🔴 **P0** — พบ 🟠 **P1** เพียง **1 รายการ** (`javcode.rs`, `javcode_match.rs`, `javcode_tail.rs` ปลอดทั้ง P0 และ P1)

#### 1) [🟠 P1] `javname::parse_name` หาป้ายท้ายรหัสไม่เจอเมื่อเลขรหัสถูก normalize หรือรหัสอยู่ใน `[...]`
- **ตำแหน่ง:** [javname.rs](file:///D:/movie-shelf/src-tauri/src/media/javname.rs#L41), [L64-L71](file:///D:/movie-shelf/src-tauri/src/media/javname.rs#L64-L71)
- **สาเหตุ:**
  1. `parse_name` หาส่วนท้ายรหัสโดยค้นหา `num` จาก `parsed.code` (ซึ่งผ่าน `norm_num` เติมศูนย์ให้ครบ 3 หลักแล้ว เช่น `"001"`) ใน `cleaned` ที่เป็นข้อความเดิม — หากไฟล์ชื่อ `SSIS-1-UC.mp4` ตัว `parsed.code` คือ `"SSIS-001"` แต่ใน `cleaned` คือ `"SSIS-1-UC"` ทำให้ `up[from..].find("001")` คืน `None` ป้าย `-UC` (`uncensored` + `chinese-sub`) หายไปเลย
  2. หากไฟล์ชื่อ `[SSIS-001-UC].mp4` หรือ `[SSIS-001]-C.mp4` ตัว `parse_code` แกะรหัสได้เพราะมี fallback ที่ไม่ตัด `[...]` (`javcode.rs` L379-L385) แต่ `javname.rs` L41 ใช้ `clean_name(filename)` ซึ่งตัด `[...]` ทิ้งไปแล้ว ทำให้หา `num` ไม่เจอและป้ายท้ายรหัสหายทั้งหมด
- **ตัวอย่างอินพุตที่พัง:**
  - `parse_name("SSIS-1-UC.mp4")` → ได้ `code = "SSIS-001"` แต่ `tags = []` (ที่ถูกควรได้ `["uncensored", "chinese-sub"]`)
  - `parse_name("[SSIS-001]-CD2.mp4")` → ได้ `code = "SSIS-001"` แต่ `disc = None` (ที่ถูกควรได้ `Some(2)`)
- **ทางแก้:**
  - ถ้าหา `num` ใน `up` ไม่เจอ ให้ลองค้นหา `num.trim_start_matches('0')` (หรือให้ `parse_code` / helper คืนตำแหน่งท้ายของรหัสในข้อความที่จับได้) และใช้ข้อความ fallback แบบเดียวกับ `parse_code` (ไม่ตัด `[...]`) เมื่อ `up` ไม่มีรหัสอยู่

---

### 5. จุดปรับสไตล์และโครงสร้าง (P2)

1. **[🟡 P2] `parse_cleaned` จัดสรร `String` ใหม่โดยไม่จำเป็น** — [javcode.rs](file:///D:/movie-shelf/src-tauri/src/media/javcode.rs#L390-L391)
   - `let cleaned = cleaned.to_string();` ไม่ได้แก้ไขค่าใดๆ เลย ใช้ `cleaned: &str` ตรงๆ ได้ทันที
2. **[🟡 P2] `javname.rs` ตรวจ `_2` ท้ายชื่อไฟล์โดยไม่แยกชื่อไฟล์ออกจากโฟลเดอร์ก่อน** — [javname.rs](file:///D:/movie-shelf/src-tauri/src/media/javname.rs#L117-L123)
   - `filename.rsplit_once('.')` หากรับ path เต็มที่โฟลเดอร์มีจุดแต่ชื่อไฟล์ไม่มีนามสกุล (เช่น `D:\v1.0\movie_2`) จะตัดที่จุดของชื่อโฟลเดอร์ ควรแยก basename ด้วย `rsplit(['\\', '/'])` ก่อนเหมือน `javcode::stem_of`
3. **[🟡 P2] `same_code` ไม่รองรับขีดล่าง `_` สำหรับรหัสมาตรฐาน** — [javcode_match.rs](file:///D:/movie-shelf/src-tauri/src/media/javcode_match.rs#L64-L76)
   - `same_code("SSIS_001", "SSIS-001")` คืน `false` เพราะ `replace(['-', ' '], "")` ไม่ได้ลบ `_` (หากเพิ่มต้องระวังอย่าลบ `_` ของ `h_`/`n_` และรหัสวันที่ 1Pondo `010123_001` ที่จงใจแยกจาก `010123-001`)
4. **[🟡 P2] `javname.rs` มีเทสแค่ 2 ฟังก์ชัน ยังไม่ครอบคลุมฟีเจอร์ที่เพิ่มทีหลัง** — [javname.rs](file:///D:/movie-shelf/src-tauri/src/media/javname.rs#L127-L160)
   - ควรเติมเทสสำหรับ `Debut` / `デビュー` (รวม `Debutante` ต้องไม่ติด), `[Uncensored]` / `[Reducing Mosaic]` ในวงเล็บเหลี่ยม, `_2.ts` ท้ายชื่อ, `SSIS-001 I Love U`, `Ch.1`, `259LUXU-259-C` และเคสที่เจอใน P1 (`SSIS-1-UC.mp4`)

---

### 6. จุดโหว่ของเทส (Test Audit)

- **`javcode_tests.rs` + `javcode_javsp_tests.rs`:**
  - ยอดเยี่ยมมาก! ทั้ง unit test เคสขอบและ benchmark 653 ชื่อไฟล์จริงจาก JavSP (`FLOOR = 547`) แทบไม่มีจุดโหว่
- **`javname.rs` (`mod tests`):**
  - **ควรเติม:** เทสสำหรับป้ายที่เพิ่มมาภายหลัง (`debut`, `reduced-mosaic`, `bluray`, `thai-sub`), เคสกัน false positive (`I Love U`, `Ch.1`, `A Swollen`, `259LUXU-259-C`), เคส `_2.ts`, และเคส regression ของ P1 (`SSIS-1-UC.mp4`, `[SSIS-001]-CD2.mp4`)

---

### 7. Actionable Checklist (สำหรับส่งต่อให้แคลร์แก้)

- [ ] **[P1]** แก้ `javname::parse_name` (L41, L64-L71) ให้หาป้ายท้ายรหัสได้แม้เลขถูกเติมศูนย์ (`SSIS-1-UC.mp4`) หรือรหัสอยู่ใน `[...]` (`[SSIS-001]-CD2.mp4`)
- [ ] **[P2]** ลบ `let cleaned = cleaned.to_string();` ที่เกินจำเป็นใน `javcode.rs` L391
- [ ] **[P2]** แยก basename ก่อน `rsplit_once('.')` ใน `javname.rs` L118
- [ ] **[P2]** เพิ่มเทสใน `javname.rs` ให้ครอบคลุม `debut`, `[Uncensored]`, `_2.ts`, `I Love U`, `Ch.1`, `SSIS-1-UC.mp4`

**คำสั่งตรวจยืนยันหลังแก้ (ต้องผ่าน 0 warning):**
```powershell
cargo fmt --check
cargo clippy --all-targets --all-features -- -D warnings
cargo test --all-features
cargo audit
```

---

### 8. มุมมองที่อาจตกหล่น & ไอเดียต่อยอด (Blind Spots & Nice-to-Have)

1. **`dmm_cid` สำหรับรหัสที่ลงท้ายด้วย `Z` หรือ `E` (เช่น `IBW-123Z`):**
   - ใน `javcode.rs` L353 `make_dmm_cid(prefix, num)` ไม่ได้นำ `suf` (`Z`/`E`) ไปต่อท้าย ทำให้ `IBW-123Z` ได้ `dmm_cid = Some("ibw00123")` แทนที่จะเป็น `"ibw00123z"` (ถ้าเว็บ DMM/FANZA แยกหน้าสินค้าของรุ่น `Z` กับรุ่นปกติ ตัวค้นหาอาจไปเจอเรื่องผิดรุ่นได้)
2. **ป้าย `c_ambiguous` (`-C`) เมื่อไฟล์มีทั้ง `-A` / `-B` / `-C` ในโฟลเดอร์เดียวกัน:**
   - ใน `javname.rs` ออกแบบ `c_ambiguous: bool` ไว้สวยมากแล้วเพื่อให้หน้าจอดูไฟล์ข้างเคียงประกอบ ถ้าอนาคตเจอไฟล์ชื่อ `SSIS-001-C-UC.mp4` ตอนนี้ `C` อยู่ `k == 0` จะติด `c_ambiguous = true` พร้อม `uncensored` + `chinese-sub` ซึ่งถือว่าสมเหตุสมผล แต่ถ้ามี `UC` หรือ `CH` อยู่ด้วยแล้วจริงๆ แทบจะมั่นใจ 100% ว่าเป็นซับจีน ไม่ใช่แผ่น 3 (สามารถเคลียร์ `c_ambiguous = false` ได้ถ้าเจอ `UC`/`CH` ในไฟล์เดียวกัน)



