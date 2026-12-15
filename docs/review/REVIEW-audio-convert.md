# รายงานการตรวจโค้ด Rust — โมดูล `audio/convert/`

> BUGS ข้อ 601.13 (docs/bugs/BUGS-600-699.md) · ⏳ แคลร์ยังไม่ได้ประเมินกับโค้ด ประเมินทีละข้อก่อนแก้ แล้วจดผลในไฟล์นี้

> รายงานผลการตรวจโค้ดในโฟลเดอร์ `src-tauri/src/audio/convert/` (ครบ 100%: 3 ไฟล์ · ชุดที่ 6 ของกลุ่ม `audio/`)

### เกณฑ์ระดับความรุนแรงของ Bug (Severity)
| ระดับ | ความหมาย | แนวทางจัดการ |
| :---: | :--- | :--- |
| 🔴 **P0 (วิกฤต)** | ข้อมูลหายหรือเสียจริง / โปรแกรมแครชทันทีจากอินพุตหรือการใช้งานปกติ / ช่องโหว่ความปลอดภัยจริง | **ต้องแก้ทันที** ห้ามปล่อยผ่าน |
| 🟠 **P1 (สูง)** | ผลลัพธ์ผิดในเคสที่เจอได้จริง / โปรแกรมค้าง / ช้าหรือกินแรมจนใช้งานไม่ได้ / `.unwrap()` ในโค้ดหลักที่พึ่งเงื่อนไขยาก | **ควรแก้ก่อนปล่อยเวอร์ชัน** |
| 🟡 **P2 (ปานกลาง/ต่ำ)** | สไตล์ / ความอ่านง่าย / ประสิทธิภาพเล็กน้อย / `.unwrap()` ในไฟล์เทส / เคสขอบที่เกิดยาก | **ปรับปรุงเมื่อสะดวก** |
| ⚪ **สงสัย** | ยังไม่เห็นโค้ดปลายทางที่ถูกเรียก ต้องตรวจไฟล์อื่นเพิ่มเพื่อยืนยัน | **ตรวจเพิ่มก่อนตัดสินใจแก้** |

### สรุปภาพรวมทั้งหมด (ครบ 100%: 1 ชุด / 3 ไฟล์ใน `audio/convert/`)
| ชุด | ไฟล์ที่ตรวจ | คะแนน | 🔴 P0 | 🟠 P1 | 🟡 P2 | ⚪ สงสัย |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: |
| **1 (ชุด 6)** | `mod.rs`, `run.rs`, `tests.rs` | **9.0 / 10** | 0 | 2 | 5 | 0 |
| **รวม** | **ครบทั้ง 2 ไฟล์หลัก + 1 ไฟล์เทส (3 / 3 ไฟล์)** | **9.0 / 10** | **0** | **2** | **5** | **0** |

---

## ชุดที่ 1 (ชุด 6): `mod.rs`, `run.rs`, `tests.rs`

