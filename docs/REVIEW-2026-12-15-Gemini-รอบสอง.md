# Gemini ตรวจรอบสอง 22 ไฟล์ (15 ธ.ค. 2569)

> BUGS ข้อ 584.231 584.233 · พี่กันส่งไฟล์ D:\AV test\New Text Document.txt สั่ง "bug รอบใหม่ของ gemini เอาเข้าเลย"
> ส่วนแรกคือผลประเมินของแคลร์ทีละข้อ ส่วนท้ายคือข้อความเต็มของ Gemini

## ผลประเมินของแคลร์

แคลร์เทียบทุกข้อกับโค้ดจริงวันที่ 15 ธ.ค. 2569 (BUGS ข้อ 584.233) · ประเมินอย่างเดียว ยังไม่แก้
แบ่งสามกอง **ก บั๊กจริง ผู้ใช้เจอได้** · **ข จริงแต่เล็กหรือเกิดยาก** · **ค ไม่ใช่บั๊ก** (ข้อเสนอผิด ทำไปแล้ว หรือเป็นแค่จัดโค้ด เพิ่มเทส)

### ผลการแก้ 15 ธ.ค. 2569 (BUGS ข้อ 584.239 พี่กัน "แก้ bug ตามรายงานเลย")

แก้ครบกอง ก 12 ข้อ กับกอง ข 14 ข้อ กอง ค ไม่แก้ · ทุกข้อมีเทสหรือข้อตรวจ ยกเว้นข้อที่บอกไว้ · ยังไม่ commit

| ข้อ | แก้ที่ | เทสหรือข้อตรวจ | พิสูจน์แดงกับของเดิม |
|:--:|---|---|:--:|
| ก1 | names.rs ทางสำรองเรียงตามชื่อที่จดไว้ด้วย family_first | names_tests spaced_fallback_keeps_known_order (Namiasami ผ่านอยู่แล้วเพราะตารางนามสกุลรู้จัก ใช้ชื่อสมมุติ Quixzork แทน) | แดง |
| ก2 | zodiac.ts fmtOld ไม่มีปีได้ค่าว่าง ปีเดียวไม่มีขีดคือเลิกแล้ว · periodsOf กรองเฉพาะที่ขึ้นต้นด้วยปี | check-zodiac 2 ข้อ | แดง |
| ก3 ก4 | kana.ts ชื่อคำเดียวที่เว็บก็เขียนคำเดียวได้ ok · ชื่อในคลังไม่มีอักษรโรมันได้ unknown · ชื่อเว็บกับชื่ออื่นที่ว่างไม่นับว่าตรง | check-kana 3 ข้อ | แดง 2 ข้อ (ข้อ Asaminami เป็นข้อกันถอยหลัง) |
| ก5 | actress_profile.rs split_name วงเล็บหนึ่งคู่ถึงวงเล็บปิดตัวแรก | actress_profile_tests ป้าย (企画) ต่อท้าย | แดง |
| ก6 | fetch_html.rs value_span ตัดถึงปิด span ตัวสุดท้ายของแถว | fields_sites_tests javdb_rating_with_star_span | แดง |
| ก7 | fetch_html.rs real_date ช่อง ----/--/-- ไม่นับ MGStage ใช้วันวางแผง | fields_sites_tests mgstage_dash_date_falls_back | พิสูจน์ไม่ได้ ตัวแปลงวันที่ตัวใหม่กรองเองอยู่แล้ว ถอดแค่เงื่อนไขยังผ่าน |
| ก8 | fetch_html.rs attr_value ชื่อแอตทริบิวต์ต้องขึ้นต้นคำ | fields_sites_tests attr_value_skips_data_src | แดง |
| ก9 | merge.rs fill_empty รวมแท็กไม่ซ้ำ | merge_tests fill_empty_keeps_old_values แก้ให้ได้ a b | แดง |
| ก10 | mod.rs upsert คำนวณคุนเรใหม่ | tests.rs store_upsert_reload_and_remove | แดง |
| ก11 | tagGroups.ts suggestTags ไม่แนะนำแท็กที่ซ่อนเฉพาะเรื่อง | check-jav-tags 1 ข้อ | แดง |
| ก12 | site_health.rs classify 429 too many requests captcha เป็นเว็บกันเครื่องเรา | site_health_tests classify_rate_limit_as_blocked | แดง |
| ข1 | actress_profile_bulk.rs clean ตัดวรรคกับ ・ ทั้งชื่อในผลค้นหาและคำค้น | check-jav-profile-bulk แก้ข้อเดิม | ไม่ได้พิสูจน์ (สคริปต์ในหน้าเว็บ ตรวจด้วยข้อความโค้ด) |
| ข2 | actress_rename.rs ไม่ย้ายไฟล์ .part | actress_rename_tests partial_download_is_not_moved | แดง |
| ข3 | names_order.rs order_key ยุบขีดเสียงยาว | names_order_tests key_ignores_order_and_case | แดง |
| ข4 | names.rs ตารางสองภาษาจดลำดับที่ยืนยันแล้วทุกคู่ที่ต่าง | ไม่มีเทส ฟังก์ชันต้องใช้แอป | ไม่ได้พิสูจน์ |
| ข5 | mod.rs ลบ .nfo.bak กับ .partial ที่เขียนพังกลางทาง | ไม่มีเทส ต้องทำไดรฟ์เต็มจริง | ไม่ได้พิสูจน์ |
| ข6 | mod.rs บันทึกคลังไม่ได้เพราะไดรฟ์เต็มส่ง DISK_FULL | ไม่มีเทส ต้องทำไดรฟ์เต็มจริง | ไม่ได้พิสูจน์ |
| ข7 | merge.rs ปกหลักเข้ารายการแม้ไม่มีชื่อแหล่ง | merge_tests cover_sources_keep_cover_without_source | แดง |
| ข8 | merge.rs จับคู่นักแสดงชื่อสลับลำดับ คันจิต่างไม่จับคู่ | merge_tests merge_actresses_swapped_names_and_kanji_guard | แดง |
| ข9 | fetch_html.rs push_actress ชื่อมีขีดเสียงยาวเป็นอักษรโรมัน | fields_sites_tests macron_name_goes_to_romaji | แดง |
| ข10 | fetch_more.rs libredmm บอกรหัสเดิมจบรอบเดียว · ผลค้นหา XCITY กับ AVE ลอง 5 ลิงก์แรก | fetch_more_tests libre_ask_same_code_retry_stops | แดง (5 ลิงก์ไม่มีเทส) |
| ข11 | site_health.rs ป้ายกันรันซ้อน ปลดเองตอนจบ · คอมเมนต์ติดกันสองบรรทัดแยกให้ถูกที่ | site_health_tests run_guard_blocks_second_run | แดง |
| ข12 | zodiac.ts วันเกิดผิดรูปไม่มีราศี · กรุ๊ปเลือดตัวเต็มความกว้าง | check-zodiac 2 ข้อ | แดง |
| ข13 | actressOrder.ts ค่าตั้งยังไม่โหลดไม่เขียนทับ | check-jav-profile-bulk 1 ข้อ | แดง |
| ข14 | actressPhotos.ts libredmm.com ไม่ใช่ DMM | check-jav-profile-bulk 1 ข้อ | แดง |
| เพิ่ม | merge.rs คอมเมนต์เกินเหนือ queue_of ลบ · actress_profile.rs เกิน 450 บรรทัด แบ่งคำสั่ง Tauri สี่ตัวไป actress_profile_cmd.rs | ทะเบียนคำสั่งใน lib.rs เปลี่ยนที่อยู่ | – |

### ก บั๊กจริง ผู้ใช้เจอได้ (12 ข้อ)

