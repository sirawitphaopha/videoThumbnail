// เลือกเทส Rust ของไฟล์ที่แตะ · ที่อยู่ไฟล์ src-tauri/src/ocr/ocrfix/line.rs คือโมดูล ocr::ocrfix::line
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { ROOT } from "../lib/edited-files.mjs";

export const moduleOf = (file) => {
  const m = /^src-tauri\/src\/(.+)\.rs$/.exec(file);
  if (!m || /^(lib|main)$/.test(m[1])) return null;
  return m[1]
    .replace(/\/(mod|tests)$/, "")
    .replace(/_tests$/, "")
    .replaceAll("/", "::");
};

/** โมดูลที่ใกล้ไฟล์ที่สุดซึ่งมีเทสอย่างน้อยหนึ่งข้อ ไม่ขึ้นไปถึงโฟลเดอร์บนสุด จะได้ไม่รันทั้งระบบ */
export function nearest(mod, tests) {
  const parts = mod.split("::");
  for (let n = parts.length; n >= Math.min(2, parts.length); n--) {
    const p = `${parts.slice(0, n).join("::")}::`;
    if (tests.some((t) => t.startsWith(p))) return p;
  }
  return null;
}

export function choose(files, tests) {
  const none = [],
    found = new Set();
  for (const f of files.filter((x) => x.endsWith(".rs"))) {
    const mod = moduleOf(f),
      p = mod && nearest(mod, tests);
    if (p) found.add(p);
    else none.push(f);
  }
  const filters = [...found].filter((p) => ![...found].some((q) => q !== p && p.startsWith(q))).sort();
  return { none, filters, count: tests.filter((t) => filters.some((p) => t.startsWith(p))).length };
}

const cargo = (args) => [
  process.execPath,
  join(ROOT, "scripts/heavy-guard.mjs"),
  "--full",
  "--",
  "cargo",
  "test",
  "--manifest-path",
  "src-tauri/Cargo.toml",
  "--lib",
  "--",
  ...args,
];

export function rustFilters(files) {
  const [cmd, ...args] = cargo(["--list"]);
  const r = spawnSync(cmd, args, { cwd: ROOT, encoding: "utf8", windowsHide: true, maxBuffer: 1e9 });
  if (r.status !== 0)
    return {
      none: [],
      filters: [],
      count: 0,
      error: `สร้างเทสไม่ผ่าน\n${(r.stdout + r.stderr)
        .split("\n")
        .filter((l) => /error|🛑/.test(l))
        .slice(0, 8)
        .join("\n")}`,
    };
  const out = choose(
    files,
    [...r.stdout.matchAll(/^(\S+): test$/gm)].map((m) => m[1]),
  );
  return { ...out, command: cargo(out.filters) };
}
