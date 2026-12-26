// ใครใช้ใคร ใครแยกมาจากใคร และเทสของไฟล์ไหน อ่านจากบรรทัดที่เรียกไฟล์อื่นกับชื่อไฟล์ (BUGS ข้อ 1225.7 · docs/wiki/กล่องรายละเอียดไฟล์.md)
// rawLinks อ่านจากเนื้อไฟล์ เก็บผลไว้ใช้ซ้ำได้ · linker แปลงเป็นที่อยู่จริง ทำใหม่ทุกรอบเพราะไฟล์อื่นอาจย้าย
// ฝั่ง Rust เดาจากชื่อโมดูล ไม่ได้คอมไพล์จริง จึงตกหล่นได้บ้าง
import { posix } from "node:path";

const RUST = "src-tauri/src/";
const JS_IMPORT = /(?:from|import|@import)\s*\(?\s*["'](\.{1,2}\/[^"'?]+)["']/g,
  RUST_PATH = /\b(crate|super|self)((?:::\w+)*)(?:::\{([^;]*?)\})?/g;

const words = (s) => s.split("::").filter(Boolean);
/** src-tauri/src/ocr/paddle.rs → ocr::paddle · mod.rs ใช้ชื่อโฟลเดอร์ */
const modOf = (p) =>
  p
    .slice(RUST.length, -3)
    .replace(/(^|\/)mod$/, "")
    .replace(/^(lib|main)$/, "")
    .split("/")
    .filter(Boolean);

/** ที่ไฟล์นี้เรียก ยังไม่แปลงเป็นที่อยู่ · Rust เป็นชื่อโมดูลเต็ม ภาษาอื่นเป็นที่อยู่เทียบกับตัวเอง */
export function rawLinks(p, text) {
  if (!p.endsWith(".rs"))
    return /\.(tsx?|mjs|js|css)$/.test(p) ? [...new Set([...text.matchAll(JS_IMPORT)].map((m) => m[1]))] : [];
  if (!p.startsWith(RUST)) return [];
  const me = modOf(p),
    found = new Set();
  for (const [, root, tail, group] of text.matchAll(RUST_PATH)) {
    const base = [...(root === "crate" ? [] : root === "self" ? me : me.slice(0, -1)), ...words(tail)];
    if (!group) {
      if (tail) found.add(base.join("::"));
    } else
      for (const g of group.split(",")) found.add([...base, ...words(/^[\s{]*([\w:]+)/.exec(g)?.[1] ?? "")].join("::"));
  }
  return [...found];
}

/** ส่วนหน้าของที่อยู่ที่เหมือนกัน ยาวกว่าคือใกล้กว่า */
function near(a, b) {
  const x = a.split("/"),
    y = b.split("/");
  let n = 0;
  while (n < x.length && x[n] === y[n]) n++;
  return n;
}

/** paths ทุกไฟล์ที่ยังอยู่ · คืนตัวแปลงเป็นลำดับในรายการนั้น ไม่เจอคืน −1 */
export function linker(paths) {
  const at = new Map(paths.map((p, i) => [p, i])),
    mods = new Map(paths.filter((p) => p.startsWith(RUST) && p.endsWith(".rs")).map((p) => [modOf(p).join("::"), p])),
    names = Map.groupBy(paths, (p) => posix.basename(p));
  const ends = ["", ".ts", ".tsx", ".mjs", ".js", ".css", "/index.ts", "/index.tsx"];
  const fileOf = (p, raw) => {
    if (!p.endsWith(".rs")) {
      const base = posix.normalize(posix.join(posix.dirname(p), raw));
      return ends.map((x) => base + x).find((x) => at.has(x));
    }
    // ท้ายสุดมักเป็นชื่อฟังก์ชัน ตัดทีละชั้นจนเจอไฟล์
    for (let s = words(raw); s.length; s = s.slice(0, -1)) if (mods.has(s.join("::"))) return mods.get(s.join("::"));
  };
  return {
    uses: (p, raws) =>
      [...new Set(raws.map((r) => at.get(fileOf(p, r)) ?? -1))].filter((i) => i >= 0 && i !== at.get(p)),
    /** ไฟล์ต้นทางที่หัวไฟล์บอกไว้ ชื่อซ้ำหลายไฟล์เอาตัวที่อยู่ใกล้สุด */
    parent(p, from) {
      const tail = from.replace(/^(\.\.?\/)+/, ""),
        same = (names.get(posix.basename(from)) ?? []).filter(
          (x) => x !== p && (!from.includes("/") || x.endsWith(tail)),
        );
      return at.get(same.sort((a, b) => near(p, b) - near(p, a))[0]) ?? -1;
    },
    /** ไฟล์ที่ไฟล์เทสนี้คู่อยู่ */
    testOf(p) {
      const dir = /^(.*)\/tests\.rs$/.exec(p)?.[1];
      if (dir) return at.get(`${dir}/mod.rs`) ?? at.get(`${dir}.rs`) ?? -1;
      const base = p.replace(/_tests\.rs$/, ".rs").replace(/\.test\.(tsx?)$/, ".$1");
      return base === p ? -1 : (at.get(base) ?? at.get(`${base}x`) ?? at.get(base.replace(/x$/, "")) ?? -1);
    },
  };
}
