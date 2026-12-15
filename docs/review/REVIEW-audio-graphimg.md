# รายงานการตรวจโค้ด Rust — โมดูล `audio/graphimg/`

> BUGS ข้อ 601.12 (docs/bugs/BUGS-600-699.md) · ⏳ แคลร์ยังไม่ได้ประเมินกับโค้ด ประเมินทีละข้อก่อนแก้ แล้วจดผลในไฟล์นี้

> รายงานผลการตรวจโค้ดในโฟลเดอร์ `src-tauri/src/audio/graphimg/` (ครบ 100%: 3 ไฟล์ · ชุดที่ 5 ของกลุ่ม `audio/`)

### เกณฑ์ระดับความรุนแรงของ Bug (Severity)
| ระดับ | ความหมาย | แนวทางจัดการ |
| :---: | :--- | :--- |
| 🔴 **P0 (วิกฤต)** | ข้อมูลหายหรือเสียจริง / โปรแกรมแครชทันทีจากอินพุตหรือการใช้งานปกติ / ช่องโหว่ความปลอดภัยจริง | **ต้องแก้ทันที** ห้ามปล่อยผ่าน |
| 🟠 **P1 (สูง)** | ผลลัพธ์ผิดในเคสที่เจอได้จริง / โปรแกรมค้าง / ช้าหรือกินแรมจนใช้งานไม่ได้ / `.unwrap()` ในโค้ดหลักที่พึ่งเงื่อนไขยาก | **ควรแก้ก่อนปล่อยเวอร์ชัน** |
| 🟡 **P2 (ปานกลาง/ต่ำ)** | สไตล์ / ความอ่านง่าย / ประสิทธิภาพเล็กน้อย / `.unwrap()` ในไฟล์เทส / เคสขอบที่เกิดยาก | **ปรับปรุงเมื่อสะดวก** |
| ⚪ **สงสัย** | ยังไม่เห็นโค้ดปลายทางที่ถูกเรียก ต้องตรวจไฟล์อื่นเพิ่มเพื่อยืนยัน | **ตรวจเพิ่มก่อนตัดสินใจแก้** |

### สรุปภาพรวมทั้งหมด (ครบ 100%: 1 ชุด / 3 ไฟล์ใน `audio/graphimg/`)
| ชุด | ไฟล์ที่ตรวจ | คะแนน | 🔴 P0 | 🟠 P1 | 🟡 P2 | ⚪ สงสัย |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: |
| **1 (ชุด 5)** | `mod.rs`, `rows.rs`, `tests.rs` | **9.0 / 10** | 0 | 3 | 3 | 0 |
| **รวม** | **ครบทั้ง 2 ไฟล์หลัก + 1 ไฟล์เทส (3 / 3 ไฟล์)** | **9.0 / 10** | **0** | **3** | **3** | **0** |

---

## ชุดที่ 1 (ชุด 5): `mod.rs`, `rows.rs`, `tests.rs`

