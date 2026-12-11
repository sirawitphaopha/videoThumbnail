# รายงานตรวจบั๊ก — Medikammer (movie-shelf)

- **วันที่ตรวจ:** 11 ธันวาคม 2569
- **รับ BUGS:** ข้อ 330 ตรวจทานผลโดย Claude (ตารางท้ายไฟล์) · ข้อ 333 ใส่ commit
- **ผู้ตรวจ:** Antigravity (ตรวจโค้ดแบบอ่านอย่างเดียว ไม่คอมไพล์ ไม่รันโปรแกรม ไม่แก้โค้ด)
- **จุดอ้างอิง:** รุ่น `0.12.2`, commit `c3455b7` รวมไฟล์ที่แก้ไขค้างอยู่ใน working tree (`windowMinLock`, `Dropdown.tsx`, `LogViewer.tsx`, `winutil.rs`)
- **ขอบเขต:** ตรวจทั้งฝั่ง Rust (`src-tauri/src/` ครบทุกโมดูล เน้นงานใหม่ตั้งแต่ v0.12.0–0.12.2 และ working tree) และฝั่ง React/TypeScript (`src/` รวมถึงการจับคู่ command/event ระหว่างหน้าจอกับฝั่ง Rust)

## สรุปภาพรวม

- **ยืนยันจากโค้ดโดยตรง (Confirmed):** **16 ข้อ** (ฝั่ง Rust 9 ข้อ · ฝั่ง React/TS 7 ข้อ)
  - ระดับ **P1** (กระทบการใช้งานจริงชัด / รั่วโปรเซส / ฟีเจอร์หลักทำงานผิด): 4 ข้อ (ข้อ 1, 2, 10, 11)
  - ระดับ **P2** (บั๊กชัดเจนในเงื่อนไขเฉพาะ / ย้อนหลังจากการเปลี่ยน crate / สิ้นเปลืองทรัพยากร / panic บนอินพุตผิดรูป): 12 ข้อ (ข้อ 3–9, 12–16)
- **กรณีขอบ / Race condition ที่ควรป้องกันเพิ่ม (Plausible edge cases):** **5 ข้อ** (ข้อ 17–21)
- **จุดที่ตรวจแล้วไม่พบบั๊ก:**
  - สัญญาเรียกคำสั่ง Tauri (`call(...)` ทั้ง 247 คำสั่งใน `src/lib/api/` vs `src-tauri/src/lib.rs`) และชื่อ event (`listen` vs `emit`) ตรงกันครบ
  - การย้ายไปใช้ `realfft`, `base64`, `unicode-segmentation`, `fast_image_resize`, `strsim`, `trash`, `oxipng` และ `app/rename.rs` โดยรวมเรียบร้อยดี

---

## ส่วนที่ 1: บั๊กที่ยืนยันได้จากโค้ดโดยตรง — ฝั่ง Rust (9 ข้อ)

### 1. [P1] `grab/trick.rs` ไม่ผูก `ffmpeg.exe` เข้า Job Object — ปิดโปรแกรมแล้ว `ffmpeg` ค้างทำงานต่อเบื้องหลัง
- **ไฟล์:** `src-tauri/src/grab/trick.rs` บรรทัด 88–100, 124–129
- **สาเหตุในโค้ด:** `run_ff()` เรียก `cmd.spawn()` โดยไม่ได้เรียก `crate::app::winutil::kill_with_app(&child)` ต่างจากจุดอื่นทั้งหมด (`grab/full.rs:83`, `grab/thumbs.rs:64`, `app/tools.rs:87`, `app/outfile.rs:211`) และ `trick_start` ไม่ได้ถือ `JobGuard` ด้วย
  ```rust
  fn run_ff(mut cmd: Command, movie: &str, send: &dyn Fn()) -> Option<bool> {
      let Ok(mut child) = cmd.spawn() else { return Some(false) };
  ```
- **ผลกระทบ:** หากปิดโปรแกรม (หรือโปรแกรมล่ม) ระหว่างที่ trickplay กำลังถอดภาพตัวอย่าง 2 รอบอยู่ `ffmpeg.exe` จะค้างทำงานต่อในพื้นหลัง ถือ handle ไฟล์หนังไว้ และเขียน JPEG ลงโฟลเดอร์แคชต่อจนกว่าจะจบ
- **แนวทางแก้:** เรียก `crate::app::winutil::kill_with_app(&child);` ทันทีหลัง `cmd.spawn()` สำเร็จ

---

### 2. [P1] `grab/trick.rs` มี TOCTOU race ระหว่าง `RUNNING` กับ `DROPPED` และ `trick_start` ไม่ล้าง `DROPPED`
- **ไฟล์:** `src-tauri/src/grab/trick.rs` บรรทัด 116–142, 150–157
- **สาเหตุในโค้ด:**
  1. เธรดทำงานลบ `m2` ออกจาก `DROPPED` (บรรทัด 138) **ก่อน** ลบออกจาก `RUNNING` (บรรทัด 140) โดยใช้ Mutex แยกกันสองตัว
  2. `trick_drop` เช็ก `RUNNING` (บรรทัด 153) ถ้ายังเจอจะใส่ `movie` เข้า `DROPPED` (บรรทัด 155) แล้วคืน `Ok(())` โดยไม่ลบโฟลเดอร์ `dir`
  3. `trick_start` ไม่เคยลบ `movie` ออกจาก `DROPPED` ก่อนเริ่มรอบใหม่
