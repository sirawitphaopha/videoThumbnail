# รายงานการตรวจโค้ด Rust — โมดูล `audio/audiograph/`

> BUGS ข้อ 601.11 (docs/bugs/BUGS-600-699.md) · ⏳ แคลร์ยังไม่ได้ประเมินกับโค้ด ประเมินทีละข้อก่อนแก้ แล้วจดผลในไฟล์นี้

> รายงานสะสมผลการตรวจโค้ดในโฟลเดอร์ `src-tauri/src/audio/audiograph/` (9 ไฟล์ · แบ่งเป็นชุดที่ 3 และชุดที่ 4 ของกลุ่ม `audio/`)

### เกณฑ์ระดับความรุนแรงของ Bug (Severity)
| ระดับ | ความหมาย | แนวทางจัดการ |
| :---: | :--- | :--- |
| 🔴 **P0 (วิกฤต)** | ข้อมูลหายหรือเสียจริง / โปรแกรมแครชทันทีจากอินพุตหรือการใช้งานปกติ / ช่องโหว่ความปลอดภัยจริง | **ต้องแก้ทันที** ห้ามปล่อยผ่าน |
| 🟠 **P1 (สูง)** | ผลลัพธ์ผิดในเคสที่เจอได้จริง / โปรแกรมค้าง / ช้าหรือกินแรมจนใช้งานไม่ได้ / `.unwrap()` ในโค้ดหลักที่พึ่งเงื่อนไขยาก | **ควรแก้ก่อนปล่อยเวอร์ชัน** |
| 🟡 **P2 (ปานกลาง/ต่ำ)** | สไตล์ / ความอ่านง่าย / ประสิทธิภาพเล็กน้อย / `.unwrap()` ในไฟล์เทส / เคสขอบที่เกิดยาก | **ปรับปรุงเมื่อสะดวก** |
| ⚪ **สงสัย** | ยังไม่เห็นโค้ดปลายทางที่ถูกเรียก ต้องตรวจไฟล์อื่นเพิ่มเพื่อยืนยัน | **ตรวจเพิ่มก่อนตัดสินใจแก้** |

### สรุปภาพรวมทั้งหมด (ครบ 100%: 2 ชุด / 9 ไฟล์ใน `audio/audiograph/`)
| ชุด | ไฟล์ที่ตรวจ | คะแนน | 🔴 P0 | 🟠 P1 | 🟡 P2 | ⚪ สงสัย |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: |
| **1 (ชุด 3)** | `mod.rs`, `cache.rs`, `decode.rs`, `dsp.rs`, `range.rs` | **8.8 / 10** | 0 | 4 | 5 | 0 |
| **2 (ชุด 4)** | `play.rs`, `play_tests.rs`, `save.rs`, `tests.rs` | **8.8 / 10** | 0 | 2 | 5 | 0 |
| **รวม** | **ครบทั้ง 7 ไฟล์หลัก + 2 ไฟล์เทส (9 / 9 ไฟล์)** | **8.80 / 10** | **0** | **6** | **10** | **0** |

---

## ชุดที่ 1 (ชุด 3): `mod.rs`, `cache.rs`, `decode.rs`, `dsp.rs`, `range.rs`

