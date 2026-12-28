# ของที่ต้องใช้ตอนทำโปรแกรมชั้นหนังจริง

โหลดเมื่อ 6 พ.ย. 2569 · จดไว้ใช้ตอนลงมือทำโปรแกรมจริง

## ซอร์สโค้ด MKVToolNix

| ไฟล์ | มาจาก | ขนาด | ค่า SHA-256 |
|---|---|---|---|
| `mkvtoolnix-source/mkvtoolnix-103.0.tar.xz` | https://mkvtoolnix.download/source.html | 11,217,068 ไบต์ (10.7 MB) | `d609bc395c409eade05d0a3a5aedd26e09739e232ed03b0f937cf8bd9448c590` |
| `mkvtoolnix-source/mkvtoolnix-103.0.tar.xz.sig` | หน้าเดียวกัน | 833 ไบต์ | ลายเซ็นของผู้พัฒนา ไว้ยืนยันว่าไฟล์ซอร์สเป็นของแท้ |

- ซอร์สโค้ดของ MKVToolNix รุ่น 103.0 สัญญาอนุญาต GPL v2 แจกฟรี
- ตรวจแล้ว ไฟล์บีบอัดครบไม่เสีย ข้างในมี 2,831 ไฟล์ ยังไม่ได้แตกไฟล์
- ยังไม่ได้เช็กลายเซ็น เพราะต้องเพิ่มกุญแจของผู้พัฒนาเข้าเครื่องก่อน
- ตอนทำโปรแกรมจริง **ไม่ต้องแก้หรือคอมไพล์ซอร์สนี้** ใช้ตัวโปรแกรมสำเร็จรูปบน Windows ในข้อ 1 ข้างล่างได้เลย ซอร์สเก็บไว้ดูวิธีทำงาน และแนบไปด้วยถ้าจะแจกโปรแกรมให้คนอื่น

## FFmpeg · พี่กันโหลดเอง (6 พ.ย. 2569)

- ไฟล์ที่ได้ชื่อ `ffmpeg-9.0.2-full_build.7z` รุ่น 9.0.2 แบบ full ขนาด 168,971,636 ไบต์ (161 MB)
- 🔴 เดิมแคลร์จดว่ารุ่น 8.1.2 ซึ่งผิด หน้าเว็บมีเลขทั้ง 8.1.2 และ 9.0.2 ลิงก์นี้ให้รุ่น 9.0.2
- พี่กันโหลดมา แล้วย้ายมาเก็บที่ `vendor/ffmpeg/ffmpeg-9.0.2-full_build.7z` (6 พ.ย. 2569) · แตกแล้วด้วย `scripts/fetch-tools.ps1` (ดูหัวข้อ ไฟล์ที่แตกแล้ว ข้างล่าง)
- ✅ เทียบแล้ว 6 พ.ย. 2569 ค่า SHA-256 กับขนาดไฟล์ตรงกับที่เว็บให้มาทุกตัว ไฟล์ครบไม่เสีย
- ลิงก์ https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-full.7z
- ค่า SHA-256 ที่เว็บให้มา `f0e46253c70dfe902bac915dfb4224f0cf1b7c6eeab9da2ccc9a5581f9a71b13` (เก็บไว้ใน `ffmpeg/ffmpeg-release-full.7z.sha256`)
- แคลร์ลองโหลดแล้ว เว็บส่งไฟล์มาช้ามากและค้างที่ 25 MB จึงหยุดและลบไฟล์ที่ค้างทิ้ง

## ไฟล์น้ำหนักของ nnedi3 · แคลร์โหลด 23 ธ.ค. 2569 (BUGS ข้อ 1074)

- พี่กันอนุญาตล่วงหน้าสำหรับระบบ encode *"ถ้ามีต้องโหลดเพิ่มจากเน็ต เราอนุญาติ"*
- ไฟล์ `nnedi3/nnedi3_weights.bin` ขนาด 13,574,928 ไบต์ SHA-256 `27f382430435bb7613deb1c52f3c79c300c9869812cfe29079432a9c82251d42` · ขนาดเดียวที่ ffmpeg ยอมรับ
- ลิงก์ https://raw.githubusercontent.com/dubhatervapoursynth/vapoursynth-nnedi3/master/src/nnedi3_weights.bin ที่เก็บเดียวกับที่คู่มือ ffmpeg ชี้ (ผู้ทำย้ายชื่อบัญชีจาก dubhater) · รหัส git ของไฟล์ `936760eab3a31a154d7924f72e698240e148d719` ตรงกับที่ GitHub ให้มา · ที่เก็บปิดแล้วที่รุ่น 12 ไฟล์ไม่เปลี่ยนอีก
- ใช้ตอนเลือก nnedi รวมภาพสลับเส้น ffmpeg มีตัวกรองแต่ไม่ได้รวมไฟล์นี้มา ไม่มีไฟล์แล้วตัวกรองเปิดไม่ได้ · สัญญา GPL รุ่น 2

## FFmpeg 9.1 · แคลร์โหลด 24 พ.ย. 2569 (BUGS ข้อ 158)

- พี่กันสั่ง *"อัปเดต เเละแก้ 156 เลย"* หลังปุ่มเช็กรุ่นในหน้าตั้งค่าบอกว่ามีรุ่นใหม่
- ไฟล์ `ffmpeg/ffmpeg-9.1-full_build.7z` ขนาด 75,452,955 ไบต์ SHA-256 `1a86f2c8b51b4990ae9a0b0f8bd4f345f5c79389d293ac3fda128a58ec507b16`
- ลิงก์ https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-full.7z ส่งต่อไป `packages/ffmpeg-9.1-full_build.7z` · ที่เก็บสำรองของผู้ทำคนเดียวกัน https://github.com/GyanD/codexffmpeg/releases/tag/9.1 (ออก 20 พ.ย. 2569) ให้ขนาดและค่า SHA-256 ตรงกัน
- เว็บ gyan.dev ส่งช้าราว 70 KB ต่อวินาทีและหน้าไฟล์ค่า hash ตอบ 503 เป็นช่วง ๆ ชุดจาก GitHub โหลดเสร็จในหนึ่งนาที
- ไฟล์บีบอัดเล็กกว่า 9.0.2 ครึ่งหนึ่ง (161 MB เป็น 72 MB) แต่ ffmpeg.exe ขนาดใกล้เดิม (227,823,104 เป็น 231,078,400 ไบต์) เป็นเรื่องการบีบอัด · ความสามารถที่สร้างมา (--enable) 9.1 มี 105 รายการ ครบทุกรายการของ 9.0.2 ที่มี 99 และเพิ่ม libastcenc libcurl liblcevc-dec libopencolorio librabbitmq vapoursynth
- ไฟล์ 9.0.2 เดิมเก็บไว้ ไม่ได้ใช้แล้ว

## MKVToolNix แบบ portable กับ MediaInfo · พี่กันโหลดเอง (6 พ.ย. 2569)

| ไฟล์ | มาจาก | ขนาด | ค่า SHA-256 ที่แคลร์คำนวณ |
|---|---|---|---|
| `mkvtoolnix/mkvtoolnix-64-bit-103.0.7z` | https://mkvtoolnix.download/windows/releases/103.0/mkvtoolnix-64-bit-103.0.7z | 31,400,293 ไบต์ (30 MB) | `01d76dbfdbd5615d9e02f69b0710d1429a902d47a98c8eee33bd884c4fcb3cbf` |
| `mediainfo/MediaInfo_CLI_26.12_Windows_x64.zip` | https://mediaarea.net/download/binary/mediainfo/26.12/MediaInfo_CLI_26.12_Windows_x64.zip (ทางการ ออก 17 ธ.ค. 2569 · แคลร์โหลด 19 ธ.ค. 2569 BUGS ข้อ 730 · ลายเซ็น MEDIAAREA.NET ใบเดียวกับรุ่นเดิม) ใช้อยู่ตัวนี้ | 5,318,309 ไบต์ (5 MB) | `a293fb47f22d1bdb9226ac13217f7862358951fed6da088ce68898e864270f17` |
| `mediainfo/MediaInfo_CLI_26.10_Windows_x64.zip` | https://mediaarea.net/download/binary/mediainfo/26.10/MediaInfo_CLI_26.10_Windows_x64.zip | 4,186,111 ไบต์ (4 MB) | `4cc94bd272903914c04f4f9a9f53a6c94b5ea6c6454cf738d29fa182c41e8a29` |

- ✅ ขนาดทั้งสองไฟล์ตรงกับที่เว็บบอกทุกไบต์ ย้ายจากโฟลเดอร์ Downloads มาเก็บที่นี่แล้ว · แตกแล้วด้วย `scripts/fetch-tools.ps1`
- สองเว็บนี้ไม่ได้ให้ค่า hash ไว้เทียบ ค่าในตารางแคลร์คำนวณเองไว้ใช้เช็กว่าไฟล์ไม่เปลี่ยนไปภายหลัง
- 🔴 ค่า SHA-256 ของไฟล์บีบอัดทุกตัวจดซ้ำไว้ใน `scripts/fetch-tools.ps1` ช่วงบนของไฟล์ (รวมค่าของ `MACDll64.dll` ที่ถอดจากตัวติดตั้ง) · เปลี่ยนรุ่นเครื่องมือเมื่อไหร่ ต้องแก้ทั้งสองที่

## ตัวแปลงเสียง · แคลร์โหลด 7 พ.ย. 2569

ใช้ในหน้าเสียงและซับ (แปลงชนิดเสียงตอนรวม) กับหน้ากราฟเสียง (โหมดแปลงเป็นคิว) · พี่กันอนุญาตตอนเริ่มแผนเสียงและซับ *"โหลดเลย / และ mp3 เอาล่าสุด ล่าสุดทุกตัว"* และเคาะแหล่ง *"ชุดที่คนในวงการทำ (แนะนำ)"* สำหรับ opusenc กับ LAME ที่ผู้พัฒนาไม่ได้ทำตัวสำหรับ Windows เอง