- **ผลกระทบ:** ถ้า `trick_drop` เข้ามาแทรกระหว่างบรรทัด 138 กับ 140:
  - โฟลเดอร์แคช `d2` ไม่ถูกลบ (รั่วบนดิสก์)
  - ชื่อ `movie` ค้างอยู่ใน `DROPPED` ทำให้เมื่อเปิดหนังเรื่องเดิมอีกครั้งในเซสชันเดียวกัน `run_ff` จะเห็น `is_dropped(movie) == true` ตั้งแต่รอบแรก แล้วสั่ง kill `ffmpeg` และลบแคชทิ้งทันที
- **แนวทางแก้:** รวม `RUNNING` และ `DROPPED` ไว้ใต้ Mutex เดียวกัน และให้ `trick_start` ลบ `movie` ออกจาก `DROPPED` (หรือใช้รุ่น/token ประจำรอบ) ก่อนเริ่มงาน

---

### 3. [P2] ผลกระทบย้อนกลับจาก `quick-xml`: `userdict::remove_in` ลบและแก้คำที่มี `'` หรือ `"` ของเดิมไม่ได้
- **ไฟล์:** `src-tauri/src/ocr/userdict.rs` บรรทัด 62–71, 99–103 · `src-tauri/src/ocr/ocrfix_words.rs` บรรทัด 17 · `src-tauri/src/app/xml.rs` บรรทัด 42–44
- **สาเหตุในโค้ด:** ก่อน commit `077e82a` ฟังก์ชัน `xml_escape` แปลงเฉพาะ `&`, `<`, `>` ดังนั้นคำที่มี `'` หรือ `"` (เช่น `don't`, `O'Brien`) ถูกเขียนไว้เป็น `<word>don't</word>` (ตรงกับรูปแบบของ Subtitle Edit ด้วย) แต่หลังเปลี่ยนไปใช้ `quick_xml::escape::escape` มันแปลง `'` → `&apos;` และ `"` → `&quot;` ด้วย
  - ตอนอ่าน `list_in` ผ่าน `quick-xml` จะได้ `"don't"` ตามปกติ
  - แต่ตอนลบ `remove_in` เทียบสตริงตรง ๆ:
    ```rust
    let one = format!("<{tag}>{}</{tag}>", xml_escape(entry));
    if !doc.contains(&one) { return Ok(false); }
    ```
    ซึ่งค้นหา `<word>don&apos;t</word>` ไม่เจอใน `<word>don't</word>` จึงคืน `Ok(false)` เงียบ ๆ
- **ผลกระทบ:** คำเก่าก่อน v0.12.2 หรือคำจาก Subtitle Edit ที่มี `'` / `"` จะลบจากหน้าตั้งค่าไม่ได้ และถ้ากด "แก้คำ" (`user_dict_set`) คำเก่าจะไม่ถูกลบแต่จะเพิ่มคำใหม่ซ้อนเข้าไปแทน
- **แนวทางแก้:** ใน `remove_in` ให้ลบโหนดผ่านการ parse XML หรือเทียบทั้งรูปแบบที่ escape แล้วและรูปแบบเดิม (หรือสร้าง XML ใหม่จากรายการที่กรองแล้ว)

---

### 4. [P2] `subdoc::decode_as` เมินการเลือก `UTF-16LE` / `UTF-16BE` เองเมื่อไฟล์ไม่มี BOM
- **ไฟล์:** `src-tauri/src/subtitle/subdoc/mod.rs` บรรทัด 80–92 · ฝั่งเรียกใช้ `src/components/subedit/editorParts.tsx` บรรทัด 12 (`CHARSETS` มี `"UTF-16LE"`, `"UTF-16BE"`)
- **สาเหตุในโค้ด:**
  ```rust
  c if c != "UTF-16LE" && c != "UTF-16BE" && encoding_rs::Encoding::for_label(c.as_bytes()).is_some() => ...
  _ => decode(b),
  ```
  ทั้ง `"UTF-16LE"` และ `"UTF-16BE"` ถูกกันออกจาก arm ของ `encoding_rs` และไม่มี match arm ของตัวเอง จึงตกไปที่ `_ => decode(b)` ซึ่งถอด UTF-16 เฉพาะเมื่อมี BOM (`FF FE` / `FE FF`) เท่านั้น ถ้าไม่มี BOM จะไปเดาผ่าน `guess_charset(b)` ซึ่งไม่เคยคืน UTF-16
- **ผลกระทบ:** ผู้ใช้สั่งเปิดซับใหม่ด้วยรหัส `UTF-16LE` หรือ `UTF-16BE` กับไฟล์ที่ไม่มี BOM แล้วโปรแกรมเมินค่าที่เลือก กลายเป็นตัวหนังสือเพี้ยน (หรือถ้าไฟล์มี BOM อีกฝั่งก็จะเมินการสลับ)
- **แนวทางแก้:** เพิ่ม match arm สำหรับ `"UTF-16LE"` และ `"UTF-16BE"` โดยตรง (ตัด BOM ถ้าตรงฝั่ง แล้วถอดเป็น UTF-16LE/BE ตามที่ผู้ใช้เลือก)

---

