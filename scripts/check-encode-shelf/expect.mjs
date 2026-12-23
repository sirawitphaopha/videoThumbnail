// คำตอบที่ถูกของชั้นไฟล์ที่แปลง คิดเองจากข้อมูลของ Rust จำลอง ไม่อ่านจากโค้ดหน้าจอ (BUGS ข้อ 1105 · ข้อตกลง 1.5 หัวข้อ 3)
import { fmtSize } from "../../src/lib/format.ts";

export { fmtSize };
/** เล็กลงกี่เปอร์เซ็นต์ ติดลบคือใหญ่ขึ้น */
export const savedPercent = (x) => (1 - x.size / x.srcSize) * 100;
/** ประหยัดรวมคิดเฉพาะที่ไฟล์ยังอยู่ ส่วนที่ใหญ่ขึ้นหักออก */
export const savedBytes = (list) => list.filter((x) => x.here).reduce((sum, x) => sum + x.srcSize - x.size, 0);

const thai = new Intl.Collator("th", { numeric: true });
/** ลำดับที่ถูกของแต่ละแบบเรียง ชื่อตรงกับที่ขึ้นในดรอปดาวน์ */
export const ORDERS = {
  แปลงล่าสุด: (a, b) => a.at >= b.at,
  แปลงก่อนสุด: (a, b) => a.at <= b.at,
  "ชื่อ ก–ฮ": (a, b) => thai.compare(a.title, b.title) <= 0,
  "ชื่อ ฮ–ก": (a, b) => thai.compare(a.title, b.title) >= 0,
  เล็กลงมากสุด: (a, b) => savedPercent(a) >= savedPercent(b) - 1e-9,
  เล็กลงน้อยสุด: (a, b) => savedPercent(a) <= savedPercent(b) + 1e-9,
  ไฟล์ใหม่ใหญ่สุด: (a, b) => a.size >= b.size,
  ไฟล์ใหม่เล็กสุด: (a, b) => a.size <= b.size,
};
/** คู่แรกที่เรียงผิด ไม่มีคือเรียงถูกทั้งแถว */
export function wrongPair(list, right) {
  const at = list.findIndex((x, i) => i && !right(list[i - 1], x));
  return at < 0 ? null : [list[at - 1].title, list[at].title];
}
/** ตัวกรองแต่ละแบบต้องเหลือเรื่องไหน · หาไฟล์ไม่เจอรวมไดรฟ์ที่ไม่ได้ต่อและยังไม่ตอบ */
export const FILTERS = {
  ยังไม่ขึ้นชั้น: (x) => !x.onShelf,
  อยู่บนชั้น: (x) => x.onShelf,
  หาไฟล์ไม่เจอ: (x) => !x.here,
  ทั้งหมด: () => true,
};
/** ค่าของ data-here ตามที่ Rust บอก */
export const hereMark = (x) => (x.here ? "yes" : x.away);

/** คำที่ต้องอยู่ใต้ปกของเรื่องหนึ่ง */
export function underCover(x) {
  const percent = Math.round(Math.abs(savedPercent(x))),
    want = [fmtSize(x.srcSize), fmtSize(x.size), x.line];
  return { want: percent ? [...want, `${percent}%`] : want, grew: x.size > x.srcSize };
}
/** เวลาที่ใช้เป็นชั่วโมง นาที วินาที ตรงแบบไหนก็ได้ */
export const spans = (seconds) => {
  const s = Math.round(seconds),
    h = Math.floor(s / 3600),
    m = Math.floor((s % 3600) / 60);
  return h ? new RegExp(`${h}\\s*(ชั่วโมง|ชม\\.?|:)\\s*0?${m}`) : new RegExp(`${m}\\s*(นาที|:)`);
};
