# รายงานการตรวจโค้ด Rust — โมดูล `media/check/`

> BUGS ข้อ 601.8 (docs/bugs/BUGS-600-699.md) · ✅ แคลร์ประเมินครบ 18 ข้อแล้ว 15 ธ.ค. 2569 ด้วยการอ่านโค้ด
> ✅ **แก้ครบ 15 ข้อกับที่เจอเพิ่ม 15 ธ.ค. 2569 เครื่องบ้าน (BUGS ข้อ 606)** play_at ทำนอกเธรดหน้าจอ · Cluster คิด CRC ทีละก้อน 1 MB (cluster_crc) · กดหยุดรอบสองได้ (run_stoppable exact_pass_with) · จุดเสียเรียงตามเวลา (sort_spans) · อ่านหัวไฟล์ที่ตำแหน่งจริง (segment_at ใช้ทั้ง structure กับ mkvcheck) · คลังหนัง lock_peek · SeekHead Cues กันล้น · ถอด unwrap กับป้าย allow สองไฟล์ · ค่าตั้ง lock_or_recover คูณไม่ล้น · สวิตช์เป็น Opts ส่งเข้าฟังก์ชัน · riff flv เช็กอ่านครบ · ffmpeg อ่านด้วย each_line · เทสไม่กลืนข้อผิดพลาด Drop guard เทสค้นซอร์สเปลี่ยนเป็นผลจริง
> เทสใหม่ 8 ข้อ (long_ebml_header_is_read_at_its_real_end big_cluster_crc_streams_in_chunks offsets_near_u64_max_count_as_wrong_not_panic check_reports_progress_to_100 exact_pass_stops_at_once spans_sorted_by_time_tail_last seek_args_do_not_overflow structure_edge_cases) · ทำโค้ดพังแล้วแดงครบ 7 ข้อ · เทส media 123/123
> ✅ ไอเดีย ② ⑤ ทำแล้ว (ความคืบหน้าตรวจ CRC 75–88% · จำโปรแกรมเล่นต่อนามสกุล ล้างเมื่อบันทึกค่าตั้ง)

## ผลประเมินของแคลร์ 15 ธ.ค. 2569

ควรแก้ 15 · ไม่แก้ 3 · เจอเพิ่มเอง 1 · ไฟล์อยู่ `src-tauri/src/media/check/`

| ข้อ | เรื่อง | พี่กันเจอได้จริงไหม | ตัดสิน |
|---|---|---|---|
| ชุด 1 P1-2 | กดเปิดเล่นที่นาที หน้าต่างค้างระหว่างหาโปรแกรมเล่น | **เจอได้** เมื่อไม่ได้ตั้งโปรแกรมเล่นไว้ · วัดแค่ขั้นเดินโฟลเดอร์บนเครื่อง รพ. 0.2 วินาที ไดรฟ์หลับนานกว่านี้ | แก้ ย้ายไปทำเบื้องหลัง ปุ่มเปิดเล่นบนชั้นวางทำแล้ว |
| ชุด 1 P1-4 | อ่าน Cluster ทั้งก้อนเข้าแรม เพดาน 2 GB | **เจอได้** เมื่อไฟล์มีหรือเสียจนบอกว่า Cluster ใหญ่มาก เครื่องแรม 8 GB ค้างได้ · ไฟล์ปกติ Cluster ไม่กี่ MB | แก้ อ่านทีละส่วนคิด CRC ไปเรื่อย ๆ |
| ชุด 1 P2-3 | กดหยุดตรวจแล้วต้องรอ ffprobe จบช่วง | **เจอได้** รอได้ถึง 10 นาทีต่อช่วง | แก้ |
| ชุด 1 P2-4 | จุดเสียเรียงไม่ตามเวลา | **เจอได้** เมื่อเสียทั้งแบบถอดไม่ผ่านและ CRC ไม่ตรง · หน้าจอใช้จุดแรกเป็นที่เปิดเล่นและที่แสดงบนชั้นวาง จึงพาไปผิดจุดแรก | แก้ เรียงตามเวลา ช่วงขาดท้ายอยู่ท้ายสุด |
| ชุด 1 P2-2 กับ ชุด 2 P2-1 | อ่านหัวไฟล์แค่ 256 ไบต์ | ยากมาก หัวไฟล์ปกติราว 40 ไบต์ · แต่ถ้าเจอ ไฟล์ดีถูกบอกว่าเสีย | แก้ทั้งสองที่ อ่านที่ตำแหน่งจริง |
| ชุด 1 P1-1 | lock().unwrap() ของคลังหนัง | ไม่ | แก้ **แต่ใช้ lock_peek ไม่ใช่ lock_or_recover ที่รายงานเสนอ** (lock.rs ห้ามใช้กับคลังหนัง) |
| ชุด 1 P1-3 | บวกเลขล้นใน mkvcheck | 4 ใน 6 จุดเกิดไม่ได้ ขนาดแบบ MKV ใหญ่สุด 2^56 ลบ 2 · อีก 2 จุดคือตำแหน่งใน SeekHead กับ Cues เป็นเลข 64 บิตเต็ม ล้นได้ แต่รุ่นที่ใช้จริงไม่ล้ม โหมดพัฒนาล้ม | แก้ 2 จุดที่เกิดได้ |
| ชุด 1 P1-5 | unwrap ของ stderr | ไม่ ตั้งท่อไว้ก่อนแล้ว | แก้ แล้วถอดป้ายของไฟล์ |
| ชุด 1 P2-1 | อ่านค่าตั้งด้วย lock() ธรรมดา กับคูณ 1000 | ไม่ | แก้ |
| ชุด 1 P2-5 | สวิตช์ตรวจเป็นตัวแปรรวม | ไม่ | แก้ ส่งค่าเข้าฟังก์ชันตรง ๆ โค้ดชัดขึ้น |
| ชุด 2 P1-2 | riff flv ไม่เช็กว่าอ่านได้ครบ | ยากมาก ไฟล์ต้องหดระหว่างตรวจพอดี | แก้ ให้เหมือนตัวอ่าน MP4 · จุดบวกเลขที่รายงานบอก (L156) เกิดไม่ได้ ไม่แตะ |
| ชุด 1 P2-6 · ชุด 2 P2-3 P2-4 | เทสกลืนข้อผิดพลาด ไม่เก็บกวาด ขาดเคสขอบ | เป็นเรื่องเทส | แก้ · เทสที่ค้นข้อความในซอร์สเปลี่ยนเฉพาะที่ตรวจผลจริงได้ |
| ชุด 2 P1-1 | บวกเลขล้นใน ebml | **เกิดไม่ได้ทั้งสองจุด** เหตุผลเดียวกับเพดาน 2^56 | ไม่แก้ |
| ชุด 1 P1-6 | เก็บจุดเสียไม่จำกัด | ไม่ จุดละ 16 ไบต์ เสียล้านจุดใช้ 16 MB | ไม่แก้ ใส่ตัวกรองแล้วโค้ดรกขึ้น |
| ชุด 2 P2-2 | เปิดไฟล์ซ้ำสองรอบ | ไม่ | ไม่แก้ แยกกันเปิดอ่านง่ายกว่า |

