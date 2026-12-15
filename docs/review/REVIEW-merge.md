# รายงานการตรวจโค้ด Rust — โมดูล `merge/`

> BUGS ข้อ 601.3 (docs/bugs/BUGS-600-699.md) · ⏳ แคลร์ยังไม่ได้ประเมินกับโค้ด ประเมินทีละข้อก่อนแก้ แล้วจดผลในไฟล์นี้

> รายงานสะสมผลการตรวจโค้ดในโฟลเดอร์ `src-tauri/src/merge/` (แบ่งตรวจเป็น 2 ชุด)

### เกณฑ์ระดับความรุนแรงของ Bug (Severity)
| ระดับ | ความหมาย | แนวทางจัดการ |
| :---: | :--- | :--- |
| 🔴 **P0 (วิกฤต)** | ข้อมูลหายหรือเสีย / โปรแกรมแครชทันที / ช่องโหว่ความปลอดภัย | **ต้องแก้ทันที** ห้ามปล่อยผ่าน |
| 🟠 **P1 (สูง)** | ผลลัพธ์ผิดในเคสที่เจอได้จริง / โปรแกรมค้าง / ช้าหรือกินแรมจนใช้งานไม่ได้ | **ควรแก้ก่อนปล่อยเวอร์ชัน** |
| 🟡 **P2 (ปานกลาง/ต่ำ)** | สไตล์ / ความอ่านง่าย / ประสิทธิภาพเล็กน้อย / เคสขอบที่เกิดยาก | **ปรับปรุงเมื่อสะดวก** |
| ⚪ **สงสัย** | ยังไม่เห็นโค้ดปลายทางที่ถูกเรียก ต้องตรวจไฟล์อื่นเพิ่มเพื่อยืนยัน | **ตรวจเพิ่มก่อนตัดสินใจแก้** |

### สรุปภาพรวมทั้งหมด (ครบ 100%: 2 ชุด / 9 ไฟล์ใน `merge/`)
| ชุด | ไฟล์ที่ตรวจ | คะแนน | 🔴 P0 | 🟠 P1 | 🟡 P2 | ⚪ สงสัย |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: |
| **1** | `args.rs`, `convaudio.rs`, `inspect.rs`, `tracks.rs` | **8.0 / 10** | 0 | 5 | 6 | 0 |
| **2** | `mod.rs`, `run.rs`, `verify.rs`, `audit_tests.rs`, `tests.rs` | **8.2 / 10** | 0 | 5 | 5 | 0 |
| **รวม** | **ครบทั้ง 7 ไฟล์หลัก + 2 ไฟล์เทส (9 / 9 ไฟล์)** | **8.10 / 10** | **0** | **10** | **11** | **0** |

---

## ชุดที่ 1: `args.rs`, `convaudio.rs`, `inspect.rs`, `tracks.rs`

