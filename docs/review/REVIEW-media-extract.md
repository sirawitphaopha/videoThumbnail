# รายงานการตรวจโค้ด Rust — โมดูล `media/extract/`

> BUGS ข้อ 601.9 กับ 601.9.1 (docs/bugs/BUGS-600-699.md) · 15 ธ.ค. 2569 แคลร์ประเมินครบ 14 ข้อ เขียนโค้ดแก้แล้ว 13 ข้อ ไม่แก้ 1 ข้อ
> ✅ **15 ธ.ค. 2569 เครื่องบ้าน (BUGS ข้อ 606) คอมไพล์ผ่านรอบแรก เทส media::extract 31/31** ทำโค้ดพังชั่วคราวแล้วแดงจริง (ไม่จองชื่อ แดง 3 ข้อ · ไม่ใช้ผล -J ที่ส่งมา แดง 1 ข้อ) · just check ผ่าน เทส 910 clippy 0 · ราวกั้นฐาน 71 → 70 (one.rs สะอาด)
> ✅ **ไอเดียที่พี่กันเคาะ ทำแล้ว 15 ธ.ค. 2569** ① ตารางภาษากลาง media/lang.rs (เทส every_spelling_gives_one_code · single_mkv_uses_codec_extension เพิ่มกรณี German) · ③ MKV ทุกโหมดของ mkvextract คำสั่งเดียว (multi.rs group_args · เทส mixed_modes_in_one_run_match_single_runs one_command_holds_every_mode_in_fixed_order) · ⑥ MP4 ffmpeg คำสั่งเดียว (place_many_ff · เทส mp4_tracks_in_one_ffmpeg_run_match_single_runs) · ทำโค้ดพังแล้วเทสแดงครบ 3 ข้อ

## ผลประเมินและการแก้ของแคลร์ 15 ธ.ค. 2569

เกณฑ์ตัดสิน โค้ดเป็นของสะสมด้วย แก้แล้วโค้ดดีขึ้นถือว่าคุ้ม (BUGS ข้อ 603) · รอบแรกแคลร์ตัดไป 7 ข้อเพราะดูแค่ผลบนจอ พี่กันให้มุมนี้แล้วประเมินใหม่เหลือไม่แก้ข้อเดียว
ชื่อไฟล์ในตารางอยู่ `src-tauri/src/media/extract/` · เทสใหม่อยู่ `names_tests.rs` เว้นที่บอกไว้

| ข้อ | เรื่อง | เกิดกับผู้ใช้ได้จริงไหม | แก้ยังไง | เทสที่คุม |
|---|---|---|---|---|
| ชุด 1 P1-2 | สองแทร็กได้ชื่อไฟล์เดียวกัน | **ได้** ตั้งรูปแบบชื่อไม่มี {Number} · ลองกับ mkvextract จริง ไม่ทับกัน แต่ตอบรหัส 2 แยกไม่สำเร็จทั้งกลุ่ม | `one.rs` เพิ่ม Taken จองชื่อในรอบนี้ กับ pick_name เลือกชื่อ ชนกันเองต่อท้ายเลขให้ · เลือกต่อท้ายเลขสองไฟล์พร้อมกันก็ได้คนละเลข · หน้าจอเพิ่มการ์ด ชื่อไฟล์ซ้ำกัน ต่อท้ายเลขให้แล้ว (`ExtractCard.tsx`) | same_name_tracks_in_one_run_both_come_out · pick_name_follows_disk_then_this_run |
| ชุด 1 P2-4 | ขาดเทสย้ายไฟล์ย้อนกลับกับชื่อชน | เป็นเรื่องเทส | เพิ่มเทส | move_made_rolls_back_a_half_pair กับสองข้อบน |
| ชุด 1 P1-1 | title_of เรียกตัวเองไม่จบ | ไม่ได้ หน้าจอส่ง video audio text เท่านั้น | `mod.rs` แยก track_title ไม่เรียกตัวเองแล้ว | titles_never_recurse |
| ชุด 2 P1-1 | nth - 1 ตอน nth เป็น 0 | ไม่ได้ หน้าจอนับเริ่ม 1 | `one.rs` ใช้ checked_sub ทั้งสองจุด | track_zero_is_not_found |
| ชุด 2 P1-2 | unwrap 3 จุด | ไม่ได้ | `one.rs` แก้ครบ ถอดป้าย allow ของไฟล์แล้ว | ราวกั้น check-rust-guard |
| ชุด 2 P1-3 | เก็บ stderr ทั้งก้อน | ยากมาก | `one.rs` each_line อ่านทีละบรรทัด ใช้ทั้ง stdout กับ stderr · **ไม่ใช้วิธีที่รายงานเสนอ** lines().map_while(Result::ok) หยุดอ่านเมื่อเจอตัวอักษรเพี้ยน สาเหตุหลังจากนั้นหาย | pipe_lines_survive_broken_text |
| ชุด 1 P2-2 | บวกขนาดแล้วล้น | ยากมาก ต้องเป็นไฟล์ที่แท็กขนาดเพี้ยน | `mod.rs` saturating_add ทุกจุดที่คิดที่ว่าง | absurd_sizes_do_not_wrap |
| ชุด 1 P2-1 | เรียก mkvmerge -J ซ้ำ | ช้าลงนิดเดียว | `multi.rs` place_many กับ flush รับผลที่อ่านไว้แล้ว | group_uses_the_identify_result_it_was_given |
| ชุด 1 P2-3 | โค้ดหาแทร็กซ้ำ | ไม่มีผล | `one.rs` find_track กับ track_kind ที่เดียวของทั้งโมดูล | track_zero_is_not_found · track_ids_come_from_one_identify_result (เดิม) |
| ชุด 2 P2-1 | กรองนามสกุลไฟล์แนบ | ไม่ได้ มีด่านกันไฟล์หลุดโฟลเดอร์ | `one.rs` safe_att_name กรองเหลือตัวอักษรกับเลข ว่างใช้ bin | attachment_fallback_extension_is_clean |
| ชุด 2 P2-3 | ข้ามเทสเมื่อไม่มีไฟล์ทดสอบ | เป็นเรื่องเทส | `tests.rs` media ใช้ MOVIE_SHELF_SKIP_MEDIA=1 แบบเทสส่วนอื่น | – |
| ชุด 2 P2-4 | โฟลเดอร์ชั่วคราวค้างตอนเทสล้ม | เป็นเรื่องเทส | `tests.rs` Temp ลบตัวเองตอนจบ ใช้ครบ 7 เทส | – |
| ชุด 2 P2-5 | เทสที่ค้นข้อความในซอร์ส | เป็นเรื่องเทส | `mod.rs` แยก ready_item ออกมาให้เทสผลจริงได้ | single_mkv_uses_codec_extension (`ext_tests.rs`) |
| ชุด 2 P2-2 | ff_progress เช็ก dur | ไม่ได้ ผู้เรียกกรองแล้ว | **ไม่แก้** ใส่ซ้ำโค้ดรกขึ้น | – |

