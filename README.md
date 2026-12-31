# Medikammer (มิดิคัมเมอร์)

> ชื่อเดิม ชั้นหนัง เปลี่ยนเป็น Medikammer ในรุ่น 0.12.0 (7 ธ.ค. 2569) · Medi มาจาก media สื่อทุกชนิด · kammer ภาษาเยอรมันแปลว่าห้อง จาก Wunderkammer ห้องเก็บของสะสมหายาก · คนเยอรมันอาจอ่านเป็นห้องยา (Medikament) เป็นอีสเตอร์เอ้กของเจ้าของที่เป็นเภสัชกร · ข้อมูลเดิมในเครื่องย้ายตามให้เองตอนเปิดครั้งแรก

โปรแกรมบน Windows จัดหนังในเครื่องขึ้นชั้นให้เห็นเป็นปก ใส่โปสเตอร์ลงในไฟล์หนังเป็นไฟล์แนบของ MKV ตรวจว่าไฟล์เสียไหม และรวมเสียงกับซับที่โหลดแยกเข้าไฟล์หนัง

ทำด้วย Tauri 2 (Rust) กับ React · หน้าจอเป็นภาษาไทยทั้งหมด · ทำไว้ใช้เองบนคอม ยังไม่ได้แจกเป็นรุ่นสำเร็จ · รุ่น 0.14.9

บั๊กจากรายงานตรวจทานแก้แล้ว 26 จาก 28 ข้อ อีก 2 ข้อยังไม่ปิด คือชื่อนักแสดงคนเดียวกันขึ้นเป็นสองชื่อในบางกรณี และตัวตรวจเรื่องการเอียงรูปที่ยังไม่ได้รันซ้ำ · รายการครบอยู่ [รายงานตรวจทาน](docs/AUDIT-2026-12-18-ตรวจทาน-DeepSeek-0.13.22.md)

รุ่น 0.14.9 ซับ ASS ได้ฟอนต์ครบตอนรวมไฟล์และ encode แม้หนังไม่ได้แนบมา หาฟอนต์ไม่เจอถามก่อนรวม และเก็บฟอนต์ไว้ข้างไฟล์ซับได้ · ตั้งป้ายซับบังคับ SDH และ Commentary ให้แทร็กได้ · ปิดโปรแกรมกลางงาน OCR แล้วทำต่อได้ และชี้ตัวอักษรที่สองตัวอ่านเห็นต่างกัน · เลือกเปิดซับด้วยรหัสญี่ปุ่น จีน เกาหลีได้ · หลังรวมไฟล์ตรวจทีละแทร็กว่าขาดท้ายไหม · ภาพความถี่เสียงทั้งเรื่องคิดครบทุกช่วง · แถบล่างหน้าดูหนังเก็บฉากกับท่าได้ คลังภาพเล่นวิดีโอจริง · ดึงข้อมูลหนังผู้ใหญ่แบบพับไว้ หยุดชั่วคราวได้ บันทึกเร็วขึ้น แก้ชื่อนักแสดงครั้งเดียวได้ทุกเรื่อง · แก้บั๊ก 19 ข้อจากรายงานตรวจช่วงแรก

รุ่น 0.14.8 ชั้นกล่องดีวีดีลื่นขึ้น ลากกล่องออกมาได้ กดซ้ายขวาไปเรื่องข้าง ๆ ได้ รูปสันขึ้นเร็วขึ้น และบันทึกทั้งชั้นเป็นรูปได้ถึง 8K · คลังหนังผู้ใหญ่จัดปุ่มใหม่ จอใหญ่เหลือสองแถว · หนังที่ชื่อหรือที่อยู่ยาวเกินที่ Windows รับ เปิด ใส่ปก รวมไฟล์ และแปลงเสียงได้ทุกหน้า · อ่านรหัสจากชื่อไฟล์แม่นขึ้น และเตือนเมื่อชื่อไฟล์น่าจะผิด

รุ่น 0.14.7 คลังหนังผู้ใหญ่ดูเป็นชั้นกล่องดีวีดีสามมิติได้ เรียงตามค่ายมีป้ายคั่น ชี้แล้วกล่องเลื่อนออก กดแล้วหยิบมาหมุน เปิดฝา กดแผ่นเพื่อเล่น · เลือกสีกล่องได้แปดสี หน้าตาชั้นได้สามแบบ ไม้ร้านเช่า เรียบตามธีม เหล็กดำ · ชื่อค่ายญี่ปุ่นกับอังกฤษนับเป็นค่ายเดียวกัน · โปรแกรมวาดหน้าจอบนการ์ดจอที่แรงที่สุดในเครื่อง ชั้นกล่องเต็มจอ 2K ลื่นเต็มเฟรม

รุ่น 0.14.6 ฐานของชั้นวางแบบกล่องดีวีดีในคลังหนังผู้ใหญ่ โมเดลกล่องที่มีบานพับกับเขี้ยวล็อก แผ่น และชั้นสามแบบ พร้อมรูปสันของทุกเรื่อง · ตอนนี้ลองได้ในหน้าทดลอง ยังไม่ขึ้นในหน้าชั้นวาง

รวมในรุ่น 0.14.6 ด้วย (push ไปก่อนโดยยังไม่ขยับรุ่น 29 ธ.ค. 2569) หน้าติดแท็กเลือกได้หลายช่วง ช่วงไม่ซ้อนกัน มีปุ่มดูอย่างเดียว และฉากเสร็จเป็นช่วงได้ · หน้าต่างทำ GIF ขึ้นเร็ว มีเส้นเวลา เลือกความยาวตัวอย่างกับโฟลเดอร์ได้ · หนังชื่อยาวบันทึกไฟล์ได้ไม่ติดความยาวที่อยู่ของ Windows · หนังไฟล์ .ts กดเวลาแล้วไปตรงจุด · แดชบอร์ดใช้โมเดลคนแทนหุ่น สลับเมนูคลังหนังผู้ใหญ่เร็วขึ้น · ระบบแปลงวิดีโอเก็บท่อนที่ทำไว้จนไฟล์ใหม่ผ่านตรวจ และบอกแรมสูงสุด · หน้าโชว์ฟอนต์กับผังไฟล์ปรับใหม่ · ผ่านเทสคอมมิต ยังไม่ได้รันเทสรุ่น ไม่มีตัวติดตั้งใหม่ · ที่รู้แล้ว กดเลิกกรองในคลังหนังผู้ใหญ่ยังช้า

รุ่น 0.14.5 หน้าดูหนังมีปุ่มข้าม ปุ่มเร่งความเร็ว ปุ่มหนังเรื่องถัดไป และหมุนล้อปรับเสียงแบบ MPC-HC · หน้าตั้งค่ากับผังไฟล์เลื่อนลื่นขึ้นมาก แถวปุ่มผังไฟล์ตรึงข้างบน · ระบบแปลงวิดีโอแก้ตามรายงานตรวจครบทั้ง 103 ข้อ สีของวิดีโอ RGB กับเทป DV ไม่เพี้ยน ไดรฟ์เต็มหรือไฟดับแล้วงานไม่หาย คิวไม่ค้าง · ไดรฟ์ของไฟล์ ISO ไม่ค้างหลังใช้เสร็จ · ชื่อนักแสดงใช้ตัวแปลงรุ่น 4 คนละคนที่ชื่อโรมันตรงกันแยกการ์ดกัน · ผ่านเทสคอมมิตกับเทสตัวติดตั้ง ยังไม่ได้รันเทสรุ่น

รุ่น 0.14.4 กดไฟล์ในผังไฟล์แล้วเห็นว่าไฟล์นั้นทำอะไร ชื่อแปลว่าอะไร ผ่าน commit ไหนมา ใครใช้ใคร และอ่านโค้ดได้ในโปรแกรมโดยไม่ต่อเน็ต มีพจนานุกรมชื่อไฟล์ · ระบบแปลงวิดีโอแก้ตามรายงานตรวจโค้ดต่อจนครบข้อ 1 ถึง 58 · คาดขนาดไฟล์ใกล้จริงขึ้น · HDR กับ Dolby Vision ที่จะหายบอกก่อนเริ่ม · แผ่นที่มีรอยบอกบนจอ · หน้าเทียบภาพใช้กับไฟล์คนละเฟรมเรตได้ · หาหนังซ้ำลองอ่านเรื่องที่อ่านไม่ได้ใหม่ได้ · ผ่านเทสคอมมิต ยังไม่ได้รันเทสรุ่น ยังไม่ได้ลองกับแผ่นจริงและหนัง 4K จริง เหลือข้อเล็กในรายงาน 45 ข้อ

รุ่น 0.14.3 ติดแท็กฉากของคลังหนังผู้ใหญ่ครบทั้งระบบ เห็นภาพทั้งเรื่องในหน้าเดียว ซูมทีละซีน ลากช่วงแล้วกดท่า ใส่การกระทำ ปักหมุดฉากเสร็จ · AI ในเครื่องแบ่งซีนให้ แนะนำว่าช่วงไหนน่าจะเป็นท่าอะไร และฟังคำพูดภาษาญี่ปุ่น เป็นแค่คำแนะนำจนกว่าจะกดรับ มีคิวให้ดูหลายเรื่องต่อกัน · เมนูท่าเป็นสมุดสะสม คลังภาพ แดชบอร์ด ตัวกรองชั้น และเส้นเวลาตอนดูหนังใช้แท็กชุดเดียวกัน · เทสคอมมิตผ่านทั้งสี่ commit ไม่ได้รันเทสรุ่น ไม่สร้างตัวติดตั้ง · ยังไม่ได้ลองติดแท็กหนังจริงทั้งเรื่อง

