/* ข้อมูลความสว่างรายฉากของต้นฉบับจะเป็นยังไงในไฟล์ใหม่ และคำที่ขึ้นบนจอ (แผน encode ชั้น 5.2)
   เก็บได้ไหมให้ Rust ตอบ หน้าจอไม่เดาเอง · เรื่องที่ไม่มีข้อมูลนี้ไม่ถาม หนังส่วนใหญ่จึงไม่ช้าลง */
import type { EncodeItem } from "../api";
import { dynamicApi, type DynamicFate, type DynamicRow } from "../api/dynamic";
import { itemAsker } from "./askItems";

/** ถามไม่สำเร็จได้รายการว่าง ไม่ขึ้นป้ายที่ไม่รู้ว่าจริงไหม */
const asker = itemAsker<DynamicRow[]>((job) => dynamicApi.rows(job).catch(() => []));
const keyOf = ({ job: { src, spec, crop, burn } }: EncodeItem) => JSON.stringify([src, spec, crop, burn]);

export const hasDynamic = (it: EncodeItem) => !!it.source && (!!it.source.video.dv || it.source.video.plus);
export type DynamicTell = (it: EncodeItem) => DynamicRow[] | undefined;
export function useDynamics(items: EncodeItem[]): DynamicTell {
  return asker.useAnswers(items.filter(hasDynamic), keyOf).of;
}
/** ของแถวเดียวในคิว */
export const useDynamicRows = (id: string) => asker.useAnswer(id);

/** ป้ายสั้นในแถวคิว ชื่อเต็มกับเหตุผลอยู่ตอนชี้ */
export function hintText({ kind, name, fate }: DynamicRow): string {
  const short = kind === "plus" ? "HDR10+" : "DV";
  if (fate === "drop") return `ไม่มี ${short}`;
  if (fate === "convert81") return "DV 8.1";
  return name.replace("Dolby Vision", short);
}
export function lineText({ name, fate, why }: DynamicRow): string {
  if (fate === "drop") return `${name} ไม่ไปด้วยเพราะ${why}`;
  if (fate === "convert81") return `${name} ${why}`;
  return `เก็บ ${name} ไว้ทุกเฟรม${why ? `  ${why}` : ""}`;
}

export type DynamicLine = { fate: DynamicFate; text: string };
/** บรรทัดใต้ตัวเลือก HDR · หลายเรื่องรวมเหตุเดียวกันเป็นบรรทัดเดียว · null คือยังรอคำตอบ */
export function dynamicLines(items: EncodeItem[], tell: DynamicTell): DynamicLine[] | null {
  const asked = items.filter(hasDynamic),
    told = asked.map(tell);
  if (told.some((rows) => !rows)) return null;
  const all = told.flatMap((rows) => rows ?? []);
  if (items.length === 1) return all.map((row) => ({ fate: row.fate, text: lineText(row) }));
  const same = new Map<string, { fate: DynamicFate; n: number }>();
  for (const row of all) {
    const text = lineText(row);
    same.set(text, { fate: row.fate, n: (same.get(text)?.n ?? 0) + 1 });
  }
  return [...same].map(([text, { fate, n }]) => ({ fate, text: `${n} เรื่อง ${text}` }));
}
