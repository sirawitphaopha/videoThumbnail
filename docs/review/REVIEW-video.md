# รายงานการตรวจโค้ด Rust — โมดูล `video/`

> BUGS ข้อ 601.2 (docs/bugs/BUGS-600-699.md) · ⏳ แคลร์ยังไม่ได้ประเมินกับโค้ด ประเมินทีละข้อก่อนแก้ แล้วจดผลในไฟล์นี้

> รายงานสะสมผลการตรวจโค้ดในโฟลเดอร์ `src-tauri/src/video/` (ตรวจทีละกลุ่มพร้อมไฟล์เทส)

### เกณฑ์ระดับความรุนแรงของ Bug (Severity)
| ระดับ | ความหมาย | แนวทางจัดการ |
| :---: | :--- | :--- |
| 🔴 **P0 (วิกฤต)** | ข้อมูลหายหรือเสีย / โปรแกรมแครชทันที / ช่องโหว่ความปลอดภัย | **ต้องแก้ทันที** ห้ามปล่อยผ่าน |
| 🟠 **P1 (สูง)** | ผลลัพธ์ผิดในเคสที่เจอได้จริง / โปรแกรมค้าง / ช้าหรือกินแรมจนใช้งานไม่ได้ | **ควรแก้ก่อนปล่อยเวอร์ชัน** |
| 🟡 **P2 (ปานกลาง/ต่ำ)** | สไตล์ / ความอ่านง่าย / ประสิทธิภาพเล็กน้อย / เคสขอบที่เกิดยาก | **ปรับปรุงเมื่อสะดวก** |
| ⚪ **สงสัย** | ยังไม่เห็นโค้ดปลายทางที่ถูกเรียก ต้องตรวจไฟล์อื่นเพิ่มเพื่อยืนยัน | **ตรวจเพิ่มก่อนตัดสินใจแก้** |

### สรุปภาพรวมทั้งหมด (ครบ 100%: 2 ชุด / 10 ไฟล์ใน `video/`)
| ชุด | ไฟล์ที่ตรวจ | คะแนน | 🔴 P0 | 🟠 P1 | 🟡 P2 | ⚪ สงสัย |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: |
| **1** | `mod.rs`, `mpvplay.rs`, `mpvplay_tests.rs`, `mpvtools.rs`, `mpvwatch.rs`, `mpvwatch_tests.rs` | **7.8 / 10** | 0 | 5 | 6 | 0 |
| **2** | `vidframes.rs`, `vidframes_tests.rs`, `vidplay.rs`, `vidplay_tests.rs` | **7.8 / 10** | 0 | 6 | 6 | 0 |
| **รวม** | **ครบทั้ง 6 ไฟล์หลัก + 4 ไฟล์เทส (10 / 10 ไฟล์)** | **7.80 / 10** | **0** | **11** | **12** | **0** |

---

## ชุดที่ 1: `mod.rs`, `mpvplay.rs` (+ `mpvplay_tests.rs`), `mpvtools.rs`, `mpvwatch.rs` (+ `mpvwatch_tests.rs`)

