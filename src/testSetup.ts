/* ของที่ไฟล์ใน src/lib แตะตอนโหลด แต่ไม่มีในเทสที่ไม่เปิดหน้าเว็บ (BUGS ข้อ 729.2) · ทางลัดตัวตรวจ window.__* เขียนลงตัวแปรกลางแทน */
(globalThis as unknown as { window: typeof globalThis }).window ??= globalThis;
