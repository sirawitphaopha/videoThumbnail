// ตัวนับบรรทัดโค้ดกับจำนวนไฟล์ทุก commit (BUGS ข้อ 160 1178 · docs/PLAN-2026-11-27-นับบรรทัด.md · docs/wiki/หน้านับจำนวนไฟล์.md)
// ใช้:  node scripts/line-stats.mjs          นับแล้วเขียน src/generated/lineStats.json ที่หน้าตั้งค่าหัวข้อบรรทัดโค้ดอ่าน
//       npm run stats:lines                 เหมือนกัน · npm run dev กับ npm run build เรียกเองทุกครั้ง
// ไล่ทุก commit ตามสายหลัก (first-parent) ตั้งแต่ commit แรก นับไฟล์ ณ commit นั้นจาก git ตรง ๆ ไม่ย้อนโค้ดในเครื่อง
// ไฟล์ที่เนื้อไม่เปลี่ยน (รหัสเนื้อไฟล์ของ git เท่าเดิม) ใช้ผลเดิม เก็บไว้ใน node_modules/.cache/line-stats.json รอบหน้าเร็วขึ้น
// เลขรุ่นอ่านจาก package.json ของแต่ละ commit · แถว now นับไฟล์ในเครื่องตอนนี้ (รวมที่แก้ค้างและไฟล์ใหม่ที่ยังไม่ add)
// บรรทัดอยู่ช่อง n แยกตามกลุ่ม · ไฟล์อยู่ช่อง f แยกตามชนิดในตาราง cls เก็บเฉพาะชนิดที่เปลี่ยนจาก commit ก่อน ไฟล์ผลจะได้เล็ก
// git ไม่มีหรือพัง ไม่ทำให้ dev หรือ build ล้ม เขียนไฟล์ว่างที่บอกเหตุผลแทน แล้วออกด้วยรหัส 0 (ยกเว้นส่ง --strict)
import { execFileSync, spawnSync } from "child_process";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import { packOf } from "./lib/code-bundle.mjs";
import { classOf } from "./lib/file-class.mjs";
import { NOTES_ID } from "./lib/file-desc.mjs";
import { GROUPS, countFile, groupOf } from "./lib/line-count.mjs";
import { treeCards } from "./lib/tree-cards.mjs";
import { treeStats } from "./lib/tree-stats.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "src/generated/lineStats.json");
const TREE = join(ROOT, "src/generated/fileTree.json"),
  CARDS = join(ROOT, "src/generated/fileCards.json");
const CACHE = join(ROOT, "node_modules/.cache/line-stats.json");
/** ขยับเมื่อเปลี่ยนวิธีเก็บข้อมูลผังไฟล์ ทิ้งเฉพาะผลของผัง ไม่ต้องนับย้อนใหม่ทั้งหมด */
const TREE_RULES = 4;
const RULES = 5; // 5 = แยก Other scripts เป็นห้ากลุ่ม · 3 ขึ้นไป = จัดกลุ่มใหม่ นับไฟล์ทุกชนิด เวลาไทย (BUGS ข้อ 1179) · เปลี่ยนกติกาการนับแล้วขยับเลขนี้ ผลที่เก็บไว้ทิ้งทั้งหมด
/** ไฟล์ที่ยาวที่สุดเก็บกี่ไฟล์ต่อชนิด */
const LONGEST = 10;
const STRICT = process.argv.includes("--strict");
const git = (...a) =>
  execFileSync("git", ["-c", "core.quotepath=off", ...a], {
    cwd: ROOT,
    encoding: "utf8",
    maxBuffer: 1 << 28,
    windowsHide: true,
  });

/** เวลาที่นับ เปลี่ยนทุกรอบแม้ตัวเลขเท่าเดิม */
const noClock = (t) => t.replace(/"generated":"[^"]*"/, "").replace(/"now":\{"d":"[^"]*"/, "");
/** ผลเท่าเดิมไม่เขียนทับ · โหมดพัฒนาส่งไฟล์ที่เพิ่งเขียนให้หน้าจอทันที ผังไฟล์คิดใหม่ทั้งต้นไม้ จอสะดุดราว 200 ms (BUGS ข้อ 1278.9) */
function put(file, data) {
  const text = JSON.stringify(data);
  mkdirSync(dirname(file), { recursive: true });
  if (existsSync(file) && noClock(readFileSync(file, "utf8")) === noClock(text)) return;
  writeFileSync(file, text);
}
const write = (data) => put(OUT, data);