| # | ไฟล์ | อาการ | ตรวจแล้วเห็นอะไรในโค้ด |
|:--:|---|---|---|
| ก1 | names.rs ข้อ 1 | ชื่อที่จดไว้ถูกแล้ว (浅見奈美 เป็น Asami Nami) โดนจดทับเป็น Nami Asami เมื่อเว็บส่งชื่อติดกันแบบชื่อต้นก่อน Namiasami และไม่มีรูปของ DMM | ตัวแบ่งตามชื่อที่จดไว้ (spaced_from_text) คืนลำดับตามตัวอักษรที่เว็บส่ง ได้ Nami Asami แล้วบรรทัดจดตารางเห็นว่าไม่ตรงของเดิมจึงจดทับ · เทสเดิมมีแค่ Asaminami กับ Nami Asami ไม่มี Namiasami |
| ก2 | zodiac.ts ข้อ 1 | ตัวกรองช่วงที่เล่นนับคนที่ประวัติเก่าเขียน --- ว่ายังเล่นอยู่ เขียน 不明 ว่าเลิกเล่นแล้ว · ประวัติที่เขียนปีเดียว 2014年 ขึ้นว่ายังเล่นอยู่ | fmtOld ไม่เจอปีคืนข้อความเดิม ได้ --- ซึ่งลงท้ายด้วยขีด ตัวกรองนับว่ายังเล่น · ปีเดียวเติมขีดท้ายเสมอ · โดนเฉพาะประวัติที่บันทึกก่อนมีช่องช่วงที่เล่นหลายช่วง |
| ก3 | kana.ts ข้อ 1 | นักแสดงชื่อคำเดียว (Minamo Julia) ขึ้นป้ายยังไม่แบ่งชื่อ ทั้งที่ชื่อถูกแล้ว | ตัวอักษรตรงตัวอ่านแล้ว แต่นับคำได้ไม่เท่าสองจึงคืน unsplit ทุกครั้ง |
| ก4 | kana.ts ข้อ 2 | ชื่อในคลังที่ยังเป็นคันจิ กับชื่อโรมันของเว็บที่เป็นขีด --- ถูกนับว่าตรงกัน | ตัดตัวที่ไม่ใช่อักษรโรมันทิ้งแล้วเหลือค่าว่างทั้งคู่ ค่าว่างเท่าค่าว่าง |
| ก5 | actress_profile.rs ข้อ 2 | ชื่ออื่นที่เขียนตัวอ่านแล้วมีป้ายค่ายต่อท้าย 白石芽依（しらいしめい / Shiraishi Mei）(企画) ได้ชื่อโรมันเพี้ยนเป็น Shiraishi Mei）(企画 | ตัวหาวงเล็บดูว่ามี / อยู่หลังวงเล็บเปิดที่ใดก็ได้ ไม่ดูว่าอยู่ก่อนวงเล็บปิดของคู่นั้น · ยังไม่เห็นหน้า minnano-av ที่เขียนแบบนี้จริง |
| ก6 | fetch_html.rs ข้อ 1 | คะแนนจาก JavDB ว่างทุกเรื่อง | ช่องคะแนนของ JavDB มีดาวเป็น span ซ้อนข้างใน ตัวตัดหยุดที่ปิด span ตัวแรก ได้แค่ส่วนดาว ไม่ได้ตัวเลข · ควรยืนยันกับหน้า JavDB จริงหนึ่งเรื่องก่อนแก้ |
| ก7 | fetch_html.rs ข้อ 4 | เรื่องของ MGStage ที่ช่องวันเริ่มขายเขียน ----/--/-- ได้วันออกเป็นขีด ไม่ใช้วันวางแผงที่มีจริง | ช่อง 配信開始日 รับค่าทุกแบบ ช่อง 商品発売日 อ่านเฉพาะตอนวันยังว่าง |
| ก8 | fetch_html.rs ข้อ 2 | รูปที่หน้าเว็บโหลดทีหลัง (มีทั้ง data-src กับ src) ได้รูปผิดตัวตามลำดับที่เว็บเขียน | ตัวหาค่า src ไปเจอคำ src ที่อยู่ใน data-src ก่อน · ถ้าเว็บเขียน src ก่อนได้รูปรอโหลด ถ้าเขียน data-src ก่อนได้รูปจริงโดยบังเอิญ |
| ก9 | merge.rs ข้อ 2 | ดึงจากหน้าต่างเว็บเติมเรื่องที่มีแท็กอยู่แล้ว แท็กใหม่จากเว็บหายหมด | ตัวรวมผลหลายเว็บรวมแท็กไม่ซ้ำแล้ว (ข้อ 584.180) แต่ตัวเติมช่องว่างยังเติมเฉพาะตอนแท็กว่าง |
| ก10 | mod.rs ข้อ 1 | ตั้งค่าแสดงชื่อแบบคุนเรไว้ แล้วแก้ชื่อโรมันนักแสดงเองในหน้าจอ การ์ดยังขึ้นชื่อเก่า | คุนเรคำนวณตอนดึงข้อมูลเท่านั้น บันทึกจากหน้าจอไม่คำนวณใหม่ หน้าจอใช้ช่องคุนเรก่อนถ้ามีค่า |
| ก11 | tagGroups.ts ข้อ 2 | กดซ่อนแท็กเฉพาะเรื่องแล้ว แท็กเดียวกันกลับมาขึ้นในแท็กแนะนำจากชื่อเรื่อง | ตัวแนะนำตัดแท็กที่ซ่อนเฉพาะเรื่องออกจากรายการที่มีแล้ว จึงเห็นว่ายังไม่มี |
| ก12 | site_health.rs ข้อ 2 | เว็บตอบ 429 (ถามถี่เกิน) หรือขึ้น captcha ขึ้นสถานะว่าเว็บล่ม ไม่ใช่เว็บกันเครื่องเรา | ตัวจัดสถานะไม่มีคำพวกนี้ ตกไปกองล่ม |

### ข จริงแต่เล็กหรือเกิดยาก (14 ข้อ)

| # | ไฟล์ | เรื่อง |
|:--:|---|---|
| ข1 | actress_profile_bulk.rs ข้อ 1 | ผลค้นหาหลายคนที่ชื่อมีวรรคกลาง 黒瀬 萌衣 ไม่พาไปหน้าของคนที่ชื่อตรง ต้องเลือกเอง · คนเดียวยังพาไปได้ |
| ข2 | actress_rename.rs ข้อ 1 | ตั้งชื่อหลักตอนรูปกำลังโหลดอยู่ ไฟล์ที่โหลดไม่เสร็จ (.part.) ย้ายตามไปด้วย |
| ข3 | names_order.rs ข้อ 1 | ชื่อในคลังที่มีขีดเสียงยาว Satō ไม่ถูกเรียงตามตารางลำดับ · ตัวดึงตัดขีดเสียงยาวทิ้งอยู่แล้ว จึงแทบไม่เจอ |
| ข4 | names.rs ข้อ 2 | ตารางชื่อสองภาษาค้างลำดับเก่า แต่ทุกเรื่องที่ดึงใหม่เรียงตามตารางลำดับอยู่แล้ว ผู้ใช้ไม่เห็น |
| ข5 | mod.rs ข้อ 2 | เขียนสำเนา .nfo.bak พังกลางทาง (ไดรฟ์เต็ม) ไฟล์ครึ่งไฟล์ค้าง และรอบหน้าไม่เขียนใหม่เพราะเห็นว่ามีแล้ว |
| ข6 | mod.rs ข้อ 4 | คลังหนังผู้ใหญ่บันทึกไม่ได้เพราะไดรฟ์เต็ม ขึ้นข้อความทั่วไป ไม่ขึ้นแถบไดรฟ์เต็มแบบชั้นวางหนัง |
| ข7 | merge.rs ข้อ 1 | ข้อมูลที่ชื่อแหล่งว่าง ปกหลักไม่เข้ารายการปกให้เลือก · ปกติทุกเรื่องมีชื่อแหล่ง |
| ข8 | merge.rs ข้อ 3 | นักแสดงชื่อสลับลำดับระหว่างเว็บ (Rikka Ono กับ Ono Rikka) และเว็บหนึ่งไม่มีคันจิ ไม่ได้รับชื่ออื่นกับรูปจากอีกเว็บ |
| ข9 | fetch_html.rs ข้อ 3 | ชื่อมีขีดเสียงยาวจากตัวอ่านหน้าเว็บไปอยู่ช่องคันจิ ช่องโรมันว่าง |
| ข10 | fetch_more.rs ข้อ 1 | libredmm บอกให้ถามรหัสว่างหรือรหัสเดิม เสียคำขอเปล่าหนึ่งครั้ง (ไม่วนไม่จบ จำกัดไว้ครั้งเดียวแล้ว) · ผลค้นหา XCITY ยาว ลองหน้าละเอียดได้ไม่จำกัด |
| ข11 | site_health.rs ข้อ 1 | กดทดสอบเว็บตอนรอบอัตโนมัติประจำวันกำลังเริ่ม ได้สองรอบซ้อน ถามเว็บซ้ำ · ปุ่มในหน้าตั้งค่ากันกดซ้ำเองแล้ว |
| ข12 | zodiac.ts ข้อ 2 3 | วันเกิด 0000-00-00 ได้ราศีมังกร · กรุ๊ปเลือดตัวเต็มความกว้าง Ａ型 ของประวัติเก่าไม่ถูกตัด (ฝั่ง Rust ตัดให้แล้วสำหรับของใหม่) |
| ข13 | actressOrder.ts ข้อ 2 | ค่าตั้งยังโหลดไม่เสร็จตอนบันทึกประวัติ รูปที่เลือกใช้กับคนที่ชอบทั้งหมดโดนเขียนทับเป็นค่าว่าง · ปกติหน้าต่างเปิดหลังค่าตั้งโหลดแล้ว |
| ข14 | actressPhotos.ts ข้อ 1 | รูปจาก libredmm.com ขึ้นป้ายว่ามาจาก DMM ตอนเอาเมาส์ชี้ |

### ค ไม่ใช่บั๊ก (ข้อเสนอผิด ทำไปแล้ว หรือเป็นแค่จัดโค้ด เพิ่มเทส)

| ไฟล์ | ข้อ | เหตุผล |
|---|---|---|
| actress_profile_bulk.rs | 2 สลับลำดับแทนค่า | ลำดับปัจจุบันถูกแล้ว ถ้าสลับตามที่เสนอ ป้ายชื่อที่มีคำ \_\_ON\_\_ จะโดนแทนค่าแทน |
| actress_profile_bulk.rs | 3 ผูกไฟล์เทส | ผูกไว้แล้วที่ mod.rs ไฟล์เทสมี 4 เทส |
| actress_profile.rs | 1 ใช้ตัวแยกชื่อตัวเดิมกับชื่ออื่น | ทำตามแล้วจะพัง ชื่ออื่นเก็บแบบ ชื่อญี่ปุ่น (ชื่อโรมัน) ไม่มี / ตัวแยกเดิมจะอ่านชื่อโรมันเป็นตัวอ่าน ในโค้ดมีหมายเหตุบอกไว้แล้ว |
| merge_tests.rs | 1 ห้าม expect ในเทส | clippy.toml อนุญาต expect ในเทส (allow-expect-in-tests) |
| fetch_avwiki.rs | 3 เติมคุนเร | ทุกเรื่องที่ดึงผ่าน names::fix ซึ่งเติมคุนเรให้ทุกคนแล้ว |
| fetch_avwiki.rs | 1 2 3 วันที่มี / | รหัสหนังไม่มีวรรค หน้าเว็บจริงเขียนวันที่ด้วย - (เทสหน้า 200GANA-2814) · เป็นกันไว้ก่อน |
| tags.rs | 1 ซ่อนคำดิบ | หน้าจอจดชื่อกลุ่มตอนกดซ่อน (JavTagChips.tsx) ฝั่ง Rust เทียบชื่อกลุ่มถูกแล้ว |
| tags.rs tagGroups.ts | ตัวอักษรเต็มความกว้าง ３Ｐ | ชุดแท็กตั้งต้นไม่มีคำแบบนี้สักคำ ยังไม่เห็นเว็บไหนส่งมา · เป็นกันไว้ก่อน |
| fetch_more.rs | XCITY ข้อ break | หน้าที่ได้ตรงรหัสแล้ว ลิงก์ถัดไปเป็นเรื่องอื่น หยุดถูกแล้ว |
| mod.rs | 1 เวลาแก้ไขล่าสุด | เวลานี้ใช้เรียงหน้าดึงล่าสุด ถ้าขยับทุกครั้งที่แก้มือ ลำดับหน้านั้นจะเปลี่ยน ต้องให้พี่กันเลือกว่าอยากได้แบบไหน |
| actressMain.ts | ทุกข้อ | ผู้เรียกส่งชื่อครบเสมอ ชื่อหลักว่างไม่เกิด รายการว่างไม่เกิด ส่วนที่เหลือเป็นจัดโค้ด |
| profileFetch.ts | 1 2 | ชื่อว่างไม่เกิดจากผู้เรียก · ปุ่มหยุดรอได้ถึงราว 11 วินาทีเป็นเรื่องเพิ่มความสามารถ ไม่ใช่บั๊ก |
| ทุกไฟล์ Rust | ทำงานเบื้องหลัง spawn_blocking | คำสั่งที่ไม่ใช่ async ของ Tauri รันบนเธรดหลักจริง แต่ไฟล์ที่เขียนเล็ก หน้าจอไม่ค้างให้เห็น · เป็นการปรับโครง ไม่ใช่บั๊ก |
| หลายไฟล์ | จัดรูปแบบ readonly เปลี่ยนชื่อตัวแปร ลดการจองหน่วยความจำ แคชชุดแท็ก คอมเมนต์ผิดที่ | จัดโค้ด ไม่มีผลกับผู้ใช้ · คอมเมนต์ผิดที่มีจริงสองจุด site_health.rs บรรทัด 118 กับ merge.rs บรรทัด 155 |
| หลายไฟล์ | เพิ่มเทส | ไม่ใช่บั๊ก ควรเขียนพร้อมตอนแก้ข้อในกอง ก |

## ข้อความเต็มของ Gemini

ไฟล์ `src-tauri/src/app/javmeta/actress_profile_bulk.rs` โครงสร้างสะอาดและปลอดภัยมากแล้ว ฝากเก็บขอบอีก 3 จุดหน่อยค่ะ:

1. **ปรับ `clean()` ใน `STEP_JS` ให้ตัดช่องว่าง/ตัวคั่นทั้งฝั่งเว็บและ `want`:**
   - ใน `clean(s)`: เพิ่ม `.replace(/[\s\u3000・]+/g, '')` และเทียบ `clean(c.name) === clean(want)` เพื่อให้ชื่อที่มีเว้นวรรคบนหน้าค้นหา (เช่น `黒瀬 萌衣` กับ `黒瀬萌衣`) จับคู่ `hop` อัตโนมัติได้

2. **สลับลำดับ `.replace()` ใน `scan_fx_js()`:**
   - แทนค่า `__LABEL__` ก่อน `__ON__` เพื่อไม่ให้ข้อความใน `label` ถูกแทนที่ซ้ำ

3. **เพิ่ม Unit Tests (`actress_profile_bulk_tests.rs`):**
   - ผูก `#[cfg(test)] #[path = "actress_profile_bulk_tests.rs"] mod tests;`
   - เทส `step_of()` ครบทั้ง 4 สถานะ (`profile`, `hop`, `many`, `none`) และเคส URL ไม่ใช่ `minnano-av.com` (ต้องคืน `Err`)
   - เทส `step_js()` กับชื่อที่มีเครื่องหมายคำพูด `"` และ `scan_fx_js(true, "...")` / `scan_fx_js(false, "")`
   - รัน `just check` ให้ผ่าน 0 warning เหมือนเดิมนะ

ในไฟล์ `src-tauri/src/app/javmeta/actress_profile_bulk_tests.rs` ฝากเติมเพิ่มอีก 2 จุดพร้อมตอนแก้ `actress_profile_bulk.rs` ค่ะ:

1. **เพิ่มเทสสถานะ `"profile"`:**
   - ส่ง JSON ที่มี `html` โครงหน้าประวัติ (`生年月日` / `サイズ` / `<h2>...</h2>`) และ `url` เข้า `step_of(..., "2026-12-15")` → ต้องได้ `Ok(s)` ที่ `s.kind == "profile"`, `s.profile.is_some()`, `s.url` ตรง, และ `at` เป็น `"2026-12-15"`

2. **เติมรายละเอียดใน `search_page_kinds`:**
   - ตรวจ `candidates[0].name` และ `url` ในเคส `many` ด้วย
   - เพิ่มเคส `hop: true` กับ `cands: []` → ต้องได้ `s.kind == "hop"`

3. **Verification:**
   - รัน `just check` ให้ผ่าน 0 warning เหมือนเดิมนะ

ไฟล์ `src-tauri/src/app/javmeta/actress_rename.rs` โครงสร้างสะอาดและปลอดภัยมากแล้ว ฝากเก็บขอบอีก 3 จุดหน่อยค่ะ:

1. **ข้ามไฟล์โหลดค้าง (`.part.`) ใน `move_photos_in()`:**
   - กรอง `!path.file_name().is_some_and(|n| n.to_string_lossy().contains(".part."))` เหมือนใน `actress_photos.rs` เพื่อไม่ให้ย้ายไฟล์ที่โหลดไม่เสร็จตามไปด้วย

2. **คืนค่าทันทีถ้า `old == new` ใน `jav_actress_set_main()`:**
   - หลัง `trim()` แล้ว ถ้า `old == new` ให้ `return Ok(vec![]);` ทันที ไม่ต้องเปิดเขียน `actress_profiles.json` และไม่ต้องลง `actlog` เก้อ

3. **เปลี่ยน `jav_actress_set_main` เป็น `async fn` + `spawn_blocking`:**
   - ย้ายงานไฟล์ I/O (`jsonfile::update` + `move_photos_in`) ไปรันบน `tauri::async_runtime::spawn_blocking` เพื่อไม่ให้บล็อก Main thread

4. **Unit Tests (`actress_rename_tests.rs`) & Verification:**
   - เพิ่มเทสต์ใน `move_photos_in()` ยืนยันว่าไฟล์ที่มี `.part.` ไม่ถูกย้าย
   - รัน `just check` ให้ผ่าน 0 warning เหมือนเดิมนะ

ใน `src-tauri/src/app/javmeta/actress_rename_tests.rs` ฝากเติมเพิ่มอีก 2 จุดพร้อมตอนแก้ `actress_rename.rs` ค่ะ:
- ใน `photos_move_only_this_person`: เพิ่มไฟล์ `"shino--web-3.part.tmp"` และยืนยันว่า `move_photos_in` ไม่ย้ายไฟล์นี้ตามไป
- เช็กคู่ path ใน `moved[0]` ว่าปลายทางลงท้ายด้วย `aoi.jpg` จริง
- รัน `just check` ให้ผ่าน 0 warning เหมือนเดิมนะ

ไฟล์ `src-tauri/src/app/javmeta/names_order.rs` โครงสร้างและการกันชื่อสลับคนละคนทำได้ดีมากแล้ว ฝากเก็บขอบอีก 3 จุดหน่อยค่ะ:

1. **ยุบขีดเสียงยาวใน `order_key()` และเทียบลำดับคำให้แม่นขึ้นใน `ordered()`:**
   - ใน `order_key(name)`: ผ่าน `super::names_split::fold_macrons(name)` ก่อน `.split_whitespace()` และ `.to_lowercase()` ให้ตรงกับ `names_split.rs`
   - ใน `ordered()`: เช็กด้วย `order_key(n) == order_key(&o.roman)` (หรือเทียบคำต่อคำหลัง `fold_macrons`) ก่อนตัดสินว่าต้องกลับลำดับ เพื่อไม่ให้เคสตัวพิมพ์ต่างกันหรือมีขีดเสียงยาวแบบเดียวกันโดนคืน `Some` และนับเป็น `changed = true` โดยไม่จำเป็น

2. **เปลี่ยน `jav_actress_set_order` เป็น `async fn` + `spawn_blocking`:**
   - ย้ายงานเขียนตาราง `jav_actress_order.json` และ `store.edit_all(...)` ไปบน `tauri::async_runtime::spawn_blocking` เพื่อไม่ให้บล็อก Main thread ของ Tauri

3. **เก็บงานเล็กๆ + Unit Tests (`names_order_tests.rs`):**
   - ใช้ `r.split_whitespace().count() != 2` ใน `jav_actress_set_order()`
   - เพิ่มเทสต์ใน `names_order_tests.rs` ยืนยันว่าชื่อที่ลำดับคำตรงอยู่แล้ว (แม้ต่างตัวพิมพ์หรือมีขีดเสียงยาว) ไม่คืน `Some` และไม่ทำให้ `apply()` คืน `true` เก้อ
   - รัน `just check` ให้ผ่าน 0 warning เหมือนเดิมนะ

ใน `src-tauri/src/app/javmeta/names_order_tests.rs` ฝากเติมเพิ่มอีก 2 จุดพร้อมตอนแก้ `names_order.rs` ค่ะ:
- ใน `key_ignores_order_and_case`: เพิ่มเคสเทียบชื่อที่มีขีดเสียงยาว (เช่น `Satō Shiori` กับ `Sato Shiori` หรือ `Nānase Alice` กับ `Nanase Alice`) ว่าได้ `order_key` เดียวกัน
- ใน `ordered_only_swaps_known_names`: เพิ่มเคสชื่อที่ลำดับถูกอยู่แล้วแต่ต่างตัวพิมพ์หรือมีขีดเสียงยาว (เช่น `"nanase alice"`, `"Nānase Alice"`) ต้องคืน `None` ไม่นับว่าต้องกลับลำดับ
- รัน `just check` ให้ผ่าน 0 warning เหมือนเดิมนะ

ไฟล์ `src-tauri/src/app/javmeta/fetch_avwiki.rs` โครงสร้างสะอาดและปลอดภัยมากแล้ว ฝากเก็บขอบอีก 4 จุดหน่อยค่ะ:

1. **เข้ารหัส `avwiki_url()` กันช่องว่างในรหัสหนัง:**
   - แปลง `code.trim().to_ascii_lowercase()` แล้วผ่าน `super::fetch::url_part(...)` ก่อนต่อเข้า `https://av-wiki.net/{}/`

2. **เทียบความตรงของรหัสใน `parse_avwiki()` ด้วย `same_code`:**
   - เปลี่ยนจาก `c == &want` เป็น `crate::media::javcode::same_code(c, &want)` เพื่อรองรับรูปแบบรหัสที่ต่างกันเล็กน้อยโดยไม่พลาดเรื่องคนละเรื่อง

3. **เติม `kunrei` ใน `actresses()` และรองรับ `/` ใน `配信開始日`:**
   - ใน `actresses()`: ตั้งค่า `kunrei: super::names_split::kunrei(&romaji)` ให้ด้วย
   - ใน `parse_avwiki()` ตรง `配信開始日`: ทำ `.replace('/', "-")` ก่อนตรวจความยาว 10 ตัวอักษร

4. **Unit Tests & Verification:**
   - เพิ่มเทสต์ `parse_avwiki` (ตรวจ `title_orig` ตัด `に出てるAV女優は誰？`, ดึง `actresses` จาก `/av-actress/taki-yuina/` เป็น `Taki Yuina`, และดักรหัสไม่ตรง)
   - รัน `just check` ให้ผ่าน 0 warning เหมือนเดิมนะ

ใน `src-tauri/src/app/javmeta/fetch_avwiki_tests.rs` ฝากเติมเพิ่มอีก 3 จุดพร้อมตอนแก้ `fetch_avwiki.rs` ค่ะ:
- ใน `real_page_200gana_2814`: เพิ่มตรวจว่า `title_orig` ไม่มี `名前は？` ค้างอยู่ และตรงกับชื่อเรื่องที่คาดหวังหลังตัดคำถามออก
- เพิ่มเทสเคสนักแสดงหลายคนใน `<dd>` ของ `AV女優名` (รวมถึงเคสลิงก์ซ้ำต้องไม่คืนคนซ้ำ)
- เพิ่มเทสเคส `<dl class="dltable">` มีรหัสตรงแต่ไม่มีทั้งชื่อเรื่องและนักแสดง ต้องคืน `Err`
- รัน `just check` ให้ผ่าน 0 warning เหมือนเดิมนะ

ไฟล์ `src-tauri/src/app/javmeta/actress_profile.rs` โครงสร้างละเอียดและปลอดภัยมากแล้ว ฝากเก็บขอบอีก 3 จุดหน่อยค่ะ:

1. **ปรับ `same_person()` ให้ใช้ `split_name()` แยกชื่อและวงเล็บใน `p.aliases`:**
   - แทนที่จะใช้ `a.rsplit_once(" (")` แยกเอง ให้เรียก `split_name(a)` เพื่อให้แยกส่วนหลักกับส่วนในวงเล็บสอดคล้องกับ `parse_profile()` 100%

2. **กันวงเล็บปิด/เปิดเกินใน `split_name()`:**
   - ตรวจให้ชัวร์ว่า `/` ที่หาเจออยู่ภายในคู่เปิด-ปิดวงเล็บนั้นจริง (ก่อนถึง `）` หรือ `)` ตัวแรกหลังตำแหน่งเปิด) เพื่อไม่ให้จับวงเล็บผิดคู่กรณีมีหลายวงเล็บในบรรทัดเดียว

3. **เปลี่ยน `jav_actress_profile_save` เป็น `async fn` + `spawn_blocking` & Verification:**
   - ย้าย `jsonfile::update` ไปรันบน `tauri::async_runtime::spawn_blocking` เพื่อไม่ให้บล็อก Main thread
   - รัน `just check` ให้ผ่าน 0 warning เหมือนเดิมนะ

ใน `src-tauri/src/app/javmeta/actress_profile_tests.rs` ฝากเติมเพิ่มอีก 2 จุดพร้อมตอนแก้ `actress_profile.rs` ค่ะ:
- ใน `parses_real_profile_layout`: เพิ่ม assert ตรวจ `p.zodiac == "かに座"`, `p.periods == vec!["2014-"]`, และ `p.debut_date == "2014-06-13"`
- ใน `alias_reading_from_last_bracket_with_slash`: เพิ่มเคสชื่อที่มีวงเล็บตัวอ่านแล้วตามด้วยป้ายค่ายต่อท้าย (เช่น `白石芽依（しらいしめい / Shiraishi Mei）(企画)`)
- รัน `just check` ให้ผ่าน 0 warning เหมือนเดิมนะ

ไฟล์ `src-tauri/src/app/javmeta/names.rs` ที่แก้ใหม่เกือบสมบูรณ์แล้ว ฝากปิดขอบอีก 2 จุดเล็กๆ ค่ะ:

1. **กันชื่อติดกันแบบ "ชื่อต้นก่อน" ใน fallback `spaced_from_text()` ของ `fix_actresses()`:**
   - หลังได้ `s` จาก `names_split::spaced_from_text(&a.romaji, k)` ให้ส่งผ่าน `let s = super::names_split::family_first(&s, &a.thumb, reference).unwrap_or(s);` ด้วย เพื่อให้เคส `table` มี `"Asami Nami"` แล้วเว็บส่ง `"Namiasami"` กลับลำดับเป็น `"Asami Nami"` ไม่เผลอเขียน `"Nami Asami"` ทับตาราง

2. **ให้ `names_order::apply` รอบสองใน `fix()` ซ่อมคู่ชื่อเก่าใน `table` ด้วย:**
   - ในบล็อก `if super::names_order::apply(&mut m.actresses, &order)` แทนที่จะทำแค่ `added.get_mut(...)` ให้เช็กว่า:
     `let k = a.kanji.trim(); if !k.is_empty() && is_latin(&a.romaji) && table.get(k).map(String::as_str) != Some(a.romaji.as_str()) { added.insert(k.to_string(), a.romaji.clone()); }`
   - เพื่อให้ไฟล์ `jav_actress_names.json` อัปเดตเป็นลำดับที่ถูกต้องตาม `names_order` ไปด้วยแม้คู่ชื่อนั้นไม่ได้อยู่ใน `added` จาก `fix_actresses`

3. **Unit Tests & Verification:**
   - เพิ่มเทสต์ใน `names_tests.rs` เคส `table` มี `"浅見奈美" -> "Asami Nami"` แล้วเรื่องใหม่ส่ง `romaji: "Namiasami"` (ไม่มี thumb) → ต้องได้ `"Asami Nami"` และ `added` ว่าง
   - รัน `just check` ให้ผ่าน 0 warning เหมือนเดิมนะ

ใน `src-tauri/src/app/javmeta/names_tests.rs` ฝากเติมเพิ่มอีก 2 จุดพร้อมตอนแก้ `names.rs` ค่ะ:
- ใน `known_good_name_is_not_overwritten`: เพิ่ม `"Namiasami"` เข้าไปในอาเรย์ `["Asaminami", "Nami Asami", "Namiasami"]` และเพิ่มเช็ก `assert_eq!(list[0].name, "Asami Nami")` ด้วย
- ใน `split_from_title_fixes_actress_list`: เพิ่มนักแสดงอีกเคสที่ `name: "浅海なみ", romaji: "Asaminami"` ยืนยันว่าหลังแบ่งแล้ว `romaji` เป็น `"Asami Nami"` แต่ `name` ยังเป็น `"浅海なみ"` ไม่โดนทับ
- รัน `just check` ให้ผ่าน 0 warning เหมือนเดิมนะ

ไฟล์ `src-tauri/src/app/javmeta/mod.rs` โครงสร้าง data-integrity และ rollback แน่นมากแล้ว ฝากเก็บขอบอีก 4 จุดหน่อยค่ะ:

1. **คำนวณ `kunrei` ใหม่ใน `JavMetaStore::upsert()` และรีเฟรช `updated_at` ใน `jav_meta_save()`:**
   - ใน `upsert()`: วนอัปเดต `a.kunrei = names_split::kunrei(&a.romaji);` ให้ทุก `Actress` เพื่อไม่ให้ `kunrei` ค้างค่าเก่าหรือว่างเวลาผู้ใช้แก้ชื่อเองหรือนำเข้าจาก `.nfo`
   - ใน `jav_meta_save()`: สั่ง `meta.updated_at.clear();` ก่อนเรียก `store.upsert(meta)` เพื่อให้เวลาแก้ไขล่าสุดอัปเดตทุกครั้งที่ผู้ใช้กดบันทึกจากหน้าจอ

2. **เก็บกวาด `.bak` และ `.partial` หาก `fs::write` พังกลางทางใน `jav_nfo_export()`:**
   - ถ้า `fs::write(&bak, &old)` คืน `Err` ให้ `let _ = fs::remove_file(&bak);` ก่อนคืน error เพื่อไม่ให้เหลือ `.nfo.bak` ที่เขียนค้างครึ่งไฟล์
   - ถ้า `fs::write(&part, xml.as_bytes())` คืน `Err` ให้ `let _ = fs::remove_file(&part);` ก่อนคืน error เช่นกัน

3. **เปลี่ยน `jav_nfo_import` และ `jav_nfo_export` เป็น `async fn` + `spawn_blocking`:**
   - ย้ายงานอ่าน/เขียนไฟล์ `.nfo` ข้างหนังไปรันบน `tauri::async_runtime::spawn_blocking` เพื่อไม่ให้บล็อก Main thread เวลาไฟล์หนังอยู่บน External HDD หรือ NAS

4. **แจ้งไดรฟ์เต็มใน `JavMetaStore::save()` + Verification:**
   - ใน `save()` ถ้า `crate::app::drives::is_disk_full(&e)` เป็นจริง ให้คืน `format!("DISK_FULL:{}", crate::app::outfile::drive_letter(&self.path))` ให้ตรงกับ `store.rs`
   - เพิ่มเทสใน `tests.rs` ยืนยันว่า `upsert()` อัปเดต `kunrei` ตาม `romaji` ที่เปลี่ยนใหม่
   - รัน `just check` ให้ผ่าน 0 warning เหมือนเดิมนะ

ไฟล์ `src-tauri/src/app/javmeta/merge.rs` โครงสร้างสะอาดและปลอดภัยมากแล้ว ฝากเก็บขอบอีก 4 จุดหน่อยค่ะ:

1. **กันปกหลักหายใน `cover_sources()` เมื่อ `m.source` ว่าง:**
   - ถ้า `m.source.trim().is_empty()` ให้เรียก `add("", &m.cover_url)` แทนที่จะโดน `.filter(|s| !s.is_empty())` ข้ามไปจนปกหาย

2. **รวม `tags` แบบไม่ซ้ำใน `fill_empty()` ให้เหมือน `merge()` (BUGS ข้อ 584.180):**
   - ใน `fill_empty()`: นอกจากเติมช่องว่างแล้ว ให้วน `web.tags` เติมเข้า `out.tags` โดยกันซ้ำด้วย `super::tags::norm(tag)` ด้วย เพื่อไม่ให้แท็กจากหน้าต่างเว็บโดนทิ้งเมื่อ `old.tags` ไม่ว่าง

3. **ปรับตัวจับคู่ `same` ใน `merge_actresses()` ให้รองรับชื่อสลับลำดับและขีดเสียงยาว:**
   - ถ้าทั้งคู่มี `kanji` ไม่ว่างและ `a.kanji.trim() != w.kanji.trim()` ให้คืน `false` ทันที (กันคนละคนชื่อสลับกัน)
   - การเทียบชื่อโรมันให้ยุบขีดเสียงยาว (`fold_macrons`) และยอมรับชื่อ 2 คำที่สลับลำดับกัน (เช่น `Rikka Ono` กับ `Ono Rikka`) เพื่อให้เติม `kanji`/`aliases`/`thumb` ข้ามเว็บได้ครบขึ้น

4. **เก็บงานเล็กๆ + Unit Tests (`merge_tests.rs`) & Verification:**
   - ใน `merge()` ตรงรวม `out.source` ให้ `.split(" + ")` เหมือนใน `fill_empty()`
   - ลบคอมเมนต์บรรทัดเกินเหนือ `fn queue_of`
   - เพิ่มเทสใน `merge_tests.rs`: `cover_sources` เมื่อ `source` ว่างไม่ทำปกหาย, `fill_empty` รวมแท็กจากทั้งสองฝั่งไม่ซ้ำ, และ `merge_actresses` จับคู่ `"Rikka Ono"` กับ `"Ono Rikka"` (แต่ไม่จับคู่เมื่อคันจิต่างกัน)
   - รัน `just check` ให้ผ่าน 0 warning เหมือนเดิมนะ

ใน `src-tauri/src/app/javmeta/merge_tests.rs` ฝากแก้จุดที่หลุดและเติมเทสให้ตรงกับ `merge.rs` ค่ะ:

1. **ล้าง `.expect()` ที่หลุดมา 2 จุด:**
   - ใน `titles_merge_per_language_and_source_dedupes`: เปลี่ยน `.expect("รวมได้")` ทั้ง 2 บรรทัดเป็น `let Some(m) = ... else { panic!("รวมได้"); };` ให้ตรงกฎห้ามใช้ `unwrap`/`expect`

2. **อัปเดต `fill_empty_keeps_old_values` ให้ตรงกับการรวมแท็กใน `fill_empty()`:**
   - ปรับ `assert_eq!(m.tags, vec!["a".to_string(), "b".to_string()]);` (และลองเพิ่มเคสแท็กซ้ำต่างตัวพิมพ์อย่าง `"A"` เพื่อยืนยันว่าไม่ซ้ำด้วย)

3. **แก้ชื่อตัวแปรชวนงง + เติมเคสที่ยังขาด:**
   - ใน `keeps_fetching_while_core_fields_are_missing_or_chosen_site_untried`: เปลี่ยนชื่อตัวแปร `tried` / `tried2` เป็น `remaining` / `remaining2` ให้ตรงกับความหมายจริง
   - เพิ่มเทสยืนยันว่า `merge_actresses` ไม่เพิ่มชื่อซ้ำกับชื่อตัวเองลงใน `aliases`, จับคู่ชื่อสลับลำดับ (`Rikka Ono` vs `Ono Rikka`) ได้แต่ไม่จับคู่เมื่อคันจิต่างกัน, และ `cover_sources` ไม่ทำปกหายเมื่อ `source` ว่าง
   - รัน `just check` ให้ผ่าน 0 warning เหมือนเดิมนะ

ตรวจ `src-tauri/src/app/javmeta/fetch_html.rs` เจอ 4 บั๊กจริง ฝากแก้พร้อมเพิ่มเทสหน่อยค่ะ:

1. **แก้ `parse_javdb_detail()` ไม่ให้ `<span>` ซ้อนใน `<span class="value">` ตัดข้อมูลขาด (ช่อง Rating / ID):**
   - แทนที่จะใช้ `between(block, "<span class=\"value\">", "</span>")` ที่หยุดตรง `</span>` ตัวแรก ให้หาตำแหน่ง `<span class="value">` แล้วตัดถึง `rfind("</span>")` (หรือ `</div>`) ใน `block` เพื่อไม่ให้ `<span class="score-stars">...</span>` ตัดเลขคะแนนทิ้ง
   - ตรง `cover_url` ของ JavDB ให้กรอง `.filter(|u| u.starts_with("http"))` เหมือน MGStage กันหลุดไปหยิบ `data:image/...`

2. **แก้ `attr_value()` ไม่ให้ `data-src=` ชน `src=`:**
   - เปลี่ยนจาก `tag_html.find(&needle)` เป็นวน `match_indices(&needle)` โดยเช็กว่า `i == 0` หรืออักขระก่อน `i` เป็น whitespace เท่านั้น เพื่อไม่ให้ `data-src=""` มาบัง `src="https://..."`

3. **แก้ `push_actress()` รองรับชื่อมีขีดเสียงยาว (เหมือน BUGS ข้อ 524):**
   - เปลี่ยน `let is_ascii = name.is_ascii();` เป็น `let is_latin = super::names_split::fold_macrons(&name).is_ascii();` เพื่อไม่ให้ชื่ออย่าง `"Satō Shiori"` โดนโยนไปอยู่ช่อง `kanji`

4. **กรองค่าขยะ `"N/A"` / `"---"` / `"----/--/--"` ใน JavDB และ MGStage:**
   - ตัดค่าขยะที่ไม่มีข้อมูลจริง (`N/A`, `-`, `--`, `---`, `----`, `未定`) ก่อนใส่ลง `director`, `studio`, `label`, `series`, `actresses`
   - ช่อง `release_date` ของทั้ง JavDB และ MGStage ให้รับเฉพาะค่าที่เป็นรูป `YYYY-MM-DD` จริง (ขึ้นต้นด้วยตัวเลข 4 หลัก) เพื่อให้ MGStage ตกไปอ่าน `商品発売日` ได้หาก `配信開始日` เป็น `----/--/--`

5. **Unit Tests & Verification:**
   - เพิ่มเทสจำลอง `<span class="value"><span class="score-stars"></span> 4.37, by 120 users</span>` ใน JavDB ต้องได้ `rating` ไม่ว่าง
   - เพิ่มเทส `attr_value` ที่มี `data-src="" src="https://x/a.jpg"` ต้องได้ `"https://x/a.jpg"`
   - เพิ่มเทส `push_actress("Satō Shiori")` ต้องเข้า `romaji` ไม่ใช่ `kanji` และเทสกรอง `"N/A"` / `"---"` / `"----/--/--"`
   - รัน `just check` ให้ผ่าน 0 warning เหมือนเดิมนะ

ตรวจ `src-tauri/src/app/javmeta/fetch_more.rs` ทั้งบั๊กและสไตล์การเขียน ฝากปรับตามนี้ค่ะ:

1. **แก้บั๊กและเคสขอบ:**
   - ใน `hires_cover()` ฝั่ง `XCITY`: เอา `break;` หลัง `if wide(&img)` ออก เพื่อให้ลองลิงก์รายละเอียดถัดไปได้ถ้าลิงก์แรกปกไม่กว้าง (ให้เหมือนฝั่ง `av-channel` ข้อ 529)
   - ใน `libre_ask()`: ดัก `Libre::Retry(c)` ให้ข้ามหาก `c.trim().is_empty() || c.eq_ignore_ascii_case(&ask)` แทนที่จะยิง URL โล่งหรือยิงรหัสเดิมซ้ำ
   - ใส่ `.into_iter().take(5)` ครอบ `ave_detail_links(&list)` และ `xcity_detail_links(&list)` กันยิงหลายสิบหน้าเมื่อผลค้นหาเยอะ

2. **ปรับโครงสร้างและสไตล์ Rust:**
   - ใช้ `code.as_bytes()` ใน `date_code()` และ `tokyohot_code()` แทน `chars().collect::<Vec<char>>()` และ `to_ascii_lowercase()` (ลดการจอง Heap โดยไม่จำเป็น)
   - ใน `hires_cover()`: เปลี่ยนลูป `av-channel` จาก `.filter(|_| !off("av-channel"))` เป็น `if !off("av-channel") { for kw in avch_keywords(...) { ... } }` ให้เหมือน `XCITY` และใช้ `eq_ignore_ascii_case` ใน `off`
   - อัปเดตคอมเมนต์หัวไฟล์ให้ตรงกับโมดูลทั้งหมดที่เชื่อมอยู่จริง (รวม `fetch_extra`, `fetch_hires`, `fetch_avwiki`) และจัดรูปแบบบรรทัดที่ยาวเกิน 100 ตัวอักษรให้เรียบร้อย (`cargo fmt`)
   - *(ถ้าสะดวก)* เปลี่ยนการจับคู่ใน `first_sources` / `late_sources` ให้ใช้ `enum` ภายในแทน `&'static str` + `_ => continue` เพื่อให้คอมไพเลอร์ตรวจความครบถ้วนตอน build

3. **Unit Tests & Verification:**
   - เพิ่มเทสใน `fetch_more_tests.rs`: `libre_ask` เจอ `Retry("")` หรือ `Retry` รหัสเดิมต้องไม่ยิงซ้ำ
   - รัน `just check` ให้ผ่าน 0 warning เหมือนเดิมนะ

ใน `src-tauri/src/app/javmeta/fetch_more_tests.rs` ฝากแก้บั๊กในตัวเทสและปรับการเขียนตามนี้ค่ะ:

1. **แก้ assertion หลวมใน `libre_ask_retries_new_code_after_pending()`:**
   - เลิกใช้ `r.is_ok() || r.as_ref().is_err_and(|e| !e.contains("ถามเกิน"))` (เพราะถ้า JSON จำลองพังตั้งแต่รอบแรกเทสจะหลุดผ่านเขียว) ให้ปรับ JSON จำลอง `found` ให้ผ่าน `parse_libredmm` + `checked_code` จริง แล้วตรวจ `assert!(r.is_ok(), ...)` ตรงๆ
   - คืนค่า `asked: Vec<String>` และจำนวนครั้งที่เรียก `wait` ออกมาจาก `script(...)` เพื่อ `assert_eq!` ยืนยันลำดับรหัสที่ยิงจริง (`["ABC-001", "ABC-001", "ABC-001", "ABC-001~2"]`) และจำนวนรอบที่รอ (`2`, `2`, `0`)
   - เพิ่มเคส `fetch` คืน `Err` ต้องจบใน 1 รอบ และเคส `Retry("")` / `Retry("ABC-001")` (รหัสซ้ำ) ต้องไม่ยิงซ้ำ

2. **เก็บงานสไตล์และเคสขอบ:**
   - ลบ `use super::libre_ask;` ที่ซ้ำกับ `use super::*;`
   - เพิ่มตรวจ `first_sources(...)` ใน `first_sites_by_code_kind` ให้คู่กับ `late_sources(...)`
   - เพิ่มเคส `kind` ที่ไม่รู้จัก (`"other"`, `""`) ต้องได้ลิสต์ว่าง และจัดกลุ่มบรรทัด `"mgs"` ให้อยู่ติดกัน
   - จัดรูปแบบด้วย `cargo fmt` และรัน `just check` ให้ผ่าน 0 warning เหมือนเดิมนะ

ตรวจ `src-tauri/src/app/javmeta/site_health.rs` ทั้งบั๊กและสไตล์การเขียน ฝากปรับตามนี้ค่ะ:

1. **กันรันซ้ำใน `jav_site_health_run()`:**
   - เพิ่ม `static RUNNING: AtomicBool = AtomicBool::new(false);` พร้อม RAII drop guard (ให้ reset เป็น `false` อัตโนมัติแม้ return `Err` ตอนปิดการออกเน็ต) ถ้ารันซ้อนให้คืน `Err("กำลังทดสอบเว็บอยู่แล้ว".into())`

2. **ขยาย `classify()` ให้จับอาการโดนบล็อกครบขึ้น:**
   - เพิ่ม `e.contains("429") || e.contains("captcha") || err.contains("ภูมิภาค") || e.contains("region")` เข้ากลุ่ม `"blocked"`

3. **ย้าย `jsonfile::update` ใน `jav_site_health_run()` เข้า `spawn_blocking`:**
   - ไม่เรียก blocking disk I/O ตรงๆ บน async worker ของ Tokio

4. **เก็บงานสไตล์และความสะอาดของโค้ด:**
   - แยกคอมเมนต์ `/// ผลย้อนหลังทั้งหมด` บน `run_day()` ย้ายไปแปะบน `jav_site_health_get` ให้ถูกที่
   - ลบ `SAMPLES.to_vec()` ใช้ `SAMPLES.iter().enumerate()` และ `SAMPLES.len()` ตรงๆ และย้าย `today` เข้า closure โดยไม่ต้อง `today.clone()`
   - จัดรูปแบบด้วย `cargo fmt`, เพิ่มเทส `classify` เคส `429`/`captcha`/`ภูมิภาค` ใน `site_health_tests.rs`, แล้วรัน `just check` ให้ผ่าน 0 warning นะ

ใน `src-tauri/src/app/javmeta/site_health_tests.rs` ฝากปรับจุดอ่อนของเทสและเติมเคสขอบพร้อมตอนแก้ `site_health.rs` ค่ะ:

1. **อุดช่องโหว่ใน `field_count_counts_core_fields()`:**
   - เพิ่มเคสช่องมีแต่ช่องว่าง (`"   "`) ต้องได้ `0`
   - เพิ่มเคสมีทั้ง `title_orig` และ `title_en` พร้อมกัน ต้องนับชื่อเรื่องเป็น `1` ไม่ใช่ `2`
   - เติม `actresses` และ `release_date` ให้ครบ 5 ช่องแล้วตรวจว่าได้ `5`

2. **ล็อกชื่อเว็บใน `samples_have_codes_and_unique_sites()` ให้ตรงกับ `merge::SITES`:**
   - เช็ก `assert!(super::super::merge::SITES.contains(&s), "{s} ไม่อยู่ใน merge::SITES");` และเช็ก `!c.trim().is_empty()` ด้วย

3. **เติมเคสที่ขาดใน `classify_real_error_texts()` และ `keep_only_31_recent_days()`:**
   - `classify`: เติมเคส `"ไม่ได้ใส่กุญแจ"` (`skip`), `"ส่งเรื่องอื่นมา"` (`notfound`), `"Just a moment"` / `429` / `captcha` / `ภูมิภาค` (`blocked`), และข้อความอื่น/ว่าง (`down`)
   - `keep_recent`: เพิ่มเคสที่มี 31 วันพอดีต้องไม่ตัดทิ้ง และตรวจ `keys().next_back()` ว่าวันล่าสุดยังอยู่ครบ

4. **เสริม `run_day_is_local_day()`:**
   - ตรวจรูปแบบ `YYYY-MM-DD` (ความยาว 10, มี `-` ที่ตำแหน่ง 4 และ 7, ที่เหลือเป็นตัวเลข) เพื่อไม่ให้เทสเป็นแค่การเทียบฟังก์ชันเดียวกันกับตัวเอง
   - รัน `just check` ให้ผ่าน 0 warning เหมือนเดิมนะ

ตรวจ `src-tauri/src/app/javmeta/tags.rs` ทั้งบั๊กและสไตล์การเขียน ฝากปรับตามนี้ค่ะ:

1. **แก้บั๊ก `hidden_for` ซ่อนแท็กไม่อยู่เมื่อเก็บคำดิบ (ใน `canon()`):**
   - ตอนสร้าง `off` ให้เก็บทั้ง `norm(x)` และชื่อกลุ่มที่ map ผ่าน `idx` (หรือเช็กทั้ง `off.contains(&k) || off.contains(&nk)`) เพื่อให้ซ่อนได้จริงไม่ว่า `hidden_for` จะเก็บชื่อกลุ่มหรือคำพ้องดิบจากเว็บ

2. **รองรับ Full-width ASCII ใน `norm()` (ให้ตรงกันทั้ง Rust และ TS):**
   - ยุบอักขระเต็มความกว้าง `\u{FF01}..=\u{FF5E}` เป็น ASCII ปกติก่อน `.to_lowercase()` เพื่อให้แท็กญี่ปุ่นอย่าง `３Ｐ`, `ＯＬ`, `ＳＭ`, `ＮＴＲ`, `４Ｋ` จับคู่กับ `tagSeed.json` ได้
   - ปรับ `norm()` ใน `src/lib/tagGroups.ts` (เช่นใช้ `.normalize('NFKC')` หรือยุบช่วงเดียวกัน) ให้ผลตรงกันทั้งสองฝั่งด้วย

3. **ปรับโครงสร้างและลด allocation ที่ไม่จำเป็น:**
   - แคช `seed_groups()` ด้วย `std::sync::OnceLock<Vec<TagGroup>>` ไม่ต้อง parse JSON ใหม่ทุกครั้งที่เรียก `JavTags::default()`
   - ใน `canon()`:
     - คำนวณ `let ck = code_key(code);` ครั้งเดียว และใช้ `t.manual.get(&ck).map(Vec::as_slice).unwrap_or(&[])` แทน `.cloned()`
     - ข้ามคำว่าง (`if wk.is_empty() { continue; }`) ตอนสร้าง `idx`
     - แยกลูป `tags` (เช็ก `off`) กับลูป `manual` (ไม่ต้องเช็ก `off`) ออกจากกัน และคำนวณ `let nk = norm(&name);` แค่ครั้งเดียวต่อแท็ก

4. **Unit Tests (`tags_tests.rs`) & Verification:**
   - เพิ่มเทส: `hidden_for` เก็บคำดิบ `"中出し"` แล้ว `tags` มี `"Creampie"` (หรือกลับกัน) ต้องถูกซ่อนจริง, และเทส `norm("３Ｐ")` / `norm("ＯＬ")` จับคู่เข้ากลุ่ม `Threesome / Foursome` / `Office Lady` ได้
   - รัน `just check` ให้ผ่าน 0 warning เหมือนเดิมนะ

ใน `src-tauri/src/app/javmeta/tags_tests.rs` ฝากอุดจุดโหว่และเติมเคสขอบพร้อมตอนแก้ `tags.rs` ค่ะ:

1. **แก้ `hidden_for_one_movie_only()` ให้เทสคำดิบของเว็บจริงตามคอมเมนต์ + เทส `manual` ชนะ `hidden_for`:**
   - เพิ่มเคส `hidden_for` เก็บคำพ้องดิบจากเว็บ (เช่น `"Anal Sex"` หรือ `"中出し"`) แล้วส่ง `tags` เป็น `"アナル"` / `"Creampie"` → ต้องถูกซ่อนจริง
   - เพิ่มเคสที่แท็กอยู่ในทั้ง `hidden_for` และ `manual` → แท็กที่ใส่เองใน `manual` ต้องยังอยู่ไม่โดนซ่อน

2. **ขันน็อต `seed_parses()` และ `seed_word_in_one_group_only()`:**
   - ใน `seed_parses`: เช็ก `!x.name.trim().is_empty()` และเช็ก `x.cat` ต้องอยู่ใน 8 หมวด (`act`, `kink`, `body`, `look`, `role`, `scene`, `male`, `format`)
   - ใน `seed_word_in_one_group_only`: เช็ก `!norm(w).is_empty()` และเปลี่ยนจาก `assert_eq!(o, g.name, ...)` เป็น `assert!(owner.insert(k, g.name.clone()).is_none(), ...)` เพื่อดักทั้งคำซ้ำข้ามกลุ่มและคำซ้ำในกลุ่มตัวเอง (เช่น `"KIMONO"` ซ้ำกับ `"Kimono"`)

3. **เติมเคสขอบที่ยังขาดใน `canon()` และ `saved_without_seed_ver_is_ver_1()`:**
   - เพิ่มเทสว่ากลุ่มที่ `hidden: true` (เช่น `"4K"`, `"HD"`) ยังถูกคืนออกมาจาก `canon()` เพื่อส่งออก `.nfo`
   - เพิ่มเทส Full-width ASCII (`"３Ｐ"`, `"ＯＬ"`) รวมเข้ากลุ่มได้ และข้ามแท็กช่องว่างล้วน (`"   "`)
   - ใน `saved_without_seed_ver_is_ver_1`: เช็กด้วยว่า `x.quality_shown == false`
   - รัน `just check` ให้ผ่าน 0 warning เหมือนเดิมนะ

ตรวจ `src/lib/zodiac.ts` เจอ 3 บั๊กจริงกับจุดปรับการเขียน ฝากแก้ตามนี้ค่ะ:

1. **แก้ `fmtOld()` และ `periodsOf()` ไม่ให้ตัวกรอง `"now"` / `"retired"` / `"none"` เพี้ยนกับประวัติเก่า:**
   - ใน `fmtOld(s)`:
     - ถ้าไม่เจอเลขปี 4 หลักเลย ให้คืน `""` (ไม่คืนข้อความขยะอย่าง `"---"` หรือ `"不明"`)
     - เช็กว่าข้อความลงท้ายด้วยขีดช่วงเวลา (`[-〜~‐－–—～]\s*$`) หรือไม่ ถ้ามี 1 ปีและไม่มีขีดท้าย (เช่น `"2014年"`) ให้คืน `"2014"` (ไม่เติม `-` มั่วเป็นยังเล่นอยู่) และถ้ามีหลายปีแล้วลงท้ายด้วยขีด (เช่น `"2015年〜2018年、2019年〜"`) ให้คงขีดท้ายไว้หรือแยกช่วงให้ตรงกับ `parse_periods` ฝั่ง Rust
   - ใน `periodsOf(p)`: กรองเฉพาะช่วงที่ขึ้นต้นด้วยปี 4 หลัก (`/^\d{4}/`) ทั้งจาก `p.periods` และ `fmtOld(p.active)` เพื่อไม่ให้ `p.active = "   "` หรือ `"---"` กลายเป็น `["---"]` / `[""]` แล้วหลุดเข้า `"now"` หรือ `"retired"`

2. **ตรวจช่วงเดือนและวันใน `zodiacOfBirth()`:**
   - แปลง `month = Number(m[1])`, `day = Number(m[2])` แล้วตรวจ `if (month < 1 || month > 12 || day < 1 || day > 31) return null;` เพื่อไม่ให้วันเกิดผิดรูปอย่าง `"2000-00-00"` หรือ `"2000-99-99"` ไหลไปได้ราศีมังกร

3. **รองรับตัวอักษรเต็มความกว้างใน `bloodLabel()`:**
   - เพิ่ม `.normalize("NFKC")` ใน `bloodLabel` เพื่อให้ `"Ａ型"` จากประวัติเก่ากลายเป็น `"A"` ตรงกับ `blood_of()` ฝั่ง Rust

4. **เก็บงาน TypeScript + Unit Tests:**
   - ใส่ `readonly` ให้ `ZODIACS` และ `ERA_OPTIONS`
   - เพิ่มเทสฝั่ง Node/TS ตรวจ `zodiacOfBirth("2000-00-00") === null`, `bloodLabel("Ａ型") === "A"`, `periodsOf({ active: "   " })` / `{ active: "---" }` ได้ `[]` (เข้า `"none"` ไม่ใช่ `"now"`/`"retired"`), และ `periodsOf({ active: "2014年" })` เข้า `"retired"` ไม่ใช่ `"now"`
   - รัน `just check` ให้ผ่าน 0 warning เหมือนเดิมนะ

ตรวจ `src/lib/actressMain.ts` ทั้งบั๊กและสไตล์การเขียน ฝากปรับตามนี้ค่ะ:

1. **แก้บั๊กและเคสขอบ:**
   - ดักต้นฟังก์ชัน: ถ้า `!nm || !om` ให้คืนสำเนาค่าเดิมจาก `cur` ทันที ไม่สร้างคีย์ว่างใน `aliases`/`favs`
   - ปรับ `norm(s)` เป็น `s.trim().replace(/\s+/g, " ").toLowerCase()` เพื่อไม่ให้ช่องว่างซ้อนทำให้จับคู่พลาด
   - ในส่วน `photos`: หาและลบคีย์ของชื่อเดิมด้วย `norm(k) === norm(om)` และเช็กว่าชื่อใหม่มีรูปอยู่แล้วหรือยังด้วย `norm(k) === norm(nm)` ให้ไม่สนตัวพิมพ์เล็ก-ใหญ่เหมือน `aliases` และ `favs`
   - ในส่วน `favs`: เปลี่ยนจาก `norm(f) === norm(om)` เป็น `inGroup.has(norm(f))` พร้อม `trim()` และข้ามค่าว่าง เพื่อให้ชื่อรองในกลุ่มเดียวกันที่อยู่ใน `favs` ถูกรวบมาเป็น `nm` ด้วย
   - ถ้า `aliases[nm]` ไม่มีชื่อรองเหลือ (`length === 0`) ไม่ต้องใส่แถวว่างค้างไว้ใน `aliases`

2. **ปรับสไตล์ TypeScript:**
   - เปลี่ยน `if (map.has(v)) photos[k] = map.get(v)!;` เป็น `const next = map.get(v); if (next !== undefined) photos[k] = next;` (เลี่ยง `!`)
   - เปลี่ยน `.filter(... && (seen.add(...), true))` เป็นลูป `for` ตรงๆ ที่อ่านง่ายกว่า
   - ใน `else aliases[main] = list;` เปลี่ยนเป็น `[...(list ?? [])]` เพื่อไม่แชร์ reference อาร์เรย์กับ `cur`

3. **Unit Tests & Verification:**
   - เพิ่มเทสฝั่ง Node/TS: `newMain` ว่างไม่ทำข้อมูลพัง, `photos` ต่างตัวพิมพ์ยังย้ายและลบคีย์เก่าได้, `favs` ที่มีชื่อรองในกลุ่มถูกรวบเป็นชื่อหลักใหม่ไม่ซ้ำ
   - รัน `just check` ให้ผ่าน 0 warning เหมือนเดิมนะ

ตรวจ `src/lib/actressOrder.ts` ทั้งบั๊กและสไตล์การเขียน ฝากปรับตามนี้ค่ะ:

1. **ดัก `roman` ว่างและส่งค่าที่ `.trim()` แล้วข้าม IPC ใน `fixOrderStep()`:**
   - ตัดหัวท้ายตั้งแต่ต้นฟังก์ชัน: `const om = old.trim(), rm = roman.trim(), km = kanji.trim();`
   - ถ้า `!rm` ให้คืน `{ films: 0, changed: false, ...cur }` ทันทีไม่ยิง `actressSetOrder` / `actressSetMain`
   - ส่ง `rm`, `km`, `om` ที่ตัดช่องว่างแล้วให้ `javApi.actressSetOrder` และ `javApi.actressSetMain`
   - คืนฟิลด์ `changed: boolean` (`false` เมื่อ `!om || om === rm`, `true` เมื่อย้ายชื่อผ่าน `mainPatch`)

2. **กันล้าง `javActressPhotos` / `javFavActresses` เมื่อ `settings` เป็น `null` ใน `fixOrder()`:**
   - เรียก `await update({ javActressPhotos: r.photos, javFavActresses: r.favs })` เฉพาะเมื่อ `settings !== null && r.changed` เท่านั้น (ไม่เอา `{}`/`[]` ไปเขียนทับของเดิม และไม่เขียนตั้งค่าซ้ำเมื่อไม่ได้ย้ายชื่อ)

3. **เก็บงานสไตล์ + Unit Tests:**
   - แก้ `-` ใน JSDoc บรรทัด 12 เป็น `*` และจัดตัดบรรทัด signature ที่ยาวเกินให้เรียบร้อย
   - เพิ่มเทสยืนยันว่า `roman` ว่างไม่เรียก IPC, `old === roman` คืน `changed: false` ไม่เรียก `update`, และ `settings === null` ไม่เรียก `update`
   - รัน `just check` ให้ผ่าน 0 warning เหมือนเดิมนะ

ตรวจ `src/lib/profileFetch.ts` ทั้งเคสขอบและสไตล์การเขียน ฝากปรับตามนี้ค่ะ:

1. **ดัก `want` ว่างและ `.trim()` ค่าก่อนส่งข้าม IPC:**
   - ตัดหัวท้ายตั้งแต่ต้นฟังก์ชัน: `const q = want.trim(); const label = name.trim() || q;`
   - ถ้า `!q` ให้ throw error (`"ไม่มีคำค้นหานักแสดง"`) ทันที ไม่เปิดหน้าเว็บและไม่รอ 6 วินาทีฟรี
   - ส่ง `q` และ `label` ให้ `webOpen`, `webScanFx`, `actressProfileStep`, และ `scan`

2. **รองรับ `AbortSignal` สำหรับหยุดกลางทาง (ไม่ต้องรอค้างถึง 11 วินาที):**
   - แยกเลขเวลารอเป็นค่าคงที่หัวไฟล์ (`OPEN_WAIT_MS = 4500`, `SCAN_FX_MS = 1500`, `HOP_WAIT_MS = 3500`)
   - ปรับ `sleep(ms: number, signal?: AbortSignal): Promise<void>` ให้เคลียร์ `setTimeout` และ reject ทันทีเมื่อ `signal` ถูก abort (ไม่ทำ listener leak)
   - รับ `signal?: AbortSignal` เพิ่มใน options (optional ไม่กระทบผู้เรียกเดิม) เพื่อให้ยกเลิกกลางคันได้ทันที และเช็กว่าผู้เรียก (`JavProfileBulk.tsx` / `JavActressProfile.tsx`) จัดการเคสที่รอบสองยังคืน `kind === "hop"` ได้ไม่หลุดเงียบ

3. **จัดรูปแบบโค้ดให้สะอาด + Verification:**
   - แตกบรรทัด signature ของ `readProfile`, `fx`, และบล็อก `if (s.kind === "hop")` ไม่ให้อัดหลายคำสั่งในบรรทัดเดียว
   - รัน `just check` ให้ผ่าน 0 warning เหมือนเดิมนะ

ตรวจ `src/lib/tagGroups.ts` ทั้งบั๊กและสไตล์การเขียน ฝากปรับให้ซิงก์กับ `tags.rs` ตามนี้ค่ะ:

1. **ดักค่าว่างใน `listWith()` และ `withWord()`:**
   - ใน `listWith`: ถ้า `!k || !normTag(name)` ให้คืน `m` ทันที (ไม่สร้างคีย์ว่างหรือยัดสตริงว่างลงลิสต์)
   - ใน `withWord`: ถ้า `!w || !gk` ให้คืน `t` ทันที (ไม่สร้างกลุ่มชื่อว่างหรือยัดคำว่างเข้า `words`)

2. **แก้ 2 จุดใน `suggestTags()`:**
   - เก็บ `const needle = w.trim().normalize("NFKC");` ก่อนตรวจ `[...needle].length >= 2 && title.includes(needle)` (กันช่องว่างหัวท้ายทำให้หาในชื่อเรื่องไม่เจอ)
   - เปลี่ยน `have.filter((v) => !v.off)` เป็น `have` เพื่อไม่ให้แนะนำแท็กที่ผู้ใช้เพิ่งกดซ่อนเฉพาะเรื่อง (`hiddenFor`) ซ้ำกลับมา

3. **แก้ `offSet` ใน `tagViews()` และรองรับ Full-width ASCII ใน `normTag()` ให้ตรงกับ `tags.rs`:**
   - ใน `tagViews`: ตอนสร้าง `offSet` จาก `hiddenFor` ให้เพิ่มทั้ง `normTag(x)` และชื่อกลุ่ม `normTag(g.name)` (ถ้า `groupOf(x)` เจอกลุ่ม) เพื่อให้ซ่อนข้ามคำพ้องในกลุ่มเดียวกันได้
   - ใน `normTag`: ยุบอักขระ Full-width ASCII (`\uFF01-\uFF5E` ลบ `0xFEE0`) ให้ตรงกับ `norm()` ฝั่ง Rust `tags.rs` เป๊ะๆ

4. **เก็บงานสไตล์ TypeScript + Verification:**
   - ใน `index()`: เก็บ `const wk = normTag(w)` ครั้งเดียวและข้ามถ้าว่าง
   - ใน `upgradeTags()`: คัดลอก `words: [...g.words]` และ `hints: [...(g.hints ?? [])]` ด้วย ไม่แชร์ reference กับ `seed`
   - ใส่ `readonly` ให้ `TAG_CATS` และ `EMPTY_TAGS` พร้อมแตกบรรทัดฟังก์ชันที่ยาวเกินให้อ่านง่าย
   - เพิ่มเคสใน `scripts/check-jav-tags.mjs` (ค่าว่างใน `withManual`/`withWord`, `hiddenFor` ข้ามคำพ้อง, `suggestTags` ไม่แนะนำแท็กที่ซ่อนอยู่, Full-width `３Ｐ`/`ＯＬ`) แล้วรัน `just check` ให้ผ่าน 0 warning นะ

ตรวจ `src/lib/kana.ts` ทั้งบั๊กและสไตล์การเขียน ฝากปรับตามนี้ค่ะ:

1. **แก้เคสนักแสดงชื่อคำเดียวไม่ให้โดนฟ้อง `"unsplit"`:**
   - ใน `judgeByKana()` และ `judgeName()`: ถ้า `webRoman` มีจำนวนคำเท่ากับ `ours` (เช่น 1 คำทั้งคู่อย่าง `"Minamo"` / `"Rion"` / `"Julia"`, หรือ 3 คำทั้งคู่) และ `looseRomaji` ตรงกัน ให้คืน `verdict: "ok"` แทน `"unsplit"`

2. **ดัก `looseRomaji(...) === ""` ทุกจุดเทียบชื่อ:**
   - ใน `judgeName()` / `judgeByKana()`: ถ้า `looseRomaji(ours)` ว่าง ให้คืน `{ verdict: "unknown", fromKana }` ทันที และเช็กว่า `looseRomaji(web)` / `looseRomaji(a)` ไม่ว่างก่อนเทียบ (กันชื่อคันจิหรือสัญลักษณ์ได้ `"" === ""` แล้วจับคู่ผิด)
   - ใน `kanaSplit()`: คำนวณ `lw0 = looseRomaji(w[0])`, `lw1 = looseRomaji(w[1])` แค่ครั้งเดียวต้นฟังก์ชัน ถ้าตัวใดตัวหนึ่งว่างให้คืน `null`

3. **กัน `kanaSplit()` ตัดกลางพยางค์ควบ/ตัวเล็ก/เสียงกัก:**
   - แปลง `kana` ด้วย `toHira(...)` ครั้งเดียวต้น `kanaSplit()`
   - ในลูป `for (let i = 1; i < ch.length; i++)` ให้ `continue` หาก `ch[i]` อยู่ใน `"ゃゅょぁぃぅぇぉー"` หรือ `ch[i - 1] === "っ"`

4. **เก็บงานสไตล์ + Unit Tests:**
   - แก้ `-` ใน JSDoc บรรทัด 89 เป็น `*`, ใส่ `Readonly` ให้ `BASE`/`YOON`/`DIGRAPH`, และจัดแตกบรรทัดที่อัดแน่นเกินไป
   - เพิ่มเทสฝั่ง Node/TS: ชื่อคำเดียว `judgeName("Minamo", "みなも", "Minamo")` ได้ `"ok"`, ชื่อคันจิ `judgeName("葵つかさ", "あおいつかさ", "---")` ได้ `"unknown"`, และ `kanaSplit("しょうこ", "Shi Uko")` ได้ `null` (ไม่หั่นกลาง `しょ`)
   - รัน `just check` ให้ผ่าน 0 warning เหมือนเดิมนะ

ตรวจ `src/lib/actressPhotos.ts` ทั้งบั๊กและสไตล์การเขียน ฝากปรับตามนี้ค่ะ:

1. **แก้บั๊กจับโดเมนผิดใน `siteOfUrl()`:**
   - เปลี่ยน `/dmm\.(co\.jp|com)$/` เป็น `/(^|\.)dmm\.(co\.jp|com)$/` และ `/minnano-av\.com$/` เป็น `/(^|\.)minnano-av\.com$/` เพื่อไม่ให้ `libredmm.com` โดนตีเป็น `"DMM"`

2. **กรอง URL และ `.trim()` ชื่อใน `photoUrlsOf()` และ `fetchActressPhotos()`:**
   - ใน `photoUrlsOf`: ดัก `if (!name.trim()) return [];` และรับเฉพาะ `u` ที่ขึ้นต้นด้วย `http://` หรือ `https://` (`/^https?:\/\//i.test(u)`)
   - ใน `fetchActressPhotos`: ใช้ `const target = name.trim();` (ถ้าว่างให้ throw error) แล้วส่ง `target` ให้ `photoUrlsOf`, `actressPhotoList`, `actressPhotoFetch`, `getActressPhoto`, และ `withActressPhoto` ทั้งหมด

3. **รวม Regex และลด allocation ซ้ำซ้อน:**
   - รวม regex ของ `isWebPhoto` และ `siteOfPhoto` เป็นค่าคงที่ `const WEB_PHOTO_RE = /--web-([0-9a-f]{16})\.[a-z0-9]+$/i;`
   - ย้าย `const TE = new TextEncoder();` ขึ้นระดับโมดูลไม่สร้างใหม่ทุกครั้งใน `webHash()` และเก็บ `const want = m[1].toLowerCase();` ไว้นอก `urls.find(...)` ใน `siteOfPhoto()`

4. **ปรับสไตล์ TypeScript + Unit Tests:**
   - แยก return type ของ `fetchActressPhotos` เป็น `export type FetchPhotosResult` และจัดตัดบรรทัด signature ที่ยาวเกิน
   - เพิ่มเทสฝั่ง Node/TS: `siteOfUrl("https://www.libredmm.com/x.jpg")` ต้องได้ `"libredmm.com"` ไม่ใช่ `"DMM"`, `siteOfUrl("https://pics.dmm.co.jp/x.jpg")` ได้ `"DMM"`, และ `photoUrlsOf` ข้าม `thumb` ที่ไม่ใช่ `http(s)`
   - รัน `just check` ให้ผ่าน 0 warning เหมือนเดิมนะ