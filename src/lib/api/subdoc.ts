/* คำสั่งของหน้าแก้ซับ เปิด บันทึก แปลงชนิด และบันทึกอัตโนมัติ (subDocApi) กับชนิดข้อมูล (แยกจาก subs.ts BUGS ข้อ 729.2) */
import { call } from "./core";
import { forgetSubText } from "./subs";

/* ตัวอ่านเขียนซับของหน้าแก้ซับ (แผนหน้าแก้ซับ ขั้น 1 · subdoc.rs) · เวลาเป็นมิลลิวินาทีตามไฟล์
   raw กับ pre คือข้อความเดิมจากไฟล์ ส่งกลับไปตามเดิมห้ามแก้ ฝั่ง Rust ใช้เทียบว่าบรรทัดไหนไม่ได้แก้ แล้วเขียนข้อความเดิมกลับทุกไบต์ */
export type SubRaw = { t: string; e: string };
/** charset ชื่อรหัสแบบ WHATWG หรือ TIS-620 */
export type SubEnc = { charset: string; bom: boolean };
export type SubStyle = { id: number; fields: string[]; pre: SubRaw[]; raw: SubRaw[] };
export type SubEvent = {
  id: number;
  comment: boolean;
  layer: number;
  start: number;
  end: number;
  style: string;
  actor: string;
  marginL: number;
  marginR: number;
  marginV: number;
  effect: string;
  /** ช่องที่ไม่รู้จักในบรรทัด Format ของ ASS ชื่อกับค่าเดิม เขียนกลับตอนบันทึก (AUDIT 2026-12-12 ข้อ 61) · ไม่มีช่องแปลกไม่ส่งมา */
  extra?: [string, string][];
  /** ASS ข้อความพร้อมแท็กและ \N · SRT VTT ข้อความพร้อมแท็ก ขึ้นบรรทัดด้วย \n */
  text: string;
  ident: string | null;
  suffix: string;
  pre: SubRaw[];
  raw: SubRaw[];
};
export type SubItem = { k: "line"; t: string; e: string } | { k: "styles" } | { k: "events" };
export type SubSource = {
  path: string;
  inMovie: boolean;
  size: number;
  mtime: number;
  /** เลขแทร็กของซับในหนัง ใส่กลับเข้าหนังใช้เลขนี้ (F18) · ไม่มี = ไฟล์ซับ หรือฉบับบันทึกอัตโนมัติรุ่นก่อน */ tid?: number | null;
};
export type SubDoc = {
  kind: "ass" | "ssa" | "srt" | "vtt";
  enc: SubEnc;
  eol: string;
  /** false = ไฟล์มีอักษรเสีย เข้ารหัสกลับไม่ได้ไบต์เดิม ต้องเตือนก่อนบันทึก */
  exact: boolean;
  /** บรรทัดที่อ่านไม่ออก เก็บไว้ตามเดิมแต่ไม่ขึ้นในตาราง */
  bad: number;
  renumber: boolean;
  skeleton: SubItem[];
  styleFormat: string[];
  eventFormat: string[];
  styles: SubStyle[];
  events: SubEvent[];
  source: SubSource | null;
  /** เรื่องที่ต้องบอกตอนเปิด เช่น เฟรมเรตที่เลือกให้ซับ .sub */
  note?: string;
};
/** สิ่งที่หายตอนเปลี่ยน ASS เป็น SRT · key comment actor layer style effect margin tags fonts settings */
export type SubLost = { key: string; n: number };
export type SubSaved = {
  path: string;
  enc: SubEnc;
  badChar: string | null;
  source: SubSource;
  /** ไดรฟ์ที่ไม่มีถังขยะ ไฟล์เดิมเก็บเป็นไฟล์นี้ข้างกัน (AUDIT 2026-12-12 ข้อ 63) */
  backup?: string | null;
};
/* เอกสารซับต้นฉบับที่เปิดแล้ว จำตามไฟล์ แทร็ก รหัสอักษร ขนาด เวลาแก้ไฟล์ (BUGS ข้อ 361.3 ตัวนับจริงเจอ)
   หน้าซับไตเติลเปิดซับตัวหนังสือในตัวแก้ซับ ซึ่งเก็บเอกสารทีละชุด สลับแทร็กไปแล้วกลับมา ส่ง subdoc_open ดึงแทร็กออกจากหนังใหม่
   ข้อ 359.3 แก้แค่ตัวดูซับของหน้าเสียงและซับ ไม่ครอบจุดนี้ · ตอนนี้เช็กขนาดกับเวลาแก้ไฟล์ (มิลลิวินาที) ตรงกันใช้ของเดิม
   ทุกคนได้สำเนาใหม่ (structuredClone) ตัวแก้ซับแก้เอกสารที่ได้ไป ของที่จำเป็นต้นฉบับจากไฟล์เสมอ · จำ 8 ชุด บันทึกทับล้างของไฟล์นั้น */
