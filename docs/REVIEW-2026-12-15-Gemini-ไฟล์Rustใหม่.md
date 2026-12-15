# Gemini ตรวจไฟล์ Rust ใหม่ของรอบ 0.13.18 (BUGS ข้อ 584.165)

> พี่กันส่งไฟล์ Rust ใหม่ให้ Gemini ประเมิน (ข้อ 584.125 584.152) แล้วรวมคำตอบไว้ในไฟล์ `D:\AV test\gemini แนะนำ2.txt` · พี่กันสั่ง "รวมมาในนี้ ไว้ค่อยทำ ย้ายเข้ามาในโปรเจคเเล้วเขียนชื่อ เปลี่ยนเป็น md ได้" · ย้ายเข้าโปรเจกต์ 15 ธ.ค. 2569 เนื้อหาด้านล่างเป็นข้อความของ Gemini ตามเดิมทุกตัวอักษร
> สถานะ แก้แล้วบางส่วน ดูหัวข้อ 15 ธ.ค. ข้างล่าง · ไฟล์ที่ตรวจ actress_photos actress_profile site_health javcode_javsp_tests tags tagGroups.ts names merge webview merge_tests fetch fetch_javlibrary store พร้อมไฟล์เทส
> **15 ธ.ค. 2569 แคลร์ประเมินและแก้เฉพาะ actress_profile.rs กับ names.rs (BUGS ข้อ 584.208 พี่กัน "เเก้อันที่เจมเสนอเลย เฉพาะตัวนี้")** mod.rs ไม่มีข้อเสนอในไฟล์นี้
> - actress_profile.rs ข้อ 1 same_person เทียบเสียงหลวม เห็นด้วย ทำแล้ว · ข้อ 2 ตัดแท็กที่ `</a>` เห็นด้วย ทำแล้ว (ผลน้อย ไม่เก็บแท็กนักแสดงแล้ว ข้อ 584.187) · ข้อ 3 รูปสำรอง เห็นด้วยแบบปรับ จำกัดเฉพาะรูปจาก minnano-av ไม่หยิบรูปโฆษณาที่มีคำว่า actress · ข้อ 4 ชื่ออื่นว่าง ทำแล้วก่อนหน้า (ข้อ 584.185 ตัดแถวขยะ) · เทสครบตามที่เสนอ
> - names.rs ข้อ 1 ใช้ชื่อที่จดไว้เป็นหลักฐาน เห็นด้วย บั๊กจริง ทำแล้ว · ข้อ 2 ข้ามชื่อเรื่องอังกฤษว่าง ทำแล้ว · เทสสองข้อตามที่เสนอ
> - ข้อเสนอของไฟล์อื่นในไฟล์นี้ยังไม่ได้ทำ
> ข้อที่ทำไปแล้วก่อนย้าย tagSeed ช่อง cat (ข้อ 584.164) · today_ymd ของตัวทดสอบเว็บใช้วันตามเครื่องแล้ว (ข้อ 584.130 ส่วน fetch.rs ยังใช้เวลาสากล)