| ไฟล์ | มาจาก | ขนาด (ไบต์) | ค่า SHA-256 ที่แคลร์คำนวณ |
|---|---|--:|---|
| `flac/flac-1.5.0-win.zip` | https://ftp.osuosl.org/pub/xiph/releases/flac/flac-1.5.0-win.zip (ทางการของ Xiph) | 1,318,000 | `53f1500f0d6e7c61379d7fee50d4a9f7f504c650009506d9ba015530d76c0dde` |
| `opus-tools/opus-tools-0.2-52-g5f894e9(using libopus 1.6.1-11-g788cc89)-x64.zip` | https://www.rarewares.org/files/opus/ (RareWares ทำจาก libopus 1.6.1) | 2,956,072 | `e6ed867d539f609da32f4780af70fffe2ed75a2a7a9751d42537341ca7995a09` |
| `lame/lame-4.1-x64.zip` | https://www.rarewares.org/files/mp3/lame-4.1-x64.zip (RareWares 15 ธ.ค. 2569 · แคลร์โหลด 19 ธ.ค. 2569 BUGS ข้อ 734) ใช้อยู่ตัวนี้ ไฟล์ไม่มีลายเซ็นเหมือนรุ่นเดิม สแกนด้วย Windows Defender แล้ว | 778,684 | `4886be3ead4f5532d7dfaf221ef25c21056957a73750a782f88bece776bcff19` |
| `lame/lame-4.0-x64.zip` | https://www.rarewares.org/files/mp3/lame-4.0-x64.zip (RareWares 23 ส.ค. 2569) | 823,296 | `722f4311e2795d5c852076a579b3183beeb76e9010d9cab1e7f9d2e86d9d0808` |
| `wavpack/wavpack-5.9.0-x64.zip` | https://github.com/dbry/WavPack/releases/download/5.9.0/wavpack-5.9.0-x64.zip (ทางการ) | 426,226 | `ad5e94bcde6f4edfc859210d98f144f225805a391c633c68f6dbb15a9e52570e` |
| `monkeys-audio/MAC_1345_SDK.zip` | https://www.monkeysaudio.com/files/MAC_1345_SDK.zip (ทางการ รุ่น 13.45 · เก็บไว้ ไม่ได้ใช้แล้ว) | 1,806,340 | `b12bda0eb9e31dbe01d54a970d387add3a8c1079901141021d257de17a6a9106` |
| `monkeys-audio/MAC_1346_SDK.zip` | https://www.monkeysaudio.com/files/MAC_1346_SDK.zip (ทางการ รุ่น 13.46 ขึ้นเว็บ 7 พ.ย. 2569 23:06 เวลาไทย · โหลด 8 พ.ย. 2569) ใช้แค่ข้อความสัญญาอนุญาต | 1,806,894 | `17359c36099b7e1000da40306905f027088ac798fed1cb5e2405c33aaa030f83` |
| `monkeys-audio/MAC_1346_x64.exe` | https://monkeysaudio.com/x64 → `files/MAC_1346_x64.exe` (ตัวติดตั้งทางการ ลายเซ็น Open Source Developer Matthew Ashland ถูกต้อง · โหลด 8 พ.ย. 2569 · เก็บไว้ ไม่ได้ใช้แล้ว) | 2,959,848 | `6a45c39588160e4154f23cb71607062131fbbec1cc4f566ddb92efc5bddbcf49` |
| `monkeys-audio/MAC_1350_SDK.zip` | https://monkeysaudio.com/files/MAC_1350_SDK.zip (ทางการ รุ่น 13.50 · โหลด 24 พ.ย. 2569 BUGS ข้อ 158) ใช้แค่ข้อความสัญญาอนุญาต ต่างจาก 13.46 แค่ปีลิขสิทธิ์ 2000–2027 | 1,807,646 | `64a347668211efbc564a8543b28be612895caddf0a5f317b9404255fcffc0be1` |
| `monkeys-audio/MAC_1350_x64.exe` | (ไม่ได้ใช้แล้วตั้งแต่ 13 ธ.ค. 2569) https://monkeysaudio.com/x64 → `files/MAC_1350_x64.exe` (ตัวติดตั้งทางการ ลายเซ็น Open Source Developer Matthew Ashland ถูกต้อง ประทับเวลา Certum Timestamp 2026 · โหลด 24 พ.ย. 2569) ใช้ดึง `MACDll64.dll` | 2,946,264 | `970d7c70c9ba48ff1aec998e3f4405f0aad92f25ffbb3fe7028e13f9baca0a8d` |
| `monkeys-audio/MAC_1361_x64.exe` | (ไม่ได้ใช้แล้วตั้งแต่ 19 ธ.ค. 2569) พี่กันโหลดเองจาก https://monkeysaudio.com/files/ (ตัวติดตั้งทางการ รุ่น 13.61 ลายเซ็น Open Source Developer Matthew Ashland ถูกต้อง · 13 ธ.ค. 2569) ใช้ดึง `MACDll64.dll` · เว็บตอบ 406 กับตัวโหลดของแคลร์ ต้องโหลดด้วยเบราว์เซอร์ | 2,949,296 | `609386c953a9cd3ce237e9095e23dde12b7d3acd7991eb1c454c6089a4a25ba5` |
| `monkeys-audio/MAC_1372_x64.exe` | (ไม่ได้ใช้แล้วตั้งแต่ 28 ธ.ค. 2569) https://www.monkeysaudio.com/files/MAC_1372_x64.exe (ตัวติดตั้งทางการ รุ่น 13.72 ออก 18 ธ.ค. 2569 ลายเซ็น Open Source Developer Matthew Ashland ถูกต้อง ประทับเวลา Certum · โหลด 19 ธ.ค. 2569 BUGS ข้อ 737) ใช้ดึง `MACDll64.dll` · curl ต้องส่งชื่อเบราว์เซอร์กับหน้าที่มา (Referer หน้า download.html) ไม่งั้นเว็บตอบ 406 | 2,974,160 | `5560c9114fabb55f0c73bfbca27e2770d13fe049db86b963c22b2d06a8310ff1` |
| `monkeys-audio/MAC_1373_x64.exe` | https://www.monkeysaudio.com/files/MAC_1373_x64.exe (ตัวติดตั้งทางการ รุ่น 13.73 ลายเซ็น Open Source Developer Matthew Ashland ถูกต้อง · โหลด 28 ธ.ค. 2569 BUGS ข้อ 1298.8) ใช้ดึง `MACDll64.dll` 787,256 ไบต์ SHA-256 `3622899cc25d794c09183503347e0aa35c0534586455da3ee9992f80731b9c41` | 2,973,344 | `48e550ab7cf5c0b6b693a67515e725f819bed68ff6f1d4c7e078893925b20ee0` |
| `tak/TAK_2.3.3.zip` | http://www.thbeck.de/Download/TAK_2.3.3.zip (เว็บผู้ทำ Thomas Becker · มีแต่ http · TAK 2.3.3 ตัวจริง ออก 30 มิ.ย. 2565 · โหลด 8 พ.ย. 2569) | 1,765,343 | `40d26992266f1377d576b88b84b88d2ab256dc321e47f90314402a80692aba6a` |

- ทุกเว็บไม่ได้ให้ค่า hash ไว้เทียบ ค่าในตารางแคลร์คำนวณเองหลังโหลด ไว้เช็กว่าไฟล์ไม่เปลี่ยนภายหลัง
- เปิดแต่ละตัวแบบมีแค่ไฟล์ exe ตัวเดียวในโฟลเดอร์ว่างแล้ว `flac.exe` ต้องมี `libFLAC.dll` ข้างกัน · `lame.exe` ต้องมี `libmpg123-0.dll` ข้างกัน · `opusenc.exe` กับ `wavpack.exe` เปิดได้ตัวเดียว
- 🔴 **ชุด SDK ของ Monkey's Audio ไม่มีตัวแปลงแบบคำสั่ง (`MAC.exe`)** มีแต่ `Shared/64/MACDll64.dll` ซอร์สโค้ด และหัวไฟล์ · ใน DLL มีคำสั่งรับเสียงแบบส่งต่อเนื่อง `c_APECompress_Create` `c_APECompress_StartW` `c_APECompress_AddData` `c_APECompress_Finish` (หัวไฟล์ `Shared/MACDll.h`) โปรแกรมเรียก DLL นี้ตรงจาก Rust ส่งเสียงที่ ffmpeg ถอดแล้วเข้าไป
- `wvunpack.exe` ตัวถอด WavPack แตกจาก `wavpack-5.9.0-x64.zip` ไฟล์เดิม ไม่ได้โหลดเพิ่ม ใช้เล่นเสียงในหน้ากราฟเมื่อเลือกตัวถอดของ WavPack ในหน้าตั้งค่า (BUGS ข้อ 164.3 · 28 พ.ย. 2569) · 🔴 ยังไม่ได้แตกและลองบนคอม Windows ต้องรัน fetch-tools แล้ว check-install
- ไฟล์บีบอัดของ opus-tools กับ LAME ไม่มีข้อความสัญญาอนุญาตแนบ · ใช้ข้อความ LGPL 2.1 จากชุด FLAC แทนของ LAME กับ libmpg123 (LAME เขียนว่า LGPL รุ่น 2 หรือใหม่กว่า) · ของ opus-tools จดชื่อสัญญา BSD 2 ข้อกับที่อยู่ข้อความเต็มไว้ใน `src-tauri/tools/licenses/SOURCES.txt`
- รุ่นที่อ่านจากตัวโปรแกรมจริง `flac 1.5.0` · `LAME 64bits version 4.1` · `opusenc opus-tools 0.2-52-g5f894e9 (using libopus 1.6.1-11-g788cc89)` · `wavpack 5.9.0` · Monkey's Audio `MACDll64.dll` ตอบ `13.73` (13.72 ถึง 28 ธ.ค. 2569 · 13.61 ถึง 19 ธ.ค. 2569 · 13.50 ถึง 13 ธ.ค. 2569 · เดิม 13.46 ถึง 24 พ.ย. 2569) · TAK `TAKC 2.3.3` (`Takc -version` · Takc เป็นโปรแกรม 32 บิต)
- 🔴 **`MACDll64.dll` ที่คอมไพล์มาแล้วในชุด SDK 13.45 และ 13.46 เป็นไฟล์เดียวกัน รุ่น 12.36** (719,872 ไบต์ ลงวันที่ 25 ก.พ. 2569) · เรียก `GetLibraryVersionString` ได้ `12.36` และในไฟล์ไม่มีเลข 13.x · ซอร์สในชุดเป็นรุ่นใหม่แต่ผู้ทำไม่ได้สร้าง DLL ใหม่ใส่ชุด (ลอง 8 พ.ย. 2569)
- 🔴 **`MACDll64.dll` รุ่น 13.46 จริงดึงจากตัวติดตั้ง `MAC_1346_x64.exe`** ด้วย `scripts/nsis-extract.py` (8 พ.ย. 2569 พี่กันสั่ง *"จัดเลย / ลิง เอาไงงง ไปหามา"*) · ตัวติดตั้งเป็น NSIS บีบ LZMA ก้อนเดียว สคริปต์ถอดในเครื่องแล้วหาก้อนที่ตาราง export ชื่อ `MACDll64.dll` ไม่รันตัวติดตั้ง ไม่มีหน้าต่าง ไม่ต้องใช้ 7-Zip (เครื่องนี้ไม่มี) · ต้องมี Python (`py`) · DLL ที่ได้ 764,728 ไบต์ รุ่น 13.46.0.0 ลายเซ็น Matthew Ashland ถูกต้อง ประทับเวลา Certum · `fetch-tools.ps1` เช็กทั้ง hash และลายเซ็นทุกครั้ง
- 🔴 **อัปเดตเป็น 13.72 วันที่ 19 ธ.ค. 2569** (BUGS ข้อ 737 พี่กันสั่งให้อัปเดตเองไม่ต้องถาม) ถอดด้วยสคริปต์เดิม ได้ `MACDll64.dll` 787,256 ไบต์ รุ่น 13.72.0.0 ลายเซ็นถูกต้อง · 13.62 ถึง 13.72 ไม่แตะการบีบหรือถอดเสียง มีใบรับรอง เครื่องมือสร้าง เปิดบน XP ได้ จำกัดช่องแท็ก 4,096 ช่อง
- 🔴 **อัปเดตเป็น 13.61 วันที่ 13 ธ.ค. 2569** พี่กันโหลดตัวติดตั้งเอง สั่ง *"มันอัปเดตสินะ งั้นแก้รายละเอียดรุ่นในหน้าโปรแกรมด้วย"* · ถอดด้วยสคริปต์เดิม ได้ `MACDll64.dll` 763,200 ไบต์ รุ่น 13.61.0.0 SHA-256 `c5cb2fb0611b208c0ffb60b00c6e2a19b7afd6188dc9be0a98a0df041e1ab6ee` ลายเซ็น Matthew Ashland ถูกต้อง
  - ไม่ใช้ชุด SDK แล้ว พี่กันถาม *"เราต้องหาใช้ไหม"* · ข้อความสัญญาใช้ `src-tauri/tools/licenses/MonkeysAudio-BSD-3.txt` ที่อยู่ใน git (จาก SDK 13.50 ลิขสิทธิ์ 2000–2027) fetch-tools ไม่แตกจาก SDK อีก
  - แก้รุ่นที่แสดงในหน้าตั้งค่า (การ์ดตัวแปลง data.tsx กับประวัติรุ่น encHistoryData.ts) ตัวตรวจ check-settings check-convert check-install check-latest และเทส ape_tests เช็ก 13.61 ขึ้นไป