type DocEnt = { stamp: string; p: Promise<SubDoc> };
const docMemo = new Map<string, DocEnt>();
async function docOf(path: string, inMovie: boolean, tid: number, ff: number, charset?: string): Promise<SubDoc> {
  const key = `${path}|${inMovie ? 1 : 0}|${tid}|${ff}|${charset ?? ""}`;
  let stamp = "";
  try {
    const [s, m] = await call<[number, number]>("subdoc_stamp", { path });
    if (s || m) stamp = `${s}|${m}`;
  } catch {
    /* เช็กไม่ได้ เปิดใหม่ */
  }
  const hit = docMemo.get(key);
  if (stamp && hit && hit.stamp === stamp) {
    docMemo.delete(key);
    docMemo.set(key, hit);
    return structuredClone(await hit.p);
  }
  docMemo.delete(key);
  const p = call<SubDoc>("subdoc_open", { path, inMovie, tid, ff, charset: charset ?? null });
  if (stamp) {
    const ent: DocEnt = { stamp, p };
    docMemo.set(key, ent);
    while (docMemo.size > 8) {
      const o = docMemo.keys().next().value;
      if (o === undefined) break;
      docMemo.delete(o);
    }
    p.catch(() => {
      if (docMemo.get(key) === ent) docMemo.delete(key);
    });
  }
  return structuredClone(await p);
}
/** ล้างเอกสารซับที่จำไว้ของไฟล์นี้ (บันทึกทับ) */
export function forgetSubDoc(path: string) {
  for (const k of docMemo.keys()) if (k.startsWith(`${path}|`)) docMemo.delete(k);
}
if (import.meta.env.DEV)
  Object.assign(window as unknown as Record<string, unknown>, { __subDocMemo: () => docMemo.size });

export const subDocApi = {
  open: docOf,
  /** mode replace เขียนทับไฟล์ที่เปิด (ไฟล์เดิมลงถังขยะ) · new ไฟล์ใหม่ · ข้อผิดพลาด "exists" "changed" "missing" ให้หน้าจอถาม */
  // บันทึกทับแล้วล้างซับตัวหนังสือที่ตัวดูซับจำไว้ของไฟล์นั้น (BUGS ข้อ 359.3)
  save: (doc: SubDoc, target: string, mode: "replace" | "new", force?: boolean) =>
    call<SubSaved>("subdoc_save", { doc, target, mode, force: force ?? null }).then((r) => {
      forgetSubText(target);
      forgetSubText(r.path);
      forgetSubDoc(target);
      forgetSubDoc(r.path);
      return r;
    }),
  convert: (doc: SubDoc, to: "srt" | "ass", playRes?: [number, number]) =>
    call<{ doc: SubDoc; lost: SubLost[] }>("subdoc_convert", { doc, to, playRes: playRes ?? null }),
  /** คัดลอกฟอนต์ที่ซับ ASS ใช้ไปโฟลเดอร์ fonts ข้างไฟล์ซับ · lost ฟอนต์ที่หาไฟล์ไม่เจอ */
  collectFonts: (path: string, movie: string | null) =>
    call<{ files: number; lost: string[] }>("sub_fonts_collect", { path, movie }),
  freeName: (path: string) => call<string>("subdoc_free_name", { path }),
  render: (doc: SubDoc) => call<string>("subdoc_render", { doc }),
  /** ขนาดกับเวลาแก้ของไฟล์ · หาไม่เจอ [0, 0] (เทียบหนังก่อนใส่ซับกลับ R3) */
  stamp: (path: string) => call<[number, number]>("subdoc_stamp", { path }),
  /** ซับเป็นไฟล์ชั่วคราวในโฟลเดอร์ tmp ของโปรแกรม ใช้ใส่กลับเข้าหนัง (ขั้น 9) */
  temp: (doc: SubDoc) => call<string>("subdoc_temp", { doc }),
  /** ซับ ASS เปล่าในโฟลเดอร์ new-subs ของโปรแกรม · image ซับภาพ (บันทึกเป็น PGS) คืนที่อยู่ไฟล์ (BUGS ข้อ 251) */
  newDoc: (image: boolean) => call<string>("subdoc_new", { image }),
  parseText: (text: string, kind: SubDoc["kind"], enc: SubEnc, source: SubSource | null) =>
    call<SubDoc>("subdoc_parse_text", { text, kind, enc, source }),
  /** บอกฝั่ง Rust ว่ามีซับที่แก้แล้วยังไม่บันทึก ตัวกันปิดจะถามก่อนปิดโปรแกรม · null = ไม่มี */
  setDirty: (name: string | null) => call<void>("subdoc_set_dirty", { name }),
  autosave: (doc: SubDoc, name: string, keep?: number) =>
    call<SubAutosave>("subdoc_autosave", { doc, name, keep: keep ?? null }),
  autosaves: () => call<SubAutosave[]>("subdoc_autosaves"),
  openAutosave: (path: string) => call<SubDoc>("subdoc_open_autosave", { path }),
  /** ชื่อตระกูลฟอนต์ที่ลงในเครื่อง (ปุ่ม fn) */
  fontFamilies: () => call<string[]>("font_families"),
};

/** ฉบับบันทึกอัตโนมัติ · at วันเวลาเครื่อง · seq ลำดับที่บันทึก */
export type SubAutosave = {
  path: string;
  name: string;
  source: SubSource | null;
  at: string;
  events: number;
  seq: number;
  /** ตัวนับโควตาต่อไฟล์ กับรหัสอักษรที่เขียนจริง (BUGS ข้อ 162.10) */ key?: string;
  charset?: string | null;
};
