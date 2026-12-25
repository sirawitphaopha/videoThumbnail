// ช่องของหน้าตั้งค่าละเอียดหนึ่งตัวเข้ารหัส จากข้อมูลเดิมกับการจัดแท็บใน layout/ (BUGS ข้อ 1075)
import { defaults } from "./defaults.mjs";
import { NAMES } from "./embedded.mjs";
import { shapeOf } from "./shape.mjs";

const NOT_OURS = "เรื่องไฟล์เข้าออก โปรแกรมจัดการให้";
const REPORT = "เป็นการรายงานผลของโปรแกรมต้นฉบับ ไม่มีผลกับภาพ";
const NOT_YET = "ffmpeg ที่แนบส่งค่านี้ให้ตัวเข้ารหัสไม่ได้";
/** ช่องที่ตัวเข้ารหัสเขียนไฟล์ออก ไม่ใช่อ่าน · ownExt คือไฟล์ที่เขียนแล้วกลับมาใช้ซ้ำได้ (AUDIT encode ข้อ 1) */
const WRITES = {
  "dump-yuv": {},
  "tcfile-out": {},
  "opencl-clbin": { ownExt: "clbin" },
  "analysis-save": {},
  "analysis-reuse-file": {},
  csv: {},
  recon: {},
};
/** ตัวเลือกของ ffmpeg ที่โปรแกรมใส่เองจากช่องอื่น ตรงกับ MANAGED ใน vencode/params.rs */
const MANAGED = /^-(ss|to|t|pass|passlogfile|pix_fmt|crf|b:v|r|fps_mode|enc_time_base|frames:v|loglevel|vf)\b/;

function use(item, layout) {
  const twin = layout.same?.[item.name];
  if (twin) return { use: "program", why: `ชื่ออีกแบบของ ${twin}`, same: twin };
  const why = layout.program?.[item.name];
  if (why) return { use: "program", why };
  if (layout.bind?.[item.name]) return { use: "yes", bind: layout.bind[item.name] };
  // ค่าที่ห้ามใช้มาก่อน ไม่งั้นค่าที่ข้อมูลเดิมเขียนช่วงว่า แล้วแต่ตัว กลายเป็นเรื่องไฟล์เข้าออก
  if (layout.no?.[item.name]) return { use: "no", why: layout.no[item.name] };
  if (layout.crash?.includes(item.name)) return { use: "no", why: "ตั้งแล้วตัวเข้ารหัสล้มกลางทาง ห้ามใช้" };
  if (item.ffmpeg === "warn") return { use: "no", why: item.ffmpegNote };
  if (/รายงาน|ข้อความที่โปรแกรมพิมพ์/.test(item.what)) return { use: "program", why: REPORT };
  if (item.ffmpeg === "cli" || item.what.startsWith("เรื่องไฟล์เข้าออก")) return { use: "program", why: NOT_OURS };
  if (item.ffmpeg === "own" && MANAGED.test(item.ffmpegNote ?? "")) return { use: "program", why: NOT_OURS };
  if (item.ffmpeg === "no") return { use: "no", why: item.ffmpegNote || NOT_YET, later: "encoder" };
  return { use: "yes" };
}

function parts(names, item, all) {
  return names.map((name) => {
    const sub = all.find((i) => i.name === item.name && i.sub === name);
    if (!sub) throw new Error(`${item.name} ไม่มีค่าย่อย ${name}`);
    const { min, max, step } = shapeOf(sub);
    return { name, min, max, step, what: sub.what };
  });
}

/** ช่วงที่เขียนให้คนอ่านตามที่ใช้ได้จริง ไม่ใช่ตามคู่มือ · คู่มือเขียนช่วงครั้งเดียวให้หลายค่า และบางตัวรับแคบกว่าที่เขียน */
function rangeText({ kind, min, max }, said) {
  if (kind === "switch") return "เปิด ปิด";
  const both = kind === "number" && /^\S+ ถึง \S+$/.test(said) && min !== undefined && max !== undefined;
  return both ? `${min} ถึง ${max}` : said;
}

function field(item, [tab, group], layout, { all, words }) {
  const fixed = layout.set?.[item.name] ?? {};
  const how = use(item, layout);
  const seen = shapeOf(item, layout.flag);
  if (!seen && !fixed.kind && how.use === "yes") throw new Error(`${item.name} อ่านช่วง "${item.range}" ไม่ออก`);
  const [parent, ...off] = layout.parent?.[item.name] ?? [];
  // ชนิดที่เขียนเองแทนของที่อ่านได้ทั้งก้อน เลขขอบของชนิดเดิมจะได้ไม่ติดมา
  const shape = { ...(fixed.kind ? {} : (seen ?? { kind: "text" })), ...fixed };
  // ตัวเข้ารหัสอ่านด้วย atoi พิมพ์ 2.5 ได้ 2 เงียบ ๆ · รู้แน่เฉพาะตัวที่ไล่ซอร์สแล้ว ตัวอื่นไม่ติดป้าย
  const whole = shape.kind === "number" && layout.decimal && !layout.decimal.includes(item.name);
  return {
    name: item.name,
    tab,
    group,
    ...shape,
    ...(whole && { whole }),
    ...(Array.isArray(fixed.parts) && { parts: parts(fixed.parts, item, all) }),
    ...how,
    ...(shape.kind === "file" && WRITES[item.name] && { writes: true, ...WRITES[item.name] }),
    ...(parent && { parent: { name: parent, off } }),
    def: fixed.def ?? item.default,
    range: fixed.range ?? rangeText(shape, item.range),
    what: words[item.name] ?? fixed.what ?? item.what,
    tip: fixed.tip ?? item.tip ?? "",
  };
}

/** words คือความหมายรายช่อง ใช้แทนคำที่ข้อมูลเดิมเขียนรวมไว้ให้หลายค่า */
export function build(id, data, layout, words) {
  const items = data.items.filter((i) => !i.sub);
  const byName = new Map(items.map((i) => [i.name, i]));
  const fields = [];
  for (const [tab, group, names] of layout.sections)
    for (const name of names.split(" ")) {
      const item = byName.get(name);
      if (!item) throw new Error(`${id} ไม่มีค่า ${name} หรือจัดแท็บไว้สองที่`);
      byName.delete(name);
      fields.push(field(item, [tab, group], layout, { all: data.items, words }));
    }
  if (byName.size) throw new Error(`${id} ยังไม่ได้จัดแท็บ ${[...byName.keys()].join(" ")}`);
  const known = new Map(fields.map((f) => [f.name, f]));
  const lost = Object.keys(words).filter((n) => !known.has(n));
  if (lost.length) throw new Error(`${id} มีคำของค่าที่ไม่มีแล้ว ${lost.join(" ")}`);
  // ชื่ออีกแบบ อธิบายเหมือนตัวหลักเสมอ
  for (const f of fields) if (f.same && !words[f.name]) f.what = known.get(f.same).what;
  for (const f of fields)
    if (f.parent && !known.has(f.parent.name)) throw new Error(`${id} ${f.name} ชี้ค่าแม่ที่ไม่มี ${f.parent.name}`);
  return { encoder: id, fields, defaults: defaults(id, fields), embedded: NAMES[id] ?? {} };
}