- 🔴 **อัปเดตเป็น 13.50 วันที่ 24 พ.ย. 2569** (BUGS ข้อ 158 พี่กันสั่ง *"อัปเดต เเละแก้ 156 เลย"*) ถอดจาก `MAC_1350_x64.exe` ด้วยสคริปต์เดิม ได้ `MACDll64.dll` 757,048 ไบต์ รุ่น 13.50.0.0 SHA-256 `ebda7497b6d0b9f3292c83b9f6f4b348bf232469a19b7de01635d57069075fca` ลายเซ็น Matthew Ashland ถูกต้อง
- ในตัวติดตั้ง 13.46 ผู้ทำแนบตัวแปลงอื่นมาด้วย (ตรงกับหน้าเว็บที่เขียนว่า external encoders are part of the install) · `flac.exe` `libFLAC.dll` `wavpack.exe` ในนั้นตรงทุกไบต์กับตัวที่เราใช้ และ `Takc.exe` ตรงทุกไบต์กับตัวในชุด TAK 2.3.3 (SHA-256 `a78a96a6fb7c0a83dfa6d2ed9156f11a51a5f1deed97187c18b24def82dbc195`) · เป็นการยืนยันจากแหล่งที่สองที่มีลายเซ็น
- fdkaac ไม่แนบ ผู้ใช้ใส่เองในโฟลเดอร์ตัวแปลงที่ใส่เอง · **qaac แนบแล้ว 10 พ.ย. 2569** หัวข้อ qaac ข้างล่าง
- 🔴 **TAK แนบไฟล์ zip เดิมทั้งไฟล์** · สัญญาใน Readme.html ของชุด (หัวข้อ License กับ Distribution) บอกว่าฟรีสำหรับใช้ส่วนตัวที่ไม่ใช่การค้า แจกต่อได้ถ้าไม่ดัดแปลง ไฟล์ zip เดิมอยู่ครบพร้อมไฟล์ประกอบทุกไฟล์ และไม่คิดเงิน · จึงไม่แยก Takc.exe ออกไปแจกเดี่ยว ๆ · `fetch-tools.ps1` คัดลอก `TAK_2.3.3.zip` ทั้งไฟล์ลง `src-tauri/tools/` โปรแกรมแตก `Takc.exe` กับ `Readme.html` ไปไว้ที่ `AppData\Local\ชั้นหนัง\TAK 2.3.3` ตอนใช้ครั้งแรก (`encode.rs` `ensure_tak` ใช้ tar ของ Windows)
- เว็บ TAK เปิดได้แค่ http (https ต่อไม่ได้) ไม่มี hash ให้เทียบ · ยืนยันความถูกต้องด้วย Takc.exe ที่ตรงกับตัวในตัวติดตั้ง Monkey's Audio ที่มีลายเซ็น
- ปลั๊กอิน foo_input_tak ของ foobar2000 (0.5.9 ออก 5 พ.ย. 2568) กับตัวถอด TAK ใน FFmpeg (`libavcodec/tak.h`) อ่านได้อย่างเดียว สร้างไฟล์ TAK ไม่ได้ · ffmpeg ที่แนบมามีตัวถอดนี้ จึงตรวจและวาดกราฟไฟล์ TAK ได้

## libheif สำหรับบันทึกรูปกราฟเป็น HEIC · แคลร์โหลด 9 พ.ย. 2569

พี่กันบอก *"ไม่เอาแบบนี้จิ ขอแบบของจริง"* แล้วเลือกใช้ `heif.dll` · โปรแกรมเรียก DLL ตรงจาก Rust (`graphimg.rs` โมดูล `heif`) · เก็บที่ `vendor/heif/` · แตกด้วย `scripts/fetch-heif.ps1` ที่ `fetch-tools.ps1` เรียกตอนท้าย

| ไฟล์ | ได้อะไร | สัญญา | ขนาด (ไบต์) | ค่า SHA-256 |
|---|---|---|--:|---|
| `libheif-1.23.7-gpl_h67fb079_103.conda` | `heif.dll` | LGPL 3 ขึ้นไป | 680,430 | `687983f329527d15ec4048b2ec3f7cbb66f6c7bddad589327aa2a13d3560d056` |
| `x265-3.5-h3ee6617_4.conda` | `libx265.dll` | GPL 2 ขึ้นไป | 3,099,189 | `684d28d37d808e4cefbcc87e8039f8f0cc3a6ed16c91d05731f6e1f0bf79a3eb` |
| `libde265-1.1.3-h477610d_1.conda` | `libde265.dll` | LGPL 3 ขึ้นไป | 227,750 | `1ad6ce985e8306ce74026a110898a7c91b41b927d1bfa57f3935270f5e199d5d` |
| `aom-3.15.3-pl5321h06fc181_0.conda` | `aom.dll` | BSD 2 ข้อ | 2,226,803 | `302f726d93ad4c113a8f7b8d72b5d1bcf1ad3ff10950ee6161b99787025458da` |
| `libdav1d7-1.5.4-h6a83c73_4.conda` | `dav1d.dll` | BSD 2 ข้อ | 712,414 | `8c4514f16f22eabec86afaf737285efded4b09633e0e4fb50d58e51830b3471e` |
| `libwebp-base-1.6.0-h4d5522a_1.conda` | `libsharpyuv.dll` | BSD 3 ข้อ | 278,886 | `4470d98d3178b0d45492eed4808afe421d2e7808352b8d06c2dc29166b75d94d` |
| `vc14_runtime-14.51.36247-habf1de7_42.conda` | `msvcp140.dll` `vcruntime140.dll` `vcruntime140_1.dll` | ข้อตกลงของ Microsoft | 767,099 | `8dfbfd68ebf53249d11e528cbb80ad5a2460b0c5b4636eed82ee0d3950827a3d` |

- มาจาก https://conda.anaconda.org/conda-forge/win-64/ · libheif ทางการมีแต่ซอร์สโค้ด ไม่มีตัวสำหรับ Windows · ค่า SHA-256 ตรงกับที่ conda-forge แจ้งทุกไฟล์ตอนโหลด
- รายการ DLL ไล่จากตาราง import ของ `heif.dll` จริง · ต้องมี aom กับ dav1d ถึงแม้ HEIC ใช้แค่ x265 เพราะ `heif.dll` ชุดนี้ผูกกับสองตัวนั้นตอนเปิด เปิดไฟล์ไม่ได้ถ้าขาด
- runtime สามไฟล์แนบเพราะเครื่องที่ไม่มี Visual C++ Redistributable เปิด `heif.dll` ไม่ได้ · ลายเซ็น Microsoft Windows Software Compatibility Publisher ถูกต้อง · `fetch-heif.ps1` เช็กลายเซ็นทุกครั้ง
- รวม 9 ไฟล์ราว 31 MB ก่อนบีบ เปิดเฉพาะตอนบันทึก HEIC ครั้งแรก แล้วค้างในหน่วยความจำจนปิดโปรแกรม

## ไฟล์ที่แตกแล้ว · `src-tauri/tools/` (ไม่ขึ้น git · 6 พ.ย. 2569 · ตัวแปลงเสียงเพิ่ม 7 พ.ย. 2569)

`scripts/fetch-tools.ps1` เช็ก SHA-256 ของไฟล์บีบอัดก่อนแตก แล้วคัดเฉพาะ 25 ไฟล์นี้กับไฟล์สัญญาอนุญาตลง `src-tauri/tools/`
ค่าข้างล่างไว้เทียบตอนเช็กสถานะเครื่องมือ (ขั้น 7) และตอนตรวจตัวติดตั้ง (ขั้น 8) ว่าเครื่องมือที่แนบไปไม่เพี้ยน

