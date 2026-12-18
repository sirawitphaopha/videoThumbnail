# ข้อมูลเทสของตัวเก่ากลับมาแสดง

> รับงานจาก BUGS ข้อ 616.1 · 15 ธ.ค. 2569 · [docs/bugs/BUGS-600-699.md](bugs/BUGS-600-699.md)

## คำพี่กัน
> "อ่านไม่ได้เหรอ ทำให้อ่านให้ได้"

## ต้นเหตุ
ข้อมูลของโปรแกรมถูกเก็บไว้ใน AppData แยกของแพ็กเกจ Claude (MSIX) ที่
`C:\Users\User\AppData\Local\Packages\Claude_pzs8sxrjxfjjc\LocalCache\Roaming\com.pkh.medikammer`
(library.json, settings.json, pending.json, library-backups) กับ
`...\LocalCache\Local\com.pkh.medikammer` (jav_covers, cache, graphcache, thumbs, models ฯลฯ)
แคลร์เปิดโปรแกรมจาก DeepSeek Harness ซึ่งไม่ใช่ MSIX โปรแกรมจึงอ่าน AppData ปกติที่ยังไม่มีข้อมูล

## สิ่งที่ทำ
- ลอกข้อมูล Roaming ทั้งก้อนไป `C:\Users\User\AppData\Roaming\com.pkh.medikammer`
- ลอกข้อมูล Local ไป `C:\Users\User\AppData\Local\com.pkh.medikammer` (ไม่รวมโฟลเดอร์ EBWebView)
- ปิดแล้วเปิดโปรแกรมใหม่ โปรแกรมอ่านค่าตั้งกับคลังจาก AppData ปกติได้แล้ว
- สำรองค่าตั้งเดิมไว้ที่ `D:\dev\tmp\roaming-backup`

## ผลตรวจ
- เปิดโปรแกรมใหม่เห็นข้อมูลเดิม 30 เรื่อง ชั้นวางหนัง 3 เรื่อง คลังหนังผู้ใหญ่ 27 เรื่อง ดึงล่าสุด 25 เรื่อง
- โฟลเดอร์หนังเดิม `D:\dev\tmp\ชั้นเสียงซับ` กับ `D:\AV test` ยังอยู่ครบ
- คัดลอก Roaming 31 ไฟล์ 1.2 MB · Local 22,851 ไฟล์ 640 MB (ไม่รวม EBWebView 455.7 MB)
- ยังไม่ได้ commit

## ภาพ

![เปิดโปรแกรมใหม่แล้วเห็นชั้นวางหนัง 3 เรื่องกับคลังหนังผู้ใหญ่ 27 เรื่อง](report-2026-12-15/04-old-data-back.png)