/** เวลาไทยแบบ 2026-12-25T00:43 ทุกเครื่องได้เท่ากัน · เครื่องคลาวด์ commit เป็นเวลาสากล เดิมขึ้นช้าไป 7 ชั่วโมง (BUGS ข้อ 1179) */
const thaiTime = (ms) => new Date(ms + 7 * 3600_000).toISOString().slice(0, 16);

/** อ่านเนื้อไฟล์หลายไฟล์จาก git ทีเดียว (cat-file --batch) คืน Map รหัส → เนื้อ */
function readBlobs(hashes) {
  const res = new Map();
  if (!hashes.length) return res;
  const r = spawnSync("git", ["cat-file", "--batch"], {
    cwd: ROOT,
    input: hashes.join("\n") + "\n",
    maxBuffer: 1 << 30,
    windowsHide: true,
  });
  const buf = r.stdout;
  let pos = 0;
  while (pos < buf.length) {
    const nl = buf.indexOf(10, pos);
    const head = buf.subarray(pos, nl).toString();
    const [h, , size] = head.split(" ");
    const n = Number(size);
    if (!Number.isFinite(n)) {
      pos = nl + 1;
      continue;
    } // missing
    res.set(h, buf.subarray(nl + 1, nl + 1 + n).toString("utf8"));
    pos = nl + 1 + n + 1;
  }
  return res;
}

/** ผลนับของเนื้อไฟล์จำด้วยรหัสของ git กับนามสกุลและกลุ่ม เนื้อเดียวกันคนละชนิดนับไม่เหมือนกัน */
const blobKey = (hash, p) => `${hash}|${p.replace(/.*\./, "")}:${groupOf(p)}`;
const partLines = (part) => Object.values(part).reduce((t, v) => t + v[0] + v[1] + v[2], 0);

/** ยอดของ commit หนึ่ง n บรรทัดตามกลุ่ม f ไฟล์ ขนาด บรรทัด ตามชนิด · part ผลนับบรรทัด ไฟล์ที่นับบรรทัดไม่ได้เป็น null */
function tally() {
  const n = {},
    f = {};
  return {
    n,
    f,
    add(p, cls, bytes, part) {
      const c = (f[cls] ??= [0, 0, 0]);
      c[0]++;
      c[1] += bytes;
      if (!part) return;
      c[2] += partLines(part);
      for (const [g, v] of Object.entries(part)) {
        const a = (n[g] ??= [0, 0, 0, 0]);
        a[0] += v[0];
        a[1] += v[1];
        a[2] += v[2];
      }
      n[groupOf(p)][3]++;
    },
  };
}

/** นับไฟล์ ณ commit หนึ่งจาก git · blobs ผลนับของเนื้อไฟล์ที่เคยเจอ */
function countCommit(h, blobs) {
  const files = [];
  let pkg = null;
  for (const ent of git("ls-tree", "-r", "-l", "-z", h).split("\0").filter(Boolean)) {
    const tab = ent.indexOf("\t");
    const [, type, hash, size] = ent.slice(0, tab).split(/ +/);
    const p = ent.slice(tab + 1);
    if (type !== "blob") continue;
    if (p === "package.json") pkg = hash;
    const cls = classOf(p);
    if (cls) files.push({ p, hash, cls, size: Number(size) || 0, g: groupOf(p) });
  }
  const need = [...new Set(files.filter((f) => f.g && !blobs[blobKey(f.hash, f.p)]).map((f) => f.hash))];
  if (pkg) need.push(pkg);
  const texts = readBlobs(need);
  const sum = tally();
  for (const f of files) {
    if (f.g) blobs[blobKey(f.hash, f.p)] ??= countFile(f.p, texts.get(f.hash) ?? "");
    sum.add(f.p, f.cls, f.size, f.g ? blobs[blobKey(f.hash, f.p)] : null);
  }
  let v = null;
  try {
    v = JSON.parse(texts.get(pkg) ?? "{}").version ?? null;
  } catch {
    /* package.json พังใน commit นั้น */
  }
  return { v, n: sum.n, f: sum.f };
}