| ไฟล์ | ขนาด (ไบต์) | ค่า SHA-256 |
|---|--:|---|
| `ffmpeg.exe` | 231,078,400 | `3ab4a9c404504ebff6662d6a48661db952f88ee7fb7d5949a711cad7a763b2cf` (9.1 ตั้งแต่ 24 พ.ย. 2569 · เดิม 9.0.2 227,823,104 ไบต์ `589e50b7…118a28d0`) |
| `ffprobe.exe` | 230,862,848 | `ff181a5b52664aae7a9f673c3a718440706b33511e8a3e38064ff4f21f1a7bed` (9.1 · เดิม 9.0.2 227,621,376 ไบต์ `02264dfa…9e75fd3`) |
| `nnedi3_weights.bin` | 13,574,928 | `27f382430435bb7613deb1c52f3c79c300c9869812cfe29079432a9c82251d42` (23 ธ.ค. 2569) |
| `LIBCURL.DLL` | 950,680 | `088a28e555f44e850b8a041258409b0823f88175b9c7b71dd8076ac3f077c341` (มากับ MediaInfo 26.12) |
| `MediaInfo.exe` | 11,787,672 | `60e8c7dad11fefca03dfc867cb69e7c8f91a88fdb303e0b8585336591b965edd` (26.12 ตั้งแต่ 19 ธ.ค. 2569 · 26.10 9,407,896 ไบต์ `35d5bdf5…1dfbf9`) |
| `mkvextract.exe` | 23,687,480 | `a7e8b7358c743cbd4d5261ff0d09b1ae0538a5825266a31110c00d978ae36403` |
| `mkvmerge.exe` | 28,351,800 | `e66056a12f5b99a43c37f11374a0b08648a1cef7a0c99e0c15786e95abfc5ddd` |
| `mkvpropedit.exe` | 22,515,000 | `ab06c9f72e58970a584f20231d6676886f95732c8c0f251a22d9f9ccf1542fd2` |
| `flac.exe` | 339,456 | `ff23d9cbc11d18c02f262c3ee455830ea13fbe8d9876249f0bdf101e3ad66709` |
| `libFLAC.dll` | 522,240 | `f93499172875fc2c0df80b57086f32e3f39e835283952ee2a59a3d4ffb097644` |
| `lame.exe` | 751,616 | `9f2b211905480ee5e4c8db453003791586ed9473a1f5e8ad05ed113bfd3a5c22` (4.1 ตั้งแต่ 19 ธ.ค. 2569 · เดิม 4.0 `04839dd7…8b02`) |
| `libmpg123-0.dll` | 379,777 | `1f70ba85bb13ecf096929399a64065a5865a02a2eac9ddd2236369d407fe8a9c` (มากับ LAME 4.1) |
| `opusenc.exe` | 793,600 | `ec1597618e30fbe97b3dfcd60639d444644cf302a777eb92049a61d1930ef5e8` |
| `wavpack.exe` | 321,536 | `e26ad2ed3c8e417bd62e0b8eb4ee9b9e2f261a859c9cc18c99026e2b7f8fc661` |
| `MACDll64.dll` | 787,256 | `f76149a5ed7673977cf69ea2f286b28506542d4cb045026f8caab7084cbd0c17` (13.72 ตั้งแต่ 19 ธ.ค. 2569 · 13.61 763,200 ไบต์ `c5cb2fb0…1ab6ee` ตั้งแต่ 13 ธ.ค. 2569 · 13.50 757,048 ไบต์ `ebda7497…75fca` ตั้งแต่ 24 พ.ย. 2569 · ก่อนหน้า 13.46 764,728 ไบต์ `281a72e6…53c3a6c` · เดิมสุด 12.36 จากชุด SDK `da666525…39302` 719,872 ไบต์) |
| `TAK_2.3.3.zip` | 1,765,343 | `40d26992266f1377d576b88b84b88d2ab256dc321e47f90314402a80692aba6a` (ไฟล์เดิมทั้งไฟล์) |
| `heif.dll` | 1,543,680 | `b5209e57d768bd471cecfffbde44f9e0fc2a31d962627fd804b853b7f7dc2950` |
| `libx265.dll` | 16,844,288 | `14a2f662ab38132e4ea934521ca446964c4fe1de75e4bcea9a6a18493e7bce1f` |
| `libde265.dll` | 377,344 | `fd49725f382097cb89c73b3d682ffbd19c95aef80e02a7f42bd08898c3002fa2` |
| `aom.dll` | 10,182,144 | `8c9dbaeb1f0b9ad951fab804cc40b0915ba502b6023bdd752f12b3f1e98505f0` |
| `dav1d.dll` | 1,850,368 | `d54f5ce3f48cce2f7ed340e16bbaacc48601ac4a7d41a1410d35a0da1049b362` |
| `libsharpyuv.dll` | 25,600 | `09e089c9ad5da983f04e98ccc8f41de1750b0a351370a4d42b9080c3e68eac50` |
| `msvcp140.dll` | 643,512 | `7c26614e1d733892c2deac7e245ce115504b1d80592dd0a01b08e3e5a55f89ca` |
| `vcruntime140.dll` | 178,616 | `d1f4225df2cd877dbf130d5668a021dce3f94118455ff5ec952061c30afc9ce7` |
| `vcruntime140_1.dll` | 50,112 | `a7146c08f89fe5b04541ab507cdb59ff7b44534d4ba3c668a426c6450a03434e` |
| `libmpv-2.dll` | 121,789,952 | `88504ee5560942a955405e99dfb5971368e4cf851321f36565bf2a667271db1b` (แตกจากชุด mpv-dev 20261111) |

## รายการเครื่องมือของโปรแกรมชั้นหนัง

ข้อ 1 ถึง 3 โหลดครบแล้ว อยู่ในโฟลเดอร์ vendor

| # | โปรแกรม | ใช้ทำอะไรในชั้นหนัง | หาได้ที่ |
|---|---|---|---|
| 1 | **MKVToolNix รุ่นพกพาสำหรับ Windows 64 บิต** (`mkvmerge.exe` · `mkvextract.exe` · `mkvpropedit.exe`) | ครอบเป็น MKV · แนบโปสเตอร์ · เปลี่ยนรูปแนบโดยไม่ต้องครอบใหม่ · แยกไฟล์ | https://mkvtoolnix.download/downloads.html หัวข้อ Windows เลือกแบบ portable |
| 2 | **FFmpeg สำหรับ Windows** (`ffmpeg.exe` · `ffprobe.exe`) | ส่งออกเป็น MP4 · ตรวจละเอียดทุกเฟรม · แปลงรูป WebP BMP TIFF HEIC · ครอปและย่อรูป | https://ffmpeg.org/download.html หัวข้อ Windows (ลิงก์ไปเว็บที่ทำตัวสำเร็จรูปให้) |
| 3 | **MediaInfo** (เลือกแบบ CLI `MediaInfo.exe` คู่กับ `LIBCURL.DLL`) | หน้าข้อมูลไฟล์แบบ MediaInfo ภาษาอังกฤษ | https://mediaarea.net/en/MediaInfo/Download/Windows |
| 4 | **Icaros** (ไม่บังคับ ไม่รวมในโปรแกรม) | ให้ Windows โชว์โปสเตอร์ MKV เป็นไอคอนไฟล์ ผู้ใช้ลงเองถ้าอยากได้ | ค้นคำว่า Icaros Xanashi |

- ค่า hash (MD5 · SHA-1 · SHA-256 · CRC32 · SHA-512) ไม่ต้องโหลดอะไรเพิ่ม ภาษาที่ใช้เขียนโปรแกรมทำได้เอง
- รูป HEIC ลองแล้ว FFmpeg 9.0.2 เปิดได้ความละเอียดเต็ม ไม่ต้องหาตัวแปลงเพิ่ม (รายละเอียด `docs/TECH-REVIEW.md` หัวข้อ ต้องลองจริงในขั้นเตรียม)
- โหลดเฉพาะจากเว็บทางการในตาราง เทียบค่า hash ที่เว็บให้มาทุกครั้ง
- ถ้าจะแจกโปรแกรมให้คนอื่น ต้องแนบไฟล์สัญญาอนุญาตของทุกตัว และบอกว่าโหลดซอร์สได้ที่ไหน

## qaac กับ refalac · พี่กันโหลด 10 พ.ย. 2569 แนบไปกับตัวติดตั้ง

พี่กันสั่ง *"อันไหนฟรี ทำได้ เอาเข้าหมด โดยไม่ต้องถาม ส่วน qaac เอาเข้าได้ แต่ต้องบอกผู้ใช้ให้โหลด itune เอง"* · แบบเดียวกับ foobar2000 Free Encoder Pack ที่แนบ qaac กับ refalac และเขียนว่า AAC ต้องติดตั้ง iTunes

| ไฟล์ | ได้มาจาก | ขนาด (ไบต์) | ค่า SHA-256 |
|---|---|---|---|
| `qaac/qaac_3.07.zip` | (ไม่ได้ใช้แล้วตั้งแต่ 28 ธ.ค. 2569) https://github.com/nu774/qaac/releases (v3.07 ออก 10 ก.ย. 2569 · พี่กันโหลดเอง) | 6,680,770 | `1fb3ab4aa81725e2607ac1b31afa0e13d2617ee6eb5900f5070c092f5271cbb3` |
| `qaac/qaac_3.09.zip` | https://github.com/nu774/qaac/releases (v3.09 ออก 26 ธ.ค. 2569 · โหลด 28 ธ.ค. 2569 BUGS ข้อ 1298.8 ค่า hash ตรงกับที่ GitHub บอก) | 6,722,525 | `54f6ce51d41e212fb6c70d94d507d2029082f6423a3f8f9b7b4873dca7d871f1` |
| `qaac/COPYING.txt` | https://raw.githubusercontent.com/nu774/qaac/master/COPYING (ไฟล์ zip ไม่มีข้อความสัญญา) | | |

- แตกเฉพาะชุด x64 `qaac64.exe` `refalac64.exe` `libsoxr64.dll` ลง `src-tauri/tools/` · ข้อความสัญญาลง `licenses/qaac-COPYING.txt`
- สัญญา ตัว qaac เป็น Public Domain · ตัวเข้ารหัส ALAC ของ Apple ข้างในเป็น Apache 2.0 (หัวไฟล์ซอร์ส ALAC) · ข้างในยังมี TagLib (LGPL/MPL) libsoxr (LGPL) และห้องสมุด ISOBMFF ของ Fraunhofer (mmtisobmff สัญญา Fraunhofer FDK MPEG-H Software License) ตาม COPYING · ซอร์สเปิดอยู่ที่ที่เก็บของผู้ทำ
- 🔴 qaac ไม่มีตัวเข้ารหัส AAC ในตัว เรียกใช้ CoreAudioToolbox.dll ของ Apple ที่มากับ iTunes · ไฟล์ของ Apple แจกไม่ได้ ไม่แนบ ไม่ขึ้น GitHub · ไม่มี iTunes การ์ดขึ้น "ต้องติดตั้ง iTunes" และกดเลือก qaac แล้วขึ้นหน้าต่างพร้อมปุ่มเปิดหน้าโหลด iTunes
- เครื่องพี่กันแกะไฟล์ของ Apple 8 ตัวจากตัวติดตั้ง iTunes ไว้ใน `AppData\Local\ชั้นหนัง\ตัวแปลง\QTfiles64` ข้าง qaac ที่วางไว้ในโฟลเดอร์ตัวแปลงที่ใส่เอง (รายงาน docs/REPORT-2026-11-10-ALAC-qaac.md) · ตัวที่แนบมาใช้ไม่ได้บนเครื่องนี้ โปรแกรมจึงเลือกตัวในโฟลเดอร์ตัวแปลงที่ใช้ได้
- 🔴 CoreAudioToolbox 7.9.8 ขึ้นไปทำให้ AAC แบบ CBR เสียงผิดเพี้ยน (README ของ qaac) · เทสด้วยเพลงของพี่กันแล้วเจอจริง

## MediaInfo GUI ตัวเต็ม (ไว้ดูอ้างอิง ไม่แนบในโปรแกรม)