> **15 ธ.ค. 2569 สถานะไฟล์อื่น (BUGS ข้อ 587.3 พี่กันถาม "แล้วรายงาน Gemini ชุดแรกไม่มี bug อื่นเหรอ")** เทียบกับโค้ดปัจจุบันแล้ว · บั๊กจริง 9 ข้อแก้แล้วตามข้อ 588.2 · ข้อเล็ก 5 ข้อแก้แล้วตามข้อ 592 (รายการแก้อยู่ใต้รายการบั๊ก) · ข้อที่ไม่ใช่บั๊กไม่แก้
> - **แก้ไปแล้วในรอบสอง (ข้อ 584.239)** site_health กันรันซ้อน 429 กับ captcha คอมเมนต์ผิดที่ · tagGroups ไม่แนะนำแท็กที่ซ่อนเฉพาะเรื่อง · merge จับคู่ชื่อสลับลำดับ รวมแท็ก คอมเมนต์เกินเหนือ queue_of · push_actress ของ fetch_html ชื่อมีขีดเสียงยาว
> - **บั๊กจริงที่ยังเหลือ**
>   1. webview.rs ตัวอ่านจากหน้าต่างเว็บ (jav_web_grab) ชื่อมีขีดเสียงยาวไปอยู่ช่องคันจิ บรรทัด 221 ยังใช้ is_ascii แบบที่แก้ใน fetch_html แล้ว
>   2. fetch_javlibrary.rs ชื่อนักแสดงมีขีดเสียงยาวไปอยู่ช่องคันจิ บรรทัด 46 แบบเดียวกัน
>   3. fetch_javlibrary.rs ชื่อเรื่องจากหน้าภาษาอังกฤษใส่ช่องชื่อญี่ปุ่น ช่องชื่ออังกฤษว่างเสมอ (บรรทัด 105 กับ 155) ตัวแบ่งชื่อติดกันจากชื่อเรื่องอังกฤษ (split_from_title) ใช้ข้อมูล JavLibrary ไม่ได้ และหน้าจอแสดงชื่ออังกฤษในช่องญี่ปุ่น
>   4. site_health.rs เว็บตอบได้แต่แกะช่องหลักไม่ได้เลย (fields 0) ยังขึ้นสถานะได้ข้อมูล ไม่รู้ว่าตัวแกะพังจากเว็บเปลี่ยนหน้า
>   5. fetch.rs ตอนทดสอบเว็บ (โหมด only) ยังไปหาปกความละเอียดสูงจาก XCITY กับ av-channel ทุกเว็บ ถามเว็บเกินจำเป็น
>   6. fetch.rs วันที่ของแคช (today_ymd) ใช้เวลาสากล ช่วงเที่ยงคืนถึงเจ็ดโมงเช้าได้วันก่อน
>   7. webview.rs ปิดหน้าต่างเว็บระหว่างลากกรอบเลือกส่วนของหน้า หน้าจอยังรอผลต่อ ไม่รู้ว่ายกเลิกแล้ว
>   8. javcode_javsp_tests.rs ตัวเทียบผลในเทสชื่อไฟล์ 653 ชื่อ ตัดเลขหน้าทิ้งเสมอ รหัสตัวเลขล้วน 010120-001 กับ 999999-001 ได้ค่าเดียวกัน ผลแกะถูกในเทสสูงเกินจริง
>   9. tagGroups.ts คำภาษาอังกฤษในชื่อเรื่องญี่ปุ่น (NTR 3P) แนะนำแท็กเฉพาะตอนตัวพิมพ์ตรงกัน
> - **แก้แล้ว 15 ธ.ค. 2569 (BUGS ข้อ 588.2 พี่กัน "9 ข้อแก้เลย")** ประเมินกับโค้ดอีกรอบก่อนแก้ทุกข้อ · ยังไม่ commit
>   1. webview.rs กับ fetch_javlibrary.rs ใช้ fold_macrons ก่อนดูว่าเป็นอักษรโรมัน · เทส tests.rs (JavLibrary Satō Shiori เข้าช่องโรมัน) แดงกับของเดิม · ตัวอ่านหน้าต่างเว็บตรวจด้วยข้อตรวจในตัวตรวจ check-jav-profile-bulk
>   2. fetch_javlibrary.rs ชื่อเรื่องมีอักษรญี่ปุ่นเข้าช่องญี่ปุ่น ไม่มีเข้าช่องอังกฤษ · เทส tests.rs ทั้งสองภาษา แดงกับของเดิม
>   3. site_health.rs ได้ 0 ช่องขึ้นสถานะใหม่ อ่านข้อมูลไม่ได้ (broken) สีม่วงในหน้าตั้งค่า มีคำอธิบายในแถบสี · เทส zero_fields_is_broken แดงกับของเดิม
>   4. fetch.rs โหมดทดสอบเว็บไม่หาปกความละเอียดสูง · ข้อตรวจ check-jav-profile-bulk แดงเมื่อเอาเงื่อนไขออก
>   5. fetch.rs today_ymd ใช้นาฬิกาเครื่อง · เทสเดิมของรูปแบบวันที่ผ่าน · พิสูจน์ด้วยเทสไม่ได้ ต้องเป็นช่วงเที่ยงคืนถึงเจ็ดโมง
>   6. webview.rs หน้าต่างเว็บปิดแล้วตอบยกเลิก หน้าจอหยุดรอ (หน้าจอรองรับค่ายกเลิกอยู่แล้ว) · ข้อตรวจ check-jav-profile-bulk · ยังไม่ได้ลองปิดหน้าต่างจริงระหว่างลากกรอบ
>   7. javcode_javsp_tests.rs ตัดเลขค่ายเฉพาะส่วนหน้าที่มีตัวอักษร เลขศูนย์ล้วนเหลือ 0 · เทส norm_keeps_numeric_codes_apart แดงกับของเดิม · วัดใหม่ยังได้ 547 จาก 653 เท่าเดิม ชุดเทสไม่มีรหัสที่โดน ตัวเลขเดิมไม่ได้เกินจริง FLOOR ไม่ต้องขยับ
>   8. tagGroups.ts แท็กแนะนำไม่สนตัวพิมพ์ · ประเมินแล้ว ตัวแนะนำใช้แค่คำญี่ปุ่นของกลุ่ม (ตามที่พี่กันสั่งให้ดูจากชื่อญี่ปุ่น) จึงโดนแค่ 7 คำที่มีอักษรอังกฤษปน เช่น M男 S女 3P・4P · check-jav-tags ข้อ m男 แดงกับของเดิม
>   9. tags.rs ซ่อนด้วยคำเดิมของเว็บแล้วรวมกลุ่มทีหลัง ส่งออก .nfo ยังซ่อน เหมือนหน้าจอ · เทส hidden_raw_word_stays_hidden_after_grouping แดงกับของเดิม
> - **เล็กหรือกันไว้ก่อน** actress_photos ลิงก์ซ้ำนับรูปที่ยังไม่เก็บเกินจริง · fetch.rs ใส่รหัส FANZA API ใน URL โดยไม่เข้ารหัส · store.rs ยังมี unwrap หนึ่งจุด (บรรทัด 369 ไฟล์มีป้าย allow อยู่แล้ว) โฟลเดอร์คลังหนังผู้ใหญ่ซ้ำไม่ถูกตัด · fetch_javlibrary ชื่ออื่นซ้ำต่างตัวพิมพ์ · merge fill_empty ไม่แบ่งชื่อติดกันจากชื่อเรื่อง
> - **ข้อเล็กแก้แล้ว 15 ธ.ค. 2569 (BUGS ข้อ 592 พี่กัน "แก้บั๊กเล็กเลย")** ประเมินกับโค้ดก่อนแก้ · ยังไม่ commit
>   1. actress_photos.rs ลิงก์ซ้ำนับและโหลดครั้งเดียว · ประเมินแล้ว หน้าจอตัดลิงก์ซ้ำก่อนส่งอยู่แล้ว ผลจริงเหลือแค่ลิงก์ที่ต่างกันด้วยช่องว่าง · เทส pending_counts_only_new_links แดงกับของเดิม
>   2. fetch.rs กุญแจกับคำค้น FANZA API เข้ารหัสและตัดช่องว่างก่อนใส่ลิงก์ · ข้อตรวจ check-jav-profile-bulk
>   3. store.rs เอา unwrap จุดสุดท้ายออก ส่งข้อความผิดพลาดแทน · ถอดป้าย allow ของไฟล์ รายการฐานของตัวกันโค้ดลดจาก 72 เป็น 71 ไฟล์ · โฟลเดอร์คลังหนังผู้ใหญ่กับโฟลเดอร์รูปปกตัดซ้ำแบบชั้นวาง · เทส adult_and_cover_folders_deduped แดงกับของเดิม
>   4. fetch_javlibrary.rs ชื่ออื่นที่ต่างแค่ตัวพิมพ์ไม่เก็บซ้ำ ชื่อที่ตรงชื่อหลักไม่เก็บ · เทสใน tests.rs แดงกับของเดิม
>   5. merge.rs เติมจากหน้าต่างเว็บแบ่งชื่อติดกันด้วยชื่อเรื่องอังกฤษกับชื่อนักแสดงของหน้าต่างเว็บ · เทส fill_empty_splits_joined_name_by_web_title แดงกับของเดิม
> - **ไม่ใช่บั๊กหรือต้องลองจริงก่อน** ถังขยะกับที่อยู่ขึ้นต้น \\?\ (ห้องสมุด trash จัดการเอง ยังไม่เจอพัง) · ชื่อไฟล์ชั่วคราว .partial ของ fetch.rs ใช้กับปกหนัง ไม่ใช่รูปนักแสดง (รูปนักแสดงใช้ .part. อยู่แล้ว) · ส่งออก .nfo ตัดแท็กที่ซ่อน (ตั้งใจเก็บไว้ ข้อ 584.149) · ตัวอักษรเต็มความกว้างของแท็ก (ยังไม่เห็นเว็บส่ง) · ทำงานเบื้องหลัง spawn_blocking (ปรับโครง)

