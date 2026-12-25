// วางชิ้นที่แบ่งแล้วลงไฟล์ คำนวณ import กับ export ให้เอง (BUGS ข้อ 1194)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, posix } from "node:path";
import * as prettier from "prettier";
import { free, localsOf, names, parse } from "./scope.mjs";

const pretty = async (code, path) =>
  prettier.format(code, { ...(await prettier.resolveConfig("src/App.tsx")), filepath: path });

/** อ่านไฟล์แล้วจัดบรรทัด ก่อนแบ่งทุกครั้ง ข้อความที่ใช้หาจุดตัดจึงตรงกับที่ Prettier จัด */
export const load = (path) => pretty(readFileSync(path, "utf8").replaceAll("\r\n", "\n"), path);

/** แทนข้อความที่ต้องเจอพอดีหนึ่งจุด */
export const swap = (code, from, to) => {
  const n = code.split(from).length - 1;
  if (n !== 1) throw new Error(`เจอ ${n} จุด ${from.slice(0, 80)}`);
  return code.replace(from, () => to);
};

/** บรรทัด const { … } = pg ที่แกะค่าจากก้อน */
const isUnpack = (s) =>
  s.type === "VariableDeclaration" &&
  s.declarations.length === 1 &&
  s.declarations[0].id.type === "ObjectPattern" &&
  s.declarations[0].init?.type === "Identifier" &&
  s.declarations[0].id.properties.every((x) => x.type === "Property" && x.shorthand);

/** เอาชื่อที่ไม่ได้ใช้แล้วออกจากบรรทัดแกะก้อน ทีละบรรทัดจนไม่เหลือ */
export function tidy(code) {
  for (const st of parse(code).body) {
    const body = (st.declaration ?? st).body?.body;
    if (!Array.isArray(body)) continue;
    for (const line of body.filter(isUnpack)) {
      const { id, init } = line.declarations[0];
      const used = free(body.filter((s) => s !== line)),
        have = names(id),
        keep = have.filter((x) => used.has(x));
      if (keep.length === have.length) continue;
      const now = keep.length ? `const { ${keep.join(", ")} } = ${init.name};` : "";
      return tidy(code.slice(0, line.start) + now + code.slice(line.end));
    }
  }
  return code;
}

/** แยกหัวไฟล์ เป็นรายการ import กับรายการของที่ประกาศ */
function readFile(code) {
  const { body } = parse(code),
    imports = new Map(),
    side = [],
    decls = [];
  let end = 0;
  for (const s of body) {
    if (s.type === "ImportDeclaration") {
      if (!s.specifiers.length) side.push(code.slice(s.start, s.end));
      for (const x of s.specifiers)
        imports.set(x.local.name, {
          from: s.source.value,
          kind: x.type,
          imported: x.imported?.name ?? x.imported?.value,
          type: s.importKind === "type" || x.importKind === "type",
        });
    } else
      decls.push({
        names: [...localsOf([s.declaration ?? s])],
        free: free(s),
        text: code.slice(end, s.end),
        start: s.start - end,
        exported: s.type.startsWith("Export"),
        type: /^TS(TypeAlias|Interface)/.test((s.declaration ?? s).type),
        dflt: s.type === "ExportDefaultDeclaration",
      });
    end = s.end;
  }
  return { imports, side, decls, head: code.slice(0, body[0].start).trimEnd() };
}

const noExt = (path) => path.replace(/\.tsx?$/, "");
const relative = (fromDir, path) => {
  const r = posix.relative(fromDir, path);
  return r.startsWith(".") ? r : "./" + r;
};

/** หนึ่งบรรทัด import จากไฟล์เดียว · list รายการ { d ชื่อหลัก · ns ทั้งก้อน · n ชื่อในวงเล็บ } */
function importLine(from, list) {
  const main = list.find((x) => x.d),
    all = list.find((x) => x.ns),
    inner = list.filter((x) => x.n);
  const onlyTypes = !main && inner.length > 0 && inner.every((x) => x.type);
  const braces = inner
    .sort((a, b) => a.n.localeCompare(b.n))
    .map((x) => (x.type && !onlyTypes ? "type " : "") + x.n)
    .join(", ");
  const what = [main?.d, braces && `{ ${braces} }`].filter(Boolean).join(", ");
  const typed = onlyTypes || (main?.type && !inner.length);
  return (
    (all ? `import ${all.type ? "type " : ""}* as ${all.ns} from "${from}";\n` : "") +
    (what ? `import ${typed ? "type " : ""}${what} from "${from}";\n` : "")
  );
}

