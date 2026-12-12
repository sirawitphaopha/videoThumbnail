/* จุดเด่นบนกราฟบรรทัดโค้ด (BUGS ข้อ 481 พี่กันสั่ง "จดเด่นๆในหน้าตั้งค่าเรื่องกราฟ code และทำเวอร์ชั่น 13.10 สีเด่นๆ" · "อันนี้นับแค่ code ส่วนโปรแกรมน่ะ")
   หลักไมล์นับเฉพาะกลุ่มตัวโปรแกรม (กลุ่มที่ live หน้าจอ สไตล์ Rust ข้อมูลภาษา) ทุกชนิดบรรทัด ไม่ขึ้นกับตัวกรองที่เลือก หาจากข้อมูลเอง ไม่เขียนรหัส commit ตายตัว
   รุ่นเด่นเขียนเลขรุ่นไว้ตรงนี้ เติมรุ่นอื่นได้ */
import type { Group, Point } from "./lineData";

/** รุ่นที่ให้เส้นกับเลขรุ่นเป็นสีเด่น */
export const HOT_VERS = ["0.13.10"];

/** หลักไมล์ของตัวโปรแกรม ครบเลขนี้ครั้งแรกที่ commit ไหน ปักป้ายที่ commit นั้น */
export const MILESTONES = [{ at: 100_000, label: "ตัวโปรแกรมครบแสนบรรทัด" }];

/** บรรทัดของตัวโปรแกรมทั้งหมดใน commit หนึ่ง รวมโค้ดจริง คอมเมนต์ บรรทัดว่าง ของกลุ่ม live */
export function programTotal(n: Point["n"], groups: Group[]): number {
  return groups.filter((g) => g.live).reduce((s, g) => { const c = n[g.id]; return s + (c ? c[0] + c[1] + c[2] : 0); }, 0);
}

/** commit แรกที่ตัวโปรแกรมครบแต่ละหลักไมล์ (ข้ามจุดตอนนี้ที่ยังไม่ commit) */
export function milestoneHits(pts: { n: Point["n"]; now?: boolean }[], groups: Group[]): { i: number; at: number; label: string }[] {
  const out: { i: number; at: number; label: string }[] = [];
  for (const m of MILESTONES) {
    const i = pts.findIndex((p) => !p.now && programTotal(p.n, groups) >= m.at);
    if (i > 0) out.push({ i, at: m.at, label: m.label });
  }
  return out;
}