---

ไฟล์ `src-tauri/src/app/javmeta/actress_photos.rs` โครงสร้างสะอาดและปลอดภัยมากแล้ว ฝากเก็บขอบอีก 3 จุดหน่อยค่ะ:

1. **กันกับดัก `\\?\` บน Windows ตอนส่ง `canonicalize` เข้า `to_trash()`:**
   - บน Windows `fs::canonicalize()` คืน path ที่ขึ้นต้นด้วย `\\?\` ซึ่ง API ถังขยะของ Windows บางตัวรับไม่ได้
   - ฝากเช็ก `crate::app::trash::to_trash` ว่าตัด `\\?\` ให้แล้วหรือยัง ถ้ายัง ให้แปลง/ตัด prefix `\\?\` ออกก่อนส่งให้ระบบถังขยะ (แต่ยังคงใช้ `inside_photo_dir` ตรวจด้วย `canonicalize` เหมือนเดิม)

2. **ตัด URL ซ้ำใน `pending_in()` และ `jav_actress_photo_fetch()`:**
   - กรอง `urls` ไม่ให้ซ้ำ (ด้วย `HashSet` บน `url.trim()` หรือ `web_file_name(key, u)`) เพื่อไม่ให้ `pending_in` นับลิงก์ซ้ำจากหลายเรื่องเกินจริง และไม่ให้ `jav_actress_photo_fetch` ยิงลิงก์เสียซ้ำจน `failed` มีข้อความซ้ำกัน

3. **เปลี่ยน `jav_actress_photo_remove` เป็น `async fn` + `spawn_blocking`:**
   - กันหน้าจอ UI กระตุกตอนเรียก Windows Shell ย้ายไฟล์ลงถังขยะบน Main thread

4. **Unit Tests & Verification:**
   - เพิ่มเทสต์ `pending_in()` กรณีส่ง URL เดิมซ้ำ 3 ครั้ง → ต้องคืน `1` (ไม่ใช่ `3`)
   - เช็ก `photo_key()` ด้วยว่าไม่มีโอกาสสร้าง `--` (`SEP`) อยู่ใน key
   - รัน `just check` ให้ผ่าน 0 warning เหมือนเดิมนะ

ใน `actress_photos_tests.rs` ฝากเติมอีก 2 บรรทัดพร้อมกันเลยค่ะ:
- ใน `remove_guard_only_files_directly_in_photo_dir`: เพิ่ม `assert!(inside_photo_dir(&dir, &s(dir.clone())).is_err());` ให้ตรงกับคอมเมนต์ที่กันตัวโฟลเดอร์เองด้วย
- ใน `pending_counts_only_new_links`: เพิ่มเทสต์ส่งลิงก์ `new` ซ้ำ (ทั้งแบบตรงๆ และมีเว้นวรรคหัวท้าย) ต้องนับเป็น `1`

ไฟล์ `src-tauri/src/app/javmeta/actress_profile.rs` โครงสร้างสะอาดและปลอดภัยมากแล้ว ฝากเก็บขอบอีก 3 จุดกับจุดเล็ก 1 จุดค่ะ:

1. **ให้ `same_person()` ใช้ `names_split::loose()` แทนการเทียบตัวอักษรตรงตัว:**
   - ใน `norm(s)` หลังตัดช่องว่างและ `・` ออก ให้ส่งผ่าน `super::names_split::loose()` ด้วย เพื่อให้จับคู่ชื่อที่ต่างกันแค่เสียงยาว/ขีดเสียงยาว/คุนเร/m-n ได้ (เช่น คลังเก็บ `Sato Shiori` / `Shinoda Yu` แต่เว็บเขียน `Satou Shiori` / `Shinoda Yuu` / `Satō Shiori`)

2. **ตัดจบแท็กที่ `</a>` ใน `tags_of()`:**
   - เปลี่ยน `strip_tags(&x[g + 1..])` เป็น `strip_tags(x[g + 1..].split("</a>").next().unwrap_or(""))` เพื่อกันตัวคั่นหรือข้อความนอกแท็ก `<a>` ติดหางเข้ามาในชื่อแท็ก

3. **เพิ่ม Fallback หารูปโปรไฟล์ใน `PROFILE_JS`:**
   - กรณีหน้านั้นไม่มีปุ่ม `FANZAページ` (`fz` เป็น `undefined`) ให้มี fallback หารูปโปรไฟล์นักแสดง (เช่น `img` ที่ `src` มีคำว่า `actress` และ `naturalWidth >= 100`) จะได้ไม่คืน `photo: ""` เปล่าๆ

4. **กัน `aliases` เก็บค่าว่างใน `parse_profile()`:**
   - หลัง `let k = strip_label(&k);` ถ้า `k.is_empty() && r.is_empty()` ให้ `continue;` ไม่ push ค่าว่างเข้า `p.aliases`

5. **Unit Tests & Verification:**
   - เพิ่มเทสต์ `same_person` เคสเสียงยาวต่างกัน (`Satou Shiori` กับ `Sato Shiori`, `Shinoda Yuu` กับ `Yu Shinoda`) ต้องคืน `true`
   - เพิ่มเทสต์ `tags_of` เคสที่มี `,` หรือข้อความคั่นหลัง `</a>` ต้องได้ชื่อแท็กสะอาดไม่มีหางติด
   - รัน `just check` ให้ผ่าน 0 warning เหมือนเดิมนะ

ใน `actress_profile_tests.rs` ฝากเติมเทสเพิ่มพร้อมกันอีกนิดค่ะ:
- `same_person_by_name_alias_or_reversed_roman`: เพิ่ม `assert!(same_person(&p, "Mei Kazama"));` (ชื่อรองกลับลำดับ) + เคสเสียงยาวต่างกันหลังเชื่อม `loose()`
- `strip_label_removes_trailing_studio_brackets`: เพิ่มเคสวงเล็บซ้อน 2 ชั้น เช่น `strip_label("木下ゆり(A)(B)") == "木下ゆり"`
- `size_and_birth_partial_values`: เพิ่มเคสวันเกิดผิดรูป/เดือนเกิน เช่น `parse_birth("2001年13月40日") == ""` และ `parse_birth("2001年") == ""`
- เพิ่มเทส `tags_of` ที่มีตัวคั่นหลัง `</a>` (เช่น `<a href="/t1">美人</a>, <a href="/t2">着エロ</a>`) เพื่อยืนยันว่าตัดจบที่ `</a>` สะอาดแล้ว

ไฟล์ `src-tauri/src/app/javmeta/site_health.rs` โครงสร้างดีและปลอดภัยมากแล้ว ฝากเก็บขอบอีก 3 จุดหน่อยค่ะ:

1. **กันรันซ้อนใน `jav_site_health_run()`:**
   - ใช้ `static RUNNING: AtomicBool = AtomicBool::new(false);` คู่กับ struct RAII guard (`Drop` ให้ `store(false, Ordering::Release)`)
   - ถ้า `compare_exchange(false, true, ...)` ไม่ผ่าน ให้คืน `Err("กำลังทดสอบเว็บอยู่แล้ว".into())` เพื่อกันการยิง 14 เว็บซ้อนกันและกัน event `jav-site-health` ตีกัน

2. **กันเคส `Ok(m)` แต่แกะข้อมูลไม่ได้ (`fields == 0`):**
   - ถ้า `field_count(&m) == 0` ไม่ควรบันทึกเป็น `status: "ok"` ให้บันทึกเป็น `"notfound"` (หรือ `"broken"` ถ้าหน้าตั้งค่ารองรับ) พร้อม `msg: "ได้หน้าเว็บแต่แกะข้อมูลหลักไม่ได้".into()` เพื่อให้รู้ทันทีเมื่อเว็บเปลี่ยนโครงสร้างจนตัวแกะพัง

3. **เก็บงานเล็กๆ 3 จุด:**
   - เช็ก `jav_online_enabled` จาก `SettingsStore` ตั้งแต่ต้น `jav_site_health_run()` (ก่อน `emit` event เว็บแรก)
   - ใน `classify()` เพิ่ม `e.contains("429") || e.contains("captcha") || e.contains("access denied")` เข้ากลุ่ม `"blocked"`
   - แยกคอมเมนต์ `/// ผลย้อนหลังทั้งหมด` ที่ติดอยู่บน `run_day()` ย้ายกลับไปวางบน `jav_site_health_get`

