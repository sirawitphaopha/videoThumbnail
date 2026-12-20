// เลือกตัวตรวจหน้าจอจากไฟล์ที่แก้ (BUGS ข้อ 852) · ตารางหน้ากับตัวตรวจอยู่ map.json
// หน้าที่แก้ และหน้าที่ใช้ชิ้นเดียวกันโดยตรงหรือผ่านชิ้นกลาง · ชิ้นที่ใช้เกือบทุกหน้ารันชุดกลาง ไม่ไล่ทั้งโปรแกรม
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { ROOT, allFiles, git } from "../lib/edited-files.mjs";

export const MAP = JSON.parse(readFileSync(new URL("./map.json", import.meta.url), "utf8"));
/** ชิ้นที่ใช้มากกว่านี้ถือเป็นชิ้นกลางของทั้งโปรแกรม */
export const SHARED_OVER = 5;
const CODE = /\.(tsx?|css|json|rs)$/;
const TEST = /(\.test\.tsx?|_tests\.rs|\/tests\.rs)$/;
const MADE = /^src\/generated\/|lines\/fmtStatus\.json$/;
const slash = (p) => p.replaceAll("\\", "/");

export const areasOf = (file, map = MAP) =>
  map.areas.filter((a) => a.files.some((r) => new RegExp(`^${r}`).test(file))).map((a) => a.id);

/** ไฟล์หน้าจอแต่ละไฟล์ถูกเรียกจากไฟล์ไหนบ้าง */
export function importers(files = allFiles(["src/*.ts", "src/*.tsx", "src/*.json", "src/*.css"]), read = (f) => readFileSync(join(ROOT, f), "utf8")) {
  const all = new Set(files), by = new Map();
  for (const f of files.filter((x) => /\.tsx?$/.test(x)))
    for (const m of read(f).matchAll(/(?:from|import)\s*\(?\s*"(\.[^"]+)"/g)) {
      const p = slash(normalize(join(dirname(f), m[1].split("?")[0])));
      const hit = [p, `${p}.ts`, `${p}.tsx`, `${p}.json`, `${p}/index.ts`, `${p}/index.tsx`].find((x) => all.has(x));
      if (hit) by.set(hit, (by.get(hit) ?? new Set()).add(f));
    }
  return by;
}

/** หน้าที่ใช้ไฟล์นี้ ไล่ขึ้นไปจนเจอไฟล์ของหน้า แล้วหยุดที่หน้านั้น */
export function usedBy(file, by, map = MAP) {
  const found = new Set(), seen = new Set([file]), todo = [file];
  while (todo.length)
    for (const f of by.get(todo.pop()) ?? []) {
      if (seen.has(f)) continue;
      seen.add(f);
      if (TEST.test(f)) continue;
      const a = areasOf(f, map);
      a.forEach((x) => found.add(x));
      if (!a.length && f !== "src/App.tsx" && f !== "src/main.tsx") todo.push(f);
    }
  return [...found];
}

/** ไฟล์ที่แก้ → หน้า ตัวตรวจ และเหตุผล */
export function pick(files, { by = importers(), map = MAP } = {}) {
  const areas = new Map(), shared = [];
  const add = (id, why) => areas.set(id, [...(areas.get(id) ?? []), why]);
  for (const f of files.filter((x) => CODE.test(x) && !TEST.test(x) && !MADE.test(x) && /^(src|src-tauri\/(src|crates))\//.test(x))) {
    const own = areasOf(f, map), more = f.startsWith("src/") ? usedBy(f, by, map).filter((a) => !own.includes(a)) : [];
    own.forEach((a) => add(a, f));
    if (own.length + more.length > SHARED_OVER || (!own.length && !more.length)) shared.push(f);
    else more.forEach((a) => add(a, `${f} (ใช้ร่วม)`));
  }
  return { areas, shared, checks: checksOf([...areas.keys()], shared.length > 0, map) };
}

export const checksOf = (ids, withShared = false, map = MAP) => [
  ...new Set([...map.areas.filter((a) => ids.includes(a.id)).flatMap((a) => a.checks), ...(withShared ? map.shared.checks : [])]),
];

/** ตัวตรวจทุกหน้าของเทสลึก ไม่รวมตัวที่ต้องสร้างโปรแกรมจริงก่อน */
export const everyCheck = (map = MAP) => [
  ...new Set([...checksOf(map.areas.map((a) => a.id), true, map), ...map.deepOnly.checks, ...map.tools.checks]),
];

/** commit ที่ขยับรุ่นครั้งก่อน · รุ่นที่กำลังจะออกไม่นับ */
export function lastRelease(subjects, version) {
  const hit = subjects.map((s) => /^(\w+) v(\d[\w.]*)[: ]/.exec(s)).find((m) => m && m[2] !== version);
  return hit?.[1] ?? null;
}

export function filesSinceRelease() {
  const { version } = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
  const from = lastRelease(git("log", "--format=%h %s"), version);
  if (!from) return { from: "ต้นโปรเจกต์", files: allFiles(["src", "src-tauri/src", "src-tauri/crates"]) };
  const fresh = git("ls-files", "--others", "--exclude-standard", "--", "src", "src-tauri");
  return { from, files: [...new Set([...git("diff", "--name-only", from, "--", "src", "src-tauri"), ...fresh])].filter((f) => existsSync(join(ROOT, f))) };
}
