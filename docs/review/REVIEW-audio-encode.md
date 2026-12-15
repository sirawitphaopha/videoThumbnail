# รายงานตรวจโค้ด Rust: โมดูล `src-tauri/src/audio/encode/`

> BUGS ข้อ 601.14 (docs/bugs/BUGS-600-699.md) · ⏳ แคลร์ยังไม่ได้ประเมินกับโค้ด ประเมินทีละข้อก่อนแก้ แล้วจดผลในไฟล์นี้

- **โปรเจกต์:** Medikammer (`D:\movie-shelf`)
- **ขอบเขต:** โมดูล `audio/encode/` (10 ไฟล์ แบ่งตรวจเป็น 2 ชุด — ชุด 7 และ ชุด 8 ของโมดูล `audio/`)
- **ความคืบหน้า:** ตรวจครบแล้ว **2/2 ชุด** (**10/10 ไฟล์**) ✅
- **สถานะโมดูล `audio/`:** ตรวจครบทั้งหมดแล้ว **32/32 ไฟล์** (ชุด 1–8) 🎉

---

## เกณฑ์ระดับความรุนแรงของ Bug (Severity Legend)

| ระดับ | ความหมาย | แนวทางจัดการ |
| :--- | :--- | :--- |
| 🔴 **P0 (วิกฤต)** | ข้อมูลหายหรือเสีย / โปรแกรมแครชทันทีในเคสใช้งานปกติ / ช่องโหว่ความปลอดภัยจริง | **ต้องแก้ทันที** ห้ามปล่อยผ่าน |
| 🟠 **P1 (สูง)** | ผลลัพธ์ผิดในเคสที่เจอได้จริง / โปรแกรมค้าง / ช้าหรือกินแรมจนใช้งานไม่ได้ | **ควรแก้ก่อนปล่อยเวอร์ชัน** |
| 🟡 **P2 (ปานกลาง/ต่ำ)** | สไตล์ / ความอ่านง่าย / ประสิทธิภาพเล็กน้อย / เคสขอบที่เกิดยาก | **ปรับปรุงเมื่อสะดวก** |
| ⚪ **สงสัย** | ยังไม่เห็นโค้ดปลายทางที่ถูกเรียก ต้องตรวจไฟล์อื่นเพิ่มเพื่อยืนยัน | **ตรวจเพิ่มก่อนตัดสินใจแก้** |

---

## สรุปภาพรวมทั้งหมด

| ชุด | ไฟล์ที่ตรวจ | คะแนน | 🔴 P0 | 🟠 P1 | 🟡 P2 | ⚪ สงสัย |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| **ชุด 7** (Encode 1/2) | `mod.rs`, `cmds.rs`, `encoders.rs`, `lossless.rs`, `runner.rs` (5 ไฟล์) | **8.5 / 10** | 0 | 4 | 5 | 0 |
| **ชุด 8** (Encode 2/2) | `depth.rs`, `depth_tests.rs`, `loud.rs`, `loud_tests.rs`, `tests.rs` (5 ไฟล์) | **9.1 / 10** | 0 | 0 | 6 | 0 |
| **รวมทั้งหมด (`audio/encode/`)** | **10 / 10 ไฟล์** | **8.8 / 10** | **0** | **4** | **11** | **0** |

---

## ชุด 7 (Encode 1/2): Core Spec, Commands, Encoders, Lossless & Runner