| ไฟล์ | มาจาก | ขนาด | ค่า SHA-256 |
|---|---|---|---|
| `mediainfo-gui/MediaInfo_GUI_26.10_Windows.exe` | พี่กันโหลดเองจาก https://mediaarea.net/th/MediaInfo ให้ 10 พ.ย. 2569 | 15,716,384 ไบต์ (15.0 MB) | `e84193f2c068c677804924763e4cf9c7bc3d7138482ab174939a5b66cd896d6e` |

- พี่กันสั่ง *"เก็บ exe นั้นไว้ด้วย"* ไว้ดูไอเดียตอนทำหน้า MediaInfo (ROADMAP หัวข้อ MediaInfo แบบหน้าต่างเล็ก) · ไม่ขึ้น git (`vendor/**/*.exe`)
- แกะดูข้างในแบบอ่านในหน่วยความจำ ไม่เขียนไฟล์ ไม่รัน `py -3 -I -X utf8 scripts/nsis-peek.py <ตัวติดตั้ง.exe>`

## libmpv · ตัวเล่นหนังในหน้าแก้ซับ โหลด 14 พ.ย. 2569

พี่กันสั่ง *"ทำตอนนี้เลย เเต่ระบบเล่นของ aegi ที่ทำมาไม่ลบ เเต่เอาไว้เปิดตอนตั้งค่าได้"* (BUGS ข้อ 111) · แบบเดียวกับ Subtitle Edit ที่ฝัง mpv เล่นหนังในโปรแกรม

| ไฟล์ | มาจาก | ขนาด | ค่า SHA-256 |
|---|---|---|---|
| `mpv/mpv-dev-x86_64-20261111-git-bcde6b93cc.7z` | https://github.com/shinchiro/mpv-winbuild-cmake/releases (ชุดที่หน้าโหลดของ mpv.io แนะนำสำหรับ Windows · รุ่น 11 พ.ย. 2569) | 31,776,374 | `273c079b11ea5575822f972756f4c9a71149a5c10130353abeb8586738938452` |
| `mpv/LICENSE.GPL.txt` | https://github.com/mpv-player/mpv/blob/master/LICENSE.GPL (ชุด dev ไม่มีข้อความสัญญา) | 17,984 | |
| `mpv/Copyright.txt` | https://github.com/mpv-player/mpv/blob/master/Copyright | 4,096 | |

- ค่า SHA-256 ของไฟล์ 7z ตรงกับที่หน้ารุ่นบน GitHub ให้มา · เลือกแบบ x86_64 ธรรมดา ไม่ใช่ x86_64-v3 ที่ต้องใช้ซีพียูรุ่นใหม่
- `fetch-tools.ps1` แตกเฉพาะ `libmpv-2.dll` ลง `src-tauri/tools/` · ข้อความสัญญาลง `licenses/mpv-GPL-2.0.txt` กับ `licenses/mpv-Copyright.txt`
- โปรแกรมโหลด DLL ตอนกดเล่นครั้งแรก (`mpvplay.rs` แบบเดียวกับ `ape.rs`) ไม่มี DLL ก็ยังใช้ตัวเล่นแบบ Aegisub ได้จากหน้าตั้งค่า
- สัญญา mpv กับชุดนี้เป็น GPL รุ่น 2 หรือใหม่กว่า (ชุดของ shinchiro สร้างแบบ GPL) · ซอร์สเปิดอยู่ที่ https://github.com/mpv-player/mpv สูตรสร้างอยู่ที่ที่เก็บของ shinchiro
- ไฟล์ 7z ไม่ขึ้น git (`.gitignore` กัน `vendor/**/*.7z`) ขึ้นแค่ข้อความสัญญาสองไฟล์

## SUPer · ตัวสร้าง PGS แบบมาตรฐาน Blu-ray โหลด 14 พ.ย. 2569

พี่กันสั่ง *"ใส่ตัวสร้าง PGS ตอนที่ส่งออกด้วย ว่ามีกี่ตัว แนะนำตัวไหนที่ดีที่สุด"* (BUGS ข้อ 123) · รายงานรวม docs/REPORT-2026-11-15-ระบบ-PGS.md

| ไฟล์ | มาจาก | ขนาด | ค่า SHA-256 |
|---|---|---|---|
| `super/win_x64_SUPer_CLI_v0.3.0.7z` | https://github.com/cubicibo/SUPer/releases (v0.3.0) | 80,302,198 | `f7036fa394f9ff7faa58183c515bf454f1e185c158cd5ac8fa2b9ea1b00754af` |
| `super/LICENSE.txt` | ไฟล์ LICENSE ในที่เก็บ https://github.com/cubicibo/SUPer (GPL-3.0) | 35,149 | |

- `fetch-tools.ps1` แตกทั้งโฟลเดอร์ลง `src-tauri/tools/super/` (แตกแล้วราว 300 MB) แล้วแก้ `config.ini` เป็น `use_gpu=0` · สัญญาลง `licenses/SUPer-GPL-3.0.txt`
- ทั้งโฟลเดอร์จำเป็น SUPer เป็นโปรแกรม Python ห่อด้วย PyInstaller ไฟล์ใหญ่สุดคือ llvmlite 115 MB กับ OpenCV 112 MB ที่ SUPer เรียกใช้ทั้งคู่
- 🔴 โปรแกรมตั้ง `PYOPENCL_NO_CACHE=1` ทุกครั้งที่เรียก SUPer ไม่งั้นไฟล์ล็อกแคชของ pyopencl ที่ค้างจากรอบที่ถูกปิดกลางทาง ทำให้รอ 60 ถึง 190 วินาทีแล้วล้ม "Encoder died: Empty@get"
- ไม่ขึ้น git ทั้ง 7z และโฟลเดอร์ที่แตก (`.gitignore` กัน `src-tauri/tools/super/`)

## SeConv · ตัวแปลงของ Subtitle Edit โหลด 14 พ.ย. 2569 แนบ 15 พ.ย. 2569

พี่กันสั่ง 15 พ.ย. 2569 *"แต่ก็เอามาด้วยก็ดีนะ เเต่ใส่หมายเหตุ เเละภาพตัวอย่างอยู่เเล้วว่ามันจะหายหมด เเต่ถ้าเอามาแปลงเเค่ srt ก็ใช้ได้"* (BUGS ข้อ 123)

| ไฟล์ | มาจาก | ขนาด | ค่า SHA-256 |
|---|---|---|---|
| `seconv/SeConv-Windows-x64.zip` | https://github.com/SubtitleEdit/subtitleedit/releases (Subtitle Edit 5.4.0) | 43,026,089 | `aea19664f460fcfb84e8ba8eca72419091818c6005d4e063d9950c41ea81062d` |
| `seconv/LICENSE.txt` | ไฟล์ LICENSE.txt ในที่เก็บ https://github.com/SubtitleEdit/subtitleedit (MIT) | 1,092 | |

- `fetch-tools.ps1` แตกเฉพาะ `seconv.exe` `libSkiaSharp.dll` `libHarfBuzzSharp.dll` ลง `src-tauri/tools/seconv/` · สัญญาลง `licenses/SubtitleEdit-SeConv-MIT.txt`
- คำสั่งที่โปรแกรมใช้ `seconv <ไฟล์ซับ> bluraysup --resolution:กว้างxสูง --fps:อัตราเฟรม --output-folder --output-filename --overwrite --quiet` ต่อด้วยตัวเลือกหน้าตา (`pgs.rs` `seconv_style_args`) · ตัวเลือกทั้งหมดดูได้จาก `seconv.exe --help`
- SeConv ใช้สีเบอร์ 0 ของจานสีเป็นสีตัวอักษรทึบ ตัวถอด .sup ของโปรแกรมต้องไม่ข้ามเบอร์ 0
- ไม่ขึ้น git ทั้ง zip และโฟลเดอร์ที่แตก (`.gitignore` กัน `src-tauri/tools/seconv/`)
- ใช้เป็นตัวสำรองในหน้าต่างแปลงซับภาพด้วย (BUGS ข้อ 125) · แปลงซับภาพเป็นซับภาพใส่ชื่อผลตามชนิด VobSub ต้องส่งชื่อ `.sub` แล้ว SeConv เขียน `.idx` คู่กันเอง (ส่งชื่อ `.idx` มันเขียนไฟล์ .sub ลงชื่อนั้นแล้วล้มว่าไฟล์ถูกใช้อยู่) · BDN XML ส่งชื่อไม่มีนามสกุล ได้โฟลเดอร์ชื่อนั้นที่มี `index.xml` กับภาพ PNG แล้ว `imgconv.rs` `seconv_settle` ย้ายขึ้นมาตั้งชื่อแบบผลของ BDSup2Sub++ (ลองจริง 15 พ.ย. 2569) · SeConv ไม่ย่อขยายภาพ เลื่อนเวลาได้ทางเดียวคือให้ช้าลง

## gifski · ตัวทำภาพเคลื่อนไหว GIF โหลด 23 ธ.ค. 2569

พี่กันเคาะให้ใช้ gifski ทำ GIF (รายงานคุยระบบเข้ารหัสวิดีโอ ข้อ 18.5.3) และอนุญาตโหลดของตามแผน encode จากต้นทางของผู้ทำ (BUGS ข้อ 1113)

| ไฟล์ | ที่มา | ขนาด (ไบต์) | SHA-256 |
|---|---|---|---|
| `gifski/gifski-1.34.0.tar.xz` | https://github.com/ImageOptim/gifski/releases (1.34.0) ไฟล์เดียวรวมทุกระบบ | 14,732,684 | `b9b6591aa163123d737353d9c8581efdf3234d28eeaa45329b31da905cd5a996` |

- `fetch-tools.ps1` แตกเฉพาะ `win/gifski.exe` ลง `src-tauri/tools/` (1,362,432 ไบต์ ค่า SHA-256 `9da8553cbe71c0facf544634b4e377262ea30d34becdc0ca077306342e776295`) · สัญญา AGPL-3.0 ลง `licenses/gifski-AGPL-3.0.txt` · โปรแกรมเรียกเป็นไฟล์แยก ไม่รวมโค้ดเข้ามา
- 🔴 ต้องใส่ `--width` ทุกครั้ง ไม่ใส่แล้วภาพใหญ่ถูกย่อเอง · ทำได้ไม่เกิน 50 เฟรมต่อวินาที สั่งเกินแล้วภาพยืดช้าลงโดยไม่บอก
- รับภาพจาก ffmpeg ทางท่อ `-f yuv4mpegpipe -pix_fmt yuv444p -` ไม่ต้องเขียนภาพลงดิสก์
- ไม่ขึ้น git ทั้งไฟล์บีบอัดและ exe

## BDSup2Sub++ · ตัวแปลงซับภาพเป็นซับภาพ โหลด 15 พ.ย. 2569

พี่กันสั่ง 15 พ.ย. 2569 *"เอามาก็ดีนะ ตอนระบบแปลงจากซับภาพเป็นซับภาพ"* แล้วตอบ *"อนุญาตโหลด"* (BUGS ข้อ 125) · รุ่น C++ ของ BDSup2Sub ไม่ต้องลง Java

