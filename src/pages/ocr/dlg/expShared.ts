/* ค่าที่จำไว้กับตัวคิดของหน้าต่างส่งออก (แยกจาก OcrExportDialog.tsx BUGS ข้อ 1194) */
import { ocrApi, type OcrExpFormat, type OcrExpReq, type OcrExpRow } from "../../../lib/api";
import type { Tip } from "../../../lib/codecAdv";
import { tip } from "../../../lib/tips";
import { lineAns, type OcrRow } from "../../../lib/ocrJob";

export const KEY = "ms.ocrExport";
type Enc = OcrExpReq["enc"];
export type Saved = { fmt: string; top: "tag" | "down"; italic: boolean; enc: Enc };
const DEF: Saved = { fmt: "SubRip", top: "tag", italic: true, enc: "utf8bom" };
/** รายชื่อชนิดไฟล์ของ SeConv ถามครั้งเดียวแล้วจำ · หน้า OCR เรียกตั้งแต่เปิด ชนิดที่จำไว้จึงขึ้นทันทีตอนเปิดหน้าต่าง ไม่ขึ้น SubRip ก่อนแล้วสลับเอง */
export const BASE_FMTS: OcrExpFormat[] = [
  { id: "SubRip", name: "SubRip", ext: ".srt" },
  { id: "AdvancedSubStationAlpha", name: "Advanced Sub Station Alpha", ext: ".ass" },
];
export let fmtCache: OcrExpFormat[] | null = null;
let fmtLoad: Promise<OcrExpFormat[]> | null = null;
export function loadExpFormats(): Promise<OcrExpFormat[]> {
  fmtLoad ??= ocrApi.exportFormats().then(
    (v) => (fmtCache = v),
    () => (fmtCache = BASE_FMTS),
  );
  return fmtLoad;
}
export function load(): Saved {
  try {
    return { ...DEF, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
  } catch {
    return DEF;
  }
}

export const ENC_TIP: Tip = tip("OcrExportDialog.ENC_TIP");
export const POS_TIP: Tip = tip("OcrExportDialog.POS_TIP");
export const FMT_TIP: Tip = tip("OcrExportDialog.FMT_TIP");
export const HTML_TIP: Tip = tip("OcrExportDialog.HTML_TIP");

export const nameOf = (p: string) => p.split(/[\\/]/).pop() ?? p;
export const dirOf = (p: string) => p.replace(/[\\/][^\\/]*$/, "");
const anOf = (r: OcrRow) => r.line?.anLines ?? [r.item.an];
export const hasTop = (r: OcrRow) => lineAns(r).some((a) => a >= 7);
/** รายการเลขภาพแบบประโยค "3, 9 และ 16" ไม่เกินหกเลข เกินนั้นต่อท้ายจำนวนที่เหลือ */
export function listNums(ns: number[]): string {
  if (ns.length <= 1) return ns.join("");
  if (ns.length <= 6) return `${ns.slice(0, -1).join(", ")} และ ${ns[ns.length - 1]}`;
  return `${ns.slice(0, 6).join(", ")} และอีก ${ns.length - 6} ภาพ`;
}
/** จำนวนแถวที่จะได้ ตามกติกาเดียวกับ lines_of ใน ocrexport.rs */
export function countLines(rows: OcrRow[], top: "tag" | "down"): number {
  let n = 0;
  for (const r of rows) {
    const ls = r.text
      .replace(/\r\n/g, "\n")
      .split("\n")
      .filter((l) => l.trim());
    if (!ls.length) continue;
    if (top !== "tag") {
      n++;
      continue;
    }
    const an = lineAns(r);
    let prev = -1;
    ls.forEach((_, i) => {
      const a = an[i] ?? 2;
      if (a !== prev) {
        n++;
        prev = a;
      }
    });
  }
  return n;
}
export function expRows(rows: OcrRow[]): OcrExpRow[] {
  return rows.map((r) => ({
    start: r.item.start,
    end: r.item.end,
    text: r.state === "done" ? r.text : "",
    an: anOf(r),
  }));
}

export type Run =
  | { s: "idle" }
  | { s: "busy" }
  | { s: "done"; path: string; lines: number; badChar: string | null }
  | { s: "exists"; path: string }
  | { s: "failed"; err: string };
export type HtmlRun =
  | { s: "idle" }
  | { s: "busy"; pct: number }
  | { s: "done"; folder: string; images: number }
  | { s: "failed"; err: string };
