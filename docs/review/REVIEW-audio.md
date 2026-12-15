# รายงานการตรวจโค้ด Rust — โมดูล `audio/`

> BUGS ข้อ 601.10 (docs/bugs/BUGS-600-699.md) · ⏳ แคลร์ยังไม่ได้ประเมินกับโค้ด ประเมินทีละข้อก่อนแก้ แล้วจดผลในไฟล์นี้

> รายงานสะสมผลการตรวจโค้ดในโฟลเดอร์ `src-tauri/src/audio/` (7 ไฟล์ที่ root · แบ่งเป็นชุดที่ 1 และชุดที่ 2 ของกลุ่ม `audio/`)

### เกณฑ์ระดับความรุนแรงของ Bug (Severity)
| ระดับ | ความหมาย | แนวทางจัดการ |
| :---: | :--- | :--- |
| 🔴 **P0 (วิกฤต)** | ข้อมูลหายหรือเสียจริง / โปรแกรมแครชทันทีจากอินพุตหรือการใช้งานปกติ / ช่องโหว่ความปลอดภัยจริง | **ต้องแก้ทันที** ห้ามปล่อยผ่าน |
| 🟠 **P1 (สูง)** | ผลลัพธ์ผิดในเคสที่เจอได้จริง / โปรแกรมค้าง / ช้าหรือกินแรมจนใช้งานไม่ได้ / `.unwrap()` ในโค้ดหลักที่พึ่งเงื่อนไขยาก | **ควรแก้ก่อนปล่อยเวอร์ชัน** |
| 🟡 **P2 (ปานกลาง/ต่ำ)** | สไตล์ / ความอ่านง่าย / ประสิทธิภาพเล็กน้อย / `.unwrap()` ในไฟล์เทส / เคสขอบที่เกิดยาก | **ปรับปรุงเมื่อสะดวก** |
| ⚪ **สงสัย** | ยังไม่เห็นโค้ดปลายทางที่ถูกเรียก ต้องตรวจไฟล์อื่นเพิ่มเพื่อยืนยัน | **ตรวจเพิ่มก่อนตัดสินใจแก้** |

### สรุปภาพรวมทั้งหมด (ครบ 100%: 2 ชุด / 7 ไฟล์ใน `audio/` root)
| ชุด | ไฟล์ที่ตรวจ | คะแนน | 🔴 P0 | 🟠 P1 | 🟡 P2 | ⚪ สงสัย |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: |
| **1** | `mod.rs`, `ape.rs`, `ape_tests.rs` | **8.1 / 10** | 0 | 5 | 4 | 0 |
| **2** | `delay.rs`, `delay_tests.rs`, `loudness.rs`, `loudness_tests.rs` | **8.8 / 10** | 0 | 3 | 4 | 0 |
| **รวม** | **ครบทั้ง 4 ไฟล์หลัก + 3 ไฟล์เทส (7 / 7 ไฟล์)** | **8.45 / 10** | **0** | **8** | **8** | **0** |

---

## ชุดที่ 1: `mod.rs`, `ape.rs`, `ape_tests.rs`

