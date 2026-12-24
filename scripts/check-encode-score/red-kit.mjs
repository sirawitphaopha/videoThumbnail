// ตัวช่วยเขียนแบบที่ทำพังของชั้น 4.3 (red-set.mjs red-find.mjs และของ check-encode-worth) · คืนข้อความโค้ดที่ hurtPage ใส่ลงหน้าเว็บ
/**
 * ทำพังซ้ำทุกครั้งที่หน้าจอวาดใหม่ ก่อนตัวตรวจอ่านทัน · ใช้ตัวจับเวลาแล้วบางรอบตัวตรวจอ่านตอนยังไม่พัง ผลแดงบ้างไม่แดงบ้าง
 * fix ต้องไม่แก้ซ้ำเมื่อพังอยู่แล้ว ไม่งั้นวนไม่จบ
 */
export const always = (fix) => `() => {
  const fix = ${fix};
  new MutationObserver(fix).observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
}`;
