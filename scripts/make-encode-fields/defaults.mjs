// ค่าที่ตัวเข้ารหัสใช้จริงเมื่อไม่ได้ตั้ง แยกเป็นชั้น base แล้ว speed แล้ว tune (BUGS ข้อ 1075)
// x264 กับ x265 มาจากค่าที่มันฝังในไฟล์ (capture.mjs) · ตัวอื่นมาจากคู่มือ
import { readFileSync } from "node:fs";
import { embedded } from "./embedded.mjs";
import { defaultOf, okValue } from "./shape.mjs";

const REAL = JSON.parse(readFileSync("docs/research/encode/data/defaults.json", "utf8"));
/** ช่วงค่ากับค่าตาม preset ของ vvenc จากซอร์ส (vvenc-source.mjs) */
const VVENC = JSON.parse(readFileSync("docs/research/encode/data/vvenc-source.json", "utf8"));
const MIDDLE = "medium";
const differ = (from, to) => Object.fromEntries(Object.entries(to).filter(([k, v]) => from[k] !== v));

export function defaults(id, fields) {
  const said = {};
  for (const f of fields) {
    const value = f.def && !f.bind ? defaultOf(f, f.def) : null;
    if (value !== null) said[f.name] = value;
  }
  if (id === "vvenc") {
    const ours = (from) =>
      Object.fromEntries(
        fields
          .filter((f) => f.use === "yes" && !f.bind && f.name in from && okValue(f, from[f.name]))
          .map((f) => [f.name, from[f.name]]),
      );
    const base = { ...said, ...ours(VVENC.base) };
    const speed = Object.fromEntries(Object.entries(VVENC.speed).map(([s, v]) => [s, differ(base, ours(v))]));
    return { base, speed, tune: {}, pair: {} };
  }
  if (!REAL[id]) return { base: said, speed: {}, tune: {}, pair: {} };
  const known = new Set(fields.filter((f) => !f.bind && f.use === "yes").map((f) => f.name));
  const real = (key) =>
    Object.fromEntries(Object.entries(embedded(id, REAL[id][key])).filter(([name]) => known.has(name)));
  const base = { ...said, ...real(MIDDLE) };
  const names = Object.keys(REAL[id]);
  const speed = Object.fromEntries(names.filter((n) => !n.includes("/")).map((n) => [n, differ(base, real(n))]));
  const tune = Object.fromEntries(
    names.filter((n) => n.startsWith(`${MIDDLE}/`)).map((n) => [n.slice(MIDDLE.length + 1), differ(base, real(n))]),
  );
  // tune บางตัวคิดจาก preset เช่น animation เพิ่มเฟรมอ้างอิงเป็นสองเท่า ซ้อนชั้นแล้วไม่ตรงจึงจดคู่นั้นไว้
  const pair = {};
  for (const n of names.filter((x) => x.includes("/"))) {
    const [s, t] = n.split("/");
    const gap = differ({ ...base, ...speed[s], ...tune[t] }, real(n));
    if (Object.keys(gap).length) pair[n] = gap;
  }
  return { base, speed, tune, pair };
}
