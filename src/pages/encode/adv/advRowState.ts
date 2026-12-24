/* สภาพของแถวหนึ่งแถวในหน้าตั้งค่าละเอียด ค่าที่ตั้ง ค่าที่ใช้เมื่อไม่ตั้ง และเหตุผลข้างช่อง (BUGS ข้อ 1075) · ฟังก์ชันล้วน */
import type { EncodeCodec, EncodeProblem, VideoSpec } from "../../../lib/api";
import { idleBind, missingBind } from "../../../lib/encode/advBinds";
import {
  readField,
  sameValue,
  sayDefault,
  sayValue,
  wrongValue,
  type AdvField,
  type AdvRow,
} from "../../../lib/encode/advFields";
import { encoderValues, offBecause, type EncodeFields } from "../../../lib/encode/fields";

/** bad ใช้ไม่ได้ต้องแก้ · off ไม่มีผลตอนนี้ · use กดไม่ได้ · warn ควรรู้ */
export type WhyKind = "bad" | "off" | "use" | "warn";
export type RowState = {
  field: AdvField;
  depth: number;
  /** ข้อความในช่อง ว่างคือไม่ได้ตั้ง */
  text: string;
  /** ตั้งไว้แต่ตัวเข้ารหัสที่เลือกอยู่ไม่มีค่านี้ จึงไม่ส่งไป */
  held: string;
  /** ค่าดิบที่ตัวเข้ารหัสใช้เมื่อไม่ตั้ง ไม่รู้แน่คือว่าง */
  used: string;
  /** ค่านั้นเป็นคำที่คนอ่าน */
  shown: string;
  changed: boolean;
  /** ชุดตั้งค่านี้ไว้ จึงเลิกตั้งได้ */
  unsettable: boolean;
  /** ชื่อค่าแม่ที่ปิด หรือ idle เมื่อวิธีคุมคุณภาพไม่ใช้ช่องนี้ */
  off: string | null;
  why: string | null;
  kind: WhyKind;
};

type Input = {
  rows: AdvRow[];
  data: EncodeFields | null;
  codec: EncodeCodec;
  video: VideoSpec;
  base: VideoSpec;
  typed: Record<string, string>;
  problems: Map<string, EncodeProblem>;
};
/** ค่าแม่ที่ทำให้ช่องนี้ไม่มีผล ตอนนี้เป็นอะไร */
const parentText = (name: string, f: AdvField | undefined, value: string | undefined) => {
  const now = f && value ? sayValue(f, value) : "";
  return `ไม่มีผล เพราะ ${name} ${!now ? "ยังไม่ได้ตั้ง" : /^(ปิด|0|none)/.test(now) ? "ปิดอยู่" : now === "เปิด" ? "เปิดอยู่" : `เป็น ${now}`}`;
};
/** ชื่อที่ Rust ใช้ชี้มาที่ช่องนี้ ช่องที่คุมค่ากลางใช้ชื่อ bind เดียวกัน */
const problemKey = (f: AdvField) => f.bind ?? `params.${f.name}`;
/** Rust เรียกช่องของภาพทั้งแบบมีและไม่มี video. นำหน้า เช่น video.rate.kbps กับ params.aq-mode */
export const plainKey = (field: string) => field.replace(/^video\./, "");

export function rowStates({ rows, data, codec, video, base, typed, problems }: Input): RowState[] {
  const speed = data && (video.params[codec.speedParam] ?? data.defaults.base[codec.speedParam] ?? ""),
    used = data ? encoderValues(data, speed ?? "", video.params.tune ?? "") : {},
    byName = new Map(rows.map(({ field }) => [field.name, field]));
  const valueOf = (name: string) => {
    const f = byName.get(name);
    return (f && readField(video, f)) || used[name];
  };
  return rows.map(({ field, depth }): RowState => {
    const set = readField(video, field),
      from = readField(base, field),
      wrong = typed[field.name],
      parent = offBecause(field, byName, valueOf),
      idle = idleBind(field.bind, video, codec),
      known = problems.get(problemKey(field));
    const why = ((): [string | null, WhyKind] => {
      if (field.use !== "yes") return [field.why ?? "กดไม่ได้", "use"];
      if (wrong !== undefined) return [wrongValue(field, wrong), "bad"];
      const missing = missingBind(field.bind, video);
      if (missing) return [missing, "bad"];
      if (known?.block) return [known.text, "bad"];
      if (idle) return [idle, "off"];
      if (parent) return [parentText(parent, byName.get(parent), valueOf(parent)), "off"];
      return [known?.text ?? null, "warn"];
    })();
    return {
      field,
      depth,
      text: wrong ?? set,
      held: field.swap ? (wrong ?? set) : "",
      used: field.bind ? "" : (used[field.name] ?? ""),
      shown: sayDefault(field, used[field.name]),
      changed: !field.swap && (wrong !== undefined || !sameValue(field, set, from)),
      unsettable: !field.bind && from !== "",
      off: idle ? "idle" : parent,
      why: why[0],
      kind: why[1],
    };
  });
}

/** แถวเดิมที่เนื้อเท่าเดิม ไม่ต้องวาดใหม่ */
export const sameState = (a: RowState, b: RowState) =>
  (Object.keys(a) as (keyof RowState)[]).every((k) => a[k] === b[k]);
