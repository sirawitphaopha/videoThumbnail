// อ่านฝั่งหน้าจอของตัวตรวจสัญญา จุดที่เรียกคำสั่งกับชนิดข้อมูลที่รอรับ (BUGS ข้อ 729.2)
import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { inside, splitTop } from "./contract-rust.mjs";
import { ROOT } from "./edited-files.mjs";

const walk = (d) =>
  readdirSync(d, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(d, e.name)) : /(?<!\.test)\.tsx?$/.test(e.name) ? [join(d, e.name)] : [],
  );
const clean = (s) =>
  s.replace(/"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`|\/\*[\s\S]*?\*\/|(?<![:"'])\/\/[^\n]*/g, (m) =>
    m[0] === "/" ? " " : m,
  );

/** ช่องของชนิดที่เขียนในปีกกา */
const fieldsOf = (body) =>
  splitTop(body, ";,\n")
    .map((f) => f.match(/^(?:readonly\s+)?"?(\w+)"?(\?)?\s*:\s*([\s\S]+)$/))
    .filter(Boolean)
    .map((m) => ({ name: m[1], optional: !!m[2] || /\bundefined\b/.test(m[3]), type: m[3] }));

export function readTs() {
  const calls = [],
    types = new Map();
  for (const path of walk(join(ROOT, "src"))) {
    const s = clean(readFileSync(path, "utf8")),
      file = relative(ROOT, path).replaceAll("\\", "/");
    for (const m of s.matchAll(/\b(?:type\s+(\w+)\s*=|interface\s+(\w+)(?:\s+extends\s+([\w,\s]+))?)\s*(?=\S)/g)) {
      const at = m.index + m[0].length;
      const body = m[1]
        ? splitTop(s.slice(at, at + 20000), ";")[0]
        : `${(m[3] ?? "")
            .split(",")
            .map((x) => x.trim())
            .filter(Boolean)
            .join(" & ")}${m[3] ? " & " : ""}{${inside(s, s.indexOf("{", at - 1))[0]}}`;
      if (!types.has(m[1] ?? m[2])) types.set(m[1] ?? m[2], body);
    }
    for (const m of s.matchAll(/\b(?:call|invoke)\s*(?=[<(])/g)) {
      let at = m.index + m[0].length,
        type = "";
      if (s[at] === "<") [type, at] = inside(s, at);
      if (s[at] !== "(") continue;
      const [cmd, args] = splitTop(inside(s, at)[0], ",");
      const name = cmd?.match(/^"(\w+)"$/)?.[1];
      if (name) calls.push({ file, name, type: type.trim(), args: args ?? "" });
    }
  }
  return { calls, types };
}

/** ชื่อช่องที่ส่งไป · ส่งเป็นตัวแปรหรือกางของอื่นเข้ามา อ่านจากตรงนี้ไม่ได้ คืน null */
export function sentKeys(args) {
  if (!args) return [];
  if (!args.startsWith("{")) return null;
  const parts = splitTop(inside(args, 0)[0], ",");
  return parts.some((p) => p.startsWith("...")) ? null : parts.map((p) => p.match(/^"?(\w+)"?/)?.[1]).filter(Boolean);
}

/** ช่องของชนิดฝั่งหน้าจอ แกะ [] กับ | null ให้ · ชนิดที่ไม่ใช่กลุ่มช่องคืน null */
export function tsFields(type, types, depth = 0) {
  if (depth > 6) return null;
  const parts = splitTop(type, "|").filter((x) => x !== "null" && x !== "undefined");
  if (parts.length !== 1) return null;
  let t = parts[0];
  while (t.endsWith("[]")) t = t.slice(0, -2).trim();
  t = t.replace(/^\(([\s\S]+)\)$/, "$1").trim();
  const wrap = t.match(/^(?:Array|Readonly|ReadonlyArray)\s*</);
  if (wrap) return tsFields(inside(t, t.indexOf("<"))[0], types, depth + 1);
  const omit = t.match(/^Omit\s*</);
  if (omit) {
    const [base, gone] = splitTop(inside(t, t.indexOf("<"))[0], ",");
    const drop = new Set([...gone.matchAll(/"(\w+)"/g)].map((m) => m[1]));
    return tsFields(base, types, depth + 1)?.filter((f) => !drop.has(f.name)) ?? null;
  }
  const all = splitTop(t, "&");
  if (all.length > 1) {
    const got = all.map((x) => tsFields(x, types, depth + 1));
    return got.includes(null) ? null : got.flat();
  }
  if (t.startsWith("{")) return /^\{\s*\[/.test(t) ? null : fieldsOf(inside(t, 0)[0]);
  return types.has(t) ? tsFields(types.get(t), types, depth + 1) : null;
}