const CODE = new Set(GROUPS.filter((g) => g.code).map((g) => g.id));

/** งานในเครื่องตอนนี้ ไฟล์ที่ git เก็บกับไฟล์ใหม่ที่ไม่ได้อยู่ใน .gitignore อ่านจากดิสก์ · long ไฟล์โค้ดที่ยาวที่สุดของแต่ละชนิด
    seen ผลของไฟล์ที่นับไว้รอบก่อน เวลาแก้กับขนาดเท่าเดิมใช้ผลเดิม โหมดพัฒนานับใหม่ทุกครั้งที่บันทึกไฟล์ */
function countNow(seen) {
  const sum = tally(),
    long = {},
    disk = {};
  for (const p of new Set(git("ls-files", "-z", "-co", "--exclude-standard").split("\0").filter(Boolean))) {
    const cls = classOf(p),
      at = join(ROOT, p);
    if (!cls || !existsSync(at)) continue;
    const g = groupOf(p);
    try {
      const { size, mtimeMs } = statSync(at);
      if (/^(appimg|shot)\|/.test(cls)) {
        sum.add(p, cls, size, null);
        // รูปไม่มีบรรทัด แต่ผังไฟล์ต้องรู้ว่ายังอยู่
        disk[p] = [mtimeMs, size, size, null];
        continue;
      }
      const old = seen[p];
      let bytes = old?.[2],
        part = old?.[3];
      if (old?.[0] !== mtimeMs || old?.[1] !== size) {
        // git เก็บบรรทัดแบบ LF บนเครื่อง Windows เป็น CRLF ขนาดนับแบบเดียวกับใน git
        const t = readFileSync(at, "utf8").replace(/\r\n/g, "\n");
        bytes = Buffer.byteLength(t);
        part = g ? countFile(p, t) : null;
      }
      disk[p] = [mtimeMs, size, bytes, part];
      sum.add(p, cls, bytes, part);
      if (CODE.has(g)) (long[cls] ??= []).push([partLines(part), p]);
    } catch {
      /* อ่านไม่ได้ ข้ามไฟล์นี้ */
    }
  }
  for (const k of Object.keys(long)) long[k] = long[k].sort((a, b) => b[0] - a[0]).slice(0, LONGEST);
  let v = null;
  try {
    v = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")).version;
  } catch {
    /* */
  }
  return { v, n: sum.n, f: sum.f, long, disk };
}

function readCache() {
  try {
    const c = JSON.parse(readFileSync(CACHE, "utf8"));
    if (c.rules === RULES)
      return {
        blobs: c.blobs ?? {},
        commits: c.commits ?? {},
        disk: c.disk ?? {},
        days: (c.tree === TREE_RULES && c.days) || {},
        texts: (c.tree === TREE_RULES && c.notes === NOTES_ID && c.texts) || {},
        logs: c.tree === TREE_RULES ? c.logs : undefined,
      };
  } catch {
    /* ยังไม่มี */
  }
  return { blobs: {}, commits: {}, disk: {}, days: {}, texts: {} };
}

/** เก็บยอดไฟล์เฉพาะชนิดที่ต่างจากครั้งก่อน เป็น [ลำดับใน cls, ไฟล์, ไบต์, บรรทัด] */
function deltaWriter() {
  const cls = [],
    at = new Map();
  let prev = {};
  const id = (k) => {
    if (!at.has(k)) at.set(k, cls.push(k) - 1);
    return at.get(k);
  };
  return {
    cls,
    id,
    next(f) {
      const out = [];
      for (const k of new Set([...Object.keys(prev), ...Object.keys(f)])) {
        const a = prev[k] ?? [0, 0, 0],
          b = f[k] ?? [0, 0, 0];
        if (a.some((x, i) => x !== b[i])) out.push([id(k), ...b]);
      }
      prev = f;
      return out;
    },
  };
}

