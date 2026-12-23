/* ปุ่มเริ่มกดไม่ได้เพราะอะไร (BUGS ข้อ 1069) · ข้อที่ขัดกันมาจาก venc_check ของ Rust ที่นี่แค่รวมเป็นประโยค */
import type { EncodeItem } from "../../lib/api";
import type { Checks } from "../../lib/encode/checks";

/** go เรื่องที่ต้องไปแก้ กดเหตุผลแล้วเลือกเรื่องนั้นให้ */
export type StartBlock = { text: string; go?: string };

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
  return {
    text: stuck.length > 1 ? `${stuck.length} เรื่องตั้งค่าไว้ใช้ด้วยกันไม่ได้` : first.why.text,
    go: first.it.id,
  };
}
