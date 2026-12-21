# รายงานแปลงตัวแปลงชื่อนักแสดงเป็น Rust สามรุ่น

> BUGS ข้อ 943.5 943.6 · แผน docs/PLAN-2026-12-21-ตัวแปลงชื่อเป็น-Rust.md · 21 ธ.ค. 2569
> โมดูล `src-tauri/src/app/javmeta/namekit/` ไม่เรียกค่าตั้งหรือหน้าต่างของโปรแกรม แยกเป็นเครตได้ภายหลัง

## โครงไฟล์

| ไฟล์ | หน้าที่ |
|---|---|
| `mod.rs` | คำสั่ง `jav_name_reading` แปลงหนึ่งคนตามรุ่น · `jav_names_library` แปลงคลังทดสอบทั้งคลังเขียนผล rust-v1 ถึง rust-v3 |
| `common.rs` | ตารางคานะ เฮปเบิร์นทีละท่อน ตัวยุบเสียงยาว ตัวสะกดแบบฝรั่ง (ไฟล์ nameSpellings.json เดียวกับหน้าจอ) ชื่อตัวอังกฤษ |
| `v1.rs` | รุ่น 1 ตัวเดิมที่ commit 96a4a0b |
| `v2.rs` | รุ่น 2 う เริ่มคำใหม่ตามคันจิ ชื่อตัวอังกฤษ แบ่งตรงนามสกุล |
| `v3.rs` | รุ่น 3 ตาราง Javinizer กับตัวเดานามสกุล (ใช้ตัวอ่านชื่อของรุ่น 2) |
| `pipeline.rs` | อ่านข้อมูลทั้งคลัง รวมคำใบ้จากทุกเว็บ ชื่อในวงเล็บ รอบสองจับคู่คนที่เว็บเขียนต่าง |
| `persons.rs` | รวมเป็นรายคน ป้ายความมั่นใจ |
| `namekit_tests.rs` | เทส 9 ชุด |

## ตรวจทานว่าย้ายตรรกะครบ

| ฝั่ง TypeScript | ฝั่ง Rust | หมายเหตุ |
|---|---|---|
| kana.ts BASE YOON DIGRAPH toHira | common.rs base yoon digraph to_hira | ครบทุกตัว |
| kana.ts kanaToHepburnPart (っ ー ยุบเสียงยาว) | common.rs hepburn_part | |
| kana.ts looseRomaji (NFD ตัดเครื่องหมาย oh m ยุบเสียงยาว) | common.rs loose_romaji | NFD แทนด้วยตารางตัวมีเครื่องหมายของละตินที่เจอในชื่อ ไม่เพิ่มห้องสมุดใหม่ |
| kana.ts readingsOf SPELLINGS | v1.rs v2.rs readings_of · common.rs spellings | อ่านไฟล์ JSON เดียวกัน |
| kana.ts kanaSplit | v1.rs kana_split · v2.rs kana_split (รับคันจิ) | |
| kana.ts englishReading รุ่นเดิม | v1.rs english_reading | ไม่มีแบ่งตรงนามสกุล ตรงกับ commit 96a4a0b |
| kana.ts nameReading latinName U_START wordStarts | v2.rs name_reading u_start word_starts · common.rs latin_name | |
| kana.ts judgeName judgeByKana | ไม่ย้าย | ใช้ประเมินชื่อบนหน้าจอ ไม่ได้อยู่ในการแปลง |
| สคริปต์ parts splitParen byKanji sameName readName | pipeline.rs parts split_paren · v1 v2 by_kanji · common.rs same_name · pipeline.rs read_name | |
| สคริปต์ collect pool oldFromHints รอบสอง diff longVowel agree | pipeline.rs collect convert old_from_hints second_pass convert_one | |
| สคริปต์ ตาราง Javinizer jvName | v3.rs Javinizer parse name_of | อ่านไฟล์ CSV เดียวกับรายชื่อตั้งต้น (names_seed.rs) |
| สคริปต์ guessSurnames | v3.rs guess_surnames | |
| สคริปต์ byPerson levelOf | persons.rs summarize level_of | |
| สคริปต์ ส่วนเขียนตาราง md | ไม่ย้าย | สคริปต์ยังเขียน md จากผลของตัวเอง ฝั่ง Rust เขียน JSON ไว้เทียบ |

## ผลเทียบกับตัวแปลงเดิม

(เติมหลังรัน)