- **วันที่ตรวจ:** 15 ธันวาคม 2026
- **สรุปความรุนแรงที่พบ:** 🔴 P0: **0** | 🟠 P1: **3** | 🟡 P2: **3** | ⚪ สงสัย: **0**
- **ขอบเขตไฟล์ที่ตรวจ (3 ไฟล์):**
  1. [mod.rs](file:///D:/movie-shelf/src-tauri/src/audio/graphimg/mod.rs) (`src-tauri/src/audio/graphimg/mod.rs` — 363 บรรทัด)
  2. [rows.rs](file:///D:/movie-shelf/src-tauri/src/audio/graphimg/rows.rs) (`src-tauri/src/audio/graphimg/rows.rs` — 244 บรรทัด)
  3. [tests.rs](file:///D:/movie-shelf/src-tauri/src/audio/graphimg/tests.rs) (`src-tauri/src/audio/graphimg/tests.rs` — 254 บรรทัด)

---

### 1. สรุปบริบทโค้ด

โมดูลนี้ดูแลการแปลงและบันทึกรูปกราฟเสียง (รวมถึง HEIC 10-bit HDR ของหน้าเฟรม) ตามค่าที่ตั้งแบบละเอียด (format, 8/16-bit, grayscale, DPI, chroma subsampling, PNG compression, พื้นหลังโปร่งใส):
- `mod.rs` รวมโครงสร้าง `GraphImg`, คำสั่ง `graph_save_image` (รันใน `spawn_blocking`, ปล่อย base64 ทันทีหลังถอด, เขียน TIFF ตรงลงไฟล์ทีละแถบ), เข้ารหัส JPG (`jpeg_encoder`) / WebP, และโมดูล `heif` เรียก `heif.dll` (libheif 1.23) ผ่าน FFI ทั้ง 8-bit และ 10-bit HDR (CICP/NCLX)
- `rows.rs` ระบบแปลง PNG และ TIFF แบบ **streaming ทีละแถว/ทีละแถบ** (`png_rows`, `tiff_rows`, `Rows`, `fix_row`, `DarkCount`) ที่ช่วยลดการใช้แรมรูปกว้าง 8,192 px จาก ~937 MB ลงเหลือเพียงไม่กี่ MB
- `tests.rs` ชุดเทส 11 ฟังก์ชันครอบคลุมทุก format, DPI, พื้นโปร่งใส, เทียบ pixel-by-pixel กับ `image` crate, และทดสอบ `heif.dll` จริง

---

### 2. คะแนนภาพรวม: **9.0 / 10**

| ไฟล์ | คะแนน | จุดเด่น / เหตุผลหลัก |
| :--- | :---: | :--- |
| `rows.rs` | **9.5 / 10** | สะอาดกริบ! ปลอด `.unwrap()` ปลอด `unsafe` ไม่มี P0/P1 แก้ปัญหาแรม 937 MB ด้วย streaming row-by-row ได้ยอดเยี่ยม |
| `tests.rs` | **9.2 / 10** | เทสละเอียดมาก เทียบผล `png_rows`/`tiff_rows` ทุกโหมดสีแบบ pixel-by-pixel พร้อมเทส `heif.dll` จริง |
| `mod.rs` | **8.3 / 10** | ปลอด `.unwrap()` และจัดการหน่วยความจำดีมาก แต่ใน `mod heif` (`unsafe` FFI) ยังขาดการเช็ค `stride`, `data.is_null()`, และ race ตอนโหลด DLL ครั้งแรก |

---

### 3. ตารางสรุปด่าน 1 ถึง 7

| ด่าน | หัวข้อตรวจ | สถานะ | สรุปสั้น |
| :---: | :--- | :---: | :--- |
| **1** | ความถูกต้อง & Edge Cases | **ผ่าน** | คำนวณ DPI, JFIF, pHYs, TIFF resolution, และสูตรพื้นโปร่งใส (`fix_row`, `DarkCount`) แม่นยำมาก |
| **2** | ความปลอดภัยจาก Panic & Error Handling | **ผ่าน** | ทั้ง `mod.rs` และ `rows.rs` ปลอด `.unwrap()` 100% |
| **3** | ความปลอดภัยด้านระบบ (Security / I/O / FFI) | **มีปัญหา** | `mod heif` (`unsafe` FFI) ยังไม่เช็ค `stride >= row` / `row * 2` ก่อนคัดลอกลง `plane`, ไม่เช็ค `data.is_null()` ใน `collect`, และมี race/leak ตอนโหลด `heif.dll` ครั้งแรก |
| **4** | การทำงานพร้อมกัน & UI Thread (Tauri) | **ผ่าน (มี P1 ใน `heif::lib`)** | `graph_save_image` ใช้ `async fn` + `spawn_blocking` เรียบร้อย มีแค่ `heif::lib()` ที่ไม่ล็อกตอน init ครั้งแรก |
| **5** | ประสิทธิภาพ & หน่วยความจำ | **ผ่าน** | ยอดเยี่ยมมาก — streaming PNG/TIFF ทีละแถว/แถบ และปล่อย `b64` / ใช้ `into_*` เพื่อไม่ถือรูปหลายก้อนพร้อมกัน |
| **6** | โครงสร้าง, Idiomatic Rust & Maintainability | **ผ่าน** | แบ่ง `mod.rs` กับ `rows.rs` ชัดเจน อ่านง่าย คอมเมนต์อธิบายเหตุผลทุกจุด |
| **7** | คุณภาพของเทส (Test Audit) | **ผ่าน (มี P2 เล็กน้อย)** | เทสแน่นมาก ควรเติม Drop Guard ใน `write_out_with_cleans_up_on_failure` และเพิ่มเทส `encode_heic10` |

---

### 4. บั๊กจริงและจุดเสี่ยง (P0 และ P1)

> ชุดนี้ไม่พบ 🔴 **P0** — พบ 🟠 **P1** จำนวน **3 รายการ** (ทั้งหมดอยู่ใน `mod heif` (`unsafe` FFI) ของ `graphimg/mod.rs` · ส่วน `rows.rs` ปลอดทั้ง P0 และ P1)

#### 1) [🟠 P1] `heif::run` และ `heif::encode10` ไม่ตรวจสอบ `stride` ก่อนคัดลอกลง `plane` (`mod.rs`)
- **ตำแหน่ง:** [mod.rs](file:///D:/movie-shelf/src-tauri/src/audio/graphimg/mod.rs#L243-L249), [L275-L282](file:///D:/movie-shelf/src-tauri/src/audio/graphimg/mod.rs#L275-L282)
- **สาเหตุ:** เรียก `(l.get_plane)(..., &mut stride)` แล้วใช้ `plane.add(y * stride as usize)` และ `copy_nonoverlapping` ทันทีโดยไม่เช็คว่า `stride >= row` (8-bit: `w * 3`) หรือ `stride >= row * 2` (10-bit: `w * 6`) และไม่เช็ค `stride >= 0` หาก `libheif` คืนค่า `stride` ติดลบหรือเล็กกว่าความกว้างแถวจะเกิด UB / heap buffer overflow ทันที
- **ทางแก้:** เช็ค `if stride < 0 || (stride as usize) < row` (สำหรับ 8-bit) และ `(stride as usize) < row * 2` (สำหรับ 10-bit) รวมถึงเช็ค `w > 0 && h > 0 && w <= c_int::MAX as u32 && h <= c_int::MAX as u32` และใช้ `checked_mul` ตอนตรวจ `rgb.len()`

#### 2) [🟠 P1] `heif::collect` (`extern "C"`) ไม่ตรวจสอบ `data.is_null()` ก่อน `slice::from_raw_parts` (`mod.rs`)
- **ตำแหน่ง:** [mod.rs](file:///D:/movie-shelf/src-tauri/src/audio/graphimg/mod.rs#L231-L234)
- **สาเหตุ:** ใน Rust `std::slice::from_raw_parts(data, size)` กำหนดว่า `data` ต้อง non-null เสมอ **แม้ `size == 0`** (หาก C callback ส่ง `(NULL, 0)` จะเป็น UB ทันที) และควรเช็ค `!out.is_null()` ด้วย
- **ทางแก้:** เปลี่ยนเป็น `if !data.is_null() && !out.is_null() && size > 0 { ... }`

#### 3) [🟠 P1] `heif::lib()` มี race condition และ handle leak ตอนโหลด `heif.dll` ครั้งแรก (`mod.rs`)
- **ตำแหน่ง:** [mod.rs](file:///D:/movie-shelf/src-tauri/src/audio/graphimg/mod.rs#L173-L207)
- **สาเหตุ:** L175 เช็ค `if let Some(l) = LIB.get()` แล้วปล่อยให้โหลด `LoadLibraryExW` + เรียก `heif_init` โดยไม่ล็อก หาก 2 เธรดเรียก `encode_heic` / `encode_heic10` พร้อมกันครั้งแรก ทั้งคู่จะโหลด DLL และเรียก `heif_init` ซ้อนกัน และถ้า `need(...)` หา symbol ไม่เจอกลางทางจะไม่ `FreeLibrary(h)`
- **ทางแก้:** ใช้ `static LIB: OnceLock<Result<Lib, String>>` กับ `LIB.get_or_init(...)` (หรือ `Mutex` ครอบขั้นตอน init) และห่อ `HMODULE` ด้วย Drop Guard ที่ปลดเฉพาะเมื่อ init ไม่สำเร็จ

---

### 5. จุดปรับสไตล์และโครงสร้าง (P2)

1. **[🟡 P2] `heif::encode` / `encode10` ปล่อย native resources แบบ manual แทน Drop Guard** — [mod.rs](file:///D:/movie-shelf/src-tauri/src/audio/graphimg/mod.rs#L263-L291), [L301-L309](file:///D:/movie-shelf/src-tauri/src/audio/graphimg/mod.rs#L301-L309)
   - การใช้ closure `(|| -> Result<...> { ... })()` กัน leak ตอน `Err` ได้ดีแล้ว แต่ถ้ามี Drop Guard สำหรับ `ctx`/`enc`/`img`/`nclx` จะกัน leak ได้แม้เกิด panic
2. **[🟡 P2] `write_out_with_cleans_up_on_failure` สร้าง temp dir โดยไม่มี Drop Guard** — [tests.rs](file:///D:/movie-shelf/src-tauri/src/audio/graphimg/tests.rs#L235-L247)
   - หาก assert ล้มกลางทางจะทิ้งโฟลเดอร์ชั่วคราวค้างใน `%TEMP%`
3. **[🟡 P2] ยังไม่มี unit test สำหรับ `encode_heic10` ใน `graphimg/tests.rs`** — [tests.rs](file:///D:/movie-shelf/src-tauri/src/audio/graphimg/tests.rs)
   - มีเทส `heic_uses_real_libheif` สำหรับ 8-bit แล้ว ควรเพิ่มเทส `encode_heic10` (10-bit HDR พร้อม CICP/NCLX) ไว้คู่กัน

---

### 6. จุดโหว่ของเทส (Test Audit)

- **จุดแข็ง:** `tests.rs` เขียนได้ยอดเยี่ยมมาก เทียบ pixel-by-pixel ครบทุกโหมดสีสำหรับทั้ง `png_rows` และ `tiff_rows` พร้อมเทส `heif.dll` จริง
- **จุดที่ควรเติม:** เทส `encode_heic10` (10-bit + CICP) และ Drop Guard ให้ temp dir ใน `write_out_with_cleans_up_on_failure`

---

### 7. Actionable Checklist (สำหรับส่งต่อให้แคลร์แก้)

- [ ] **[P1]** เช็ค `stride >= 0 && (stride as usize) >= row` (และ `row * 2` สำหรับ 10-bit) + `w`/`h` bounds ใน `heif::run` และ `heif::encode10` (`graphimg/mod.rs` L243, L275)
- [ ] **[P1]** เช็ค `!data.is_null() && !out.is_null() && size > 0` ใน `heif::collect` (`graphimg/mod.rs` L232)
- [ ] **[P1]** กัน race และ `FreeLibrary` leak ตอนโหลด `heif.dll` ครั้งแรกใน `heif::lib()` (`graphimg/mod.rs` L173-L207)
- [ ] **[P2]** เพิ่มเทส `encode_heic10` และ Drop Guard ใน `graphimg/tests.rs`

**คำสั่งตรวจยืนยันหลังแก้ (ต้องผ่าน 0 warning):**
```powershell
cargo fmt --check
cargo clippy --all-targets --all-features -- -D warnings
cargo test --all-features
cargo audit
```

---

### 8. มุมมองที่อาจตกหล่น & ไอเดียต่อยอด (Blind Spots & Nice-to-Have)

1. **TIFF ไม่บีบอัด vs TIFF บีบอัดแบบ Deflate/LZW:**
   - ใน `rows.rs` L198 ตัวเข้ารหัส TIFF เขียนแบบไม่บีบอัด (uncompressed) ซึ่งรูปกราฟกว้าง 8,192 px แบบ 16-bit RGBA อาจมีขนาดไฟล์ใหญ่หลายร้อย MB — แต่กราฟเสียงมีพื้นที่สีเรียบเยอะมาก หากเปิดการบีบอัดแบบ lossless (เช่น Deflate/LZW ของ TIFF) จะลดขนาดไฟล์ลงได้ 5–10 เท่าโดยไม่เสียคุณภาพเลย (แต่ต้องเช็คก่อนว่า `tiff` crate รุ่นที่ใช้อยู่รองรับ streaming strip compression ไหม)
2. **การถอด PNG 2 รอบเมื่อเปิด `transparent = true`:**
   - `fix_of` (`rows.rs` L185) ถอด PNG ทั้งไฟล์ 1 รอบเพื่อเช็ค `DarkCount` ก่อนจะเปิดถอด PNG อีกรอบตอนเขียนจริง ซึ่งเป็น trade-off ที่ฉลาดมากเพื่อไม่ให้กินแรมหลายร้อย MB (แค่โน้ตไว้ว่าถ้าผู้ใช้รู้สึกว่าบันทึกแบบพื้นโปร่งใสช้ากว่าปกตินิดหน่อย เป็นเพราะต้องสแกน 2 รอบเพื่อความประหยัดแรมค่ะ)