### 5. [P2] `app/library/watch.rs` โฟลเดอร์หนังที่ถอดไดรฟ์ออกทำให้รีเซ็ต watcher ทุกโฟลเดอร์ทุก 60 วินาที และสแปม `actlog`
- **ไฟล์:** `src-tauri/src/app/library/watch.rs` บรรทัด 181–212, 281–284
- **สาเหตุในโค้ด:** เมื่อมีโฟลเดอร์หนังอย่างน้อย 1 โฟลเดอร์ที่ `w.watch(...)` ล้มเหลว (เช่น external HDD ที่ถอดออกอยู่) `refresh()` จะตั้ง `FAILED = true` จากนั้นทุก 60 วินาที (`RETRY`) `worker()` จะเรียก `refresh(&app)` ซึ่งสั่ง `c.watcher = None;` เพื่อทิ้ง watcher ของทุกโฟลเดอร์แล้วสร้างใหม่ทั้งหมด พร้อมจดลง `actlog` ทุกรอบ
- **ผลกระทบ:** ระหว่างที่ถอดไดรฟ์หนึ่งไว้:
  1. โฟลเดอร์อื่นที่ปกติจะถูกถอด-สร้าง watcher ใหม่ทุก 60 วินาที เกิดช่องว่างที่อาจพลาด event จากระบบไฟล์
  2. บันทึกการใช้งาน (`actlog`) ถูกเขียนสแปมทุก 1 นาที (~1,440 บรรทัด/วัน)
- **แนวทางแก้:** เก็บเฉพาะรายชื่อโฟลเดอร์ที่ยัง watch ไม่สำเร็จไว้ลอง `w.watch()` เพิ่มเข้า watcher เดิมเมื่อโฟลเดอร์นั้นกลับมาอยู่จริง โดยไม่ทิ้ง watcher เดิมและไม่จดซ้ำถ้าผลเหมือนเดิม

---

### 6. [P2] `app/library/watch.rs` ไฟล์ที่ถูกโปรแกรมอื่นถืออยู่ (`busy`) หลุดเงื่อนไข `QUIET` — วนตรวจทุก 1 วินาทีนานสุด 6 ชั่วโมง
- **ไฟล์:** `src-tauri/src/app/library/watch.rs` บรรทัด 97–100, 266, 291–306
- **สาเหตุในโค้ด:** ใน `judge()` เมื่อขนาดไฟล์นิ่งแต่เปิดแบบ exclusive ไม่ได้ (`busy == true`) ฟังก์ชันคืน `Verdict::Wait` โดยไม่ได้อัปเดต `st.last_event = now` ทำให้ใน `worker()` เงื่อนไข `now.duration_since(st.last_event) < QUIET` เป็น `false` ตลอดเวลา
- **ผลกระทบ:** หากมีไฟล์หนังใหม่/แก้ที่ถูกโปรแกรมอื่นเปิดค้างไว้ (เช่น torrent กำลัง seed หรือโปรแกรมเล่นหนังเปิดอยู่) `worker()` จะยิง `probe_of(p)` (`fs::metadata` + Win32 `CreateFileW` share_mode 0) และ `known_of()` (ล็อก `LibraryStore.movies` แล้ววนเทียบทุกเรื่องด้วย `.to_lowercase()`) **ทุก 1 วินาที** และทุกครั้งที่มี event อื่นเข้ามา นานต่อเนื่องสูงสุด 6 ชั่วโมง (`GIVE_UP`)
- **แนวทางแก้:** อัปเดต `st.last_event = now` (หรือเก็บ `next_check` แบบ backoff เช่น 5–15 วินาที) เมื่อคืน `Verdict::Wait` จากสถานะ `busy`

---

### 7. [P2] `app/hashes.rs` เกิด `usize` underflow panic เมื่อวางข้อความ UTF-8 หลายไบต์ที่ยาว 8 ไบต์
- **ไฟล์:** `src-tauri/src/app/hashes.rs` บรรทัด 96–119
- **สาเหตุในโค้ด:** บรรทัด 98 เลือกชนิด hash จาก `p.len()` (**จำนวนไบต์**) แต่บรรทัด 106 แปลงเป็น `a: Vec<char>` (**จำนวนตัวอักษร**) แล้วบรรทัด 113, 115 คำนวณ `a.len() - 3`
  ```rust
  let algo = match p.len() { 32 => "md5", 40 => "sha1", 64 => "sha256", 8 => "crc32", 128 => "sha512", _ => "" };
  ...
  let diff = if count <= 3 && first >= a.len() - 3 {
  ```
- **ผลกระทบ:** ถ้าวางข้อความอย่าง `"😀😀"` (8 ไบต์ = เข้าเงื่อนไข `"crc32"`, แต่ `a.len() == 2`) เมื่อไฟล์มี `h.crc32` จะคำนวณ `2 - 3` เกิด `usize` underflow panic ในโหมด debug (หรือ wrap เป็น `usize::MAX` ใน release) รวมถึงจัดข้อความที่ไม่ใช่ hex ว่าเป็น hash ได้
- **แนวทางแก้:** เช็ก `p.bytes().all(|b| b.is_ascii_hexdigit())` ก่อนเลือก `algo` และใช้ `a.len().saturating_sub(3)`

---

### 8. [P2] `LibraryStore::scanning` ค้าง `true` ถาวรหาก `scan_library` error ก่อนแตกเธรด
- **ไฟล์:** `src-tauri/src/app/library/mod.rs` บรรทัด 291–299
- **สาเหตุในโค้ด:** ตั้ง `lib.scanning.swap(true, Ordering::SeqCst)` ที่บรรทัด 292 ก่อนเรียกคำสั่งที่อาจคืน `Err` ด้วย `?` (`tools_dir(&app)?`, `app_local_data_dir()?`) โดยไม่มี RAII guard คืนค่า `false`
- **ผลกระทบ:** หาก `tools_dir` หรือ `app_local_data_dir` ล้มเหลว `lib.scanning` จะค้าง `true` ไปตลอดจนกว่าจะปิดเปิดโปรแกรมใหม่ ทำให้สแกนชั้นวางไม่ได้อีก และ `rename_movie` จะติด `"กำลังอ่านโฟลเดอร์อยู่"` ตลอด
- **แนวทางแก้:** เรียก `tools_dir` และ `app_local_data_dir` ให้ผ่านก่อน `lib.scanning.swap(true, ...)` หรือใช้ RAII guard คุมการคืนค่า `scanning = false`

