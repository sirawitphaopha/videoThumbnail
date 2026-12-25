/* ตัวช่วยแบ่งไฟล์หน้าจอ React ที่ยาวเกิน โดยไม่พิมพ์เนื้อโค้ดใหม่ (BUGS ข้อ 1194)
   ยกโค้ดเดิมทั้งก้อนไปไฟล์ใหม่ คำนวณเองว่าแต่ละชิ้นใช้ค่าอะไร ต้อง import อะไร ชื่อที่ไม่ใช้แล้วเอาออกให้
   เขียนสูตรเป็นไฟล์ชั่วคราวใน scripts แล้วรัน ลองโดยไม่ใส่ write ก่อน ดูความยาวของทุกไฟล์กับก้อนยาวสุด

   import { load, stage, part, place } from "./split-react.mjs";
   let t = await load("src/pages/x/XPage.tsx");
   t = stage(t, "XPage", "useXFile", null, "const pick", "เปิดไฟล์", { type: "XProps", out: "x1", outType: "X1" });
   t = part(t, "XPage", "XFoot", '<div className="foot">', "แถบล่าง", { pg: "XPg" });
   console.log(await place("src/pages/x/XPage.tsx", t, { "useXFile.ts": { head: "/* … *\/", take: ["useXFile", "X1"] } }, { write: true }));

   เลือกใช้ · hook ยกค่ากับงานทั้งหมด · stage ยกทีละช่วงต่อกันเป็นโซ่ · part ยกแท็ก · row ยกแถวใน map
   lift ยกทางแยกของหน้าคนละสภาพ เรียกเป็นฟังก์ชัน · openProps เปลี่ยนค่าที่แกะในวงเล็บเป็นก้อนเดียว · swap แทนข้อความหนึ่งจุด
   แบ่งแล้วตรวจตามสกิล file-split ข้อ 3 เหมือนแบ่งมือ · ตัวตรวจของตัวช่วยนี้ scripts/check-split-react.mjs */
export { hook, openProps, stage } from "./lib/split-react/hooks.mjs";
export { lift, part, row } from "./lib/split-react/parts.mjs";
export { load, place, swap, tidy } from "./lib/split-react/place.mjs";