4. **Unit Tests & Verification:**
   - เพิ่มเทสต์ `classify()` สำหรับเคส `429` และ `captcha` → `"blocked"`
   - รัน `just check` ให้ผ่าน 0 warning เหมือนเดิมนะ

ใน `site_health_tests.rs` ฝากเติมเพิ่มอีก 2 จุดพร้อมกันค่ะ:
- `field_count_counts_core_fields`: ทดสอบเพิ่ม `title_orig`, `actresses`, `release_date` จนได้ครบ `5` (ยืนยันว่ามีทั้ง `title_orig` และ `title_en` ก็นับรวมเป็น 1)
- `classify_real_error_texts`: เพิ่มเคส `"ไม่ได้ใส่กุญแจ"` → `"skip"`, `"ส่งเรื่องอื่นมา"` → `"notfound"`, และ `"429"` / `"captcha"` → `"blocked"`

ในไฟล์ `src-tauri/src/media/javcode_javsp_tests.rs` แนวคิดตั้ง FLOOR ดีมากแล้ว ฝากแก้บั๊กใน `norm()` กับเก็บขอบอีกนิดค่ะ:

1. **แก้ `norm()` ไม่ให้ลบเลขหน้าของรหัสที่เป็นตัวเลขล้วน (เช่น Caribbeancom `010120-001`):**
   - ตอนนี้ `pre.trim_start_matches(|c: char| c.is_ascii_digit())` ทำ `010120-001` กับ `999999-001` ยุบเป็น `"-1"` เท่ากันหมด (นับเป็นแกะถูกผิดๆ)
   - แก้ให้ตัดเลขนำหน้า `pre` เฉพาะเมื่อ `pre.chars().any(|c| c.is_ascii_alphabetic())` เท่านั้น (ถ้าเป็นเลขล้วนให้คง `pre` ไว้เหมือนเดิม)
   - กันกรณี `num` เป็นศูนย์ล้วน: หลัง `trim_start_matches('0')` ถ้าว่างให้ใช้ `"0"`

