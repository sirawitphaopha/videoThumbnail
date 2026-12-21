// ต้นแบบข้อ 931.3 ตารางชื่อค่าย ป้าย ซีรีส์สองภาษา จากไฟล์ข้อมูลของต้นแบบ
// ญี่ปุ่นจาก FANZA · อังกฤษจาก r18.dev (studioEn labelEn seriesEn) กับ JavLibrary (หน้าอังกฤษ ช่อง studio label)
// node scripts/proto-720-studios.mjs <โฟลเดอร์ต้นแบบ> · เขียน ชื่อค่าย.json กับ ชื่อค่าย.md
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const dir = process.argv[2];
const read = (code, site) => {
  const f = join(dir, "ข้อมูล", code, `${site}.json`);
  return existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : null;
};
/** สะกดตรงกันไหม ไม่สนตัวพิมพ์ เว้นวรรค เครื่องหมาย */
const loose = (s) =>
  String(s ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

const KINDS = [
  ["studio", "studioEn", "ค่าย"],
  ["label", "labelEn", "ป้าย"],
  ["series", "seriesEn", "ซีรีส์"],
];
const rows = new Map();
for (const code of readdirSync(join(dir, "ข้อมูล")).sort()) {
  const fz = read(code, "FANZA"),
    r18 = read(code, "r18.dev"),
    jl = read(code, "JavLibrary");
  for (const [ja, en, kind] of KINDS) {
    const name = fz?.[ja] || r18?.[ja];
    if (!name) continue;
    const key = `${kind}|${name}`;
    const row = rows.get(key) ?? { kind, ja: name, r18: new Set(), javlibrary: new Set(), codes: [] };
    if (r18?.[en]) row.r18.add(r18[en]);
    if (jl?.[ja] && kind !== "ซีรีส์") row.javlibrary.add(jl[ja]);
    row.codes.push(code);
    rows.set(key, row);
  }
}
const out = [...rows.values()].map((r) => {
  const a = [...r.r18],
    b = [...r.javlibrary];
  const agree =
    !a.length || !b.length ? "เว็บเดียว" : a.some((x) => b.some((y) => loose(x) === loose(y))) ? "ตรง" : "ต่าง";
  return { kind: r.kind, ja: r.ja, r18: a, javlibrary: b, agree, codes: r.codes };
});
const L = [
  "# ชื่อค่าย ป้าย ซีรีส์ สองภาษา",
  "",
  "> BUGS ข้อ 931.3 · ญี่ปุ่นจาก FANZA · อังกฤษจาก r18.dev กับ JavLibrary · JavLibrary ไม่มีช่องซีรีส์",
  "",
];
for (const [, , kind] of KINDS) {
  const list = out.filter((r) => r.kind === kind);
  L.push(`## ${kind} (${list.length})`, "", "| ญี่ปุ่น | r18.dev | JavLibrary | สองเว็บ | เรื่อง |", "|---|---|---|---|---|");
  for (const r of list)
    L.push(
      `| ${r.ja} | ${r.r18.join(" / ") || "-"} | ${r.javlibrary.join(" / ") || "-"} | ${r.agree} | ${r.codes.join(" ")} |`,
    );
  L.push("");
}
const n = (k, a) => out.filter((r) => r.kind === k && r.agree === a).length;
L.push(
  "## รวม",
  "",
  ...KINDS.map(
    ([, , k]) =>
      `- ${k} ${out.filter((r) => r.kind === k).length} ชื่อ · ตรง ${n(k, "ตรง")} · ต่าง ${n(k, "ต่าง")} · เว็บเดียว ${n(k, "เว็บเดียว")}`,
  ),
);
writeFileSync(join(dir, "ชื่อค่าย.json"), JSON.stringify(out, null, 1));
writeFileSync(join(dir, "ชื่อค่าย.md"), L.join("\n") + "\n");
console.log(L.slice(-3).join("\n"));