**ไฟล์ที่ตรวจในชุดนี้ (5 ไฟล์):**
1. [mod.rs](file:///D:/movie-shelf/src-tauri/src/audio/encode/mod.rs) (358 บรรทัด)
2. [cmds.rs](file:///D:/movie-shelf/src-tauri/src/audio/encode/cmds.rs) (36 บรรทัด)
3. [encoders.rs](file:///D:/movie-shelf/src-tauri/src/audio/encode/encoders.rs) (182 บรรทัด)
4. [lossless.rs](file:///D:/movie-shelf/src-tauri/src/audio/encode/lossless.rs) (91 บรรทัด)
5. [runner.rs](file:///D:/movie-shelf/src-tauri/src/audio/encode/runner.rs) (93 บรรทัด)

---

### 1. สรุปบริบทโค้ด

ชุดนี้คือแกนกลางของระบบเข้ารหัสเสียง (Audio Encoder Pipeline) ในฝั่ง Rust:
- **`mod.rs`** และ **`lossless.rs`**: เป็น Pure Logic (โค้ดคำนวณล้วน ไม่แตะไฟล์หรือรันโปรแกรม) ทำหน้าที่รับสเปกจากหน้าเว็บ (`EncodeSpec`) แล้วประกอบแผนคำสั่ง (`Plan` / `Step`) สำหรับแปลงไฟล์เสียงทั้งแบบ Lossy (MP3, AAC, Opus, Vorbis, AC3 ฯลฯ) และ Lossless (FLAC, WavPack, ALAC, TAK, APE, WAV) โดยส่งเสียงจาก `ffmpeg` ผ่าน Pipe (ท่อส่งข้อมูลระหว่างโปรแกรม) ไปยัง Encoder ภายนอกเมื่อจำเป็น
- **`encoders.rs`**: ตรวจเช็กสถานะตัวเข้ารหัสภายนอก (เช่น `qaac`, `fdkaac`, `opusenc`, `flac`, `Takc.exe`, `MACDll64` ฯลฯ) ทั้งชุดที่มากับโปรแกรมและชุดที่ผู้ใช้ใส่เอง รวมถึงแตกไฟล์ `Takc.exe` ออกมาเตรียมไว้
- **`runner.rs`**: รัน `ffmpeg` คู่กับ Encoder ภายนอกผ่าน `stdin`/`stdout` Pipe พร้อมอ่านความคืบหน้า (`progress`) และรองรับการกดยกเลิก (`stop`)
- **`cmds.rs`**: คำสั่ง Tauri Command สำหรับให้หน้าเว็บเรียกดูสถานะ Encoder และเปิดโฟลเดอร์เก็บ Encoder ของผู้ใช้

**จุดเด่นที่ชมได้เลย:** ทั้ง 5 ไฟล์ **ไม่มี `.unwrap()` และไม่มี `unsafe` เลยแม้แต่จุดเดียว!** แยก Pure Builder (`mod.rs`, `lossless.rs`) ออกจาก I/O (`runner.rs`, `encoders.rs`, `cmds.rs`) ได้สะอาดมาก

---

### 2. คะแนนภาพรวมเต็ม 10

**คะแนนเฉลี่ยชุด 7: `8.5 / 10`**

| ไฟล์ | คะแนน | จุดเด่น / จุดที่หักคะแนน |
| :--- | :---: | :--- |
| [mod.rs](file:///D:/movie-shelf/src-tauri/src/audio/encode/mod.rs) | **9.0 / 10** | สะอาดมาก ไม่มี `.unwrap()` แยก logic ชัด หักเล็กน้อยเรื่องไม่เช็ก `is_finite()` บนเลขทศนิยมจาก UI |
| [lossless.rs](file:///D:/movie-shelf/src-tauri/src/audio/encode/lossless.rs) | **9.0 / 10** | อ่านง่าย ชัดเจน ไม่มี `.unwrap()` หักเล็กน้อยเรื่องไม่ clamp ช่วงค่าพารามิเตอร์ที่รับมาจาก UI |
| [cmds.rs](file:///D:/movie-shelf/src-tauri/src/audio/encode/cmds.rs) | **8.3 / 10** | สั้นกระชับ แต่ `encoders_open_dir` เป็น sync command ที่ทำ Disk I/O + เปิดโฟลเดอร์บน Main UI Thread |
| [encoders.rs](file:///D:/movie-shelf/src-tauri/src/audio/encode/encoders.rs) | **8.2 / 10** | จัดการ race condition ตอนแตก `Takc.exe` ดี แต่ `probe_one` ปล่อยผ่าน exit code ที่ไม่ใช่ 0 ทำให้รายงาน `ok: true` ทั้งที่ไฟล์เสีย |
| [runner.rs](file:///D:/movie-shelf/src-tauri/src/audio/encode/runner.rs) | **7.8 / 10** | Pipe + Cancel โครงสร้างดี แต่เก็บ stderr ใน RAM แบบไม่จำกัดขนาด และไม่ `join()` เธรดอ่านตอนถูกกดยกเลิก |

---

### 3. ตารางสรุปด่าน 1 ถึง 7

| ด่าน | หัวข้อตรวจ | ผลลัพธ์ | สรุปสั้นๆ |
| :---: | :--- | :---: | :--- |
| **1** | ความถูกต้องของตรรกะ (Logic & Edge Cases) | **มีปัญหา** | `probe_one` ยอมรับ exit code ไม่เป็น 0 (`encoders.rs`) |
| **2** | ความปลอดภัยหน่วยความจำ & Panic Safety | **ผ่าน** | ไม่มี `.unwrap()` / `unsafe` เลยทั้ง 5 ไฟล์ (มีแค่ direct index `steps[0]/[1]` ที่ควรใส่ guard แบบ P2) |
| **3** | การจัดการ Error & ความโปร่งใส | **มีปัญหา** | `ensure_tak` กลืน error เงียบ (`let _ =`), `runner` ยังไม่ใช้ `tool_succeeded` |
| **4** | การทำงานแบบขนาน / Async / UI Thread | **มีปัญหา** | `encoders_open_dir` รัน sync บน Main UI Thread; `runner` ไม่ `join()` เธรดอ่านตอน cancel และไม่ reap อีก process ถ้า `try_wait()` พัง |
| **5** | ทรัพยากร หน่วยความจำ & ประสิทธิภาพ | **มีปัญหา** | `runner.rs` สะสม stderr ใน `String` แบบไม่จำกัดขนาด เสี่ยงกินแรมสูงถ้าไฟล์เสีย |
| **6** | ความปลอดภัย (Security & Input Validation) | **ผ่าน** | ใช้ `Command::args` slice ไม่ผ่าน shell ไม่มี Command Injection (มีแค่ P2 เรื่อง clamp ค่าตัวเลขจาก UI) |
| **7** | คุณภาพและการครอบคลุมของเทส (Test Audit) | **ตรวจไม่ได้เพราะไม่มีไฟล์** | ไฟล์เทส (`tests.rs`, `depth_tests.rs`, `loud_tests.rs`) อยู่ใน **ชุด 8** |

---

### 4. บั๊กจริงและจุดเสี่ยง (P0 และ P1)

ไม่พบ 🔴 **P0** ในชุดนี้ — พบ 🟠 **P1 จำนวน 4 จุด**:

#### 🟠 P1-1: `encoders_open_dir` ทำ Disk I/O และเปิดโฟลเดอร์บน Main UI Thread
- **ตำแหน่ง:** [cmds.rs#L22-L28](file:///D:/movie-shelf/src-tauri/src/audio/encode/cmds.rs#L22-L28)
- **สาเหตุ:** `encoders_status` ด้านบน (L5) เขียนเป็น `async fn` + `spawn_blocking` ถูกต้องแล้ว แต่ `encoders_open_dir` เขียนเป็น `fn` ธรรมดา (Synchronous Tauri Command) ซึ่งจะรัน `std::fs::create_dir_all(&user)` และ `app.opener().open_path(...)` บน Main UI Thread โดยตรง
- **ผลกระทบ:** หากโฟลเดอร์อยู่บนไดรฟ์ที่ช้า / นอนหลับอยู่ / ติดสแกน Antivirus หน้า UI จะค้างชั่วขณะจนกว่าระบบไฟล์และ Windows Explorer จะตอบกลับ
- **วิธีแก้:** เปลี่ยน `encoders_open_dir` เป็น `pub async fn` แล้วย้าย `create_dir_all` + `open_path` เข้า `tauri::async_runtime::spawn_blocking` ให้เหมือน `encoders_status`

#### 🟠 P1-2: `runner.rs` เก็บ `stderr` จาก `ffmpeg` และ Encoder ภายนอกใน RAM แบบไม่จำกัดขนาด (Unbounded Buffer)
- **ตำแหน่ง:** [runner.rs#L44-L52](file:///D:/movie-shelf/src-tauri/src/audio/encode/runner.rs#L44-L52)
- **สาเหตุ:**
  - เธรด `reader` อ่าน stderr ของ `ffmpeg` ทีละบรรทัดแล้วต่อท้าย `other.push_str(&l); other.push('\n')` ไปเรื่อยๆ ไม่มีเพดาน (L48)
  - เธรด `enc_err` เรียก `e.read_to_string(&mut s)` อ่าน stderr ของ Encoder ภายนอกทั้งหมดเข้า `String` เดียว (L52)
- **ผลกระทบ:** หากไฟล์ต้นฉบับเสีย (Corrupt stream) ทำให้ `ffmpeg` หรือ Encoder พ่น error ซ้ำๆ นับแสนบรรทัด แรมของโปรแกรมจะโตไม่หยุด (ทั้งที่ตอนจบ L83–L84 เอาไปแสดงแค่บรรทัดแรกที่ไม่ว่าง)
- **วิธีแก้:** เปลี่ยนมาเก็บเฉพาะ **60 บรรทัดล่าสุด** (เช่น ใช้ `VecDeque<String>` หรือ helper ที่จำกัดความยาวสูงสุดไม่เกิน ~16 KB) และโยนบรรทัดเก่าทิ้งทันที

#### 🟠 P1-3: ตอนถูกกดยกเลิก (`stop`) หรือ `try_wait()` พัง `runner.rs` ปล่อยเธรดอ่านค้างและอาจไม่เก็บกวาดอีก Process
- **ตำแหน่ง:** [runner.rs#L63-L71](file:///D:/movie-shelf/src-tauri/src/audio/encode/runner.rs#L63-L71)
- **สาเหตุ:**
  1. ที่ L63–L68 เมื่อ `stop()` เป็นจริง โค้ดสั่ง `kill()` + `wait()` ทั้ง `ff` และ `enc` แล้ว `return Ok(Done::Cancelled)` ทันที **โดยไม่เรียก `reader.join()` และ `enc_err.join()`** ทำให้เธรดอ่าน 2 ตัวถูกปล่อยลอย (Detached)
  2. ที่ L70–L71 ถ้า `ff.try_wait()` หรือ `enc.try_wait()` คืน `Err` แล้วเด้งออกด้วย `?` โปรแกรมจะออกทันทีโดยไม่ `kill()` + `wait()` อีก Process หนึ่งที่ยังรันค้างอยู่
- **ผลกระทบ:** อาจเหลือ Process ลูกค้างใน Task Manager หรือเธรดอ่านยังทำงานค้างอยู่หลังยกเลิกงาน
- **วิธีแก้:**
  - ตอน `Cancelled` ให้เรียก `let _ = reader.join(); let _ = enc_err.join();` หลัง `kill()` + `wait()` เสมอ
  - ถ้า `try_wait()` เกิด `Err` ให้ `kill()` + `wait()` ทั้งสอง Process และ `join()` เธรดอ่านก่อนคืนค่า `Err` (หรือทำ guard struct ให้ clean up อัตโนมัติตอน `Drop`)

#### 🟠 P1-4: `probe_one` มองข้าม Exit Code ที่ไม่ใช่ 0 ทำให้รายงาน Encoder ที่พังว่าพร้อมใช้งาน (`ok: true`)
- **ตำแหน่ง:** [encoders.rs#L120-L123](file:///D:/movie-shelf/src-tauri/src/audio/encode/encoders.rs#L120-L123) และ [encoders.rs#L158-L171](file:///D:/movie-shelf/src-tauri/src/audio/encode/encoders.rs#L158-L171)
- **สาเหตุ:** `probe_one` เช็กเฉพาะ 2 เคสคือ `0xC0000135` (ขาด DLL, L120) และคำว่า `CoreAudioToolbox` (L122) ส่วน **Exit Code อื่นๆ ที่ไม่ใช่ 0** (เช่น ไฟล์ `.exe` เสีย/ไม่สมบูรณ์, ผิดสถาปัตยกรรม 32/64-bit, โดน Antivirus บล็อกแล้วคืน error code อื่น) กลับคืน `Ok(t)` เฉยๆ แล้ว `cli_status` ก็สรุป `ok: true` (พร้อม `version: None`)
- **ผลกระทบ:** หน้าตั้งค่าจะขึ้นไฟเขียวว่า Encoder พร้อมใช้งาน ทั้งที่พอกดแปลงไฟล์จริงจะพังทันที
- **วิธีแก้:** ถ้า `!o.status.success()` ให้คืน `Err(...)` โดย Default — ยกเว้นเฉพาะ Encoder ที่รู้แน่ๆ ว่า `--help` คืน exit code ไม่ใช่ 0 (เช่น `fdkaac` บางรุ่น) ให้เช็กเงื่อนไขเฉพาะตัวนั้นพร้อมบังคับว่าข้อความ output ต้องไม่ว่างและมีลายเซ็นของโปรแกรมนั้นจริง

---

### 5. จุดปรับสไตล์และโครงสร้าง (P2)

พบ 🟡 **P2 จำนวน 5 จุด**:

1. **Direct indexing `plan.steps[0]` / `plan.steps[1]` และ typo เว้นวรรค** — [runner.rs#L25](file:///D:/movie-shelf/src-tauri/src/audio/encode/runner.rs#L25), [L31](file:///D:/movie-shelf/src-tauri/src/audio/encode/runner.rs#L31), [L88](file:///D:/movie-shelf/src-tauri/src/audio/encode/runner.rs#L88)
   - ตอนนี้ใช้ `plan.steps[0]` และ `plan.steps[1]` ตรงๆ (ปลอดภัยตราบใดที่มาจาก `build()` แต่ควร pattern match `let [step0, step1] = plan.steps.as_slice() else { return Err(...); };` เพื่อกัน panic ในอนาคต) และบรรทัด L25 มี typo `let mut ff =tool_command` (ขาดเว้นวรรคหลัง `=`)
2. **เช็ก `!a.success()` / `!b.success()` ตรงๆ แทน `tool_succeeded`** — [runner.rs#L82-L89](file:///D:/movie-shelf/src-tauri/src/audio/encode/runner.rs#L82-L89)
   - โมดูลอื่นๆ ในโปรเจกต์ใช้ `crate::app::tools::tool_succeeded(...)` เพื่อคุมมาตรฐาน Exit Code ของเครื่องมือภายนอกบน Windows ให้เหมือนกันทั้งแอป ควรเปลี่ยนมาใช้ตัวเดียวกัน
3. **`cli_status` กลืน Error ตอนแตกไฟล์ `Takc.exe` เงียบๆ** — [encoders.rs#L156](file:///D:/movie-shelf/src-tauri/src/audio/encode/encoders.rs#L156)
   - ใช้ `let _ = ensure_tak(tools, &d);` ทำให้ถ้าการแตกไฟล์ล้มเหลว (เช่น ดิสก์เต็ม หรือไฟล์ zip เสีย) จะไม่รู้สาเหตุ และไปตกเคส `"missing"` แทนที่จะรายงาน error จริงให้ผู้ใช้เห็นในช่อง `problem`
4. **ไม่เช็ก `is_finite()` บนตัวเลขทศนิยมจาก UI** — [mod.rs#L61-L67](file:///D:/movie-shelf/src-tauri/src/audio/encode/mod.rs#L61-L67), [L146](file:///D:/movie-shelf/src-tauri/src/audio/encode/mod.rs#L146), [L172-L174](file:///D:/movie-shelf/src-tauri/src/audio/encode/mod.rs#L172-L174)
   - `EncodeSpec::n`, `gain` และ `fmt_num` ไม่ได้เช็ก `v.is_finite()` — หากมี `Infinity` หลุดเข้ามา `gain` จะสร้าง filter `volume=infdB` (แม้ใน Rust `NaN` จะไม่ผ่าน `abs() > 1e-9` และ `as i64` จะ saturate ไม่ panic แต่ใส่ `is_finite()` ไว้จะปลอดภัยและอ่านชัดกว่า)
5. **ไม่จำกัดช่วง (Clamp) ค่าพารามิเตอร์ตัวเลขใน `lossless.rs`** — [lossless.rs#L16](file:///D:/movie-shelf/src-tauri/src/audio/encode/lossless.rs#L16), [L28](file:///D:/movie-shelf/src-tauri/src/audio/encode/lossless.rs#L28), [L58](file:///D:/movie-shelf/src-tauri/src/audio/encode/lossless.rs#L58), [L85](file:///D:/movie-shelf/src-tauri/src/audio/encode/lossless.rs#L85)
   - พารามิเตอร์จาก `spec.p` เช่น `level` (FLAC `0..=8`), `preset` (TAK `0..=4`), `extra` (WavPack `1..=6`), `threads`, `bitrate` ถูกส่งตรงเข้า CLI โดยไม่ clamp ให้อยู่ในช่วงที่ Encoder รองรับ

---

### 6. จุดโหว่ของเทส (Test Audit)

- **สถานะ:** **ตรวจไม่ได้เพราะไม่มีไฟล์เทสในชุดนี้** — ไฟล์เทสทั้งหมด (`tests.rs`, `depth_tests.rs`, `loud_tests.rs`) อยู่ใน **ชุด 8** ซึ่งจะตรวจและประเมินความครอบคลุมในรอบถัดไปค่ะ

---

### 7. Actionable Checklist (สำหรับส่งต่อให้แคลร์แก้)

- [ ] **P1-1 (`cmds.rs` L22-L28):** เปลี่ยน `encoders_open_dir` เป็น `async fn` + `spawn_blocking` เพื่อไม่ให้บล็อก Main UI Thread
- [ ] **P1-2 (`runner.rs` L44-L52):** จำกัดขนาด buffer ที่เก็บ stderr ของ `ff` และ `enc` (เช่น เก็บแค่ 60 บรรทัดล่าสุด หรือสูงสุด ~16 KB) แทนการสะสมใน `String` แบบไม่จำกัด
- [ ] **P1-3 (`runner.rs` L63-L71):** เรียก `reader.join()` และ `enc_err.join()` หลัง `kill()`+`wait()` ตอน `Cancelled` และรับประกันว่าถ้า `try_wait()` คืน `Err` จะ `kill()`+`wait()` อีก Process หนึ่งด้วยเสมอ
- [ ] **P1-4 (`encoders.rs` L120-L123, L158-L171):** ให้ `probe_one` คืน `Err` เมื่อ `!o.status.success()` เป็นค่าเริ่มต้น (อนุโลมเฉพาะตัวที่ `--help` คืน non-zero จริงๆ และต้องมีข้อความ output ยืนยัน)
- [ ] **P2-1 (`runner.rs` L25, L31, L88):** ใช้ `let [s0, s1] = plan.steps.as_slice() else { ... }` แทน direct index และแก้เว้นวรรค `let mut ff = tool_command`
- [ ] **P2-2 (`runner.rs` L82-L89):** เปลี่ยนมาใช้ `crate::app::tools::tool_succeeded(...)` ให้สอดคล้องกับโมดูลอื่น
- [ ] **P2-3 (`encoders.rs` L156):** ส่งต่อ error จาก `ensure_tak` ไปแสดงใน `problem` แทน `let _ =`
- [ ] **P2-4 (`mod.rs` L61-L67, L146, L172-L174):** เพิ่ม `is_finite()` guard ใน `EncodeSpec::n`, `gain`, และ `fmt_num`
- [ ] **P2-5 (`lossless.rs` L16, L28, L58, L85):** Clamp ค่าพารามิเตอร์ตัวเลข (`level`, `preset`, `extra`, `threads`, `bitrate`) ให้อยู่ในช่วงที่แต่ละ Encoder รองรับ

**คำสั่งตรวจรับงาน (ต้องผ่าน 0 warnings / 0 errors):**
```powershell
cargo fmt --check
cargo clippy --all-targets --all-features -- -D warnings
cargo test --all-features
cargo audit
```

---

### 8. มุมมองที่อาจตกหล่น & ไอเดียต่อยอด (Blind Spots & Nice-to-Have)

1. **รวมข้อความ Error ภาษาไทยให้เป็นมาตรฐานเดียวกันด้วย `explain_fail`:** ตอนนี้ `runner.rs` (L83) หยิบแค่บรรทัดแรกที่ไม่ว่างของ `ffmpeg` stderr มาแสดงตรงๆ ซึ่งมักเป็นข้อความภาษาอังกฤษเทคนิคยาวๆ (เช่น version banner หรือ log) ต่างจากโมดูลอื่นอย่าง `extract/one.rs` หรือ `ape.rs` ที่ใช้ `crate::app::tools::explain_fail(...)` แปลเป็นประโยคภาษาไทยเข้าใจง่าย ถ้าเปลี่ยน `runner.rs` มาใช้ `explain_fail` ด้วย ประสบการณ์ใช้งานจะเนียนเป็นเนื้อเดียวกันทั้งแอปเลยค่ะ
2. **เช็กสถานะ Encoder แบบขนาน (Parallel Probe) ในหน้าตั้งค่า:** `encoders::status` ตอนนี้รัน `probe_one` ทีละตัวแบบเรียงคิว (สูงสุด ~19 subprocess ถ้ามีครบทั้ง bundled + user + `MACDll64`) ทำให้เวลาเปิดหน้าตั้งค่าครั้งแรกตอนเครื่องเพิ่งบูตอาจหน่วง 1–2 วินาที ถ้าใช้ `std::thread::scope` ยิงเช็กพร้อมกันจะเร็วขึ้นเกือบ 5–10 เท่าเลยค่ะ
3. **โน้ตเล็กๆ เรื่อง `quote()` สำหรับปุ่ม Copy Command (`mod.rs` L344):** ฟังก์ชัน `quote()` เอาไว้แสดงคำสั่งให้ผู้ใช้ก๊อปไปวางใน Terminal (ไม่ได้เอาไปรันจริง เพราะตอนรันใช้ `Command::args` slice ปลอดภัยอยู่แล้ว) แต่ใน `cmd.exe` ของ Windows เครื่องหมาย `\"` ไม่ได้ถือเป็น escape quote เสมอไปในทุกบริบท ถ้าอยากให้ผู้ใช้ก๊อปไปวางใน PowerShell หรือ CMD แล้วรันได้เป๊ะทุกชื่อไฟล์ อาจระบุใน UI หรือแยก format สำหรับ PowerShell (`'...'`) เพิ่มเติมในอนาคตได้ค่ะ

---

## ชุด 8 (Encode 2/2 — ปิดจ๊อบ `audio/`): Bit Depth, EBU R128 Loudnorm & Test Suite

**ไฟล์ที่ตรวจในชุดนี้ (5 ไฟล์):**
1. [depth.rs](file:///D:/movie-shelf/src-tauri/src/audio/encode/depth.rs) (80 บรรทัด)
2. [depth_tests.rs](file:///D:/movie-shelf/src-tauri/src/audio/encode/depth_tests.rs) (65 บรรทัด)
3. [loud.rs](file:///D:/movie-shelf/src-tauri/src/audio/encode/loud.rs) (96 บรรทัด)
4. [loud_tests.rs](file:///D:/movie-shelf/src-tauri/src/audio/encode/loud_tests.rs) (77 บรรทัด)
5. [tests.rs](file:///D:/movie-shelf/src-tauri/src/audio/encode/tests.rs) (272 บรรทัด)

---

### 1. สรุปบริบทโค้ด

ชุดนี้คือส่วนตัดสินใจด้านคุณภาพเสียงขั้นสูงและชุดทดสอบทั้งหมดของระบบแปลงเสียง:
- **`depth.rs`** (+ **`depth_tests.rs`**): กติกาการเลือกความลึกบิต (Bit Depth: 16 / 24 / 32 บิต) และ Dither (การเติมสัญญาณรบกวนละเอียดเพื่อลดความหยาบตอนลดบิต) สำหรับงาน Lossless เช่น ถ้าต้นทาง 16 บิตและไม่ได้แต่งเสียงก็ส่ง 16 บิตตรงๆ แต่ถ้ามีการปรับ Gain / Speed / Loudnorm จะขยับเป็น 24 บิตเพื่อไม่ให้ปัดเศษทิ้ง และถ้าต้นทาง 32 บิต integer กับ FLAC/WavPack ก็ส่ง 32 บิตเต็มๆ
- **`loud.rs`** (+ **`loud_tests.rs`**): ระบบปรับความดังมาตรฐาน EBU R128 (`-23 LUFS`, `-1 dBTP`) แบบวัดสองรอบ (Two-pass Linear Loudnorm) — รอบแรกให้ `ffmpeg` วัดค่าทั้งแทร็กเป็น JSON แล้วรอบสองส่งค่าที่วัดได้กลับไปปรับแบบเส้นตรง (Linear) เพื่อรักษาช่วงดัง-ค่อย (Dynamic Range / LRA) ของหนังไว้ไม่ให้โดนบีบ
- **`tests.rs`**: ชุดทดสอบใหญ่ของ `audio/encode/` ครบทั้ง Unit Test การสร้างคำสั่งทุก Codec, Version Registry, การแตกไฟล์ `Takc.exe` และ Integration Test ที่รันแปลงไฟล์จริงถึง 12 รูปแบบ พร้อมตรวจความยาวเสียง ตรวจความถี่เสียง (Pitch) และทดสอบการกดหยุดกลางคัน

**จุดเด่นที่ชมได้เลย:** โค้ดผลิตจริง (`depth.rs`, `loud.rs`) **ไม่มี `.unwrap()` และไม่มี `unsafe` เลย** เขียนอ่านง่ายมาก และชุดเทสออกแบบได้ยอดเยี่ยมถึงขั้นวัดความถี่ 1,000 Hz จริงหลังปรับความเร็ว PAL 25→23.976 fps และวัด LRA สองรอบด้วย `ffmpeg` จริง!

---

### 2. คะแนนภาพรวมเต็ม 10

**คะแนนเฉลี่ยชุด 8: `9.1 / 10`**

| ไฟล์ | คะแนน | จุดเด่น / จุดที่หักคะแนน |
| :--- | :---: | :--- |
| [depth_tests.rs](file:///D:/movie-shelf/src-tauri/src/audio/encode/depth_tests.rs) | **9.5 / 10** | กระชับ ชัด ครอบคลุมทุกกติกา bit depth ไม่ใช้ `.unwrap()` |
| [depth.rs](file:///D:/movie-shelf/src-tauri/src/audio/encode/depth.rs) | **9.3 / 10** | Pure logic สะอาดมาก หักเล็กน้อยเรื่องข้อความ `note()` ที่ยังบอกว่า "ครบทุกบิต" เมื่อต้นทาง 32 บิตถูกแต่งเสียง |
| [loud.rs](file:///D:/movie-shelf/src-tauri/src/audio/encode/loud.rs) | **9.0 / 10** | Parse JSON ปลอดภัย ไม่ panic; หักเล็กน้อยเรื่อง hardcode `-23`/`-1` ใน `filter()` และยังไม่ได้ใช้ `tool_succeeded` |
| [tests.rs](file:///D:/movie-shelf/src-tauri/src/audio/encode/tests.rs) | **8.9 / 10** | ครอบคลุมมากทั้ง Unit และ Real encode; หักเรื่อง hardcode เลขเวอร์ชันของเครื่องมือใน `tools/` และยังไม่กัน temp dir ค้างตอนเทสพัง |
| [loud_tests.rs](file:///D:/movie-shelf/src-tauri/src/audio/encode/loud_tests.rs) | **8.8 / 10** | มีเทสสองรอบจริงกับ `ffmpeg` เจ๋งมาก; หักเรื่อง temp dir ค้างตอนพัง และ `which_ffmpeg()` หา `ffmpeg` ใน PATH บน Windows ขาด `.exe` |

---

### 3. ตารางสรุปด่าน 1 ถึง 7

| ด่าน | หัวข้อตรวจ | ผลลัพธ์ | สรุปสั้นๆ |
| :---: | :--- | :---: | :--- |
| **1** | ความถูกต้องของตรรกะ (Logic & Edge Cases) | **ผ่าน** | มีแค่จุดเล็ก P2 ในข้อความ `depth::note` เมื่อ 32-bit + altered และค่าคงที่ใน `loud::filter` |
| **2** | ความปลอดภัยหน่วยความจำ & Panic Safety | **ผ่าน** | ไม่มี `.unwrap()` / `unsafe` ในโค้ดจริง; การ slice JSON ใน `loud::parse` อยู่บน ASCII boundary (`{`, `}`) ปลอดภัย |
| **3** | การจัดการ Error & ความโปร่งใส | **ผ่าน** | `loud::measure` จัดการ cancel/error ครบ (มีแค่ P2 เรื่องใช้ `tool_succeeded` / `explain_fail`) |
| **4** | การทำงานแบบขนาน / Async / UI Thread | **ไม่เกี่ยว** | เป็น Pure logic + blocking helper ที่เรียกจาก worker thread |
| **5** | ทรัพยากร หน่วยความจำ & ประสิทธิภาพ | **ผ่าน** | ไม่มีการจองแรมเกินจำเป็น (มีแค่ P2 เรื่อง cleanup temp dir ในไฟล์เทสเมื่อเทสพัง) |
| **6** | ความปลอดภัย (Security & Input Validation) | **ผ่าน** | ส่ง arguments ผ่าน slice ไม่ผ่าน shell; `loud::parse` เช็ก `is_finite()` ทุกค่าที่อ่านจาก JSON |
| **7** | คุณภาพและการครอบคลุมของเทส (Test Audit) | **ผ่าน (มีข้อเสนอเพิ่ม)** | ครอบคลุมสูงมากทั้ง unit + real encode; มีช่องว่างเล็กน้อยเรื่อง test `probe_one` non-zero exit และ `runner` `Done::Failed` |

---

### 4. บั๊กจริงและจุดเสี่ยง (P0 และ P1)

- **ไม่พบ 🔴 P0 และไม่พบ 🟠 P1 ในชุดนี้ค่ะ** 🎉 (โค้ดจริงทั้ง `depth.rs` และ `loud.rs` แข็งแรงมาก)

---

### 5. จุดปรับสไตล์และโครงสร้าง (P2)

พบ 🟡 **P2 จำนวน 6 จุด**:

1. **`depth::note` ยังบอกว่า "ครบทุกบิต" เมื่อต้นทาง 32 บิตถูกแต่งเสียง (`altered == true`)** — [depth.rs#L64-L66](file:///D:/movie-shelf/src-tauri/src/audio/encode/depth.rs#L64-L66)
   - ตอนนี้ถ้า `d.pipe == 32` จะคืน `"ต้นทาง 32 บิต ส่งเสียงดิบ 32 บิต ครบทุกบิต"` ทันทีโดยไม่เช็ก `d.altered` — ถ้าผู้ใช้ปรับ Gain / Speed / Loudnorm กับไฟล์ 32 บิต เสียงถูกแต่งไปแล้ว (ไม่ใช่ของเดิมทุกบิต) ควรเปลี่ยนข้อความเป็นแนว `"ต้นทาง 32 บิต ส่งเสียงดิบ 32 บิต"` (ตัดคำว่า "ครบทุกบิต" ออกเมื่อ `d.altered` เป็นจริง) ให้ตรงกติกาเดียวกับฝั่ง 16 บิต
2. **`loud::filter` เขียนค่า `-23` และ `-1` แบบ Hardcode แทนที่จะใช้ `TARGET_I` / `TARGET_TP`** — [loud.rs#L33](file:///D:/movie-shelf/src-tauri/src/audio/encode/loud.rs#L33), [L37](file:///D:/movie-shelf/src-tauri/src/audio/encode/loud.rs#L37)
   - `measure_args` (L61) ใช้ `TARGET_I` และ `TARGET_TP` แล้ว แต่ `filter` ยังเขียนเลข `-23` กับ `-1` ตรงๆ ถ้าอนาคตเปลี่ยนเป้าหมายความดังในค่าคงที่ รอบวัดกับรอบแปลงจะไม่ตรงกัน
3. **`loud::measure` เช็ก `st.success()` ตรงๆ แทน `tool_succeeded`** — [loud.rs#L84-L85](file:///D:/movie-shelf/src-tauri/src/audio/encode/loud.rs#L84-L85)
   - ควรใช้ `crate::app::tools::tool_succeeded(...)` และ `explain_fail(...)` ให้เป็นมาตรฐานเดียวกับโมดูลอื่นในแอป
4. **เทส `versions_and_registry` ล็อกเลขเวอร์ชันของเครื่องมือใน `tools/` แบบตายตัว** — [tests.rs#L143-L149](file:///D:/movie-shelf/src-tauri/src/audio/encode/tests.rs#L143-L149)
   - มีการ `assert_eq!` เลขเวอร์ชันตรงๆ (`flac 1.5.0`, `lame 4.0`, `libopus 1.6.1`, `Takc 2.3.3`) ซึ่งทุกครั้งที่อัปเกรดเครื่องมือใน `src-tauri/tools/` เทสนี้จะพังทันทีทั้งที่โค้ดไม่ได้เสีย ควรเช็กแค่ `ok == true` และ `version.is_some()` (เพราะตัว parser `version_of` ถูกเทสแยกไว้แล้วที่ L130–L137, L148)
5. **เทสที่สร้างโฟลเดอร์ชั่วคราวไม่ลบโฟลเดอร์หาก `assert!` พังกลางทาง** — [tests.rs#L139-L158](file:///D:/movie-shelf/src-tauri/src/audio/encode/tests.rs#L139-L158), [L165-L255](file:///D:/movie-shelf/src-tauri/src/audio/encode/tests.rs#L165-L255), [loud_tests.rs#L46-L67](file:///D:/movie-shelf/src-tauri/src/audio/encode/loud_tests.rs#L46-L67)
   - ทั้ง `versions_and_registry`, `real_encodes` (สร้างไฟล์เสียง 60 วิ มากกว่า 12 ไฟล์) และ `two_pass_hits_target_on_real_audio` สั่ง `remove_dir_all` แค่ตอนจบฟังก์ชัน ถ้าเทสล้มกลางทางจะทิ้งไฟล์ขยะไว้ใน `%TEMP%` (และที่ [tests.rs#L216](file:///D:/movie-shelf/src-tauri/src/audio/encode/tests.rs#L216) ใช้ `let _ = run_tool(...)` กลืนผลตอนสร้าง `tone1k.wav`) ควรใช้ struct guard ที่ลบโฟลเดอร์ใน `Drop`
6. **`which_ffmpeg()` ใน `loud_tests.rs` ขาด `.exe` ตอนค้นหาจาก `PATH` บน Windows** — [loud_tests.rs#L76](file:///D:/movie-shelf/src-tauri/src/audio/encode/loud_tests.rs#L76)
   - บรรทัด L74 เช็ก `if cfg!(windows) { "ffmpeg.exe" } else { "ffmpeg" }` ถูกต้องแล้ว แต่บรรทัด L76 ใช้ `d.join("ffmpeg")` ตรงๆ ทำให้ถ้าไม่มีไฟล์ใน `tools/` จะหา `ffmpeg.exe` ใน `PATH` บน Windows ไม่เจอ

---

### 6. จุดโหว่ของเทส (Test Audit — ครอบคลุมทั้ง `audio/encode/`)

โดยรวมชุดเทสของ `audio/encode/` **แข็งแรงมากที่สุดชุดหนึ่งในโปรเจกต์** ทั้ง unit test ระดับ CLI args และ integration test ระดับตรวจคลื่นเสียงจริง แต่ยังมีช่องว่างเล็กน้อยที่ควรเติมให้ครบคู่กับการแก้ชุด 7:
1. **ยังไม่มีเทส `encoders::probe_one` กรณี Exit Code ไม่ใช่ 0 (ที่ไม่ใช่ `0xC0000135`)** — ตอนนี้ `versions_and_registry` เทสแค่เคสขาด `libFLAC.dll` ทำให้บั๊ก **P1-4** ในชุด 7 หลุดรอดมาได้ ควรเพิ่มเทสจำลองไฟล์ `.exe` ที่คืน exit code 1 แล้วตรวจว่า `ok == false`
2. **ยังไม่มีเทส `runner::run` กรณีล้มเหลว (`Done::Failed`)** — ตอนนี้เทสครบ `Done::Ok` และ `Done::Cancelled` แล้ว แต่ยังไม่ได้เทสเคสไฟล์อินพุตเสียหรือ Encoder พังกลางคัน เพื่อยืนยันว่าไม่ค้างและคืนข้อความ error ที่อ่านรู้เรื่อง
3. **ยังไม่มีเทส `depth::note` เคสต้นทาง 32 บิต + แต่งเสียง (`altered = true`)** — ควรเติมคู่กับการแก้ P2-1
4. **ยังไม่มีเทสค่าขอบตัวเลขใน `mod.rs` / `lossless.rs`** — เช่น `gain: f64::INFINITY` หรือ `level: 99` หลังเพิ่ม clamp/guard จากชุด 7

---

### 7. Actionable Checklist (สำหรับส่งต่อให้แคลร์แก้)

- [ ] **P2-1 (`depth.rs` L64-L66):** เช็ก `d.altered` ใน `depth::note` เมื่อ `d.pipe == 32` ไม่ให้แสดงคำว่า "ครบทุกบิต" หากมีการแต่งเสียง
- [ ] **P2-2 (`loud.rs` L33, L37):** ใช้ `TARGET_I` และ `TARGET_TP` ใน `loud::filter` แทนการเขียน `-23` / `-1` ตรงๆ
- [ ] **P2-3 (`loud.rs` L84-L85):** เปลี่ยนมาใช้ `tool_succeeded` และ `explain_fail` ให้เป็นมาตรฐานเดียวกับทั้งแอป
- [ ] **P2-4 (`tests.rs` L143-L149):** เปลี่ยนจาก `assert_eq!` เลขเวอร์ชันตายตัวของเครื่องมือใน `tools/` มาเป็นเช็ก `ok == true` และ `version.is_some()`
- [ ] **P2-5 (`tests.rs` L139-L255, `loud_tests.rs` L46-L67):** ใช้ RAII `TempDir` guard ลบโฟลเดอร์ชั่วคราวตอน `Drop` และเช็กผล `run_tool` ที่ `tests.rs` L216
- [ ] **P2-6 (`loud_tests.rs` L76):** ใช้ชื่อไฟล์ตาม `cfg!(windows)` (`ffmpeg.exe` / `ffmpeg`) ตอนหาใน `PATH`
- [ ] **Test Audit:** เพิ่มเทส `probe_one` (non-zero exit), `runner::run` (`Done::Failed`), `depth::note` (32-bit altered)

**คำสั่งตรวจรับงาน (ต้องผ่าน 0 warnings / 0 errors):**
```powershell
cargo fmt --check
cargo clippy --all-targets --all-features -- -D warnings
cargo test --all-features
cargo audit
```

---

### 8. มุมมองที่อาจตกหล่น & ไอเดียต่อยอด (Blind Spots & Nice-to-Have)

1. **ความเร็วรอบวัด Loudnorm (Two-Pass Overhead):** ใน `loud.rs` รอบวัดความดังต้องถอดรหัสเสียงทั้งเรื่อง 1 รอบเต็มๆ ก่อนเริ่มแปลงจริง (ถ้าเป็นหนัง 2 ชม. ที่มี `rubberband` เปลี่ยนความเร็วด้วย จะรัน `rubberband` ซ้ำ 2 รอบ!) ในอนาคตถ้าอยากให้เร็วขึ้นและผู้ใช้กดหยุดแล้วทำต่อได้ อาจแคช `LoudMeasured` ผูกกับ `(path, stream, pre_filters_hash)` ไว้ในหน่วยความจำระหว่างเปิดแอป เผื่อผู้ใช้เปลี่ยนแค่ Codec/Bitrate (โดยไม่ได้เปลี่ยน Gain/Speed) จะได้ไม่ต้องวัดความดังรอบแรกซ้ำค่ะ
2. **แจ้งผู้ใช้ตอน Loudnorm ตกไปโหมด Dynamic อัตโนมัติ:** คอมเมนต์หัวไฟล์ `loud.rs` L4 อธิบายไว้ดีมากว่าถ้าเสียงต้องยกขึ้นจนยอดเกิน `-1 dBTP` ตัว `ffmpeg` จะสลับจาก Linear เป็น Dynamic เอง — ตอนนี้ `LoudMeasured` เก็บแค่ค่า `input_*` กับ `target_offset` แต่ใน JSON ของ `ffmpeg` มีช่อง `"normalization_type": "linear" | "dynamic"` ส่งมาด้วย ถ้าดึงฟิลด์นี้มาด้วย (หรือคำนวณจาก `input_tp + (TARGET_I - input_i) > TARGET_TP`) จะแจ้งเตือนผู้ใช้บนการ์ดได้แม่นยำขึ้นตั้งแต่หลังวัดรอบแรกเลยว่า "แทร็กนี้จะถูกปรับแบบ Dynamic นะ" ค่ะ

