# ข้อมูลของระบบ encode ในโปรแกรม

🔴 ไฟล์ในโฟลเดอร์นี้สร้างด้วย `node scripts/make-encode-data.mjs` ห้ามแก้ด้วยมือ แก้ที่ต้นทาง `docs/research/encode` แล้วรันใหม่ · ตรวจด้วย `node scripts/check-encode-data.mjs`

| ไฟล์ | มีอะไร |
|---|---|
| `presets.json` | ชุดตั้งต้น `[{id, group, name, note, limits?, spec}]` · spec คือ VideoEncodeSpec ครบทุกช่อง · id ห้ามเปลี่ยน ไฟล์ที่แปลงแล้วจำไว้ |
| `params/<ตัวเข้ารหัส>.json` | ค่าทุกตัวพร้อมคำอธิบายไทย · `ffmpeg` คือ ok ส่งได้ own ใช้ตัวเลือกของ ffmpeg ใน ffmpegNote no ต้องใช้ตัวเข้ารหัสตรง cli เรื่องไฟล์ warn ห้ามใช้ |
| `params/gpu.json` | ค่าของการ์ดจอสามยี่ห้อ ชื่อตาม NVEncC QSVEncC VCEEncC · `ffmpeg` บอกตัวเลือกที่ตรงกันของ ffmpeg ต่อยี่ห้อ |

ใน presets.json ค่าของการ์ดจอ VP9 ProRes DNxHR CineForm และ FFV1 ใช้ชื่อตัวเลือกของ ffmpeg · ตัวอื่นใช้ชื่อใน params
