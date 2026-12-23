// ช่วงค่ากับค่าตามแต่ละ preset ของ vvenc อ่านจากซอร์สของมันเอง (BUGS ข้อ 1075)
// แตก vendor/encode-source/vvenc-*.zip ลงโฟลเดอร์ชั่วคราวก่อน
// ใช้: node scripts/make-encode-fields/vvenc-source.mjs <โฟลเดอร์ที่แตก> เขียน docs/research/encode/data/vvenc-source.json
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = process.argv[2],
  at = readdirSync(root, { recursive: true }).map(String);
const read = (tail) => readFileSync(join(root, at.find((f) => f.replaceAll("\\", "/").endsWith(tail)) ?? tail), "utf8");
const app = read("apputils/VVEncAppCfg.h"),
  cfg = read("vvenc/vvencCfg.cpp"),
  head = read("include/vvenc/vvencCfg.h");

/** ชื่อค่าคงที่ใน enum เช่น VVENC_MESEARCH_DIAMOND_FAST */
const words = { true: "1", false: "0" };
for (const [, body] of head.matchAll(/enum\s*\w*\s*\{([^}]*)\}/g)) {
  let next = 0;
  for (const line of body.replace(/\/\/.*|\/\*[\s\S]*?\*\//g, "").split(",")) {
    const [name, value] = line.split("=").map((x) => x.trim());
    if (!name) continue;
    next = value === undefined ? next : Number(value);
    if (Number.isNaN(next)) break;
    words[name] = String(next++);
  }
}
const plain = (v) => words[v] ?? (/^-?\d+(\.\d+)?$/.test(v) ? String(Number(v)) : null);

/** ชื่อค่า → ช่องในโครงสร้าง */
const slot = {};
for (const [, names, field] of app.matchAll(/\(\s*"([\w,-]+)"\s*,\s*c->([\w.]+(?:\[\s*\d\s*\])?)\s*,/g))
  for (const name of names.split(",")) slot[name.replace(/^-+/, "")] ??= field.replace(/\s/g, "");

const range = {};
for (const [, test] of cfg.matchAll(/vvenc_confirmParameter\(\s*c\s*,\s*([^"]*?),\s*"/g)) {
  const one =
    /^c->([\w.]+(?:\[\s*\d\s*\])?)\s*([<>])\s*(-?\d+)(?:\s*\|\|\s*c->([\w.]+(?:\[\s*\d\s*\])?)\s*>\s*(-?\d+))?$/.exec(
      test.trim(),
    );
  if (!one) continue;
  const field = one[1].replace(/\s/g, ""),
    r = (range[field] ??= {});
  if (one[2] === "<") r.min = Number(one[3]);
  else r.max = Number(one[3]);
  if (one[5] && one[4].replace(/\s/g, "") === field) r.max = Number(one[5]);
}

const sets = (text) =>
  Object.fromEntries(
    [...text.matchAll(/c->([\w.]+(?:\[\s*\d\s*\])?)\s*=\s*([\w.-]+)\s*;/g)]
      .map(([, field, v]) => [field.replace(/\s/g, ""), plain(v)])
      .filter(([, v]) => v !== null),
  );
const body = cfg.slice(cfg.indexOf("int vvenc_init_preset"));
const common = sets(body.slice(0, body.indexOf("switch( preset )")));
const start = cfg.slice(
  cfg.indexOf("void vvenc_config_default"),
  cfg.indexOf("vvenc_init_preset( c, vvencPresetMode::VVENC_MEDIUM"),
);
const speeds = {};
for (const name of ["FASTER", "FAST", "MEDIUM", "SLOW", "SLOWER"]) {
  const from = body.indexOf(`case vvencPresetMode::VVENC_${name}:`);
  speeds[name.toLowerCase()] = { ...common, ...sets(body.slice(from, body.indexOf("break;", from))) };
}
const first = { ...sets(start) };

const named = (from) =>
  Object.fromEntries(
    Object.entries(slot)
      .filter(([, f]) => from[f] !== undefined)
      .map(([n, f]) => [n, from[f]]),
  );
const flags = new Set([...head.matchAll(/^\s*bool\s+(m_\w+)(?:\[[^\]]*\])?\s*;/gm)].map((m) => m[1]));
const out = {
  flags: Object.keys(slot)
    .filter((n) => flags.has(slot[n].replace(/\[.*/, "")))
    .toSorted(),
  range: named(range),
  base: { ...named(first), ...named(speeds.medium) },
  speed: Object.fromEntries(Object.entries(speeds).map(([s, v]) => [s, named(v)])),
};
writeFileSync("docs/research/encode/data/vvenc-source.json", `${JSON.stringify(out, null, 1)}\n`);
console.log(
  `ชื่อค่า ${Object.keys(slot).length} ช่วง ${Object.keys(out.range).length} ค่าตั้งต้น ${Object.keys(out.base).length}`,
);