---

### 9. [P2] `subtitle/subconv.rs` รั่วหน่วยความจำทุก `<span>` ด้วย `Box::leak` และ panic เมื่อแท็ก `<p` ผิดรูป
- **ไฟล์:** `src-tauri/src/subtitle/subconv.rs` บรรทัด 130–133, 155–158
- **สาเหตุในโค้ด:**
  1. บรรทัด 133: `stack.push(Box::leak(close.into_boxed_str()));` รั่ว heap ทุกแท็ก `<span>` ในไฟล์ TTML/DFXP ทั้งที่ค่าที่เป็นไปได้มีแค่ 4 ค่าคงที่ (`""`, `"</i>"`, `"</b>"`, `"</b></i>"`)
  2. บรรทัด 155–158: ถ้าแท็ก `<p` ผิดรูป ไม่มี `>` ก่อน `</p>`, `open_end` จะไปเจอ `>` ของ `</p>` ทำให้ `open_end + 1 > close` แล้ว `&after[open_end + 1..close]` panic
- **แนวทางแก้:** เปลี่ยน `close` เป็น `match (it, bo)` คืน `&'static str` โดยตรง และเช็ก `if open_end >= close { break; }` (หรือข้ามแท็กที่ผิดรูป) ก่อน slice

---

## ส่วนที่ 2: บั๊กที่ยืนยันได้จากโค้ดโดยตรง — ฝั่ง React / TypeScript (7 ข้อ)

### 10. [P1] กด "ต่อจากที่ค้าง" บนชั้นวางกับหนังเรื่องที่ยังค้างอยู่ในหน้าดูหนัง → กระโดดกลับไป `0:00`
- **ไฟล์:** `src/lib/watchJob.ts` บรรทัด 74–88 · `src/App.tsx` บรรทัด 104, 164 · `src/pages/shelf/watchItems.tsx` บรรทัด 9–14
- **สาเหตุในโค้ด:** เมื่อกด "ต่อจากที่ค้าง" บนชั้นวาง จะเรียก `watchOpen(movie, id, 0, true, false)` ซึ่งถ้า `st.movie === movie` จะเข้าเงื่อนไขบรรทัด 77 ก่อนถึงบรรทัด 87 ที่อ่าน `resumeAt(movie)`:
  ```ts
  if (st.movie === movie && st.load !== "err") {
    setWatch({ id: id ?? st.id, startMs, posMs: startMs, seekReq: st.seekReq + 1 });
    if (play) void vidApi.watchPause(false).catch(() => {});
    return;
  }
  ```
  ทำให้ `startMs = 0` และ `posMs = 0` ทับตำแหน่งเดิม
- **วิธีจำลอง:** เปิดดูหนังเรื่อง A ไปถึงนาทีที่ 25 → สลับกลับหน้าชั้นวาง (ไม่ปิดหนัง) → กด "ต่อจากที่ค้าง 25:00" ของเรื่อง A → หนังจะย้อนกลับไปเล่นที่ `0:00`
- **แนวทางแก้:** ในสาขา `st.movie === movie` ถ้า `!startMs && !fromStart` ให้คง `st.posMs` เดิม (หรือใช้ `resumeAt(movie)` ถ้าไม่มี `posMs`) แทนการบังคับ seek ไป `0`

---

### 11. [P1] Async race ใน `useGrab.ts` ปิด `FrameViewer` ทันทีที่เปิดเฟรมที่กดหัวใจจากชั้นวางหรือคลังภาพ
- **ไฟล์:** `src/pages/framegrab/useGrab.ts` บรรทัด 52–60, 104–108 · ผู้เรียก `src/pages/shelf/DetailFrames.tsx:63`, `src/pages/gallery/useGalleryActs.ts:87`
- **สาเหตุในโค้ด:** เมื่อรับคำขอที่มี `req.view != null`:
  ```ts
  void extract(rangeAround(fr, count, fr.timeAt(n))).then(() => {});
  setGrab({ view: n, tab: "grid" });
  ```
  ข้างใน `extract()` บรรทัด 55 มี `await checkSpace()` ซึ่งคืน control กลับมาให้บรรทัด 107 สั่ง `setGrab({ view: n })` เพื่อเปิด `FrameViewer` ก่อน จากนั้นพอ `checkSpace()` เสร็จ บรรทัด 60 จะรัน `setGrab({ ..., view: null, ... })` ปิด `FrameViewer` ทิ้งทันที
- **วิธีจำลอง:** กดการ์ดเฟรมที่ชอบในแผงรายละเอียดชั้นวาง หรือสั่งเปิดในหน้าเฟรมจากคลังภาพ → ภาพขยายเปิดแวบเดียวแล้วถูกปิดกลับไปหน้าตารางภาพเล็ก
- **แนวทางแก้:** ให้ `extract(r, keepView = false)` ไม่ล้าง `view` เป็น `null` เมื่อ `keepView` เป็น `true` (หรือตั้ง `view: n` หลัง `extract` เตรียมช่วงเสร็จ)

---

