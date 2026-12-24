/* จุดเด่นบนกราฟบรรทัดโค้ด (BUGS ข้อ 481 พี่กันสั่ง "จดเด่นๆในหน้าตั้งค่าเรื่องกราฟ code และทำเวอร์ชั่น 13.10 สีเด่นๆ" · "อันนี้นับแค่ code ส่วนโปรแกรมน่ะ")
   ดาวหลักไมล์นับเฉพาะ Code ของตัวโปรแกรมจริง ไม่รวม Comment กับบรรทัดว่าง ได้ดาวทุกหนึ่งแสนบรรทัด (BUGS ข้อ 1179
   พี่กันสั่ง "ต้องนับโปรแกรมจริง ไม่รวมบรรทัดว่างเเละคอมเม้น ... ให้ดาวทีละเเเสน") ไม่ขึ้นกับตัวกรองที่เลือก หาจากข้อมูลเอง ไม่เขียนรหัส commit ตายตัว
   รุ่นเด่นเขียนเลขรุ่นไว้ตรงนี้ เติมรุ่นอื่นได้ */
import type { Group, GroupId, Point } from "./lineData";

/** รุ่นที่ให้เส้นกับเลขรุ่นเป็นสีเด่น */
export const HOT_VERS = ["0.13.10"];

/** ได้ดาวทุกกี่บรรทัด */
export const STAR_EVERY = 100_000;

/** ดาวบนกราฟ i จุดที่ปัก · y ความสูงของจุด หน่วยเดียวกับแกนตั้ง */
export type Star = { i: number; at: string; label: string; y: number };

/** กลุ่มที่เป็นตัวโปรแกรมจริง อยู่ในโปรแกรมที่ติดตั้งและเป็นโค้ด */
export const appIds = (groups: Group[]): GroupId[] => groups.filter((g) => g.live && g.code).map((g) => g.id);

/** บรรทัด Code ของตัวโปรแกรมใน commit หนึ่ง */
export const programCode = (n: Point["n"], ids: GroupId[]): number => ids.reduce((s, g) => s + (n[g]?.[0] ?? 0), 0);

const starName = (k: number) => (k % 10 ? `${k} แสน` : `${k / 10} ล้าน`);

/** commit แรกที่ตัวโปรแกรมครบแต่ละแสน (ข้ามจุดตอนนี้ที่ยังไม่ commit) */
export function milestoneHits(pts: { n: Point["n"]; now?: boolean }[], groups: Group[]): Omit<Star, "y">[] {
  const ids = appIds(groups),
    out: Omit<Star, "y">[] = [];
  let next = 1;
  pts.forEach((p, i) => {
    if (p.now) return;
    // commit เดียวเพิ่มเกินแสนได้ ปักดาวที่มากที่สุดดวงเดียว ป้ายจะได้ไม่ทับกัน
    const got = Math.floor(programCode(p.n, ids) / STAR_EVERY);
    if (got < next) return;
    out.push({ i, at: String(got * STAR_EVERY), label: `ตัวโปรแกรมครบ ${starName(got)}บรรทัด` });
    next = got + 1;
  });
  return out;
}
