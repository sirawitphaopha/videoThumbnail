/* แยกข้อความผิดพลาดของการดึงข้อมูลเป็นเหตุผลทีละเว็บ ใช้ทั้งข้อความในตาราง (JavFetchErr.tsx) และตัวแยกว่าหาไม่เจอ (javMiss.ts)
   ข้อความจากฝั่ง Rust (fetch.rs) รูปแบบ ดึงข้อมูล <รหัส> ไม่สำเร็จ (<เว็บ>: <เหตุผล> · <เว็บ>: <เหตุผล>) · ใช้เวลา <เวลา> */

/** เว็บถามไม่ได้ ต่างจากเว็บตอบว่าไม่มีเรื่องนี้ ต่อไม่ติด ครบโควตา พักไว้ โดนกัน (site_rest.rs quota.rs fetch_net.rs) */
export const cantAsk = (why: string) =>
  /ปลายทางไม่ได้|ปลายทางไม่เจอ|ให้ถามได้|พักเว็บนี้ไว้|ยืนยันว่าเป็นคน|error: (?:401|403|429|5\d\d)/.test(why);

/** ที่เก็บปกใหญ่ หาแต่รูป ไม่มีข้อมูลหนัง ไม่นับว่าได้หรือไม่ได้ข้อมูล (add_hires ใน fetch_sources.rs) */
const COVER_ONLY = new Set(["FANZA รูปใหญ่", "XCITY", "av-channel"]);
/** จำนวนเว็บที่ให้ข้อมูล กับเว็บที่ไม่ให้พร้อมเหตุผล */
export function askedSplit(asked: { site: string; err: string }[]) {
  const info = asked.filter((a) => !COVER_ONLY.has(a.site)),
    failed = info.filter((a) => a.err).map((a) => ({ site: a.site, why: a.err }));
  return { got: info.length - failed.length, failed };
}

/** เหตุผลเป็นภาษาคน เดิมขึ้นข้อความดิบของ curl · ข้อความเต็มอยู่ตอนชี้ */
export function whySay(why: string): string {
  const code = why.match(/returned error: (\d{3})/)?.[1];
  if (!code) return why;
  return code === "404" ? "ไม่มีเรื่องนี้" : `เว็บปฏิเสธ ตอบรหัส ${code}`;
}

/** แยกเหตุผลทีละเว็บ · คั่นด้วย " · " ที่ตามด้วยชื่อเว็บกับโคลอน (เหตุผลของเว็บเดียวมี · ข้างในได้) */
export function splitFetchErr(err: string): { sites: { site: string; why: string }[]; took: string } | null {
  const m = err.match(/^ดึงข้อมูล \S+ ไม่สำเร็จ \(([\s\S]*)\)(?: · ใช้เวลา ([\s\S]*))?$/);
  if (!m) return null;
  const [, reasons = "", took = ""] = m;
  const sites = reasons.split(/ · (?=[A-Za-z0-9][\w.\- ]{0,24}: )/).map((s) => {
    const i = s.indexOf(": ");
    return i > 0 ? { site: s.slice(0, i), why: s.slice(i + 2) } : { site: "", why: s };
  });
  return { sites, took };
}