2. **เช็ก `testdata_avid.txt` และวัด `FLOOR` ใหม่:**
   - รัน `cargo test --lib javsp_avid -- --nocapture` หลังแก้ `norm()` แล้วปรับ `FLOOR` ให้ตรงกับตัวเลขจริงล่าสุด
   - ถ้า `ok > FLOOR` ให้ `println!` แจ้งเตือนให้ขยับ `FLOOR` ขึ้นด้วย
   - ฝากดูใน `testdata_avid.txt` ด้วยว่ามีเคสหลอก (non-JAV ที่ตั้งใจให้ `want` ว่าง) ไหม ถ้ามีควรแยกนับหรือเพิ่มเทสเช็กว่า `parse_code` คืนค่าว่าง

ไฟล์ `src-tauri/src/app/javmeta/tags.rs` โครงสร้างสะอาดและปลอดภัยมากแล้ว ฝากเก็บขอบอีก 2 จุด (และเช็กฝั่ง `src/lib/tagGroups.ts` ให้ตรงกันด้วย) ค่ะ:

1. **รองรับตัวอักษร Full-width ASCII ใน `norm()` (เช่น `ＮＴＲ`, `３Ｐ`, `ＯＬ`, `ＤＰ`):**
   - ใน `tags.rs` ฟังก์ชัน `norm(s)`: แปลงตัวอักษรช่วง Full-width ASCII (`'\u{FF01}'..='\u{FF5E}'`) เป็น Half-width (`char::from_u32(c as u32 - 0xFEE0)`) ก่อน `.to_lowercase()` เพื่อให้แท็กจากเว็บญี่ปุ่นอย่าง `３Ｐ` / `ＮＴＲ` จับคู่กับ `3p` / `ntr` ใน `tagSeed.json` ได้ตรงกัน
   - ฝั่ง `src/lib/tagGroups.ts`: ใช้ `.normalize("NFKC")` ใน `norm()` ให้ได้ผลลัพธ์ตรงกับ Rust 100%

2. **แก้ `hidden_for` ให้ผ่าน `idx` และแยกลูป `tags` กับ `manual` ใน `canon()`:**
   - ตอนสร้าง `off`: แปลงแต่ละคำใน `hidden_for` ผ่าน `idx` ก่อน (ถ้ามีใน `idx` ใช้ `norm(mapped)` ไม่งั้นใช้ `norm(x)`) เพื่อให้ต่อให้เคยซ่อนด้วยคำดิบแล้วค่อยเอามารวมกลุ่มทีหลัง ก็ยังซ่อนอยู่ไม่เด้งกลับมา
   - แยกลูป `for raw in tags` (เช็ก `off` ก่อนเพิ่ม) ออกจาก `for raw in &manual` (ไม่เช็ก `off`) เพื่อให้อ่านง่ายและไม่ต้องวน `manual.iter().any(...)` ซ้ำในลูป
   - ตอนสร้าง `idx`: ข้าม `w` ที่ `norm(w).is_empty()` ด้วย

3. **เช็กพฤติกรรม `g.hidden` ตอนส่งออก `.nfo`:**
   - ถ้า `hidden: true` มีไว้ซ่อนแท็กขยะ (เช่น `Hi-Def`, `Digital Mosaic`) ให้พิจารณาตัดออกตอนส่งออก `.nfo` ด้วย (หรือให้ `canon` ตัดกลุ่มที่ `hidden` ทิ้ง) เพื่อไม่ให้แท็กขยะไปรกใน `.nfo` ของ Kodi/Jellyfin

4. **Unit Tests & Verification:**
   - เพิ่มเทสต์ `norm("３Ｐ")` == `"3p"` และ `norm("ＮＴＲ")` == `"ntr"`
   - เพิ่มเทสต์ `hidden_for` ที่เก็บคำพ้อง/คำดิบแล้วจับคู่กับกลุ่มที่รวมไว้แล้ว ต้องยังคงซ่อนได้
   - รัน `just check` ให้ผ่าน 0 warning ทั้งฝั่ง Rust และ TS นะ

ใน `tags_tests.rs` ฝากเติมเพิ่มพร้อมตอนแก้ `tags.rs` อีก 3 จุดค่ะ:
- ใน `hidden_for_one_movie_only`: เพิ่มเคสซ่อนด้วยคำเดิมของเว็บ (เช่นใส่ `"Anal Sex"` หรือ `"アナル"` ใน `hidden_for` แล้วส่ง `"Anal Sex"` / `"anal play"` เข้า `canon` ต้องถูกซ่อนจริงตามคอมเมนต์)
- เพิ่มเทสว่าแท็กใน `manual` ชนะ `hidden_for` (ถ้าซ่อน `"Anal"` ไว้ แต่ใส่ `"Anal"` ใน `manual` ด้วย ต้องยังออกมา)
- ใน `seed_parses`: เพิ่ม `assert!(g.iter().all(|x| !x.name.trim().is_empty()));`
- เพิ่มเทส Full-width `norm("３Ｐ") == "3p"` และ `norm("ＮＴＲ") == "ntr"`

ไฟล์ `src/lib/tagGroups.ts` เขียนสะอาดและเป็น pure functions ดีมากแล้ว ฝากเก็บขอบอีก 3 จุดให้ซิงก์กับ `tags.rs` เป๊ะๆ ค่ะ:

1. **แก้ `suggestTags()` ไม่ให้แนะนำแท็กที่ผู้ใช้กดซ่อนไว้แล้ว และไม่สนตัวพิมพ์เล็ก-ใหญ่:**
   - เปลี่ยน `have.filter((v) => !v.off)` เป็น `have` (ไม่ต้องกรอง `!v.off` ออก) เพื่อไม่ให้แท็กที่ผู้ใช้กดซ่อนเฉพาะเรื่อง (`hiddenFor`) เด้งกลับมาแนะนำซ้ำ
   - ทำ `.toLowerCase()` ทั้ง `title` และ `w.normalize("NFKC")` ก่อน `title.includes(...)` เพื่อให้คำแนะนำภาษาอังกฤษในชื่อเรื่องญี่ปุ่น (เช่น `NTR`, `3P`, `DP`) จับได้ไม่พลาดเรื่องตัวพิมพ์