/** import ทั้งหมดที่ของในไฟล์หนึ่งต้องใช้ */
function importsOf(mine, { dir, file, imports, owner, where }) {
  const own = new Set(mine.flatMap((d) => d.names)),
    here = posix.dirname(posix.join(dir, file)),
    by = new Map();
  const add = (from, spec) => by.set(from, [...(by.get(from) ?? []), spec]);
  for (const n of new Set(mine.flatMap((d) => [...d.free.keys()]))) {
    if (own.has(n)) continue;
    const local = owner.get(n),
      i = imports.get(n);
    if (local)
      add(relative(here, noExt(posix.join(dir, where(local)))), local.dflt ? { d: n } : { n, type: local.type });
    else if (i) {
      const from = i.from.startsWith(".") ? relative(here, posix.join(dir, i.from)) : i.from;
      if (i.kind === "ImportDefaultSpecifier") add(from, { d: n, type: i.type });
      else if (i.kind === "ImportNamespaceSpecifier") add(from, { ns: n, type: i.type });
      else add(from, { n: i.imported === n ? n : `${i.imported} as ${n}`, type: i.type });
    }
  }
  const outside = [...by].filter(([from]) => !from.startsWith(".")),
    inside = [...by].filter(([from]) => from.startsWith("."));
  return [...outside, ...inside].map(([from, list]) => importLine(from, list)).join("");
}

/** ส่งต่อชื่อที่ย้ายไปแล้วจากไฟล์เดิม เฉพาะที่ระบุว่ายังมีคนเรียกจากที่เดิม */
function forwards(decls, where, srcName, keep) {
  const by = new Map();
  for (const d of decls)
    if (d.exported && where(d) !== srcName && d.names.some((n) => keep.includes(n)))
      by.set(where(d), [...(by.get(where(d)) ?? []), ...d.names.map((n) => (d.type ? "type " : "") + n)]);
  return [...by].map(([f, list]) => `\nexport { ${list.join(", ")} } from "./${noExt(f)}";\n`).join("");
}

function save(path, code, isNew) {
  if (isNew && existsSync(path)) throw new Error("มีไฟล์อยู่แล้ว " + path);
  mkdirSync(dirname(path), { recursive: true });
  const crlf = !isNew && readFileSync(path, "utf8").includes("\r\n");
  writeFileSync(path, crlf ? code.replaceAll("\n", "\r\n") : code);
}

/** วางลงไฟล์ คืนรายงานบรรทัดละไฟล์
    · files { "ไฟล์ใหม่": { head: "ความเห็นหัวไฟล์", take: [ชื่อที่ย้าย] } } ของที่ไม่ได้ระบุอยู่ไฟล์เดิม
    · ไม่ใส่ write คำนวณอย่างเดียว ไม่แตะไฟล์ */
export async function place(srcPath, code, files, { write = false, keepExports = [] } = {}) {
  const dir = posix.dirname(srcPath.replaceAll("\\", "/")),
    srcName = posix.basename(srcPath);
  const { imports, side, decls, head } = readFile(tidy(code));
  const owner = new Map(decls.flatMap((d) => d.names.map((n) => [n, d]))),
    home = new Map(Object.entries(files).flatMap(([f, v]) => v.take.map((n) => [n, f])));
  for (const n of home.keys()) if (!owner.has(n)) throw new Error("ไม่มี " + n);
  const where = (d) => home.get(d.names.find((n) => home.has(n))) ?? srcName;
  const cross = new Set(
    decls.flatMap((d) => [...d.free.keys()].filter((n) => owner.has(n) && where(owner.get(n)) !== where(d))),
  );
  const textOf = (d) =>
    !d.exported && d.names.some((n) => cross.has(n))
      ? d.text.slice(0, d.start) + "export " + d.text.slice(d.start)
      : d.text;
  const report = [];
  for (const file of [srcName, ...Object.keys(files)]) {
    const mine = decls.filter((d) => where(d) === file),
      path = posix.join(dir, file),
      isSrc = file === srcName;
    if (!mine.length) continue;
    const parts = [
      (isSrc ? head : files[file].head) + "\n",
      importsOf(mine, { dir, file, imports, owner, where }),
      isSrc ? side.join("\n") + "\n" : "",
      ...mine.map(textOf),
      isSrc ? "\n" + forwards(decls, where, srcName, keepExports) : "",
    ];
    const out = await pretty(parts.join(""), path);
    const [long, name] = parse(out)
      .body.map((s) => [out.slice(s.start, s.end).split("\n").length, (s.declaration ?? s).id?.name ?? ""])
      .sort((a, b) => b[0] - a[0])[0];
    report.push(`${file} ${out.split("\n").length - 1} บรรทัด ก้อนยาวสุด ${long} ${name}`.trim());
    if (write) save(path, out, !isSrc);
  }
  return report;
}