รุ่น 0.14.2 แก้ระบบแปลงวิดีโอตามรายงานตรวจโค้ด 17 ข้อ หนังต้นฉบับถูกเขียนทับไม่ได้อีก เสียงขาดกลางเรื่องไม่ปล่อยไฟล์ผ่าน งานที่แปลงค้างไว้ทั้งคืนไม่หาย · ซ้อมสองวินาทีก่อนแปลงจริง ปิดได้ในหน้าตั้งค่า · ใบตรวจเทียบไฟล์ใหม่กับต้นฉบับทีละแทร็ก · เปลี่ยนชื่อหรือย้ายไฟล์แล้วคิวแปลง ฉาก และช่วงเพลงตามไปด้วย · ยังไม่ได้ลองกับหนังยาว 4K HDR และแผ่น Blu-ray จริง

รุ่น 0.14.1 จัดโค้ดหน้าจอ OCR กราฟเสียง บิตเรต เฟรม และซับไตเติลให้เป็นระเบียบ แบ่งไฟล์ยาว และแก้คำเตือนของตัวจับโค้ดน่าสงสัย หน้าตาเหมือนเดิม · แถบภาพเฟรมข้างเคียงโหลดต่อเองเมื่อเลื่อนระหว่างโหลด · เทสหน้าจอของหน้าที่แก้แล้ว ยังไม่ได้รันเทสคอมมิต

รุ่น 0.14.0 เพิ่มระบบแปลงวิดีโอ (encode) ทั้งระบบ · โค้ดผ่านเทสคอมมิตทีละชุดแล้ว ยังไม่ได้รันเทสรุ่นกับเทสลึก · ยังไม่ได้ลองแปลงหนังยาวทั้งเรื่อง ภาพ 4K หรือ HDR ปุ่มข้ามเพลงกับอนิเมะจริง และหาหนังซ้ำกับคลังใหญ่ · ขนาดไฟล์ที่คาดก่อนแปลงยังมากกว่าจริงกับหนังที่ภาพนิ่ง

เปิดครั้งแรกที่ยังไม่มีโฟลเดอร์หนัง มีปุ่ม "เลือกโฟลเดอร์หนัง" กับ "เข้าโปรแกรม" ข้างกัน กดเข้าโปรแกรมได้เลยโดยไม่ต้องเลือกโฟลเดอร์

## หน้าในโปรแกรม