ตรวจหลังแก้ใช้ just check ไม่ใช้คำสั่ง cargo ท้ายรายงาน

### มุมมองที่ตกหล่นกับไอเดีย (หัวข้อ 8) ประเมิน 15 ธ.ค. 2569 · BUGS ข้อ 601.9.2

| ข้อ | เจมเสนอ | ตัดสิน | เหตุผล |
|---|---|---|---|
| ชุด 1 ข้อ 1 | รวมกลุ่มไม่ให้ภาพคั่นกลาง จะได้อ่านไฟล์รอบเดียว | ✅ **ทำแล้ว 15 ธ.ค. 2569 (③)** น่าทำ แต่ทำให้ดีกว่าที่เสนอ | เคสภาพคั่นกลางไม่เกิด หน้าจอส่งเรียงภาพ เสียง ซับเสมอ · ของที่ช้าจริงคือเวลาของแต่ละเฟรม ติ๊ก 5 แทร็กอ่านหนังทั้งเรื่อง 5 รอบ · ลองกับ mkvextract ที่แนบมา รวม tracks timestamps_v2 chapters tags attachments ในคำสั่งเดียวได้ ไฟล์เวลาเฟรมตรงกับแยกเดี่ยว |
| ชุด 1 ข้อ 2 | ชมว่าเช็กที่ว่างถูกแล้ว | ไม่มีอะไรให้ทำ | – |
| ชุด 2 ข้อ 1 | ตารางภาษาเขียนสามที่ รวมเป็นที่เดียว | ✅ **ทำแล้ว 15 ธ.ค. 2569 (①)** ควรทำ มีบั๊กจริงอยู่ข้างใน | MediaInfo บอกภาษาเป็นคำ (German) ตาราง fileinfo.rs รู้จัก 6 ภาษา ภาษาอื่นได้คำเต็ม · เสียงเยอรมันแยกไฟล์เดียวได้ชื่อ .Audio1.german.ac3 แต่แยกหลายไฟล์ได้ .Audio1.de.ac3 · ลองกับ MediaInfo จริง German กับ Portuguese ได้เป็นคำทั้งคู่ · ตอนแก้ต้องปรับเทส single_mkv_uses_codec_extension ที่ตอนนี้ให้คงภาษาจากหน้าจอ |
| ชุด 2 ข้อ 2 | MP4 หลายแทร็กใช้ ffmpeg คำสั่งเดียว | ✅ **ทำแล้ว 15 ธ.ค. 2569 (⑥)** พี่กันเคาะ | แคลร์เสนอเก็บไว้ก่อนเพราะคาดว่า MP4 หลายแทร็กมีน้อย พี่กันให้ทำ (BUGS ข้อ 601.9.2 ⑥) |

ตรวจแล้ว ราวกั้น Rust ผ่าน · ชนิดข้อมูลหน้าจอ (tsc) ผ่าน · ยังไม่ได้ตรวจ คอมไพล์ Rust เทส clippy และลองในโปรแกรมจริง

> รายงานสะสมผลการตรวจโค้ดในโฟลเดอร์ `src-tauri/src/media/extract/` (6 ไฟล์ · แบ่งเป็นชุดที่ 7 และชุดที่ 8 ของกลุ่ม `media/`)

