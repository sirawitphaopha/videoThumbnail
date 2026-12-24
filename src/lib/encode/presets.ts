/* ชุดตั้งต้นกับชุดของฉันในมุมของหน้าจอ รายการในดรอปดาวน์ ชุดเดิมของค่าที่แก้ไปแล้ว และค่าที่ใช้กับทั้งคิว (BUGS ข้อ 1069) */
import type { DdOption } from "../../components/dropdown/types";
import type { EncodeItem, MyPreset, VideoEncodeSpec } from "../api";
import { aimText } from "./aim";
import { ENCODE_PRESETS } from "./data";
import { exeDefaults, withExe } from "./exeDefault";
import { sameSpec } from "./same";

/** ค่าหนึ่งชุดพร้อมที่มา · preset ว่างคือแก้จากชุดแล้ว ชื่อยังบอกว่าแก้จากชุดไหน */
export type Chosen = { spec: VideoEncodeSpec; preset: string; presetName: string };
type Known = { id: string; name: string; group: string; note: string; spec: VideoEncodeSpec };

export const MINE = "ของฉัน";
const EDITED = "แก้จาก ";
/** ชุดที่ชื่อเดียวกันอยู่คนละกลุ่มมีสามคู่ จำกลุ่มไว้ในชื่อด้วยจึงหาชุดเดิมเจอตัวเดียว */
const fullName = (p: Known) => `${p.group} ${p.name}`;

/** ชุดของโปรแกรมพร้อมตัวเข้ารหัสตั้งต้น คิดใหม่เมื่อค่าตั้งต้นเปลี่ยน */
let ours: { by: ReturnType<typeof exeDefaults>; list: Known[] } | null = null;
function programPresets(): Known[] {
  const by = exeDefaults();
  if (ours?.by !== by) ours = { by, list: ENCODE_PRESETS.map((p) => ({ ...p, spec: withExe(p.spec) })) };
  return ours.list;
}
export const allPresets = (mine: MyPreset[]): Known[] => [
  ...mine.map((p) => ({ ...p, group: MINE, note: "" })),
  ...programPresets(),
];

/** ค่าหลักของชุดท้ายแถว เช่น crf 20 10 บิต MKV คนรู้ค่าไม่ต้องเลือกแล้วค่อยดู */
function shortSpec({ video, container }: VideoEncodeSpec): string {
  const { rate, bits } = video,
    how = {
      crf: `crf ${rate.crf}`,
      bitrate: `${rate.kbps} kbps`,
      score: rate.score ? aimText(rate.score) : "",
      size: "",
      lossless: "",
      fixed: "",
    }[rate.mode];
  return [how, bits ? `${bits} บิต` : "", container === "raw" ? "" : container.toUpperCase()].filter(Boolean).join(" ");
}

export const presetOptions = (mine: MyPreset[]): DdOption<string>[] =>
  allPresets(mine).map((p) => ({
    value: p.id,
    label: p.name,
    group: p.group,
    note: shortSpec(p.spec),
    hint: p.note || undefined,
  }));

/** ชุดที่ค่านี้มาจาก ทั้งที่ยังไม่แก้และแก้แล้ว */
export const originOf = (c: Pick<Chosen, "preset" | "presetName">, mine: MyPreset[]): Known | null =>
  allPresets(mine).find((p) => (c.preset ? p.id === c.preset : c.presetName === EDITED + fullName(p))) ?? null;

export const fromPreset = (p: Known): Chosen => ({ spec: p.spec, preset: p.id, presetName: p.name });

/** แก้ค่าแล้วยังตรงกับชุดเดิมไหม ตรงคือชุดเดิม ไม่ตรงคือแก้จากชุดนั้น */
export function withSpec(c: Chosen, spec: VideoEncodeSpec, mine: MyPreset[]): Chosen {
  const from = originOf(c, mine);
  if (from && sameSpec(from.spec, spec)) return { ...fromPreset(from), spec };
  return { spec, preset: "", presetName: from ? EDITED + fullName(from) : c.presetName || "ตั้งเอง" };
}