| หน้า | ทำอะไร |
|---|---|
| ชั้นวางหนัง | สแกนโฟลเดอร์หนัง แสดงเป็นปกหรือตาราง ค้น กรอง เรียง ให้ดาวได้ แผงขวาบอกรายละเอียดไฟล์ การ์ดเฟรมที่ชอบกดภาพแล้วดูเต็มจอ คลิกขวาแตกเฟรมรอบภาพนั้น · คลิกขวาที่ปกหรือแถวได้เมนูทำได้ทุกอย่างของเรื่องนั้น เปิดเล่นด้วยโปรแกรมอื่น สลับปกที่แสดง ครอปใหม่ เปลี่ยนรูป เอาปกจับคู่ออก ให้ดาว คัดลอก · กด Ctrl ค้างแล้วคลิกเลือกหลายเรื่อง คลิกขวาทำพร้อมกัน · เฝ้าโฟลเดอร์หนัง มีหนังใหม่ ย้าย หรือลบ ชั้นวางอัปเดตเอง รอไฟล์ที่กำลังคัดลอกเสร็จก่อน (crate notify) · ที่ว่างให้จับลากหน้าต่างบนแถบชื่อ ปุ่มโฟลเดอร์ตรงเส้นแบ่งเมนูซ้าย เมนูโฟลเดอร์มีคัดลอกที่อยู่ · สลับภาพปกกับตารางแล้วเรื่องที่เลือกอยู่บนจอ |
| คลังหนังผู้ใหญ่ (รุ่น 0.13.0 ทำโดย Gemini) | ชั้นวางแยกโฟลเดอร์และข้อมูลจากชั้นวางหนังปกติ หน้าตาเดียวกัน ใต้ปกบอกรหัส นักแสดง สตูดิโอ · แกะรหัสจากชื่อไฟล์แบบออฟไลน์ (มาตรฐาน MGS FC2-PPV HEYZO Tokyo-Hot และอื่น) · ดึงข้อมูลเมื่อเปิดใช้เน็ตเอง จาก 19 เว็บ (MGStage FANZA r18.dev JavDB JavBus JavLibrary Jav321 libredmm DLgetchu av-wiki · รหัสไม่เซ็นเซอร์ FC2 Caribbeancom 1Pondo 10musume pacopacomama CaribbeancomPR Tokyo-Hot Heydouga AVEntertainment) รวมหลายเว็บ เลือกเว็บต่อช่องได้ ผ่าน Proxy ได้ · ปกความละเอียดสูงจาก XCITY av-channel · ปกจากทุกเว็บให้กดเลือก ดูเต็ม เทียบทั้งหมด · เรียงตามวันออก กรองปี · รูปนักแสดงลง .actors (รุ่น 0.13.10) · หน้าต่างเว็บแบบเบราว์เซอร์ หลายแท็บ ปุ่มย้อนกลับ ไปข้างหน้า โหลดใหม่ ช่องใส่ลิงก์ บล็อกโฆษณา ล็อกโดเมน ลากกรอบเลือกส่วนของหน้า · อ่านเขียน .nfo แบบ Kodi Jellyfin · เปลี่ยนชื่อไฟล์ตามแพตเทิร์นพร้อมไฟล์ข้างเคียง · ตารางดึงข้อมูลหลายเรื่อง · หน้าต่างแก้ไขข้อมูลมีวันวางขายแบบปฏิทิน ปุ่มลบข้อมูลทั้งก้อนหรือแยกช่อง ปุ่มดึงทับเด่นพร้อมไอคอน · หน้าต่างตรวจข้อมูลจากเว็บเทียบกับของเดิมก่อนเขียนทับ วันวางขายอยู่ตำแหน่งเดียวกันทุกเรื่อง · ค้นชื่อนักแสดงจาก R18 ร่วมกับหน้าเว็บ · เมนูคลิกขวาของชื่อนักแสดงมีไปหน้านักแสดงกับกดถูกใจ · คลิกขวาของหนังมีไปหน้านักแสดง · ค่าตั้งในหัวข้อคลังหนังผู้ใหญ่ · แบ่งคลังตามวันวางขายมีแถบปีให้ลาก แผงรายละเอียดลอยทับไม่บีบชั้น กดข้อมูลหนังแล้วเทียบค่ากับรูปจากทุกเว็บ กดชื่อญี่ปุ่นดูคันจิทีละตัว (รุ่น 0.13.26) |
| ดึงล่าสุด | เรื่องในคลังหนังผู้ใหญ่เรียงตามเวลาที่ดึงข้อมูล ปรับขนาดปกและปกตั้งปกนอนได้ |
| นักแสดงที่ชอบ | กดหัวใจนักแสดง เลือกแล้วขึ้นรายชื่อหนังฝั่งซ้ายรูปใหญ่ฝั่งขวา สร้างรูปนักแสดงจากภาพปกด้วยหน้าต่างครอป · นักแสดงคนเดียวหลายชื่อรวมเป็นการ์ดเดียว ชื่ออื่นได้จาก JavLibrary หรือผูกเองในแผงขวา · ประวัติจาก minnano-av ดึงทีละคนหรือหลายคน หน้าต่างตรวจก่อนบันทึก ลบประวัติได้ ตั้งชื่ออื่นเป็นชื่อหลัก ชื่ออื่นบอกว่ายืนยันสองเว็บไหม · ตัวกรองอายุ ส่วนสูง คัพ สัดส่วน ช่วงที่เล่น ราศี บอกจำนวนคนทุกตัวเลือก (รุ่น 0.13.18 ถึง 0.13.20) |
| ดูหนัง | ตัวเล่นหนังในโปรแกรมด้วย mpv คลิกที่ภาพหยุดหรือเล่น เต็มจอแล้วแถบล่างซ่อน เดินทีละเฟรม บอกจำนวนเฟรมตก · เส้นเวลามีภาพเล็กตอนชี้ที่ถอดคีย์เฟรมล่วงหน้าทั้งเรื่องแบบ Jellyfin (ปิดหนังแล้วลบ) และขีดจุดเปลี่ยนฉาก · กดแตกเฟรมขึ้นหน้าต่างเลือกช่วงไม่เกิน 10 วินาทีในหน้านี้เลย · คลิกขวาไม่หยุดหนัง เมนูอยู่ข้างเมาส์ เลือกแทร็กเสียงและซับพร้อมชนิด ช่องเสียง บิตเรต ตั้งจุดเริ่มจุดจบ บันทึก คัดลอก กดหัวใจ ดูในโปรแกรมข้างนอก เปลี่ยนชื่อหนัง · เปิดจากชั้นวางแล้วเล่นเลย ปิดแล้วกลับชั้นวาง ดูต่อจากที่ค้างหรือตั้งแต่ต้น · ซับกับเสียงที่ชื่อคล้ายกันข้างไฟล์หนังโหลดเอง ติดป้าย จับคู่ บอกนามสกุล เปิดไฟล์ซับจากเครื่อง ปิดเสียง · คลิกขวาส่งเฟรมไปเป็นปก (ต้องหยุดหนังก่อน) เปิดไฟล์อื่น ปิดหนัง · จำฉากที่ชอบบนเส้นเวลา · ปุ่มข้ามเพลงเปิดเพลงปิดของอนิเมะ หาเพลงให้เองจากเสียงที่ตรงกับตอนอื่น |
| ฉาก | ฉากที่จำไว้ทุกเรื่อง แก้ช่วงแบบโปรแกรมตัดต่อ ติดแท็ก ค้นจากบทพูด เล่นตามแท็กข้ามเรื่อง · ทำ GIF WebP AVIF · ตัดเป็นไฟล์หรือรวมหลายฉาก |
| เฟรม | แตกทุกเฟรมในช่วงที่เลือกเป็นตารางภาพเล็ก หาร 2 4 8 ได้ ภาพขยาย PNG ขนาดเต็มเดินทีละเฟรม เปิดซับได้ บันทึกเป็น PNG JPG WebP HEIC TIFF ลงโฟลเดอร์ย่อยของเรื่อง (เลือกชนิดกับคุณภาพข้างปุ่มบันทึก ภาพพร้อมซับชื่อลงท้าย sub กับภาษา) ส่งเฟรมไปเป็นปก กดหัวใจเฟรมที่ชอบ ภาพรวมฉากทั้งเรื่อง · เปิดหนังแล้วเข้าส่วนเลือกช่วงเต็มหน้า ภาพใหญ่มีแถบภาพเฟรมข้างเคียงหมุนต่อกัน ลูกศรกับคีย์ลัดเลื่อนทีละเฟรม คลิกขวาที่ภาพบันทึก คัดลอก กดหัวใจ ส่งไปเป็นปก ระหว่างอ่านเวลาเฟรมขึ้นโครงจางรูปเดียวกับหน้าจริง · เส้นเวลามีหัวใจสีชมพูตรงเฟรมที่กดหัวใจไว้ กดเส้นแล้วได้เฟรมของภาพที่เห็นตอนชี้ · หนัง HDR ภาพบนจอแปลงสีให้ไม่ซีด บันทึกเป็น HEIC 10 บิตเก็บสี HDR ได้ · ชื่อหนังซ้ำกับเรื่องอื่นบันทึกไม่ได้จนกว่าจะเปลี่ยนชื่อ · ที่ว่างไม่พอแตกเฟรมไม่ได้ ย้ายโฟลเดอร์แคชได้ |
| ติดแท็กฉาก | เฉพาะคลังหนังผู้ใหญ่ เห็นภาพทั้งเรื่องในหน้าเดียว ลากช่วงแล้วเลือกท่า การกระทำ นักแสดง และหมุดฉากเสร็จ ขยับขอบได้ถึงเฟรม · AI ในเครื่องแบ่งซีน แนะนำท่า และฟังคำพูด ต้องกดรับก่อนจึงนับ · เมนูท่าบอกว่าเจอท่าไหนกี่ครั้งจากกี่เรื่อง เล่นทุกฉากของท่าเดียวต่อกันข้ามเรื่อง · ไฟล์หนังไม่ถูกแก้ |
| คลังภาพ | เฟรมที่กดหัวใจกับเฟรมที่บันทึกของทุกเรื่อง สามแบบ (รายชื่อเรื่องด้านซ้าย แยกตามเรื่อง ตามวันที่เก็บ) กรอง ค้น ดูเต็มจอ คลิกขวาบันทึกเป็น PNG JPG WebP HEIC TIFF คัดลอก ส่งไปเป็นปก กดหรือเลิกหัวใจ ดูรายละเอียดภาพแบบ MediaInfo · การ์ดเฟรมที่ชอบในแผงรายละเอียดของชั้นวางเปิดในคลังภาพได้ เลื่อนไปหาภาพแล้วกะพริบ |
| ใส่โปสเตอร์ | ครอปรูปแล้วฝังเป็นปกในไฟล์หนัง (ปกตั้งกับปกนอน) ไฟล์ที่ได้เลือกเป็น MKV หรือ MP4 · ไฟล์เดิมไม่ถูกเขียนทับ · ติ๊กจับคู่ปกแทนได้ ไม่แตะไฟล์หนัง เก็บรูปแบบหน้าจับคู่ปก แล้วพาไปชั้นวางให้เห็นปกใหม่ · หน้าครอปมีหัวเรื่องเป็นชื่อรูปกับชื่อหนัง ปุ่มครอปละเอียดเปิดหน้าครอประดับพิกเซล · ครอปใหม่เปิดตรงจากแผงรายละเอียด · เปลี่ยนรูปเปิดหน้าครอปทันทีและยังไม่ผูกจนกว่าจะกดใช้ |
| จับคู่ปก | จับคู่รูปกับหนังโดยไม่แตะไฟล์หนัง ทั้งอัตโนมัติ กระดาน และลากจาก Explorer ตรวจในตารางก่อนยืนยัน · ครอปใหม่จากแผงรายละเอียดเปิดหน้าครอปตรง · การ์ดปกจับคู่เป็นปุ่มพร้อมโฟลเดอร์เปิดรูป |
| เสียงและซับ | เรียงแทร็ก ตั้งภาษา ชื่อ แทร็กหลัก ดีเลย์ เพิ่มเสียงหรือซับจากไฟล์แยก แปลงชนิดเสียงตอนรวม · MKV เก็บภาษาแบบละเอียด (zh-Hant es-419) กับป้ายพิเศษของทุกแทร็ก · แยกแทร็กออกเป็นไฟล์แบบ gMKVExtractGUI ทั้ง Chapter แท็ก และเวลาของเฟรม แทร็กที่ได้ชื่อไฟล์ซ้ำกันต่อท้ายเลขให้เอง |
| ซับไตเติล | แก้ซับ ASS SRT แบบ Aegisub ตารางบรรทัด ช่องแก้ทุกช่อง สีอักษรแท็ก คลื่นเสียงลากเวลา ภาพหนังทีละเฟรมกับ keyframe แถบเลื่อนเวลา เล่นหนังด้วย mpv (หรือแบบ Aegisub) เครื่องมือบนภาพ แถบปุ่มย่อ คำสั่งเมนูเวลาและแก้ไข ตัวจัดการสไตล์ คุณสมบัติสคริปต์ แบบอ่านยาวกับแบบ notepad · บันทึกทับแล้วไฟล์เดิมลงถังขยะ · ซับในหนังใส่กลับเข้าหนังได้ (ฝังฟอนต์ที่ขาด) · ส่งออกเป็น PGS (.sup ของ Blu-ray) · ซับรูป (PGS VobSub BDN XML HD DVD) เปิดดูเป็นภาพพร้อมภาพหนัง แปลงเป็นซับภาพชนิดอื่น และ OCR เป็นตัวหนังสือด้วย PaddleOCR Tesseract nOCR Binary OCR หรือตัวสอนเองที่อ่านไทยได้ มีตัวชี้จุดสงสัย หน้าตรวจทานแบบตารางกับทีละจุด สอนตัวอักษรด้วยมือแบบ Subtitle Edit ส่งออกเป็นซับหลายร้อยชนิดหรือส่งต่อหน้าแก้ซับ · ทำงานในเครื่องทั้งหมด ไม่ส่งภาพออกเน็ต · ส่งออก PGS ด้วยตัวสร้างของ Medikammer ข้ามชุดที่ขึ้นจอสั้นจนเครื่องเล่น Blu-ray ถอดไม่ทัน ตามแบบจำลองตัวถอดของมาตรฐาน · หน้าซับไตเติลตอนยังไม่เปิดไฟล์เลือกสร้างซับตัวหนังสือ หรือ OCR ซับภาพใหม่ (หน้า OCR แบบเปล่ามีโครงครบ) ทุกไฟล์มีปุ่มกลับหน้าซับไตเติล · แปลงซับภาพเป็น PGS VobSub หรือ BDN XML เลือกจัดเส้นฐานให้เท่ากันได้ บรรทัดที่มี ญ หรือสระอูจึงไม่ลอยสูงกว่าบรรทัดอื่น · อ่านซับรูปเป็นตัวหนังสือ ซับสีที่อ่านไม่ชัดอ่านซ้ำให้เอง |
| encode | แปลงวิดีโอเป็นคิว 26 ตัวเข้ารหัส 9 กล่องไฟล์ ชุดตั้งต้น 55 ชุด ปรับภาพ เสียง ซับ และค่าละเอียดได้ทุกค่า · ห้องลองค่าเทียบภาพ ขนาด คะแนน · ตั้งคะแนนแล้วหา crf ให้ · หนังยาวแบ่งท่อน ปิดเครื่องแล้วทำต่อ · เก็บ Dolby Vision กับ HDR10+ · เปิดจากแผ่นกับ ISO · ตั้งเวลา เฝ้าโฟลเดอร์ สั่งจากบรรทัดคำสั่ง · ไฟล์ที่แปลงมีชั้นของตัวเอง · คู่มือ encode · หน้าเทียบเฟรมสองถึงสี่ไฟล์ |
| ตรวจไฟล์ | ตรวจแบบเร็วอ่านโครงไฟล์กับเทียบค่า SHA-256 · ตรวจละเอียดถอดทั้งไฟล์หาจุดเสีย บอกเวลาที่เสียแล้วกดเปิดเล่นตรงนั้นได้ · คลิกขวาที่แถวได้เมนู ตรวจเร็ว ตรวจละเอียด เปิดเล่น กราฟเสียง MediaInfo เปิดโฟลเดอร์ · แท็บหาหนังซ้ำจับคู่เรื่องเดียวกันจากหน้าตาภาพ แม้ชื่อ ขนาด และขอบดำต่างกัน ไม่ลบไฟล์ให้ |
| กราฟเสียง | รูปคลื่นแบบ Audacity มีดังสุด (Peak) ดังเฉลี่ย (RMS) · ความถี่ (รวมแบบวิเคราะห์ บอกว่าไฟล์น่าจะแปลงมาไหม เป็นป้ายสั้นพร้อมปุ่ม ⓘ อ่านเหตุผล ตรวจ FLAC WavPack Monkey's Audio TAK TTA TrueHD ได้) · ความดัง (รวมเทียบซ้ายขวา สลับช่องแบบค่อย ๆ เปลี่ยน) · ความถี่เฉลี่ยพร้อมผลตรวจ เช่น เสียงหึ่งจากไฟบ้าน · แกน Linear กับ Log · ซูมแนวตั้งแนวนอน ลากได้ เต็มจอ ชุดสีกำหนดเองได้ · หัวกราฟแคบ แถวปุ่มเปลี่ยนเป็นดรอปดาวน์ · เทียบได้ถึง 4 ไฟล์พร้อมบอกต่างกันกี่เปอร์เซ็นต์ · แปลงเสียงเป็นคิว ขนาดที่คาดจากการลองแปลงจริง แปลงแบบไม่เสียคุณภาพแล้วเทียบ MD5 ของเสียงกับต้นฉบับ · บันทึกเป็นรูป PNG JPG WebP HEIC TIFF · เล่นเสียงจากกราฟ มีขีดตำแหน่งเล่น แถบปุ่มแบบ Audacity เล่น หยุดชั่วคราว หยุด ไปต้น ไปท้าย วนซ้ำ มาตรวัดระดับเสียง · เลือกตัวถอดเสียงของแต่ละ codec ได้ (ffmpeg หรือตัวถอดของ codec นั้น) · การ์ดร่องรอยตัวเข้ารหัสในไฟล์ กับปุ่มตรวจ FLAC ด้วย MD5 · คลิกขวาที่รายการเปิดล่าสุดกับแถวในคิวแปลง |
| บิตเรต | บิตเรตวิดีโอและเสียงทีละช่วงหรือทีละเฟรม แบบใหม่ตามโทนของโปรแกรม กับแบบ Bitrate Viewer · บอกเฉลี่ย สูงสุด ต่ำสุด เพดาน คีย์เฟรม เฟรม I P B · ไฟล์เสียงแบบไม่เสียคุณภาพ เพดานเป็นบิตเรตเสียงดิบ มีปุ่มไปหน้ากราฟเสียง · ตอนดูแทร็กเสียงมีรูปคลื่นของช่วงเดียวกันใต้กราฟบิตเรต |
| MediaInfo | ข้อมูลไฟล์ทุกแทร็กแบบ MediaInfo สองคอลัมน์พร้อมแผงสรุป · โครงสร้างไฟล์ MKV แบบ mkvinfo · บันทึกค่า SHA-256 เป็นไฟล์ .sha256 · ปุ่ม ⓘ ทุกหมวดและคู่มือ MediaInfo เป็นเมนูย่อย 516 หัวข้อ บอกว่าแต่ละช่องแปลว่าอะไร รวมค่าของ x264 กับ x265 (รุ่น 0.13.26) |
| ตั้งค่า | โฟลเดอร์หนัง โทนสี สวิตช์ล็อกขนาดหน้าต่างเล็กสุด 1,280 × 800 โปรแกรมเล่น ที่เก็บรูปจับคู่ ชุดรูปกราฟ ตัวแปลงเสียงที่มีในเครื่อง · บันทึกการใช้งาน จดงานที่เขียน ย้าย ลบไฟล์ และค่าตั้งที่เปลี่ยน เก็บไว้ในเครื่อง 12 เดือนล่าสุด · หัวข้อการเล่นเสียง ตัวถอดเสียงของแต่ละ codec ความดัง วนซ้ำ มาตรวัด · หัวข้อเมนูคลิกขวา ติ๊กซ่อนหรือแสดงทีละข้อของทุกเมนู · โทนสีเพิ่มเทลกับฟ้าน้ำทะเล · หัวข้อบรรทัดโค้ดมีปุ่มคัดลอกเป็นข้อความ ติ๊กเลือกส่วนที่จะคัดลอกได้ และตอนเปิดโหมดพัฒนาตัวเลขขยับเองตอนแก้ไฟล์หรือ commit · หัวข้อการเล่นวิดีโอ ภาษาเสียง ภาษาซับ ดูต่อจากที่ค้าง ความดัง ข้ามทีละกี่วินาที ความเร็ว การ์ดจอ HDR ขนาดซับ · ตัวอย่างเมนูคลิกขวาเป็นเมนูจริง 13 เมนู กางเมนูย่อยได้ ติ๊กซ่อนข้อย่อยได้ทุกชั้น · แท็บชื่อข้อรวมชื่อข้อของทุกเมนูคลิกขวาไว้ที่เดียว แก้ชื่อครั้งเดียวเปลี่ยนทุกเมนู (โหมดพัฒนาแก้ได้ ตัวติดตั้งดูอย่างเดียว) · หัวข้อหมายเหตุรวมข้อความกล่อง ⓘ ทุกกล่องในโปรแกรม จัดตามหน้า ดูหน้าตาเหมือนกล่องจริง แก้ข้อความแล้วกล่องจริงเปลี่ยนตาม (โหมดพัฒนา) · หัวข้อสำรองข้อมูล ตั้งช่วงเก็บคลังสำรองหลายชั้น · ช่องกรอกตัวหนังสือทุกช่องวาดตัวหนังสือแยกชั้น สระล่างกับหางตัวอักษรไทยไม่โดนตัด · หัวข้อคลังหนังผู้ใหญ่มีหน้าย่อยตารางแท็ก ค้นชื่อ ความหมายไทย หรือคำญี่ปุ่น กดปุ่มหมวดไปหมวดนั้น กรองและซ่อนแท็กได้ · เลือกฟอนต์อักษรญี่ปุ่นห้าแบบกับหน้าโชว์ฟอนต์ พจนานุกรมคันจิ 13,108 ตัวมีคำแปลไทย ย้ายที่เก็บข้อมูลคลังหนังผู้ใหญ่ไปไดรฟ์อื่น (รุ่น 0.13.26) |

## สร้างและรัน

ต้องมี Node.js กับ Rust (ชุด MSVC) บน Windows

```powershell
npm install
powershell -File scripts/fetch-tools.ps1   # แตกเครื่องมือจาก vendor/ ลง src-tauri/tools/ (ต้องมีไฟล์บีบอัดใน vendor ก่อน ดู vendor/README.md)
npm run tauri dev                          # เปิดแบบทดสอบ
npm run tauri build                        # สร้างตัวติดตั้ง
```

เทสฝั่ง Rust

```powershell
node scripts/make-test-media.mjs           # สร้างไฟล์ทดสอบลง test-media/ ก่อน
cd src-tauri; cargo test
```

ตัวตรวจผ่านโปรแกรมจริงอยู่ใน `scripts/check-*.mjs` คุยกับโปรแกรมทาง CDP (เปิดด้วย `scripts/dev-app.ps1` ก่อน) · `check-sizes.mjs` ไล่ทุกหน้าที่ขนาดหน้าต่างของจอ 1080 กับ 2K ([ผังขนาดจอ](docs/mockups/window-sizes.html))

### ตรวจหน้าจอโดยไม่เปิดโปรแกรม (ระบบจำลองหน้าโปรแกรมบนเว็บ)

ใช้ได้ทั้งบน Windows และบนเครื่อง Linux ที่มี Chromium กับ Playwright ไม่ต้องสร้างโปรแกรม ไม่ต้องมีเครื่องมือภายนอก
หน้าจอจริงทั้งโปรแกรม (`src/main.tsx`) เปิดใน `docs/mockups/theme-live-app.html` ซึ่งแทนฝั่ง Rust ด้วยข้อมูลตัวอย่าง

```bash
npm install
node scripts/web-shots.mjs /ที่เก็บ/ภาพก่อน      # ถ่าย 48 สภาพ × 2 ขนาดจอ (1280 × 800 กับ 1920 × 1032) เปิด vite เองถ้ายังไม่เปิด
node scripts/web-shots.mjs /ที่เก็บ/ภาพหลัง
node scripts/web-diff.mjs /ที่เก็บ/ภาพก่อน /ที่เก็บ/ภาพหลัง   # เทียบทีละจุดภาพ ทำภาพวงจุดที่ต่าง
```

ตรึงเวลา ปิดภาพเคลื่อนไหว โหลดฟอนต์ครบก่อนถ่าย ถ่ายสองรอบได้ภาพตรงกันทุกจุดภาพ · ภาพพิสูจน์เฉพาะหน้าจอ ฝั่ง Rust เป็นข้อมูลจำลอง
เลือกขนาดจอด้วย `SIZES=1280x800` เลือกภาพด้วยอาร์กิวเมนต์ที่สอง (ชื่อภาพคั่นด้วยจุลภาค) ถ่ายพร้อมกันกี่หน้าต่างด้วย `JOBS`

### โครงไฟล์โค้ด (แบ่งไฟล์ BUGS ข้อ 153 เสร็จ 22 พ.ย. 2569)

ทุกหน้าอยู่โฟลเดอร์ของหน้าใน `src/pages/<ระบบ>/` · ส่วนที่ใช้หน้าเดียวอยู่ในโฟลเดอร์ของหน้า ใช้หลายหน้าอยู่ `src/components/` กับ `src/lib/`
ทางคุยกับฝั่ง Rust อยู่ `src/lib/api/` แยกตามระบบ (`index.ts` ส่งต่อทุกชื่อ) · สไตล์กลาง `src/styles/app.css` เป็นสารบัญ @import ไฟล์ใน `src/styles/app/` ตามลำดับ
ฝั่ง Rust อยู่โฟลเดอร์ตามกลุ่มใต้ `src-tauri/src/` (app cover media merge audio video subtitle ocr) · โมดูลที่ยาวเป็นโฟลเดอร์ `mod.rs` กับไฟล์ย่อย · เทสอยู่ไฟล์ของตัวเอง (`<โมดูล>_tests.rs` หรือ `tests.rs`)
ไฟล์โค้ดเป้าไม่เกิน 600 บรรทัดไม่นับเทส ตัวเฝ้า `npm run check:size` (`scripts/file-size.mjs`) ต่อเข้าตัวเตือนก่อน commit ของ git `.githooks/pre-commit` ตั้งเองตอน `npm install` เตือนอย่างเดียว ไม่กัน commit ไฟล์ที่แตะแล้วโดนเตือน แบ่งตามความหมายในงานนั้นเลย · ข้อยกเว้นพร้อมเหตุผลอยู่ `scripts/file-size-allow.json`
ตัวนับบรรทัดโค้ด `npm run stats:lines` (`scripts/line-stats.mjs`) นับทุก commit แยกโค้ดจริง คอมเมนต์ บรรทัดว่าง 9 กลุ่ม `npm run dev` กับ `npm run build` นับเองทุกครั้ง ผลแสดงในหน้าตั้งค่าหัวข้อบรรทัดโค้ด · ตัวตรวจ `node scripts/check-line-stats.mjs --ui` · แผน [docs/PLAN-2026-11-27-นับบรรทัด.md](docs/PLAN-2026-11-27-นับบรรทัด.md)
แนวทางวางไฟล์เต็มอยู่ CLAUDE.md หัวข้อแนวทางวางไฟล์ · แผนกับผลทุกขั้นอยู่ `docs/PLAN-2026-11-22-แบ่งไฟล์.md`
คู่มือการทำงานของ Claude (สกิล) ของเจ้าของงาน 28 ตัวอยู่ `.claude/skills/` คัดลอกจากสกิลกลางบนเครื่องของเจ้าของงาน ให้ทุกเครื่องที่เปิดโปรเจกต์อ่านได้ · ค่าตั้งส่วนตัวใน `.claude/` ไม่ขึ้น git · ตัวกัน Claude ตอบเป็นภาษาอังกฤษอยู่ `scripts/hooks/thai-reply-guard.mjs` ผูกใน `.claude/settings.json` ทำงานก่อนใช้เครื่องมือกับก่อนจบคำตอบ เครื่องที่มีตัวเดียวกันในโฟลเดอร์บ้านแล้วตัวนี้หลบให้เอง ตรวจด้วย `node scripts/check-thai-reply-guard.mjs` · สกิลตรวจโค้ด Rust ที่ให้ Gemini (Antigravity) ใช้อยู่ `.agents/skills/rust-review/` รายงานที่ได้อยู่ `docs/review/REVIEW-*.md` พร้อมผลประเมินของ Claude ที่หัวไฟล์

## เครื่องมือที่ใช้

โปรแกรมเรียกเครื่องมือภายนอกเป็นตัวโปรแกรมแยก ไม่ได้รวมโค้ดเข้ามา · ไฟล์บีบอัดไม่ขึ้น git รายชื่อ แหล่ง รุ่น และค่า SHA-256 อยู่ใน [vendor/README.md](vendor/README.md) · ข้อความสัญญาอนุญาตเต็มอยู่ใน [src-tauri/tools/licenses/](src-tauri/tools/licenses/)

- MKVToolNix (mkvmerge mkvextract) · GPL v2
- FFmpeg ffprobe · ชุด full ของ gyan.dev (GPL) พร้อมไฟล์น้ำหนักของ nnedi3 (GPLv2)
- MediaInfo · BSD
- ตัวแปลงเสียง flac opusenc LAME WavPack Monkey's Audio TAK
- libheif (heif.dll) กับ x265 libde265 aom dav1d libsharpyuv สำหรับบันทึกรูปกราฟเป็น HEIC · LGPL GPL BSD ตามแต่ละตัว · โปรแกรมเรียก DLL นี้ตรง
- libmpv (libmpv-2.dll) ตัวเล่นหนังในหน้าแก้ซับ · GPL รุ่น 2 ขึ้นไป · โปรแกรมเรียก DLL นี้ตรง ไม่มีไฟล์ก็เล่นแบบ Aegisub แทน
- JoyTag โมเดลดูภาพของ AI แนะนำช่วง · Apache-2.0
- gifski สำหรับทำภาพเคลื่อนไหว GIF จากฉากในหนัง · AGPLv3 เรียกเป็นไฟล์แยก
- SUPer BDSup2Sub++ และ SeConv ของ Subtitle Edit สำหรับส่งออก PGS แปลงซับภาพ และส่งออกผล OCR เป็นซับชนิดอื่น · GPLv3 Apache-2.0 MIT ตามแต่ละตัว
- ระบบ OCR ซับรูป ONNX Runtime กับโมเดล PaddleOCR · Tesseract 5.5.3 กับชุดภาษา eng tha jpn jpn_vert osd · พจนานุกรม Hunspell · ฐาน nOCR Binary OCR และรายการแก้คำของ Subtitle Edit · MIT Apache-2.0 และตามแต่ละชุด

## ขอบคุณ

Medikammer พัฒนาขึ้นได้ด้วยผลงานของโครงการและผู้พัฒนาต่อไปนี้ ขอขอบคุณทุกท่าน รายการเดียวกันนี้อยู่ในหน้าตั้งค่า หัวข้อขอบคุณ

### ไอเดียและหน้าตา

ดูเป็นแบบแล้วเขียนเอง ไม่ได้ใช้โค้ดของโปรแกรมเหล่านี้

| โครงการ | รุ่น | ใช้ทำอะไรใน Medikammer | สัญญา | เว็บไซต์ |
|---|---|---|---|---|
| Bitrate Viewer | 2.3 | หน้าบิตเรตวิดีโอ หน้าตา สี วิธีคิด 4 แบบ ซูม เส้นค่าเฉลี่ย | ไอเดีย | [videohelp.com/software/Bitrate-Viewer](https://www.videohelp.com/software/Bitrate-Viewer) |
| Spek | 0.8.5 | หน้าวิเคราะห์ในกราฟเสียง หน้าตากราฟกับการบันทึกเป็นรูป | ไอเดีย | [github.com/alexkay/spek](https://github.com/alexkay/spek) |
| FFBitrateViewer | 0.9.7.2 | วิธีอ่านบิตเรตด้วย ffprobe ทีละแพ็กเก็ต ในหน้าบิตเรต | ไอเดีย · MIT | [github.com/fifonik/FFBitrateViewer](https://github.com/fifonik/FFBitrateViewer) |
| gMKVExtractGUI | 2.15.0 | วิธีแยกไฟล์ในหน้าเสียงและซับ ทั้งแท็ก Chapter แบบ OGM CUE sheet และเวลาของเฟรม ดีเลย์ในชื่อไฟล์ รูปแบบชื่อไฟล์ และแยกหลายไฟล์ · อ่านซอร์สแล้วเขียนเอง | ไอเดีย · Unlicense | [github.com/Gpower2/gMKVExtractGUI](https://github.com/Gpower2/gMKVExtractGUI) |
| Audacity | 4.0.2 | รูปคลื่นแบบ Audacity ในกราฟเสียง | ไอเดีย | [audacityteam.org](https://audacityteam.org) |
| Jellyfin | 10.10 | ภาพเล็กตอนชี้เส้นเวลาหน้าดูหนัง ถอดคีย์เฟรมทั้งเรื่องล่วงหน้าเบื้องหลังครั้งเดียว (trickplay) | ไอเดีย · GPL-2.0 | [jellyfin.org](https://jellyfin.org) |
| Kodi | 21.3 | ชื่อไฟล์รูปลงท้าย -poster กับ -landscape ในหน้าจับคู่ปก | ไอเดีย | [kodi.tv](https://kodi.tv) |
| slow.pics | | การสลับภาพที่จุดเดียวกันในหน้าเทียบเฟรม | ไอเดีย | [slow.pics](https://slow.pics) |
| comp ของ McBaws | | วิธีเลือกเฟรมมืด สว่าง และเคลื่อนไหวเร็วในหน้าเทียบเฟรม | ไอเดีย, GPLv3 | [github.com/McBaws/comp](https://github.com/McBaws/comp) |
| JET Encoding Guide | | วิธีเทียบเฟรมให้ยุติธรรมในหน้าเทียบเฟรม | ไอเดีย, CC BY-NC 4.0 | [JET-guide](https://jaded-encoding-thaumaturgy.github.io/JET-guide) |
| ab-av1 | 0.12.0 | วิธีลองฉากสั้นแล้วหา crf ให้ได้คะแนนที่ตั้งไว้ในหน้า encode | ไอเดีย, MIT | [github.com/alexheretic/ab-av1](https://github.com/alexheretic/ab-av1) |
| vid_dup_finder_lib | 0.4.0 | วิธีเทียบลายมืดสว่างของภาพที่ใช้หาหนังซ้ำในหน้าตรวจไฟล์ | ไอเดีย, MIT หรือ Apache-2.0 | [github.com/Farmadupe/vid_dup_finder_lib](https://github.com/Farmadupe/vid_dup_finder_lib) |
| Claude Desktop | 4.23118.0 | รูปแบบเมนูหัวข้อของหน้าตั้งค่า | ไอเดีย | [claude.ai](https://claude.ai) |

### ธีมสีของผังไฟล์

ใช้ชุดสีกับหน้าตาเป็นแบบในหน้าผังไฟล์ แล้วเขียนเอง ไม่ได้ใช้โค้ดของโปรแกรมเหล่านี้

| โครงการ | รุ่น | ใช้ทำอะไรใน Medikammer | สัญญา | เว็บไซต์ |
|---|---|---|---|---|
| GitHub Primer | | ธีม GitHub เข้ม กับธีม Markdown ขาวและเข้ม | ชุดสี, MIT | [github.com/primer/primitives](https://github.com/primer/primitives) |
| Neovim กับ nvim-tree | | หน้าตาของธีม Neovim สองแบบ กับธีม nvim-tree ดำ | ไอเดีย, Apache 2.0, GPLv3 | [neovim.io](https://neovim.io) [github.com/nvim-tree/nvim-tree.lua](https://github.com/nvim-tree/nvim-tree.lua) |
| Tokyo Night | | ชุดสีของธีม Neovim น้ำเงิน | ชุดสี, Apache 2.0 | [github.com/folke/tokyonight.nvim](https://github.com/folke/tokyonight.nvim) |
| VS Code | | ธีม VS Code แบบแผง Explorer | ชุดสี, MIT | [github.com/microsoft/vscode](https://github.com/microsoft/vscode) |
| IntelliJ IDEA ของ JetBrains | | ธีม JetBrains Darcula แบบแผง Project | ชุดสี | [github.com/JetBrains/intellij-community](https://github.com/JetBrains/intellij-community) |
| Monokai | | ชุดสีของธีม Sublime Monokai ออกแบบโดย Wimer Hazenberg | ชุดสี | [monokai.pro](https://monokai.pro) |
| Dracula | | ชุดสีของธีม Dracula | ชุดสี, MIT | [draculatheme.com](https://draculatheme.com) |
| Nord | | ชุดสีของธีม Nord | ชุดสี, MIT | [nordtheme.com](https://www.nordtheme.com) |
| Catppuccin | | ชุดสีของธีม Catppuccin แบบ Mocha | ชุดสี, MIT | [catppuccin.com](https://catppuccin.com) |
| Gruvbox | | ชุดสีของธีม Gruvbox | ชุดสี, MIT | [github.com/morhetz/gruvbox](https://github.com/morhetz/gruvbox) |
| Solarized | | ชุดสีของธีม Solarized ขาว | ชุดสี, MIT | [ethanschoonover.com/solarized](https://ethanschoonover.com/solarized) |
| Norton Commander, Windows และ Finder | | หน้าตาของธีมหน้าต่างไฟล์และธีมเรโทร | ไอเดีย | [Norton Commander](https://en.wikipedia.org/wiki/Norton_Commander) |

### ใช้คู่กับหน้า encode

ไม่ได้แนบมากับโปรแกรม

| โครงการ | รุ่น | ใช้ทำอะไรใน Medikammer | สัญญา | เว็บไซต์ |
|---|---|---|---|---|
| AviSynth+ | 3.7.6 | เปิดสคริปต์ .avs เป็นหนังในหน้า encode ต้องลงในเครื่องเอง | ใช้ร่วม, GPLv2+ | [github.com/AviSynth/AviSynthPlus](https://github.com/AviSynth/AviSynthPlus) |
| VapourSynth | 82 | เปิดสคริปต์ .vpy เป็นหนังในหน้า encode ต้องลงในเครื่องเอง | ใช้ร่วม, LGPLv2.1+ | [github.com/vapoursynth/vapoursynth](https://github.com/vapoursynth/vapoursynth) |
| av-denoise | 0.7.0-alpha5 | ตัวลดนอยส์ด้วยการ์ดจอที่เอามาเทียบกับตัวลดนอยส์ในหน้า encode | ใช้ทดสอบ, Apache-2.0 | [github.com/ChillFish8/av-denoise](https://github.com/ChillFish8/av-denoise) |

### เครื่องมือที่แนบมาทำงานจริง

ใช้ตามสัญญาอนุญาตของแต่ละตัว ข้อความเต็มอยู่ในโฟลเดอร์ tools\licenses

| โครงการ | รุ่น | ใช้ทำอะไรใน Medikammer | สัญญา | เว็บไซต์ |
|---|---|---|---|---|
| FFmpeg | 9.1 | ถอด แปลง ตรวจไฟล์เสีย อ่านเสียงมาวาดกราฟ และอ่านบิตเรตวิดีโอ · ชุดจาก gyan.dev · ไอคอนจาก Icons8 | GPLv3 | [ffmpeg.org](https://ffmpeg.org) |
| Chromaprint | | ลายนิ้วมือเสียงที่ใช้หาเพลงเปิดเพลงปิดในหน้าดูหนัง อยู่ใน ffmpeg ที่แนบ | ใน ffmpeg, LGPLv2.1 | [github.com/acoustid/chromaprint](https://github.com/acoustid/chromaprint) |
| nnedi3 | 12 | ไฟล์น้ำหนักที่ตัวกรอง nnedi ของ FFmpeg ต้องอ่าน ใช้รวมภาพสลับเส้นในหน้า encode · ตัวกรองต้นฉบับของ tritical ชุดของ dubhater | GPLv2 | [github.com/dubhatervapoursynth/vapoursynth-nnedi3](https://github.com/dubhatervapoursynth/vapoursynth-nnedi3) |
| MKVToolNix | 103.0 | ห่อเป็น MKV แนบปก แยกแทร็ก | GPLv2 | [mkvtoolnix.download](https://mkvtoolnix.download) |
| MediaInfo | 26.12 | รายละเอียดไฟล์ | BSD-2 | [mediaarea.net](https://mediaarea.net) |
| FLAC | 1.5.0 | แปลงเสียง FLAC | GPLv2 · BSD | [xiph.org/flac](https://xiph.org/flac) |
| LAME กับ libmpg123 | 4.1 | แปลงเสียง MP3 · ชุดจาก RareWares | LGPL | [lame.sourceforge.io](https://lame.sourceforge.io) |
| opus-tools | 0.2 · libopus 1.6.1 | แปลงเสียง Opus · ชุดจาก RareWares | BSD-2 | [opus-codec.org](https://opus-codec.org) |
| WavPack | 5.9.0 | แปลงเสียง WavPack | BSD-3 | [wavpack.com](https://wavpack.com) |
| qaac กับ refalac | 3.09 | แปลงเสียง AAC ด้วยตัวของ Apple (ต้องติดตั้ง iTunes เอง) กับ ALAC · แนบมากับโปรแกรม | Public Domain · ALAC Apache 2.0 | [github.com/nu774/qaac](https://github.com/nu774/qaac) |
| Monkey's Audio | 13.73 | แปลงเสียง APE | BSD-3 | [monkeysaudio.com](https://monkeysaudio.com) |
| TAK | 2.3.3 | แปลงเสียง TAK · แนบไฟล์เดิมทั้งชุด | ฟรีใช้ส่วนตัว | [thbeck.de/Tak](https://thbeck.de/Tak) |
| libheif กับ libde265 | 1.23.7 · 1.1.3 | บันทึกรูปกราฟเป็น HEIC · ชุดจาก conda-forge | LGPLv3 | [github.com/strukturag/libheif](https://github.com/strukturag/libheif) |
| x265 | 3.5 | เข้ารหัสภาพใน HEIC | GPLv2 | [bitbucket.org/multicoreware/x265_git](https://bitbucket.org/multicoreware/x265_git) |
| aom · dav1d · libsharpyuv | 3.15.3 · 1.5.4 · 1.6.0 | ไฟล์ที่ libheif ต้องใช้ | BSD | [aomedia.org](https://aomedia.org) · [videolan.org](https://videolan.org) · [chromium.googlesource.com/webm/libwebp](https://chromium.googlesource.com/webm/libwebp) |
| Visual C++ Runtime | 14.51 | ไฟล์ที่ libheif ต้องใช้ · ของ Microsoft | ข้อตกลง MS | [microsoft.com](https://microsoft.com) |
| SUPer | 0.3.0 | ตัวสร้าง PGS แบบมาตรฐาน Blu-ray ที่เลือกได้ในหน้าต่างส่งออก PGS · ข้างในมี libimagequant ช่วยลดสี | GPLv3 | [github.com/cubicibo/SUPer](https://github.com/cubicibo/SUPer) |
| gifski | 1.34.0 | ทำภาพเคลื่อนไหว GIF จากฉากในหนัง | AGPLv3 | [github.com/ImageOptim/gifski](https://github.com/ImageOptim/gifski) |
| BDSup2Sub++ | 1.0.5 | แปลงซับภาพเป็นซับภาพในหน้าต่างแปลงซับภาพ ทั้ง PGS VobSub และ BDN XML พร้อมย่อขยาย เปลี่ยนอัตราเฟรม เลื่อนเวลา ย้ายตำแหน่ง และตั้งจานสี · หน้าตาของหน้าต่างยกกลุ่มตัวเลือกมาจาก BDSup2Sub · ข้างในรวม Qt ไว้ในตัว | Apache-2.0 (Qt LGPL) | [github.com/TheGreatMcPain/BDSup2SubPlusPlus](https://github.com/TheGreatMcPain/BDSup2SubPlusPlus) |
| Subtitle Edit | 5.4.0 | ระบบ OCR ซับรูปแปลวิธีจากซอร์สเป็น Rust (nOCR Binary OCR ตัวแก้คำ คำที่ไม่รู้จัก หน้าต่างสอน ตรวจบรรทัด ฝึกจากฟอนต์ ส่งออก) ใส่ประกาศลิขสิทธิ์เดิมไว้หัวไฟล์ แนบฐาน nOCR Binary OCR และรายการแก้คำของ Subtitle Edit · ตัวแปลง SeConv เป็นตัวสร้าง PGS ตัวที่สาม ตัวสำรองตอนแปลงซับภาพ และส่งออกผล OCR เป็นซับชนิดอื่น · และเป็นต้นแบบวิธีฝัง mpv ไว้ในหน้าต่างโปรแกรมเพื่อเล่นหนังในหน้าแก้ซับ | MIT | [github.com/SubtitleEdit/subtitleedit](https://github.com/SubtitleEdit/subtitleedit) |
| PaddleOCR | – | โมเดล PP-OCRv6 กับ PP-OCRv5 อ่านซับรูปเป็นตัวหนังสือในหน้า OCR ทำงานในเครื่อง ไม่ส่งภาพออกเน็ต · แนบมาเฉพาะอังกฤษ ญี่ปุ่น จีน ไทย ภาษาอื่นเก้าภาษากดโหลดในโปรแกรม ตรวจค่า SHA-256 ก่อนใช้ · ชุด ONNX จาก Hugging Face ของ PaddlePaddle | Apache-2.0 | [github.com/PaddlePaddle/PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR) |
| JoyTag | – | โมเดลดูภาพของ AI แนะนำช่วงในหน้าติดแท็ก บอกว่าช่วงไหนน่าจะเป็นท่าอะไร ทำงานในเครื่อง ไม่ส่งภาพออกเน็ต · แนบมากับโปรแกรม | Apache-2.0 | [huggingface.co/fancyfeast/joytag](https://huggingface.co/fancyfeast/joytag) |
| whisper.cpp | – | ฟังคำพูดภาษาญี่ปุ่นให้ AI แนะนำช่วง ใช้โมเดล anime-whisper กับ kotoba-whisper · กดโหลดในโปรแกรม ตรวจค่า SHA-256 ก่อนใช้ | MIT, Apache-2.0 | [github.com/ggml-org/whisper.cpp](https://github.com/ggml-org/whisper.cpp) |
| AST | – | แยกชนิดเสียงให้ AI แนะนำช่วง ชุด ONNX ของ Xenova · กดโหลดในโปรแกรม ตรวจค่า SHA-256 ก่อนใช้ | BSD-3-Clause | [github.com/YuanGongND/ast](https://github.com/YuanGongND/ast) |
| ONNX Runtime | 1.32.0 | ตัวรันโมเดล PaddleOCR ในเครื่อง | MIT | [onnxruntime.ai](https://onnxruntime.ai) |
| Tesseract | 5.5.3 | ตัวอ่าน OCR อีกตัวในหน้า OCR พร้อมชุดภาษา eng tha jpn jpn_vert osd แบบ best · ชุดเดียวกับที่ Subtitle Edit ใช้ | Apache-2.0 | [github.com/tesseract-ocr/tesseract](https://github.com/tesseract-ocr/tesseract) |
| Hunspell | – | พจนานุกรมตรวจคำที่ไม่รู้จักในหน้า OCR ทั้ง en_US en_GB และ th_TH · ชุดจาก LibreOffice | ตามแต่ละชุด | [github.com/LibreOffice/dictionaries](https://github.com/LibreOffice/dictionaries) |
| mpv (libmpv) | 0.42.0 · ชุด 20261111 | เล่นหนังในหน้าแก้ซับ ถอดภาพด้วยการ์ดจอ วาดซับ ASS ครบทุกแท็ก · ชุดจาก shinchiro (mpv-winbuild-cmake) | GPLv2 ขึ้นไป | [mpv.io](https://mpv.io) |

### ใช้สร้างโปรแกรม

ซอร์สโค้ดของห้องสมุดเหล่านี้รวมอยู่ในตัวโปรแกรมตอนสร้าง · รายชื่อ crate (ห้องสมุด Rust) ทุกตัวพร้อมสัญญาอยู่ใน src-tauri/tools/licenses/THIRD-PARTY-Rust.txt

| โครงการ | รุ่น | ใช้ทำอะไรใน Medikammer | สัญญา | เว็บไซต์ |
|---|---|---|---|---|
| Claude | – | ตัวช่วยเขียนโปรแกรม · Claude Code กับโมเดล Claude Opus 5.5 ของ Anthropic | Anthropic | [claude.com/claude-code](https://claude.com/claude-code) |
| Aegisub | 3.5.1 | หน้าแก้ซับ แปลวิธีจากซอร์สเป็น Rust กับ TypeScript (อ่านเขียน ASS SRT ตั้งเวลา เวลาเฟรม คลื่นเสียง แถบเลื่อน เครื่องมือบนภาพ คุณสมบัติสคริปต์) ใส่ประกาศลิขสิทธิ์เดิมไว้หัวไฟล์ | BSD · ISC | [aegisub.org](https://aegisub.org) |
| Rust | 1.100.1 | ฝั่งหลังบ้านทั้งหมด อ่านไฟล์ เรียกเครื่องมือ เขียนไฟล์ · รุ่นที่ใช้สร้างโปรแกรม | MIT · Apache-2.0 | [rust-lang.org](https://www.rust-lang.org) |
| Tauri | 2.13.1 | โครงโปรแกรมบน Windows | MIT · Apache-2.0 | [tauri.app](https://tauri.app) |
| TypeScript | 7.1.2 | ภาษาที่เขียนหน้าจอทั้งหมด | Apache-2.0 | [typescriptlang.org](https://typescriptlang.org) |
| Vite | 8.4.4 | ตัวสร้างหน้าจอ รวมไฟล์ตอนสร้างโปรแกรม | MIT | [vite.dev](https://vite.dev) |
| React | 19.3.1 | หน้าจอทั้งหมด | MIT | [react.dev](https://react.dev) |
| image (Rust) | 0.25.10 | อ่าน ครอป และเข้ารหัสรูป | MIT · Apache-2.0 | [github.com/image-rs/image](https://github.com/image-rs/image) |
| kham | 0.8.2 | ตัดคำไทยให้หน้า OCR ชี้คำไทยที่อ่านผิด | MIT · Apache-2.0 | [github.com/preedep/kham](https://github.com/preedep/kham) |
| nlpo3 | 1.4.0 | ตัวตัดคำไทยของทีม PyThaiNLP เลือกแทน kham ได้ | Apache-2.0 | [github.com/PyThaiNLP/nlpo3](https://github.com/PyThaiNLP/nlpo3) |
| Lucide | 1.94.0 | ไอคอนทุกปุ่มทั้งโปรแกรม (ตั้งต้น) | ISC | [lucide.dev](https://lucide.dev) |
| Chart.js | 4.6.3 | กราฟในหน้าแดชบอร์ดนักแสดง | MIT | [chartjs.org](https://www.chartjs.org) |
| three.js | 0.188.0 | หุ่นสามมิติในหน้าแดชบอร์ดนักแสดง | MIT | [threejs.org](https://threejs.org) |
| Woman Dress 2 | - | ผู้หญิงในหน้าแดชบอร์ดนักแสดง โดย Ali Şahan Yalçın ปรับท่าแขน กระโปรง สีเสื้อ และยืดหดตามสัดส่วน | CC BY 4.0 | [sketchfab.com](https://sketchfab.com/3d-models/woman-dress-2-750b068dfbcf4a27932ea3d3f742ab9b) |
| MakeHuman | 1.3.0 | ปั้นหุ่นรุ่นแรกของหน้าแดชบอร์ด (โมเดลที่ส่งออกเป็นสาธารณสมบัติ) | CC0 | [makehumancommunity.org](https://static.makehumancommunity.org) |
| jpn-atlas | 1.0.2 | เส้นแบ่ง 47 จังหวัดของแผนที่บ้านเกิด | BSD-3-Clause | [github.com/sugi2000/jpn-atlas](https://github.com/sugi2000/jpn-atlas) |
| crate (ห้องสมุด Rust) อื่น ๆ | – | serde อ่านเขียนข้อมูล · qcms แปลงสีรูป · jpeg-encoder · sha2 md-5 sha1 crc32fast คิดค่า hash · windows-sys · ort 2.0.0-rc.13 เรียก ONNX Runtime · spellbook 0.3.5 อ่านพจนานุกรม Hunspell (MPL-2.0 ซอร์สที่ [github.com/helix-editor/spellbook](https://github.com/helix-editor/spellbook)) · fancy-regex 0.20.2 นิพจน์ของรายการแก้คำ OCR | MIT · Apache-2.0 · MPL-2.0 | [crates.io](https://crates.io) |
| ฟอนต์ Sarabun | – | ตัวหนังสือทั้งโปรแกรม · Cadson Demak · ชุดจาก Fontsource | OFL | [fonts.google.com/specimen/Sarabun](https://fonts.google.com/specimen/Sarabun) |
| ฟอนต์ Fraunces | – | ฟอนต์ชื่อโปรแกรม Medikammer ตั้งต้น · Undercase Type · ชุดแบบปรับแกนจาก Fontsource | OFL | [fonts.google.com/specimen/Fraunces](https://fonts.google.com/specimen/Fraunces) |
| ฟอนต์ Gloock | – | ฟอนต์ชื่อโปรแกรมที่เลือกได้ · Duarte Pires · ชุดจาก Fontsource | OFL | [fonts.google.com/specimen/Gloock](https://fonts.google.com/specimen/Gloock) |
| ฟอนต์ DM Serif Display | – | ฟอนต์ชื่อโปรแกรมที่เลือกได้ · Colophon Foundry · ชุดจาก Fontsource | OFL | [fonts.google.com/specimen/DM+Serif+Display](https://fonts.google.com/specimen/DM+Serif+Display) |
| ฟอนต์ Roboto | – | รหัสเรื่องในหน้าตรวจทานปก · Christian Robertson · ชุดจาก Fontsource | OFL | [fonts.google.com/specimen/Roboto](https://fonts.google.com/specimen/Roboto) |
| ฟอนต์ Roboto Mono | – | ชื่อไฟล์ในกล่องรายละเอียดของผังไฟล์ · Christian Robertson · ชุดจาก Fontsource | OFL | [fonts.google.com/specimen/Roboto+Mono](https://fonts.google.com/specimen/Roboto+Mono) |
| ฟอนต์ Inter | – | ผังไฟล์ธีม JetBrains Darcula กับ Finder · Rasmus Andersson · ชุดจาก Fontsource | OFL | [fonts.google.com/specimen/Inter](https://fonts.google.com/specimen/Inter) |
| ฟอนต์ DejaVu Sans Mono | – | ผังไฟล์ธีม Terminal · ทีม DejaVu ดัดแปลงจาก Bitstream Vera · ชุดจาก Fontsource | Bitstream Vera | [dejavu-fonts.github.io](https://dejavu-fonts.github.io/) |
| ฟอนต์ Cascadia Mono | – | ผังไฟล์ธีม Neovim · Aaron Bell · ชุดจาก Fontsource | OFL | [fonts.google.com/specimen/Cascadia+Mono](https://fonts.google.com/specimen/Cascadia+Mono) |
| ฟอนต์ VT323 | – | ผังไฟล์ธีมจอเขียว · Peter Hull · ชุดจาก Fontsource | OFL | [fonts.google.com/specimen/VT323](https://fonts.google.com/specimen/VT323) |
| ฟอนต์ IBM VGA 8x16 | 2.2 | ผังไฟล์ธีม Norton Commander · VileR จาก The Ultimate Oldschool PC Font Pack | CC BY-SA 4.0 | [int10h.org/oldschool-pc-fonts](https://int10h.org/oldschool-pc-fonts/) |
| ฟอนต์ Segoe UI Consolas Tahoma Microsoft Sans Serif | – | ผังไฟล์ธีม VS Code CMD และ Windows · ใช้ตัวที่มากับ Windows ไม่ได้แนบไฟล์ | ข้อตกลง MS | [learn.microsoft.com/typography/font-list](https://learn.microsoft.com/typography/font-list/segoe-ui) |
| ฟอนต์ Yu Gothic | – | อักษรญี่ปุ่นทั้งโปรแกรมตั้งต้น · JIYUKOBO · ใช้ตัวที่มากับ Windows ไม่ได้แนบไฟล์ | ข้อตกลง MS | [learn.microsoft.com](https://learn.microsoft.com/typography/font-list/yu-gothic) |
| ฟอนต์ Zen Kaku Gothic New | – | ฟอนต์อักษรญี่ปุ่นที่เลือกได้ · Yoshimichi Ohira · ชุดจาก Fontsource | OFL | [fonts.google.com/specimen/Zen+Kaku+Gothic+New](https://fonts.google.com/specimen/Zen+Kaku+Gothic+New) |
| ฟอนต์ IBM Plex Sans JP | – | ฟอนต์อักษรญี่ปุ่นที่เลือกได้ · IBM · ชุดจาก Fontsource | OFL | [fonts.google.com/specimen/IBM+Plex+Sans+JP](https://fonts.google.com/specimen/IBM+Plex+Sans+JP) |
| ฟอนต์ Shippori Mincho | – | ฟอนต์อักษรญี่ปุ่นที่เลือกได้ · FONTDASU · ชุดจาก Fontsource | OFL | [fonts.google.com/specimen/Shippori+Mincho](https://fonts.google.com/specimen/Shippori+Mincho) |
| ฟอนต์ Zen Old Mincho | – | ฟอนต์อักษรญี่ปุ่นที่เลือกได้ · Yoshimichi Ohira · ชุดจาก Fontsource | OFL | [fonts.google.com/specimen/Zen+Old+Mincho](https://fonts.google.com/specimen/Zen+Old+Mincho) |
| ไอคอนในหน้านี้ | – | Simple Icons กับ SVG Logos (CC0) · Icons8 · Wikimedia Commons · ไอคอนจากตัวโปรแกรมของแต่ละโครงการ | ตามแต่ละรูป | [simpleicons.org](https://simpleicons.org) · [icons8.com](https://icons8.com) · [commons.wikimedia.org](https://commons.wikimedia.org) |

### เทสและดูแลโค้ด Rust

ฝั่งหลังบ้านที่ทำงานกับไฟล์ ใช้ตอนเขียนโปรแกรมเท่านั้น ไม่ได้แนบไปกับตัวโปรแกรม

| โครงการ | รุ่น | ใช้ทำอะไรใน Medikammer | สัญญา | เว็บไซต์ |
|---|---|---|---|---|
| clippy กับ rustfmt | – | จับโค้ด Rust ที่น่าสงสัย และจัดบรรทัดให้เป็นแบบเดียวกัน มากับ Rust | MIT · Apache-2.0 | [github.com/rust-lang/rust-clippy](https://github.com/rust-lang/rust-clippy) |
| proptest | 1.12.0 | สุ่มข้อมูลแปลก ๆ ให้ตัวอ่านไฟล์ฝั่ง Rust | MIT · Apache-2.0 | [github.com/proptest-rs/proptest](https://github.com/proptest-rs/proptest) |
| cargo-nextest | 0.9.154 | รันเทส Rust แยกทีละข้อ และบอกว่าข้อไหนช้า | MIT · Apache-2.0 | [nexte.st](https://nexte.st/) |
| cargo-llvm-cov | 0.9.4 | บอกว่าโค้ด Rust ส่วนไหนเทสยังไม่เคยวิ่งผ่าน | MIT · Apache-2.0 | [github.com/taiki-e/cargo-llvm-cov](https://github.com/taiki-e/cargo-llvm-cov) |
| cargo-mutants | 27.1.0 | แกล้งแก้โค้ดให้ผิด ดูว่าเทสจับได้ไหม | MIT | [mutants.rs](https://mutants.rs/) |
| cargo-audit | 0.23.0 | เช็กช่องโหว่ของห้องสมุด Rust | MIT · Apache-2.0 | [rustsec.org](https://rustsec.org/) |
| cargo-deny | 0.22.3 | เช็กสัญญาและที่มาของห้องสมุด Rust | MIT · Apache-2.0 | [github.com/EmbarkStudios/cargo-deny](https://github.com/EmbarkStudios/cargo-deny) |
| cargo-machete | 0.10.1 | หาห้องสมุด Rust ที่ไม่มีใครเรียกใช้ | MIT | [github.com/bnjbvr/cargo-machete](https://github.com/bnjbvr/cargo-machete) |

### เทสและดูแลโค้ดหน้าจอ

TypeScript กับ CSS ใช้ตอนเขียนโปรแกรมเท่านั้น

| โครงการ | รุ่น | ใช้ทำอะไรใน Medikammer | สัญญา | เว็บไซต์ |
|---|---|---|---|---|
| Prettier | 3.10.3 | จัดบรรทัดโค้ดหน้าจอให้เป็นแบบเดียวกัน | MIT | [prettier.io](https://prettier.io/) |
| oxlint | 1.98.0 | จับโค้ดหน้าจอที่น่าสงสัย | MIT | [oxc.rs](https://oxc.rs/) |
| Playwright | 1.66.1 | เปิดหน้าจอจำลองแล้วกดตรวจเองทีละหน้า | Apache-2.0 | [playwright.dev](https://playwright.dev/) |
| Vitest | 5.1.2 | รันเทสตัวคิดของหน้าจอ เช่น เวลาเฟรม | MIT | [vitest.dev](https://vitest.dev/) |
| fast-check | 5.0.1 | สุ่มข้อมูลแปลก ๆ ให้ตัวคิดเวลาเฟรมฝั่งหน้าจอ | MIT | [fast-check.dev](https://fast-check.dev/) |
| knip | 6.56.2 | หาไฟล์และฟังก์ชันหน้าจอที่ไม่มีใครเรียกใช้ | ISC | [knip.dev](https://knip.dev/) |

### เทสและดูแลโค้ดทั้งสองฝั่ง

ใช้กับทั้ง Rust และหน้าจอ

| โครงการ | รุ่น | ใช้ทำอะไรใน Medikammer | สัญญา | เว็บไซต์ |
|---|---|---|---|---|
| just | 1.59.0 | รวมคำสั่งตรวจหลายตัวไว้ในคำสั่งเดียว | CC0 | [github.com/casey/just](https://github.com/casey/just) |
| jscpd | 5.4.4 | หาโค้ดที่เขียนซ้ำกันหลายที่ | MIT | [jscpd.dev](https://jscpd.dev/) |
| typos | 1.53.0 | หาคำอังกฤษที่สะกดผิดในโค้ด | MIT · Apache-2.0 | [github.com/crate-ci/typos](https://github.com/crate-ci/typos) |

## สัญญาอนุญาต

Copyright (C) 2026 sirawitphaopha

Medikammer ใช้สัญญา GNU General Public License รุ่น 3 หรือใหม่กว่า (GPL-3.0-or-later) ข้อความเต็มอยู่ [LICENSE](LICENSE) · ใช้ แก้ และแจกต่อได้ คนที่แจกตัวโปรแกรมต่อต้องเปิดซอร์สโค้ดด้วยสัญญาเดียวกัน · ไม่มีการรับประกัน

เครื่องมือที่แนบมาและโค้ดที่ยกมาจากโครงการอื่นยังเป็นของเจ้าของเดิมตามสัญญาของแต่ละตัว ดูหัวข้อขอบคุณกับโฟลเดอร์ `src-tauri/tools/licenses`

## เอกสาร
- สารบัญวิกิ เรื่องไหนอยู่หน้าไหน ถึงไหนแล้ว ค้างอะไร [docs/WIKI.md](docs/WIKI.md)
- แผนจัดโครงไฟล์ตามความหมาย (BUGS ข้อ 155 · 24 พ.ย. 2569 · รุ่น 0.10.4 กับ 0.10.5) [docs/PLAN-2026-11-24-จัดโครงไฟล์.md](docs/PLAN-2026-11-24-จัดโครงไฟล์.md) รายงาน [docs/REPORT-2026-11-24-จัดโครงไฟล์.md](docs/REPORT-2026-11-24-จัดโครงไฟล์.md) ผลผู้ช่วยตรวจทาน [docs/review/จัดโครงไฟล์-2026-11-24.md](docs/review/จัดโครงไฟล์-2026-11-24.md) · หน้าจอที่เป็นคอมโพเนนต์ก้อนเดียวยาวแยกเป็นชุด hook `use<เรื่อง>.ts` กับส่วนของหน้า ไฟล์สไตล์ av.css subedit.css ocr.css เป็นสารบัญ ตัวเฝ้าขนาดไฟล์ `npm run check:size` เตือนก้อนยาวเกิน 200 บรรทัด แบบโครงอยู่ CLAUDE.md หัวข้อแนวทางวางไฟล์ · แผน OCR ซับรูปที่เสร็จแล้ว [docs/PLAN-2026-11-16-OCR.md](docs/PLAN-2026-11-16-OCR.md)

- สเปกหน้าจอ [docs/MOCKUP-SPEC.md](docs/MOCKUP-SPEC.md) · ต้นแบบ [docs/mockups/](docs/mockups/)
- หลุมทางเทคนิคกับผลที่ลองจริง [docs/TECH-REVIEW.md](docs/TECH-REVIEW.md)
- งานที่จะทำต่อ [docs/ROADMAP.md](docs/ROADMAP.md) · บั๊กที่พี่กันรายงานกับชุดแก้ [docs/BUGS.md](docs/BUGS.md) · รายงานแต่ละขั้น `docs/REPORT-*.md`
- ผลตรวจทานโค้ดทั้งโปรแกรม 12 พ.ย. 2569 [docs/AUDIT-2026-11-12.md](docs/AUDIT-2026-11-12.md) (160 ข้อ แก้แล้ว 6 ข้อ)