### เกณฑ์ระดับความรุนแรงของ Bug (Severity)
| ระดับ | ความหมาย | แนวทางจัดการ |
| :---: | :--- | :--- |
| 🔴 **P0 (วิกฤต)** | ข้อมูลหายหรือเสียจริง / โปรแกรมแครชทันทีจากอินพุตหรือการใช้งานปกติ / ช่องโหว่ความปลอดภัยจริง | **ต้องแก้ทันที** ห้ามปล่อยผ่าน |
| 🟠 **P1 (สูง)** | ผลลัพธ์ผิดในเคสที่เจอได้จริง / โปรแกรมค้าง / ช้าหรือกินแรมจนใช้งานไม่ได้ / `.unwrap()` ในโค้ดหลักที่พึ่งเงื่อนไขยาก | **ควรแก้ก่อนปล่อยเวอร์ชัน** |
| 🟡 **P2 (ปานกลาง/ต่ำ)** | สไตล์ / ความอ่านง่าย / ประสิทธิภาพเล็กน้อย / `.unwrap()` ในไฟล์เทส / เคสขอบที่เกิดยาก | **ปรับปรุงเมื่อสะดวก** |
| ⚪ **สงสัย** | ยังไม่เห็นโค้ดปลายทางที่ถูกเรียก ต้องตรวจไฟล์อื่นเพิ่มเพื่อยืนยัน | **ตรวจเพิ่มก่อนตัดสินใจแก้** |

### สรุปภาพรวมทั้งหมด (ครบ 100%: 2 ชุด / 6 ไฟล์ใน `media/extract/`)
| ชุด | ไฟล์ที่ตรวจ | คะแนน | 🔴 P0 | 🟠 P1 | 🟡 P2 | ⚪ สงสัย |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: |
| **1 (ชุด 7)** | `mod.rs`, `multi.rs`, `multi_tests.rs` | **8.7 / 10** | 0 | 2 | 4 | 0 |
| **2 (ชุด 8)** | `one.rs`, `tests.rs`, `ext_tests.rs` | **8.4 / 10** | 0 | 3 | 5 | 0 |
| **รวม** | **ครบทั้ง 3 ไฟล์หลัก + 3 ไฟล์เทส (6 / 6 ไฟล์)** | **8.55 / 10** | **0** | **5** | **9** | **0** |

---

## ชุดที่ 1 (ชุด 7): `mod.rs`, `multi.rs`, `multi_tests.rs`