- **วันที่ตรวจ:** 15 ธันวาคม 2026
- **สรุปความรุนแรงที่พบ:** 🔴 P0: **0** | 🟠 P1: **2** | 🟡 P2: **5** | ⚪ สงสัย: **0**
- **ขอบเขตไฟล์ที่ตรวจ (3 ไฟล์):**
  1. [mod.rs](file:///D:/movie-shelf/src-tauri/src/audio/convert/mod.rs) (`src-tauri/src/audio/convert/mod.rs` — 417 บรรทัด)
  2. [run.rs](file:///D:/movie-shelf/src-tauri/src/audio/convert/run.rs) (`src-tauri/src/audio/convert/run.rs` — 264 บรรทัด)
  3. [tests.rs](file:///D:/movie-shelf/src-tauri/src/audio/convert/tests.rs) (`src-tauri/src/audio/convert/tests.rs` — 308 บรรทัด)

---

### 1. สรุปบริบทโค้ด

โมดูลนี้เป็นระบบ **แปลงไฟล์เสียงเป็นคิว** ที่หน้ากราฟเสียง (ไม่แตะไฟล์เดิม ไม่เขียนทับ):
- `mod.rs` จัดการ `ConvertState` + `Running` Drop Guard, อ่านข้อมูลแทร็กเสียงและแท็กมาตรฐาน 14 ช่อง (`canon_tags`, `probe_track`), ย่อรูปปกสำหรับคิว (`small_cover`), คาดขนาดไฟล์จากการลองแปลงจริง 4 ช่วง (`convert_size_probe`), ขยายโฟลเดอร์ที่ลากเข้ามา (`convert_expand`), และรับคำสั่ง `convert_one`
- `run.rs` รันงานแปลง 1 ไฟล์ครบวงจร: เช็คที่ว่าง (คูณ 2 สำหรับ remux), วัด loudnorm 2-pass, แปลงลง `.partial` + `inflight::track` + `scopeguard`, ใส่แท็ก/ปก (remux ผ่าน `ffmpeg`, ส่งเข้า `opusenc`, หรือเขียน APEv2 เอง), ตรวจไฟล์ใหม่ด้วย `ffprobe`, เทียบเสียงทุกบิตด้วย MD5 (`bit_exact`), แล้วย้ายชื่อด้วย `move_no_replace`
- `tests.rs` ชุดเทส 11 ฟังก์ชันครอบคลุมทั้ง unit test และ integration test จริงกับ FLAC/APE/TAK/WavPack/loudnorm

---

### 2. คะแนนภาพรวม: **9.0 / 10**

| ไฟล์ | คะแนน | จุดเด่น / เหตุผลหลัก |
| :--- | :---: | :--- |
| `tests.rs` | **9.2 / 10** | เทสครอบคลุมลึกมาก (รวมแปลงจริง FLAC→APE, FLAC→TAK, FLAC→WavPack + เทียบ MD5 + `size_probe` + `MOVIE_SHELF_SKIP_MEDIA=1`) |
| `mod.rs` | **8.9 / 10** | ปลอด `.unwrap()` และ `unsafe` 100% มีแค่ `convert_expand` ที่ยังเป็น sync I/O บน Main Thread |
| `run.rs` | **8.9 / 10** | ปลอด `.unwrap()` และ `unsafe` 100% ออกแบบความปลอดภัยไฟล์ดีเยี่ยม (ไม่เขียนทับ, ลบ `.partial` เสมอ, คิดที่ว่าง 2 เท่า) มีแค่ `bit_exact` ยังหยุดกลางทางไม่ได้ |

---

### 3. ตารางสรุปด่าน 1 ถึง 7

| ด่าน | หัวข้อตรวจ | สถานะ | สรุปสั้น |
| :---: | :--- | :---: | :--- |
| **1** | ความถูกต้อง & Edge Cases | **ผ่าน (มี P2 เล็กน้อย)** | คิดพื้นที่ 2 เท่าตอน remux, เช็ค codec/ความยาวหลังแปลง, และอธิบายเหตุผลเมื่อไม่เทียบ `bit_exact` ครบถ้วน |
| **2** | ความปลอดภัยจาก Panic & Error Handling | **ผ่าน** | ทั้ง `mod.rs` และ `run.rs` ปลอด `.unwrap()` และ `unsafe` 100% |
| **3** | ความปลอดภัยด้านระบบ (Security / I/O) | **ผ่าน** | ใช้ `scopeguard`, `inflight::track`, `move_no_replace`, และ `free_space` ครบทุกขั้นตอน |
| **4** | การทำงานพร้อมกัน & UI Thread (Tauri) | **มีปัญหา** | `convert_expand` เป็น sync I/O บน Main Thread; `bit_exact`/`pcm_md5` รัน `ffmpeg` นานสุด 30 นาที × 2 โดยไม่เช็ค `stop()` |
| **5** | ประสิทธิภาพ & หน่วยความจำ | **ผ่าน (มี P2 เล็กน้อย)** | `small_cover` ย่อรูปปกในคิวได้ดี; มีแค่ `expand_paths` ที่สแกนจนครบก่อนค่อย `truncate(max)` |
| **6** | โครงสร้าง, Idiomatic Rust & Maintainability | **ผ่าน** | โครงสร้างสะอาด อ่านง่าย คอมเมนต์อธิบายที่มาทุกข้อ |
| **7** | คุณภาพของเทส (Test Audit) | **ผ่าน (มี P2 เล็กน้อย)** | เทสแน่นมาก มีแค่ 8 เทสที่สร้าง temp dir โดยไม่มี Drop Guard |

---

### 4. บั๊กจริงและจุดเสี่ยง (P0 และ P1)

> ชุดนี้ไม่พบ 🔴 **P0** — พบ 🟠 **P1** เพียง **2 รายการ**

#### 1) [🟠 P1] `convert_expand` เป็น synchronous `#[tauri::command]` ที่เดินสแกนโฟลเดอร์บน Main UI Thread (`mod.rs`)
- **ตำแหน่ง:** [mod.rs](file:///D:/movie-shelf/src-tauri/src/audio/convert/mod.rs#L284-L287)
- **สาเหตุ:** `convert_expand` เรียก `expand_paths` ซึ่งเรียก `pb.is_dir()` และ `std::fs::read_dir` ลึก 2 ชั้นบน Main UI Thread โดยตรง หากผู้ใช้ลากโฟลเดอร์บน External HDD ที่หลับอยู่หรือ NAS เข้าคิว หน้าต่างจะค้างจนกว่าสแกนเสร็จ
- **ทางแก้:** เปลี่ยนเป็น `pub async fn convert_expand(...) -> Result<Vec<String>, String>` แล้วห่อด้วย `tauri::async_runtime::spawn_blocking`

#### 2) [🟠 P1] `bit_exact` / `pcm_md5` รัน `ffmpeg` สูงสุด 30 นาที × 2 รอบโดยไม่รองรับการกดหยุด (`stop()`) (`run.rs`)
- **ตำแหน่ง:** [run.rs](file:///D:/movie-shelf/src-tauri/src/audio/convert/run.rs#L209), [L229-L238](file:///D:/movie-shelf/src-tauri/src/audio/convert/run.rs#L229-L238)
- **สาเหตุ:** ขั้น remux (L167) เปลี่ยนไปใช้ `run_live(..., &stop, ...)` เพื่อฟังปุ่มหยุดและปิดโปรแกรมเรียบร้อยแล้ว แต่ขั้น `bit_exact` (L209) ยังใช้ `run_tool_timeout(..., "ffmpeg", &a, Duration::from_secs(1800))` โดยไม่ได้รับ `&stop` — หากผู้ใช้กดหยุดหรือปิดโปรแกรมระหว่างขั้น `"กำลังเทียบเสียงกับต้นฉบับ"` บนไฟล์ 96 kHz 5.1 ขนาดใหญ่ งานจะค้างจนกว่า `ffmpeg` จะถอดจบทั้งสองไฟล์
- **ทางแก้:** ส่ง `stop: &dyn Fn() -> bool` เข้า `bit_exact` และ `pcm_md5` แล้วใช้ลูป `try_wait` + `kill()` เมื่อ `stop()` เป็นจริง (หรือ `run_live`)

---

### 5. จุดปรับสไตล์และโครงสร้าง (P2)

1. **[🟡 P2] `expand_paths` เดินสแกนจนครบทุกโฟลเดอร์ก่อนค่อย `truncate(max)`** — [mod.rs](file:///D:/movie-shelf/src-tauri/src/audio/convert/mod.rs#L289-L315)
   - ส่ง `max` เข้าไปใน `walk(...)` เพื่อให้หยุดเดินทันทีเมื่อ `out.len() >= max` แทนที่จะอ่าน+sort ไฟล์นับหมื่นแล้วค่อยทิ้ง
2. **[🟡 P2] `size_probe` ไม่เช็ค `duration.is_finite()`** — [mod.rs](file:///D:/movie-shelf/src-tauri/src/audio/convert/mod.rs#L240-L241)
   - หากได้รับ `duration = NaN` จะตกไปสาขา `!whole` แล้วส่ง `-ss NaN` ให้ `ffmpeg` ควรตรวจ `if !duration.is_finite() || duration <= 0.0`
3. **[🟡 P2] Index `plan.steps[0]` ตรงๆ ใน `size_probe` และ `convert`** — [mod.rs](file:///D:/movie-shelf/src-tauri/src/audio/convert/mod.rs#L247-L248), [run.rs](file:///D:/movie-shelf/src-tauri/src/audio/convert/run.rs#L119)
   - เปลี่ยนเป็น `if let Some(s0) = plan.steps.first_mut()` เพื่อกัน panic หากอนาคต `encode::build` คืน `steps` ว่าง
4. **[🟡 P2] `encode::run` ส่ง `Some(f.duration)` แทน `Some(secs)` เมื่อเปลี่ยนความเร็ว `speed`** — [run.rs](file:///D:/movie-shelf/src-tauri/src/audio/convert/run.rs#L62), [L141](file:///D:/movie-shelf/src-tauri/src/audio/convert/run.rs#L141)
   - L107 (`loud::measure`) ส่ง `Some(secs)` ถูกต้องแล้ว แต่ L141 ส่ง `Some(f.duration)` ทำให้ progress bar คลาดเล็กน้อยตอนแปลงความเร็ว PAL/NTSC
5. **[🟡 P2] 8 เทสใน `tests.rs` สร้าง temp dir โดยไม่มี Drop Guard** — [tests.rs](file:///D:/movie-shelf/src-tauri/src/audio/convert/tests.rs#L54), [L102](file:///D:/movie-shelf/src-tauri/src/audio/convert/tests.rs#L102), [L118](file:///D:/movie-shelf/src-tauri/src/audio/convert/tests.rs#L118), [L149](file:///D:/movie-shelf/src-tauri/src/audio/convert/tests.rs#L149), [L182](file:///D:/movie-shelf/src-tauri/src/audio/convert/tests.rs#L182), [L215](file:///D:/movie-shelf/src-tauri/src/audio/convert/tests.rs#L215), [L232](file:///D:/movie-shelf/src-tauri/src/audio/convert/tests.rs#L232), [L282](file:///D:/movie-shelf/src-tauri/src/audio/convert/tests.rs#L282)

---

### 6. จุดโหว่ของเทส (Test Audit)

- **จุดแข็ง:** `tests.rs` เขียนได้ยอดเยี่ยมมาก ครอบคลุมตั้งแต่ tag mapping, remux args, แปลงจริง FLAC→APE / TAK / WavPack, `bit_exact`, `size_probe`, `loudnorm`, `Running` guard, `small_cover`, `expand_paths`, และ `need_bytes` พร้อมรองรับ `MOVIE_SHELF_SKIP_MEDIA=1`
- **จุดที่ควรเติม:** ใส่ Drop Guard ให้ temp dir ใน 8 เทส และเพิ่มเทส `expand_paths` หยุดเมื่อครบ `max`

---

### 7. Actionable Checklist (สำหรับส่งต่อให้แคลร์แก้)

- [ ] **[P1]** เปลี่ยน `convert_expand` (`convert/mod.rs` L285) เป็น `async fn` + `spawn_blocking`
- [ ] **[P1]** ส่ง `&stop` เข้า `bit_exact` และ `pcm_md5` (`convert/run.rs` L209, L229) เพื่อยกเลิกกลางทางได้
- [ ] **[P2]** หยุด `walk` ทันทีเมื่อครบ `max` ใน `expand_paths`, เช็ค `duration.is_finite()` ใน `size_probe`, ส่ง `Some(secs)` เข้า `encode::run` L141, และใส่ Drop Guard ใน `tests.rs`

**คำสั่งตรวจยืนยันหลังแก้ (ต้องผ่าน 0 warning):**
```powershell
cargo fmt --check
cargo clippy --all-targets --all-features -- -D warnings
cargo test --all-features
cargo audit
```

---

### 8. มุมมองที่อาจตกหล่น & ไอเดียต่อยอด (Blind Spots & Nice-to-Have)

1. **`bit_exact` สามารถรัน `pcm_md5` ของต้นทางและปลายทางพร้อมกัน 2 เธรดได้:**
   - ใน `run.rs` L259 ตอนนี้รัน `pcm_md5(src)` จบก่อนแล้วค่อยรัน `pcm_md5(out)` ต่อกันแบบ sequential ถ้าใช้ `std::thread::scope` รันคู่กันบน SSD จะลดเวลารอช่วง 99.5% ลงเกือบครึ่งหนึ่ง (หรือสำหรับไฟล์ FLAC ที่ฝัง MD5 ในหัวไฟล์อยู่แล้ว อ่าน MD5 จากหัวไฟล์ได้เลยไม่ต้องถอดซ้ำ!)
2. **การส่ง `bit_exact` เฉพาะเมื่อผู้ใช้ต้องการ (หรือปิดได้ในหน้าตั้งค่า):**
   - การเทียบ MD5 ทุกบิตยอดเยี่ยมมากสำหรับความมั่นใจ แต่กับไฟล์หนัง/คอนเสิร์ต lossless ยาว 3 ชั่วโมง การถอดทั้งต้นทางและปลายทางหลังแปลงเสร็จจะใช้เวลาเพิ่มอีกพอสมควร การมีสวิตช์เลือกเปิด/ปิดได้ในหน้าแปลงเสียงจะช่วยให้ผู้ใช้ที่แปลงเป็นคิวใหญ่เลือกความเร็วหรือความชัวร์ได้ตามใจค่ะ
