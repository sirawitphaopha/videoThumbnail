/* นักแสดงที่ชื่อยังตรวจไม่ได้ ไม่มีชื่อญี่ปุ่นหรือไม่มีคำอ่าน ตัวสะกดโรมันอาจผิด (BUGS ข้อ 1436.2 พี่กัน "จะได้รู้ว่าคนนี้ข้อมูลอาจจะยังไม่ถูกต้อง") */
import type { Actress, ActressProfile } from "./api";
import { japaneseName } from "./japaneseName";
import { fromProfile } from "./nameReaders";

/** ขาดชื่อญี่ปุ่น ขาดคำอ่าน หรือครบแล้ว */
export type NameGap = "kanji" | "kana" | "";

/** เขียนด้วยคานะล้วนอ่านได้ในตัว ชื่อในวงการเป็นตัวอังกฤษ (AIKA) ไม่มีคำอ่านให้ตรวจ */
const readsItself = (jp: string) => /^[\u3040-\u30ff\s・]+$/.test(jp) || /^\p{ASCII}+$/u.test(jp);

/** ดูจากข้อมูลทุกเรื่องของคนนี้กับประวัติจาก minnano-av */
export function nameGap(name: string, acts: Actress[], profiles: Record<string, ActressProfile>): NameGap {
  const all = [...acts, { name, romaji: name, kanji: "", aliases: [] }];
  const jp = all.map((a) => japaneseName(a, profiles)).find(Boolean);
  if (!jp) return "kanji";
  if (readsItself(jp) || acts.some((a) => a.kana?.trim()) || profiles[name.trim()]?.kana.trim()) return "";
  return all.some((a) => fromProfile({ ...a, kanji: a.kanji || jp }, profiles)?.kana.trim()) ? "" : "kana";
}

/** ข้อความบนการ์ด กับประโยคเต็มในแผงของคนนั้น */
export const GAP_SAY = {
  kanji: { short: "ยังไม่มีชื่อญี่ปุ่น", full: "ยังไม่มีชื่อญี่ปุ่นให้ตรวจ ชื่อโรมันนี้อาจสะกดไม่ถูก" },
  kana: { short: "ยังไม่มีคำอ่าน", full: "ยังไม่มีคำอ่านให้ตรวจ ชื่อโรมันนี้อาจสะกดไม่ถูก" },
} as const;