| ไฟล์ | มาจาก | ขนาด | ค่า SHA-256 |
|---|---|---|---|
| `bdsup2sub/bdsup2subplusplus-1.0.5-mingw-64bit.zip` | https://github.com/TheGreatMcPain/BDSup2SubPlusPlus/releases (1.0.5) | 8,428,379 | `e54385821c4b81ce6c68ad66d52239a08753ff648bcf743ef5beb1ae1feac955` |
| `bdsup2sub/LICENSE.txt` | ไฟล์ apache_license_2.txt ในที่เก็บของผู้ทำ (Apache-2.0) ชุดที่โหลดไม่มีข้อความสัญญามาด้วย | 10,319 | |

- `fetch-tools.ps1` แตกเฉพาะ `bdsup2sub++.exe` ลง `src-tauri/tools/bdsup2sub/` (ค่า SHA-256 ของไฟล์ที่แตก `ecb7252001c4e4e9800413e2a5c85765b8a0b442a5ef7dec41b993457419b66c`) · สัญญาลง `licenses/BDSup2SubPlusPlus-Apache-2.0.txt` · ข้างในรวม Qt แบบลิงก์ในตัว (LGPL) ซอร์สของ Qt อยู่ที่ qt.io
- เป็นโปรแกรมคอนโซล เปิดแบบซ่อนคอนโซล (`CREATE_NO_WINDOW`) ไม่มีหน้าต่างเด้ง · 🔴 ต้องส่ง `--output <ไฟล์ผล>` ทุกครั้ง ไม่ส่งจะเปิดหน้าต่าง GUI ขึ้นจอ (`imgconv.rs` `bdsup_args` ใส่ท้ายเสมอ มีเทส)
- ค่าตั้งของมันเขียนลง `%APPDATA%\bdsup2sub++` โปรแกรมตั้ง APPDATA ของตัวที่เรียกเป็นโฟลเดอร์ `bdsup2sub-cfg` ในโฟลเดอร์ทำงาน ไม่แตะของผู้ใช้
- 🔴 `--minimum-time` เปิดการแก้ภาพที่ขึ้นสั้นไปให้เองด้วย ส่งเฉพาะตอนสวิตช์แก้ภาพที่ขึ้นสั้นไปเปิด (มีเทส)
- อ่านซับ VobSub ตัวอย่างของ ffmpeg (`test-media/ซับตัวอย่าง-ffmpeg/vobsub.idx`) ไม่ได้ ตัวโปรแกรมล้ม 0xC0000005 ที่ภาพที่ 5 · โปรแกรมปิดกล่องรายงานข้อผิดพลาดของ Windows ด้วย `SetErrorMode` ตอนเรียก แล้วบอกให้เลือก Subtitle Edit แทน
- คำสั่งทั้งหมดดูได้จาก `bdsup2sub++.exe --help` ที่ใช้คือ `--resolution` `--fps-source` `--fps-target` `--delay` `--filter` `--palette-mode` `--minimum-time` `--move-in-ratio` `--move-out-ratio` `--move-y-offset` `--move-y-origin` `--move-x` `--move-x-offset` `--scale-x` `--scale-y` `--forced-only` `--exclude-forced` `--force-all` `--fix-invisible` `--alpha-thr` `--med-low-thr` `--med-hi-thr` `--language`
- ไม่ขึ้น git ทั้ง zip และไฟล์ที่แตก (`.gitignore` กัน `vendor/**/*.zip` กับ `src-tauri/tools/bdsup2sub/`)

## ระบบ OCR ซับรูป · โหลด 16 พ.ย. 2569 แนบไปกับตัวติดตั้ง (แผน OCR ขั้น 0 · BUGS ข้อ 143)

พี่กันสั่ง 16 พ.ย. 2569 *"ก็เอามาทุกตัวที่เอาเข้ามาได้ ใส่ในโปรแกรมเลย เอาให้ครบ ไม่ต้อโหลดเเยก"* · โหลดด้วย `py -3 scripts/fetch-ocr.py` ลง `vendor/ocr/` ทุกไฟล์ล็อกรุ่นด้วยรหัส commit · **ค่า SHA-256 กับที่อยู่ที่โหลดของทุกไฟล์อยู่ใน `vendor/ocr/manifest.json`** (186 ไฟล์ 467.6 MB ไฟล์เดียวที่ขึ้น git ในโฟลเดอร์นี้) · แตกด้วย `scripts/fetch-ocr-tools.ps1` (fetch-tools เรียกต่อท้าย) ลง `src-tauri/tools/ocr/` เช็ก SHA-256 ทุกไฟล์กับ manifest ก่อน ไม่ตรงหยุด

| ของ | มาจาก | รุ่น | สัญญา |
|---|---|---|---|
| `onnxruntime-win-x64-1.32.0.zip` (ใช้แค่ `onnxruntime.dll` กับ `onnxruntime_providers_shared.dll`) | https://github.com/microsoft/onnxruntime/releases | 1.32.0 ออก 13 พ.ย. 2569 รุ่นล่าสุด | MIT |
| `paddle/<โมเดล>/inference.onnx` กับ `inference.yml` 19 โมเดล 278 MB | https://huggingface.co/PaddlePaddle (ชุด `*_onnx`) | PP-OCRv6 tiny small medium rec det · PP-OCRv5 mobile rec ของ th en latin korean cyrillic arabic devanagari el eslav ta te · PP-LCNet x0_25 x1_0 textline_ori | Apache 2.0 |
| `Tesseract553.zip` | https://github.com/SubtitleEdit/support-files/releases (tesseract553 ที่ Subtitle Edit ใช้) | 5.5.3 | Apache 2.0 (`tesseract-LICENSE` จากที่เก็บ Tesseract) |
| `tessdata/eng tha jpn jpn_vert osd .traineddata` | https://github.com/tesseract-ocr/tessdata_best | commit ล่าสุดตอนโหลด | Apache 2.0 |
| `hunspell/en_US en_GB th_TH .aff .dic` | https://github.com/LibreOffice/dictionaries (ลิงก์เดียวกับ Subtitle Edit) | commit ล่าสุดตอนโหลด | ตาม `README_*.txt` ของแต่ละชุด |
| `subtitleedit/Dictionaries/*` `subtitleedit/Ocr/*` (ฐาน nOCR Latin Cyrillic ฐาน Binary OCR Latin รายการแก้คำ OCR ชื่อเฉพาะ รายการแยกคำ) | https://github.com/SubtitleEdit/subtitleedit | commit `0a323e27` (16 พ.ย. 2569 รุ่นที่แคลร์อ่านซอร์ส) | MIT |

- 🔴 Tesseract ต้นทางออก 5.5.4 แล้ว (28 ต.ค. 2569) แต่ยังไม่มีตัว Windows ที่โหลดได้ (UB Mannheim บน GitHub มีถึง 5.4.0 · เว็บ digi.bib.uni-mannheim.de ตอบ 403 กับโปรแกรม ลอง 16 พ.ย. 2569) จึงใช้ 5.5.3 แบบไม่ต้องติดตั้งของ Subtitle Edit ซึ่งใหม่สุดที่โหลดได้ · ใน zip เป็นตัวที่สร้างด้วย MSYS2 มีห้องสมุด Leptonica libpng libjpeg libtiff libwebp libcurl libarchive และอื่น ๆ ราว 38 ไฟล์ ไม่มีข้อความสัญญาแนบ
- ชุดภาษา Tesseract ภาษาอื่นกว่า 120 ภาษารวมกันเกิน 1 GB ไม่แนบ ผู้ใช้โหลดในโปรแกรม (แผน OCR ขั้น 4)
- 🔴 โมเดล PaddleOCR ใน vendor ยังโหลดครบ 19 โมเดล แต่ตัวติดตั้งแนบ 10 โมเดล (PP-OCRv6 ทั้งหมด ตัวหมุนบรรทัด PP-OCRv5 th กับ en) · PP-OCRv5 ของ latin korean cyrillic arabic devanagari el eslav ta te ผู้ใช้กดโหลดในโปรแกรมจากที่อยู่เดียวกับ manifest.json แล้วตรวจค่า SHA-256 (`src-tauri/src/paddle_dl.rs`) · พี่กันสั่ง 17 พ.ย. 2569 *"ส่วนโมเดลภาษาอ่ะ เราต้องการแค่ อัฃกิด  ไทย ญี่ปุ่น ที่เหลือไว้โหลดเพิ่ม (ทำตอนนี้)"* (BUGS ข้อ 152) · `fetch-ocr-tools.ps1` ข้ามเก้าโฟลเดอร์นี้ตอนแตก
- ไฟล์ zip ของ ONNX Runtime ใหญ่ 97 MB เพราะมีไฟล์ของนักพัฒนา ที่แนบในตัวติดตั้งมีแค่ dll สองไฟล์
- ไม่ขึ้น git (`.gitignore` กัน `vendor/ocr/*` ยกเว้น `manifest.json` และกัน `src-tauri/tools/ocr/`)

## JoyTag โมเดลดูภาพของ AI แนะนำช่วง · โหลด 23 ธ.ค. 2569 แนบไปกับตัวติดตั้ง (แผนแท็กฉาก ข้อ 1.74 · BUGS ข้อ 1231)

| ไฟล์ใน `joytag/` | มาจาก | ขนาด | SHA-256 | เทียบกับต้นทาง |
|---|---|--:|---|---|
| `model.onnx` | https://huggingface.co/fancyfeast/joytag commit `6b7f16331a6ccf0fdce37d5a9564715f6e772b22` | 366,116,154 ไบต์ | `f85b7130e6e549b5b0822537007b7482e8c4c8e754c8d9a5bee08e27050e1097` | ตรง |
| `top_tags.txt` รายชื่อแท็กตามลำดับผลของโมเดล | ที่เดียวกัน | 76,752 ไบต์ | `32b1963a234af848643b2bbf47d8eff1f1c7889406810c57b980f41b2b9e01d0` | ตรง (รหัส git ของไฟล์) |

- สัญญา Apache 2.0 ตามที่หน้าโมเดลประกาศ ในที่เก็บไม่มีไฟล์ข้อความสัญญา จึงใช้ข้อความมาตรฐานที่ `joytag/LICENSE.txt`
- วางลง `src-tauri/tools/joytag` ด้วย `scripts/fetch-joytag.ps1` (อยู่ใน `fetch-tools.ps1` แล้ว) ไม่มีไฟล์ใน vendor โหลดให้เอง
- รันด้วย ONNX Runtime ตัวเดียวกับ OCR · `model.onnx` `top_tags.txt` กับ `src-tauri/tools/joytag/` ไม่ขึ้น git (git บน Windows เปลี่ยนตัวจบบรรทัดแล้ว SHA-256 ไม่ตรง)
- โมเดลฟังเสียงกับ whisper.cpp ไม่แนบ ผู้ใช้กดโหลดในโปรแกรม ที่อยู่กับ SHA-256 ทุกไฟล์อยู่ `src-tauri/src/filmtag/hint/models.rs`

