/* ทางคุยของหน้าเทียบเฟรม (src-tauri/src/compare · แผน docs/PLAN-2026-12-23-ระบบ-encode.md ชั้น 4.1)
   เวลาทุกค่าเป็นวินาที · เวลาในไฟล์ + offset = เวลาในต้นฉบับ ไฟล์ที่ตัดหัวเรื่องออกได้ offset เป็นบวก */
import { call, inApp } from "./core";
import { MOVIE_EXT } from "./files";

export type CompareKind = "original" | "encoded" | "cut" | "other";
/** known รู้จากที่จดไว้ · matched หาให้จากหน้าตาภาพ · manual เลื่อนเอง · none ยังไม่ได้จับ */
export type CompareSure = "known" | "matched" | "manual" | "none";
/** line ค่าที่ใช้เข้ารหัสแบบบรรทัดเดียว · ไม่รู้ค่าไหนได้ 0 หรือว่าง */
export type CompareFacts = {
  codec: string;
  width: number;
  height: number;
  fps: number;
  bits: number;
  hdr: string;
  kbps: number;
  size: number;
  line: string;
};
export type CompareFile = {
  path: string;
  id?: string;
  /** ชื่อที่แสดง แก้ได้ */
  label: string;
  kind: CompareKind;
  offset: number;
  sure: CompareSure;
  facts: CompareFacts;
};
/** base ที่อยู่ของต้นฉบับ · frames เวลาในต้นฉบับ · ชุดที่ยังไม่บันทึก id ว่าง */
export type CompareSet = {
  id: string;
  name: string;
  made: number;
  base: string;
  files: CompareFile[];
  frames: number[];
};
export type FrameType = "I" | "P" | "B" | "";
/** path ไฟล์หนัง · file ที่อยู่ภาพ เปิดด้วย thumbUrl · width height ขนาดจริงของไฟล์ · shown ขนาดของภาพหลังปรับให้เท่าต้นฉบับ
    notes สิ่งที่ทำกับภาพ ว่างคือภาพตรงกับไฟล์ทุกจุด */
export type CompareShot = {
  path: string;
  file: string;
  /** null คือเฟรมเรตแปรผัน เลขตามมาทีหลังทาง number */
  frame: number | null;
  pts: number;
  type: FrameType;
  width: number;
  height: number;
  shown: { width: number; height: number };
  notes: string[];
};
export type PickWhy = "dark" | "bright" | "fast" | "like" | "even";
export type ComparePick = { at: number; why: PickWhy };
/** why เหตุผลที่หาเฟรมที่ตรงไม่เจอ มีเมื่อ sure เป็น none */
export type CompareMatch = { offset: number; score: number; sure: CompareSure; why?: string };

export const compareApi = {
  /** offset ที่ได้นับจาก base ที่ตอบกลับมา · ไฟล์ที่เปิดไม่ได้ไม่อยู่ใน files เหตุผลอยู่ใน notes */
  open: (paths: string[]) => call<{ files: CompareFile[]; base: string; notes: string[] }>("cmp_open", { paths }),
  /** dark bright fast กี่เฟรม · likes เวลาของเฟรมที่กดหัวใจ ได้ครบทุกเฟรม */
  pick: (base: string, want: { dark: number; bright: number; fast: number; likes: number[] }) =>
    call<ComparePick[]>("cmp_pick", { base, ...want }),
  match: (base: string, path: string, at: number) => call<CompareMatch>("cmp_match", { base, path, at }),
  /** คำขอใหม่ของไฟล์เดียวกันยกเลิกคำขอเก่า ตัวที่ถูกยกเลิกล้มด้วย kind เป็น cancelled */
  frame: (set: CompareSet, at: number, path: string) => call<CompareShot>("cmp_frame", { set, at, path }),
  /** เลขเฟรมของภาพที่ frame เป็น null · null คืออ่านตารางเฟรมของไฟล์ไม่ได้ */
  number: (path: string, pts: number) => call<number | null>("cmp_number", { path, pts }),
  /** a b คือ file ของสองภาพ · คืนที่อยู่ภาพขยายจุดต่าง */
  diff: (a: string, b: string, gain: number) => call<string>("cmp_diff", { a, b, gain }),
  /** จำ offset ของคู่นี้ไว้ เปิดคู่เดิมครั้งหน้าไม่ต้องหาใหม่ */
  keep: (base: string, path: string, offset: number) => call<void>("cmp_keep", { base, path, offset }),
  sets: () => call<{ items: CompareSet[]; broken: string | null }>("cmp_sets"),
  saveSet: (set: CompareSet) => call<CompareSet>("cmp_set_save", { set }),
  removeSet: (id: string) => call<CompareSet | null>("cmp_set_remove", { id }),
};

/** เลือกไฟล์ที่จะเทียบ ยกเลิกได้รายการว่าง */
export async function pickCompareFiles(): Promise<string[]> {
  if (!inApp) return [];
  const { open } = await import("@tauri-apps/plugin-dialog");
  const got = await open({
    multiple: true,
    title: "เลือกไฟล์หนังที่จะเทียบ",
    filters: [{ name: "ไฟล์หนัง", extensions: MOVIE_EXT }],
  });
  return Array.isArray(got) ? got : got ? [got] : [];
}