2. **ซิงก์ `normTag()` และ `offSet` ให้ตรงกับ `tags.rs`:**
   - ใน `normTag(s)`: เพิ่ม `.normalize("NFKC")` ก่อน `.trim().split(/\s+/).join(" ").toLowerCase()` ให้รองรับ Full-width (`３Ｐ`, `ＮＴＲ`) ตรงกับฝั่ง Rust
   - ใน `tagViews()`: ตอนสร้าง `offSet` ให้แมปคำใน `cfg.hiddenFor[k]` ผ่าน `groupOf(x)?.name ?? x` ก่อน `normTag` เพื่อให้การซ่อนด้วยคำพ้องตัวหนึ่งครอบคลุมทุกคำในกลุ่มเดียวกัน

3. **กันค่าว่างใน `index()`, `listWith()`, `withWord()`:**
   - `index()`: ข้ามคำที่ `normTag(w)` ว่าง เพื่อไม่ให้ `groupOf("")` คืนกลุ่มมั่ว
   - `listWith()`: ถ้า `codeKey(code)` ว่าง หรือ `(on && !normTag(name))` ให้คืน `m` เดิม
   - `withWord()`: ถ้า `word.trim()` หรือ `normTag(groupName)` ว่าง ให้คืน `t` เดิม

4. **อัปเดตตัวตรวจ `scripts/check-jav-tags.mjs`:**
   - เพิ่มเคสเช็ก `normTag("３Ｐ") === "3p"`, `suggestTags` ไม่แนะนำแท็กที่ `off: true`, และ `suggestTags` จับคำอังกฤษต่างตัวพิมพ์ในชื่อเรื่องญี่ปุ่นได้

ในไฟล์ `src-tauri/src/app/javmeta/names.rs` โครงสร้างสะอาดและปลอดภัยมากแล้ว เจอ 1 บั๊กที่ทำให้ตาราง `jav_actress_names.json` เผลอโดนเขียนทับด้วยชื่อที่แย่ลง ฝากแก้หน่อยค่ะ:

1. **กัน `fix_actresses()` เอาชื่อติดกันหรือชื่อกลับลำดับไปเขียนทับชื่อที่เคยเรียนไว้ดีแล้วใน `table`:**
   - เลื่อน `let known = if kanji.is_empty() { None } else { added.get(&kanji).or_else(|| table.get(&kanji)).cloned() };` ขึ้นมาก่อนเรียก `names_split::normalize()`
   - ส่ง `let ref_romaji = seed_romaji.as_deref().or_else(|| known.as_deref().filter(|k| k.contains(' ')));` เข้า `names_split::normalize(&a.romaji, &a.thumb, ref_romaji)` (กรองเฉพาะ `known` ที่มีเว้นวรรค เพื่อไม่ให้ไปทริกเกอร์ `one_word_seed` ใน `normalize`) เพื่อให้ `family_first` ยึดลำดับนามสกุลก่อนที่เคยเรียนไว้
   - ถ้าหลัง `normalize()` ตัว `a.romaji` เป็นอักษรโรมันที่ยังไม่มีเว้นวรรค แต่ `known` มีเว้นวรรคอยู่แล้ว ให้ลองเรียก `names_split::spaced_from_text(&a.romaji, k)` เพื่อดึงจุดเว้นวรรคจากที่เคยเรียนไว้มาแก้ `a.romaji` (และ `a.name` ถ้าเป็นโรมันหรือว่าง) จะได้ไม่เอาชื่อติดกันอย่าง `"Asaminami"` ไปเขียนทับ `"Asami Nami"` ในตาราง

2. **เก็บงานเล็กๆ ใน `split_from_title()`:**
   - เพิ่ม `if title_en.trim().is_empty() { return; }` ไว้ต้นฟังก์ชัน

3. **Unit Tests (`names_tests.rs`):**
   - เพิ่มเทสต์เคส `table` มี `"浅見奈美" -> "Asami Nami"` อยู่แล้ว แล้วเรื่องใหม่ส่ง `kanji: "浅見奈美", romaji: "Asaminami"` (ไม่มี thumb) → ต้องได้ `a.romaji == "Asami Nami"` และ `added` ต้องไม่เขียน `"Asaminami"` ทับลงตาราง
   - เพิ่มเทสต์เคส `table` มี `"浅見奈美" -> "Asami Nami"` อยู่แล้ว แล้วเรื่องใหม่ส่ง `romaji: "Nami Asami"` (ไม่มี thumb) → ต้องกลับเป็น `"Asami Nami"` และไม่พลิกตาราง
   - รัน `just check` ให้ผ่าน 0 warning เหมือนเดิมนะ

ไฟล์ `src-tauri/src/app/javmeta/merge.rs` โครงสร้างสะอาดและปลอดภัยมากแล้ว ฝากเก็บขอบอีก 4 จุดหน่อยค่ะ:

1. **ปรับ `same` ใน `merge_actresses()` ให้จับคู่ชื่อสลับลำดับและเสียงยาวต่างกันได้:**
   - นอกจากเทียบตรงตัวด้วย `eq_ignore_ascii_case` แล้ว ให้รองรับการเทียบผ่าน `super::names_split::loose()` และรองรับชื่อ 2 คำที่สลับหน้า-หลัง (`Rikka Ono` กับ `Ono Rikka`, `Satou Shiori` กับ `Sato Shiori`) เพื่อให้เติม `aliases` / `thumb` / `kanji` ข้ามเว็บได้แม้เว็บหนึ่งไม่มีคันจิ

2. **เรียก `split_from_title()` ใน `fill_empty()` ด้วย:**
   - หลัง `merge_actresses` ใน `fill_empty()` ให้เรียก `super::names::split_from_title` กับ `web.title_en` และ `web.actresses` (เหมือนใน `merge()`) เผื่อเรื่องเดิมมีชื่อติดกันแล้วหน้าต่างเว็บที่เปิดมามีชื่อเว้นวรรคให้แบ่งได้