- **วันที่ตรวจ:** 15 ธันวาคม 2026
- **สรุปความรุนแรงที่พบ:** 🔴 P0: **0** | 🟠 P1: **4** | 🟡 P2: **5** | ⚪ สงสัย: **0**
- **ขอบเขตไฟล์ที่ตรวจ (5 ไฟล์):**
  1. [mod.rs](file:///D:/movie-shelf/src-tauri/src/audio/audiograph/mod.rs) (`src-tauri/src/audio/audiograph/mod.rs` — 462 บรรทัด)
  2. [cache.rs](file:///D:/movie-shelf/src-tauri/src/audio/audiograph/cache.rs) (`src-tauri/src/audio/audiograph/cache.rs` — 119 บรรทัด)
  3. [decode.rs](file:///D:/movie-shelf/src-tauri/src/audio/audiograph/decode.rs) (`src-tauri/src/audio/audiograph/decode.rs` — 98 บรรทัด)
  4. [dsp.rs](file:///D:/movie-shelf/src-tauri/src/audio/audiograph/dsp.rs) (`src-tauri/src/audio/audiograph/dsp.rs` — 306 บรรทัด)
  5. [range.rs](file:///D:/movie-shelf/src-tauri/src/audio/audiograph/range.rs) (`src-tauri/src/audio/audiograph/range.rs` — 98 บรรทัด)
  - *หมายเหตุ:* `play.rs`, `play_tests.rs`, `save.rs`, `tests.rs` อยู่ในชุด 4

---

### 1. สรุปบริบทโค้ด

กลุ่มนี้เป็นแกนหลักของหน้า **กราฟเสียง (Audio Graph)** แบบอ่านอย่างเดียว:
- `mod.rs` อ่านข้อมูลแทร็กเสียง (`info`, `parse_info`), รันภาพรวมทั้งเรื่อง (`overview`, `graph_overview`), คำสั่งซูม (`graph_window`), ความถี่เฉลี่ย (`graph_psd`), จัดการแคช (`graph_cache_info`, `graph_cache_clear`), และบันทึกรูป/ตาราง (`graph_save`)
- `cache.rs` ระบบแคช 2 ชั้น: `MemCache` (LRU 20 ไฟล์ใน RAM) และดิสก์แคช `graphcache/` (จำกัด 300 MB ลบอันที่ไม่ได้ใช้นานสุดก่อน)
- `decode.rs` สตรีมเสียง PCM `f32le` จาก `ffmpeg` ผ่าน pipe พร้อมแยกเธรดอ่าน stderr และรองรับ `stop()`
- `dsp.rs` เครื่องยนต์ FFT (`realfft` + Hann window) และ `Analyzer` ที่คำนวณรูปคลื่น (peak/min/RMS), สเปกโตรแกรม (Lin/Log), เสียงแตก (`clips`), และช่วงเงียบ (`silences`) ในรอบอ่านเดียว
- `range.rs` อ่านเฉพาะช่วงที่ซูม (`window_read` แบบกึ่งกลางหน้าต่าง FFT + รองรับ `nospec` ประหยัดแรม) และคำนวณ PSD เฉลี่ยหลายเส้นรวม Mid/Side (`psd`)

---

### 2. คะแนนภาพรวม: **8.8 / 10**

| ไฟล์ | คะแนน | จุดเด่น / เหตุผลหลัก |
| :--- | :---: | :--- |
| `dsp.rs` | **9.3 / 10** | งาน DSP สะอาดมาก ปลอด `.unwrap()` และ `unsafe` ใช้ `realfft` + `centered()` แก้ปัญหาขอบดำตอนซูมได้ดีมาก |
| `cache.rs` | **9.1 / 10** | LRU MemCache + disk cache + prune 300 MB สั้น กระชับ ปลอด `.unwrap()` และไม่มี P1 |
| `range.rs` | **9.0 / 10** | รองรับ `nospec` ประหยัดแรม, Mid/Side PSD, และช่วงสั้นกว่าขนาด FFT (`short`) ได้ดี ปลอด `.unwrap()` และไม่มี P1 |
| `mod.rs` | **8.3 / 10** | ปลอด `.unwrap()` มี generation counter กันงานซ้อนดีมาก มีแค่ 3 คำสั่ง sync I/O กับ `cache_key` นอก `spawn_blocking` |
| `decode.rs` | **8.2 / 10** | กระชับ มี `.unwrap()` ค้าง 2 จุดและยังไม่เช็ค `ch == 0` |

---

### 3. ตารางสรุปด่าน 1 ถึง 7

| ด่าน | หัวข้อตรวจ | สถานะ | สรุปสั้น |
| :---: | :--- | :---: | :--- |
| **1** | ความถูกต้อง & Edge Cases | **มีปัญหา** | `decode.rs` ไม่เช็ค `ch == 0` (หารศูนย์ panic); `parse_info` ไม่กรอง `sample_rate > 0`; `range.rs` ไม่เช็ค `t0`/`t1` `is_finite()` |
| **2** | ความปลอดภัยจาก Panic & Error Handling | **มีปัญหา** | `decode.rs` มี `.unwrap()` ค้าง 2 จุด (L47, L72) — อีก 4 ไฟล์ปลอด `.unwrap()` 100% |
| **3** | ความปลอดภัยด้านระบบ (Security / I/O) | **ผ่าน** | อ่านอย่างเดียว ไม่แตะไฟล์หนังเดิม; `graph_save` ใช้ `write_out` (ตรวจในชุด 4) |
| **4** | การทำงานพร้อมกัน & UI Thread (Tauri) | **มีปัญหา** | `graph_cache_info`, `graph_cache_clear`, `graph_save` เป็น sync I/O บน Main Thread; `graph_overview` เรียก `cache_key` (`fs::metadata`) ก่อนเข้า `spawn_blocking` |
| **5** | ประสิทธิภาพ & หน่วยความจำ | **ผ่าน** | มี `MemCache` 20 ไฟล์, `nospec` ประหยัดแรม, และใช้ `R128` ใน Rust แทน `ffmpeg ebur128` |
| **6** | โครงสร้าง, Idiomatic Rust & Maintainability | **ผ่าน (มี P2 เล็กน้อย)** | แยกไฟล์ย่อยชัดเจน (`cache`, `decode`, `dsp`, `range`) อ่านง่ายมาก |
| **7** | คุณภาพของเทส (Test Audit) | **ตรวจไม่ได้เพราะไม่มีไฟล์** | ไฟล์เทส `tests.rs` และ `play_tests.rs` อยู่ในชุด 4 |

---

### 4. บั๊กจริงและจุดเสี่ยง (P0 และ P1)

> ชุดนี้ไม่พบ 🔴 **P0** — พบ 🟠 **P1** จำนวน **4 รายการ** (`cache.rs`, `dsp.rs`, `range.rs` ปลอดทั้ง P0 และ P1)

#### 1) [🟠 P1] 3 คำสั่ง `#[tauri::command]` แบบ sync ทำ File I/O บน Main UI Thread (`mod.rs`)
- **ตำแหน่ง:**
  - `graph_cache_info` ที่ [mod.rs](file:///D:/movie-shelf/src-tauri/src/audio/audiograph/mod.rs#L224-L227)
  - `graph_cache_clear` ที่ [mod.rs](file:///D:/movie-shelf/src-tauri/src/audio/audiograph/mod.rs#L230-L242)
  - `graph_save` ที่ [mod.rs](file:///D:/movie-shelf/src-tauri/src/audio/audiograph/mod.rs#L434-L442)
- **สาเหตุ:** ทั้ง 3 คำสั่งรันบน Main UI Thread — `graph_cache_info`/`graph_cache_clear` เดินอ่าน/ลบไฟล์ใน `graphcache/` และ `graph_save` ถอดรหัส base64 PNG ขนาดใหญ่ + เขียนไฟล์ลงดิสก์ (ซึ่งอาจเป็น HDD ที่หลับอยู่หรือ NAS)
- **ทางแก้:** เปลี่ยนทั้ง 3 คำสั่งเป็น `pub async fn` แล้วห่อด้วย `tauri::async_runtime::spawn_blocking`

#### 2) [🟠 P1] `graph_overview` เรียก `cache_key` (`fs::metadata`) นอก `spawn_blocking` (`mod.rs`)
- **ตำแหน่ง:** [mod.rs](file:///D:/movie-shelf/src-tauri/src/audio/audiograph/mod.rs#L339-L353)
- **สาเหตุ:** L341 เรียก `cache_key(Path::new(&path), track)` ซึ่งเรียก `std::fs::metadata(path)` บน async runtime thread โดยตรงก่อนจะเข้า `spawn_blocking` — หากไฟล์อยู่บนไดรฟ์ที่หลับอยู่หรือ network share จะบล็อก worker thread ของ Tokio
- **ทางแก้:** ย้าย `cache_key` (และการเช็ค `disk_load`) เข้าไปอยู่ใน `spawn_blocking`

#### 3) [🟠 P1] `decode.rs` มี `.unwrap()` ค้าง 2 จุด (ลบ `#![allow(clippy::unwrap_used)]` ได้ทั้งไฟล์)
- **ตำแหน่ง:** [decode.rs](file:///D:/movie-shelf/src-tauri/src/audio/audiograph/decode.rs#L3), [L47](file:///D:/movie-shelf/src-tauri/src/audio/audiograph/decode.rs#L47), [L72](file:///D:/movie-shelf/src-tauri/src/audio/audiograph/decode.rs#L72)
- **สาเหตุ:** L47 (`child.stderr.take().unwrap()`) และ L72 (`child.stdout.take().unwrap()`) ทำให้ไฟล์นี้เป็นไฟล์เดียวในชุด 3 ที่ยังติด `#![allow(clippy::unwrap_used)]`
- **ทางแก้:** เปลี่ยนทั้ง 2 จุดเป็น `.ok_or("อ่านท่อของ ffmpeg ไม่ได้")?` แล้วลบ `#![allow(clippy::unwrap_used)]` ที่ L3 ออก

#### 4) [🟠 P1] `decode()` ไม่ตรวจสอบ `ch == 0` ก่อนหารด้วย `frame_bytes` (`decode.rs`)
- **ตำแหน่ง:** [decode.rs](file:///D:/movie-shelf/src-tauri/src/audio/audiograph/decode.rs#L75), [L82](file:///D:/movie-shelf/src-tauri/src/audio/audiograph/decode.rs#L82)
- **สาเหตุ:** `let frame_bytes = ch * 4;` แล้วนำไปหาร `carry.len() / frame_bytes` — หากถูกเรียกด้วย `ch == 0` จะ panic หารด้วยศูนย์ทันที (แม้ `parse_info` ปัจจุบันจะบังคับ `ch >= 1` แต่ `decode` ควรกันไว้ในตัวเอง)
- **ทางแก้:** เพิ่ม `if ch == 0 { return Err("จำนวนช่องเสียงเป็น 0".into()); }` ที่ต้นฟังก์ชัน `decode`

---

### 5. จุดปรับสไตล์และโครงสร้าง (P2)

1. **[🟡 P2] `parse_info` ไม่กรอง `sample_rate > 0`** — [mod.rs](file:///D:/movie-shelf/src-tauri/src/audio/audiograph/mod.rs#L124)
   - เปลี่ยนเป็น `num::<u32>(st, "sample_rate").filter(|r| *r > 0).unwrap_or(48000)` กันกรณี `sample_rate` ในไฟล์เป็น 0 แล้วไปหารศูนย์ใน `overview`/`range`/`dsp`
2. **[🟡 P2] `disk_save` ใช้ชื่อไฟล์ชั่วคราว `.tmp` คงที่** — [cache.rs](file:///D:/movie-shelf/src-tauri/src/audio/audiograph/cache.rs#L42)
   - ใส่ `unique()` ในชื่อไฟล์ชั่วคราวกันชนกันหากมีการเซฟแคชของ key เดียวกันพร้อมกัน
3. **[🟡 P2] `Analyzer::new` ควรบังคับ `cols.max(1)` และ `n_fft.max(2)`** — [dsp.rs](file:///D:/movie-shelf/src-tauri/src/audio/audiograph/dsp.rs#L114), [L199](file:///D:/movie-shelf/src-tauri/src/audio/audiograph/dsp.rs#L199)
   - ป้องกัน `self.cols - 1` underflow และ `% self.n_fft` หารศูนย์ในระดับ struct เอง
4. **[🟡 P2] `window_read` หารด้วย `spec_cols = 0.0` เมื่อ `full = true` และ `nospec = true`** — [range.rs](file:///D:/movie-shelf/src-tauri/src/audio/audiograph/range.rs#L17-L19)
   - เปลี่ยน L19 เป็น `if full && spec_cols > 0 { ... } else { 3 }` แทนที่จะปล่อยให้ได้ `Infinity` แล้วพึ่ง `.clamp(3, 64)`
5. **[🟡 P2] `window_read` และ `psd` ไม่เช็ค `t0` / `t1` `is_finite()`** — [range.rs](file:///D:/movie-shelf/src-tauri/src/audio/audiograph/range.rs#L12), [L39](file:///D:/movie-shelf/src-tauri/src/audio/audiograph/range.rs#L39)
   - หากได้รับ `NaN`/`Infinity` จาก IPC จะส่ง `-ss NaN` ให้ `ffmpeg` ควรตรวจสอบก่อนเรียก `decode`

---

### 6. จุดโหว่ของเทส (Test Audit)

- ไฟล์เทส `audiograph/tests.rs` และ `audiograph/play_tests.rs` อยู่ในขอบเขตของ **ชุด 4** (จะสรุปผล Test Audit ของทั้งโมดูลในชุดถัดไป)

---

### 7. Actionable Checklist (สำหรับส่งต่อให้แคลร์แก้)

- [ ] **[P1]** เปลี่ยน `graph_cache_info`, `graph_cache_clear`, `graph_save` (`mod.rs`) เป็น `async fn` + `spawn_blocking` และย้าย `cache_key` ใน `graph_overview` เข้า `spawn_blocking`
- [ ] **[P1]** แก้ `.unwrap()` ทั้ง 2 จุดใน `decode.rs` (L47, L72) แล้วลบ `#![allow(clippy::unwrap_used)]` ที่หัวไฟล์ออก
- [ ] **[P1]** เช็ค `if ch == 0` ที่ต้น `decode()` (`decode.rs`)
- [ ] **[P2]** กรอง `sample_rate > 0` ใน `parse_info` (`mod.rs` L124), กัน `spec_cols > 0` และ `is_finite()` ใน `range.rs`, และใส่ `unique()` ใน `.tmp` ของ `cache.rs`

**คำสั่งตรวจยืนยันหลังแก้ (ต้องผ่าน 0 warning):**
```powershell
cargo fmt --check
cargo clippy --all-targets --all-features -- -D warnings
cargo test --all-features
cargo audit
```

---

### 8. มุมมองที่อาจตกหล่น & ไอเดียต่อยอด (Blind Spots & Nice-to-Have)

1. **`graph_window` และ `graph_psd` แชร์ `WINDOW_GEN` ตัวเดียวกัน (`mod.rs` L392, L408):**
   - ตอนนี้ทั้ง `graph_window` (ซูมดูคลื่น/สเปกโตรแกรม) และ `graph_psd` (กราฟความถี่เฉลี่ย Plot Spectrum) ใช้ `WINDOW_GEN` ตัวเดียวกัน ซึ่งหมายความว่าถ้าหน้าจอเปิดทั้งสองกราฟพร้อมกันแล้วผู้ใช้ซูมช่วงใหม่ การเรียก `graph_psd` จะไปยกเลิก `graph_window` (หรือกลับกัน) หากหน้าจอเรียกทั้งคู่พร้อมกันควรแยกเป็น `WINDOW_GEN` กับ `PSD_GEN` ค่ะ
2. **`decode.rs` ยังเก็บโค้ด `loudness: bool` (`ebur128` ของ ffmpeg) ไว้ทั้งที่ `overview` ย้ายมาใช้ `R128` ใน Rust แล้ว:**
   - ใน `mod.rs` L272, `range.rs` L27, L88 ส่ง `loudness = false` ทั้งหมดแล้ว (เหลือไว้เผื่อเทสเทียบ `loudness_matches_ffmpeg` ในชุด 4) ถ้าไม่ได้ใช้ใน production แล้วถือว่าเก็บไว้ให้เทสเทียบความแม่นยำกับ `ffmpeg` ได้ดีมากค่ะ

---

## ชุดที่ 2 (ชุด 4): `play.rs`, `play_tests.rs`, `save.rs`, `tests.rs`

- **วันที่ตรวจ:** 15 ธันวาคม 2026
- **สรุปความรุนแรงที่พบ:** 🔴 P0: **0** | 🟠 P1: **2** | 🟡 P2: **5** | ⚪ สงสัย: **0**
- **ขอบเขตไฟล์ที่ตรวจ (4 ไฟล์):**
  1. [play.rs](file:///D:/movie-shelf/src-tauri/src/audio/audiograph/play.rs) (`src-tauri/src/audio/audiograph/play.rs` — 256 บรรทัด)
  2. [play_tests.rs](file:///D:/movie-shelf/src-tauri/src/audio/audiograph/play_tests.rs) (`src-tauri/src/audio/audiograph/play_tests.rs` — 70 บรรทัด)
  3. [save.rs](file:///D:/movie-shelf/src-tauri/src/audio/audiograph/save.rs) (`src-tauri/src/audio/audiograph/save.rs` — 43 บรรทัด)
  4. [tests.rs](file:///D:/movie-shelf/src-tauri/src/audio/audiograph/tests.rs) (`src-tauri/src/audio/audiograph/tests.rs` — 423 บรรทัด)

---

### 1. สรุปบริบทโค้ด

กลุ่มนี้เป็นระบบ **ถอดเสียงเพื่อเล่นในหน้ากราฟ**, **บันทึกไฟล์รูป/ตาราง**, และ **ชุดเทสทั้งหมดของ `audio/audiograph/`**:
- `play.rs` ถอดช่วงเสียงเป็น PCM `s16le` 48 kHz เพื่อเล่นในหน้ากราฟ รองรับเลือกตัวถอดตาม codec (`ffmpeg`, `flac`, `wvunpack`, `MACDll64.dll` ผ่าน FFI, `lame`, `Takc`) พร้อมล็อก `WHOLE` กันชน, เช็คที่ว่าง, และกวาดไฟล์ `play-*.wav` เหลือไม่เกิน 2 ไฟล์
- `save.rs` เขียนไฟล์รูป/ตารางแบบ atomic (`replace = true` เขียน `.tmp` แล้วย้ายทับ · `replace = false` ต่อท้าย `(2)` `(3)` ด้วย `create_new(true)` ไม่เขียนทับ)
- `play_tests.rs` และ `tests.rs` ชุดเทส 22 ฟังก์ชันครอบคลุม DSP, FFT, base64, R128 เทียบ ffmpeg, แคช 2 ชั้น, ซูมลึก, PSD Mid/Side, และการเล่นเสียง

---

### 2. คะแนนภาพรวม: **8.8 / 10**

| ไฟล์ | คะแนน | จุดเด่น / เหตุผลหลัก |
| :--- | :---: | :--- |
| `tests.rs` | **9.3 / 10** | ชุดเทสคุณภาพสูงมาก เทียบทั้ง `realfft` กับ FFT เดิม, base64 เดิม, `R128` กับ `ffmpeg ebur128` จริง, และเสียง 24-bit -110 dB |
| `save.rs` | **9.0 / 10** | สั้น กระชับ ปลอด `.unwrap()` และไม่มี P1 ใช้ `create_new(true)` กันเขียนทับได้ดี |
| `play_tests.rs` | **8.4 / 10** | เทส `fits`, `stream_args`, `temp_of`, `prune_play`, `whole_need` ชัดเจน |
| `play.rs` | **8.3 / 10** | ปลอด `.unwrap()` มี Drop Guard (`Lib`, `Dec`) สำหรับ FFI ครบและกัน `WHOLE` ชนกันได้ดี มีแค่จุดเสี่ยง stderr pipe deadlock และขอบเขต `want * align` ใน FFI |

---

### 3. ตารางสรุปด่าน 1 ถึง 7

| ด่าน | หัวข้อตรวจ | สถานะ | สรุปสั้น |
| :---: | :--- | :---: | :--- |
| **1** | ความถูกต้อง & Edge Cases | **ผ่าน (มี P2 เล็กน้อย)** | `play::hms(59.9999)` ปัดเป็น `0:60.000`; `graph_pcm` ไม่เช็ค `t0.is_finite()` |
| **2** | ความปลอดภัยจาก Panic & Error Handling | **ผ่าน** | ทั้ง `play.rs` และ `save.rs` ปลอด `.unwrap()` 100% และ `play.rs` มี Drop Guard ครบทั้ง `HMODULE` และ `Handle` |
| **3** | ความปลอดภัยด้านระบบ (Security / I/O / FFI) | **มีปัญหา** | `play::ape` (`unsafe`) ไม่จำกัดเพดาน `rate`, `align`, และ `want * align` ก่อนจอง buffer และใช้ pointer `.add(...)` |
| **4** | การทำงานพร้อมกัน & UI Thread (Tauri) | **มีปัญหา** | `play::to_pcm` และ `play::stream` อ่าน stdout จนจบก่อนอ่าน stderr (เสี่ยง pipe deadlock หากตัวถอดพ่น error มาก) และไม่ได้เรียก `kill_with_app` |
| **5** | ประสิทธิภาพ & หน่วยความจำ | **ผ่าน** | `prune_play` จำกัดไฟล์ WAV ชั่วคราวไว้ไม่เกิน 2 ไฟล์และเช็คที่ว่างก่อนถอด |
| **6** | โครงสร้าง, Idiomatic Rust & Maintainability | **ผ่าน** | โค้ดอ่านง่าย ชัดเจน แยกความรับผิดชอบดี |
| **7** | คุณภาพของเทส (Test Audit) | **ผ่าน (มี P2 เล็กน้อย)** | เทสครอบคลุมดีเยี่ยม มีแค่หลายเทสที่สร้าง temp dir โดยไม่มี Drop Guard |

---

### 4. บั๊กจริงและจุดเสี่ยง (P0 และ P1)

> ชุดนี้ไม่พบ 🔴 **P0** — พบ 🟠 **P1** จำนวน **2 รายการ** (อยู่ใน `play.rs`, `save.rs` ปลอดทั้ง P0 และ P1)

#### 1) [🟠 P1] `to_pcm` และ `stream` เสี่ยง stderr pipe deadlock และไม่ได้เรียก `kill_with_app` (`play.rs`)
- **ตำแหน่ง:** [play.rs](file:///D:/movie-shelf/src-tauri/src/audio/audiograph/play.rs#L60-L65), [L76-L83](file:///D:/movie-shelf/src-tauri/src/audio/audiograph/play.rs#L76-L83)
- **สาเหตุ:**
  - `to_pcm` spawn `ffmpeg` ด้วย `.stdout(Stdio::piped()).stderr(Stdio::piped())` แล้วอ่าน `stdout` จนจบ (`read_to_end`) ที่ L64 ก่อนเรียก `ff.wait_with_output()` ที่ L65 — เช่นเดียวกันใน `stream` ที่ spawn `flac`/`wvunpack` ด้วย `.stderr(Stdio::piped())` แต่ไม่อ่าน `stderr` จนกว่า `to_pcm` จะเสร็จ หากไฟล์เสียและตัวถอดพ่นข้อความลง stderr เกินขนาด pipe buffer (4–64 KB) process จะค้างรอเขียน stderr ขณะที่ Rust รออ่าน stdout (**classic pipe deadlock**)
  - ทั้งสองจุดไม่ได้เรียก `crate::app::winutil::kill_with_app(&child)` เหมือนส่วนอื่นของโปรแกรม
- **ทางแก้:** แยกเธรดอ่าน `stderr` (จำกัดขนาดไม่เกินไม่กี่ KB) พร้อมกันกับ `stdout` และเรียก `kill_with_app` หลัง spawn

#### 2) [🟠 P1] `play::ape` (`unsafe` FFI) ไม่จำกัดเพดาน `rate`, `align`, และขนาด `raw` ก่อนจอง buffer (`play.rs`)
- **ตำแหน่ง:** [play.rs](file:///D:/movie-shelf/src-tauri/src/audio/audiograph/play.rs#L134-L149)
- **สาเหตุ:** `let mut raw = vec![0u8; (want * align) as usize];` — หากไฟล์ `.ape` เสียและ `MACDll64.dll` คืน `rate` หรือ `align` ผิดปกติ (เช่น หลายล้าน) หรือเป็นไฟล์ 384 kHz 8 ช่อง 32-bit 30 วินาที (~368 MB) การคูณ `want * align` อาจ overflow หรือจองแรมมหาศาล และในลูป `unsafe { get(h, raw.as_mut_ptr().add((got_all * align) as usize), ...) }` หาก DLL คืน `got > want - got_all` จะไม่ถูกเช็ค
- **ทางแก้:** ตรวจสอบขอบเขต `rate <= 768_000`, `align <= 64`, ใช้ `checked_mul` และจำกัดขนาด `raw` สูงสุด (เช่น `<= 64 MiB`) และเช็ค `got <= want - got_all` ในลูป

---

### 5. จุดปรับสไตล์และโครงสร้าง (P2)

1. **[🟡 P2] `play::hms` อาจพิมพ์ `:60.000` เมื่อวินาทีใกล้ 60** — [play.rs](file:///D:/movie-shelf/src-tauri/src/audio/audiograph/play.rs#L35-L41)
   - เช่น `hms(59.9999)` ได้ `"0:60.000"` ซึ่ง `flac --skip=0:60.000` อาจไม่รับ ควรปัดเป็นมิลลิวินาทีก่อนหารเหมือน `chapters::hms`
2. **[🟡 P2] `graph_pcm` ไม่เช็ค `t0.is_finite()` และ `dur.is_finite()`** — [play.rs](file:///D:/movie-shelf/src-tauri/src/audio/audiograph/play.rs#L249)
   - หากส่ง `t0 = Infinity` จะส่ง `--skip=inf:00.000` ให้ตัวถอด ควรเช็ค `is_finite()` ก่อน
3. **[🟡 P2] `save::write_out_with` ใช้ชื่อ `.tmp-{pid}` คงที่เมื่อ `replace = true`** — [save.rs](file:///D:/movie-shelf/src-tauri/src/audio/audiograph/save.rs#L15)
   - ควรเติม `unique()` ในชื่อ `.tmp` กันชนกันหากบันทึกชื่อเดียวกันพร้อมกัน 2 คำขอ และในสาขา `replace = false` (L32-L36) หาก `create_new(true)` เจอ `AlreadyExists` สามารถวนเพิ่มเลข `i` ต่อแทนที่จะ error ทันที
4. **[🟡 P2] 9 เทสใน `tests.rs` และ `play_tests.rs` สร้าง temp dir โดยไม่มี Drop Guard** — [tests.rs](file:///D:/movie-shelf/src-tauri/src/audio/audiograph/tests.rs#L183), [L248](file:///D:/movie-shelf/src-tauri/src/audio/audiograph/tests.rs#L248), [L266](file:///D:/movie-shelf/src-tauri/src/audio/audiograph/tests.rs#L266), [L282](file:///D:/movie-shelf/src-tauri/src/audio/audiograph/tests.rs#L282), [L301](file:///D:/movie-shelf/src-tauri/src/audio/audiograph/tests.rs#L301), [L322](file:///D:/movie-shelf/src-tauri/src/audio/audiograph/tests.rs#L322), [L382](file:///D:/movie-shelf/src-tauri/src/audio/audiograph/tests.rs#L382), [L411](file:///D:/movie-shelf/src-tauri/src/audio/audiograph/tests.rs#L411), [play_tests.rs](file:///D:/movie-shelf/src-tauri/src/audio/audiograph/play_tests.rs#L55)
   - หาก assert ล้มกลางทางจะทิ้งโฟลเดอร์ชั่วคราวค้างใน `%TEMP%`
5. **[🟡 P2] `play_tests.rs` มี source-grep test (`include_str!("play.rs")`)** — [play_tests.rs](file:///D:/movie-shelf/src-tauri/src/audio/audiograph/play_tests.rs#L43-L50)
   - เปราะบางต่อการจัดฟอร์แมตหรือเปลี่ยนชื่อฟังก์ชัน

---

### 6. จุดโหว่ของเทส (Test Audit — ครอบคลุมทั้งโมดูล `audio/audiograph/`)

- **จุดแข็ง:** `tests.rs` และ `play_tests.rs` (22 เทสรวมกัน) แข็งแรงมาก เทสเทียบทั้ง FFT เดิม, base64 เดิม, `R128` กับ `ffmpeg ebur128`, 24-bit -110 dB, Mid/Side PSD, แคช 2 ชั้น, ซูมลึก, `nospec`, และ `write_out`
- **จุดที่ควรเติม:**
  1. ใส่ Drop Guard ให้ temp dir ใน `tests.rs` และ `play_tests.rs`
  2. เทส `hms(59.9999)` ใน `play_tests.rs`
  3. เทส `parse_info` เมื่อ `sample_rate == "0"` และ `decode` เมื่อ `ch == 0`

---

### 7. Actionable Checklist (สำหรับส่งต่อให้แคลร์แก้)

- [ ] **[P1]** แยกเธรดอ่าน stderr (จำกัดขนาด) และเรียก `kill_with_app` ใน `play::to_pcm` และ `play::stream` (`play.rs` L60, L76)
- [ ] **[P1]** จำกัดเพดาน `rate`, `align`, `want * align` (`checked_mul`) และเช็ค `got <= want - got_all` ใน `play::ape` (`play.rs` L134-L149)
- [ ] **[P2]** แก้ `play::hms` ให้ปัดมิลลิวินาทีก่อนหาร และเช็ค `t0.is_finite()` / `dur.is_finite()` ใน `graph_pcm`
- [ ] **[P2]** ใส่ `unique()` ใน `.tmp` ของ `save::write_out_with` และเพิ่ม Drop Guard ให้ temp dir ใน `tests.rs` / `play_tests.rs`

**คำสั่งตรวจยืนยันหลังแก้ (ต้องผ่าน 0 warning):**
```powershell
cargo fmt --check
cargo clippy --all-targets --all-features -- -D warnings
cargo test --all-features
cargo audit
```

---

### 8. มุมมองที่อาจตกหล่น & ไอเดียต่อยอด (Blind Spots & Nice-to-Have)

1. **`play.rs` กับ `ape.rs` โหลด `MACDll64.dll` แยกกันคนละไฟล์:**
   - ทั้ง `audio/ape.rs` (เข้ารหัส `.ape`) และ `audio/audiograph/play.rs` (ถอดรหัส `.ape`) ต่างเรียก `LoadLibraryExW` โหลด `MACDll64.dll` ใหม่ทุกครั้งที่เรียกฟังก์ชัน — โดยเฉพาะใน `play.rs` ที่หน้าจอขอเสียงทีละก้อนไม่กี่วินาที (`graph_pcm`) การโหลดและ `FreeLibrary` DLL ซ้ำทุกๆ 4–10 วินาทีขณะกดฟังเพลงจะมี overhead เล็กน้อย (ถ้าแคช `OnceLock<MacDll>` ไว้ในระดับ process จะลื่นขึ้นและไม่ต้องเขียน FFI loader ซ้ำ 2 ที่ค่ะ)
2. **การเก็บกวาด `graph_save` เมื่อผู้ใช้เลือกบันทึกในโฟลเดอร์ที่ยังไม่มีอยู่:**
   - ใน `save.rs` `write_out_with` ไม่ได้เรียก `create_dir_all(dir)` ก่อนสร้างไฟล์ (ปกติมาจาก Save Dialog ของ Windows ซึ่งโฟลเดอร์มีอยู่แล้วจึงไม่เจอปัญหา แต่ถ้ามีการเรียกจากทางอื่นที่โฟลเดอร์ยังไม่ถูกสร้างจะคืน error ค่ะ)

