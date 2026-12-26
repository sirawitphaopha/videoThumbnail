// เก็บข้อมูลจริงให้หน้ามอคกล่องรายละเอียดไฟล์ (BUGS ข้อ 1214.2 · docs/wiki/กล่องรายละเอียดไฟล์.md)
// ใช้: node docs/mockups/file-card-data.mjs · อ่าน src/generated/fileTree.json กับประวัติ git เขียนลง node_modules/.cache/file-card.json
// ได้ เส้นทางของไฟล์ทุก commit ตามรอยไฟล์ที่ย้าย · ใครใช้ใคร · ครอบครัว · สัดส่วนข้างใน
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { posix } from "node:path";
import { countFile } from "../../scripts/lib/line-count.mjs";
import { isCode } from "../../scripts/lib/name-words.mjs";

const git = (...a) =>
  execFileSync("git", ["-c", "core.quotepath=off", ...a], { encoding: "utf8", maxBuffer: 2 ** 30, windowsHide: true });
const tree = JSON.parse(readFileSync("src/generated/fileTree.json", "utf8"));
const live = tree.files.filter((f) => f.length > 3 && existsSync(f[0]));
const paths = live.map((f) => f[0]),
  at = new Map(paths.map((p, i) => [p, i]));

// ── เส้นทาง ──
const commits = [],
  past = new Map();