- **วันที่ตรวจ:** 15 ธันวาคม 2026
- **สรุปความรุนแรงที่พบ:** 🔴 P0: **0** | 🟠 P1: **5** | 🟡 P2: **6** | ⚪ สงสัย: **0**
- **ขอบเขตไฟล์ที่ตรวจ (4 ไฟล์ — ครึ่งแรกของ `merge/`):**
  1. [args.rs](file:///D:/movie-shelf/src-tauri/src/merge/args.rs) (`src-tauri/src/merge/args.rs` — 272 บรรทัด)
  2. [convaudio.rs](file:///D:/movie-shelf/src-tauri/src/merge/convaudio.rs) (`src-tauri/src/merge/convaudio.rs` — 90 บรรทัด)
  3. [inspect.rs](file:///D:/movie-shelf/src-tauri/src/merge/inspect.rs) (`src-tauri/src/merge/inspect.rs` — 252 บรรทัด)
  4. [tracks.rs](file:///D:/movie-shelf/src-tauri/src/merge/tracks.rs) (`src-tauri/src/merge/tracks.rs` — 263 บรรทัด)
  - *หมายเหตุ:* ไฟล์เทส (`tests.rs`, `audit_tests.rs`) อยู่ในชุดที่ 2

---

### 1. สรุปบริบทโค้ด

กลุ่มนี้เป็นส่วนเตรียมข้อมูล แกะแทร็ก แปลงเสียง และสร้างคำสั่งสำหรับระบบรวมไฟล์หนัง (MKV/MP4) ด้วย **`mkvmerge`** และ **`ffmpeg`/`ffprobe`** บน **Tauri 2 (Rust / Windows)**:
- `args.rs` สร้างอาร์กิวเมนต์เต็มชุดของ `mkvmerge` (MKV พร้อมภาษา BCP 47, ป้ายพิเศษ, ปก, ฟอนต์, บท) และ `ffmpeg` (MP4), และประมาณขนาดเสียงที่แปลง (`conv_estimate`)
- `convaudio.rs` แปลงแทร็กเสียงที่ตั้งแปลง (รองรับวัดความดัง 2 รอบ `loudnorm` และโหมดเพิ่มคู่/แทนที่) ลงไฟล์ชั่วคราวพร้อม `TempFile` guard
- `inspect.rs` เปิดไฟล์หนัง (`inspect`), หาฟอนต์ ASS ที่ขาด (`missing_fonts`), และเพิ่มไฟล์เสียง/ซับภายนอก (`add_file`, `add_file_view`)
- `tracks.rs` อ่านและจับคู่แทร็กระหว่าง `mkvmerge -J` กับ `ffprobe`, แกะดีเลย์และภาษาจากชื่อไฟล์ (`delay_from_name`, `lang_from_name`), และเดาชุดอักษรซับ (`sub_charset`)

---

### 2. คะแนนภาพรวม: **8.0 / 10**

- **`args.rs` (8.5 / 10):** สร้างคำสั่ง `mkvmerge` และ `ffmpeg` ได้ละเอียดและแม่นยำมาก (ส่งอาร์กิวเมนต์แยกเป็น `OsString` ทีละตัวปลอดภัย) มีจุดเล็กน้อยเรื่องไม่เช็ก `is_finite()` ใน `conv_estimate`
- **`convaudio.rs` (8.0 / 10):** จัดการ `TempFile` guard และการยกเลิก (`Cancelled`) ได้ดี มีจุดปรับเรื่องไม่เช็ก `is_finite()` ใน `speed`, ไม่คูณ `speed` ให้ ETA ตอนแปลงจริง, และฟิลด์ `channels`/`rate`/`bits` ของแทร็กใหม่ยังเป็นค่าเก่า
- **`inspect.rs` (7.5 / 10):** รองรับรูปแบบซับหลากหลายมาก แต่มีบั๊กประสิทธิภาพชัดเจนคือ **รัน `mkvmerge -J` และ `ffprobe` ซ้ำ 2 รอบ** ทุกครั้งที่เปิดหนัง และมี `std::fs::read` ไม่จำกัดขนาดใน `add_file`
- **`tracks.rs` (8.0 / 10):** ลอจิกจับคู่ `mkvmerge` กับ `ffprobe` และเดาภาษา/ดีเลย์จากชื่อไฟล์รอบคอบมาก แต่เจอจุดคลาสสิกใน `sub_charset` ที่อ่านไฟล์ **ทั้งไฟล์เข้า RAM ก่อนแล้วค่อย `truncate(8 MB)`**

---

### 3. ตารางสรุปด่าน 1 ถึง 7

| ด่าน | หัวข้อ | สถานะ | หมายเหตุ |
| :---: | :--- | :---: | :--- |
| **1** | ความปลอดภัย ตัวเลข เวลา และการจัดการ Error | **มีปัญหา** | โค้ดหลักไม่มี `.unwrap()` (ดีมาก!) แต่ยังขาด `is_finite()` ใน `conv_estimate`, `convert_audio`, `hms`, `probe_source` และมีการใช้ `as u32` แทน `u32::try_from` |
| **2** | ข้อมูลและไฟล์ | **มีปัญหา** | `sub_charset` อ่านไฟล์เต็มก่อน `truncate`; `add_file` อ่านไฟล์ซับไม่จำกัดขนาด (เสี่ยง OOM); `inspect`/`add_file` ไม่เช็ก `meta.is_file()`; แทร็กเสียงหลังแปลงยังมี `channels`/`rate`/`bits` เก่าค้าง |
| **3** | Concurrency และ Async | **ผ่าน** | คำสั่ง Tauri (`remux_fonts`, `merge_inspect`, `merge_add_file`) โยนเข้า `spawn_blocking` ครบ และ `convert_audio` รองรับ `stop()` |
| **4** | Input Unicode และการแกะข้อความ | **ผ่าน** | `delay_from_name` และ `lang_from_name` ปลอดภัย ไม่มี panic จากอักขระไทยหรือ Unicode |
| **5** | เครือข่ายและโปรแกรมภายนอก | **มีปัญหา** | ไม่มีส่วนเครือข่าย (ไม่เกี่ยว) · โปรแกรมภายนอก: ส่งอาร์กิวเมนต์แยก `OsString` ดีมาก แต่ `inspect()` รัน `mkvmerge`/`ffprobe` ซ้ำ 2 รอบ และ `mkv_json` parse JSON ก่อนเช็ก exit status |
| **6** | Rust Idioms Performance และ API | **มีปัญหา** | `inspect()` เรียก `mkv_json` + `ffprobe_json` ซ้ำ 2 เท่าโดยไม่จำเป็น; `convaudio.rs` ส่ง duration ที่ยังไม่คูณ `speed` ให้ `encode::run` |
| **7** | Test Audit | **ตรวจไม่ได้เพราะไม่มีไฟล์** | ไฟล์เทส (`tests.rs`, `audit_tests.rs`) อยู่ในชุดที่ 2 — จะตรวจให้ครบในชุดถัดไป |

---

### 4. บั๊กจริงและจุดเสี่ยง (P0 และ P1)

*(ไม่พบ P0 ที่ทำลายไฟล์หนังต้นฉบับ แต่พบจุดเสี่ยงระดับ **P1** จำนวน 5 จุด)*

#### 🟠 [P1-1] `tracks::sub_charset` อ่านไฟล์ทั้งไฟล์เข้า RAM ก่อนแล้วค่อย `truncate(8 MB)` (Unbounded Read)
- **ระดับความรุนแรง:** 🟠 **P1 (สูง)** — ตั้งใจจำกัดไว้ 8 MB แต่โค้ดอ่านทั้งไฟล์เข้า RAM ไปก่อนแล้ว หากผู้ใช้ลากไฟล์ `.txt` ขนาดใหญ่หลายร้อย MB เข้ามาจะกินแรมพุ่งทันที
- **ไฟล์ / ฟังก์ชัน / บรรทัด:** [tracks.rs#L250-L262](file:///D:/movie-shelf/src-tauri/src/merge/tracks.rs#L250-L262) — `sub_charset`
- **สาเหตุ:**
  ```rust
  let mut b = std::fs::read(path).ok()?;
  b.truncate(8 << 20);
  ```
  `std::fs::read` โหลดทั้งไฟล์จนจบก่อนคืน `Vec<u8>` การ `truncate` ทีหลังไม่ได้ช่วยลด RAM ตอนอ่านเลย
- **ตัวอย่าง Input ที่ทำให้พัง:** ผู้ใช้เผลอลากไฟล์ log `.txt` ขนาด 2 GB เข้าหน้าเพิ่มไฟล์ซับ
- **วิธีแก้:** เปิดไฟล์ด้วย `std::fs::File::open(path).ok()?` แล้วใช้ `std::io::Read::take(&mut f, 8 << 20).read_to_end(&mut b)` เพื่ออ่านจริงไม่เกิน 8 MB

#### 🟠 [P1-2] `inspect::add_file` อ่านไฟล์ซับไม่จำกัดขนาดด้วย `std::fs::read` (เสี่ยง OOM)
- **ระดับความรุนแรง:** 🟠 **P1 (สูง)** — หากไฟล์ `.ass`/`.ssa`/`.sbv`/`.ttml` มีขนาดมหึมาหรือเป็นไฟล์อื่นที่ถูกตั้งนามสกุลผิดจะอ่านทั้งไฟล์เข้า RAM จน OOM
- **ไฟล์ / ฟังก์ชัน / บรรทัด:** [inspect.rs#L152](file:///D:/movie-shelf/src-tauri/src/merge/inspect.rs#L152) (`OWN_TEXT`), [L213](file:///D:/movie-shelf/src-tauri/src/merge/inspect.rs#L213) (`.ass`/`.ssa` หาฟอนต์) — `add_file`
- **สาเหตุ:** บรรทัด 147 อ่าน `size` จาก metadata มาแล้ว แต่ไม่ได้ตรวจเพดานขนาดก่อนเรียก `std::fs::read(&p)` ที่บรรทัด 152 และ 213
- **ตัวอย่าง Input ที่ทำให้พัง:** ไฟล์หนังที่เผลอเปลี่ยนนามสกุลเป็น `.ass` หรือ `.ttml` ขนาดหลาย GB
- **วิธีแก้:** กำหนดเพดาน (เช่น `MAX_SUB_TEXT_BYTES = 64 * 1024 * 1024`) ตรวจ `if size > MAX_SUB_TEXT_BYTES { return Err("ไฟล์ซับใหญ่เกินไป".into()); }` (และอ่านด้วย `.take(MAX + 1)` กันไฟล์เปลี่ยนขนาดระหว่างทาง)

#### 🟠 [P1-3] `inspect::inspect` รัน `mkvmerge -J` และ `ffprobe` ซ้ำอย่างละ 2 รอบทุกครั้งที่เปิดหนัง
- **ระดับความรุนแรง:** 🟠 **P1 (สูง — ประสิทธิภาพ)** — ทำให้การเปิดหนังในหน้าเสียงและซับช้ากว่าที่ควรถึง 2 เท่า (เปิดโปรเซสภายนอก 4 ครั้งแทน 2 ครั้ง) โดยเฉพาะไฟล์บน HDD/NAS
- **ไฟล์ / ฟังก์ชัน / บรรทัด:** [inspect.rs#L52-L54](file:///D:/movie-shelf/src-tauri/src/merge/inspect.rs#L52-L54) (`inspect`) เรียก [tracks.rs#L119-L121](file:///D:/movie-shelf/src-tauri/src/merge/tracks.rs#L119-L121) (`probe_source`)
- **สาเหตุ:** `inspect()` เรียก `mkv_json` (รอบ 1) → เรียก `probe_source()` ซึ่งข้างในเรียก `mkv_json` (รอบ 2) + `ffprobe_json` (รอบ 1) → แล้ว `inspect()` มาเรียก `ffprobe_json` อีกรอบ (รอบ 2)!
- **ตัวอย่าง Input ที่ทำให้พัง:** เปิดหนัง Blu-ray Remux 50 GB บน External HDD ในหน้าเสียงและซับ → ต้องรออ่านหัวไฟล์ซ้ำซ้อน 4 รอบ
- **วิธีแก้:** แยกฟังก์ชัน `probe_source_from(mk: &Value, ff: Option<&Value>, file: &Path, in_movie: bool)` แล้วให้ `inspect()` เรียก `mkv_json` กับ `ffprobe_json` แค่ครั้งเดียวแล้วส่งผลเข้าไปใช้ร่วมกัน

#### 🟠 [P1-4] ไม่เช็ก `is_finite()` บนค่าทศนิยม (`f64`) ในหลายจุดคำนวณ
- **ระดับความรุนแรง:** 🟠 **P1 (สูง)** — หากข้อมูลจาก `ffprobe` หรือคำขอแปลงเสียงมีค่า `NaN`/`Infinity` จะทำให้การคำนวณขนาดไฟล์, `fps`, `duration`, หรือ `speed` เพี้ยน
- **ไฟล์ / ฟังก์ชัน / บรรทัด:**
  - [args.rs#L51-L68](file:///D:/movie-shelf/src-tauri/src/merge/args.rs#L51-L68) (`conv_estimate`: `secs`, `speed`, `kbps`)
  - [convaudio.rs#L41](file:///D:/movie-shelf/src-tauri/src/merge/convaudio.rs#L41) (`convert_audio`: `spec.speed`)
  - [tracks.rs#L96-L102](file:///D:/movie-shelf/src-tauri/src/merge/tracks.rs#L96-L102) (`hms`), [L140-L141](file:///D:/movie-shelf/src-tauri/src/merge/tracks.rs#L140-L141) (`fps`), [L171](file:///D:/movie-shelf/src-tauri/src/merge/tracks.rs#L171) (`duration`)
  - [inspect.rs#L210](file:///D:/movie-shelf/src-tauri/src/merge/inspect.rs#L210) (`longer_by`)
- **ตัวอย่าง Input ที่ทำให้พัง:** `spec.speed = Some([f64::INFINITY, 1.0])` ผ่านเงื่อนไข `a > 0.0 && b > 0.0` ได้ `secs = inf` → `bytes as u64` ได้ `u64::MAX`
- **วิธีแก้:** เพิ่ม `.is_finite()` ครอบเงื่อนไขทุกจุด (เช่น `a.is_finite() && b.is_finite() && a > 0.0 && b > 0.0`)

#### 🟠 [P1-5] `inspect`, `add_file`, `add_file_view` ไม่เช็ก `meta.is_file()` (รับโฟลเดอร์ที่ตั้งชื่อลงท้ายนามสกุลหนังได้)
- **ระดับความรุนแรง:** 🟠 **P1 (สูง)** — หากผู้ใช้ส่ง path ของโฟลเดอร์ (เช่น `Movie.mkv/`) จะผ่านด่าน `std::fs::metadata` แล้วไปล้มแบบงงๆ ใน `mkvmerge` หรือ `std::fs::read`
- **ไฟล์ / ฟังก์ชัน / บรรทัด:** [inspect.rs#L51](file:///D:/movie-shelf/src-tauri/src/merge/inspect.rs#L51) (`inspect`), [L147](file:///D:/movie-shelf/src-tauri/src/merge/inspect.rs#L147) (`add_file`), [L228](file:///D:/movie-shelf/src-tauri/src/merge/inspect.rs#L228) (`add_file_view`)
- **สาเหตุ:** `std::fs::metadata(p)` สำเร็จกับโฟลเดอร์ด้วย และคืน `len()` เป็น 0
- **วิธีแก้:** เช็ก `let meta = std::fs::metadata(p)...; if !meta.is_file() { return Err("ไม่ใช่ไฟล์".into()); }`

---

### 5. จุดปรับสไตล์และโครงสร้าง (P2)

1. **[convaudio.rs#L58](file:///D:/movie-shelf/src-tauri/src/merge/convaudio.rs#L58) (`convert_audio`):** ส่ง `t.duration.or(movie_duration)` ให้ `encode::run` โดยไม่ได้คูณ `sk` (ตัวคูณความเร็ว) เหมือนบรรทัด 42 ที่คูณให้ `loud::measure` ทำให้เปอร์เซ็นต์และ ETA คลาดเคลื่อนเมื่อแปลงเสียงพร้อมเปลี่ยนความเร็ว
2. **[convaudio.rs#L65-L75](file:///D:/movie-shelf/src-tauri/src/merge/convaudio.rs#L65-L75) (`convert_audio`):** หลังแปลงเสียงแล้ว `nt` ยังคงค่า `channels`/`rate`/`bits` เก่าของแทร็กต้นทางไว้ (เช่น แปลง 5.1 → 2.0 แต่ `nt.channels` ยังเป็น `Some(6)`) ควรอัปเดตให้ตรงตาม `spec`
3. **[convaudio.rs#L26](file:///D:/movie-shelf/src-tauri/src/merge/convaudio.rs#L26) (`convert_audio`):** หากตัวแปร `LOCALAPPDATA` ว่าง จะ fallback เป็น `PathBuf::new()` (โฟลเดอร์ทำงานปัจจุบัน) ควรไม่ส่งหรือข้ามโฟลเดอร์ผู้ใช้เมื่อไม่มี `LOCALAPPDATA`
4. **[args.rs#L73, L76](file:///D:/movie-shelf/src-tauri/src/merge/args.rs#L73) และ [convaudio.rs#L35, L50](file:///D:/movie-shelf/src-tauri/src/merge/convaudio.rs#L35):** เปลี่ยน `as u32` เป็น `u32::try_from(...).ok()` เพื่อไม่ให้ตัดบิตเงียบ
5. **[inspect.rs#L138, L167](file:///D:/movie-shelf/src-tauri/src/merge/inspect.rs#L138) (`add_file`):** บรรทัด 138 เปลี่ยน `idx.exists()` เป็น `idx.is_file()` และบรรทัด 167 ใช้โฟลเดอร์ `work` ของแอปแทน `std::env::temp_dir()`
6. **[tracks.rs#L110-L113](file:///D:/movie-shelf/src-tauri/src/merge/tracks.rs#L110-L113) (`mkv_json`):** เช็ก `!tool_succeeded("mkvmerge", &out.status)` ก่อน parse JSON (หรือแนบ stderr ตอนล้ม) จะได้ข้อความ error ที่ตรงสาเหตุกว่า `"อ่านผลของ mkvmerge ไม่ได้: EOF"`

---

### 6. จุดโหว่ของเทส (Test Audit)

*(รอตรวจไฟล์ [tests.rs](file:///D:/movie-shelf/src-tauri/src/merge/tests.rs) และ [audit_tests.rs](file:///D:/movie-shelf/src-tauri/src/merge/audit_tests.rs) ในชุดที่ 2)*

---

### 7. Actionable Checklist (ชุดที่ 1 — สำหรับส่งให้ AI ลงมือแก้)

> **ข้อกำหนด:** แก้เฉพาะรายการด้านล่าง ห้ามรีแฟกเตอร์นอกรายการ ห้ามเปลี่ยน public API ที่ไม่จำเป็น และห้ามเพิ่ม crate ใหม่

1. **[P1] แก้ Unbounded Read ใน `tracks::sub_charset` และ `inspect::add_file`**
   - **ไฟล์:** `src-tauri/src/merge/tracks.rs`, `src-tauri/src/merge/inspect.rs`, `src-tauri/src/merge/tests.rs`
   - **ฟังก์ชัน:** `sub_charset`, `add_file`
   - **สิ่งที่ต้องเปลี่ยน:** ใน `sub_charset` เปลี่ยน `std::fs::read` + `truncate` เป็น `File::open` + `.take(8 << 20).read_to_end(...)`; ใน `add_file` จำกัดขนาดไฟล์ซับข้อความก่อนอ่าน (เช่นไม่เกิน 64 MB ด้วย `.take(MAX + 1)`) และเช็ก `meta.is_file()` ใน `inspect`, `add_file`, `add_file_view`
   - **ผลที่ต้องได้:** ไม่เกิด OOM เมื่อเปิดไฟล์ `.txt`/`.ass`/`.ttml` ขนาดใหญ่ และปฏิเสธ path โฟลเดอร์ตั้งแต่ต้นทาง
   - **ชื่อเทสที่ต้องเพิ่ม:** `sub_charset_reads_bounded_prefix`, `add_file_rejects_directory_and_oversized_text_sub`

2. **[P1] ตัดการรัน `mkvmerge -J` และ `ffprobe` ซ้ำ 2 รอบใน `inspect::inspect`**
   - **ไฟล์:** `src-tauri/src/merge/inspect.rs`, `src-tauri/src/merge/tracks.rs`
   - **ฟังก์ชัน:** `inspect`, `probe_source` (เพิ่ม `pub(crate) fn probe_source_from`)
   - **สิ่งที่ต้องเปลี่ยน:** แยก `probe_source_from(&mk, ff.as_ref(), file, in_movie)` แล้วให้ `inspect()` เรียก `mkv_json` กับ `ffprobe_json` อย่างละครั้งเดียวก่อนส่งเข้า `probe_source_from`
   - **ผลที่ต้องได้:** ลดการเปิดโปรเซส `mkvmerge`+`ffprobe` จาก 4 เหลือ 2 ครั้ง (เปิดหนังในหน้าเสียงและซับเร็วขึ้นเกือบ 2 เท่า)

3. **[P1] เพิ่มการตรวจ `is_finite()` ใน `args.rs`, `convaudio.rs`, `tracks.rs`, `inspect.rs` และปรับปรุง P2 ใน `convaudio.rs`**
   - **ไฟล์:** `src-tauri/src/merge/args.rs`, `src-tauri/src/merge/convaudio.rs`, `src-tauri/src/merge/tracks.rs`, `src-tauri/src/merge/inspect.rs`, `src-tauri/src/merge/tests.rs`
   - **ฟังก์ชัน:** `conv_estimate`, `convert_audio`, `hms`, `probe_source`, `add_file`
   - **สิ่งที่ต้องเปลี่ยน:** ดัก `is_finite()` ทุกจุดคำนวณ `f64`, คูณ `sk` ให้ duration ของ `encode::run` ใน `convert_audio`, อัปเดต `nt.channels`/`nt.rate` ตาม `spec` หลังแปลงเสียง, และใช้ `u32::try_from` แทน `as u32`
   - **ผลที่ต้องได้:** ไม่มี `NaN`/`Infinity` หลุดในการคำนวณขนาด/เวลา และหลอดความคืบหน้าแปลงเสียงแบบเปลี่ยนความเร็วแม่นยำขึ้น
   - **ชื่อเทสที่ต้องเพิ่ม:** `conv_estimate_and_hms_reject_non_finite`

### คำสั่งตรวจสอบหลังแก้ (ต้องผ่าน 0 warning)
```bash
cargo fmt
cargo clippy --all-targets --all-features -- -D warnings
cargo test --all-features
cargo audit
```

### 8. มุมมองที่อาจตกหล่น & ไอเดียต่อยอด (Blind Spots & Nice-to-Have)
- **เปิดหน้าเสียงและซับเร็วขึ้นทันที 2 เท่า (`inspect.rs`):** การแยกไฟล์ตอน refactor อาจทำให้เผลอเรียก `mkv_json` และ `ffprobe_json` ซ้ำ 2 รอบโดยไม่รู้ตัว — แก้จุดนี้จุดเดียวหน้าจอเปิดหนังใหญ่ๆ จะลื่นขึ้นแบบรู้สึกได้ทันที
- **เปลี่ยนความเร็วเสียง (`spec.speed`) แล้ว ETA/เปอร์เซ็นต์เพี้ยน (`convaudio.rs`):** ตอนวัดความดังคูณตัวคูณความเร็วไว้แล้วแต่ลืมคูณตอนแปลงจริง ทำให้เปอร์เซ็นต์วิ่งเกิน 100% หรือหยุดก่อน 100% ตอนทำ PAL speedup/slowdown
- **แทร็กเสียงที่แปลงแล้วยังเก็บข้อมูล `channels`/`rate`/`bits` เก่า (`convaudio.rs`):** ถ้ามีการลดช่องเสียง (เช่น 5.1 → 2.0) หรือเปลี่ยน sample rate ควรอัปเดตฟิลด์เหล่านี้ใน `Track` ใหม่ด้วย เพื่อให้ขั้นตอนตรวจหลังรวมหรือรายงานผลแสดงค่าจริงหลังแปลง
- **ข้อควรระวังชื่อไฟล์นำหน้าด้วย `@` ใน `mkvmerge` (`args.rs`):** `mkvmerge` ถือว่าอาร์กิวเมนต์ที่ขึ้นต้นด้วย `@` คือไฟล์รวมคำสั่ง (options file) ไม่ใช่ไฟล์สื่อ บน Windows path เต็ม (`D:\...`) รอดอยู่แล้ว แต่ถ้ามีโอกาสส่ง relative path ควรกันไว้


---

## ชุดที่ 2: `mod.rs`, `run.rs`, `verify.rs`, `audit_tests.rs`, `tests.rs`

- **วันที่ตรวจ:** 15 ธันวาคม 2026
- **สรุปความรุนแรงที่พบ:** 🔴 P0: **0** | 🟠 P1: **5** | 🟡 P2: **5** | ⚪ สงสัย: **0**
- **ขอบเขตไฟล์ที่ตรวจ (5 ไฟล์สุดท้ายของโมดูล `merge/`):**
  1. [mod.rs](file:///D:/movie-shelf/src-tauri/src/merge/mod.rs) (`src-tauri/src/merge/mod.rs` — 309 บรรทัด)
  2. [run.rs](file:///D:/movie-shelf/src-tauri/src/merge/run.rs) (`src-tauri/src/merge/run.rs` — 285 บรรทัด)
  3. [verify.rs](file:///D:/movie-shelf/src-tauri/src/merge/verify.rs) (`src-tauri/src/merge/verify.rs` — 137 บรรทัด)
  4. [audit_tests.rs](file:///D:/movie-shelf/src-tauri/src/merge/audit_tests.rs) (`src-tauri/src/merge/audit_tests.rs` — 37 บรรทัด)
  5. [tests.rs](file:///D:/movie-shelf/src-tauri/src/merge/tests.rs) (`src-tauri/src/merge/tests.rs` — 651 บรรทัด)

---

### 1. สรุปบริบทโค้ด

ครึ่งหลังของโมดูล `merge/` เป็นตัวควบคุมหลักของงานรวมไฟล์หนัง (MKV/MP4) และการตรวจสอบคุณภาพไฟล์ใหม่หลังรวม บน **Tauri 2 (Rust / Windows)**:
- `mod.rs` เก็บสถานะงาน (`MergeState`), ดึงรูปปกเดิมมาโชว์ (`merge_cover_preview`), เช็กพื้นที่/ไฟล์ถูกใช้งาน/ตรวจไฟล์ต้นทาง, เรียก `produce`, ลงทะเบียนไฟล์ `.partial` กันไฟดับ (`inflight::track`), และสลับไฟล์จริงผ่าน `finish_output`
- `run.rs` ดำเนินขั้นตอนสร้างไฟล์ใหม่ลง `.partial` (เขียนบท, แปลง VTT→SRT, แปลงเสียง, เตรียมปก/ฟอนต์, รัน `mkvmerge`/`ffmpeg`, และส่งตรวจไฟล์ใหม่)
- `verify.rs` ตรวจไฟล์ MKV/MP4 ใหม่เทียบกับที่สั่ง (ลำดับแทร็ก, codec, ภาษา, ภาษา BCP 47, ป้ายพิเศษ, ไฟล์แนบ, SHA-256 ของปกที่ดึงกลับมา, และความยาวหนัง)
- `audit_tests.rs` และ `tests.rs` เทสทั้ง unit test และ end-to-end กับไฟล์หนัง/เครื่องมือจริง

---

### 2. คะแนนภาพรวม: **8.2 / 10**

- **`mod.rs` (7.5 / 10):** ออกแบบความปลอดภัยต่อไฟล์ต้นฉบับดีมาก (ลงทะเบียน `inflight`, ใช้ `watch::own`, เช็ก `not_in_use`, ไม่เขียนทับไฟล์เดิม) แต่ยังหลงเหลือ **🟠 P1 `.unwrap()` ในโค้ดหลัก** (`lib.movies.lock().unwrap()` ที่บรรทัด 263) และไม่มี RAII Drop Guard สำหรับ `st.running`
- **`run.rs` (8.5 / 10):** แยกย่อย `embed_fonts`, `vtt_to_srt`, `convaudio` อ่านง่าย สะอาด และใช้ `TempFile` guard รอบคอบ มีจุดเล็กน้อยเรื่อง `Instant` subtraction, `tool_errors` ไม่จำกัดขนาด และควรเช็ก `stop()` ก่อน `verify`
- **`verify.rs` (8.5 / 10):** ตรวจเข้มข้นมากถึงขั้นดึงปกกลับมาตรวจ SHA-256! มีจุดต้องปรับเรื่อง `cover_matches` ควรใช้ `scopeguard` ลบไฟล์ชั่วคราวเมื่อ timeout และเช็ก `is_finite()` ตอนเทียบความยาวหนัง

---

### 3. ตารางสรุปด่าน 1 ถึง 7

| ด่าน | หัวข้อ | สถานะ | หมายเหตุ |
| :---: | :--- | :---: | :--- |
| **1** | ความปลอดภัย ตัวเลข เวลา และการจัดการ Error | **มีปัญหา** | พบ **🟠 P1 `.unwrap()` ในโค้ดหลัก** ที่ `mod.rs#L263` (มี `#[allow(clippy::unwrap_used)]`); `Instant::now() - Duration::from_secs(1)` เสี่ยง panic; `need` เสี่ยง `u64` overflow; `tests.rs` มี `.unwrap()` ~90 จุด |
| **2** | ข้อมูลและไฟล์ | **มีปัญหา** | Atomic/inflight write ดีมาก แต่ `verify.rs` (`cover_matches`) ไม่ลบไฟล์ชั่วคราวถ้า `mkvextract` timeout; `mod.rs` ไม่เช็ก `is_file()` บน `src` และไฟล์ที่เพิ่ม |
| **3** | Concurrency และ Async | **มีปัญหา** | `merge_apply` ไม่ใช้ RAII Drop Guard สำหรับ `st.running` (ถ้า panic จะล็อกหน้าเสียงและซับค้างถาวร); `produce` ไม่เช็ก `stop()` ก่อนเข้า `verify` |
| **4** | Input Unicode และการแกะข้อความ | **ผ่าน** | การเทียบชื่อไฟล์, ตัดข้อความ error ด้วย `.chars().take(200)` และจัดการชื่อภาษาไทยปลอดภัย |
| **5** | เครือข่ายและโปรแกรมภายนอก | **ผ่าน** | ไม่มีส่วนเครือข่าย · โปรแกรมภายนอก (`mkvmerge`/`mkvextract`/`ffmpeg`) ส่งอาร์กิวเมนต์แยก `OsString`, ใช้ `-n` ไม่ทับ, และมี timeout ครบ |
| **6** | Rust Idioms Performance และ API | **มีปัญหา** | `run.rs` เก็บ `tool_errors` ทุกบรรทัดไม่จำกัดทั้งที่ใช้แค่ `first()`; `verify_mkv` ไม่ได้กรอง `mt` ด้วย `kind_of_mkv` |
| **7** | Test Audit | **มีปัญหา** | `audit_tests.rs` สะอาด 0 `.unwrap()` และ `tests.rs` ครอบคลุม end-to-end ยอดเยี่ยม แต่ `tests.rs` ใช้ `.unwrap()` ~90 จุด (ขัดกฎ Zero Tolerance ด่าน 1) |

---

### 4. บั๊กจริงและจุดเสี่ยง (P0 และ P1)

*(ไม่พบ P0 ที่ทำลายไฟล์หนังต้นฉบับหรือแครชทันทีจากอินพุตปกติ แต่พบจุดเสี่ยงระดับ **P1** จำนวน 5 จุด)*

#### 🟠 [P1-0] พบ `.unwrap()` ในโค้ดหลักของ `merge::apply` (เสี่ยงแครชลูกโซ่เมื่อ Mutex Poisoned)
- **ระดับความรุนแรง:** 🟠 **P1 (สูง — ฝ่าฝืนกฎ Zero Tolerance ด่าน 1)** — ไม่เกิดในการใช้งานปกติ แต่หากเธรดอื่นเคย panic จน `lib.movies` lock ติดพิษ โค้ดจะแครชหลังสร้างไฟล์ `.partial` เสร็จแล้วและทำให้ `st.running` ค้างเป็น `true` ถาวร
- **ไฟล์ / ฟังก์ชัน / บรรทัด:** [mod.rs#L146](file:///D:/movie-shelf/src-tauri/src/merge/mod.rs#L146), [L263](file:///D:/movie-shelf/src-tauri/src/merge/mod.rs#L263) — `apply`
- **สาเหตุ:**
  ```rust
  #[allow(clippy::unwrap_used, reason = "ของเดิมก่อนตั้งราวกั้น เก็บทีละจุด BUGS ข้อ 195.4")]
  ...
  let old_pairs = { ... lib.movies.lock().unwrap().iter()... };
  ```
  ทั้งที่บรรทัด 8 นำเข้า `use crate::app::lock::LockExt;` ไว้แล้วและจุดอื่นในไฟล์เดียวกันใช้ `.lock_or_recover()` หมดแล้ว
- **วิธีแก้:** ลบ `#[allow(clippy::unwrap_used)]` ออก และเปลี่ยน `lib.movies.lock().unwrap()` เป็น `lib.movies.lock_or_recover()`

#### 🟠 [P1-1] `merge_apply` ไม่มี RAII Drop Guard สำหรับ `st.running`
- **ระดับความรุนแรง:** 🟠 **P1 (สูง)** — หาก `apply()` panic ด้วยเหตุใดก็ตาม `st.running.store(false)` จะไม่ถูกรัน ทำให้คำสั่ง `merge_apply` รอบถัดไปทั้งหมดตอบว่า `"กำลังรวมไฟล์อีกเรื่องอยู่"` ไปตลอดจนกว่าจะปิดเปิดโปรแกรมใหม่
- **ไฟล์ / ฟังก์ชัน / บรรทัด:** [mod.rs#L128-L136](file:///D:/movie-shelf/src-tauri/src/merge/mod.rs#L128-L136) — `merge_apply`
- **วิธีแก้:** สร้าง RAII Drop Guard (`struct RunningGuard<'a>(&'a AtomicBool);`) เพื่อรีเซ็ต `st.running` เป็น `false` อัตโนมัติทุกกรณีเมื่อออกจาก scope (ทั้งปกติ, `Err`, หรือ panic)

#### 🟠 [P1-2] `Instant::now() - Duration::from_secs(1)` เสี่ยง Panic (Underflow) และ `need` เสี่ยง `u64` Overflow
- **ระดับความรุนแรง:** 🟠 **P1 (สูง)** — การลบ `Instant` ตรงๆ อาจ panic บนระบบที่เพิ่งบูตเครื่องไม่ถึง 1 วินาที และการบวกขนาดไฟล์ `need` แบบไม่ saturate อาจล้น `u64` จนหลอกว่าที่ว่างพอ
- **ไฟล์ / ฟังก์ชัน / บรรทัด:** [mod.rs#L203, L211, L213, L227](file:///D:/movie-shelf/src-tauri/src/merge/mod.rs#L203) (`apply`), [run.rs#L186](file:///D:/movie-shelf/src-tauri/src/merge/run.rs#L186) (`produce`)
- **วิธีแก้:** เปลี่ยน `Instant::now() - Duration::from_secs(1)` เป็น `Instant::now().checked_sub(Duration::from_secs(1)).unwrap_or_else(Instant::now)` (หรือ `Option<Instant>`) และใช้ `.saturating_add(...)` ในการคำนวณ `need`, `wneed`, `need + conv`

#### 🟠 [P1-3] `produce` ไม่เช็ก `is_finite()` บน `pct` และไม่เช็ก `stop()` ก่อนเข้าขั้นตอน `verify`
- **ระดับความรุนแรง:** 🟠 **P1 (สูง)** — หากผู้ใช้กดหยุดช่วงท้าย `produce` ยังเสียเวลารัน `verify_mkv`/`verify_mp4` (อาจนานถึง 120 วินาทีตอนดึงปก) ก่อนค่อยถูก `apply()` ยกเลิกทิ้ง และ `pct` ไม่ได้กรอง `is_finite()`
- **ไฟล์ / ฟังก์ชัน / บรรทัด:** [run.rs#L189-L192](file:///D:/movie-shelf/src-tauri/src/merge/run.rs#L189-L192), [L221](file:///D:/movie-shelf/src-tauri/src/merge/run.rs#L221) — `produce`
- **วิธีแก้:** เพิ่ม `.filter(|p| p.is_finite())` ตอนอ่าน `pct` และเพิ่ม `if stop() { let _ = std::fs::remove_file(partial); return Err(cancelled(untouched, Some(partial))); }` ก่อนเริ่ม `verify_mkv`/`verify_mp4`

#### 🟠 [P1-4] `verify::cover_matches` ทิ้งไฟล์ชั่วคราวเมื่อ `mkvextract` Timeout และ `verify_mkv`/`verify_mp4` ไม่เช็ก `is_finite()` ตอนเทียบความยาว
- **ระดับความรุนแรง:** 🟠 **P1 (สูง)** — หาก `mkvextract` timeout จะทิ้งไฟล์ `merge-verify-*` ค้างใน `work` และหาก `duration_of(&ff)` คืน `NaN` เงื่อนไข `b + 0.2 < a` จะเป็น `false` ทำให้ผ่านการตรวจความยาวไปเงียบๆ
- **ไฟล์ / ฟังก์ชัน / บรรทัด:** [verify.rs#L65-L68](file:///D:/movie-shelf/src-tauri/src/merge/verify.rs#L65-L68) (`verify_mkv`), [L79-L85](file:///D:/movie-shelf/src-tauri/src/merge/verify.rs#L79-L85) (`cover_matches`), [L131-L134](file:///D:/movie-shelf/src-tauri/src/merge/verify.rs#L131-L134) (`verify_mp4`)
- **วิธีแก้:** ใช้ `let _guard = scopeguard(out.clone());` ใน `cover_matches` ก่อนเรียก `run_tool_timeout` และเช็ก `a.is_finite() && b.is_finite()` (ถ้า `b` ไม่ finite ให้รายงานว่าตรวจความยาวไม่ได้)

---

### 5. จุดปรับสไตล์และโครงสร้าง (P2)

1. **[mod.rs#L162, L170](file:///D:/movie-shelf/src-tauri/src/merge/mod.rs#L162) (`apply`):** เช็ก `meta.is_file()` สำหรับ `src` และเปลี่ยน `!Path::new(s).exists()` เป็น `!Path::new(s).is_file()`
2. **[run.rs#L194](file:///D:/movie-shelf/src-tauri/src/merge/run.rs#L194) (`produce`):** `tool_errors.push(l.to_string())` เก็บทุกบรรทัดไม่จำกัด ทั้งที่บรรทัด 211 ใช้แค่ `tool_errors.first()` ควรจำกัดเช่น `if tool_errors.len() < 10`
3. **[run.rs#L272](file:///D:/movie-shelf/src-tauri/src/merge/run.rs#L272) (`vtt_to_srt`):** เก็บรายละเอียด `stderr` ของ `ffmpeg` แนบใน error ตอนแปลง VTT→SRT ไม่สำเร็จ
4. **[verify.rs#L21](file:///D:/movie-shelf/src-tauri/src/merge/verify.rs#L21) (`verify_mkv`):** กรอง `mt` ด้วย `!kind_of_mkv(t["type"].as_str().unwrap_or("")).is_empty()` ให้ตรงกับ `probe_source`
5. **[tests.rs](file:///D:/movie-shelf/src-tauri/src/merge/tests.rs):** โครงสร้างเทสและ `TempDir` Drop Guard ดีมาก เหลือแค่เก็บกวาด `.unwrap()` (~90 จุด) ให้ผ่าน Zero Tolerance

---

### 6. จุดโหว่ของเทส (Test Audit)

1. **สถานะ Zero Tolerance (`.unwrap()`):**
   - *ชมเชย:* [audit_tests.rs](file:///D:/movie-shelf/src-tauri/src/merge/audit_tests.rs) **ไม่มี `.unwrap()` เลย!**
   - *ต้องแก้:* [tests.rs](file:///D:/movie-shelf/src-tauri/src/merge/tests.rs) มี `.unwrap()` ประมาณ **90 จุด** (ควรเปลี่ยนเป็น `.expect("เหตุผล...")` หรือให้ฟังก์ชันเทสคืน `Result` แล้วใช้ `?`)
2. **เคสขอบที่ยังขาดเทสคุม:**
   - ยังไม่มีเทสสำหรับ `verify_mkv` / `verify_mp4` กรณีไฟล์ใหม่สั้นกว่าต้นฉบับเกิน 0.2 วินาที
   - ยังไม่มีเทสสำหรับ `sub_charset` กับไฟล์ขนาดใหญ่ และ `add_file` กับ path โฟลเดอร์ (จากชุดที่ 1)

---

### 7. Actionable Checklist (ชุดที่ 2 — สำหรับส่งให้ AI ลงมือแก้)

> **ข้อกำหนด:** แก้เฉพาะรายการด้านล่าง ห้ามรีแฟกเตอร์นอกรายการ ห้ามเปลี่ยน public API ที่ไม่จำเป็น และห้ามเพิ่ม crate ใหม่

1. **[P1] ลบ `.unwrap()` ในโค้ดหลักของ `merge::apply` และเพิ่ม RAII Drop Guard สำหรับ `st.running`**
   - **ไฟล์:** `src-tauri/src/merge/mod.rs`
   - **ฟังก์ชัน:** `merge_apply`, `apply`
   - **สิ่งที่ต้องเปลี่ยน:** ลบ `#[allow(clippy::unwrap_used)]` ที่บรรทัด 146, เปลี่ยน `lib.movies.lock().unwrap()` ที่บรรทัด 263 เป็น `lib.movies.lock_or_recover()`, และเพิ่ม RAII Drop Guard รีเซ็ต `st.running` เป็น `false` ใน `merge_apply`
   - **ผลที่ต้องได้:** ไม่มี `.unwrap()` ในโค้ดหลักของ `merge/` และ `st.running` ไม่ค้างถาวรแม้เกิด panic

2. **[P1] แก้ `Instant` Underflow, `u64` Overflow, เช็ก `stop()` ก่อน `verify`, และใช้ `scopeguard` ใน `verify.rs`**
   - **ไฟล์:** `src-tauri/src/merge/mod.rs`, `src-tauri/src/merge/run.rs`, `src-tauri/src/merge/verify.rs`
   - **ฟังก์ชัน:** `apply`, `produce`, `verify_mkv`, `verify_mp4`, `cover_matches`
   - **สิ่งที่ต้องเปลี่ยน:** ใช้ `checked_sub` แทน `Instant::now() - Duration::from_secs(1)` (ใน `mod.rs` และ `run.rs`); ใช้ `saturating_add` คำนวณ `need`/`wneed` ใน `mod.rs`; เช็ก `is_finite()` บน `pct` และเช็ก `stop()` ก่อน `verify` ใน `run.rs` (พร้อมจำกัด `tool_errors.len() < 10`); ใช้ `scopeguard(out.clone())` ใน `cover_matches` และเช็ก `is_finite()` ตอนเทียบความยาวใน `verify_mkv`/`verify_mp4`
   - **ผลที่ต้องได้:** ไม่มี panic จาก `Instant`/overflow, ไม่เสียเวลาตรวจไฟล์หลังกดยกเลิก, และไม่ทิ้งไฟล์ชั่วคราวค้างเมื่อ `mkvextract` timeout

3. **[P2 / Test Audit] เก็บกวาด `.unwrap()` ทั้งหมดใน `merge/tests.rs` และเพิ่มเทสตรวจความยาวไฟล์**
   - **ไฟล์:** `src-tauri/src/merge/tests.rs`
   - **ฟังก์ชัน:** ฟังก์ชันเทสทั้งหมดใน `tests.rs`
   - **สิ่งที่ต้องเปลี่ยน:** เปลี่ยน `.unwrap()` ทั้งหมดใน `tests.rs` เป็น `.expect("เหตุผล...")` หรือ `?` และเพิ่มเทส `verify_catches_truncated_duration`
   - **ผลที่ต้องได้:** ไฟล์เทสทั้งหมดในโมดูล `merge/` ผ่านกฎ Zero Tolerance (0 `.unwrap()`)
   - **ชื่อเทสที่ต้องเพิ่ม:** `verify_catches_truncated_duration`

### คำสั่งตรวจสอบหลังแก้ (ต้องผ่าน 0 warning)
```bash
cargo fmt
cargo clippy --all-targets --all-features -- -D warnings
cargo test --all-features
cargo audit
```

### 8. มุมมองที่อาจตกหล่น & ไอเดียต่อยอด (Blind Spots & Nice-to-Have)
- **รวมไฟล์เปลี่ยนนามสกุล (MKV ↔ MP4) แล้วข้อมูลหัวใจ/เฟรมที่บันทึกไว้ไม่ตามไปด้วย (`mod.rs`):** บรรทัด 270–272 เตือนผู้ใช้เรื่อง `pairs` (เสียง/ซับที่จับคู่) ไม่ตามไปได้ดีมาก แต่หากเรื่องเดิมมี **หัวใจเฟรม (`likes`)**, **รายการเฟรมที่บันทึก (`frames_saved`)**, หรือ **หมายเหตุส่วนตัว** ผูกอยู่กับไฟล์เดิม ควรย้าย/คัดลอกข้อมูลคลังเหล่านี้ตามไปให้ไฟล์ใหม่ด้วย (หรือเตือนให้ชัดเจน)
- **ป้าย `original` (ภาษาต้นฉบับ) ใน MP4 (`run.rs`):** ระบบเตือนผู้ใช้ดีมากว่า MP4 เก็บป้ายนี้ไม่ได้ — ถ้าในอนาคตเพิ่มป้ายเตือนสีเหลืองล่วงหน้าบนหน้าจอก่อนกดรวม (แทนที่จะมาบอกใน `notes` หลังรวมเสร็จแล้ว) ผู้ใช้จะตัดสินใจเลือก MKV ได้ทันก่อนเสียเวลารวม
- **ไฟล์เสียงที่แปลงแล้วใน `convaudio` ถ้าผู้ใช้ยกเลิกกลางทาง:** ตอนนี้ `scopeguard` ลบไฟล์ชั่วคราวให้เรียบร้อยดีมาก แต่ถ้ามีหนังหลายแทร็กและผู้ใช้แค่เปลี่ยนใจแก้ตั้งค่าแทร็กเดียวแล้วกดรวมใหม่ จะต้องแปลงแทร็กอื่นซ้ำทั้งหมด (ถ้าอนาคตอยากทำ cache ชั่วคราวของเสียงที่แปลงแล้วในรอบเดียวกันจะประหยัดเวลาได้มาก)