**แคลร์เจอเพิ่ม** รอบแรกของตรวจละเอียด (`scan.rs` rough_pass) อ่านข้อความ ffmpeg ด้วย lines().map_while(Result::ok) เจอตัวอักษรเพี้ยนแล้วหยุดอ่าน เวลาที่ถอดถึงจะค้าง ไฟล์อาจถูกบอกว่าขาดท้ายทั้งที่ไม่ขาด · ยังไม่ได้พิสูจน์กับไฟล์จริง · ใช้ each_line ที่เขียนใหม่ในข้อ 601.9.1 แก้ได้

### มุมมองที่ตกหล่นกับไอเดีย (หัวข้อ 8) ประเมิน 15 ธ.ค. 2569 · BUGS ข้อ 601.9.2

| ข้อ | เจมเสนอ | ตัดสิน | เหตุผล |
|---|---|---|---|
| ชุด 1 ข้อ 1 | จำโปรแกรมเล่นที่หาเจอ ไม่ต้องหาทุกครั้ง | ✅ **ทำแล้ว 15 ธ.ค. 2569** พี่กันเคาะ | แคลร์เสนอเก็บไว้ก่อนเพราะยังไม่รู้ว่าช้าจริงไหม พี่กันให้ทำ (BUGS ข้อ 601.9.2 ⑤) · ต้องเช็กว่าไฟล์โปรแกรมยังอยู่ก่อนใช้ทุกครั้ง วัดเวลาก่อนกับหลังแก้จดไว้ |
| ชุด 1 ข้อ 2 | แถบความคืบหน้าค้างที่ 90% | ✅ **ทำแล้ว 15 ธ.ค. 2569** | จริง mkvcheck อ่านหนังทั้งไฟล์อีกรอบโดยไม่ส่งความคืบหน้า ไฟล์ 40 GB บนฮาร์ดดิสก์ 150 MB ต่อวินาที ค้างราว 4 นาทีครึ่ง (คำนวณ) ดูเหมือนโปรแกรมแฮงก์ |
| ชุด 2 ข้อ 1 | รวมตัวอ่าน EBML สามชุดเป็นไฟล์เดียว | ✅ **ทำแล้ว 15 ธ.ค. 2569** media/ebml.rs (BUGS ข้อ 612) เทสเดิมผ่านครบ | mkvtree.rs mkvcheck.rs structure.rs อ่านรหัส ขนาด และเลขแบบเดียวกันคนละชุด · ทำหลังแก้ 15 ข้อนี้ผ่านแล้ว จะได้มีเทสคุมก่อนย้าย |
| ชุด 2 ข้อ 2 | ชมว่าตรวจ fMP4 ถูกแล้ว | ไม่มีอะไรให้ทำ | – |

> รายงานสะสมผลการตรวจโค้ดในโฟลเดอร์ `src-tauri/src/media/check/` (7 ไฟล์ · แบ่งเป็นชุดที่ 5 และชุดที่ 6 ของกลุ่ม `media/`)

### เกณฑ์ระดับความรุนแรงของ Bug (Severity)
| ระดับ | ความหมาย | แนวทางจัดการ |
| :---: | :--- | :--- |
| 🔴 **P0 (วิกฤต)** | ข้อมูลหายหรือเสียจริง / โปรแกรมแครชทันทีจากอินพุตหรือการใช้งานปกติ / ช่องโหว่ความปลอดภัยจริง | **ต้องแก้ทันที** ห้ามปล่อยผ่าน |
| 🟠 **P1 (สูง)** | ผลลัพธ์ผิดในเคสที่เจอได้จริง / โปรแกรมค้าง / ช้าหรือกินแรมจนใช้งานไม่ได้ / `.unwrap()` ในโค้ดหลักที่พึ่งเงื่อนไขยาก | **ควรแก้ก่อนปล่อยเวอร์ชัน** |
| 🟡 **P2 (ปานกลาง/ต่ำ)** | สไตล์ / ความอ่านง่าย / ประสิทธิภาพเล็กน้อย / `.unwrap()` ในไฟล์เทส / เคสขอบที่เกิดยาก | **ปรับปรุงเมื่อสะดวก** |
| ⚪ **สงสัย** | ยังไม่เห็นโค้ดปลายทางที่ถูกเรียก ต้องตรวจไฟล์อื่นเพิ่มเพื่อยืนยัน | **ตรวจเพิ่มก่อนตัดสินใจแก้** |

### สรุปภาพรวมทั้งหมด (ครบ 100%: 2 ชุด / 7 ไฟล์ใน `media/check/`)
| ชุด | ไฟล์ที่ตรวจ | คะแนน | 🔴 P0 | 🟠 P1 | 🟡 P2 | ⚪ สงสัย |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: |
| **1 (ชุด 5)** | `mod.rs`, `mkvcheck.rs`, `mkvcheck_tests.rs`, `scan.rs` | **8.2 / 10** | 0 | 6 | 6 | 0 |
| **2 (ชุด 6)** | `structure.rs`, `tests.rs`, `audit_tests.rs` | **8.7 / 10** | 0 | 2 | 4 | 0 |
| **รวม** | **ครบทั้ง 4 ไฟล์หลัก + 3 ไฟล์เทส (7 / 7 ไฟล์)** | **8.45 / 10** | **0** | **8** | **10** | **0** |

