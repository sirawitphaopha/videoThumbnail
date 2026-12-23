// ช่องของตัวเข้ารหัสในการ์ดจอหนึ่งตัว จากรายชื่อของ ffmpeg กับ gpu-layout.mjs (BUGS ข้อ 1075)
import { readFileSync } from "node:fs";
import { BIND, COMMON, HANG, PARENT, PROGRAM, ROWS } from "./gpu-layout.mjs";

const read = (path) => JSON.parse(readFileSync(path, "utf8"));
const OPTIONS = read("docs/research/encode/data/gpu-options.json"),
  TOOLS = read("src/lib/encode/data/params/gpu.json").items,
  WORDS = read("docs/research/encode/data/words.json").gpu;
/** ชื่อโปรแกรมของแต่ละยี่ห้อในคู่มือ */
const TOOL = { nvenc: "NVEncC", amf: "VCEEncC", qsv: "QSVEncC" };
/** กลุ่มในคู่มือที่เกี่ยวกับการเข้ารหัสจริง · เรื่องไฟล์กับตัวกรองภาพ โปรแกรมมีของตัวเองแล้ว */
const DIRECT = {
  คุมคุณภาพและบิตเรต: "rate",
  ความเร็วและการปรับแนว: "main",
  โครงเฟรม: "frame",
  กระจายบิต: "rate",
  บล็อกและการเคลื่อนไหว: "analysis",
};
const ON_OFF = [
  { value: "1", label: "เปิด" },
  { value: "0", label: "ปิด" },
];
const AUTO = { value: "-1", label: "อัตโนมัติ" };
const number = (text) => (text === undefined || /MAX/.test(text) ? undefined : Number(text));

function shape(o) {
  if (o.type === "boolean")
    return o.def === "auto"
      ? { kind: "choice", choices: [{ value: "auto", label: "อัตโนมัติ" }, ...ON_OFF] }
      : { kind: "switch" };
  if (o.type === "string" || o.type === "dictionary") return { kind: "text" };
  // มีชื่อให้คำเดียวแต่รับเลขด้วย เช่น idr_interval
  if (o.choices.length > 1) {
    // level มีทั้ง 1 กับ 1.0 เป็นค่าเดียวกัน
    const names = o.choices.map((c) => c.value).filter((v, i, all) => !(/^\d$/.test(v) && all.includes(`${v}.0`)));
    const list = [...new Set(names)].map((value) => ({ value, label: value }));
    return { kind: "choice", choices: o.min === "-1" && o.def === "-1" ? [AUTO, ...list] : list };
  }
  const min = number(o.min),
    max = number(o.max);
  // ช่วงแค่ -1 ถึง 1 แต่มีชื่อให้ เช่น profile ของ AV1 เลขหนึ่งคือชื่อนั้น ไม่ใช่เปิด
  if (min === -1 && max === 1 && o.choices.length)
    return { kind: "choice", choices: [AUTO, ...o.choices.map(({ value }) => ({ value, label: value }))] };
  if (min === -1 && max === 1) return { kind: "choice", choices: [AUTO, ...ON_OFF] };
  if (min === 0 && max === 1) return { kind: "switch" };
  return {
    kind: "number",
    ...(min !== undefined && { min }),
    ...(max !== undefined && { max }),
    step: o.type === "float" ? 0.1 : 1,
    ...(o.type !== "float" && { whole: true }),
    ...((min === -1 && o.def === "-1" && { words: [AUTO] }) ||
      (o.choices.length && { words: o.choices.map(({ value }) => ({ value, label: value })) })),
  };
}

const defaultOf = (f, def) => {
  if (f.kind === "switch") return { true: "1", false: "0" }[def] ?? def;
  if (f.kind === "choice") return f.choices.some((c) => c.value === def) ? def : undefined;
  return f.kind === "number" && /^-?\d+(\.\d+)?$/.test(def ?? "") ? String(Number(def)) : undefined;
};

export function buildGpu(id) {
  const card = id.split("_")[1],
    options = new Map(OPTIONS[id].map((o) => [o.name, o])),
    base = {},
    fields = [];
  // AMD มีสองชื่อของค่าเดียวกัน ใช้ quality
  const same = card === "amf" ? { preset: "quality" } : {};
  for (const { name, tab, group, what, tip } of ROWS) {
    const o = options.get(name),
      common = !o && COMMON[name];
    if ((!o && !common) || (common?.only && common.only !== id)) continue;
    options.delete(name);
    const { def: commonDef, only: _, ...commonShape } = common || {},
      seen = common ? commonShape : shape(o),
      raw = common ? commonDef : (o.def ?? ""),
      // เลขภายในของ ffmpeg ที่ไม่มีชื่อให้เลือก แปลว่าให้การ์ดเลือกเอง
      def = seen.kind === "choice" && !seen.choices.some((c) => c.value === raw) ? "ตามการ์ด" : raw,
      [parent, ...off] = PARENT[name] ?? [];
    const how = same[name]
      ? { use: "program", why: `ชื่ออีกแบบของ ${same[name]}`, same: same[name] }
      : PROGRAM[name]
        ? { use: "program", why: PROGRAM[name] }
        : HANG[name]
          ? { use: "no", why: HANG[name] }
          : { use: "yes", ...(BIND[name] && { bind: BIND[name] }) };
    const field = { name, tab, group, ...seen, ...how, def, range: seen.kind === "switch" ? "เปิด ปิด" : "", what, tip };
    // ช่องที่คุม crf ช่วงมาจากตารางตัวเข้ารหัส -1 ของ ffmpeg แปลว่าไม่ได้ตั้ง ไม่ใช่เลขคุณภาพ
    if (how.bind && field.min === -1) Object.assign(field, { min: 0, words: undefined });
    if (parent && (OPTIONS[id].some((x) => x.name === parent) || COMMON[parent])) field.parent = { name: parent, off };
    fields.push(field);
    const value = defaultOf(field, def);
    if (value !== undefined && how.use === "yes" && !how.bind) base[name] = value;
  }
  if (options.size) throw new Error(`${id} ยังไม่ได้จัดแท็บ ${[...options.keys()].join(" ")}`);
  // ค่าที่ทำได้เฉพาะโปรแกรมของคนทำ เช่น NVEncC เห็นแต่กดไม่ได้ จนกว่าชั้น 3.2
  const taken = new Set(fields.map((f) => f.name));
  for (const i of TOOLS) {
    if (!i.tools.includes(TOOL[card]) || i.ffmpeg?.[TOOL[card]] || !DIRECT[i.group]) continue;
    if (taken.has(i.name) || taken.has(i.name.replaceAll("-", "_"))) continue;
    fields.push({
      name: i.name,
      tab: DIRECT[i.group],
      group: `ต้องใช้ ${TOOL[card]}`,
      kind: "text",
      use: "no",
      why: `ffmpeg ส่งค่านี้ให้การ์ดไม่ได้ ต้องใช้ ${TOOL[card]}`,
      later: "encoder",
      def: i.default,
      range: i.range,
      what: i.what,
      tip: i.tip ?? "",
    });
  }
  for (const f of fields) f.what = WORDS[f.name] ?? f.what;
  return { encoder: id, fields, defaults: { base, speed: {}, tune: {}, pair: {} }, embedded: {} };
}
export const GPUS = Object.keys(OPTIONS);