3. **รวม `tags` แบบ Union ข้ามทุกเว็บใน `merge()` (กันแท็กแหว่งเวลาเว็บหลักลืมติ๊ก):**
   - แยก `"tags"` ออกจากลูปเลือกเว็บเดียว: เริ่มจากแท็กของเว็บตาม `prio.get("tags")` ก่อน (ถ้ามี) แล้วค่อยไล่เติมแท็กจากเว็บอื่นใน `results` โดยตัดคำซ้ำด้วย `super::tags::norm` (ส่วนใน `fill_empty()` ถ้าอยากเติมแท็กที่ยังไม่มีจาก `web` เข้า `old` ด้วยก็ทำแบบเดียวกันได้)

4. **เก็บงานเล็กๆ 2 จุด + Unit Tests (`merge_tests.rs`):**
   - ลบคอมเมนต์บรรทัดแรกที่ซ้ำซ้อนบน `queue_of()` ออก
   - ใน `merge()` ตอนรวม `out.source` ให้ `split(" + ")` + `trim()` เหมือนใน `fill_empty()`
   - เพิ่มเทสต์ใน `merge_tests.rs`:
     - `merge_actresses` จับคู่ `Rikka Ono` กับ `Ono Rikka` และ `Satou Shiori` กับ `Sato Shiori` ได้
     - `merge` รวมแท็กจาก 2 เว็บโดยไม่ซ้ำ (เช่น เว็บหนึ่งมี `Anal` อีกเว็บมี `Anal`, `DP` → ได้ทั้ง `Anal` และ `DP`)
   - รัน `just check` ให้ผ่าน 0 warning เหมือนเดิมนะ

ไฟล์ `src-tauri/src/app/javmeta/webview.rs` โครงสร้างสะอาดและปลอดภัยมากแล้ว ฝากเก็บขอบอีก 3 จุดกับคอมเมนต์ 1 จุดค่ะ:

1. **แก้ `is_ascii()` เป็น `fold_macrons().is_ascii()` ใน `jav_web_grab()`:**
   - ตรงสร้าง `Actress` เปลี่ยน `let is_ascii = name.is_ascii();` เป็น `let is_latin = super::names_split::fold_macrons(&name).is_ascii();` เพื่อให้ชื่อที่มีขีดเสียงยาว (เช่น `Satō Shiori`) เข้าช่อง `romaji` ไม่หลุดไปเข้าช่อง `kanji` จน `names::fix` ทำงานพลาด

2. **ยุบโค้ดซ้ำใน `jav_web_grab()` ไปเรียก `eval_for_title()`:**
   - เรียก `let json_str = eval_for_title(&app, GRAB_JS).await?;` แทนการก๊อปลูป `DOC_TITLE` + `spawn_blocking` ซ้ำ (ปรับข้อความ error ใน `eval_for_title` ตอน `browser::active` เป็น `None` ให้สื่อสารชัดเหมือนเดิม)

3. **คืน `cancel: true` ใน `jav_web_region_poll()` เมื่อหน้าต่างถูกปิดไปแล้ว:**
   - เปลี่ยน `if !browser::is_open(&app) { return Ok(None); }` เป็น `return Ok(Some(RegionPick { cancel: true, ..Default::default() }));` เพื่อให้ฝั่ง UI หยุด poll ทันทีถ้าผู้ใช้ปิดหน้าต่างเว็บกลางคันโดยไม่ได้กด Esc

4. **อัปเดตคอมเมนต์ + Verification:**
   - แก้คอมเมนต์ตรง `minnano` ใน `site_url()` เอาส่วน *"ตัวดึงประวัติใช้คุกกี้ต่อ"* ออกให้ตรงกับ `actress_profile.rs` ปัจจุบัน
   - รัน `just check` ให้ผ่าน 0 warning เหมือนเดิมนะ

ใน `src-tauri/src/app/javmeta/merge_tests.rs` ฝากเก็บงานพร้อมตอนแก้ `merge.rs` อีก 3 จุดค่ะ:
- ใน `titles_merge_per_language_and_source_dedupes`: เปลี่ยน `.expect("รวมได้")` ทั้ง 2 จุด เป็น `let Some(m) = ... else { panic!("รวมไม่ได้"); };` เพื่อรักษากฎห้ามใช้ `unwrap`/`expect` ทั้งโปรเจกต์
- ใน `keeps_fetching_while_core_fields_are_missing_or_chosen_site_untried`: เปลี่ยนชื่อตัวแปร `tried` / `tried2` เป็น `remaining` / `remaining2` ให้ตรงกับความหมายจริง
- เพิ่มเทส:
  - `merge(&[], &BTreeMap::new()).is_none()`
  - `merge_actresses` ไม่เพิ่ม alias ที่ซ้ำกับ `name`/`romaji`/`kanji` ของตัวเอง
  - (พ่วงจาก `merge.rs`) `merge_actresses` จับคู่ชื่อสลับลำดับและเสียงยาวต่างกันได้ + `merge` รวม `tags` จากหลายเว็บโดยไม่ซ้ำ

ไฟล์ `src-tauri/src/app/javmeta/fetch.rs` โครงสร้างดีและปลอดภัยมากแล้ว ฝากเก็บขอบอีก 4 จุดหน่อยค่ะ:

1. **กันโหมด `probe` (`only = Some(...)`) ไม่ให้ไปยิง `hires_cover` และไม่ให้โดน `skip` cover:**
   - ในเงื่อนไข `hires_cover`: เพิ่ม `&& !probe` (`if hires && !quick && !probe && !prio.contains_key("cover")`) เพื่อไม่ให้ `site_health_run` ยิงหาปกความละเอียดสูงซ้ำทุกเว็บ
   - ในลูป `skip` cover: ครอบด้วย `if !probe` เพื่อวัดสถานะปกจริงของเว็บตอนทดสอบ

2. **เข้ารหัสพารามิเตอร์ใน URL ของ FANZA API:**
   - ส่ง `api_id.trim()`, `aff_id.trim()`, และ `kw.trim()` ผ่าน `url_part(...)` ก่อนต่อเข้าลิงก์ `api.dmm.com`

