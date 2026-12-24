// แถวบนจอตรงกับช่องที่ Rust ส่งไหม คืนรายการที่ผิด ว่างคือตรง (แผน encode ชั้น 4.2) · ฟังก์ชันล้วน ใช้ทั้งหน้าจำลองกับโปรแกรมจริง
import { KIND } from "./names.mjs";

const UNITS = ["B", "KB", "MB", "GB", "TB"];
/** ทุกขนาดไฟล์ในข้อความ เป็นไบต์ */
export const sizesIn = (text) =>
  [...text.matchAll(/([\d.,]+)\s*(TB|GB|MB|KB|B)\b/g)].map(
    ([, n, unit]) => Number(n.replaceAll(",", "")) * 1024 ** UNITS.indexOf(unit),
  );
/** ปัดบนจอได้สามหลัก คลาดไม่เกินหนึ่งในร้อย */
const near = (a, b) => Math.abs(a - b) <= Math.abs(b) * 0.011;
export const numbersIn = (text) => [...text.matchAll(/\d+(?:\.\d+)?/g)].map((m) => Number(m[0]));

/** เลขคะแนนกับชื่อแบบวัดในช่องเดียวกัน */
export function scoreWrong(text, score) {
  const name = KIND[score.kind],
    bad = [];
  if (!text) return [`${name} ไม่ขึ้นบนแถว`];
  if (!text.toLowerCase().includes(name.toLowerCase())) bad.push(`ช่อง ${name} ไม่มีชื่อแบบวัด “${text}”`);
  if (score.mean === null) {
    if (!/[ก-๙]/.test(text) || numbersIn(text.replaceAll(name, "")).length)
      bad.push(`${name} วัดไม่ได้ ต้องบอกเหตุผล ไม่ใช่เลข “${text}”`);
    return bad;
  }
  // Butteraugli ทั้งช่วงที่มีความหมายอยู่ใน 0 ถึง 2 ทศนิยมหลักเดียวสองระดับได้เลขเท่ากัน
  const off = score.kind === "butteraugli" ? 0.0051 : 0.051,
    shows = (value) => numbersIn(text.replaceAll(name, "")).some((n) => Math.abs(n - value) < off);
  if (!shows(score.mean)) bad.push(`${name} ต้องเป็น ${score.mean} เห็น “${text}”`);
  // ค่าเฉลี่ยของ VMAF สูงได้ทั้งที่บางเฟรมแตก ต้องเห็นเฟรมที่แย่คู่กันเสมอ
  if (score.kind === "vmaf" && !shows(score.low1)) bad.push(`VMAF ไม่บอกเลขต่ำสุดร้อยละหนึ่ง ${score.low1}`);
  return bad;
}

/** about คือที่ตัวจำลองบอกว่าภาพแต่ละช่องเป็นของค่าไหน ฉากไหน ไม่มีคือไม่ตรวจภาพ */
export function rowWrong(row, cell, about) {
  const bad = [],
    { whole } = cell;
  if (!sizesIn(row.size).some((n) => near(n, whole.bytes))) bad.push(`ขนาดต้องเป็น ${whole.bytes} เห็น “${row.size}”`);
  const told = sizesIn(row.sizeTold);
  if (![whole.low, whole.high].every((want) => told.some((n) => near(n, want))))
    bad.push(`ไม่บอกช่วงที่น่าจะเป็น ${whole.low} ถึง ${whole.high} เห็น “${row.sizeTold}”`);
  if (!/\d/.test(row.time)) bad.push(`ไม่บอกเวลาที่คาด “${row.time}”`);
  for (const score of cell.scores) bad.push(...scoreWrong(row.scores[score.kind] ?? "", score));
  if (Object.keys(row.scores).length !== cell.scores.length) bad.push(`ช่องคะแนนมี ${Object.keys(row.scores)}`);
  if (!row.use) bad.push("ไม่มีปุ่มใช้ค่านี้ที่กดได้");
  if (about) {
    const got = about.map((a, i) => (a ? `${a.value} ฉากที่ ${a.scene}` : `ช่อง ${i} ไม่ใช่ภาพของห้องนี้`)),
      want = cell.shots.map((_, i) => `${cell.value} ฉากที่ ${i}`);
    if (got.join() !== want.join()) bad.push(`ภาพเป็นของ ${got.join(" · ")} ต้องเป็น ${want.join(" · ")}`);
  }
  return bad;
}