### 12. [P2] `ImageView` บนหน้าซับไตเติลที่ซ่อนอยู่แย่งจับ `ArrowLeft`/`ArrowRight` ทั้งโปรแกรม
- **ไฟล์:** `src/components/subviewer/ImageView.tsx` บรรทัด 212–224 · `src/lib/hotkeys.ts` บรรทัด 46
- **สาเหตุในโค้ด:** `App.tsx:121` ซ่อนหน้าที่เคยเปิดด้วย `display: none` แต่ไม่ unmount `ImageView` ผูก `window.addEventListener("keydown", ...)` โดยไม่ได้ตรวจ `usePageActiveRef()` และสั่ง `e.preventDefault()` กับ `ArrowLeft` / `ArrowRight` ทำให้ `useHotkeys` บนหน้าที่เปิดอยู่จริงเห็น `e.defaultPrevented === true` แล้วทิ้ง event ไป (นอกจากนี้ `document.querySelectorAll(".dlg").length > 1` ยังพลาดกรณี `ImageView` ฝังแบบ inline แล้วมี dialog เปิดทับ 1 อัน)
- **วิธีจำลอง:** เปิดไฟล์ซับภาพ (PGS/VobSub) ในหน้าซับไตเติล แล้วสลับไปหน้าดูหนังหรือหน้าเฟรม → กดลูกศรซ้าย/ขวา หน้าซับที่ซ่อนอยู่จะแอบเปลี่ยนหน้าซับและเรียก `subApi.images` พร้อมแย่งปุ่มจากหน้าปัจจุบัน
- **แนวทางแก้:** เช็ก `activeRef.current` จาก `usePageActiveRef()` (เมื่อไม่ได้อยู่ใน modal) และตรวจ modal ที่เปิดทับให้แม่นขึ้น

---

### 13. [P2] หน้าที่ซ่อนอยู่ยังคงค้างใน `escStack` กลาง (แย่งปุ่ม `Esc`) และ `MiPop` วิ่ง `requestAnimationFrame` 60fps ค้าง
- **ไฟล์:** `src/lib/popup.ts:10–32` · `src/pages/framegrab/RangeDialog.tsx:119` · `src/pages/shelf/useMovieMenu.tsx:35` · `src/pages/av/useAvLayout.tsx:45` · `src/pages/watch/MiPop.tsx:16–42`
- **สาเหตุในโค้ด:**
  1. `useEscClose` ในหลายหน้าไม่ได้ผูกกับ `usePageActive()` เมื่อสลับหน้าไปมา รายการของหน้าที่ซ่อนอยู่ยังอยู่บนยอด `escStack` ทำให้กด `Esc` ในหน้าปัจจุบันไปปิดของในหน้าที่ซ่อนอยู่แทน
  2. `MiPop.tsx` ใช้ `createPortal(..., document.body)` จึงหลุดออกนอกกรอบ `display: none` ของหน้าดูหนัง และใน `useLayoutEffect` มีลูป `requestAnimationFrame` เรียก `getBoundingClientRect()` ที่ 60fps ต่อเนื่องแม้หน้าดูหนังจะซ่อนอยู่
- **แนวทางแก้:** ส่ง `active` จาก `usePageActive()` เข้าเงื่อนไขเปิดของ `useEscClose` ทุกจุดในหน้า และหยุด RAF / ปิดหรือซ่อน `MiPop` เมื่อหน้าดูหนังไม่ได้ active

---

### 14. [P2] `Dropdown`: ค้นหาไม่เจอแล้วกด `ArrowDown` ทำให้ `hi` เป็น `NaN` ค้าง + `p.options` ล้างคำค้นตอน re-render
- **ไฟล์:** `src/components/Dropdown.tsx` บรรทัด 83–86, 98–109
- **สาเหตุในโค้ด:**
  1. เมื่อค้นแล้ว `n = list.length === 0` การกด `ArrowDown` คำนวณ `(h + 1) % 0` ได้ `NaN` จากนั้นพอลบคำค้นจนว่าง บรรทัด 86 (`if (open && words.length)`) ไม่ทำงาน `hi` จึงค้างที่ `NaN` ทำให้กดลูกศรขึ้น/ลงไม่ได้อีกจนกว่าจะเอาเมาส์ชี้หรือปิดเปิดใหม่
  2. บรรทัด 83–85 ใส่ `p.options` ใน dependency array ของ `useEffect` ที่สั่ง `setQy("")` ทำให้ parent ที่ส่ง inline array (`options={days.map(...)}`) แล้ว re-render ระหว่างดรอปดาวน์เปิดอยู่ จะล้างคำที่ผู้ใช้กำลังพิมพ์ค้นทันที
- **แนวทางแก้:**
  - ใน `onKey` ให้ `if (!n) return;` ก่อนคำนวณ `ArrowDown`/`ArrowUp` และใน `useEffect` ของ `[qy]` รีเซ็ต `hi` เมื่อ `open` แม้ `words.length === 0`
  - รีเซ็ต `qy` เฉพาะตอน `open` เปลี่ยนจาก `false` → `true` (ไม่ผูกกับ reference ของ `p.options`)

---

