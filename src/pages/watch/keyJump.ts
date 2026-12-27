/* ไปคีย์เฟรมก่อนหน้าหรือถัดไปจากเฟรมที่ภาพอยู่ แบบ Shift + ลูกศรของ MPC-HC (BUGS ข้อ 1258) */

/** keys เลขเฟรมของคีย์เฟรมเรียงจากน้อยไปมาก · slack เฟรมที่หนังเดินเลยคีย์เฟรมไปแล้วยังนับว่าอยู่ตรงนั้น
 * กดถอยซ้ำตอนหนังเล่นอยู่จึงไปตัวก่อนหน้า ไม่ค้างที่ตัวเดิม · ไม่มีให้ไปคืน null */
export function keyFrom(keys: number[], frame: number, dir: 1 | -1, slack = 0): number | null {
  const after = keys.findIndex((k) => (dir > 0 ? k > frame : k >= frame - slack));
  if (dir > 0) return keys[after] ?? null;
  // ทุกตัวอยู่ก่อนเฟรมนี้ ตัวก่อนหน้าคือตัวสุดท้าย
  return keys[(after < 0 ? keys.length : after) - 1] ?? null;
}
