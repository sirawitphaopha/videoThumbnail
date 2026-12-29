/* เรื่องที่ควรให้คนใช้ช่วยดูชื่อไฟล์ ในหน้าต่างดึงข้อมูลจากรหัส (BUGS ข้อ 1398 พี่กัน "ระบบควรจะเตือนขึ้นมาถามว่าไม่เจอ"
   · ข้อ 1398.1 "ทั้งอ่านไม่ออก ทั้งไม่แน่ใจ ทั้งหาไม่เจอ บอกหมด") · หน้าต่างเตือนอยู่ JavMissDialog.tsx */
import { splitFetchErr } from "./fetchErr";
import type { Row } from "./useJavBatch";

/** unread อ่านรหัสจากชื่อไฟล์ไม่ออก · guess อ่านได้แต่ไม่แน่ใจ · notfound รู้รหัสแต่ทุกเว็บที่ตอบมาไม่มีเรื่องนี้ */
export type MissKind = "unread" | "guess" | "notfound";

// คำที่ฝั่ง Rust ใช้ แยกแบบเดียวกับ classify ใน app/javmeta/site_health.rs
const BLOCKED = /401|403|429|cloudflare|captcha|just a moment|บล็อก|ด่าน/i;
const ABSENT = /ไม่มีเรื่อง|ไม่พบ|ไม่มีข้อมูล|404|ส่งเรื่องอื่นมา|พาไปเรื่อง/;

/** กี่เว็บตอบว่าไม่มีเรื่องนี้ กี่เว็บเปิดไม่ได้จึงยังไม่รู้ · ไม่มีเว็บไหนตอบว่าไม่มีเลย คืน null เพราะไม่ใช่ความผิดของชื่อไฟล์ */
export function notFound(err: string): { absent: number; unknown: number } | null {
  const sites = splitFetchErr(err)?.sites ?? [];
  const absent = sites.filter((s) => !BLOCKED.test(s.why) && ABSENT.test(s.why)).length;
  return absent ? { absent, unknown: sites.length - absent } : null;
}

export function missKind(r: Pick<Row, "code" | "confidence" | "meta" | "err">): MissKind | null {
  if (!r.code.trim()) return r.meta ? null : "unread";
  if (notFound(r.err)) return "notfound";
  return r.confidence === "guess" ? "guess" : null;
}