- **วันที่ตรวจ:** 15 ธันวาคม 2026
- **สรุปความรุนแรงที่พบ:** 🔴 P0: **0** | 🟠 P1: **5** | 🟡 P2: **4** | ⚪ สงสัย: **0**
- **ขอบเขตไฟล์ที่ตรวจ (3 ไฟล์):**
  1. [mod.rs](file:///D:/movie-shelf/src-tauri/src/audio/mod.rs) (`src-tauri/src/audio/mod.rs` — 11 บรรทัด)
  2. [ape.rs](file:///D:/movie-shelf/src-tauri/src/audio/ape.rs) (`src-tauri/src/audio/ape.rs` — 336 บรรทัด)
  3. [ape_tests.rs](file:///D:/movie-shelf/src-tauri/src/audio/ape_tests.rs) (`src-tauri/src/audio/ape_tests.rs` — 61 บรรทัด)

---

### 1. สรุปบริบทโค้ด

กลุ่มนี้ดูแลการเข้ารหัสไฟล์ **Monkey's Audio (`.ape`)** และเขียนแท็ก **APEv2** ด้วยตนเอง:
- `mod.rs` ประกาศโมดูลย่อยทั้ง 7 ของ `audio/`
- `ape.rs` เขียนแท็ก APEv2 (รองรับ UTF-8 ภาษาไทยและรูปปก สำหรับ `.ape`, `.wv`, `.tak`), โหลด `MACDll64.dll` ผ่าน Win32 FFI (`LoadLibraryExW` / `GetProcAddress`), อ่านหัว WAV จากท่อ `ffmpeg` แล้วป้อน PCM เข้า `c_APECompress_AddData` พร้อมแปลรหัสผิดพลาดของ Monkey's Audio SDK 13.46+ เป็นประโยคไทย
- `ape_tests.rs` ทดสอบตารางแปลรหัส error, โครงสร้างไบต์ของแท็ก APEv2, การอ่านหัว WAV ที่ข้าม LIST chunk, และการโหลด `MACDll64.dll` จริง

---

### 2. คะแนนภาพรวม: **8.1 / 10**

| ไฟล์ | คะแนน | จุดเด่น / เหตุผลหลัก |
| :--- | :---: | :--- |
| `mod.rs` | **10.0 / 10** | ประกาศโมดูล 11 บรรทัด สะอาดเรียบร้อย |
| `ape_tests.rs` | **8.4 / 10** | เทสจุดสำคัญครบ (ตาราง error, APEv2 layout, WAV header, โหลด DLL จริง) ขาดแค่ `has_ape_tag`/`append_tag` และเคส WAV เสีย |
| `ape.rs` | **7.8 / 10** | เชื่อม FFI กับ `MACDll64.dll` และเขียน APEv2 tag เองได้เยี่ยมมาก แต่มีจุดเสี่ยง handle leak ใน FFI, `.unwrap()` ค้าง 3 จุด, และยังไม่ได้จำกัดขนาด buffer 2 จุด |

---

### 3. ตารางสรุปด่าน 1 ถึง 7

| ด่าน | หัวข้อตรวจ | สถานะ | สรุปสั้น |
| :---: | :--- | :---: | :--- |
| **1** | ความถูกต้อง & Edge Cases | **มีปัญหา** | `ape_tag` เขียนกรอบเปล่า 64 ไบต์หากทุก item ถูกกรองทิ้ง; `plan.steps[1]` index ตรงๆ ไม่เช็คความยาว |
| **2** | ความปลอดภัยจาก Panic & Error Handling | **มีปัญหา** | มี `.unwrap()` ค้าง 3 จุดใน `ape.rs` (L227, L238, L250); `Mac::load` และ `run()` เสี่ยง handle/thread leak เมื่อ error กลางทาง |
| **3** | ความปลอดภัยด้านระบบ (Security / I/O / FFI) | **มีปัญหา** | `read_wav_head` จอง `vec![0u8; size + (size & 1)]` โดยไม่จำกัดขนาด `fmt ` chunk; native handle `h` / `HMODULE` ยังไม่มี Drop Guard ครบทุกเส้นทาง |
| **4** | การทำงานพร้อมกัน & UI Thread (Tauri) | **ผ่าน** | แยกเธรดอ่าน stderr ของ `ffmpeg` ป้องกัน pipe deadlock และเช็ค `stop()` ในลูปป้อนข้อมูล |
| **5** | ประสิทธิภาพ & หน่วยความจำ | **มีปัญหา** | `reader` (L234) สะสม stderr ของ `ffmpeg` ลง `String` โดยไม่มีเพดานความยาว |
| **6** | โครงสร้าง, Idiomatic Rust & Maintainability | **ผ่าน (มี P2 เล็กน้อย)** | คอมเมนต์อธิบายสเปก APEv2 และ SDK ละเอียดมาก อ่านเข้าใจง่าย |
| **7** | คุณภาพของเทส (Test Audit) | **ผ่าน (มีจุดเติมเล็กน้อย)** | เทสดีแต่ยังขาด `has_ape_tag`/`append_tag` และเคสหัว WAV เสีย |

---

### 4. บั๊กจริงและจุดเสี่ยง (P0 และ P1)

> ชุดนี้ไม่พบ 🔴 **P0** — พบ 🟠 **P1** จำนวน **5 รายการ** (ทั้งหมดอยู่ใน `ape.rs`)

#### 1) [🟠 P1] `Mac::load` เสี่ยง `HMODULE` leak หาก `GetProcAddress` หาฟังก์ชันไม่เจอ (`ape.rs`)
- **ตำแหน่ง:** [ape.rs](file:///D:/movie-shelf/src-tauri/src/audio/ape.rs#L134-L150)
- **สาเหตุ:** `let lib = load_lib(dir)?;` เปิด DLL แล้ว แต่ถ้า `need(b"c_APECompress_...")?` (L141-L145) คืน `Err` จะ `return Err` ออกไปก่อนสร้าง struct `Mac` ทำให้ไม่ถูก `FreeLibrary(lib)`
- **ทางแก้:** ห่อ `HMODULE` ด้วย Drop Guard (`struct LibHandle(HMODULE)`) ตั้งแต่ใน `load_lib` เพื่อให้ `FreeLibrary` ถูกเรียกเสมอไม่ว่า `Mac::load` หรือ `version` จะออกทางไหน

#### 2) [🟠 P1] `run()` เสี่ยง native handle leak (`h`) และ background thread leak (`reader`) เมื่อ error กลางทาง (`ape.rs`)
- **ตำแหน่ง:** [ape.rs](file:///D:/movie-shelf/src-tauri/src/audio/ape.rs#L257-L266), [L295](file:///D:/movie-shelf/src-tauri/src/audio/ape.rs#L295)
- **สาเหตุ:**
  - L258 (`if h.is_null()`) และ L266 (`if r != 0`): เรียก `kill(&mut ff)` แต่ลืม `let _ = reader.join();`
  - L295 (`let st = ff.wait().map_err(|e| e.to_string())?;`): หาก `ff.wait()` คืน `Err` จะ return ออกไปโดย **ไม่เรียก `destroy(h)`** ทำให้ native compressor handle ใน `MACDll64.dll` รั่ว
- **ทางแก้:** ห่อ `h` ด้วย Drop Guard (`struct Compressor<'a>(&'a Mac, *mut c_void)`) ที่เรียก `(self.0.destroy)(self.1)` ใน `impl Drop` และเพิ่ม `let _ = reader.join();` ที่ L258 และ L266

#### 3) [🟠 P1] มี `.unwrap()` ค้าง 3 จุดใน `ape.rs` (ลบ `#![allow(clippy::unwrap_used)]` ได้ทั้งไฟล์)
- **ตำแหน่ง:** [ape.rs](file:///D:/movie-shelf/src-tauri/src/audio/ape.rs#L6), [L227](file:///D:/movie-shelf/src-tauri/src/audio/ape.rs#L227), [L238](file:///D:/movie-shelf/src-tauri/src/audio/ape.rs#L238), [L250](file:///D:/movie-shelf/src-tauri/src/audio/ape.rs#L250)
- **สาเหตุ:** L227 (`ff.stderr.take().unwrap()`), L238 (`ff.stdout.take().unwrap()`), L250 (`lines.last().unwrap()`) ทำให้ทั้งไฟล์ต้องติด `#![allow(clippy::unwrap_used)]`
- **ทางแก้:** เปลี่ยน L227/L238 เป็น `.ok_or("...")?`, L250 เป็น `lines.last().map(|s| s.as_str()).unwrap_or_default()`, แล้วลบ `#![allow(clippy::unwrap_used)]` ที่ L6 ออก

#### 4) [🟠 P1] `read_wav_head` จอง buffer ตามขนาด `fmt ` chunk โดยไม่จำกัดเพดาน (`ape.rs`)
- **ตำแหน่ง:** [ape.rs](file:///D:/movie-shelf/src-tauri/src/audio/ape.rs#L189-L197)
- **สาเหตุ:** `let mut b = vec![0u8; size + (size & 1)];` — หากข้อมูล WAV เสียมี `size` ของ chunk `fmt ` ใหญ่มาก (สูงสุด `u32::MAX` = 4 GB) จะพยายามจองแรมหลาย GB (หรือ overflow บน 32-bit)
- **ทางแก้:** เช็ค `if size > 65536 { return Err("หัว WAV ผิดปกติ".into()); }` ก่อนจอง `Vec`

#### 5) [🟠 P1] `reader` สะสม `stderr` ของ `ffmpeg` ลง `String` โดยไม่จำกัดขนาด (`ape.rs`)
- **ตำแหน่ง:** [ape.rs](file:///D:/movie-shelf/src-tauri/src/audio/ape.rs#L229-L237)
- **สาเหตุ:** `other.push_str(&l); other.push('\n');` เก็บทุกบรรทัด error จาก `ffmpeg` ไว้ใน RAM จนจบงาน หากไฟล์ต้นทางเสียและพ่น error เป็นแสนบรรทัดจะกินแรมมหาศาล
- **ทางแก้:** เก็บเฉพาะ 60 บรรทัดท้ายด้วย `VecDeque<String>` (เหมือน `keep_tail` ใน `extract/one.rs`)

---

### 5. จุดปรับสไตล์และโครงสร้าง (P2)

1. **[🟡 P2] `run()` index `plan.steps[0]` และ `plan.steps[1]` ตรงๆ** — [ape.rs](file:///D:/movie-shelf/src-tauri/src/audio/ape.rs#L217), [L224](file:///D:/movie-shelf/src-tauri/src/audio/ape.rs#L224)
   - ใช้ `let [s0, s1] = plan.steps.as_slice() else { return Err("แผนแปลง APE ไม่ครบ".into()); };` แทนการ index ตรงๆ
2. **[🟡 P2] `ape_tag` เขียนกรอบ APETAGEX เปล่า 64 ไบต์เมื่อทุก item ถูกกรองทิ้ง** — [ape.rs](file:///D:/movie-shelf/src-tauri/src/audio/ape.rs#L42-L59), [L71-L76](file:///D:/movie-shelf/src-tauri/src/audio/ape.rs#L71-L76)
   - หากส่ง `items` ที่มีแต่ช่องว่างหรือ key ไม่ใช่ ASCII ควรให้ `ape_tag` คืน `Vec::new()` และ `append_tag` ไม่เขียนอะไรลงไฟล์เมื่อว่าง
3. **[🟡 P2] `WaveFormatEx.avg_bytes` คูณ `rate * align as u32` โดยไม่ saturate** — [ape.rs](file:///D:/movie-shelf/src-tauri/src/audio/ape.rs#L255)
   - เปลี่ยนเป็น `rate.saturating_mul(align as u32)` (และ L136 ใช้ `n.strip_suffix(b"\0").unwrap_or(n)` แทน `&n[..n.len() - 1]`)
4. **[🟡 P2] เติมเทส `has_ape_tag` / `append_tag` และเคส WAV เสียใน `ape_tests.rs`** — [ape_tests.rs](file:///D:/movie-shelf/src-tauri/src/audio/ape_tests.rs)

---

### 6. จุดโหว่ของเทส (Test Audit)

- **`ape_tests.rs`:**
  - เทสหลักดี (`mac_codes_in_thai`, `ape_tag_layout`, `wav_head_skips_list_chunk`, `mac_dll_loads_and_reports_version`)
  - **ควรเติม:** เทส `has_ape_tag` + `append_tag` บนไฟล์ชั่วคราว, เคส `ape_tag` ที่ทุก item ถูกกรองทิ้ง, และ `read_wav_head` กรณีข้อมูลเสีย/บิตไม่รองรับ/`fmt ` ใหญ่เกินเพดาน

---

### 7. Actionable Checklist (สำหรับส่งต่อให้แคลร์แก้)

- [ ] **[P1]** ห่อ `HMODULE` ด้วย Drop Guard (`LibHandle`) ใน `load_lib` และห่อ compressor handle `h` ด้วย Drop Guard ใน `run()` (`ape.rs`) + เติม `let _ = reader.join();` ที่ L258, L266
- [ ] **[P1]** แก้ `.unwrap()` ทั้ง 3 จุดใน `ape.rs` (L227, L238, L250) แล้วลบ `#![allow(clippy::unwrap_used)]` ที่หัวไฟล์ออก
- [ ] **[P1]** จำกัดขนาด `fmt ` chunk (เช่น ≤ 65536 ไบต์) ใน `read_wav_head` (`ape.rs` L193)
- [ ] **[P1]** เปลี่ยน `other: String` ใน `reader` (`ape.rs` L230) เป็น `VecDeque<String>` เก็บไม่เกิน 60 บรรทัดท้าย
- [ ] **[P2]** ใช้ slice pattern `[s0, s1]` แทน `plan.steps[0]`/`[1]`, คืน `Vec::new()` เมื่อ `sorted.is_empty()` ใน `ape_tag`, และเติมเทสใน `ape_tests.rs`

**คำสั่งตรวจยืนยันหลังแก้ (ต้องผ่าน 0 warning):**
```powershell
cargo fmt --check
cargo clippy --all-targets --all-features -- -D warnings
cargo test --all-features
cargo audit
```

---

### 8. มุมมองที่อาจตกหล่น & ไอเดียต่อยอด (Blind Spots & Nice-to-Have)

1. **`ape_tag` กับขนาดแท็กรวม (เช่น แนบรูปปกใหญ่หลาย MB) และจำนวนช่องซ้ำ:**
   - ตามสเปก APEv2 ชื่อ key เป็น case-insensitive (`Title` กับ `title` ถือเป็นช่องเดียวกัน ห้ามซ้ำ) และขนาดแท็กรวมไม่ควรเกิน 8 MB — ตอนนี้ `ape_tag` ยังไม่ได้ตัด key ซ้ำ (case-insensitive) และถ้าส่งรูปปกขนาดใหญ่มาแนบจะเขียนลงไปตรงๆ (สำหรับปกที่ผ่านการย่อแล้วไม่เกินไม่กี่ร้อย KB จึงปลอดภัยดีค่ะ)
2. **`has_ape_tag` กับไฟล์ที่มี ID3v1 tag ต่อท้าย APEv2:**
   - ใน `ape.rs` L66 `has_ape_tag` ตรวจเฉพาะ 32 ไบต์สุดท้ายของไฟล์ (`SeekFrom::End(-32)`) ซึ่งตรงกับไฟล์ `.ape` / `.wv` / `.tak` ที่สร้างใหม่ 100% แต่ถ้าไฟล์เก่าจากภายนอกมี ID3v1 (128 ไบต์) ปิดท้ายหลัง APEv2 จะมองไม่เห็น APEv2 ที่อยู่ก่อน ID3v1 (เจอน้อยมากในไฟล์ lossless ยุคใหม่ แค่โน้ตไว้เผื่อเจอค่ะ)

---

## ชุดที่ 2: `delay.rs`, `delay_tests.rs`, `loudness.rs`, `loudness_tests.rs`

- **วันที่ตรวจ:** 15 ธันวาคม 2026
- **สรุปความรุนแรงที่พบ:** 🔴 P0: **0** | 🟠 P1: **3** | 🟡 P2: **4** | ⚪ สงสัย: **0**
- **ขอบเขตไฟล์ที่ตรวจ (4 ไฟล์):**
  1. [delay.rs](file:///D:/movie-shelf/src-tauri/src/audio/delay.rs) (`src-tauri/src/audio/delay.rs` — 331 บรรทัด)
  2. [delay_tests.rs](file:///D:/movie-shelf/src-tauri/src/audio/delay_tests.rs) (`src-tauri/src/audio/delay_tests.rs` — 157 บรรทัด)
  3. [loudness.rs](file:///D:/movie-shelf/src-tauri/src/audio/loudness.rs) (`src-tauri/src/audio/loudness.rs` — 207 บรรทัด)
  4. [loudness_tests.rs](file:///D:/movie-shelf/src-tauri/src/audio/loudness_tests.rs) (`src-tauri/src/audio/loudness_tests.rs` — 34 บรรทัด)

---

### 1. สรุปบริบทโค้ด

กลุ่มนี้เป็นโมดูลประมวลผลสัญญาณเสียง (DSP) ด้วย Rust ล้วน:
- `delay.rs` ตัวช่วยหาดีเลย์เสียงด้วย cross-correlation ผ่าน FFT (`realfft`) เทียบ 3 ช่วง (ต้น กลาง ท้าย) พร้อมลองคู่ความเร็ว PAL/NTSC (25 ↔ 23.976, 24 ↔ 23.976), สร้างข้อมูลคลื่นเสียง (`delay_view`), และทำไฟล์ MKV ลองฟัง 20 วินาที (`delay_preview`)
- `loudness.rs` ตัววัดความดังมาตรฐาน EBU R128 (ITU-R BS.1770-4) ด้วย Rust ล้วน (ตัวกรอง K-weighting อันดับ 4, ปัด subnormal เป็นศูนย์กัน CPU ช้า, polyphase true peak 4×, Momentary / Integrated LUFS / LRA) แทน `ffmpeg ebur128` ที่ช้ากว่าหลายสิบเท่า
- `delay_tests.rs` และ `loudness_tests.rs` ชุดเทสเทียบผล FFT ใหม่กับตัวเดิม, ทดสอบไฟล์ดีเลย์จริง -120ms และ PAL 25fps, และทดสอบระดับอ้างอิง EBU Tech 3341

---

### 2. คะแนนภาพรวม: **8.8 / 10**

| ไฟล์ | คะแนน | จุดเด่น / เหตุผลหลัก |
| :--- | :---: | :--- |
| `loudness.rs` + `loudness_tests.rs` | **9.0 / 10** | งาน DSP สะอาดและแม่นยำมาก ปัด subnormal โดยไม่ต้องใช้ `unsafe` มี `.unwrap()` ค้างแค่ 1 จุดที่เปลี่ยนเป็น `f64::total_cmp` ได้ทันที |
| `delay.rs` + `delay_tests.rs` | **8.6 / 10** | แยกทุกคำสั่งเข้า `spawn_blocking` มีเทสเทียบ `realfft` กับ FFT เดิมและไฟล์จริง มี `.unwrap()` ค้างแค่ 1 จุดและจุด validate พารามิเตอร์ `delay_view` |

---

### 3. ตารางสรุปด่าน 1 ถึง 7

| ด่าน | หัวข้อตรวจ | สถานะ | สรุปสั้น |
| :---: | :--- | :---: | :--- |
| **1** | ความถูกต้อง & Edge Cases | **มีปัญหา** | `delay_view` ไม่ validate `speed` (`p[0] > 0.0`) และไม่ clamp `len`; `delay::hms(59.9999)` ปัดเป็น `:60.000`; `R128::new` เก็บ `rate` โดยไม่ `.max(1)` |
| **2** | ความปลอดภัยจาก Panic & Error Handling | **มีปัญหา** | `delay.rs` (L281) และ `loudness.rs` (L192) มี `.unwrap()` ค้างไฟล์ละ 1 จุด (เอาออกได้ทันทีทั้งคู่) |
| **3** | ความปลอดภัยด้านระบบ (Security / I/O) | **ผ่าน** | ไม่แตะไฟล์หนังเดิม ไฟล์ลองฟังเก็บใน `tmp` และลบรอบเก่าทิ้งอัตโนมัติ |
| **4** | การทำงานพร้อมกัน & UI Thread (Tauri) | **ผ่าน** | `delay_find`, `delay_view`, `delay_preview` ใช้ `async fn` + `spawn_blocking` ครบทั้งหมด |
| **5** | ประสิทธิภาพ & หน่วยความจำ | **ผ่าน (มี P1 จาก validation)** | `realfft` และ `R128` (ปัด subnormal + fast-path true peak) เร็วมาก; แค่ต้อง clamp `len` ใน `delay_view` กันจองแรมเกินจำเป็น |
| **6** | โครงสร้าง, Idiomatic Rust & Maintainability | **ผ่าน** | โค้ดอ่านง่าย สูตรคณิตศาสตร์มีคอมเมนต์อ้างอิงสเปกชัดเจน |
| **7** | คุณภาพของเทส (Test Audit) | **ผ่าน (มีจุดเติมเล็กน้อย)** | `delay_tests.rs` แน่นมาก; `loudness_tests.rs` ควรเติมเทส 5.1 surround และ LRA > 0 |

---

### 4. บั๊กจริงและจุดเสี่ยง (P0 และ P1)

> ชุดนี้ไม่พบ 🔴 **P0** — พบ 🟠 **P1** จำนวน **3 รายการ**

#### 1) [🟠 P1] `delay.rs` มี `.unwrap()` ค้าง 1 จุด (ลบ `#![allow(clippy::unwrap_used)]` ได้ทั้งไฟล์)
- **ตำแหน่ง:** [delay.rs](file:///D:/movie-shelf/src-tauri/src/audio/delay.rs#L6), [L281](file:///D:/movie-shelf/src-tauri/src/audio/delay.rs#L281)
- **สาเหตุ:** L281 เขียน `base.file_stem().unwrap()` ทำให้ทั้งไฟล์ต้องติด `#![allow(clippy::unwrap_used)]`
- **ทางแก้:** เปลี่ยนเป็น `.ok_or("สร้างชื่อไฟล์ลองฟังไม่ได้")?` แล้วลบ `#![allow(clippy::unwrap_used)]` ที่ L6 ออก

#### 2) [🟠 P1] `delay_view` ไม่ validate `speed` และไม่ clamp `len` ที่รับจาก IPC (`delay.rs`)
- **ตำแหน่ง:** [delay.rs](file:///D:/movie-shelf/src-tauri/src/audio/delay.rs#L222-L227), [L317-L320](file:///D:/movie-shelf/src-tauri/src/audio/delay.rs#L317-L320)
- **สาเหตุ:** ใน `delay_view` มีการ clamp `margin.clamp(0.5, 10.0)` ไว้แล้วที่ L319 แต่ไม่ได้ clamp `len` และไม่ได้ตรวจ `speed` (`p[1] / p[0]`) — หากส่ง `speed: Some([0.0, 25.0])` จะได้ `Infinity` และหากส่ง `len` ใหญ่มากจะถอดเสียงและจอง buffer ขนาดใหญ่เกินจำเป็น
- **ทางแก้:** Clamp `len.clamp(0.5, 120.0)` และกรอง `speed.filter(|p| p[0].is_finite() && p[1].is_finite() && p[0] > 0.0 && p[1] > 0.0)`

#### 3) [🟠 P1] `loudness.rs` มี `.unwrap()` ค้าง 1 จุด (ลบ `#![allow(clippy::unwrap_used)]` ได้ทั้งไฟล์)
- **ตำแหน่ง:** [loudness.rs](file:///D:/movie-shelf/src-tauri/src/audio/loudness.rs#L9), [L192](file:///D:/movie-shelf/src-tauri/src/audio/loudness.rs#L192)
- **สาเหตุ:** L192 เขียน `l.sort_by(|a, b| a.partial_cmp(b).unwrap());` ทำให้ทั้งไฟล์ต้องติด `#![allow(clippy::unwrap_used)]`
- **ทางแก้:** เปลี่ยนเป็น `l.sort_by(f64::total_cmp);` (มาตรฐาน Rust std ที่ไม่ panic) แล้วลบ `#![allow(clippy::unwrap_used)]` ที่ L9 ออกได้เลย

---

### 5. จุดปรับสไตล์และโครงสร้าง (P2)

1. **[🟡 P2] `delay::hms` อาจพิมพ์ `:60.000` เมื่อวินาทีใกล้ 60** — [delay.rs](file:///D:/movie-shelf/src-tauri/src/audio/delay.rs#L243-L246)
   - เช่น `hms(59.9999)` ได้ `"00:00:60.000"` แทน `"00:01:00.000"` ควรปัดเป็นมิลลิวินาทีก่อน (`let ms = (t.max(0.0) * 1000.0).round() as u64;`) เหมือน `chapters::hms`
2. **[🟡 P2] `R128::new` เก็บ `rate` ตัวเดิมแทน `rate.max(1)`** — [loudness.rs](file:///D:/movie-shelf/src-tauri/src/audio/loudness.rs#L81), [L106](file:///D:/movie-shelf/src-tauri/src/audio/loudness.rs#L106), [L167](file:///D:/movie-shelf/src-tauri/src/audio/loudness.rs#L167)
   - L81 ป้องกันไว้ด้วย `let fs = rate.max(1) as f64;` แต่ L106 เก็บ `rate` ตรงๆ ทำให้หากส่ง `rate = 0` จะหาร 0 ที่ L167 ควรเก็บ `rate: rate.max(1)`
3. **[🟡 P2] เติมเทส 5.1 surround, LRA > 0, และ `rate = 96_000`/`192_000` ใน `loudness_tests.rs`** — [loudness_tests.rs](file:///D:/movie-shelf/src-tauri/src/audio/loudness_tests.rs)
4. **[🟡 P2] เติมเทส `hms(59.9999)` และ validation ของ `speed` ใน `delay_tests.rs`** — [delay_tests.rs](file:///D:/movie-shelf/src-tauri/src/audio/delay_tests.rs)

---

### 6. จุดโหว่ของเทส (Test Audit)

- **`delay_tests.rs`:** แน่นมาก ทั้งเทียบ `realfft` กับ FFT เดิมและทดสอบกับไฟล์ดีเลย์จริง + PAL 25fps พร้อมรองรับ `MOVIE_SHELF_SKIP_MEDIA=1`
- **`loudness_tests.rs`:** ทดสอบไซน์อ้างอิง EBU Tech 3341, LFE, และ subnormal flush ได้ดี ควรเติมเคส 5.1 surround (น้ำหนักช่อง `SL`/`SR` = 1.41), เสียงที่ดังสลับเบา (LRA > 0), `rate = 96_000` / `192_000`, และเคส 0 เฟรม

---

### 7. Actionable Checklist (สำหรับส่งต่อให้แคลร์แก้)

- [ ] **[P1]** แก้ `base.file_stem().unwrap()` ใน `delay.rs` L281 แล้วลบ `#![allow(clippy::unwrap_used)]`
- [ ] **[P1]** Clamp `len` และ validate `speed` (`p[0] > 0.0`) ใน `delay_view` (`delay.rs` L223, L319)
- [ ] **[P1]** เปลี่ยน `l.sort_by(|a, b| a.partial_cmp(b).unwrap())` เป็น `l.sort_by(f64::total_cmp)` ใน `loudness.rs` L192 แล้วลบ `#![allow(clippy::unwrap_used)]`
- [ ] **[P2]** แก้ `delay::hms` ให้ปัดมิลลิวินาทีก่อนหาร และเก็บ `rate: rate.max(1)` ใน `R128::new`

**คำสั่งตรวจยืนยันหลังแก้ (ต้องผ่าน 0 warning):**
```powershell
cargo fmt --check
cargo clippy --all-targets --all-features -- -D warnings
cargo test --all-features
cargo audit
```

---

### 8. มุมมองที่อาจตกหล่น & ไอเดียต่อยอด (Blind Spots & Nice-to-Have)

1. **`delay_preview` กับเสียงที่ต้องปรับความเร็ว (`speed` เช่น PAL 25fps → 23.976fps):**
   - ใน `delay_find` หาคู่ความเร็ว `speed` ให้ผู้ใช้ได้แล้วอย่างแม่นยำ แต่ใน `delay_preview` (L249-L256) ส่งแค่ `--sync {tid}:{delay_ms}` เข้า `mkvmerge` โดยยังไม่ได้ส่ง `--sync {tid}:{delay_ms},{to}/{from}` (หรือ stretch factor ของ `mkvmerge`) ทำให้ถ้าไฟล์เสียงใหม่เป็น PAL 25fps ตอนกด "ลองฟัง 20 วินาที" เสียงช่วงท้ายของ 20 วินาทีจะเริ่มเหลื่อมไปเกือบ 1 วินาทีแล้วค่ะ (ถ้าส่ง `speed` เข้า `preview_args` เป็น `--sync {tid}:{delay},{num}/{den}` จะลองฟัง PAL ได้ตรงเป๊ะเลย!)
2. **ทั้ง `audio/` root ปลด `#![allow(clippy::unwrap_used)]` ได้ครบ 100% ง่ายมาก:**
   - ทั้ง `ape.rs` (3 จุด), `delay.rs` (1 จุด), `loudness.rs` (1 จุด) รวมกันมี `.unwrap()` ค้างแค่ 5 จุดที่แก้ได้ในไม่กี่บรรทัด เก็บทีเดียวปลดได้ครบทุกไฟล์ใน `audio/` root เลยค่ะ