## ซอร์สโค้ดโปรแกรมเข้ารหัสวิดีโอ (ไว้อ่านแนวทาง)

โหลด 22 ธ.ค. 2569 ตามที่พี่กันสั่ง (BUGS ข้อ 988.8) · ใช้อ่านอย่างเดียว ไม่คอมไพล์ ไม่แนบไปกับโปรแกรม · zip ไม่ขึ้น git · แตกไว้ที่ `D:\dev\encode-source\` · โหลดซ้ำได้จาก `https://codeload.github.com/<ที่เก็บ>/zip/<commit>`

| ไฟล์ใน `encode-source/` | ที่เก็บ | commit เต็ม | ขนาด | SHA-256 |
|---|---|---|---|---|
| `megui-1bc50f8b00.zip` | https://github.com/Kurtnoise-zeus/megui | `1bc50f8b00a1ec3da8527f016d42df308f92b51f` | 32,495,940 ไบต์ | `c95ccae8213106a4c66a28e41007e417bdc35d36985774235ce44643ffe7cd9c` |
| `vsgui-bf3955468d.zip` | https://github.com/YohoYang/VSGUI | `bf3955468de80653061af4fc73097c41363c4f76` | 327,805 ไบต์ | `50d92478cb6ff55b7ff09ae94ab187bfbfe5a71817f0d75b2eb4d4d0ba077a9f` |
| `hybrid-vapoursynth-d2fa8d8676.zip` | https://github.com/Selur/VapoursynthScriptsInHybrid | `d2fa8d867602346a5d02085f69c3a6106a27d369` | 6,881,428 ไบต์ | `b38bf65e78c93dac87b32e5718fc460a1f2801cd8ad1c6e04f6033cb4eb8798e` |
| `staxrip-2283bfd0a8.zip` | https://github.com/staxrip/staxrip | `2283bfd0a892542feecdbb813b1fcda144f7d610` | 3,055,528 ไบต์ | `885921af6a75d80b5ee92d998aca8d6dcc4cab8842b48e5c1432a2f24a93d6c9` |
| `av1an-e74c3e23f0.zip` | https://github.com/rust-av/Av1an | `e74c3e23f09a696107345876ba256edecd34ab23` | 7,196,755 ไบต์ | `dad7c99d170b1d19ad4957f085bf017f2fceef906a8cfe896ba8a21c984f8683` |
| `handbrake-40e20a4066.zip` | https://github.com/HandBrake/HandBrake | `40e20a406680ebbe7deff01bfffd87a442ef27e2` | 14,438,844 ไบต์ | `fdee25923cf55e8f1a0e071c166942b7979d6bdd786d40f19a12abf0bf2174d7` |
| `shutter-encoder-40d376979a.zip` | https://github.com/paulpacifico/shutter-encoder | `40d376979a8590cfb31578ea950a46ca07e7c096` | 21,902,343 ไบต์ | `d86a6ceb99e787804cd33de3b9b56fddf1e3783e0e9253daecf1c5a776a963b6` |
| `x264-0480cb05fa.zip` | https://code.videolan.org/videolan/x264 | `0480cb05fa188d37ae87e8f4fd8f1aea3711f7ee` | 1,227,810 ไบต์ | `6c3e20611a983ba4e51d0b2fe135a8243a8879d529a1809244588a7b7cd283c0` |
| `svt-av1-e3d63405f9.zip` | https://gitlab.com/AOMediaCodec/SVT-AV1 | `e3d63405f9ba8219913a7276c2c47d10e5d022fe` | 12,044,518 ไบต์ | `27e2566892d92cfd5de658d26dea5c84a755d127951616bdfb6a01611afc090d` |
| `rav1e-31435de9d7.zip` | https://github.com/xiph/rav1e | `31435de9d76fddd38f6dcc31d4014574cebb2092` | 3,218,970 ไบต์ | `d0b7ec4559527492a8513bb663d2301b4cbaa371f0c0047fa66e0525c0a16ea8` |
| `vvenc-3f5cf333ac.zip` | https://github.com/fraunhoferhhi/vvenc | `3f5cf333acc67265447b15a5a907c238063155e8` | 3,853,247 ไบต์ | `1ac7bcff31713ac9df65ae54f7c52328e122ff14e886cf57855707f323682581` |
| `nvenc-b724a6d627.zip` | https://github.com/rigaya/NVEnc | `b724a6d627d28247ec5dec0a32e8b76b622d61dc` | 18,604,766 ไบต์ | `5fa23956468f9d050bbddeb4cdc13e9e133834f31301dab682c8e7008edf1771` |
| `qsvenc-4df54a9cc5.zip` | https://github.com/rigaya/QSVEnc | `4df54a9cc5a157aa1ff97587484ca4f9bb51b054` | 18,045,119 ไบต์ | `f413c51e5b35c670d7d065bf9075ca1d4fe76eae6219d65c67bc7a90928a6c94` |
| `vceenc-2537e49b58.zip` | https://github.com/rigaya/VCEEnc | `2537e49b58e43b46cb1da380efc8d5978e9f0ba7` | 17,678,485 ไบต์ | `2290d18fac2fb1cb4b4e555942609b0d9490cedbbf7638bbf03d073e281130ba` |
| `x265-b81f650e21.zip` | https://bitbucket.org/multicoreware/x265_git | `b81f650e21e8aacbe6a9ad04ce14aefc05b932c0` | 2,289,619 ไบต์ | `2a719e3e05e7b91565c84f851aa066f4828ed4b816f46b5d2162feb5662f8421` |
| `aom-94e691415d.zip` (ข้างในเป็น .tar.gz ขนาดกับค่า SHA-256 เป็นของไฟล์ข้างใน) | https://aomedia.googlesource.com/aom | `94e691415d6bf1168516c933fd020c0da5968346` | 7,498,937 ไบต์ | `e2b72019c02ff1720ff49e9a44ec1ff9313b7752f248d9fb675c2f2ddba182bf` |

- ตัวเข้ารหัสต้นทาง 9 ตัว (x264 ถึง aom) โหลดเพิ่มวันเดียวกัน (BUGS ข้อ 989) ใช้อ่านรายชื่อค่ากับความหมาย ไม่คอมไพล์
- สัญญา MeGUI Av1an Shutter Encoder VSGUI เป็น GPL-3.0 · StaxRip เป็น MIT · HandBrake ส่วนใหญ่ GPLv2 · สคริปต์ของ Hybrid GitHub อ่านสัญญาไม่ออก ต้องดูทีละไฟล์ก่อนยกโค้ดมาใช้

## ตัวเข้ารหัสวิดีโอต้นฉบับ (exe)

โหลด 22 ธ.ค. 2569 ตามที่พี่กันสั่ง (BUGS ข้อ 994.1) · เก็บที่ `encoders/` แตกไว้ที่ `D:\dev\encoders` · ยังไม่แนบไปกับโปรแกรม · ไม่ขึ้น git

| โฟลเดอร์ใน `encoders/` | ไฟล์ | เว็บหลัก | โหลดจาก | ขนาด | SHA-256 | เทียบกับค่าที่ต้นทางประกาศ |
|---|---|---|---|---|---|---|
| `x264` | `x264-r3222-b35605a.exe` | https://www.videolan.org/developers/x264.html | https://artifacts.videolan.org/x264/release-win64/x264-r3222-b35605a.exe | 20,608,512 ไบต์ | `ca622e7a1ed7efd0953d8dbb9eb08672ca45d80ce962d63d637b79462a7de3ed` | ต้นทางไม่ประกาศ |
| `x265` | `mingw-w64-ucrt-x86_64-x265-4.4-1-any.pkg.tar.zst` | https://www.x265.org/ | https://mirror.msys2.org/mingw/ucrt64/mingw-w64-ucrt-x86_64-x265-4.4-1-any.pkg.tar.zst | 13,212,307 ไบต์ | `1ad04233ceaed4d46a4047ad0c81ea06bf4016ad487f6c3a3e39c60f18ba3721` | ตรง |
| `svt-av1` | `mingw-w64-ucrt-x86_64-svt-av1-4.3.1-1-any.pkg.tar.zst` | https://gitlab.com/AOMediaCodec/SVT-AV1 | https://mirror.msys2.org/mingw/ucrt64/mingw-w64-ucrt-x86_64-svt-av1-4.3.1-1-any.pkg.tar.zst | 7,328,491 ไบต์ | `ee06ad6b0d5bd4539ed7404fb2adb307e8323e50cb2387d33bb394268945335d` | ตรง |
| `aom` | `mingw-w64-ucrt-x86_64-aom-3.15.3-1-any.pkg.tar.zst` | https://aomedia.org/ | https://mirror.msys2.org/mingw/ucrt64/mingw-w64-ucrt-x86_64-aom-3.15.3-1-any.pkg.tar.zst | 3,800,930 ไบต์ | `0fcdc93058a9b937e4f4faa0d6b03aa901c2ef568f5bb68ed88bd9c05a7a33f7` | ตรง |
| `msys2-runtime` | `mingw-w64-ucrt-x86_64-gcc-libs-16.2.0-7-any.pkg.tar.zst` | https://packages.msys2.org/ | https://mirror.msys2.org/mingw/ucrt64/mingw-w64-ucrt-x86_64-gcc-libs-16.2.0-7-any.pkg.tar.zst | 2,374 ไบต์ | `6bbbd0cf94d8dbfae242d87f540d6a69623208cb1c63183cace0e9e1bb702786` | ตรง |
| `msys2-runtime` | `mingw-w64-ucrt-x86_64-libwinpthread-14.0.0.r777.g38da246f8-2-any.pkg.tar.zst` | https://packages.msys2.org/ | https://mirror.msys2.org/mingw/ucrt64/mingw-w64-ucrt-x86_64-libwinpthread-14.0.0.r777.g38da246f8-2-any.pkg.tar.zst | 39,344 ไบต์ | `521ff237e112e56378d0a29457e88dabdccc1d8d1718d26cd813ab22e25ea875` | ตรง |
| `msys2-runtime` | `mingw-w64-ucrt-x86_64-vmaf-3.2.1-1-any.pkg.tar.zst` | https://packages.msys2.org/ | https://mirror.msys2.org/mingw/ucrt64/mingw-w64-ucrt-x86_64-vmaf-3.2.1-1-any.pkg.tar.zst | 418,437 ไบต์ | `acd1392a943eef18a7d12df142f1bfaed38f04ca239b136b9c60cfb6f4e0dac2` | ตรง |
| `rav1e` | `rav1e.exe` | https://github.com/xiph/rav1e | https://github.com/xiph/rav1e/releases/download/v0.8.1/rav1e.exe | 4,675,584 ไบต์ | `0d24eeb7739831a5700404086171fba46577ce1a506d7f6789c6ae1fc9531ddf` | ตรง |
| `vvenc` | `VVenC_v1.14.0-974-g3f5cf333.7z` | https://github.com/fraunhoferhhi/vvenc | https://github.com/f11894/VVenC_Build_Actions/releases/download/build-2026-12-20-02-48-54/VVenC_v1.14.0-974-g3f5cf333.7z | 3,852,652 ไบต์ | `c6b9eb45b4ae94e485f0999aa54e387078af8127813c2eb621414e2903a2a57f` | ตรง |
| `x264-mod-patman` | `x264-0.165.3223+44-518da5b-.Mod-by-Patman.-x64-clang22.1.8.7z` | https://github.com/Patman86/x264-Mod-by-Patman | https://github.com/Patman86/x264-Mod-by-Patman/releases/download/0.165.3223%2B44/x264-0.165.3223%2B44-518da5b-.Mod-by-Patman.-x64-clang22.1.8.7z | 3,007,383 ไบต์ | `192f2317f441c511480889bc088b373443358fb8f8630d60dfc591274281ec45` | ตรง |
| `x265-mod-patman` | `x265-4.3+22+73-1e85ca6eb-.Mod-by-Patman.-x64-avx2-clang22.1.8.7z` | https://github.com/Patman86/x265-Mod-by-Patman | https://github.com/Patman86/x265-Mod-by-Patman/releases/download/4.3%2B22%2B73/x265-4.3%2B22%2B73-1e85ca6eb-.Mod-by-Patman.-x64-avx2-clang22.1.8.7z | 1,498,656 ไบต์ | `60140b6eae00ae6a0c5355a7683f3be57d034dd0b1fe4f324c3c6652c8f12624` | ตรง |
| `svt-av1-hdr` | `Windows_x86-64_x86-64-v3+znver2.tar.xz` | https://github.com/juliobbv-p/svt-av1-hdr | https://github.com/juliobbv-p/SVT-AV1-HDR/releases/download/pgo-build-2026-12-20-5ccaa59/Windows_x86-64_x86-64-v3%2Bznver2.tar.xz | 2,499,692 ไบต์ | `9d5dae37f82c427ea95a99a4b80e0234bdcdf6bf06a33bd6589e7ee7a55295ea` | ตรง |
| `msys2-runtime` | `mingw-w64-ucrt-x86_64-libgcc-16.2.0-7-any.pkg.tar.zst` | https://packages.msys2.org/ | https://mirror.msys2.org/mingw/ucrt64/mingw-w64-ucrt-x86_64-libgcc-16.2.0-7-any.pkg.tar.zst | 77,135 ไบต์ | `bc0ae31c582e0847964b4c8c4b55bb2404a9b7ddce7ebf0b176b6693b76e0c62` | ตรง |
| `msys2-runtime` | `mingw-w64-ucrt-x86_64-libstdc++-16.2.0-7-any.pkg.tar.zst` | https://packages.msys2.org/ | https://mirror.msys2.org/mingw/ucrt64/mingw-w64-ucrt-x86_64-libstdc%2B%2B-16.2.0-7-any.pkg.tar.zst | 795,665 ไบต์ | `4dd4b216b0e92ffa160127dd50620372609e98cb219ff1c5dcb9b3fbfe153253` | ตรง |

