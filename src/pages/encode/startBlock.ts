/* ปุ่มเริ่มกดไม่ได้เพราะอะไร (BUGS ข้อ 1069) · ข้อที่ขัดกันมาจาก venc_check ของ Rust ที่นี่แค่รวมเป็นประโยค */
import type { EncodeItem } from "../../lib/api";
import type { Checks } from "../../lib/encode/checks";

/** go เรื่องที่ต้องไปแก้ กดเหตุผลแล้วเลือกเรื่องนั้นให้ · full เหตุเต็มเมื่อ text ย่อไว้ ขึ้นตอนชี้ */
export type StartBlock = { text: string; go?: string; full?: string };
/** ยาวกว่านี้เกินสองบรรทัดของแถบล่างที่จอ 1280 (BUGS ข้อ 1154) */
const LONG = 60;

export function startBlock(p: {
  items: EncodeItem[];
  waiting: EncodeItem[];
  checks: Checks;
  broken: string | null;
  loaded: boolean;
}): StartBlock | null {
  if (!p.loaded) return { text: "กำลังอ่านคิว" };
  if (p.broken) return { text: "อ่านคิวที่จำไว้ไม่ได้" };
  if (!p.items.length) return { text: "ยังไม่มีไฟล์ในคิว" };
  if (!p.waiting.length) return { text: "ไม่มีเรื่องที่รอแปลง" };
  if (p.waiting.every((x) => !x.source)) return { text: "กำลังอ่านไฟล์" };
  const stuck = p.waiting.flatMap((it) => {
      const why = p.checks.of(it)?.find((x) => x.block);
      return why ? [{ it, why }] : [];
    }),
    first = stuck[0];
  if (!first) return null;
  const go = first.it.id,
    { text, field } = first.why;
  if (stuck.length > 1) return { text: `${stuck.length} เรื่องตั้งค่าไว้ใช้ด้วยกันไม่ได้`, go };
  // เหตุเต็มอ่านได้ในแผงขวาเมื่อกดไปที่เรื่องนั้น หรือชี้ค้างไว้
  if (field === "video.exe") return { text: "ตัวเข้ารหัสที่เลือกไว้ใช้ไม่ได้", go, full: text };
  if (text.length > LONG) return { text: "ค่าที่ตั้งไว้ใช้ด้วยกันไม่ได้", go, full: text };
  return { text, go };
}
