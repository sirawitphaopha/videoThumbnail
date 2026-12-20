/* ช่องข้อมูลที่อ่านจากหน้าเว็บ กับตัวเทียบกับข้อมูลเดิม ของหน้าต่างเปิดเว็บหาข้อมูล (แยกจาก JavWebDialog.tsx BUGS ข้อ 856) */
import type { JavMeta } from "../../lib/api";

export type RegionPick = { text: string; links: string[]; imageUrl: string; cancel?: boolean };
export type Site = "javbus" | "javlibrary" | "javdb";
export const SITE_NAME: Record<Site, string> = { javbus: "JavBus", javlibrary: "JavLibrary", javdb: "JavDB" };
export const GRAB_FIELDS = [
  "code",
  "titleOrig",
  "titleEn",
  "releaseDate",
  "studio",
  "label",
  "series",
  "director",
  "actresses",
  "tags",
  "coverUrl",
] as const;
export type GrabField = (typeof GRAB_FIELDS)[number];
export const GRAB_LABEL: Record<GrabField, string> = {
  code: "รหัสหนัง",
  titleOrig: "ชื่อเรื่องต้นฉบับ",
  titleEn: "ชื่อเรื่องภาษาอังกฤษ",
  releaseDate: "วันวางขาย",
  studio: "ค่าย",
  label: "ป้าย",
  series: "ซีรีส์",
  director: "ผู้กำกับ",
  actresses: "นักแสดง",
  tags: "แท็ก",
  coverUrl: "ลิงก์ปก",
};
export const STATE_TEXT = { new: "ข้อมูลใหม่", same: "ตรงกับข้อมูลเดิม", over: "ต่างจากข้อมูลเดิม" } as const;
export const grabText = (m: JavMeta, f: GrabField): string => {
  if (f === "actresses")
    return m.actresses
      .map((a) => a.romaji || a.name || a.kanji)
      .filter(Boolean)
      .join(", ");
  if (f === "tags") return m.tags.join(", ");
  return String(m[f] ?? "");
};
/** เทียบข้อมูลที่อ่านได้กับข้อมูลเดิม: ใหม่ = ยังไม่มี, ตรง = เหมือนเดิม, ทับ = มีอยู่แล้วแต่ค่าไม่เหมือน */
export const fieldState = (
  got: JavMeta,
  old: JavMeta | undefined,
  f: GrabField,
): { kind: "new" | "same" | "over"; nv: string; was: string } => {
  const nv = grabText(got, f).trim();
  const was = old ? grabText(old, f).trim() : "";
  return { kind: !was ? "new" : nv === was ? "same" : "over", nv, was };
};
/** รวมรายชื่อนักแสดงจาก R18 (นามสกุลก่อน) กับชื่อจากหน้าเว็บ ไม่ให้ซ้ำ รวมชื่อกลับลำดับด้วย */
export function mergeActresses(primary: JavMeta["actresses"], extra: JavMeta["actresses"]): JavMeta["actresses"] {
  const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
  const keyOf = (a: JavMeta["actresses"][number]) => norm(a.romaji || a.name || a.kanji);
  const revOf = (a: JavMeta["actresses"][number]) => {
    const w = keyOf(a).split(" ");
    return w.length === 2 ? `${w[1]} ${w[0]}` : "";
  };
  const out = [...primary];
  for (const a of extra) {
    const k = keyOf(a);
    if (!k) continue;
    const r = revOf(a);
    const dup = out.some((x) => {
      const kx = keyOf(x),
        rx = revOf(x);
      return kx === k || (r && (kx === r || kx === k)) || (!!rx && rx === k) || (!!a.kanji && x.kanji === a.kanji);
    });
    if (!dup) out.push(a);
  }
  return out;
}
/** ข้อมูลที่อ่านได้ รอให้เลือกช่องก่อนบันทึก */
export type WebPreview = { got: JavMeta; old?: JavMeta; fields: GrabField[]; on: GrabField[] };
/** ช่องที่เลือกไว้ซึ่งต่างจากข้อมูลเดิม บันทึกแล้วเขียนทับ */
export const overFieldsOf = (pv: WebPreview) =>
  pv.fields.filter((f) => pv.on.includes(f) && fieldState(pv.got, pv.old, f).kind === "over");
/** ข้อมูลเปล่าของเรื่องที่ยังไม่เคยมีข้อมูล รหัสเรื่องต้องมีเสมอ */
export const blankMeta = (movieId: string, code: string): JavMeta => ({
  movieId,
  code,
  titleOrig: "",
  titleEn: "",
  releaseDate: "",
  studio: "",
  label: "",
  series: "",
  director: "",
  actresses: [],
  tags: [],
  coverUrl: "",
  source: "",
  updatedAt: "",
});
/** เอาเฉพาะช่องที่เลือกไปใส่ข้อมูลเดิม ช่องที่ไม่เลือกคงค่าเดิม */
export const withFields = (base: JavMeta, got: JavMeta, on: readonly GrabField[]): JavMeta => ({
  ...base,
  ...Object.fromEntries(on.map((f) => [f, got[f]])),
});