### 15. [P2] `LogViewer`: สลับวันเร็ว ๆ แล้วข้อมูลวันเก่าทับวันใหม่ + ไม่มีไฟล์บันทึกแล้วค้าง skeleton ตลอดกาล
- **ไฟล์:** `src/pages/settings/LogViewer.tsx` บรรทัด 32–33, 81–83
- **สาเหตุในโค้ด:**
  1. `useEffect` ทั้งสองตัวไม่มีตัวแปร `live` กันผลลัพธ์เก่า หากสลับจากไฟล์บันทึกใหญ่ไปไฟล์เล็ก ผล `logApi.read(วันเก่า)` ที่มาทีหลังจะเขียนทับ `rows` ขณะที่ดรอปดาวน์แสดงชื่อวันใหม่
  2. ถ้า `logApi.days()` คืน `[]` หรือ error (`days === "bad"`) ค่า `day` จะว่าง `""` บรรทัด 33 จึง `return` ออกโดยไม่แตะ `rows` ทำให้ `rows` ค้าง `null` และตารางแสดงโครงจาง (skeleton) 5 แถวค้างไปตลอด
- **แนวทางแก้:** ใส่ `let live = true; ... return () => { live = false; };` ในทั้งสอง `useEffect` และเมื่อ `!day` ให้ตั้ง `setRows([])` (หรือแสดงข้อความตามสถานะ `days`)

---

### 16. [P2] `uilog.ts` ครอบ `console.error` ด้วย `JSON.stringify` ที่ไม่ดัก error — object วนลูปหรือ `BigInt` ทำให้แครชก่อน log
- **ไฟล์:** `src/lib/uilog.ts` บรรทัด 57–61 (และ `flush` บรรทัด 11–17)
- **สาเหตุในโค้ด:**
  ```ts
  console.error = (...a: unknown[]) => {
    uiLog("ผิดพลาด", "console.error", a.map((x) => (x instanceof Error ? x.stack ?? x.message : typeof x === "string" ? x : JSON.stringify(x))).join(" ").slice(0, 600));
    orig(...a);
  };
  ```
  หากมีโค้ดหรือไลบรารีส่ง DOM node / object ที่มี circular reference / `BigInt` เข้า `console.error` ตัว `JSON.stringify(x)` จะโยน `TypeError` ทันที ทำให้ `orig(...a)` ไม่ได้ทำงานและกลายเป็น exception ซ้อน
  - จุดย่อยใน `flush()` (บรรทัด 11–17): ถ้า `queue.length > 200` จะส่งแค่ 200 รายการแรกแล้วตั้ง `timer = 0` โดยไม่นัดส่งส่วนที่เหลือต่อจนกว่าจะมี `uiLog()` ใหม่เข้ามา
- **แนวทางแก้:** ห่อ `JSON.stringify` ด้วย `try { ... } catch { return String(x); }` และใน `flush()` ถ้า `queue.length > 0` หลัง `splice` ให้ตั้ง `timer = window.setTimeout(flush, 1000)`

---

## ส่วนที่ 3: กรณีขอบ / Race condition ที่ควรป้องกันเพิ่ม (5 ข้อ)

### 17. [P2] `watch::videos_in` ใช้ `p.is_dir()` ตาม symlink/junction (เสี่ยง stack overflow) และไม่ข้าม `originals_folder`
- **ไฟล์:** `src-tauri/src/app/library/watch.rs` บรรทัด 245–260
- **รายละเอียด:** ต่างจาก `app/library/scan.rs:32–33` ที่ใช้ `e.file_type()` (ไม่ตาม symlink/junction) และข้าม `originals_folder`, ฟังก์ชัน `videos_in` ใช้ `p.is_dir()` ถ้ามีโฟลเดอร์ที่ถูกสร้าง/ย้ายเข้ามาแล้วข้างในมี directory junction วนลูปโดยไม่มีไฟล์หนัง `out.len()` จะไม่ถึง `limit` ทำให้ recursion วนไม่รู้จบจนเธรด `watch-folders` stack overflow ตายถาวร

### 18. [P2] `pgs::first_shown` และ `imgconv/preview.rs::sup_sets` ขาดการตรวจขอบเขต payload ก่อน index
- **ไฟล์:** `src-tauri/src/subtitle/pgs/decode.rs` บรรทัด 99–107 · `src-tauri/src/subtitle/imgconv/preview.rs` บรรทัด 81–82, 95
- **รายละเอียด:** `first_shown` อ่าน `b[i + 13 + 10]` โดยไม่ตรวจ `i + 13 + n <= b.len()` (ต่างจาก `decode_at` บรรทัด 45) และ `sup_sets` บวก `i += 13 + size` โดยไม่ตรวจ `i <= data.len()` ทำให้ไฟล์ `.sup` ที่ถูกตัดขาดหรือเสียสามารถทำให้ slice index panic ได้

### 19. [P2] `audiograph/play.rs::whole` ใช้ `.partial.wav` ชื่อคงที่ — เรียก `graph_pcm` พร้อมกันด้วย `lame`/`takc` อาจชนกัน
- **ไฟล์:** `src-tauri/src/audio/audiograph/play.rs` บรรทัด 165–186
- **รายละเอียด:** `whole()` ใช้ชื่อ `out.with_extension("partial.wav")` ตายตัวโดยไม่มี lock หรือ suffix เฉพาะเธรด หากหน้าจอยิง `graph_pcm` สองคำขอพร้อมกันก่อนที่ `out` จะสร้างเสร็จ ทั้งสองเธรดจะแย่งลบและเขียนไฟล์ `.partial.wav` เดียวกัน (เกิด sharing violation บน Windows)

### 20. [P3] `OcrInspectDialog` และ `FileInfoPage` (`infoApi.compare`) ไม่มี cancellation guard สำหรับคำขอ async
- **ไฟล์:** `src/pages/ocr/OcrInspectDialog.tsx` บรรทัด 49–52 · `src/pages/mediainfo/FileInfoPage.tsx` บรรทัด 172–175
- **รายละเอียด:** หากเปลี่ยนบรรทัดที่ตรวจใน OCR เร็ว ๆ หรือวางค่า hash ซ้ำเร็ว ๆ คำตอบเก่าที่เสร็จทีหลังสามารถเขียนทับผลของรายการใหม่ได้