/** ข้อมูลของหน้าผังไฟล์กับกล่องรายละเอียด ใช้ผลนับที่มีอยู่แล้ว ล้มแล้วกราฟยังใช้ได้ */
function writeTree(points, hashes, cache) {
  try {
    const { tree, days, texts, logs } = treeStats({
      root: ROOT,
      git,
      points,
      hashes,
      linesOf: (p, hash) => partLines(cache.blobs[blobKey(hash, p)] ?? {}),
      readBlobs,
      disk: Object.fromEntries(Object.entries(cache.disk).map(([p, v]) => [p, partLines(v[3] ?? {})])),
      days: cache.days,
      texts: cache.texts,
      logs: cache.logs,
    });
    Object.assign(cache, { days, texts, logs });
    put(TREE, tree);
    const parts = Object.fromEntries(Object.entries(cache.disk).flatMap(([p, v]) => (v[3] ? [[p, v[3]]] : [])));
    put(CARDS, treeCards({ files: tree.files, logs: logs.logs, texts, parts, packs: packOf(ROOT) }));
  } catch (e) {
    console.error("เก็บข้อมูลผังไฟล์ไม่สำเร็จ", e?.message ?? e);
  }
}

function main() {
  try {
    git("rev-parse", "--is-inside-work-tree");
  } catch {
    write({ ok: false, why: "ไม่มี git ในเครื่องนี้ หรือโฟลเดอร์นี้ไม่ใช่ที่เก็บ git", groups: GROUPS, points: [] });
    return;
  }
  const shallow = git("rev-parse", "--is-shallow-repository").trim() === "true";
  const cache = readCache(),
    delta = deltaWriter(),
    t0 = Date.now();
  const log = git("log", "--first-parent", "--reverse", "--format=%H%x09%cI%x09%s", "HEAD")
    .trim()
    .split("\n")
    .filter(Boolean);
  const points = [],
    hashes = [];
  let lastVer = null;
  for (const row of log) {
    const [h, date, ...rest] = row.split("\t");
    // commit เก่าไม่มีวันเปลี่ยน ผลที่นับไว้แล้วใช้ต่อได้เลย
    const { v, n, f } = (cache.commits[h] ??= countCommit(h, cache.blobs));
    hashes.push(h);
    points.push({
      h: h.slice(0, 7),
      d: thaiTime(Date.parse(date)),
      s: rest.join("\t"),
      v,
      vm: v != null && v !== lastVer && points.length > 0 ? 1 : 0,
      n,
      f: delta.next(f),
    });
    if (v != null) lastVer = v;
  }
  const now = countNow(cache.disk);
  cache.disk = now.disk;
  writeTree(points, hashes, cache);
  try {
    mkdirSync(dirname(CACHE), { recursive: true });
    writeFileSync(CACHE, JSON.stringify({ rules: RULES, tree: TREE_RULES, notes: NOTES_ID, ...cache }));
  } catch {
    /* เก็บผลไม่ได้ รอบหน้าช้าลงเท่านั้น */
  }
  write({
    ok: true,
    generated: new Date().toISOString(),
    shallow,
    groups: GROUPS,
    points,
    now: { d: thaiTime(Date.now()), v: now.v, n: now.n, f: delta.next(now.f) },
    long: Object.entries(now.long).map(([k, list]) => [delta.id(k), list]),
    cls: delta.cls,
  });
  console.log(
    `นับบรรทัดกับไฟล์ ${points.length} commit ใช้เวลา ${((Date.now() - t0) / 1000).toFixed(1)} วินาที ลง ${OUT.slice(ROOT.length + 1)}`,
  );
}

try {
  main();
} catch (e) {
  console.error("นับบรรทัดไม่สำเร็จ", e?.message ?? e);
  try {
    write({ ok: false, why: String(e?.message ?? e).slice(0, 300), groups: GROUPS, points: [] });
  } catch {
    /* */
  }
  if (STRICT) process.exit(1);
}
