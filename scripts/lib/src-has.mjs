// เทียบข้อความในโค้ดโดยไม่สนการขึ้นบรรทัด ช่องว่าง และจุลภาคตัวท้าย ตัวจัดบรรทัดเปลี่ยนรูปแล้วตัวตรวจไม่แดงเอง (BUGS ข้อ 818)
const flat = (s) => s.replace(/\s+/g, "").replace(/,(?=[)\]}])/g, "");
/** โค้ด src มีท่อน text ไหม */
export const has = (src, text) => flat(src).includes(flat(text));
/** ท่อน a อยู่ก่อนท่อน b และมีครบทั้งคู่ */
export const before = (src, a, b) => {
  const s = flat(src),
    i = s.indexOf(flat(a)),
    j = s.indexOf(flat(b));
  return i >= 0 && j >= 0 && i < j;
};
