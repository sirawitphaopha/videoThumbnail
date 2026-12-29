/* แยกข้อความผิดพลาดของการดึงข้อมูลเป็นเหตุผลทีละเว็บ ใช้ทั้งข้อความในตาราง (JavFetchErr.tsx) และตัวแยกว่าหาไม่เจอ (javMiss.ts)
   ข้อความจากฝั่ง Rust (fetch.rs) รูปแบบ ดึงข้อมูล <รหัส> ไม่สำเร็จ (<เว็บ>: <เหตุผล> · <เว็บ>: <เหตุผล>) · ใช้เวลา <เวลา> */

/** แยกเหตุผลทีละเว็บ · คั่นด้วย " · " ที่ตามด้วยชื่อเว็บกับโคลอน (เหตุผลของเว็บเดียวมี · ข้างในได้) */
export function splitFetchErr(err: string): { sites: { site: string; why: string }[]; took: string } | null {
  const m = err.match(/^ดึงข้อมูล \S+ ไม่สำเร็จ \(([\s\S]*)\)(?: · ใช้เวลา ([\s\S]*))?$/);
  if (!m) return null;
  const sites = m[1].split(/ · (?=[A-Za-z0-9][\w.\- ]{0,24}: )/).map((s) => {
    const i = s.indexOf(": ");
    return i > 0 ? { site: s.slice(0, i), why: s.slice(i + 2) } : { site: "", why: s };
  });
  return { sites, took: m[2] ?? "" };
}