3. **แก้ชื่อไฟล์ชั่วคราวและเก็บกวาดเมื่อ rename พังใน `download_once()`:**
   - เปลี่ยนชื่อไฟล์ชั่วคราวจาก `.partial` เป็นรูปแบบที่มี `.part.` (เช่น `{}.{}-{seq}.part.tmp`) ให้ตรงกับตัวกรอง `.contains(".part.")` ใน `actress_photos.rs`
   - ถ้า `fs::rename(&tmp, dest)` คืน `Err` ให้ `let _ = fs::remove_file(&tmp);` ก่อนคืน error เพื่อไม่ให้เหลือไฟล์ขยะค้าง

4. **เก็บงานเล็กๆ 2 จุด + Verification:**
   - ลบตัวแปร `tried` ที่ไม่ได้ใช้งานใน `jav_fetch_one()` ออก
   - เปลี่ยน `today_ymd()` ให้คืน `crate::app::actlog::now_local().ymd()` แทนการคำนวณ UTC เอง จะได้ตรงกับนาฬิกาเครื่องทั้งใน `cache_ok` และ `actress_profile.rs`
   - รัน `just check` ให้ผ่าน 0 warning เหมือนเดิมนะ

ไฟล์ `src-tauri/src/app/javmeta/fetch_javlibrary.rs` เจอจุดสำคัญที่ทำให้ลอจิก `merge.rs` (เคส CAWB-025) ไม่ทำงานจริง ฝากแก้ 2 จุดกับเก็บขอบ 1 จุดค่ะ:

1. **แยก `title_orig` กับ `title_en` ตามภาษาจริงใน `parse_javlibrary_detail()`:**
   - ตอนนี้เอาชื่อเรื่องจากหน้า `/en/` ไปใส่ `title_orig` และปล่อย `title_en: String::new()` ทำให้ `split_from_title(&mut out.actresses, &m.title_en)` ใน `merge.rs` ไม่ทำงานจริงกับข้อมูลจาก JavLibrary และทำให้ `merge` แยกชื่อเรื่องสองภาษาเพี้ยน
   - เช็กว่าชื่อเรื่อง (หลังตัดรหัสหนังออกแล้ว) มีอักษรญี่ปุ่น (`'\u{3040}'..='\u{30FF}' | '\u{4E00}'..='\u{9FFF}'`) ไหม:
     - ถ้ามี → ใส่ `title_orig` (ปล่อย `title_en` ว่าง)
     - ถ้าไม่มี → ใส่ `title_en` (ปล่อย `title_orig` ว่าง)
   - อัปเดตบรรทัดเช็กก่อนคืนค่าเป็น `if title_orig.is_empty() && title_en.is_empty() && studio.is_empty() && actresses.is_empty()`

2. **แก้ `name.is_ascii()` เป็น `fold_macrons(&name).is_ascii()` ใน `parse_cast()`:**
   - เพื่อไม่ให้ชื่อที่มีขีดเสียงยาว (เช่น `Satō Shiori`) หลุดไปเข้าช่อง `kanji`
   - ฝากเช็ก `push_actress()` ใน `fetch_html.rs` ด้วยว่าใช้ `is_ascii()` อยู่ไหม ถ้าใช่ให้แก้เป็น `fold_macrons` พร้อมกันเลย

3. **เก็บงานเล็กๆ + Unit Tests:**
   - ใน `parse_cast()`: เทียบกันชื่ออื่นซ้ำด้วย `eq_ignore_ascii_case` แทน `!=` / `contains`
   - เพิ่มเทสต์ `parse_javlibrary_detail` ยืนยันว่าชื่อเรื่องภาษาอังกฤษเข้า `title_en` และชื่อเรื่องภาษาญี่ปุ่นเข้า `title_orig`
   - รัน `just check` ให้ผ่าน 0 warning เหมือนเดิมนะ

ไฟล์ `src-tauri/src/app/store.rs` โครงสร้าง data-integrity แน่นมากแล้ว ฝากเก็บงาน 3 จุดค่ะ:

1. **ถอด `.unwrap()` ตัวสุดท้ายและลบ `#![allow(clippy::unwrap_used)]`:**
   - ใน `set_settings()` เปลี่ยน `merged.as_object_mut().unwrap()` เป็น `.ok_or_else(|| "ชุดการตั้งค่าไม่ถูกต้อง".to_string())?`
   - ลบ `#![allow(clippy::unwrap_used, ...)]` ด้านบนไฟล์ออกได้เลย (ปิดหนี้ BUGS ข้อ 195.4 ของไฟล์นี้)

2. **ขยายการกรองใน `sanitize()` และ `normalize_link_stores()`:**
   - ใช้ตัวกรอง `folder_key()` ตัดค่าว่างและโฟลเดอร์ซ้ำกับ `self.adult_folders` และ `self.jav_cover_folders` แบบเดียวกับ `self.folders`
   - ใน `normalize_link_stores()` ตัดค่าซ้ำออกด้วย (เช่น `["beside", "beside"]` เหลือ `["beside"]`)
   - `trim()` ค่าใน `jav_proxy`, `jav_dmm_api_id`, `jav_dmm_aff_id`

3. **เช็ก `store_io.rs` + Verification:**
   - ตรวจว่า `read_settings` / `read_settings_lenient` เรียก `.sanitize()` แล้วหรือยัง ถ้ายังให้เรียกใน `SettingsStore::load()` ก่อนสร้าง `Mutex::new(s)`
   - เพิ่มเทสใน `store_tests.rs` ยืนยันว่า `adult_folders` และ `jav_cover_folders` ตัดโฟลเดอร์ซ้ำ (`D:\JAV` กับ `D:\JAV\`) และ `link_stores` ตัดค่าซ้ำได้
   - รัน `just check` ให้ผ่าน 0 warning เหมือนเดิมนะ