- ไฟล์ `.pkg.tar.zst` ของ MSYS2 ห่อเป็น zip โฟลเดอร์ละไฟล์ เพราะ .gitignore ไม่ได้กัน .zst · ขนาดกับค่า SHA-256 ในตารางเป็นของไฟล์ข้างใน
- MSYS2 คือที่แจกโปรแกรมที่คอมไพล์แล้วสำหรับ Windows ffmpeg ที่แนบอยู่ก็สร้างด้วยเครื่องมือของ MSYS2 · x265 SVT-AV1 aom คนทำแจกแต่ซอร์ส จึงใช้ของที่นี่
- vvenc คนทำแจกแต่ซอร์ส ไฟล์นี้เป็นของ f11894 ที่สร้างบน GitHub Actions StaxRip ชี้ให้โหลดจากที่เดียวกัน · เป็นที่เก็บเล็กของคนนอก ก่อนแนบไปกับโปรแกรมควรคอมไพล์เองจากซอร์ส
- สแกนด้วย Windows Defender แล้วไม่เจออะไร (22 ธ.ค. 2569)
- ✅ รันลองครบ 9 ตัว 22 ธ.ค. 2569 ภาพทดสอบ 640x360 24 เฟรม ทั้ง 8 และ 10 บิต ได้ครบ 24 เฟรมทุกตัว · vvenc ออกเป็น 10 บิตเสมอแม้ป้อน 8 บิต (ค่าตั้งต้นของมัน) · ตัวที่มาจาก MSYS2 ต้องมี dll ใน `_runtime/ucrt64/bin` อยู่ข้างกัน ได้แก่ libgcc libstdc++ libwinpthread
- สัญญา x264 x265 GPL-2.0 ขึ้นไป · SVT-AV1 aom vvenc BSD-3-Clause-Clear หรือ BSD ตามไฟล์ LICENSE ของแต่ละตัว · rav1e BSD-2-Clause · ต้องแนบไฟล์สัญญาตอนแนบไปกับโปรแกรม

## เครื่องมือคอมไพล์ตัวเข้ารหัสวิดีโอ

โหลด 22 ธ.ค. 2569 (BUGS ข้อ 994.9) · เก็บที่ `build-tools/` แตกไว้ที่ `D:\dev\build-tools` ใช้ได้เลยไม่ต้องติดตั้ง ไม่ได้แก้ค่าของ Windows · ไม่แนบไปกับโปรแกรม · ไม่ขึ้น git

| ไฟล์ | โหลดจาก | ขนาด | SHA-256 | เทียบกับค่าที่ต้นทางประกาศ |
|---|---|---|---|---|
| `cmake-4.5.2-windows-x86_64.zip` | https://github.com/Kitware/CMake/releases/tag/v4.5.2 | 56,586,402 ไบต์ | `146cb18047db605762c0ac1297fc52236d6d03ac0b866a40bbd680534d96d01d` | ตรง |
| `nasm-3.02-win64.zip` | https://www.nasm.us/pub/nasm/releasebuilds/3.02/win64/ | 641,314 ไบต์ | `161d0bfaff53c2f9e9f3e69fd0672323ebabafd1268976a5cec11be92a19aee7` | ต้นทางไม่ประกาศ |

- เปิดดูเลขรุ่นได้ทั้งสองตัว · Windows Defender ไม่เจออะไร · ตัวคอมไพล์ C++ ใช้ของ Visual Studio Build Tools ที่ `D:\VS\BuildTools` ที่มีอยู่แล้ว
- ✅ ลองคอมไพล์แล้ว 22 ธ.ค. 2569 (BUGS ข้อ 1005.2) vvenc SVT-AV1 aom x265 ผ่านครบ ผลอยู่ `D:\dev\encoders\_built` สคริปต์ `docs/research/encode/tools/8-build-encoders.sh` · 🔴 CMake 4.5 ไม่ส่งค่าให้ nasm ตอนทำ x265 สคริปต์ใส่ให้เองแล้ว

## พจนานุกรมเสียงอ่านคันจิ KANJIDIC2 · แคลร์โหลด 22 ธ.ค. 2569 (BUGS ข้อ 1035.1)

| ไฟล์ | มาจาก | ขนาด (ไบต์) | ค่า SHA-256 ที่แคลร์คำนวณ |
|---|---|--:|---|
| `kanjidic2.xml.gz` (รุ่น 2026-356 ไม่ได้เก็บไว้ในโฟลเดอร์นี้ โหลดใหม่ได้) | https://www.edrdg.org/kanjidic/kanjidic2.xml.gz (ทางการของ EDRDG อัปเดตทุกวัน ค่า SHA-256 เปลี่ยนตามวัน) | 1,488,572 | `f930ab24f2f9ef079fc5eb67514bea28d4ad009271cc140265d697f892c8ca4d` |

แปลงเป็น `src/lib/kanjiReadings.json` (เสียงอ่าน 3,231 ตัว) กับ `src/lib/kanjidic.tsv` (พจนานุกรม 13,108 ตัว BUGS ข้อ 1037) ด้วย `node scripts/make-kanji-readings.mjs <ที่อยู่ไฟล์>` · สัญญา CC BY-SA 4.0 ข้อความอยู่ `src-tauri/tools/licenses/KANJIDIC2-CC-BY-SA-4.0.txt`

## ความหมายของคันจิหายาก Unihan กับ CC-CEDICT · แคลร์โหลด 22 ธ.ค. 2569 (BUGS ข้อ 1037.4)

| ไฟล์ | มาจาก | ขนาด (ไบต์) | ค่า SHA-256 ที่แคลร์คำนวณ |
|---|---|--:|---|
| `Unihan.zip` (Unicode 18.0 ไม่ได้เก็บไว้ โหลดใหม่ได้) | https://www.unicode.org/Public/UCD/latest/ucd/Unihan.zip (ทางการของ Unicode) | 8,340,649 | `4c93ea9c1f636451729a840978f1667a53886af37ba854fdcce109721c63d43e` |
| `cedict_1_0_ts_utf-8_mdbg.txt.gz` (ไม่ได้เก็บไว้ อัปเดตเรื่อย ๆ ค่า SHA-256 เปลี่ยนตามวัน) | https://www.mdbg.net/chinese/export/cedict/ (ทางการของ CC-CEDICT) | 3,992,323 | `b194594c7d513831fb534948cc38d7731fd8ed981b8966dd8413c1094490689d` |

ใช้เติมความหมายให้คันจิที่ KANJIDIC2 ไม่ได้ให้ไว้ ผลอยู่ `src/lib/kanji-more.tsv` คอลัมน์ที่มาบอกว่าแต่ละตัวมาจากไหน (unicode cedict same)

## ความหมายภาษาญี่ปุ่นของคันจิ วิกิพจนานุกรมภาษาญี่ปุ่น · แคลร์ดึง 23 ธ.ค. 2569 (BUGS ข้อ 1037.6)

ดึงหน้าคันจิ 13,108 ตัวผ่าน API ของ https://ja.wiktionary.org/ ไม่ได้เก็บไว้ ใช้แปลเป็นไทยทีละคันจิ ผลอยู่ `src/lib/kanji-thai.tsv` คอลัมน์แปลจากบอกว่าแต่ละตัวแปลจากญี่ปุ่น (ja) อังกฤษ (en) หรือเสียงอ่าน (kun) คอลัมน์สุดท้ายเป็น ? คือยังไม่แน่ใจ แก้คำแปลในไฟล์นั้นได้ตรง ๆ · สัญญา CC BY-SA 4.0 ข้อความอยู่ `src-tauri/tools/licenses/Wiktionary-CC-BY-SA-4.0.txt`