- **วันที่ตรวจ:** 15 ธันวาคม 2026
- **สรุปความรุนแรงที่พบ:** 🔴 P0: **0** | 🟠 P1: **2** | 🟡 P2: **4** | ⚪ สงสัย: **0**
- **ขอบเขตไฟล์ที่ตรวจ (3 ไฟล์):**
  1. [mod.rs](file:///D:/movie-shelf/src-tauri/src/media/extract/mod.rs) (`src-tauri/src/media/extract/mod.rs` — 428 บรรทัด)
  2. [multi.rs](file:///D:/movie-shelf/src-tauri/src/media/extract/multi.rs) (`src-tauri/src/media/extract/multi.rs` — 131 บรรทัด)
  3. [multi_tests.rs](file:///D:/movie-shelf/src-tauri/src/media/extract/multi_tests.rs) (`src-tauri/src/media/extract/multi_tests.rs` — 42 บรรทัด)
  - *หมายเหตุ:* `one.rs`, `tests.rs`, `ext_tests.rs` อยู่ในชุด 8

---

### 1. สรุปบริบทโค้ด

กลุ่มนี้เป็นระบบ **แยกแทร็กออกจากไฟล์หนัง (Extract)** แบบไม่แตะไฟล์ต้นฉบับและไม่เขียนทับไฟล์เดิม:
- `mod.rs` จัดการคำสั่งหน้าจอ (`extract_info`, `extract_start`, `extract_cancel`, `extract_running`, `extract_default_folder`), ตั้งชื่อไฟล์ตามรูปแบบแบบ gMKVExtractGUI (`pattern_name`), ตัดชื่ออัตโนมัติให้ไม่เกิน `MAX_PATH_LEN` (`fit_name_with`), คำนวณที่ว่างดิสก์จากขนาดแทร็กจริง (`known_bytes`, `need_space`), และลงทะเบียนไฟล์ชั่วคราว (`inflight::track`)
- `multi.rs` รวมแทร็กเสียง/ซับ/วิดีโอสตรีมล้วนของไฟล์ MKV เข้าคำสั่ง `mkvextract tracks` เดียวเพื่ออ่านดิสก์รอบเดียว (`place_many`, `flush`, `move_made`)
- `multi_tests.rs` เทสส่วนการรวมแทร็ก (`joins_tracks`, `track_in`, `tracks_args`)

---

### 2. คะแนนภาพรวม: **8.7 / 10**

| ไฟล์ | คะแนน | จุดเด่น / เหตุผลหลัก |
| :--- | :---: | :--- |
| `multi.rs` | **8.8 / 10** | แยกหลายแทร็กในการอ่านดิสก์รอบเดียวได้สะอาดมาก ปลอด `.unwrap()` มี `inflight::track` และ rollback ครบ |
| `mod.rs` | **8.7 / 10** | ปลอด `.unwrap()` เช็ค path traversal (`target.parent()`), เช็ค `free_space`, เช็ค `MAX_PATH_LEN` ครบ มีแค่ 2 จุดขอบใน `title_of` และชื่อชนกันเองใน `pending` |
| `multi_tests.rs` | **8.4 / 10** | กระชับ ชัดเจน แต่ยังขาดเทสของ `move_made` (เคส rollback เมื่อย้ายไฟล์ที่ 2 ล้มเหลว) |

---

### 3. ตารางสรุปด่าน 1 ถึง 7

| ด่าน | หัวข้อตรวจ | สถานะ | สรุปสั้น |
| :---: | :--- | :---: | :--- |
| **1** | ความถูกต้อง & Edge Cases | **มีปัญหา** | 2 ชิ้นในกลุ่ม `pending` เดียวกันอาจได้ชื่อปลายทางและ `.partial` ซ้ำกัน (เมื่อตั้ง pattern ไม่มี `{Number}`) ทำให้เขียนทับกันเองใน `mkvextract` |
| **2** | ความปลอดภัยจาก Panic & Error Handling | **มีปัญหา** | `title_of` (`mod.rs` L223) เรียกตัวเองแบบ recursive หาก `kind == "timestamps"` และ `of == Some("timestamps")` จะ stack overflow |
| **3** | ความปลอดภัยด้านระบบ (Security / I/O) | **ผ่าน** | มีการเช็ค `target.parent() == Some(dir)`, กรองอักขระต้องห้าม Windows, ใช้ `.partial` + `inflight::track` + `move_no_replace` |
| **4** | การทำงานพร้อมกัน & UI Thread (Tauri) | **ผ่าน** | `extract_info` / `extract_start` รันบน `spawn_blocking` มี `RUNNING` + `Release` Drop Guard และ `jobs.start()` ครบ |
| **5** | ประสิทธิภาพ & หน่วยความจำ | **ผ่าน (มี P2 เล็กน้อย)** | รวมหลายแทร็กเป็น `mkvextract` รอบเดียวช่วยลด I/O ได้หลายเท่า มีแค่ `place_many` เรียก `mkv_json` ซ้ำรอบสอง |
| **6** | โครงสร้าง, Idiomatic Rust & Maintainability | **ผ่าน (มี P2 เล็กน้อย)** | อ่านง่าย สะอาด ปลอด `.unwrap()` มีจุดค้นหาแทร็กใน JSON ที่เขียนซ้ำกัน 3–4 จุด |
| **7** | คุณภาพของเทส (Test Audit) | **ผ่าน (รอชุด 8 เพิ่ม)** | `multi_tests.rs` ดีแต่ควรเติมเทส `move_made` (ส่วน `tests.rs` / `ext_tests.rs` จะตรวจในชุด 8) |

---

### 4. บั๊กจริงและจุดเสี่ยง (P0 และ P1)

> ชุดนี้ไม่พบ 🔴 **P0** — พบ 🟠 **P1** จำนวน **2 รายการ**

#### 1) [🟠 P1] `title_of` เรียกตัวเองแบบ recursive ไม่มีฐานหยุด (`extract/mod.rs`)
- **ตำแหน่ง:** [mod.rs](file:///D:/movie-shelf/src-tauri/src/media/extract/mod.rs#L220-L226)
- **สาเหตุ:** บรรทัด L223 เขียน `"timestamps" => format!("เวลาของแต่ละเฟรม {}", title_of(&Item { kind: it.of.clone().unwrap_or_default(), ..it.clone() }))` — เนื่องจาก `Item` ถูก deserialize มาจาก IPC หาก `it.kind == "timestamps"` และ `it.of == Some("timestamps")` จะเกิด infinite recursion จน **stack overflow**
- **ทางแก้:** ไม่ต้องเรียก `title_of` ซ้ำ ให้ match `it.of.as_deref()` โดยตรง (`"video" => "Video"`, `"audio" => format!("Audio #{}", it.nth)`, `"text" => format!("Text #{}", it.nth)`, `_ => String::new()`)

#### 2) [🟠 P1] 2 ชิ้นในกลุ่ม `pending` เดียวกันอาจชนชื่อไฟล์ปลายทางและ `.partial` กันเอง (`extract/mod.rs`, `extract/multi.rs`)
- **ตำแหน่ง:** [mod.rs](file:///D:/movie-shelf/src-tauri/src/media/extract/mod.rs#L372-L403), [multi.rs](file:///D:/movie-shelf/src-tauri/src/media/extract/multi.rs#L74-L84)
- **สาเหตุ:** ใน `extract_start` ตรวจชื่อชนด้วย `f.exists()` บนดิสก์เท่านั้น แต่ชิ้นที่เข้าคิว `pending` ยังไม่ได้ถูกเขียนลงดิสก์ — หากผู้ใช้ตั้งรูปแบบชื่อ `pattern` ที่ไม่มี `{Number}` (เช่น `{Filename}.{Type}.{Language}`) แล้วติ๊กแยก Audio #1 (th) กับ Audio #2 (th) พร้อมกัน ทั้งสองชิ้นจะได้ `target` และ `.partial` ชื่อเดียวกันเป๊ะ แล้วถูกส่งเข้า `mkvextract tracks 1:same.partial 2:same.partial` ให้เขียนทับกันเองหรือล้มเหลว
- **ทางแก้:** เก็บ `HashSet<String>` ของไฟล์ปลายทาง (`finals_of`) ที่ถูกจองไว้ในรอบ `extract_start` นี้ (lowercase) แล้วตรวจชนทั้ง `f.exists() || reserved.contains(&key)` (และสำหรับ `policy == "number"` ให้วนหาชื่อว่างที่ไม่ชนทั้งดิสก์และ `reserved`)

---

### 5. จุดปรับสไตล์และโครงสร้าง (P2)

1. **[🟡 P2] `place_many` เรียก `mkv_json` (`mkvmerge -J`) ซ้ำรอบสอง** — [multi.rs](file:///D:/movie-shelf/src-tauri/src/media/extract/multi.rs#L69), [mod.rs](file:///D:/movie-shelf/src-tauri/src/media/extract/mod.rs#L336)
   - `extract_start` อ่าน `mkv_json(&tools, &src)` ไปแล้วที่ L336 แต่พอเรียก `flush` → `place_many` ก็รัน `mkvmerge -J` อีกรอบ สามารถส่ง `j: Option<&Value>` เข้าไปใช้ซ้ำได้เลย
2. **[🟡 P2] การบวก `need_space` และ `need + pending_need` ควรใช้ `saturating_add`** — [mod.rs](file:///D:/movie-shelf/src-tauri/src/media/extract/mod.rs#L52), [L384](file:///D:/movie-shelf/src-tauri/src/media/extract/mod.rs#L384), [L400](file:///D:/movie-shelf/src-tauri/src/media/extract/mod.rs#L400)
   - กัน overflow กรณีค่าขนาดใน JSON ผิดปกติ
3. **[🟡 P2] โค้ดค้นหาแทร็กลำดับที่ `nth` ใน `j["tracks"]` เขียนซ้ำ 4 จุด** — [mod.rs](file:///D:/movie-shelf/src-tauri/src/media/extract/mod.rs#L42), [L239](file:///D:/movie-shelf/src-tauri/src/media/extract/mod.rs#L239), [L359](file:///D:/movie-shelf/src-tauri/src/media/extract/mod.rs#L359), [multi.rs](file:///D:/movie-shelf/src-tauri/src/media/extract/multi.rs#L30)
   - สามารถแยกเป็น helper เดียว `find_track<'a>(j: &'a Value, kind: &str, nth: usize) -> Option<&'a Value>`
4. **[🟡 P2] `multi_tests.rs` ยังขาดเทสของ `move_made` และเคสชื่อซ้ำในกลุ่ม `pending`** — [multi_tests.rs](file:///D:/movie-shelf/src-tauri/src/media/extract/multi_tests.rs)
   - ควรเติมเทสยืนยันว่าถ้า `move_made` ย้ายไฟล์คู่ที่ 2 ไม่สำเร็จ ไฟล์ที่ 1 ที่ย้ายไปแล้วและไฟล์ชั่วคราวที่เหลือจะถูกลบออกหมด

---

### 6. จุดโหว่ของเทส (Test Audit)

- **`multi_tests.rs`:** ครอบคลุม `joins_tracks`, `track_in`, `tracks_args` แล้ว แต่ควรเติมเทส `move_made` (เคส rollback เมื่อไฟล์ที่ 2 ชน)
- *หมายเหตุ:* `tests.rs` และ `ext_tests.rs` จะตรวจละเอียดใน **ชุด 8**

---

### 7. Actionable Checklist (สำหรับส่งต่อให้แคลร์แก้)

- [ ] **[P1]** แก้ `title_of` (`extract/mod.rs` L223) ไม่ให้เรียกตัวเองแบบ recursive เมื่อ `kind == "timestamps"`
- [ ] **[P1]** เพิ่ม `reserved: HashSet<String>` ใน `extract_start` (`extract/mod.rs` L373) เพื่อตรวจชื่อชนกันเองระหว่างชิ้นในกลุ่ม `pending` เดียวกัน
- [ ] **[P2]** ส่ง `j: Option<&Value>` เข้า `flush` / `place_many` เพื่อไม่ต้องรัน `mkvmerge -J` ซ้ำรอบสอง
- [ ] **[P2]** ใช้ `saturating_add` ใน `need_space` / `pending_need` และยุบโค้ดค้นหาแทร็กใน `j["tracks"]` เป็น helper เดียว

**คำสั่งตรวจยืนยันหลังแก้ (ต้องผ่าน 0 warning):**
```powershell
cargo fmt --check
cargo clippy --all-targets --all-features -- -D warnings
cargo test --all-features
cargo audit
```

---

### 8. มุมมองที่อาจตกหล่น & ไอเดียต่อยอด (Blind Spots & Nice-to-Have)

1. **ลำดับการคั่นกลุ่ม `pending` เมื่อผู้ใช้ติ๊ก `Video (mkv)` คั่นกลางระหว่าง `Audio` กับ `Text`:**
   - ใน `extract_start` (L399-L406) ถ้ารายการที่ส่งมาเป็น `[Audio #1, Video (mkv), Text #1]` โค้ดจะรัน `flush([Audio #1])` ก่อน `Video` แล้วค่อย `flush([Text #1])` ท้ายลูป ทำให้ต้องอ่านไฟล์ MKV 2 รอบแทนที่จะเป็น 1 รอบ — หากแยกชิ้นที่ `joins_tracks` ทั้งหมดมารวมใน `mkvextract` คำสั่งเดียว (หรือเก็บกลุ่ม `pending` ไว้รันรวมกันทีเดียว) จะประหยัดเวลาอ่านดิสก์เพิ่มได้อีกเมื่อผู้ใช้ติ๊กแยกทั้งภาพ+เสียง+ซับพร้อมกันค่ะ
2. **การเช็ค `free_space` กับไฟล์ใหญ่หลัง `flush`:**
   - ตอนนี้ L383-L384 เช็ค `free < need + pending_need` ก่อนเพิ่มเข้า `pending` ซึ่งฉลาดมาก (รวมขนาดทุกชิ้นที่รออยู่ใน `pending` ด้วย!) และเมื่อ `flush()` ทำงานเสร็จ L406 ก็รีเซ็ต `pending_need = 0` เรียบร้อยแล้ว ถือว่าคิดรอบคอบดีมากค่ะ

---

## ชุดที่ 2 (ชุด 8): `one.rs`, `tests.rs`, `ext_tests.rs`

- **วันที่ตรวจ:** 15 ธันวาคม 2026
- **สรุปความรุนแรงที่พบ:** 🔴 P0: **0** | 🟠 P1: **3** | 🟡 P2: **5** | ⚪ สงสัย: **0**
- **ขอบเขตไฟล์ที่ตรวจ (3 ไฟล์):**
  1. [one.rs](file:///D:/movie-shelf/src-tauri/src/media/extract/one.rs) (`src-tauri/src/media/extract/one.rs` — 297 บรรทัด)
  2. [tests.rs](file:///D:/movie-shelf/src-tauri/src/media/extract/tests.rs) (`src-tauri/src/media/extract/tests.rs` — 444 บรรทัด)
  3. [ext_tests.rs](file:///D:/movie-shelf/src-tauri/src/media/extract/ext_tests.rs) (`src-tauri/src/media/extract/ext_tests.rs` — 17 บรรทัด)

---

### 1. สรุปบริบทโค้ด

กลุ่มนี้เป็นเครื่องยนต์แยกไฟล์ทีละชิ้น (`extract_one`, `run_job`) และชุดเทสหลักของ `media/extract/`:
- `one.rs` แปลง codec id → นามสกุลไฟล์ (`ext_of_codec`, `ff_format`), กรองชื่อไฟล์แนบกัน path traversal และชื่อสงวน Windows (`safe_att_name`), จัดการคู่ไฟล์ซับ VobSub (`.idx` + `.sub`), รัน `mkvextract` / `mkvmerge` / `ffmpeg` พร้อมอ่าน progress และลบไฟล์ `.partial` เมื่อกดหยุดหรือล้มเหลว
- `tests.rs` ชุดเทส 13 ฟังก์ชันครอบคลุมทั้ง unit test และ integration test จริง (MKV, MP4 mov_text → SRT, MP4 chapters → XML, VobSub pair + conflict rollback, path traversal, แปลข้อความ error เป็นภาษาไทย)
- `ext_tests.rs` เทสนามสกุลตามเนื้อไฟล์ (`mp2`, `wv`, `tta`, `caf`, `mks`)

---

### 2. คะแนนภาพรวม: **8.4 / 10**

| ไฟล์ | คะแนน | จุดเด่น / เหตุผลหลัก |
| :--- | :---: | :--- |
| `tests.rs` | **8.8 / 10** | ครอบคลุมเคสจริงและเคสความปลอดภัยแน่นมาก (โดยเฉพาะ VobSub, path traversal, และแปล error) ขาดแค่ Drop Guard กับ `MOVIE_SHELF_SKIP_MEDIA` |
| `one.rs` | **8.1 / 10** | จัดการเครื่องมือภายนอกและ VobSub รอบคอบมาก แต่มี `nth - 1` เสี่ยง underflow 2 จุด, `.unwrap()` ค้าง 3 จุด, และ `err_reader` อ่าน stderr ทั้งก้อนเข้าแรม |
| `ext_tests.rs` | **8.0 / 10** | กระชับชัดเจน แต่มี source-grep test (`include_str!`) 1 บรรทัด |

---

### 3. ตารางสรุปด่าน 1 ถึง 7

| ด่าน | หัวข้อตรวจ | สถานะ | สรุปสั้น |
| :---: | :--- | :---: | :--- |
| **1** | ความถูกต้อง & Edge Cases | **มีปัญหา** | `mkv_attachment_id` (L102) และ `ff_stream` (L111) ใช้ `nth - 1` โดยไม่ใช้ `checked_sub(1)` (ถ้า `nth == 0` จะ underflow panic) |
| **2** | ความปลอดภัยจาก Panic & Error Handling | **มีปัญหา** | `one.rs` มี `.unwrap()` ค้าง 3 จุด (L83, L227, L228) ทำให้ต้องแปะ `#![allow(clippy::unwrap_used)]` ทั้งไฟล์ |
| **3** | ความปลอดภัยด้านระบบ (Security / I/O) | **ผ่าน** | `safe_att_name` กรอง path traversal + ชื่อสงวน Windows (`CON`, `PRN`, `COM1`..`LPT9`) ได้ดีมาก |
| **4** | การทำงานพร้อมกัน & UI Thread (Tauri) | **ผ่าน** | แยกเธรดอ่าน stdout/stderr ป้องกัน pipe deadlock และ join เธรดครบทั้งตอนหยุดและตอนจบ |
| **5** | ประสิทธิภาพ & หน่วยความจำ | **มีปัญหา** | `err_reader` (`one.rs` L247-L249) ใช้ `read_to_end` โหลด stderr ทั้งหมดเข้าแรมก่อนค่อยตัดเหลือ 60 บรรทัด |
| **6** | โครงสร้าง, Idiomatic Rust & Maintainability | **ผ่าน (มี P2 เล็กน้อย)** | อ่านง่าย คอมเมนต์อธิบายบั๊กจริงในอดีตละเอียดมาก |
| **7** | คุณภาพของเทส (Test Audit) | **ผ่าน (มี P2 เล็กน้อย)** | เทสครอบคลุมดีมาก แต่ 7 เทสใน `tests.rs` ไม่มี Drop Guard และไม่รองรับ `MOVIE_SHELF_SKIP_MEDIA` |

---

### 4. บั๊กจริงและจุดเสี่ยง (P0 และ P1)

> ชุดนี้ไม่พบ 🔴 **P0** — พบ 🟠 **P1** จำนวน **3 รายการ** (ทั้งหมดอยู่ใน `one.rs`)

#### 1) [🟠 P1] `mkv_attachment_id` และ `ff_stream` ใช้ `nth - 1` เสี่ยง underflow panic หาก `nth == 0` (`one.rs`)
- **ตำแหน่ง:** [one.rs](file:///D:/movie-shelf/src-tauri/src/media/extract/one.rs#L100-L103), [L106-L113](file:///D:/movie-shelf/src-tauri/src/media/extract/one.rs#L106-L113)
- **สาเหตุ:** ใน `mkv_track` (L95) ใช้ `nth.checked_sub(1)?` ป้องกันไว้อย่างถูกต้องแล้ว แต่ `mkv_attachment_id` (L102: `a.get(nth - 1)`) และ `ff_stream` (L111: `.nth(nth - 1)`) ยังใช้ `nth - 1` ตรงๆ — เนื่องจาก `Item.nth` มาจาก IPC หากส่ง `nth: 0` เข้ามาจะ underflow panic ทันทีใน debug mode
- **ทางแก้:** เปลี่ยนทั้งสองจุดเป็น `nth.checked_sub(1)?` ให้เหมือน L95

#### 2) [🟠 P1] มี `.unwrap()` ค้าง 3 จุดใน `one.rs` (ลบ `#![allow(clippy::unwrap_used)]` ได้ทั้งไฟล์)
- **ตำแหน่ง:** [one.rs](file:///D:/movie-shelf/src-tauri/src/media/extract/one.rs#L3), [L83](file:///D:/movie-shelf/src-tauri/src/media/extract/one.rs#L83), [L227-L228](file:///D:/movie-shelf/src-tauri/src/media/extract/one.rs#L227-L228)
- **สาเหตุ:**
  - L227-L228: `child.stdout.take().unwrap()` และ `child.stderr.take().unwrap()` เปลี่ยนเป็น `.ok_or("...")?` ได้ทันที
  - L83 (`numbered_free`): `(2..).map(...).find(...).unwrap()` — ใช้ range ไม่สิ้นสุด ควรจำกัดเพดาน (เช่น `2..=100_000`) หรือใช้ `unwrap_or_else` fallback เพื่อไม่ต้องใช้ `.unwrap()`
- **ทางแก้:** แก้ทั้ง 3 จุดแล้วลบ `#![allow(clippy::unwrap_used)]` ที่ L3 ออก (จะทำให้ทั้งโมดูล `media/extract/` ปลอด `.unwrap()` 100%)

#### 3) [🟠 P1] `err_reader` โหลด stderr ทั้งหมดเข้าแรมด้วย `read_to_end` แบบไม่จำกัดขนาด (`one.rs`)
- **ตำแหน่ง:** [one.rs](file:///D:/movie-shelf/src-tauri/src/media/extract/one.rs#L246-L250)
- **สาเหตุ:** `std::io::Read::read_to_end(&mut BufReader::new(err), &mut buf)` เก็บ stderr ทั้งหมดของ `ffmpeg`/`mkvextract` ไว้ใน `Vec<u8>` จนกว่า process จะจบ แล้วค่อยส่งเข้า `keep_tail` ตัดเหลือ 60 บรรทัด — หากแยกแทร็กจากไฟล์เสียที่ `ffmpeg` พ่นข้อความ error เป็นแสนบรรทัดจะกินแรมมหาศาลโดยเปล่าประโยชน์
- **ทางแก้:** อ่านทีละบรรทัดด้วย `for l in BufReader::new(err).lines().map_while(Result::ok) { keep_tail(&m2, &l); }` เหมือน `reader` ที่ L234-L242 เพื่อให้ใช้แรมคงที่ 60 บรรทัดตลอดการทำงาน

---

### 5. จุดปรับสไตล์และโครงสร้าง (P2)

1. **[🟡 P2] `safe_att_name` fallback ไม่ได้ sanitize `it.ext`** — [one.rs](file:///D:/movie-shelf/src-tauri/src/media/extract/one.rs#L33)
   - กรอง `it.ext` ใน fallback ให้เหลือเฉพาะ `is_ascii_alphanumeric()` (หรือ fallback `"bin"`) เพื่อความสะอาดแม้ `mod.rs` L367 จะดัก `target.parent()` ไว้อีกชั้นแล้วก็ตาม
2. **[🟡 P2] `ff_progress` ไม่ได้ตรวจ `dur > 0.0` และ `is_finite()`** — [one.rs](file:///D:/movie-shelf/src-tauri/src/media/extract/one.rs#L293-L297)
   - เพิ่ม `if !dur.is_finite() || dur <= 0.0 || !us.is_finite() { return None; }` กัน `NaN`/`Infinity` ในฟังก์ชันเองโดยไม่พึ่ง caller
3. **[🟡 P2] `tests.rs::movie()` ไม่รองรับ `MOVIE_SHELF_SKIP_MEDIA`** — [tests.rs](file:///D:/movie-shelf/src-tauri/src/media/extract/tests.rs#L8-L12)
   - ควรรองรับ `MOVIE_SHELF_SKIP_MEDIA=1` เหมือน `check/tests.rs` เพื่อให้รัน unit test ในเครื่องที่ไม่มี `test-media` ได้
4. **[🟡 P2] 7 เทสใน `tests.rs` สร้างโฟลเดอร์ชั่วคราวโดยไม่มี Drop Guard** — [tests.rs](file:///D:/movie-shelf/src-tauri/src/media/extract/tests.rs#L78), [L159](file:///D:/movie-shelf/src-tauri/src/media/extract/tests.rs#L159), [L175](file:///D:/movie-shelf/src-tauri/src/media/extract/tests.rs#L175), [L209](file:///D:/movie-shelf/src-tauri/src/media/extract/tests.rs#L209), [L253](file:///D:/movie-shelf/src-tauri/src/media/extract/tests.rs#L253), [L322](file:///D:/movie-shelf/src-tauri/src/media/extract/tests.rs#L322), [L352](file:///D:/movie-shelf/src-tauri/src/media/extract/tests.rs#L352)
   - หาก assert ล้มกลางทางจะทิ้งโฟลเดอร์ชั่วคราวค้างใน `%TEMP%` ควรใช้ helper Drop Guard ตัวเดียวร่วมกัน
5. **[🟡 P2] `ext_tests.rs` มี source-grep test ด้วย `include_str!`** — [ext_tests.rs](file:///D:/movie-shelf/src-tauri/src/media/extract/ext_tests.rs#L16)
   - เปราะบางต่อการจัดฟอร์แมตโค้ดใน `mod.rs`

---

### 6. จุดโหว่ของเทส (Test Audit — ครอบคลุมทั้งโมดูล `media/extract/`)

- **จุดแข็ง:** ทั้ง 3 ไฟล์เทส (`multi_tests.rs`, `tests.rs`, `ext_tests.rs`) แน่นและครอบคลุมเคสจริงมาก ทั้ง MKV, MP4, VobSub, path traversal, แปลข้อความ error เป็นภาษาไทย, และการคำนวณที่ว่างดิสก์
- **จุดที่ควรเติม:**
  1. เทส `nth == 0` สำหรับ `mkv_attachment_id` / `ff_stream` (กัน underflow)
  2. เทส `move_made` กรณีย้ายไฟล์คู่ที่ 2 ล้มเหลวแล้ว rollback ไฟล์ที่ 1
  3. เทส `title_of` เมื่อ `kind == "timestamps"` และ `of == Some("timestamps")`
  4. รองรับ `MOVIE_SHELF_SKIP_MEDIA=1` และใช้ Drop Guard สำหรับ temp dir ใน `tests.rs`

---

### 7. Actionable Checklist (สำหรับส่งต่อให้แคลร์แก้)

- [ ] **[P1]** เปลี่ยน `nth - 1` ใน `mkv_attachment_id` (`one.rs` L102) และ `ff_stream` (`one.rs` L111) เป็น `nth.checked_sub(1)?`
- [ ] **[P1]** แก้ `.unwrap()` ทั้ง 3 จุดใน `one.rs` (L83, L227, L228) แล้วลบ `#![allow(clippy::unwrap_used)]` ที่หัวไฟล์ออก
- [ ] **[P1]** เปลี่ยน `err_reader` (`one.rs` L247-L249) จาก `read_to_end` เป็นอ่านทีละบรรทัดด้วย `BufReader::lines()` + `keep_tail`
- [ ] **[P2]** Sanitize `it.ext` ใน `safe_att_name` fallback (L33) และเช็ค `dur.is_finite() && dur > 0.0` ใน `ff_progress` (L293)
- [ ] **[P2]** เพิ่ม Drop Guard ให้ temp dir และรองรับ `MOVIE_SHELF_SKIP_MEDIA=1` ใน `tests.rs`

**คำสั่งตรวจยืนยันหลังแก้ (ต้องผ่าน 0 warning):**
```powershell
cargo fmt --check
cargo clippy --all-targets --all-features -- -D warnings
cargo test --all-features
cargo audit
```

---

### 8. มุมมองที่อาจตกหล่น & ไอเดียต่อยอด (Blind Spots & Nice-to-Have)

1. **`short_lang` ซ้ำกัน 3 ที่ใน `media/`:**
   - เราเจอตารางแปลงรหัสภาษาแยกกันอยู่ถึง 3 จุดในโมดูล `media/` (`probe.rs::lang_th`, `fileinfo.rs::short_lang`, และ `extract/one.rs::short_lang`) ซึ่งแต่ละที่รองรับจำนวนภาษาไม่เท่ากัน (18 / 6 / 12 ภาษา) ถ้ารวมเป็นตารางภาษากลางที่เดียวใน `media/` ทุกหน้าจะแสดงชื่อและรหัสภาษาตรงกัน 100% ค่ะ
2. **การแยกไฟล์จาก MP4 ที่มีหลายแทร็กพร้อมกัน:**
   - ตอนนี้ MKV รวมหลายแทร็กเข้า `mkvextract tracks` คำสั่งเดียวได้แล้ว (ประหยัดเวลาอ่านดิสก์ไป 5 เท่า!) ส่วนไฟล์ MP4/MOV ตอนนี้ยังเรียก `ffmpeg` ทีละแทร็ก หากอนาคตผู้ใช้แยกหลายแทร็กจากไฟล์ MP4 4K ขนาดใหญ่บ่อยๆ `ffmpeg` เองก็รองรับหลาย output ในคำสั่งเดียว (`-i file.mp4 -map 0:a:0 -c copy out1.aac -map 0:a:1 -c copy out2.ac3`) เพื่ออ่านไฟล์รอบเดียวได้เช่นกันค่ะ

