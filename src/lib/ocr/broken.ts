/* ตัวช่วยอ่านกับพจนานุกรมที่ใช้ไม่ได้ระหว่างอ่าน รวมเป็นชื่อละแถวให้หน้า OCR บอก */
import type { OcrRow } from "./state";

export type OcrBroken = { name: string; why: string; n: number };

/** รวมตามชื่อ เหตุผลเอาของภาพแรกที่เจอ */
export function brokenOf(rows: Pick<OcrRow, "line">[]): OcrBroken[] {
  const all = new Map<string, OcrBroken>();
  for (const [name, why] of rows.flatMap((r) => r.line?.broken ?? [])) {
    const seen = all.get(name);
    if (seen) seen.n += 1;
    else all.set(name, { name, why, n: 1 });
  }
  return [...all.values()];
}

/** ประโยคท้ายสรุปเมื่ออ่านครบ · ตัวช่วยใช้ไม่ได้ห้ามบอกว่าไม่มีภาพที่ควรตรวจ */
export function checkSay(flagged: number, broken: OcrBroken[]): string {
  if (flagged) return `มี ${flagged.toLocaleString("en-US")} ภาพที่ควรตรวจ`;
  if (broken.length) return `ยังบอกไม่ได้ว่าภาพไหนควรตรวจ เพราะ ${broken.map((b) => b.name).join(" กับ ")} ใช้ไม่ได้`;
  return "ไม่มีภาพที่ควรตรวจ";
}