const out = git(
  "log", "--first-parent", "--diff-merges=first-parent", "--reverse", "-M", "--raw", "--no-abbrev", "--numstat",
  "--date=format:%Y-%m-%dT%H:%M", "--format=format:@%h%x09%ad%x09%s", "HEAD",
);
let rows = new Map();
const flush = () => {
  for (const r of rows.values()) {
    const old = r.kind === "R" ? past.get(r.from) : past.get(r.p);
    if (r.kind === "R") past.delete(r.from);
    if (r.kind === "D") {
      past.delete(r.p);
      continue;
    }
    const list = r.kind === "A" ? [] : (old ?? []);
    list.push([commits.length - 1, r.kind, r.add, r.del, r.a, r.b]);
    past.set(r.p, list);
  }
  rows = new Map();
};
/** a/{b => c}/d กับ a => b เหลือชื่อใหม่ */
const newName = (s) => s.replace(/\{(.*?) => (.*?)\}/g, "$2").replace(/^.* => /, "").replace(/\/\//g, "/");
for (const l of out.split("\n")) {
  if (l[0] === "@") {
    flush();
    const [h, d, ...s] = l.slice(1).split("\t");
    commits.push([h.slice(0, 8), d, s.join(" ")]);
  } else if (l[0] === ":") {
    const [head, a, b] = l.split("\t"),
      [, , ha, hb, kind] = head.split(" ");
    rows.set(b ?? a, { kind: kind[0], from: a, p: b ?? a, a: ha, b: hb, add: 0, del: 0 });
  } else if (l) {
    const [add, del, name] = l.split("\t"),
      r = rows.get(newName(name));
    if (r) [r.add, r.del] = [Number(add) || 0, Number(del) || 0];
  }
}
flush();

/** ถุงคำของเนื้อไฟล์ ใช้ดูว่าแก้คำจริงหรือแค่ขึ้นบรรทัดใหม่ */
const need = new Set();
for (const p of paths)
  if (isCode(p)) for (const [, k, add, del, a, b] of past.get(p) ?? []) if (k !== "A" && add + del >= 12) need.add(a).add(b);
const bag = new Map(),
  ids = [...need];
for (let i = 0; i < ids.length; i += 1500) {
  const r = spawnSync("git", ["cat-file", "--batch"], { input: ids.slice(i, i + 1500).join("\n") + "\n", maxBuffer: 2 ** 30, windowsHide: true }).stdout;
  for (let o = 0; o < r.length; ) {
    const nl = r.indexOf(10, o),
      [h, , size] = r.toString("latin1", o, nl).split(" "),
      words = new Map();
    for (const w of r.toString("utf8", nl + 1, nl + 1 + Number(size)).match(/[\p{L}\p{M}\p{N}_]+/gu) ?? []) words.set(w, (words.get(w) ?? 0) + 1);
    bag.set(h, words);
    o = nl + 2 + Number(size);
  }
}
const wordsChanged = (a, b) => {
  let n = 0;
  for (const w of new Set([...a.keys(), ...b.keys()])) n += Math.abs((a.get(w) ?? 0) - (b.get(w) ?? 0));
  return n;
};
/** born เกิด move ย้ายที่ tidy จัดบรรทัด split แบ่งออกไป grow เขียนเพิ่ม edit แก้ */
const label = ([, k, add, del, a, b]) => {
  if (k === "A") return "born";
  if (add + del >= 12 && bag.has(a) && bag.has(b) && wordsChanged(bag.get(a), bag.get(b)) < (add + del) / 5) return k === "R" ? "move" : "tidy";
  if (k === "R") return "move";
  if (del >= 40 && add < del / 3) return "split";
  return add > del * 1.5 ? "grow" : "edit";
};

// ── ใครใช้ใคร ──
const text = new Map(paths.filter((p) => isCode(p)).map((p) => [p, readFileSync(p, "utf8").replace(/\r\n/g, "\n")]));
const uses = new Map();
const tryPath = (base) =>
  ["", ".ts", ".tsx", ".mjs", ".js", ".css", "/index.ts", "/index.tsx"].map((x) => base + x).find((x) => at.has(x));
/** crate::ocr::paddle → ที่อยู่ไฟล์ */
const mods = new Map();
for (const p of paths) {
  const m = /^src-tauri\/src\/(.+)\.rs$/.exec(p);
  if (m) mods.set(m[1].replace(/\/mod$/, "").replace(/^(lib|main)$/, "").split("/").join("::"), p);
}
const modOf = (p) => p.slice("src-tauri/src/".length, -3).replace(/\/mod$/, "").replace(/^(lib|main)$/, "").split("/").filter(Boolean);
const rustUses = (p, t) => {
  const found = new Set(),
    me = modOf(p);
  const hit = (parts) => {
    for (let n = parts.length; n > 0; n--) {
      const f = mods.get(parts.slice(0, n).join("::"));
      if (f) return f !== p && found.add(f);
    }
  };
  for (const [, root, tail, group] of t.matchAll(/\b(crate|super|self)((?:::\w+)*)(?:::\{([^;]*?)\})?/g)) {
    const base = [...(root === "crate" ? [] : root === "self" ? me : me.slice(0, -1)), ...tail.split("::").filter(Boolean)];
    if (group) for (const g of group.split(",")) hit([...base, ...(/^[\s{]*([\w:]+)/.exec(g)?.[1] ?? "").split("::").filter(Boolean)]);
    else if (tail) hit(base);
  }
  return found;
};
for (const [p, t] of text) {
  let found = new Set();
  if (p.endsWith(".rs")) found = p.startsWith("src-tauri/src/") ? rustUses(p, t) : found;
  else
    for (const [, s] of t.matchAll(/(?:from|import|@import)\s*\(?\s*["'](\.{1,2}\/[^"'?]+)["']/g)) {
      const f = tryPath(posix.normalize(posix.join(posix.dirname(p), s)));
      if (f && f !== p) found.add(f);
    }
  uses.set(p, [...found].map((x) => at.get(x)));
}

// ── ครอบครัว ──
const byName = new Map();
for (const p of paths) (byName.get(posix.basename(p)) ?? byName.set(posix.basename(p), []).get(posix.basename(p))).push(p);
const near = (a, b) => {
  const x = a.split("/"),
    y = b.split("/");
  let n = 0;
  while (x[n] === y[n]) n++;
  return n;
};
const parentOf = (p, from) => {
  const list = (byName.get(posix.basename(from)) ?? []).filter((x) => x !== p && (!from.includes("/") || x.endsWith(from.replace(/^(\.\.?\/)+/, ""))));
  return list.sort((a, b) => near(p, b) - near(p, a))[0];
};
const testOf = (p) => {
  const base = p.replace(/_tests\.rs$/, ".rs").replace(/\.test\.(tsx?)$/, ".$1");
  if (base !== p) return at.has(base) ? base : at.has(base.replace(/x$/, "")) ? base.replace(/x$/, "") : base.endsWith(".ts") && at.has(base + "x") ? base + "x" : null;
  const m = /^(.*)\/tests\.rs$/.exec(p);
  return m ? (at.has(m[1] + "/mod.rs") ? m[1] + "/mod.rs" : null) : null;
};

const files = live.map((f) => {
  const p = f[0],
    t = text.get(p);
  const c = t ? countFile(p, t) : null;
  const test = testOf(p),
    from = !test && f[5] ? parentOf(p, f[5]) : null;
  return {
    log: (past.get(p) ?? []).map((r) => [r[0], label(r), r[2], r[3]]),
    use: uses.get(p) ?? [],
    in: c,
    from: from ? at.get(from) : -1,
    test: test ? at.get(test) : -1,
  };
});
const vers = JSON.parse(readFileSync("src/generated/lineStats.json", "utf8")).points;
commits.forEach((c, i) => c.push(vers[i]?.v ?? ""));
writeFileSync("node_modules/.cache/file-card.json", JSON.stringify({ paths, commits, files }));
const tally = {};
for (const f of files) for (const l of f.log) tally[l[1]] = (tally[l[1]] ?? 0) + 1;
console.log(paths.length, "ไฟล์", commits.length, "commit", tally);
