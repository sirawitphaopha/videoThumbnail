/* ใบตรวจเทียบต้นฉบับของไฟล์ที่แปลง เป็นข้อความของแต่ละแถว (BUGS ข้อ 1212 · AUDIT encode ข้อ 105) · ฟังก์ชันล้วน ไม่รู้จักหน้าจอ
   Rust เป็นคนเทียบและตัดสิน (vencode/proof.rs) ที่นี่แค่เขียนให้คนอ่าน */
import type { ProofItem, ProofRow, ProofVerdict } from "../api";
import { clock } from "../contactSheet";
import { langName } from "../langs";
import { NONE } from "./describe";

export type ProofLine = {
  key: string;
  item: ProofItem;
  name: string;
  /** ภาษากับชื่อแทร็กเต็ม ว่างคือไม่มี */
  more: string;
  old: string;
  now: string;
  verdict: ProofVerdict;
  said: string;
};

const NAMES: Record<ProofItem, string> = {
  picture: "ภาพ",
  sound: "เสียง",
  subs: "ซับ",
  chapters: "บท",
  fonts: "ฟอนต์",
  cover: "ปก",
};
const SAID: Record<ProofVerdict, string> = {
  exact: "ตรงทุกไบต์",
  whole: "ครบ",
  left: "ไม่ได้เอามา",
  lost: "ไม่ครบ",
  unknown: "เทียบไม่ได้",
};
const UNITS: Record<Exclude<ProofItem, "sound">, string> = {
  picture: "เฟรม",
  subs: "บรรทัด",
  chapters: "บท",
  fonts: "ไฟล์",
  cover: "รูป",
};

/** เลขกับหน่วยอยู่บรรทัดเดียวกัน */
function amount({ item, verdict }: ProofRow, value: number): string {
  if (verdict === "unknown") return NONE;
  if (item === "sound") return value > 0 ? clock(Math.round(value)) : NONE;
  return `${value.toLocaleString("en-US")}\u00a0${UNITS[item]}`;
}

/** ภาพที่เทียบทุกจุดแล้วตรง ไฟล์ไม่ได้ตรงทุกไบต์ เพราะเข้ารหัสใหม่ */
const said = ({ item, verdict }: ProofRow) =>
  item === "picture" && verdict === "exact" ? "ตรงทุกจุดภาพ" : SAID[verdict];

/** ชื่อแทร็กที่ขึ้นต้นด้วยชื่อภาษาอยู่แล้ว ไม่บอกภาษาซ้ำ */
function trackName({ lang, title }: ProofRow): string {
  const known = lang && lang !== "und" ? langName(lang) : "";
  return title.startsWith(known) ? title : `${known} ${title}`.trim();
}

export const proofLines = (rows: ProofRow[]): ProofLine[] =>
  rows.map((row) => ({
    key: `${row.item}${row.track}`,
    item: row.item,
    name: row.track ? `${NAMES[row.item]} ${row.track}` : NAMES[row.item],
    more: trackName(row),
    old: amount(row, row.old),
    now: amount(row, row.new),
    verdict: row.verdict,
    said: said(row),
  }));

const SHORT: ProofVerdict[] = ["lost", "unknown"];

/** เหตุที่ยังไม่ควรทิ้งต้นฉบับ null คือครบทุกอย่าง · ด่านจริงอยู่ฝั่ง Rust (queue/trash.rs) */
export function proofWhy(rows: ProofRow[] | undefined): string | null {
  const short = proofLines((rows ?? []).filter((row) => SHORT.includes(row.verdict)));
  if (!short.length) return null;
  const names = short.map((line) => line.name).join(" ");
  return short.every((line) => line.verdict === "unknown")
    ? `ยังเทียบ${names} กับต้นฉบับไม่ได้ จึงเก็บต้นฉบับไว้ก่อน`
    : `ไฟล์ใหม่มี${names} ไม่ครบเท่าต้นฉบับ จึงเก็บต้นฉบับไว้ก่อน`;
}
