// บอก Playwright ว่าเบราว์เซอร์อยู่ใน node_modules ของโปรเจกต์ (BUGS ข้อ 1069) · import ไฟล์นี้ก่อน playwright เสมอ
// ตั้งในตัวไฟล์ไม่ทัน import ทุกตัวทำงานก่อนบรรทัดแรกของไฟล์ ตัวตรวจที่รันเดี่ยวจึงหาเบราว์เซอร์ไม่เจอ
process.env.PLAYWRIGHT_BROWSERS_PATH ??= "0";