### 21. [P3] `App.tsx` `useEffect` ของ `windowMinLock` ไม่มี cancellation guard
- **ไฟล์:** `src/App.tsx` บรรทัด 61–74
- **รายละเอียด:** `import("@tauri-apps/api/window").then(async ...)` เรียก `setMinSize` / `setSize` แบบ async โดยไม่เช็กว่า `minLock` เปลี่ยนไปแล้วหรือยัง หากผู้ใช้กดสลับสวิตช์ล็อกขนาดหน้าต่างในหน้าตั้งค่าเร็ว ๆ คำสั่งเก่าอาจจบทีหลังแล้วตั้งค่าตรงข้ามกับสวิตช์ได้

---

## ผลตรวจทานโดย Claude (11 ธ.ค. 2569 · BUGS ข้อ 330)

พี่กันสั่ง *"gemini เขียนรายงานละนะ ฝากไปเช็คด้วยว่า bug จริงไหม ถ้าใช้ก็เขียนเติมในไฟล์นั้น"* · แคลร์เปิดโค้ดจริงตามที่แต่ละข้ออ้างทีละข้อ อ่านอย่างเดียว ยังไม่ได้แก้ ยังไม่ได้รันโปรแกรมจำลองอาการ

**สรุป** จริง 17 ข้อ · จริงบางส่วน 2 ข้อ (13 18) · เป็นไปได้แต่ยังไม่ได้พิสูจน์ 2 ข้อ (19 21) · ไม่มีข้อไหนที่ผิด