/** ตัวเข้ารหัสที่ชุดนี้ใช้ตอนนี้ · ชุดของฉันกับค่าที่แก้แล้วได้ undefined เพราะบอกตัวของมันเองไว้แล้ว */
const presetExe = (c: Chosen): string | undefined => {
  const p = programPresets().find((x) => x.id === c.preset);
  return p && (p.spec.video.exe ?? "");
};
/** เลือกชุดของโปรแกรมไว้ ไม่จดว่าใช้ตัวไหน เปลี่ยนค่าตั้งต้นทีหลังไฟล์ใหม่จึงตาม
    ค่าที่เอามาจากไฟล์ที่แปลงแล้วใช้ตัวอื่นอยู่ จดไว้ ไม่งั้นได้คนละตัวกับไฟล์นั้นเงียบ ๆ */
export function looseExe(c: Chosen): Chosen {
  if (presetExe(c) !== (c.spec.video.exe ?? "")) return c;
  const { exe: _same, ...video } = c.spec.video;
  return { ...c, spec: { ...c.spec, video } };
}
/** ชุดของโปรแกรมด้วยตัวตั้งต้นของตอนนี้ */
export function followExe(c: Chosen): Chosen {
  const exe = presetExe(c);
  if (exe === undefined || exe === (c.spec.video.exe ?? "")) return c;
  return { ...c, spec: { ...c.spec, video: { ...c.spec.video, exe } } };
}

/** ชุดที่แผนตั้งให้เป็นค่าตั้งต้นของโปรแกรม */
const FIRST = "matroska-h265-hq";
const KEY = "ms.encodeBase";
/** ค่าที่ใช้กับไฟล์ที่เพิ่มใหม่ จำข้ามการเปิดโปรแกรม */
export function loadBase(): Chosen {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null") as Chosen | null;
    if (v?.spec?.video?.rate && v.spec.audio && v.spec.picture) return v;
  } catch {
    /* จำไว้อ่านไม่ได้ ใช้ค่าตั้งต้น */
  }
  const first = ENCODE_PRESETS.find((p) => p.id === FIRST) ?? ENCODE_PRESETS[0];
  return first ? fromPreset(first) : { spec: {} as VideoEncodeSpec, preset: "", presetName: "" };
}
export function saveBase(c: Chosen) {
  try {
    localStorage.setItem(KEY, JSON.stringify(c));
  } catch {
    /* จำไม่ได้ก็ใช้ค่านี้ไปก่อนจนปิดโปรแกรม */
  }
}

export const chosenOf = (it: EncodeItem): Chosen => ({
  spec: it.job.spec,
  preset: it.preset,
  presetName: it.presetName,
});

/** ค่าของทั้งคิวกับเรื่องที่ใช้ค่านั้น · เรื่องที่ตั้งเองไว้ต่างหากไม่โดนเปลี่ยนตาม
    ไม่มีเรื่องไหนใช้ค่าที่จำไว้ (เช่น ค่าที่จำหาย) ใช้ค่าที่เรื่องส่วนใหญ่ใช้แทน */
export function wholeQueue(
  items: EncodeItem[],
  base: Chosen,
): { chosen: Chosen; follow: EncodeItem[]; own: EncodeItem[] } {
  const groups: { chosen: Chosen; list: EncodeItem[] }[] = [{ chosen: base, list: [] }];
  for (const it of items) {
    const g = groups.find((x) => sameSpec(x.chosen.spec, it.job.spec));
    if (g) g.list.push(it);
    else groups.push({ chosen: chosenOf(it), list: [it] });
  }
  const first = groups[0]!,
    used = first.list.length ? first : groups.reduce((a, b) => (b.list.length > a.list.length ? b : a), first),
    follow = new Set(used.list);
  return { chosen: used.chosen, follow: used.list, own: items.filter((x) => !follow.has(x)) };
}