- **วันที่ตรวจ:** 15 ธันวาคม 2026
- **สรุปความรุนแรงที่พบ:** 🔴 P0: **0** | 🟠 P1: **5** | 🟡 P2: **6** | ⚪ สงสัย: **0**
- **ขอบเขตไฟล์ที่ตรวจ (6 ไฟล์):**
  1. [mod.rs](file:///D:/movie-shelf/src-tauri/src/video/mod.rs) (`src-tauri/src/video/mod.rs` — 9 บรรทัด)
  2. [mpvplay.rs](file:///D:/movie-shelf/src-tauri/src/video/mpvplay.rs) (`src-tauri/src/video/mpvplay.rs` — 440 บรรทัด)
  3. [mpvplay_tests.rs](file:///D:/movie-shelf/src-tauri/src/video/mpvplay_tests.rs) (`src-tauri/src/video/mpvplay_tests.rs` — 13 บรรทัด)
  4. [mpvtools.rs](file:///D:/movie-shelf/src-tauri/src/video/mpvtools.rs) (`src-tauri/src/video/mpvtools.rs` — 41 บรรทัด)
  5. [mpvwatch.rs](file:///D:/movie-shelf/src-tauri/src/video/mpvwatch.rs) (`src-tauri/src/video/mpvwatch.rs` — 274 บรรทัด)
  6. [mpvwatch_tests.rs](file:///D:/movie-shelf/src-tauri/src/video/mpvwatch_tests.rs) (`src-tauri/src/video/mpvwatch_tests.rs` — 37 บรรทัด)

---

### 1. สรุปบริบทโค้ด

กลุ่มนี้เป็นระบบตัวเล่นวิดีโอ **`libmpv` (FFI เรียก `libmpv-2.dll` ตรง)** ของฝั่งหลังบ้าน **Tauri 2 (Rust)** บน **Windows** ที่ใช้ร่วมกันระหว่างหน้าแก้ซับกับหน้าดูหนัง:
- `mod.rs` ประกาศโมดูลย่อยของ `video/`
- `mpvplay.rs` โหลด `libmpv-2.dll`, สร้างหน้าต่างลูก Win32 (`WS_CHILD | WS_DISABLED`), จัดวางและเจาะรูหน้าต่าง (`SetWindowRgn`) ให้เมนูหน้าจอโผล่ทับได้, สั่งเล่น/หยุด/ใส่ซับผ่าน `memory://` และอ่านสถานะการเล่น
- `mpvtools.rs` เช็กการมีอยู่ของ `libmpv-2.dll`, ถ่ายภาพหน้าจอ mpv (เฉพาะรุ่นทดสอบ) และจัดการไฟล์ log หมุนเวียน 5 รอบล่าสุด
- `mpvwatch.rs` ตัวเล่นของหน้าดูหนัง (เลือกแทร็กเสียง/ซับ, เพิ่มไฟล์ซับ, ปรับความเร็ว/เดินทีละเฟรม, ถ่ายภาพนิ่ง `mpv_still`, และเธรดเฝ้าดูอาการหน้าจอค้าง `start_dog`)

---

### 2. คะแนนภาพรวม: **7.8 / 10**

- **`mod.rs` (10 / 10):** ประกาศโมดูลเรียบร้อย ไม่มีปัญหา
- **`mpvtools.rs` (8.5 / 10):** สั้น กระชับ แยกส่วน debug/release ชัดเจน มีจุดเล็กน้อยเรื่องชื่อไฟล์ log ชนกันในวินาทีเดียวกันและยังไม่มีเทส
- **`mpvplay.rs` (7.5 / 10):** การออกแบบฝัง `libmpv` ด้วย `WS_DISABLED` + `SetWindowRgn` เจาะช่องเมนูทำได้ฉลาดและแก้ปัญหาจริงบน Windows มาเยอะมาก แต่มีจุดเสี่ยงระดับ P1 เรื่อง Race Condition กับ `mpv_stop`, `i32` overflow + GDI handle leak ใน `mpv_holes`, resource leak ตอน `load()` ล้มกลางทาง, ไม่เช็ก `is_finite()`, และยังไม่มีคอมเมนต์ `// SAFETY:` บนบล็อก `unsafe`
- **`mpvwatch.rs` (7.5 / 10):** แยกการตั้งค่าและ watchdog ดีมาก แต่เจอ Race Condition ระหว่าง `mpv_watch_open` กับ `mpv_stop`, การลบไฟล์ซ้อนกัน + อ่านไฟล์ JPEG ทั้งก้อนซ้ำทุก 15ms ใน `mpv_still`, ไม่เช็ก `is_finite()` ใน `speed`/`seek`/`open`, และ `#[derive(Default)]` ของ `WatchPrefs` ขัดกับค่าตั้งต้นของ serde

---

### 3. ตารางสรุปด่าน 1 ถึง 7

| ด่าน | หัวข้อ | สถานะ | หมายเหตุ |
| :---: | :--- | :---: | :--- |
| **1** | ความปลอดภัย ตัวเลข เวลา และการจัดการ Error | **มีปัญหา** | โค้ดหลักและเทสไม่มี `.unwrap()` (ดีมาก!) แต่ `mpvplay.rs` มี `unsafe` ~20 จุดโดยไม่มี `// SAFETY:`, มี `i32` overflow ใน `mpv_holes`, และหลายคำสั่งยังไม่เช็ก `is_finite()` บน `f64` |
| **2** | ข้อมูลและไฟล์ | **มีปัญหา** | `mpv_still` ลบ `still-*.jpg` ทั้งโฟลเดอร์อาจชนกันเมื่อเรียกซ้อน และอ่านไฟล์ทั้งก้อนเข้า RAM ทุก 15ms; `load()` รั่ว handle (`HMODULE`/`HWND`/`mpv_handle`) เมื่อล้มกลางทาง |
| **3** | Concurrency และ Async | **มีปัญหา** | `mpv_play` / `mpv_watch_open` ไม่เช็กว่าถูก `mpv_stop` ตัดหน้าระหว่างเปิดไฟล์ (เสียงดังขึ้นมาเองหลังปิดหน้า); `mpv_stop` และ `mpv_rect` เป็น sync command เรียก libmpv บน Main Thread |
| **4** | Input Unicode และการแกะข้อความ | **ผ่าน** | `cs()` กรอง `\0` กัน panic ใน `CString` และ `lang_list()` กรองอักขระแปลกก่อนส่ง mpv |
| **5** | เครือข่ายและโปรแกรมภายนอก | **ไม่เกี่ยว** | ไม่ได้เรียกเครือข่ายหรือ spawn CLI ภายนอก (เรียก `libmpv-2.dll` ผ่าน FFI ตรง — ตรวจในด่าน 1 และ 3) |
| **6** | Rust Idioms Performance และ API | **มีปัญหา** | `WatchPrefs` ใช้ `#[derive(Default)]` ได้ `hwdec = false, sub_scale = 0.0` ขัดกับ serde default; `mpv_still` อ่านไฟล์เต็มแทนอ่านท้ายไฟล์ 2 ไบต์ |
| **7** | Test Audit | **มีปัญหา** | **ไม่มี `.unwrap()` เลยในไฟล์เทสทั้ง 2 ไฟล์** (ยอดเยี่ยม!) แต่เทสยังน้อยมาก (`mpvplay_tests.rs` มี 1 เทส, `mpvtools.rs` ไม่มีเทส, `mpvwatch_tests.rs` มี 2 เทส) |

---

### 4. บั๊กจริงและจุดเสี่ยง (P0 และ P1)

*(ไม่พบ P0 ที่ทำลายไฟล์หนังต้นฉบับ แต่พบจุดเสี่ยงระดับ **P1** จำนวน 5 จุด)*

#### 🟠 [P1-1] Race Condition ระหว่าง `mpv_play`/`mpv_watch_open` กับ `mpv_stop` (เสียงดัง/ภาพเด้งหลังปิดหน้า) + `mpv_stop` บล็อก Main Thread
- **ระดับความรุนแรง:** 🟠 **P1 (สูง)** — ปิดหน้าดูหนังหรือสลับหน้าเร็วๆ แล้วหนังเด้งเปิดเล่นพร้อมเสียงขึ้นมาเองกลางอากาศ และ `mpv_stop` อาจทำให้หน้าจอหลักค้างชั่วคราว
- **ไฟล์ / ฟังก์ชัน / บรรทัด:** [mpvplay.rs#L252-L303](file:///D:/movie-shelf/src-tauri/src/video/mpvplay.rs#L252-L303) (`mpv_play`), [L385-L397](file:///D:/movie-shelf/src-tauri/src/video/mpvplay.rs#L385-L397) (`mpv_stop`), [mpvwatch.rs#L109-L140](file:///D:/movie-shelf/src-tauri/src/video/mpvwatch.rs#L109-L140) (`mpv_watch_open`)
- **สาเหตุ:**
  1. `mpv_play` และ `mpv_watch_open` ถือล็อก `PLAY` แล้วรอ `open_new` ได้นานสูงสุด 10 วินาที แต่ `mpv_stop` ไม่ได้เพิ่มเลขรอบ (generation counter) และไม่ได้รอ `PLAY` หากผู้ใช้กดปิดหน้าต่างระหว่าง `open_new` กำลังโหลดไฟล์ `mpv_stop` จะทำงานจบไปก่อน แล้วไม่กี่วินาทีต่อมา `mpv_watch_open` โหลดเสร็จก็สั่ง `place(..., true)`, `pause = no` และ `start_dog` ทำให้หนังเล่นขึ้นมาเองทั้งที่ปิดหน้าไปแล้ว!
  2. `mpv_stop` (L385) และ `mpv_rect` (L334) เป็น sync Tauri command ที่เรียก `m.command(&["stop"])` / `m.set(...)` บน Main UI Thread ซึ่งอาจค้างรอ lock ภายใน `libmpv` ขณะ `open_new` ทำงานอยู่
- **ตัวอย่าง Input ที่ทำให้พัง:** กดเปิดหนังบน External HDD ที่กำลังหมุนตื่น แล้วกดปิดหน้าดูหนังทันที → 3 วินาทีต่อมาเสียงหนังดังขึ้นและกรอบภาพ mpv โผล่ทับหน้าชั้นวางหนัง
- **วิธีแก้:** เพิ่ม `static PLAY_GEN: AtomicU64 = AtomicU64::new(0);` ให้ `mpv_play`/`mpv_watch_open` จดเลขรอบตอนเริ่ม และให้ `mpv_stop` เพิ่มเลขรอบ (`fetch_add(1)`) — ก่อนสั่ง `place(..., true)` และ `pause = no` ให้เช็กว่าเลขรอบยังตรงอยู่ ถ้าไม่ตรงให้สั่ง `stop` + ซ่อนหน้าต่างแล้วออกทันที และพิจารณาเปลี่ยน `mpv_stop` เป็น `#[tauri::command(async)]`

#### 🟠 [P1-2] Integer Overflow และ GDI Handle Leak ใน `mpv_holes` และ `place`
- **ระดับความรุนแรง:** 🟠 **P1 (สูง)** — เสี่ยง panic ในโหมด debug (พร้อมทำ GDI handle รั่ว) และ GDI handle รั่วสะสมบน Windows หาก `SetWindowRgn` ล้มเหลว
- **ไฟล์ / ฟังก์ชัน / บรรทัด:** [mpvplay.rs#L210-L216](file:///D:/movie-shelf/src-tauri/src/video/mpvplay.rs#L210-L216) (`place`), [L341-L367](file:///D:/movie-shelf/src-tauri/src/video/mpvplay.rs#L341-L367) (`mpv_holes`)
- **สาเหตุ:**
  1. บรรทัด 360: `h[0] + h[2] + 1`, `h[1] + h[3] + 1`, `h[4] * 2` รับ `holes: Vec<[i32; 5]>` จากหน้าจอตรงๆ โดยไม่กัน overflow (ใน debug mode จะ panic และข้าม `SetWindowRgn` ทำให้ `rgn` รั่ว)
  2. บรรทัด 215, 356, 365: ตามข้อกำหนดของ Win32 ฟังก์ชัน `SetWindowRgn` จะรับช่วงเป็นเจ้าของ `rgn` **เฉพาะเมื่อคืนค่าไม่เท่ากับ 0 (สำเร็จ)** เท่านั้น หากล้มเหลว (`== 0`) ผู้เรียกต้อง `DeleteObject(rgn)` เอง ไม่งั้น GDI handle จะรั่วสะสม (Windows จำกัด GDI handles ต่อโปรเซสไว้ที่ 10,000)
  3. ไม่จำกัดจำนวนรายการใน `holes` (ควร cap เช่น `.take(64)`)
- **ตัวอย่าง Input ที่ทำให้พัง:** `holes = vec![[i32::MAX, 0, 100, 100, 8]]`
- **วิธีแก้:** ใช้ `.saturating_add(...)` / `.saturating_mul(2)`, เช็ก `if SetWindowRgn(hwnd, rgn, 1) == 0 { DeleteObject(rgn as _); }`, เช็ก `!rgn.is_null()` / `!hr.is_null()` และจำกัดจำนวน `holes.iter().take(64)`

#### 🟠 [P1-3] Resource Leak เมื่อ `mpvplay::load` ล้มกลางทาง และขาดคอมเมนต์ `// SAFETY:` ในบล็อก `unsafe`
- **ระดับความรุนแรง:** 🟠 **P1 (สูง — ฝ่าฝืนกฎด่าน 1 เรื่อง `unsafe` + Handle Leak)** — หาก `mpv_initialize` ล้ม จะทิ้งหน้าต่างลูก Win32 (`HWND`), `mpv_handle`, และ `HMODULE` ค้างไว้ในหน่วยความจำทุกครั้งที่ลองเปิดใหม่
- **ไฟล์ / ฟังก์ชัน / บรรทัด:** [mpvplay.rs#L143-L189](file:///D:/movie-shelf/src-tauri/src/video/mpvplay.rs#L143-L189) (`load`), และทุกบล็อก `unsafe` ใน `mpvplay.rs`
- **สาเหตุ:**
  1. ใน `load()` หาก `sym(...)` ล้ม, `create_child` ล้ม, `create()` ล้ม, หรือ `init(h) < 0` โค้ด `return Err(...)` ทันทีโดยไม่เรียก `mpv_terminate_destroy(h)` / `DestroyWindow(wnd)` / `FreeLibrary(lib)`
  2. ไฟล์นี้มี `unsafe` ราว 20 จุด (FFI + `transmute` + `unsafe impl Send`) แต่ยังไม่มีคอมเมนต์ `// SAFETY:` อธิบายเงื่อนไขความปลอดภัยเลยตามกฎด่าน 1
- **ตัวอย่าง Input ที่ทำให้พัง:** การ์ดจอหรือ DLL มีปัญหาทำให้ `mpv_initialize` คืน `-15` แล้วผู้ใช้กดลองเล่นซ้ำหลายครั้ง → สร้าง `HWND` ลูกซ้อนกันค้างในหน้าต่างหลักทุกครั้ง
- **วิธีแก้:** โหลดฟังก์ชัน `mpv_terminate_destroy` มาด้วย เพื่อล้าง `h` เมื่อ `init(h) < 0`, ทำลาย `wnd` บน main thread (`DestroyWindow`) และ `FreeLibrary(lib)` เมื่อล้มก่อนคืน `Ok(Mpv)` และเพิ่มคอมเมนต์ `// SAFETY:` กำกับทุกบล็อก `unsafe`

#### 🟠 [P1-4] ไม่เช็ก `is_finite()` บนพารามิเตอร์ `f64` จาก Frontend ในหลายคำสั่ง (`NaN` / `Infinity` หลุดเข้า mpv)
- **ระดับความรุนแรง:** 🟠 **P1 (สูง)** — ค่า `NaN` หลุดผ่าน `.clamp()` และ `Infinity` หลุดผ่าน `.max(0.0)` ส่งข้อความ `"NaN"`/`"inf"` เข้า `libmpv` ทำให้คำสั่งตั้งเสียง/seek/ความเร็วล้มเหลวหรือเพี้ยน
- **ไฟล์ / ฟังก์ชัน / บรรทัด:**
  - [mpvplay.rs#L105-L109](file:///D:/movie-shelf/src-tauri/src/video/mpvplay.rs#L105-L109) (`Mpv::view`: `zoom`, `pan_x`, `pan_y`), [L264, L268, L297](file:///D:/movie-shelf/src-tauri/src/video/mpvplay.rs#L264) (`mpv_play`: `volume`, `t0`, `sub_delay`), [L373](file:///D:/movie-shelf/src-tauri/src/video/mpvplay.rs#L373) (`mpv_sub`), [L381](file:///D:/movie-shelf/src-tauri/src/video/mpvplay.rs#L381) (`mpv_volume`)
  - [mpvwatch.rs#L122, L126](file:///D:/movie-shelf/src-tauri/src/video/mpvwatch.rs#L122) (`mpv_watch_open`: `volume`, `t0`), [L231](file:///D:/movie-shelf/src-tauri/src/video/mpvwatch.rs#L231) (`mpv_watch_speed`: `speed`), [L238](file:///D:/movie-shelf/src-tauri/src/video/mpvwatch.rs#L238) (`mpv_watch_seek`: `t`)
- **ตัวอย่าง Input ที่ทำให้พัง:** `mpv_watch_speed(f64::NAN)` → `speed.clamp(0.1, 4.0)` ได้ `NaN` → ส่ง `"NaN"` ให้ mpv · หรือ `mpv_watch_seek(f64::INFINITY, true)` → ส่ง `"inf"` ให้ `seek`
- **วิธีแก้:** สร้าง helper เล็กๆ เช่น `fn finite_or(v: f64, fallback: f64) -> f64 { if v.is_finite() { v } else { fallback } }` (หรือคืน `Err` สำหรับ `seek`/`speed` ที่รับค่าไม่เป็นตัวเลข) แบบเดียวกับที่ `prefs_props` บรรทัด 71 ทำไว้แล้ว

#### 🟠 [P1-5] `mpv_still` มี Race Condition ลบไฟล์ทับกันเมื่อเรียกซ้อน + อ่านไฟล์ JPEG ทั้งก้อนซ้ำทุก 15ms
- **ระดับความรุนแรง:** 🟠 **P1 (สูง)** — หากเรียก `mpv_still` ซ้อนกัน (เช่น เปิด-ปิดเมนูเร็วๆ) คำสั่งใหม่จะลบไฟล์ `still-*.jpg` ของคำสั่งเก่าที่กำลังใช้อยู่ทิ้ง + สิ้นเปลือง I/O และ RAM จากการอ่านไฟล์เต็มซ้ำสูงสุด 200 รอบ
- **ไฟล์ / ฟังก์ชัน / บรรทัด:** [mpvwatch.rs#L250-L270](file:///D:/movie-shelf/src-tauri/src/video/mpvwatch.rs#L250-L270) — `mpv_still`
- **สาเหตุ:**
  1. บรรทัด 255–257 ลบทุกไฟล์ที่ขึ้นต้นด้วย `still-` ใน `root` โดยไม่มี Mutex คุม หากมีการเรียก `mpv_still` สองครั้งไล่เลี่ยกัน ครั้งที่ 2 จะลบไฟล์ที่ครั้งที่ 1 เพิ่งสร้างหรือกำลังรออ่านอยู่
  2. บรรทัด 264 ใช้ `std::fs::read(&p)` โหลดไฟล์ภาพทั้งไฟล์ (หลาย MB บน 4K) เข้า RAM ทุกๆ 15ms แทนที่จะ `seek(SeekFrom::End(-2))` อ่านแค่ 2 ไบต์สุดท้ายเช็ก `FF D9`
  3. หาก timeout 3 วินาที (L265) ไม่ลบไฟล์ที่ไม่สมบูรณ์ทิ้ง
- **ตัวอย่าง Input ที่ทำให้พัง:** คลิกขวาเปิดเมนูแล้วกดปิด-เปิดใหม่เร็วๆ → `mpv_still` รอบสองลบไฟล์ของรอบแรก → รอบแรก timeout หรือหน้าจอโหลดรูปไม่เจอ (กรอบดำ)
- **วิธีแก้:** ลบไฟล์เก่าเฉพาะที่ชื่อไม่ใช่ไฟล์ใหม่ (หรือเก็บ `LAST_STILL` ใต้ Mutex แล้วลบไฟล์ก่อนหน้า **หลัง** เขียนไฟล์ใหม่สำเร็จ), เปลี่ยนการเช็ก `FF D9` เป็นเปิดไฟล์แล้ว `seek(SeekFrom::End(-2))` อ่านแค่ 2 ไบต์, และลบไฟล์ทิ้งหาก timeout

---

### 5. จุดปรับสไตล์และโครงสร้าง (P2)

1. **[mpvwatch.rs#L45-L57](file:///D:/movie-shelf/src-tauri/src/video/mpvwatch.rs#L45-L57) (`WatchPrefs`):** `#[derive(Default)]` ตั้ง `hwdec = false` และ `sub_scale = 0.0` ซึ่งขัดกับค่าตั้งต้นของ serde (`hwdec = true`, `sub_scale = 1.0`) ทำให้ต้องเขียนแก้มือซ้ำใน `default_props()` และ `mpv_watch_open` ควรเขียน `impl Default for WatchPrefs` เองให้ตรงกัน
2. **[mpvplay.rs#L257](file:///D:/movie-shelf/src-tauri/src/video/mpvplay.rs#L257), [mpvwatch.rs#L115](file:///D:/movie-shelf/src-tauri/src/video/mpvwatch.rs#L115), [mpvtools.rs#L14](file:///D:/movie-shelf/src-tauri/src/video/mpvtools.rs#L14):** เปลี่ยน `.exists()` เป็น `.is_file()` เพื่อกันกรณีรับ path โฟลเดอร์
3. **[mpvtools.rs#L30-L41](file:///D:/movie-shelf/src-tauri/src/video/mpvtools.rs#L30-L41) (`run_log_path`):** ชื่อไฟล์ log ใช้แค่วินาที (`stamp`) หากเปิด 2 อินสแตนซ์ในวินาทีเดียวกันจะเขียนทับกัน ควรต่อท้ายด้วย `std::process::id()`
4. **[mpvwatch.rs#L201-L210](file:///D:/movie-shelf/src-tauri/src/video/mpvwatch.rs#L201-L210) (`mpv_watch_track`):** ยังไม่ดัก `id < 0` (ส่งค่าติดลบเข้า `sid`/`aid`) ควรคืน `Err("เลขแทร็กไม่ถูกต้อง")` เมื่อ `id < 0`
5. **[mpvplay.rs#L329](file:///D:/movie-shelf/src-tauri/src/video/mpvplay.rs#L329) (`mpv_state`):** ใช้ `.saturating_add(...)` สำหรับรวม `frame-drop-count` + `decoder-frame-drop-count`
6. **[mpvplay.rs#L426-L427](file:///D:/movie-shelf/src-tauri/src/video/mpvplay.rs#L426-L427) (`mpv_dev_props`):** เช็ก `!parent.is_null()` ก่อนเรียก `ClientToScreen(parent, &mut p)`

---

### 6. จุดโหว่ของเทส (Test Audit)

1. **สถานะ Zero Tolerance (`.unwrap()`):**
   - *ชมเชย:* [mpvplay_tests.rs](file:///D:/movie-shelf/src-tauri/src/video/mpvplay_tests.rs) และ [mpvwatch_tests.rs](file:///D:/movie-shelf/src-tauri/src/video/mpvwatch_tests.rs) **ไม่มี `.unwrap()` เลยทั้งสองไฟล์!**
   - จุดเล็กใน [mpvwatch_tests.rs#L35](file:///D:/movie-shelf/src-tauri/src/video/mpvwatch_tests.rs#L35): ใช้ `.unwrap_or_default()` ตอน parse JSON ควรเปลี่ยนเป็น `.expect("JSON ของ WatchPrefs ต้อง parse ได้")` เพื่อไม่ให้กลบ error ถ้า schema เปลี่ยน
2. **เคสขอบและ Error Path ที่ยังขาดเทสคุม:**
   - `mpvplay.rs`: มีเทสแค่ 1 ตัว (`mpv_codes_in_thai`) ยังขาดเทส `cs()` (ข้อความที่มี `\0`), `wide()` (ข้อความภาษาไทย), และ logic การคำนวณ/กัน overflow ของ `mpv_holes`
   - `mpvtools.rs`: ยังไม่มีเทสเลย (ควรมีเทส `run_log_path` เรื่องลบไฟล์เก่าเหลือ 5 รอบล่าสุด)
   - `mpvwatch.rs`: ขาดเทส `WatchPrefs::default()` ให้ตรงกับ serde default (`serde_json::from_str("{}")`), ขาดเทส `lang_list` ที่ยาวเกิน 32 ตัวอักษร, และขาดเทสฟังก์ชัน `finite_or` / `is_finite`

---

### 7. Actionable Checklist (ชุดที่ 1 — สำหรับส่งให้ AI ลงมือแก้)

> **ข้อกำหนด:** แก้เฉพาะรายการด้านล่าง ห้ามรีแฟกเตอร์นอกรายการ ห้ามเปลี่ยน public API ที่ไม่จำเป็น และห้ามเพิ่ม crate ใหม่

1. **[P1] เพิ่ม Generation Counter กันเสียงดัง/ภาพเด้งหลัง `mpv_stop` และทำให้ `mpv_stop` ไม่บล็อก Main Thread**
   - **ไฟล์:** `src-tauri/src/video/mpvplay.rs`, `src-tauri/src/video/mpvwatch.rs`
   - **ฟังก์ชัน:** `mpv_play`, `mpv_stop`, `mpv_watch_open`
   - **สิ่งที่ต้องเปลี่ยน:** เพิ่ม `pub(crate) static PLAY_GEN: AtomicU64 = AtomicU64::new(0);` ให้ `mpv_play`/`mpv_watch_open` อ่านค่าหลัง `fetch_add(1)` ตอนเริ่ม และเช็กอีกครั้งก่อน `place(..., true)` + `pause = no` + `start_dog`; ให้ `mpv_stop` เรียก `PLAY_GEN.fetch_add(1)` และปรับ `mpv_stop` เป็น `#[tauri::command(async)]`
   - **ผลที่ต้องได้:** ปิดหน้าดูหนังหรือสลับหน้าระหว่างโหลดไฟล์จะไม่เกิดภาพ/เสียงเด้งขึ้นมาเอง และไม่บล็อก Main Thread

2. **[P1] แก้ Integer Overflow + GDI Handle Leak ใน `mpv_holes` / `place` และทำความสะอาด Resource ใน `load()` + เพิ่ม `// SAFETY:`**
   - **ไฟล์:** `src-tauri/src/video/mpvplay.rs`, `src-tauri/src/video/mpvplay_tests.rs`
   - **ฟังก์ชัน:** `load`, `place`, `mpv_holes`
   - **สิ่งที่ต้องเปลี่ยน:** ใน `mpv_holes` ใช้ `saturating_add`/`saturating_mul`, จำกัด `holes.iter().take(64)`, และใน `mpv_holes`/`place` เช็กผล `SetWindowRgn` (ถ้า `== 0` ให้ `DeleteObject(rgn)`); ใน `load()` โหลด `mpv_terminate_destroy` และคืนทรัพยากร (`h`, `wnd`, `lib`) เมื่อล้มกลางทาง; ใส่คอมเมนต์ `// SAFETY:` กำกับทุกบล็อก `unsafe`
   - **ผลที่ต้องได้:** ไม่มี panic จากพิกัดล้น, ไม่มี GDI/Win32 handle รั่ว และผ่านกฎ `unsafe` ด่าน 1
   - **ชื่อเทสที่ต้องเพิ่ม:** `cs_strips_nul_and_wide_null_terminates`

3. **[P1] ดัก `is_finite()` บนพารามิเตอร์ `f64` ทั้งหมดใน `mpvplay.rs` และ `mpvwatch.rs`**
   - **ไฟล์:** `src-tauri/src/video/mpvplay.rs`, `src-tauri/src/video/mpvwatch.rs`, `src-tauri/src/video/mpvwatch_tests.rs`
   - **ฟังก์ชัน:** `Mpv::view`, `mpv_play`, `mpv_sub`, `mpv_volume`, `mpv_watch_open`, `mpv_watch_speed`, `mpv_watch_seek`
   - **สิ่งที่ต้องเปลี่ยน:** ดัก `!is_finite()` ก่อน `clamp`/`max`/`format!` ทุกจุด (คืน `Err` ใน `mpv_watch_speed`/`mpv_watch_seek` หรือใช้ค่าตั้งต้นที่ปลอดภัยใน `view`/`volume`/`t0`)
   - **ผลที่ต้องได้:** ไม่ส่ง `"NaN"` หรือ `"inf"` เข้า `libmpv`

4. **[P1] แก้ Race Condition และลด I/O ของ `mpv_still` ใน `mpvwatch.rs`**
   - **ไฟล์:** `src-tauri/src/video/mpvwatch.rs`
   - **ฟังก์ชัน:** `mpv_still`
   - **สิ่งที่ต้องเปลี่ยน:** ลบไฟล์ `still-*` เก่าหลังเขียนไฟล์ใหม่สำเร็จ (ไม่ลบไฟล์ของตัวเองหรือไฟล์ที่เพิ่งสร้าง), เช็ก `FF D9` ด้วยการ `seek(SeekFrom::End(-2))` อ่านแค่ 2 ไบต์แทน `std::fs::read(&p)` ทั้งไฟล์, และลบไฟล์ค้างหาก timeout
   - **ผลที่ต้องได้:** เรียก `mpv_still` ถี่ๆ ไม่ลบไฟล์ทับกัน และไม่โหลดไฟล์ภาพหลาย MB ซ้ำทุก 15ms

5. **[P2 / Test Audit] แก้ `impl Default for WatchPrefs`, ใช้ `.is_file()`, ดัก `id < 0`, และเพิ่มเทส**
   - **ไฟล์:** `src-tauri/src/video/mpvwatch.rs`, `src-tauri/src/video/mpvwatch_tests.rs`, `src-tauri/src/video/mpvtools.rs`, `src-tauri/src/video/mpvplay.rs`
   - **ฟังก์ชัน:** `WatchPrefs`, `mpv_watch_track`, `run_log_path`, `mpv_available`, `mpv_play`, `mpv_watch_open`
   - **สิ่งที่ต้องเปลี่ยน:** เขียน `impl Default for WatchPrefs` ให้ `hwdec: true, sub_scale: 1.0`, เปลี่ยน `.exists()` เป็น `.is_file()`, ดัก `id < 0` ใน `mpv_watch_track`, ใส่ `pid` ใน `run_log_path`, และเปลี่ยน `.unwrap_or_default()` ใน `mpvwatch_tests.rs#L35` เป็น `.expect(...)`
   - **ผลที่ต้องได้:** ค่า `Default` ของ `WatchPrefs` ตรงกับ serde และมีเทสคุมมากขึ้น
   - **ชื่อเทสที่ต้องเพิ่ม:** `watch_prefs_default_matches_serde_empty_object`

### คำสั่งตรวจสอบหลังแก้ (ต้องผ่าน 0 warning)
```bash
cargo fmt
cargo clippy --all-targets --all-features -- -D warnings
cargo test --all-features
cargo audit
```

### 8. มุมมองที่อาจตกหล่น & ไอเดียต่อยอด (Blind Spots & Nice-to-Have)
- **ปิด `libmpv` อย่างสะอาดตอนปิดโปรแกรม (`mpvplay.rs`):** ตอนนี้พึ่งพา Windows เก็บกวาดตอนโปรเซสปิด การเพิ่ม `mpv_terminate_destroy` ตอน `ExitRequested` ของ Tauri จะช่วยคืนอุปกรณ์เสียง (WASAPI) และปิด handle ไฟล์หนังบน NAS / External HDD ได้สะอาดกว่า
- **ปรับ `sub-delay` / `audio-delay` สดๆ ในหน้าดูหนัง (`mpvwatch.rs`):** หน้าแก้ซับมี `sub_delay` แต่หน้าดูหนังยังไม่มีคำสั่งเลื่อนซับหรือเลื่อนเสียงทีละ ±100ms ระหว่างดู (มีประโยชน์มากตอนโหลดซับข้างนอก `mpv_watch_sub_add` มาแล้วซับไม่ตรงปาก!)
- **อัปเดตค่าตั้งการเล่นวิดีโอ (`WatchPrefs`) สดโดยไม่ต้องเปิดหนังใหม่ (`mpvwatch.rs`):** ตอนนี้ `prefs_props` ถูกส่งให้ `mpv` เฉพาะตอนเปิดไฟล์ใหม่ใน `mpv_watch_open` หากผู้ใช้ปรับขนาดซับ (`sub_scale`), โหมดเต็มกรอบ (`fill`), หรือ `hdr_pass` ในหน้าตั้งค่า ค่าใหม่จะยังไม่มีผลกับหนังที่เปิดค้างอยู่จนกว่าจะปิดเปิดใหม่
- **รองรับล็อกความดังเสียง / Audio Normalization (`mpvwatch.rs`):** หนังหลายเรื่อง (โดยเฉพาะเสียง 5.1/7.1 Downmix บนลำโพงคอม) เสียงพูดเบามากแต่เสียงระเบิดดังลั่น ถ้าเพิ่มตัวเลือก `af=lavfi=[dynaudnorm]` (Dynamic Audio Normalizer) ใน `WatchPrefs` คนดูหนังดึกๆ จะรักมากค่ะ!


---

## ชุดที่ 2: `vidframes.rs` (+ `vidframes_tests.rs`), `vidplay.rs` (+ `vidplay_tests.rs`)

- **วันที่ตรวจ:** 15 ธันวาคม 2026
- **สรุปความรุนแรงที่พบ:** 🔴 P0: **0** | 🟠 P1: **6** | 🟡 P2: **6** | ⚪ สงสัย: **0**
- **ขอบเขตไฟล์ที่ตรวจ (4 ไฟล์สุดท้ายของโมดูล `video/`):**
  1. [vidframes.rs](file:///D:/movie-shelf/src-tauri/src/video/vidframes.rs) (`src-tauri/src/video/vidframes.rs` — 502 บรรทัด)
  2. [vidframes_tests.rs](file:///D:/movie-shelf/src-tauri/src/video/vidframes_tests.rs) (`src-tauri/src/video/vidframes_tests.rs` — 120 บรรทัด)
  3. [vidplay.rs](file:///D:/movie-shelf/src-tauri/src/video/vidplay.rs) (`src-tauri/src/video/vidplay.rs` — 88 บรรทัด)
  4. [vidplay_tests.rs](file:///D:/movie-shelf/src-tauri/src/video/vidplay_tests.rs) (`src-tauri/src/video/vidplay_tests.rs` — 24 บรรทัด)

---

### 1. สรุปบริบทโค้ด

กลุ่มนี้เป็นระบบวิดีโอแบบ Aegisub ของหน้าแก้ซับ (ทำงานคู่กับ `ffmpeg` และ `ffprobe`) บน **Tauri 2 (Rust / Windows)**:
- `vidframes.rs` อ่านตารางเวลาเฟรมและ keyframe ทั้งไฟล์ด้วย `ffprobe` (พร้อม Cache 2 ชั้นใน RAM และ `vidcache` บนดิสก์), ดึงภาพตรงเฟรม (`vid_frames`), หาจุดเปลี่ยนฉาก (`scdet`), อ่าน/เขียนไฟล์ keyframe 6 รูปแบบแบบ Aegisub, และอ่านชนิดสี YCbCr Matrix
- `vidplay.rs` ตัวเล่นวิดีโอคร่าวๆ แบบ Aegisub ที่สตรีมภาพ JPEG ต่อเนื่องผ่าน `ffmpeg -readrate 1` ส่งเข้า Tauri `Channel`

---

### 2. คะแนนภาพรวม: **7.8 / 10**

- **`vidframes.rs` (8.0 / 10):** ความแม่นยำระดับเฟรมและการแปลงสูตร Aegisub (รวมถึงตัวแยก JPEG `split_jpegs` ตาม marker จริง และเทสกับหนังทดสอบจริง) ทำได้ดีมาก แต่มีจุดเสี่ยง P1 เรื่อง `vid_keys_load` อ่านไฟล์ไม่จำกัดขนาด (เสี่ยง OOM), `seek_args` ไม่ดัก `f64::INFINITY` (ซึ่งกระทบถึงโมดูล `grab/` ที่เรียกใช้ร่วมด้วย!), `vid_table`/`vid_scenes` ใช้ `load` แทน `fetch_add` ทำให้รันซ้อนได้, และ `disk_save` ใช้ชื่อ `.tmp` ชนกันได้
- **`vidplay.rs` (7.5 / 10):** โค้ดสั้นอ่านง่าย แต่มีจุด P1 สำคัญคือ `play_args` ลืมใส่ตัวแปลงสี HDR (`sdr_pre`) และแก้ SAR (`full_filter`) ทำให้สีซีด/ภาพบีบเมื่อกดเล่นเทียบกับภาพนิ่งของ `vid_frames`, และ `buf` ใน `vid_play` ไม่มีเพดานขนาดกัน OOM

---

### 3. ตารางสรุปด่าน 1 ถึง 7

| ด่าน | หัวข้อ | สถานะ | หมายเหตุ |
| :---: | :--- | :---: | :--- |
| **1** | ความปลอดภัย ตัวเลข เวลา และการจัดการ Error | **มีปัญหา** | `seek_args`, `play_args`, `vid_scenes`, `parse_packet` ยังไม่เช็ก `is_finite()` (`Infinity`/`NaN` หลุดเข้า `ffmpeg`); `vidframes_tests.rs` มี `.unwrap()` 14 จุด |
| **2** | ข้อมูลและไฟล์ | **มีปัญหา** | `vid_keys_load` อ่านไฟล์ไม่จำกัดขนาด (Unbounded Read เสี่ยง OOM); `disk_save` ใช้ชื่อ `.tmp` คงที่เสี่ยงชนกันและไม่มี `sync_all()`; `vid_play` มี `buf` โตไม่จำกัด |
| **3** | Concurrency และ Async | **มีปัญหา** | `vid_table` และ `vid_scenes` ใช้ `load` แทน `fetch_add` ทำให้รันงานหนักซ้อนกันได้; `vid_keys_load`/`vid_keys_save` เป็น sync command แตะดิสก์บน Main Thread |
| **4** | Input Unicode และการแกะข้อความ | **ผ่าน** | `load_keys` รองรับ BOM (`\u{feff}`), `\r\n` และข้อความไทยได้ปลอดภัย |
| **5** | เครือข่ายและโปรแกรมภายนอก | **มีปัญหา** | ไม่มีส่วนเครือข่าย (ไม่เกี่ยว) · โปรแกรมภายนอก (`ffmpeg`/`ffprobe`): `vid_play` บล็อกที่ `stdout.read` ไม่สามารถ kill ทันทีเมื่อสั่งหยุด; `scan` บล็อกที่ `lines()` |
| **6** | Rust Idioms Performance และ API | **มีปัญหา** | `vidplay::play_args` ไม่สอดคล้องกับ `vidframes::frames_filter` (ขาด HDR tonemap และแก้ SAR); `key_of` สนตัวพิมพ์บน Windows |
| **7** | Test Audit | **มีปัญหา** | `vidplay_tests.rs` ไม่มี `.unwrap()` (ดีมาก!), แต่ `vidframes_tests.rs` มี `.unwrap()` 14 จุด และยังขาดเทส error path / เคสขอบหลายจุด |

---

### 4. บั๊กจริงและจุดเสี่ยง (P0 และ P1)

*(ไม่พบ P0 ที่ทำลายไฟล์หนังต้นฉบับ แต่พบจุดเสี่ยงระดับ **P1** จำนวน 6 จุด)*

#### 🟠 [P1-1] `vid_keys_load` อ่านไฟล์ไม่จำกัดขนาด (เสี่ยง OOM) และทำ File I/O แบบ Sync บน Main Thread
- **ระดับความรุนแรง:** 🟠 **P1 (สูง)** — หากผู้ใช้เผลอเลือกไฟล์หนัง (เช่น 10 GB) ในหน้าต่างเปิดไฟล์ keyframe โปรแกรมจะโหลดทั้งไฟล์เข้า RAM บน Main Thread จนค้างและดับทันที (OOM)
- **ไฟล์ / ฟังก์ชัน / บรรทัด:** [vidframes.rs#L451-L473](file:///D:/movie-shelf/src-tauri/src/video/vidframes.rs#L451-L473) — `vid_keys_load`, `vid_keys_save`
- **สาเหตุ:** ใช้ `std::fs::read(&path)` โดยไม่จำกัดขนาดไฟล์ก่อนอ่าน และทั้ง `vid_keys_load` / `vid_keys_save` เป็น sync command ที่รันบน Main Thread
- **ตัวอย่าง Input ที่ทำให้พัง:** ผู้ใช้กดเปิดไฟล์ keyframe แล้วเผลอคลิกเลือกไฟล์ `.mkv` ขนาด 15 GB
- **วิธีแก้:** ตั้งเพดานขนาดไฟล์ (เช่น `MAX_KEYS_BYTES = 16 * 1024 * 1024` โดยอ่านด้วย `.take(MAX + 1)` แล้วคืน `Err("ไฟล์ใหญ่เกินไป ไม่ใช่ไฟล์ keyframe")` ถ้าเกิน) และเปลี่ยน `vid_keys_load`/`vid_keys_save` เป็น `async fn` + `spawn_blocking`

#### 🟠 [P1-2] ไม่เช็ก `is_finite()` ใน `seek_args`, `vid_scenes`, และ `parse_packet` *(ยืนยันข้อสงสัยจาก `REVIEW-grab.md`!)*
- **ระดับความรุนแรง:** 🟠 **P1 (สูง)** — ส่ง `-ss inf` หรือ `scdet=t=NaN` เข้า `ffmpeg` กระทบทั้ง `video/` และ `grab/` ที่เรียกใช้ `seek_args` ร่วมกัน
- **ไฟล์ / ฟังก์ชัน / บรรทัด:** [vidframes.rs#L79-L86](file:///D:/movie-shelf/src-tauri/src/video/vidframes.rs#L79-L86) (`parse_packet`), [L258-L261](file:///D:/movie-shelf/src-tauri/src/video/vidframes.rs#L258-L261) (`seek_args`), [L374](file:///D:/movie-shelf/src-tauri/src/video/vidframes.rs#L374) (`vid_scenes`)
- **สาเหตุ:**
  1. `seek_args` ใช้ `ss.max(0.0)` ซึ่งกัน `NaN` ได้ แต่ถ้า `ss = f64::INFINITY` จะได้ `"inf"` ส่งเข้า `-ss inf`
  2. `vid_scenes` ใช้ `threshold.unwrap_or(10.0).clamp(1.0, 100.0)` ซึ่งถ้า `threshold = Some(f64::NAN)` ค่าที่ได้คือ `NaN` ส่งเข้า `scdet=t=NaN`
  3. `parse_packet` ใช้ `v.parse::<f64>().ok()` โดยไม่กรอง `.filter(|x| x.is_finite())`
- **ตัวอย่าง Input ที่ทำให้พัง:** `seek_args(p, f64::INFINITY, 1)` หรือ `vid_scenes(app, movie, Some(f64::NAN))`
- **วิธีแก้:** เช็ก `is_finite()` ใน `seek_args` (`if ss.is_finite() { ss.max(0.0) } else { 0.0 }`), ใน `vid_scenes` (`threshold.filter(|v| v.is_finite()).unwrap_or(10.0).clamp(1.0, 100.0)`), และ `.filter(|x| x.is_finite())` ใน `parse_packet`

#### 🟠 [P1-3] `vid_table` และ `vid_scenes` ใช้ `load` แทน `fetch_add(1)` ทำให้รันงานหนักซ้อนกันได้
- **ระดับความรุนแรง:** 🟠 **P1 (สูง)** — หากเรียกซ้ำหรือเปลี่ยนเรื่องโดยไม่ได้กดหยุดก่อน งาน `ffprobe`/`ffmpeg scdet` ตัวเก่าจะไม่หยุดและรันซ้อนแย่ง CPU/ดิสก์พร้อมกันหลายตัว
- **ไฟล์ / ฟังก์ชัน / บรรทัด:** [vidframes.rs#L239](file:///D:/movie-shelf/src-tauri/src/video/vidframes.rs#L239) (`vid_table`), [L367](file:///D:/movie-shelf/src-tauri/src/video/vidframes.rs#L367) (`vid_scenes`)
- **สาเหตุ:** บรรทัด 239 และ 367 ใช้ `TABLE_GEN.load(...)` / `SCENE_GEN.load(...)` ทำให้เลข `my_gen` ของงานเก่ากับงานใหม่เท่ากัน (ต่างจาก `vidplay.rs#L50` ที่ใช้ `GEN.fetch_add(1) + 1`)
- **ตัวอย่าง Input ที่ทำให้พัง:** ผู้ใช้กด "หาจุดเปลี่ยนฉาก" แล้วเปลี่ยนไปเปิดเรื่องอื่นแล้วกด "หาจุดเปลี่ยนฉาก" อีกรอบ → `ffmpeg` 2 ตัวรันถอดภาพทั้งเรื่องพร้อมกัน
- **วิธีแก้:** เปลี่ยนเป็น `let my_gen = TABLE_GEN.fetch_add(1, Ordering::SeqCst) + 1;` และ `SCENE_GEN.fetch_add(1, Ordering::SeqCst) + 1;` เพื่อให้งานใหม่ยกเลิกงานเก่าอัตโนมัติ

#### 🟠 [P1-4] `disk_save` ใช้ชื่อ `.tmp` คงที่เสี่ยงเขียนชนกัน + ไม่มี `sync_all()` + ทิ้งไฟล์ค้างเมื่อเขียนไม่สำเร็จ
- **ระดับความรุนแรง:** 🟠 **P1 (สูง)** — หากบันทึกแคชพร้อมกัน 2 เธรด ไฟล์ `.tmp` จะถูกเขียนทับกลางทางจนแคชเสียหรือค้างขยะ
- **ไฟล์ / ฟังก์ชัน / บรรทัด:** [vidframes.rs#L206-L213](file:///D:/movie-shelf/src-tauri/src/video/vidframes.rs#L206-L213) — `disk_save`
- **สาเหตุ:** ใช้ `f.with_extension("tmp")` ชื่อเดียวกันเสมอ, ใช้ `std::fs::write` โดยไม่ `sync_all()`, และหาก `std::fs::write(&tmp, &bytes)` ล้มกลางทางจะไม่ลบ `.tmp` ทิ้ง
- **ตัวอย่าง Input ที่ทำให้พัง:** `vid_table` และ `vid_scenes` เรียก `table_of` พร้อมกันสำหรับหนังเรื่องเดียวกัน → ทั้งสองเธรดเขียน `xxx.tmp` พร้อมกัน
- **วิธีแก้:** ใช้ชื่อไฟล์ชั่วคราวที่ไม่ซ้ำ (เช่น ต่อท้าย `pid` + เลขสุ่ม/นับ) เปิดด้วย `OpenOptions::create_new`, เรียก `sync_all()` ก่อน `rename`, และลบไฟล์ชั่วคราวทิ้งทุกกรณีที่เขียนหรือ rename ล้ม

#### 🟠 [P1-5] `vid_play` มี `buf` โตไม่จำกัด (เสี่ยง OOM) และ `stdout.read` บล็อกการสั่งหยุด `ffmpeg` ทันที
- **ระดับความรุนแรง:** 🟠 **P1 (สูง)** — หากสตรีม `ffmpeg` เสียไม่มี `FF D9` บัฟเฟอร์จะโตกินแรมไม่จำกัด และเมื่อสั่ง `vid_play_stop` โปรเซส `ffmpeg` จะยังไม่ถูกฆ่าทันทีจนกว่า `read` จะคืนค่า
- **ไฟล์ / ฟังก์ชัน / บรรทัด:** [vidplay.rs#L60-L73](file:///D:/movie-shelf/src-tauri/src/video/vidplay.rs#L60-L73) — `vid_play`, `vid_play_stop`
- **สาเหตุ:** `buf.extend_from_slice(&chunk[..n])` ไม่มีเพดานขนาดหาก `take_jpegs` คืน `used == 0` ต่อเนื่อง และลูปเช็ก `GEN` เฉพาะก่อน `stdout.read`
- **ตัวอย่าง Input ที่ทำให้พัง:** ไฟล์หนังเสียทำให้ `ffmpeg` พ่นข้อมูลไม่จบภาพหรือค้างอ่าน → แรมโตเรื่อยๆ หรือกดหยุดแล้วโปรเซสค้าง
- **วิธีแก้:** ตั้งเพดาน `buf.len() <= 32 * 1024 * 1024` (เกินให้หยุดและคืน `Err`) และเก็บ kill handle ไว้ใต้ Mutex เพื่อให้ `vid_play_stop` สั่ง kill `ffmpeg` ได้ทันที

#### 🟠 [P1-6] `vidplay::play_args` ลืมใส่ตัวแปลงสี HDR (`sdr_pre`), แก้ SAR (`full_filter`), และดัก `ss.is_finite()`
- **ระดับความรุนแรง:** 🟠 **P1 (สูง)** — โหมดเล่นแบบ Aegisub สีหนัง HDR ซีดจืดและ DVD anamorphic ภาพบีบแคบ **ไม่ตรงกับภาพนิ่งของ `vid_frames`** ทันทีที่กดเล่น + `f64::INFINITY` หลุดเข้า `-ss inf`
- **ไฟล์ / ฟังก์ชัน / บรรทัด:** [vidplay.rs#L24-L37](file:///D:/movie-shelf/src-tauri/src/video/vidplay.rs#L24-L37) — `play_args` (เทียบกับ [vidframes.rs#L311-L313](file:///D:/movie-shelf/src-tauri/src/video/vidframes.rs#L311-L313) `frames_filter`)
- **สาเหตุ:** ตอนแก้ BUGS ข้อ 444.2 (AUDIT-2026-12-12 ข้อ 17) แก้เฉพาะ `vidframes::frames_filter` แต่ลืมแก้ `vidplay::play_args` ซึ่งยังใช้ `scale=-2:{h}` ตรงๆ และใช้ `ss.max(0.0)` โดยไม่เช็ก `ss.is_finite()`
- **ตัวอย่าง Input ที่ทำให้พัง:** เปิดหนัง HDR10 หรือ DVD 16:9 anamorphic ในหน้าแก้ซับ (โหมดตัวเล่น Aegisub) → ภาพตอนหยุดสีสวย/สัดส่วนถูก แต่พอกด Play ภาพเปลี่ยนเป็นสีซีด/สัดส่วนบีบแคบทันที
- **วิธีแก้:** ส่ง `vidframes::frames_filter(&crate::grab::hdr::color_of(&tools, &p), h)` เข้า `play_args` (ให้ใช้ตัวกรองสี+SAR ชุดเดียวกับ `vid_frames`) และเช็ก `ss.is_finite()`

---

### 5. จุดปรับสไตล์และโครงสร้าง (P2)

1. **[vidframes.rs#L229](file:///D:/movie-shelf/src-tauri/src/video/vidframes.rs#L229) (`need`) และ [vidplay.rs#L52](file:///D:/movie-shelf/src-tauri/src/video/vidplay.rs#L52) (`vid_play`):** เปลี่ยน `.exists()` เป็น `.is_file()`
2. **[vidframes.rs#L156](file:///D:/movie-shelf/src-tauri/src/video/vidframes.rs#L156) (`key_of`):** ใช้ `p.display()` แบบสนตัวพิมพ์เล็ก-ใหญ่บน Windows ทำให้ `D:\A.mkv` กับ `d:\a.mkv` สร้างไฟล์ `vidcache` ซ้ำ 2 ก้อน ควร normalize แบบ `trick::key_of`
3. **[vidframes.rs#L282](file:///D:/movie-shelf/src-tauri/src/video/vidframes.rs#L282) (`split_jpegs`):** ควรเช็ก `let len = ((b[j] as usize) << 8) | b[j + 1] as usize; if len < 2 { break 'outer; }` เพื่อตัดจบสะอาดเมื่อเจอความยาวก้อน JPEG ผิดรูป (`0` หรือ `1`)
4. **[vidframes.rs#L405-L406](file:///D:/movie-shelf/src-tauri/src/video/vidframes.rs#L405-L406) (`x264`):** เปลี่ยน `let p = l.find("type:")?; l[p + 5..].chars().next()` เป็น `l.split_once("type:")?.1.chars().next()` เลี่ยงการบวก byte index เอง
5. **[vidframes.rs#L117-L118](file:///D:/movie-shelf/src-tauri/src/video/vidframes.rs#L117-L118) (`scan`):** ใช้ `u32::try_from(...).unwrap_or(0)` แทน `as u32`
6. **[vidplay.rs#L42, L74](file:///D:/movie-shelf/src-tauri/src/video/vidplay.rs#L42) (`take_jpegs`, `vid_play`):** `let _ = child.wait();` ยังไม่เช็ก exit status กรณี `ffmpeg` ล้มกลางคัน และ `take_jpegs` คำนวณ `used` ด้วย pointer arithmetic (สามารถคืน offset จาก `split_jpegs` แทนได้)

---

### 6. จุดโหว่ของเทส (Test Audit)

1. **สถานะ Zero Tolerance (`.unwrap()`):**
   - *ชมเชย:* [vidplay_tests.rs](file:///D:/movie-shelf/src-tauri/src/video/vidplay_tests.rs) **ไม่มี `.unwrap()` เลย!**
   - *ต้องแก้:* [vidframes_tests.rs](file:///D:/movie-shelf/src-tauri/src/video/vidframes_tests.rs) ยังมี `.unwrap()` **14 จุด** (บรรทัด `35, 42, 60, 61, 62, 63, 64, 65, 70, 85 (×2), 98, 102 (×2)`)
2. **เคสขอบและ Error Path ที่ยังขาดเทสคุม:**
   - `vidframes.rs`: ขาดเทส `split_jpegs` กับ JPEG ผิดรูป (`len < 2`, ตัดขาดกลาง SOS), `frame_near` กรณี `times` ว่าง/เวลาติดลบ/เกินท้ายเรื่อง, `seek_args` กับ `f64::INFINITY`, และ `vid_keys_load` กับไฟล์ขนาดเกินเพดาน
   - `vidplay.rs`: ขาดเทส `play_args` กับ `f64::INFINITY` และการรับตัวกรอง HDR/SAR ให้ตรงกับ `vidframes::frames_filter`

---

### 7. Actionable Checklist (ชุดที่ 2 — สำหรับส่งให้ AI ลงมือแก้)

> **ข้อกำหนด:** แก้เฉพาะรายการด้านล่าง ห้ามรีแฟกเตอร์นอกรายการ ห้ามเปลี่ยน public API ที่ไม่จำเป็น และห้ามเพิ่ม crate ใหม่

1. **[P1] จำกัดขนาดอ่านไฟล์ใน `vid_keys_load` และทำ `vid_keys_load`/`vid_keys_save` เป็น Async**
   - **ไฟล์:** `src-tauri/src/video/vidframes.rs`, `src-tauri/src/video/vidframes_tests.rs`
   - **ฟังก์ชัน:** `vid_keys_load`, `vid_keys_save`
   - **สิ่งที่ต้องเปลี่ยน:** อ่านไฟล์ด้วย `.take(MAX_KEYS_BYTES + 1)` (เช่น 16 MB) ถ้าเกินคืน `Err` (ห้ามตัดเงียบ) และเปลี่ยนทั้งสองคำสั่งเป็น `pub async fn` + `spawn_blocking`
   - **ผลที่ต้องได้:** ไม่เกิด OOM ถ้าผู้ใช้เผลอเลือกไฟล์หนัง และไม่บล็อก Main Thread
   - **ชื่อเทสที่ต้องเพิ่ม:** `load_keys_file_rejects_oversized_input`

2. **[P1] ดัก `is_finite()` ใน `seek_args`, `vid_scenes`, `parse_packet` และเปลี่ยน `TABLE_GEN`/`SCENE_GEN` เป็น `fetch_add(1)` + แก้ `disk_save`**
   - **ไฟล์:** `src-tauri/src/video/vidframes.rs`, `src-tauri/src/video/vidframes_tests.rs`
   - **ฟังก์ชัน:** `seek_args`, `vid_scenes`, `parse_packet`, `vid_table`, `disk_save`, `key_of`, `need`
   - **สิ่งที่ต้องเปลี่ยน:** ดัก `is_finite()` ทั้ง 3 จุด; เปลี่ยน `TABLE_GEN`/`SCENE_GEN` ตอนเริ่มงานเป็น `fetch_add(1) + 1`; ใช้ชื่อ `.tmp` ไม่ซ้ำ + `sync_all()` + ลบเมื่อพังใน `disk_save`; normalize path ใน `key_of` และใช้ `.is_file()` ใน `need`
   - **ผลที่ต้องได้:** ไม่มี `-ss inf` / `scdet=t=NaN` หลุดเข้า `ffmpeg` (ปิดช่องโหว่ทั้ง `video/` และ `grab/`), งานเก่าหยุดอัตโนมัติเมื่อเริ่มงานใหม่, และแคชไม่เขียนชนกัน
   - **ชื่อเทสที่ต้องเพิ่ม:** `seek_args_sanitizes_non_finite_and_frame_near_handles_empty`

3. **[P1] แก้ `vidplay.rs` ให้ใช้ตัวกรองสี HDR + แก้ SAR ชุดเดียวกับ `vidframes` + จำกัดขนาด `buf` + ดัก `is_finite()`**
   - **ไฟล์:** `src-tauri/src/video/vidplay.rs`, `src-tauri/src/video/vidplay_tests.rs`
   - **ฟังก์ชัน:** `play_args`, `vid_play`, `vid_play_stop`
   - **สิ่งที่ต้องเปลี่ยน:** ส่งตัวกรองจาก `vidframes::frames_filter` เข้า `play_args` (แทน `scale=-2:{h}` ตรงๆ), ดัก `ss.is_finite()`, จำกัดขนาด `buf` ไม่เกิน 32 MB, เปลี่ยน `.exists()` เป็น `.is_file()`, และเพิ่ม `-threads 4`
   - **ผลที่ต้องได้:** กดเล่นในโหมด Aegisub สี HDR และสัดส่วน DVD ตรงกับภาพนิ่งเป๊ะ และไม่เสี่ยง OOM จากสตรีมเสีย
   - **ชื่อเทสที่ต้องเพิ่ม:** `play_args_applies_hdr_sar_filter_and_sanitizes_infinity`

4. **[P2 / Test Audit] ลบ `.unwrap()` ทั้ง 14 จุดใน `vidframes_tests.rs` และเพิ่มเทส `split_jpegs` ผิดรูป**
   - **ไฟล์:** `src-tauri/src/video/vidframes.rs`, `src-tauri/src/video/vidframes_tests.rs`
   - **ฟังก์ชัน:** `split_jpegs`, `x264`, และฟังก์ชันเทสใน `vidframes_tests.rs`
   - **สิ่งที่ต้องเปลี่ยน:** เช็ก `len < 2` ใน `split_jpegs`, เปลี่ยน `x264` เป็น `split_once("type:")`, และเปลี่ยน `.unwrap()` ทั้ง 14 จุดใน `vidframes_tests.rs` เป็น `.expect("...")` หรือ `?`
   - **ผลที่ต้องได้:** ไฟล์เทสทั้งหมดใน `video/` ผ่านกฎ Zero Tolerance (0 `.unwrap()`)
   - **ชื่อเทสที่ต้องเพิ่ม:** `split_jpegs_handles_malformed_zero_length_segment`

### คำสั่งตรวจสอบหลังแก้ (ต้องผ่าน 0 warning)
```bash
cargo fmt
cargo clippy --all-targets --all-features -- -D warnings
cargo test --all-features
cargo audit
```

### 8. มุมมองที่อาจตกหล่น & ไอเดียต่อยอด (Blind Spots & Nice-to-Have)
- **ความสอดคล้องของสี/สัดส่วนระหว่างภาพนิ่ง (`vid_frames`) กับโหมดเล่นแบบ Aegisub (`vid_play`):** จุดนี้เป็นตัวอย่างคลาสสิกของการแก้บั๊กแค่จุดเดียวแล้วลืมคู่แฝดของมัน — ตอนแก้ HDR/SAR ใน `vid_frames` ลืมแก้ใน `vid_play` ทำให้ภาพเปลี่ยนสีและสัดส่วนทันทีที่กด Play
- **ขนาดและเวลาโหลดแคช `vidcache` (`vidframes.rs`):** ตอนนี้เก็บ `times: Vec<i32>` ของหนัง 2 ชม. (~172,800 เฟรม) เป็น JSON ล้วน (~2.5 MB/เรื่อง) ถ้าเปลี่ยนเก็บเป็นไบนารีง่ายๆ (หรือ delta-encoded) ขนาดไฟล์จะเล็กลง ~4 เท่าและโหลดเปิดหนังซ้ำเร็วขึ้นหลายเท่าตัว
- **`vid_play` ลืมจำกัด `-threads` เหมือนจุดอื่น (`vidplay.rs`):** การเล่นภาพต่อเนื่องด้วย `ffmpeg` โดยไม่จำกัดเธรดอาจกิน CPU สูงเกินจำเป็นบนเครื่องหลายคอร์ ควรใส่ `-threads 4` ให้สอดคล้องกับ `full.rs` และ `scenes()`
- **การเปิดไฟล์ Keyframe รูปแบบอื่น (`vidframes.rs`):** `vid_keys_save` บังคับเฉพาะ `.txt` (ดีมากสำหรับกันทับไฟล์หนัง) แต่ถ้าผู้ใช้ต้องการบันทึกเป็น `.log` หรือ `.keyframes` สำหรับโปรแกรมอื่น อาจพิจารณาอนุญาตนามสกุลข้อความปลอดภัยเพิ่ม (เช่น `.txt`, `.log`, `.keyframes`)