| ข้อ | ผล | หลักฐานที่เปิดดู และความเห็น |
|---|---|---|
| 1 | ✅ จริง | `grab/trick.rs` `run_ff` เรียก `cmd.spawn()` แล้วไม่ผูก `kill_with_app` ทั้งที่ทุกจุดอื่นที่เปิด ffmpeg ผูก (full.rs thumbs.rs tools.rs outfile.rs bitrate.rs encode ape audiograph) · `tool_command` เองไม่ผูกให้ · ปิดโปรแกรมกลางการถอดภาพตัวอย่าง ffmpeg ค้างต่อจริง |
| 2 | ✅ จริง เกิดยาก | เธรดลบชื่อออกจาก `DROPPED` ก่อน `RUNNING` ใช้ล็อกคนละตัว · `trick_drop` ที่มาตรงช่องว่างนั้นใส่ชื่อค้างใน `DROPPED` ตลอด · `trick_start` ไม่ล้าง · เปิดเรื่องเดิมรอบหน้า ffmpeg ถูกสั่งหยุดและลบแคชทันทีหนึ่งรอบ ช่องว่างแคบมาก |
| 3 | ✅ จริง | ก่อน commit 077e82a `xml_escape` แปลงแค่ & < > (ocrfix_words.rs) ตอนนี้ใช้ `quick_xml::escape::escape` ที่แปลง ' กับ " ด้วย · `remove_in` เทียบข้อความตรง จึงหาคำเก่าอย่าง `don't` ไม่เจอ คืน false เงียบ · `user_dict_set` ลบไม่ได้แล้วเพิ่มคำใหม่ซ้อน |
| 4 | ✅ จริง | `decode_as` กัน UTF-16LE กับ UTF-16BE ออกจากแขน encoding_rs และไม่มีแขนของตัวเอง ตกไป `decode(b)` ที่ดู BOM อย่างเดียว · ไฟล์ไม่มี BOM ค่าที่ผู้ใช้เลือกถูกเมิน (ไฟล์ UTF-16 ไม่มี BOM พบไม่บ่อย) |
| 5 | ✅ จริง | `refresh` ตั้ง `c.watcher = None` ทิ้งตัวเฝ้าทุกโฟลเดอร์แล้วสร้างใหม่ และจด `note` ทุกรอบ · มีโฟลเดอร์หนึ่งเฝ้าไม่ได้ `FAILED` ค้าง `true` worker เรียกทุก 60 วินาที |
| 6 | ✅ จริง | `judge` สาขา `busy` คืน `Wait` โดยไม่เลื่อน `last_event` · worker ตื่นทุก 1 วินาที เงื่อนไข `QUIET` ผ่านตลอด เรียก `probe_of` กับ `known_of` ทุกวินาทีจนครบ 6 ชั่วโมง |
| 7 | ✅ จริง เกิดยาก | เลือกชนิดจาก `p.len()` เป็นไบต์ แต่คิด `a.len() - 3` จากจำนวนตัวอักษร · ข้อความ 8 ไบต์ที่มีตัวหลายไบต์ (อีโมจิสองตัว) กับไฟล์ที่มีค่า crc32 ล้มในโหมดพัฒนา ตัวจริงไม่ล้มแต่บอกผลแปลก |
| 8 | ✅ จริง เกิดยาก | `scan_library` ตั้ง `scanning = true` ก่อน `tools_dir(&app)?` กับ `app_local_data_dir()?` ที่คืน Err ได้ ไม่มีตัวคืนค่า · ล้มแล้วอ่านชั้นวางไม่ได้อีกจนปิดเปิดโปรแกรม (สองคำสั่งนั้นล้มยาก) |
| 9 | ✅ จริง | `Box::leak` ทุก `<span>` รั่วจริง (เล็ก) · `<p ` ที่ไม่มี `>` ก่อน `</p>` เช่น `<p </p>` ได้ `open_end + 1 > close` แล้วตัดข้อความล้ม ต้องเป็นไฟล์ TTML ผิดรูป |
| 10 | ✅ จริง | `watchOpen` เรื่องเดิมเปิดค้างอยู่ เข้าสาขาแรกก่อนถึง `resumeAt` ตั้ง `startMs = 0` แล้ว `useWatch.ts` บรรทัด 121 สั่ง seek ไป `startMs` ที่เป็น 0 · กดต่อจากที่ค้างกับเรื่องที่ยังเปิดอยู่ ย้อนไปต้นเรื่องจริง |
| 11 | ✅ จริง | `extract` รอ `await checkSpace()` ก่อน แล้วตั้ง `view: null` · บรรทัดที่ตั้ง `view: n` รันก่อนเพราะไม่ได้รอ `extract` · ภาพขยายเปิดแล้วปิดทันที |
| 12 | ✅ จริง และน่าจะหนักกว่า P2 | หน้าที่เคยเปิดค้างแบบ `display: none` (App.tsx บรรทัด 119 ถึง 121) · `ImageView` ดักแป้นที่หน้าต่างโดยไม่ดูว่าหน้ายังเปิดอยู่ไหม แล้ว `preventDefault` ลูกศรซ้ายขวา · `useHotkeys` ข้ามคีย์ที่ `defaultPrevented` · เคยเปิดซับรูปแล้ว ลูกศรในหน้าอื่น เช่นเลื่อนเวลาในหน้าดูหนัง ใช้ไม่ได้ |
| 13 | ⚠️ จริงบางส่วน | `escStack` เป็นชั้นเดียวทั้งโปรแกรม ชั้นของหน้าที่ซ่อนค้างอยู่ได้ เช่นเลือกหลายเรื่องบนชั้นวางค้างไว้แล้วไปหน้าอื่น กด Esc ตอนหน้านั้นไม่มีอะไรเปิด ไปล้างการเลือกบนชั้นวางแทน · ถ้าหน้าปัจจุบันมีของเปิดอยู่ ชั้นใหม่อยู่บนสุด ปิดถูกตัว ไม่ได้แย่งอย่างที่รายงานเขียน · `MiPop` วน requestAnimationFrame ทุกเฟรมจริง แต่เฉพาะตอนแผงเปิดค้างแล้วออกจากหน้าดูหนัง |
| 14 | ✅ จริง | `(h + 1) % 0` ได้ NaN ตอนค้นไม่เจอ · effect บรรทัด 83 ถึง 85 ผูก `p.options` ที่หลายจุดส่งเป็นอาร์เรย์ใหม่ทุกครั้งที่วาด ล้างคำค้นระหว่างพิมพ์ได้ เกิดเฉพาะดรอปดาวน์ที่เปิดช่องค้น |
| 15 | ✅ จริง | ไม่มีตัวกันผลเก่าทั้งสอง effect · `days` ว่างหรืออ่านไม่ได้ `day` ว่าง `rows` ค้าง null โครงจางค้าง (กรณีไม่มีไฟล์บันทึกเกิดยาก เพราะเปิดหน้าตั้งค่าก็จดแล้ว กรณีอ่านไม่ได้เกิดได้) |
| 16 | ✅ จริง | `JSON.stringify` ของ object ที่วนอ้างตัวเองหรือ BigInt โยนข้อผิดพลาดก่อนเรียก `orig` · `flush` ส่ง 200 แถวแล้วไม่นัดส่งส่วนที่เหลือ รอ `uiLog` ครั้งถัดไป |
| 17 | ✅ จริง เกิดยาก | `videos_in` ใช้ `p.is_dir()` ที่ตาม junction ต่างจาก scan.rs ที่ใช้ `e.file_type()` · โฟลเดอร์ที่มี junction วนกลับโดยไม่มีไฟล์หนัง เรียกซ้ำไม่จบ · ไม่ข้าม `originals_folder` ด้วย |
| 18 | ⚠️ จริงบางส่วน | `first_shown` อ่าน `b[i + 13 + 10]` โดยไม่เช็ก `i + 13 + n <= b.len()` ไฟล์ .sup ที่ถูกตัดล้มได้จริง · `sup_sets` ส่วนที่เปิดดูอ่านผ่าน `p.get()` ที่ไม่ล้ม แคลร์ยังยืนยันไม่ได้ว่าล้ม |
| 19 | ❓ เป็นไปได้ | ชื่อ `.partial.wav` ตายตัวต่อไฟล์จริง สองคำขอของไฟล์เดียวกันพร้อมกันชนกันได้ · ยังไม่ได้ดูว่าหน้าจอยิง `graph_pcm` ซ้อนกันได้จริงไหม |
| 20 | ✅ จริง | `OcrInspectDialog` บรรทัด 51 กับ `FileInfoPage` บรรทัด 174 ไม่มีตัวกันผลเก่า |
| 21 | ❓ เป็นไปได้ | โค้ดที่แคลร์เพิ่งเขียนวันนี้ (BUGS ข้อ 322) ไม่มีตัวกันผลเก่าจริง กดสลับเร็วมากคำสั่งเก่าจบทีหลังได้ · ทุกรอบตั้งค่าตามสวิตช์ตอนนั้น โอกาสสลับกันต่ำ |

**ลำดับที่แคลร์แนะนำให้แก้** ข้อ 12 10 11 1 ก่อน เพราะเจอได้ในการใช้งานปกติ · ต่อด้วย 3 5 6 14 15 16 · ที่เหลือเกิดยาก