---

## ชุดที่ 1 (ชุด 5): `mod.rs`, `mkvcheck.rs`, `mkvcheck_tests.rs`, `scan.rs`

- **วันที่ตรวจ:** 15 ธันวาคม 2026
- **สรุปความรุนแรงที่พบ:** 🔴 P0: **0** | 🟠 P1: **6** | 🟡 P2: **6** | ⚪ สงสัย: **0**
- **ขอบเขตไฟล์ที่ตรวจ (4 ไฟล์):**
  1. [mod.rs](file:///D:/movie-shelf/src-tauri/src/media/check/mod.rs) (`src-tauri/src/media/check/mod.rs` — 399 บรรทัด)
  2. [mkvcheck.rs](file:///D:/movie-shelf/src-tauri/src/media/check/mkvcheck.rs) (`src-tauri/src/media/check/mkvcheck.rs` — 175 บรรทัด)
  3. [mkvcheck_tests.rs](file:///D:/movie-shelf/src-tauri/src/media/check/mkvcheck_tests.rs) (`src-tauri/src/media/check/mkvcheck_tests.rs` — 110 บรรทัด)
  4. [scan.rs](file:///D:/movie-shelf/src-tauri/src/media/check/scan.rs) (`src-tauri/src/media/check/scan.rs` — 393 บรรทัด)
  - *หมายเหตุ:* `structure.rs`, `tests.rs`, `audit_tests.rs` อยู่ในชุด 6

---

### 1. สรุปบริบทโค้ด

กลุ่มนี้เป็นระบบ **ตรวจความสมบูรณ์ไฟล์หนัง (ตรวจแบบเร็ว / ตรวจละเอียด)** และ **เปิดเล่นตรงนาทีที่เสีย**:
- `mod.rs` คุมคิวตรวจเป็นชุด (`check_start`, `run_batch` เขียนคลังแบบ batch ทุก 2 วินาที, ใช้ `Running` Drop Guard กันค้าง, มี `keep_deep_bad` กันตรวจเร็วทับผลเสียหาย), รวมจุดเสียเป็นช่วง (`merge_hits`), และเปิดเล่นตรงนาที (`seek_args`, `auto_player`, `player_for`, `play_at`)
- `mkvcheck.rs` ตรวจโครงสร้าง MKV แบบ `mkvalidator` ด้วย Rust ล้วน (ตรวจ CRC-32 ของแต่ละชั้นรวม Cluster, ตรวจ SeekHead และ Cues ว่าชี้ตรงหัวชั้นจริง)
- `mkvcheck_tests.rs` ชุดเทสประกอบไฟล์ MKV จำลองทีละไบต์เพื่อทดสอบ `mkvcheck.rs` โดยไม่ต้องใช้ `ffmpeg`
- `scan.rs` ตรรกะตรวจแบบเร็ว (`quick`: โครงไฟล์ + SHA-256) และตรวจละเอียด (`deep`: รอบแรก `ffmpeg -err_detect crccheck+bitstream` 4 เธรด → รอบสอง `ffprobe -show_log` หาเวลาแม่น → `mkvcheck` ตรวจ CRC Cluster → SHA-256)

---

### 2. คะแนนภาพรวม: **8.2 / 10**

| ไฟล์ | คะแนน | จุดเด่น / เหตุผลหลัก |
| :--- | :---: | :--- |
| `mkvcheck_tests.rs` | **8.8 / 10** | สร้างไฟล์ MKV จำลองทีละไบต์ได้เจ๋งมาก ครอบคลุมทุกเคสหลักโดยไม่พึ่ง `ffmpeg` |
| `mod.rs` | **8.3 / 10** | ออกแบบ batch save, `Running` guard, `keep_deep_bad`, และ whitelist นามสกุล `PLAYABLE` ดีมาก มีแค่ `.lock().unwrap()` 1 จุดกับ `play_at` ที่เป็น sync |
| `scan.rs` | **8.2 / 10** | ออกแบบระบบตรวจ 2 รอบ + แยก I/O error ออกจากไฟล์เสียได้ฉลาดมาก มี `.unwrap()` ค้างแค่ 1 จุด, `r.hits` ไม่จำกัดจำนวน และ `exact_pass` หยุดกลางทางไม่ได้ |
| `mkvcheck.rs` | **7.8 / 10** | แนวคิดตรวจ CRC-32 / SeekHead / Cues ยอดเยี่ยม แต่ยังมีจุด arithmetic overflow เมื่อเจอไฟล์เสีย และโหลด Cluster สูงสุดถึง 2 GB เข้าแรมทั้งก้อน |

---

### 3. ตารางสรุปด่าน 1 ถึง 7

| ด่าน | หัวข้อตรวจ | สถานะ | สรุปสั้น |
| :---: | :--- | :---: | :--- |
| **1** | ความถูกต้อง & Edge Cases | **มีปัญหา** | `mkvcheck.rs` เสี่ยง integer overflow เมื่อไฟล์เสียมีขนาด/offset ใกล้ `u64::MAX` และอ่านหัวไฟล์คงที่แค่ 256 ไบต์ |
| **2** | ความปลอดภัยจาก Panic & Error Handling | **มีปัญหา** | `mod.rs` (L229) และ `scan.rs` (L200) มี `.unwrap()` ค้างไฟล์ละ 1 จุด (เอาออกได้ทันที) |
| **3** | ความปลอดภัยด้านระบบ (Security / I/O) | **ผ่าน (มี P1 ด้านแรม)** | `mod.rs` มี whitelist `PLAYABLE` กันสั่งรัน `.exe`/`.bat` ดีมาก; ปัญหาที่เจอเป็นเรื่องการจัดสรรแรมจากไฟล์เสียใน `mkvcheck.rs` / `scan.rs` |
| **4** | การทำงานพร้อมกัน & UI Thread (Tauri) | **มีปัญหา** | `play_at` (`mod.rs` L361) เป็น sync `#[tauri::command]` ที่อาจเรียก `players::scan()` สแกนดิสก์+Registry บน Main UI Thread |
| **5** | ประสิทธิภาพ & หน่วยความจำ | **มีปัญหา** | `mkvcheck.rs` L132 โหลด Cluster สูงสุด 2 GB เข้าแรมทั้งก้อน; `scan.rs` L224 เก็บ `r.hits` ไม่จำกัดจำนวนเมื่อไฟล์เสียทั้งเรื่อง |
| **6** | โครงสร้าง, Idiomatic Rust & Maintainability | **ผ่าน (มี P2 เล็กน้อย)** | โครงสร้างแยกหน้าที่ดี คอมเมนต์อธิบายผลทดลองจริงครบถ้วน |
| **7** | คุณภาพของเทส (Test Audit) | **ผ่าน (รอชุด 6 เพิ่ม)** | `mkvcheck_tests.rs` ครอบคลุมดี (ส่วน `tests.rs` กับ `audit_tests.rs` จะตรวจในชุด 6) |

---

### 4. บั๊กจริงและจุดเสี่ยง (P0 และ P1)

> ชุดนี้ไม่พบ 🔴 **P0** — พบ 🟠 **P1** จำนวน **6 รายการ**

#### 1) [🟠 P1] `check/mod.rs` มี `.lock().unwrap()` ค้าง 1 จุดที่ลบออกได้ทันที
- **ตำแหน่ง:** [mod.rs](file:///D:/movie-shelf/src-tauri/src/media/check/mod.rs#L201), [L229](file:///D:/movie-shelf/src-tauri/src/media/check/mod.rs#L229)
- **สาเหตุ:** ใน `run_batch` มี `#[allow(clippy::unwrap_used)]` ค้างไว้เพราะบรรทัด L229 เรียก `lib.movies.lock().unwrap()` ทั้งที่ L9 นำเข้า `LockExt` แล้ว
- **ทางแก้:** เปลี่ยน L229 เป็น `lib.movies.lock_or_recover()` แล้วลบ `#[allow(clippy::unwrap_used)]` ที่ L201 ออก

#### 2) [🟠 P1] `play_at` เป็น synchronous `#[tauri::command]` ที่อาจสแกนทั้งเครื่องบน Main UI Thread (`mod.rs`)
- **ตำแหน่ง:** [mod.rs](file:///D:/movie-shelf/src-tauri/src/media/check/mod.rs#L360-L382), [L341](file:///D:/movie-shelf/src-tauri/src/media/check/mod.rs#L341)
- **สาเหตุ:** เมื่อผู้ใช้ไม่ได้ตั้ง `player_path` เฉพาะเจาะจง การกดปุ่มเปิดเล่นตรงนาที (`play_at`) จะเรียก `player_for` → `crate::media::players::scan()` (เดินสแกน `Program Files`, `Program Files (x86)`, `LOCALAPPDATA\Programs` ลึก 2 ชั้น, Registry, และ `PATH`) พร้อม `file.exists()` และ `Command::spawn()` บน Main UI Thread โดยตรง ทำให้หน้าต่างค้างได้
- **ทางแก้:** เปลี่ยน `play_at` เป็น `pub async fn play_at(...)` แล้วห่อด้วย `tauri::async_runtime::spawn_blocking`

#### 3) [🟠 P1] `mkvcheck.rs` เสี่ยง integer overflow เมื่ออ่านไฟล์ MKV เสียที่มีขนาดหรือ offset ใกล้ `u64::MAX`
- **ตำแหน่ง:** [mkvcheck.rs](file:///D:/movie-shelf/src-tauri/src/media/check/mkvcheck.rs#L40), [L114](file:///D:/movie-shelf/src-tauri/src/media/check/mkvcheck.rs#L114), [L119](file:///D:/movie-shelf/src-tauri/src/media/check/mkvcheck.rs#L119), [L130](file:///D:/movie-shelf/src-tauri/src/media/check/mkvcheck.rs#L130), [L165](file:///D:/movie-shelf/src-tauri/src/media/check/mkvcheck.rs#L165), [L172](file:///D:/movie-shelf/src-tauri/src/media/check/mkvcheck.rs#L172)
- **สาเหตุ:** การบวก `d as u64 + sz` (L40), `hl + hsl + hs as usize` (L114), `seg0 + ss` (L119), `data + sz` (L130), `seg0 + sp` (L165), `seg0 + c` (L172) ใช้ `+` ตรงๆ โดยไม่เช็ค overflow — เนื่องจาก `mkvcheck` ถูกออกแบบมาเพื่อตรวจ **ไฟล์ที่อาจเสียหาย** โดยตรง หากหัวชั้นหรือ SeekHead/Cues ในไฟล์เสียมีค่าใกล้ `u64::MAX` จะ panic ใน debug build หรือ wrap เป็นเลขน้อยแล้วข้ามเช็คขอบเขตใน release build
- **ทางแก้:** ใช้ `checked_add` / `saturating_add` ทุกจุดที่บวก offset หรือขนาดที่อ่านมาจากไฟล์

#### 4) [🟠 P1] `mkvcheck.rs` โหลด Cluster ขนาดสูงสุดถึง 2 GB เข้าแรมทั้งก้อนเพื่อคำนวณ CRC-32
- **ตำแหน่ง:** [mkvcheck.rs](file:///D:/movie-shelf/src-tauri/src/media/check/mkvcheck.rs#L132-L141)
- **สาเหตุ:** บรรทัด L132 อนุญาตให้อ่าน Cluster ขนาดสูงสุด `1 << 31` (2 GiB) ด้วย `read_at(&mut f, data, sz as usize)` ซึ่งจอง `Vec<u8>` ขนาดเท่าทั้ง Cluster ในครั้งเดียว หากเจอไฟล์ 4K ที่เขียน Cluster ใหญ่มาก หรือไฟล์เสียที่หัว Cluster ระบุขนาดหลายร้อย MB–2 GB จะกินแรมพุ่งหรือ OOM
- **ทางแก้:** สำหรับ Cluster สามารถอ่านหัว 64 ไบต์แรกเพื่อตรวจ `0xBF 0x84` (CRC-32) และดึง `Timestamp` (`0xE7`) แล้วคำนวณ CRC-32 ของส่วนที่เหลือแบบ **streaming** ด้วย `crc32fast::Hasher` + buffer 64 KB (ใช้แรมคงที่ 64 KB ไม่ว่า Cluster จะใหญ่แค่ไหน!)

#### 5) [🟠 P1] `check/scan.rs` มี `.unwrap()` ค้าง 1 จุด (`child.stderr.take().unwrap()`)
- **ตำแหน่ง:** [scan.rs](file:///D:/movie-shelf/src-tauri/src/media/check/scan.rs#L3), [L200](file:///D:/movie-shelf/src-tauri/src/media/check/scan.rs#L200)
- **สาเหตุ:** ทั้งไฟล์มี `.unwrap()` แค่จุดเดียวที่ L200 ทำให้ต้องติด `#![allow(clippy::unwrap_used)]` ทั้งไฟล์
- **ทางแก้:** เปลี่ยนเป็น `let err = child.stderr.take().ok_or("อ่านข้อความจาก ffmpeg ไม่ได้")?;` แล้วลบ `#![allow(clippy::unwrap_used)]` ที่ L3 ออกได้เลย

#### 6) [🟠 P1] `rough_pass` เก็บ `r.hits` ใน RAM โดยไม่จำกัดจำนวน (`scan.rs`)
- **ตำแหน่ง:** [scan.rs](file:///D:/movie-shelf/src-tauri/src/media/check/scan.rs#L217-L228)
- **สาเหตุ:** หากไฟล์หนังยาวเสียต่อเนื่องทั้งเรื่อง `ffmpeg` จะพ่นข้อความผิดพลาดทุกเฟรม (อาจถึงหลักแสนหรือล้านบรรทัด) และโค้ด `r.hits.push(...)` เก็บทุกบรรทัดไว้ใน `Vec<Hit>` ทั้งที่ตอนจบเอาไปยุบด้วย `merge_hits(&rough.hits, 5.0)`
- **ทางแก้:** ยุบหรือกรอง `r.hits` ระหว่างอ่าน (เช่น ไม่ push ซ้ำถ้า `at` ห่างจาก hit ล่าสุดของชนิดเดียวกันน้อยกว่า 0.5 วินาที หรือตั้งเพดานจำนวน hit สูงสุด)

---

### 5. จุดปรับสไตล์และโครงสร้าง (P2)

1. **[🟡 P2] `run_batch` ใช้ `.lock()` แทน `.lock_or_recover()` และ `seek_args` คูณ `s * 1000` โดยไม่ saturate** — [mod.rs](file:///D:/movie-shelf/src-tauri/src/media/check/mod.rs#L208), [L305](file:///D:/movie-shelf/src-tauri/src/media/check/mod.rs#L305)
   - L208 เปลี่ยนเป็น `app.state::<SettingsStore>().current.lock_or_recover()` และ L305 ใช้ `s.saturating_mul(1000)`
2. **[🟡 P2] `mkvcheck::check` อ่านหัวไฟล์คงที่แค่ 256 ไบต์** — [mkvcheck.rs](file:///D:/movie-shelf/src-tauri/src/media/check/mkvcheck.rs#L111-L118)
   - หาก EBML header ของไฟล์ MKV ยาวเกิน ~240 ไบต์ จะอ่านไม่ถึง `ID_SEGMENT` แล้วรายงานว่า `"หัวไฟล์เสีย"` ควร seek ไปตำแหน่ง `hl + hsl + hs` แล้วอ่านหัว `Segment` 12 ไบต์แทน
3. **[🟡 P2] `exact_pass` รอ `ffprobe` สูงสุด 10 นาทีโดยไม่เช็ค `stop()`** — [scan.rs](file:///D:/movie-shelf/src-tauri/src/media/check/scan.rs#L273-L285)
   - ต่างจาก `rough_pass` ที่เช็ค `stop()` ทุก 100ms หากผู้ใช้กดหยุดระหว่างรอบสอง (`exact_pass`) จะต้องรอจน `ffprobe` ของช่วงนั้นเสร็จก่อนถึงจะหยุด
4. **[🟡 P2] `spans` ไม่ได้เรียงลำดับตามเวลา `from` หลังเพิ่มจุด `crc_at`** — [scan.rs](file:///D:/movie-shelf/src-tauri/src/media/check/scan.rs#L346-L354)
   - หากไฟล์มีทั้งจุดเสียจาก `ffmpeg` (เช่น นาที 45) และ Cluster CRC ไม่ตรง (เช่น นาที 10) รายการ `spans` ที่ส่งไปแสดงจะไม่เรียงตามเวลา
5. **[🟡 P2] `CRC_ON` และ `MKV_ON` เป็น global static** — [scan.rs](file:///D:/movie-shelf/src-tauri/src/media/check/scan.rs#L129-L139)
   - ในการใช้งานจริงปลอดภัยเพราะมี `RUNNING` กันรันซ้อน แต่การส่งเป็น struct `CheckOpts` เข้าฟังก์ชัน `deep()` / `quick()` โดยตรงจะสะอาดและเทสพร้อมกันหลายเธรดได้โดยไม่ตีกัน
6. **[🟡 P2] `mkvcheck_tests::run` กลืน error ตอนเขียนไฟล์ชั่วคราวด้วย `.ok()`** — [mkvcheck_tests.rs](file:///D:/movie-shelf/src-tauri/src/media/check/mkvcheck_tests.rs#L41-L47)
   - ควรใช้ `.unwrap()` ตอนเขียนไฟล์ชั่วคราวและเพิ่มเทสเคสไฟล์เสียที่มี `size` ใกล้ `u64::MAX` เพื่อกัน regression ของ P1 ข้อ 3

---

### 6. จุดโหว่ของเทส (Test Audit)

- **`mkvcheck_tests.rs`:**
  - เทสหลักครอบคลุมดีมาก (`good_file`, `bad_info_crc`, `bad_cluster_crc`, `cues`, `seekhead`, `pure_helpers`)
  - **ควรเติม:** เทสไฟล์ MKV เสียที่มี element size/offset ใกล้ `u64::MAX` และไฟล์ที่มี EBML header ยาวกว่า 256 ไบต์
- *หมายเหตุ:* `tests.rs` และ `audit_tests.rs` ของ `media/check/` จะตรวจละเอียดใน **ชุด 6**

---

### 7. Actionable Checklist (สำหรับส่งต่อให้แคลร์แก้)

- [ ] **[P1]** เปลี่ยน `lib.movies.lock().unwrap()` (`mod.rs` L229) เป็น `.lock_or_recover()` และลบ `#[allow(clippy::unwrap_used)]`
- [ ] **[P1]** เปลี่ยน `play_at` (`mod.rs` L361) เป็น `pub async fn` + `tauri::async_runtime::spawn_blocking`
- [ ] **[P1]** เปลี่ยนการบวก offset/size ใน `mkvcheck.rs` (L40, L114, L119, L130, L165, L172) เป็น `checked_add` / `saturating_add`
- [ ] **[P1]** เปลี่ยนการตรวจ CRC-32 ของ Cluster ใน `mkvcheck.rs` (L132-L141) เป็น streaming `crc32fast::Hasher` แทนการโหลดทั้ง Cluster เข้าแรม
- [ ] **[P1]** เปลี่ยน `child.stderr.take().unwrap()` (`scan.rs` L200) เป็น `.ok_or(...)` และลบ `#![allow(clippy::unwrap_used)]` ที่หัวไฟล์ออก
- [ ] **[P1]** จำกัด/ยุบ `r.hits` ระหว่างอ่านใน `rough_pass` (`scan.rs` L224-L225) กันแรมพุ่งกับไฟล์ที่เสียทั้งเรื่อง
- [ ] **[P2]** Seek ไปอ่านหัว `Segment` แทนอ่าน 256 ไบต์ใน `mkvcheck.rs`, เรียง `spans` ตาม `from` ใน `scan.rs`, และเพิ่มเทส overflow ใน `mkvcheck_tests.rs`

**คำสั่งตรวจยืนยันหลังแก้ (ต้องผ่าน 0 warning):**
```powershell
cargo fmt --check
cargo clippy --all-targets --all-features -- -D warnings
cargo test --all-features
cargo audit
```

---

### 8. มุมมองที่อาจตกหล่น & ไอเดียต่อยอด (Blind Spots & Nice-to-Have)

1. **`play_at` เรียก `players::scan()` ทุกครั้งที่กดเปิดเล่นถ้าไม่ได้ตั้ง `player_path`:**
   - แม้จะย้าย `play_at` ไป `spawn_blocking` แล้ว การสแกน `Program Files` + Registry + `PATH` ใหม่ทุกครั้งที่กดปุ่ม "เปิดเล่น" บนชั้นวางหรือหน้าตรวจไฟล์ก็ยังทำให้เปิดโปรแกรมเล่นช้าลงครึ่งวินาที–หลายวินาที หากแคชผล `auto_player` ไว้ในหน่วยความจำ (และล้างแคชเมื่อเปลี่ยนตั้งค่าหรือไฟล์โปรแกรมหายไป) ปุ่มเปิดเล่นจะตอบสนองแทบจะทันทีค่ะ
2. **ความคืบหน้า (Progress Bar) ในช่วง `mkvcheck` ของตรวจละเอียด (`scan.rs` L348):**
   - ใน `deep()` รอบแรกวิ่ง 0–85%, รอบสอง 85–90%, คิด SHA-256 90–100% — แต่ขั้น `mkvcheck::check(path, true, stop)` (ที่อ่านทั้งไฟล์ MKV อีกรอบเพื่อเช็ค CRC Cluster) แทรกอยู่ตรง 90% โดยไม่ได้ส่ง progress callback ทำให้กับไฟล์ MKV 4K ขนาด 40 GB แถบความคืบหน้าจะนิ่งค้างที่ 90% นานหลายสิบวินาทีก่อนจะวิ่งต่อ หากส่ง `on` เข้าไปให้ `mkvcheck` ขยับแถบช่วง 88–94% ผู้ใช้จะเห็นว่าโปรแกรมกำลังทำงานอยู่ไม่ได้ค้างค่ะ

---

## ชุดที่ 2 (ชุด 6): `structure.rs`, `tests.rs`, `audit_tests.rs`

- **วันที่ตรวจ:** 15 ธันวาคม 2026
- **สรุปความรุนแรงที่พบ:** 🔴 P0: **0** | 🟠 P1: **2** | 🟡 P2: **4** | ⚪ สงสัย: **0**
- **ขอบเขตไฟล์ที่ตรวจ (3 ไฟล์):**
  1. [structure.rs](file:///D:/movie-shelf/src-tauri/src/media/check/structure.rs) (`src-tauri/src/media/check/structure.rs` — 191 บรรทัด)
  2. [tests.rs](file:///D:/movie-shelf/src-tauri/src/media/check/tests.rs) (`src-tauri/src/media/check/tests.rs` — 346 บรรทัด)
  3. [audit_tests.rs](file:///D:/movie-shelf/src-tauri/src/media/check/audit_tests.rs) (`src-tauri/src/media/check/audit_tests.rs` — 41 บรรทัด)

---

### 1. สรุปบริบทโค้ด

กลุ่มนี้เป็นตัวตรวจโครงสร้างไฟล์แบบอ่านเฉพาะหัวไฟล์/หัวกล่อง (ไม่ถอดรหัส) และชุดเทสหลักทั้งหมดของ `media/check/`:
- `structure.rs` ตรวจความครบถ้วนของโครงไฟล์ 4 ตระกูล: MKV/WebM (`ebml` + ต่อ `mkvcheck`), MP4/MOV/M4V (`boxes` + เช็ค `moov`), AVI (`riff` รองรับ OpenDML AVIX และก้อนเลขคี่), และ FLV (`flv` เช็ค 4 ไบต์ท้ายไฟล์)
- `tests.rs` ชุดเทส 18 ฟังก์ชันครอบคลุมทั้ง unit test และ integration test จริงกับ `test-media` (รองรับ `MOVIE_SHELF_SKIP_MEDIA=1` และมี `Temp` Drop Guard)
- `audit_tests.rs` เทสกัน regression จาก AUDIT-2026-12-12 ข้อ 46 และ 50 (MP4 box size overflow, relative time offset, และ `Running` guard)

---

### 2. คะแนนภาพรวม: **8.7 / 10**

| ไฟล์ | คะแนน | จุดเด่น / เหตุผลหลัก |
| :--- | :---: | :--- |
| `tests.rs` | **9.2 / 10** | ชุดเทสแน่นมาก ครอบคลุมครบทุก container + เคสจริง มี `Temp` Drop Guard และรองรับ `MOVIE_SHELF_SKIP_MEDIA=1` |
| `structure.rs` | **8.3 / 10** | โค้ดสั้น กระชับ ปลอด `.unwrap()` แต่ยังมีจุด overflow ใน `ebml()` (เหมือน `boxes()` ก่อนแก้) และ `riff()`/`flv()` ไม่เช็คความยาว buffer หลัง `read_at` |
| `audit_tests.rs` | **8.0 / 10** | กัน regression ได้ดี แต่มี 2 เทสที่ใช้ `include_str!` ตรวจข้อความซอร์สโค้ดตรงๆ ซึ่งเปราะบางต่อการจัดฟอร์แมต/รีแฟกเตอร์ |

---

### 3. ตารางสรุปด่าน 1 ถึง 7

| ด่าน | หัวข้อตรวจ | สถานะ | สรุปสั้น |
| :---: | :--- | :---: | :--- |
| **1** | ความถูกต้อง & Edge Cases | **มีปัญหา** | `ebml()` เสี่ยง integer overflow เมื่อไฟล์ MKV เสียมี `hs`/`ss` ใกล้ `u64::MAX`; `riff()`/`flv()` ไม่เช็คความยาวผลจาก `read_at` |
| **2** | ความปลอดภัยจาก Panic & Error Handling | **ผ่าน (มี P1 จากด่าน 1)** | `structure.rs` ปลอด `.unwrap()` และ `unsafe` 100% |
| **3** | ความปลอดภัยด้านระบบ (Security / I/O) | **ผ่าน** | อ่านเฉพาะหัวไฟล์ไม่กี่ไบต์ ไม่เขียนทับไฟล์เดิม |
| **4** | การทำงานพร้อมกัน & UI Thread (Tauri) | **ไม่เกี่ยว** | เป็นฟังก์ชันช่วยที่ถูกเรียกจาก background thread ของ `run_batch` |
| **5** | ประสิทธิภาพ & หน่วยความจำ | **ผ่าน (มี P2 เล็กน้อย)** | อ่านหัวไฟล์เร็วมาก มีแค่ `structure()` ที่เปิดไฟล์ MKV ซ้ำตอนส่งต่อให้ `mkvcheck::check` |
| **6** | โครงสร้าง, Idiomatic Rust & Maintainability | **ผ่าน** | อ่านง่าย แยกฟังก์ชันตามชนิด container ชัดเจน |
| **7** | คุณภาพของเทส (Test Audit) | **ผ่าน (มี P2 เล็กน้อย)** | `tests.rs` ดีเยี่ยม; `audit_tests.rs` มี source-grep test ที่เปราะบางและควรเติมเทส `ebml` overflow |

---

### 4. บั๊กจริงและจุดเสี่ยง (P0 และ P1)

> ชุดนี้ไม่พบ 🔴 **P0** — พบ 🟠 **P1** จำนวน **2 รายการ**

#### 1) [🟠 P1] `ebml()` เสี่ยง integer overflow เมื่ออ่านไฟล์ MKV เสียที่มี `hs` หรือ `ss` ใกล้ `u64::MAX` (`structure.rs`)
- **ตำแหน่ง:** [structure.rs](file:///D:/movie-shelf/src-tauri/src/media/check/structure.rs#L89-L102)
- **สาเหตุ:** ใน `boxes()` (L130) เพิ่งแก้เรื่อง overflow ด้วย `checked_add` ไปใน AUDIT ข้อ 50 แต่ใน `ebml()` ยังใช้ `+` ตรงๆ 2 จุด:
  - L90: `let i = 4 + hl + hs as usize;` — หากไฟล์ MKV เสียมี `hs` (ขนาด EBML header) ใหญ่มาก จะ overflow panic ใน debug mode หรือ wrap ใน release mode
  - L101: `let need = (i + 4 + sl) as u64 + ss;` — หากขนาด Segment (`ss`) ในไฟล์เสียใกล้ `u64::MAX` (แต่ไม่ใช่ all-ones unknown) จะ overflow panic ใน debug mode หรือ wrap เป็นเลขน้อยกว่า `size` จนรายงานว่า `Structure::Complete` ทั้งที่ไฟล์เสีย
- **ทางแก้:** ใช้ `checked_add` ทั้ง L90 และ L101 หากล้นให้คืน `broken("หัวไฟล์เสีย")`

#### 2) [🟠 P1] `riff()` และ `flv()` ไม่ตรวจสอบความยาว buffer หลัง `read_at` ก่อน index slice (`structure.rs`)
- **ตำแหน่ง:** [structure.rs](file:///D:/movie-shelf/src-tauri/src/media/check/structure.rs#L145-L156), [L176-L178](file:///D:/movie-shelf/src-tauri/src/media/check/structure.rs#L176-L178)
- **สาเหตุ:** ต่างจาก `boxes()` (L110 `if h.len() < 8`) และ `ebml()` (L86 `if b.len() < 16`) ที่เช็คความยาวหลัง `read_at` เสมอ — ใน `riff()` L145-L155 และ `flv()` L176-L177 เข้าถึง `&h[0..4]`, `&h[8..12]`, `t[0..3]` ทันทีโดยไม่เช็ค `h.len() < 12` / `t.len() < 4` หากไฟล์ถูกหดขนาดหรืออ่านได้สั้นกว่าที่ `metadata().len()` บอกไว้จะ panic ทันที และ L156 (`pos + 8 + len + (len & 1)`) ควรใช้ `checked_add` เช่นกัน
- **ทางแก้:** เพิ่ม `if h.len() < 12 { return Ok(Structure::Truncated(None)); }` ใน `riff()`, เพิ่ม `if t.len() < 4 { return Ok(Structure::Truncated(None)); }` ใน `flv()`, และใช้ `checked_add` ที่ L156

---

### 5. จุดปรับสไตล์และโครงสร้าง (P2)

1. **[🟡 P2] `ebml()` อ่านหัวไฟล์คงที่แค่ 256 ไบต์** — [structure.rs](file:///D:/movie-shelf/src-tauri/src/media/check/structure.rs#L84-L93)
   - เช่นเดียวกับ `mkvcheck.rs` หากไฟล์ MKV มี EBML header ยาวกว่า ~240 ไบต์ จะอ่านไม่ถึง `Segment` และรายงานว่า `"หัวไฟล์เสีย"` ควร seek ไปตำแหน่ง `i` แล้วอ่าน 12 ไบต์
2. **[🟡 P2] `structure()` เปิดไฟล์ MKV ซ้ำรอบสองใน `mkvcheck::check`** — [structure.rs](file:///D:/movie-shelf/src-tauri/src/media/check/structure.rs#L28-L38)
   - หากปรับ `mkvcheck::check` ให้รับ `&mut File` (หรือมี helper `check_file`) จะไม่ต้องเปิด handle ไฟล์ซ้ำ 2 รอบ
3. **[🟡 P2] `audit_tests.rs` ใช้ `include_str!` ตรวจข้อความซอร์สโค้ดตรงๆ และไม่มี Drop Guard** — [audit_tests.rs](file:///D:/movie-shelf/src-tauri/src/media/check/audit_tests.rs#L7-L19), [L30-L40](file:///D:/movie-shelf/src-tauri/src/media/check/audit_tests.rs#L30-L40)
   - เทส `ffprobe_time_is_made_relative` (L30-L33) และ `check_flag_uses_running_guard` (L39-L40) จะแตกทันทีถ้าจัดฟอร์แมตโค้ดหรือเปลี่ยนชื่อตัวแปรแม้ตรรกะยังถูกต้อง และ `mp4_box_size_overflow_is_broken` (L7) ควรใช้ `Temp` Drop Guard เหมือนใน `tests.rs`
4. **[🟡 P2] เติมเทสเคสขอบของ `structure.rs`** — [tests.rs](file:///D:/movie-shelf/src-tauri/src/media/check/tests.rs)
   - เพิ่มเทส `ebml` overflow (`hs`/`ss` ใกล้ `u64::MAX`), MP4 ที่ไม่มี `moov` หรือมีกล่อง `len == 0`, AVI หลายก้อน (`AVIX`) และ FLV ท้ายไฟล์เสีย

---

### 6. จุดโหว่ของเทส (Test Audit — ครอบคลุมทั้งโมดูล `media/check/`)

- **จุดแข็ง:** ทั้ง 3 ไฟล์เทส (`mkvcheck_tests.rs`, `tests.rs`, `audit_tests.rs`) ครอบคลุมระบบตรวจไฟล์ได้ครบเครื่องมาก ทั้งตรวจเร็ว ตรวจละเอียด ไฟล์เสียกลางเรื่อง ไฟล์ขาดท้าย ไฟล์เปลี่ยน 1 ไบต์ ไฟล์ไม่รู้โครง (`vob`/`mpeg`) ไฟล์ offset TS/M2TS และ MKV CRC-32/SeekHead/Cues
- **จุดที่ควรเติม:**
  1. เทสไฟล์ MKV เสียที่ `hs` / `ss` ใกล้ `u64::MAX` สำหรับ `structure::ebml` และ `mkvcheck::check`
  2. เทส MP4 ไม่มี `moov` และ MP4 ที่มีกล่อง `len == 0`
  3. ใช้ `Temp` Drop Guard ใน `audit_tests.rs` (L7)

---

### 7. Actionable Checklist (สำหรับส่งต่อให้แคลร์แก้)

- [ ] **[P1]** เปลี่ยนการบวก `hs` และ `ss` ใน `structure::ebml` (L90, L101) เป็น `checked_add`
- [ ] **[P1]** เพิ่มเช็ค `h.len() < 12` ใน `structure::riff` (L145), `t.len() < 4` ใน `structure::flv` (L176), และใช้ `checked_add` ที่ L156
- [ ] **[P2]** Seek ไปอ่านหัว `Segment` แทนอ่าน 256 ไบต์คงที่ใน `structure::ebml` (L84-L93)
- [ ] **[P2]** เพิ่มเทส `ebml` overflow และใช้ `Temp` Drop Guard ใน `audit_tests.rs`

**คำสั่งตรวจยืนยันหลังแก้ (ต้องผ่าน 0 warning):**
```powershell
cargo fmt --check
cargo clippy --all-targets --all-features -- -D warnings
cargo test --all-features
cargo audit
```

---

### 8. มุมมองที่อาจตกหล่น & ไอเดียต่อยอด (Blind Spots & Nice-to-Have)

1. **รวม EBML header helper ระหว่าง `mkvtree.rs`, `mkvcheck.rs` และ `structure.rs`:**
   - ตอนนี้ทั้ง 3 ไฟล์ใน `media/` มีฟังก์ชันอ่าน EBML ID / VINT / `read_at` / `uint` แยกกันเขียนคนละชุด (และเลยเจอจุด overflow คล้ายๆ กันซ้ำในทั้ง 3 ไฟล์!) ถ้าดึง helper EBML พื้นฐานออกมาไว้ที่เดียวพร้อม `checked_add` และเทสเคสไฟล์เสียครั้งเดียว ทั้ง 3 โมดูลจะปลอดภัยไปพร้อมกันและไม่ต้องตามแก้ซ้ำ 3 ที่ค่ะ
2. **MP4 แบบ Fragmented (`fMP4` / `moof` + `mdat`):**
   - `structure::boxes` ปัจจุบันตรวจว่ากล่องต่อกันไม่เกินขนาดไฟล์และต้องมี `moov` ซึ่งจับไฟล์ขาดท้ายได้เยี่ยมกับทั้ง MP4 ปกติและ fMP4 เพราะทุก fragment (`moof`/`mdat`) เป็น top-level box เหมือนกันหมด (ดีมาก!)

