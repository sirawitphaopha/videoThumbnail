// ตัวเฝ้าขนาดไฟล์ (แบ่งไฟล์ทั้งโปรเจกต์ BUGS ข้อ 153 ขั้น 13 · docs/PLAN-2026-11-22-แบ่งไฟล์.md)
// พี่กันสั่ง 22 พ.ย. 2569 "ระบบแบ่งไฟลื ต้องรองรับงานในอนาคตได้ และมันจะไม่เพิ่มขึ้นมาอีก ระบบต้องรู้ว่าถ้า code เริ่มโต ต้องแบ่ง"
//
// ใช้:  node scripts/file-size.mjs          ตรวจทั้งโปรเจกต์ บอกไฟล์ที่ใกล้ถึงเวลาแบ่งกับไฟล์ที่ควรแบ่ง (เตือนอย่างเดียว)
//       node scripts/file-size.mjs --hook   ตัวเตือนก่อนรันคำสั่งของ Claude Code (PreToolUse) อ่านคำสั่งจาก stdin ใส่ได้ใน .claude/settings.json ของเครื่อง (.gitignore กันโฟลเดอร์ .claude ไว้ จึงไม่ขึ้น git)
//       node scripts/file-size.mjs --staged  ตัวเตือนก่อน commit ของ git (.githooks/pre-commit) ไฟล์ที่ stage ไว้นับเนื้อตามที่จะเข้า commit ไฟล์ที่ยังไม่อยู่ใน git ไม่นับ
//                                            เตือนเกิน 450 เฉพาะไฟล์ที่แตะใน commit นั้น
//       npm run check:size                  เหมือนแบบแรก
// ตัวเตือนก่อน commit ของ git ตั้งอัตโนมัติตอน npm install (สคริปต์ prepare ตั้ง core.hooksPath เป็น .githooks)
// 🔑 เตือนอย่างเดียวทุกระดับ ไม่กัน commit จบด้วยรหัส 0 เสมอ (พี่กันเคาะ 24 พ.ย. 2569 "ไม่ต้องบังคับขนาดนั้น เพราะยังไงก็เเก้ไปก่อน เดี๋ยวถึงวันนึงที่แก้ไปเยอะ เราก็จะมาสั่งให้เธอเเบ่งไฟล์อีกรอบ"
//    ครอบข้อ 600 ด้วย ยืนยัน 26 พ.ย. 2569 "อันนี้เเหละ ตอบเรื่อง 600 ด้วย") · สิ่งที่เตือนในไฟล์ที่แตะ แคลร์แบ่งเองในงานนั้นเลยตามความหมาย ไม่ต้องถามก่อน (BUGS ข้อ 173 พี่กันสั่ง 30 พ.ย. 2569 "ชอบเเบบี้ ให้เเบ่งอัตโนมัติเลย" แทนคำ 26 พ.ย. 2569 ที่ให้ถามก่อน)
//
// นับ โค้ดหน้าจอ src/**/*.ts tsx css (ไม่นับ src/mockups ที่เป็นมอคอัป) · โค้ด Rust src-tauri/src/**/*.rs ไม่นับเทส
//   ไฟล์ Rust ที่มีเทสต่อท้าย (#[cfg(test)] mod tests) นับเฉพาะส่วนก่อนเทส ถ้าเทสอยู่กลางไฟล์นับทั้งไฟล์ · ไฟล์ tests.rs ไม่นับ
// นับ ตัวตรวจกับสคริปต์ใน scripts/*.mjs js ด้วย เว้น scripts/hooks ที่ต้องเหมือนสำเนาในบ้าน (BUGS ข้อ 936 พี่กันเปลี่ยนใจ 21 ธ.ค. 2569 เดิมเคาะว่าไม่ต้องแบ่ง) · ไม่นับ มอคอัป เอกสาร
// CSS ใช้จำนวนกฎ เกิน 150 ใกล้ถึงเวลาแบ่ง เกิน 200 ควรแบ่ง (BUGS ข้อ 733) · โค้ดใช้บรรทัดตามบรรทัดข้างล่าง
// เกิน 450 บรรทัด เตือนว่าใกล้ถึงเวลาแบ่ง · เกิน 600 บรรทัด เตือนว่าควรแบ่ง พร้อมจุดตัดที่แนะนำ ไม่กัน commit
// ข้อยกเว้นอยู่ scripts/file-size-allow.json ใส่ไฟล์ เพดานใหม่ และเหตุผล · ไฟล์ในรายการโตเกินเพดานก็เตือน
// ก้อนยาว (BUGS ข้อ 155) วัดคอมโพเนนต์ ฟังก์ชัน ตารางระดับบนสุดของไฟล์ ts tsx และฟังก์ชัน Rust ทุกระดับ เกิน 200 บรรทัดเตือนให้แยกเป็นส่วนย่อยตอนแตะ
//   เตือนอย่างเดียว ไม่กัน commit (พี่กันเคาะ 24 พ.ย. 2569 "ไม่ต้องบังคับขนาดนั้น เพราะยังไงก็เเก้ไปก่อน เดี๋ยวถึงวันนึงที่แก้ไปเยอะ เราก็จะมาสั่งให้เธอเเบ่งไฟล์อีกรอบ")
//   ts tsx วัดคำสั่งระดับบนสุดด้วยตัวแยกโค้ด oxc ของ rolldown · ฟังก์ชัน Rust จบที่ } ระดับย่อหน้าเดียวกับบรรทัด fn
//   ตอน --staged วัดก้อนเฉพาะไฟล์ที่ stage · ข้อจำกัดที่รู้ ไฟล์ที่อยู่ใน git แต่ไม่ได้ stage นับจากดิสก์ ไฟล์ .js .mjs ใน src ไม่นับ
//   ไฟล์ที่ไม่ต้องเตือนก้อนยาวใส่ใน "blocks" ของ file-size-allow.json พร้อมเหตุผล (ไฟล์ข้อมูล ไฟล์ที่ยกจากต้นฉบับ)
import { readdirSync, readFileSync, statSync, existsSync } from "fs";
import { join, relative } from "path";
import { execSync } from "child_process";
import { fileURLToPath } from "url";
import { CSS_MAX, CSS_WARN, cssRules } from "./lib/css-rules.mjs";

const ROOT = join(fileURLToPath(import.meta.url), "../..");
const WARN = 450,
  MAX = 600,
  BLOCK = 200;
const arg = (a) => process.argv.some((x) => x.trim() === a); // ตัดช่องว่างท้าย กันไฟล์ hook ที่ได้ CRLF ส่ง "--staged\r"

if (arg("--hook")) {
  // ตัวเตือนของ Claude Code ได้ข้อมูลคำสั่งเป็น JSON ทาง stdin · ตรวจเฉพาะคำสั่งที่มี git commit · เตือนอย่างเดียว ไม่หยุดคำสั่ง commit
  let input = "";
  try {
    input = readFileSync(0, "utf8");
  } catch {
    /* ไม่มี stdin */
  }
  let cmd = "";
  try {
    cmd = JSON.parse(input)?.tool_input?.command ?? "";
  } catch {
    /* ไม่ใช่ JSON */
  }
  if (!/\bgit\b[^\n]*\bcommit\b/.test(cmd)) process.exit(0);
}

const allowPath = join(ROOT, "scripts/file-size-allow.json");
// ตอน commit อ่านรายการยกเว้นตามที่จะเข้า commit (แก้เพดานบนดิสก์โดยไม่ stage แล้วต้องไม่ผ่าน · ผู้ช่วยตรวจทานขั้น 13)
const allowText = () => {
  if (arg("--staged")) {
    try {
      return execSync('git show ":scripts/file-size-allow.json"', {
        cwd: ROOT,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      });
    } catch {
      /* ยังไม่อยู่ใน git อ่านจากดิสก์ */
    }
  }
  return existsSync(allowPath) ? readFileSync(allowPath, "utf8") : "{}";
};
const allowAll = JSON.parse(allowText());
const allow = allowAll.files ?? {};
const blockAllow = allowAll.blocks ?? {};
// ตัวแยกโค้ด oxc ที่มากับ rolldown (ตัวรวมไฟล์ของ vite) ใช้วัดก้อน · TypeScript รุ่น 7 ที่ลงอยู่ไม่มีตัวแยกโค้ดให้เรียกจาก JavaScript
// โคลนใหม่ที่ยังไม่ npm install ไม่มี ข้ามการวัดก้อนของ ts tsx
let parseSync = null;
try {
  ({ parseSync } = await import("rolldown/utils"));
} catch {
  /* ยังไม่มี node_modules */
}
const notes = [];
if (!parseSync) notes.push("ไม่ได้วัดก้อนยาวของไฟล์ ts tsx เพราะยังไม่มี rolldown ใน node_modules (สั่ง npm install)");

const walk = (d) =>
  readdirSync(d).flatMap((n) => {
    const p = join(d, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
// ที่อยู่ไฟล์เทียบด้วย / เสมอ (Windows ได้ \ จาก path.join · ผู้ช่วยตรวจทานขั้น 13.5 เจอว่าเดิมนับมอคอัปกับ tests.rs บน Windows จนตกทุก commit)
const relOf = (p) => relative(ROOT, p).split("\\").join("/");
const STAGED = arg("--staged");
const git = (cmd) => execSync(`git -c core.quotepath=off ${cmd}`, { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 26 });
// ตอน commit นับเนื้อไฟล์ตามที่ stage ไว้ (สิ่งที่จะเข้า commit จริง) และไม่นับไฟล์ที่ยังไม่อยู่ใน git
let staged = new Set(),
  tracked = null;
if (STAGED) {
  try {
    staged = new Set(git("diff --cached --name-only -z --diff-filter=ACMR").split("\0").filter(Boolean));
    tracked = new Set(git("ls-files -z").split("\0").filter(Boolean));
  } catch {
    /* ไม่ใช่ที่เก็บ git นับจากไฟล์ในเครื่อง */
  }
}
const files = [
  ...walk(join(ROOT, "src")).filter(
    (p) => /\.(tsx?|css)$/.test(p) && !/\.test\.tsx?$/.test(p) && !relOf(p).startsWith("src/mockups/"),
  ),
  ...walk(join(ROOT, "src-tauri/src")).filter((p) => {
    const r = relOf(p);
    return r.endsWith(".rs") && !r.endsWith("/tests.rs") && !r.endsWith("_tests.rs");
  }),
  ...walk(join(ROOT, "scripts")).filter((p) => /\.(mjs|js)$/.test(p) && !relOf(p).startsWith("scripts/hooks/")),
].filter((p) => !tracked || tracked.has(relOf(p)) || staged.has(relOf(p)));
/** เนื้อไฟล์ที่นับ · ตอน commit ไฟล์ที่ stage ไว้อ่านจาก index */
const textOf = (p) => {
  const r = relOf(p);
  if (STAGED && staged.has(r)) {
    try {
      return git(`show ":${r}"`);
    } catch {
      notes.push(`อ่าน ${r} ตามที่ stage ไว้ไม่ได้ จึงนับจากไฟล์บนดิสก์แทน`);
    }
  }
  return readFileSync(p, "utf8");
};

/** จำนวนบรรทัดที่นับ · Rust ตัดส่วนเทสเฉพาะเมื่ออยู่ท้ายไฟล์จริง
    (ผู้ช่วยตรวจทานขั้น 13 ของ BUGS ข้อ 155 เจอว่าเดิมตัดที่ #[cfg(test)] mod … { ตัวแรกที่เจอ ส่วนเทสอยู่กลางไฟล์แล้วโค้ดจริงข้างหลังไม่ถูกนับ ไฟล์เกิน 600 หลุดตัวกัน) */
function count(p) {
  const L = textOf(p).replace(/\r\n/g, "\n").split("\n");
  const all = L.length - (L[L.length - 1] === "" ? 1 : 0);
  if (p.endsWith(".rs")) {
    const i = L.findIndex(
      (l, k) => l.startsWith("#[cfg(test)]") && /^(pub(\([^)]*\))?\s+)?mod\s+\w+\s*\{/.test(L[k + 1] ?? ""),
    );
    if (i >= 0) {
      // โมดูลระดับบนสุดปิดด้วย } ที่คอลัมน์แรก · หลังจากนั้นต้องเหลือแค่บรรทัดว่างหรือความเห็น ถึงนับว่าเทสอยู่ท้ายไฟล์
      const j = L.findIndex((l, k) => k > i + 1 && l.replace(/\s*\/\/.*$/, "").trimEnd() === "}");
      if (j >= 0 && L.slice(j + 1).every((l) => !l.trim() || /^\s*\/\//.test(l))) return i;
    }
  }
  return all;
}

/** ขนาดของไฟล์ตามหน่วยของมัน กับเกณฑ์ของหน่วยนั้น */
const sizeOf = (p, lines) =>
  p.endsWith(".css")
    ? { n: cssRules(textOf(p)), unit: "กฎ", warn: CSS_WARN, max: CSS_MAX }
    : { n: lines, unit: "บรรทัด", warn: WARN, max: MAX };

/** จุดตัดที่แนะนำ เส้นแบ่งหัวข้อที่ใกล้กลางไฟล์ที่สุด (/* ---- หรือ // ---- หรือฟังก์ชันระดับบนสุด) */
function cutHint(p, n) {
  const L = textOf(p).replace(/\r\n/g, "\n").split("\n").slice(0, n);
  const marks = L.map((l, i) =>
    (p.endsWith(".css") && l.startsWith("/*")) ||
    /^(\/\*|\/\/)\s?-{4,}/.test(l) ||
    /^(export\s+)?(default\s+)?(async\s+)?(function|class)\s/.test(l) ||
    /^(pub(\(crate\))?\s+)?(async\s+)?fn\s/.test(l)
      ? i
      : -1,
  ).filter((i) => i > 0);
  if (!marks.length) return "";
  const best = marks.reduce((a, b) => (Math.abs(b - n / 2) < Math.abs(a - n / 2) ? b : a));
  return `จุดตัดที่ใกล้กลางไฟล์ บรรทัด ${best + 1}: ${L[best].trim().slice(0, 60)}`;
}

/** ก้อนที่ยาวเกิน BLOCK บรรทัด คืน [{ name, line, len }] · n คือจำนวนบรรทัดที่นับ (Rust ไม่นับส่วนเทสท้ายไฟล์) */
function longBlocks(p, n) {
  if (p.endsWith(".css")) return [];
  const L = textOf(p).replace(/\r\n/g, "\n").split("\n").slice(0, n);
  const out = [];
  if (p.endsWith(".rs")) {
    // pub(crate) pub(super) pub(in path) · บรรทัดปิดที่มีความเห็นต่อท้าย (} // …) นับเป็นบรรทัดปิด (ผู้ช่วยตรวจทานขั้น 13)
    // ข้อจำกัดที่รู้ raw string ที่มีบรรทัด } ชิดระดับเดียวกับ fn ทำให้นับขาด ยังไม่มีในโค้ด
    const FN = /^( *)(?:pub(?:\([^)]*\))? )?(?:const )?(?:async )?(?:unsafe )?(?:extern "[^"]+" )?fn (\w+)/;
    for (let i = 0; i < L.length; i++) {
      const m = L[i].match(FN);
      if (!m || /\}\s*$/.test(L[i]) || /;\s*$/.test(L[i])) continue; // ฟังก์ชันบรรทัดเดียว หรือแค่ประกาศ
      const close = m[1] + "}";
      let j = i + 1;
      while (j < L.length && L[j].replace(/\s*\/\/.*$/, "").trimEnd() !== close) j++;
      if (j < L.length && j - i + 1 > BLOCK) out.push({ name: m[2], line: i + 1, len: j - i + 1 });
    }
    return out;
  }
  // ts tsx วัดคำสั่งระดับบนสุดทุกตัวด้วยตัวแยกโค้ด (คอมโพเนนต์ ฟังก์ชัน ตาราง class interface type enum)
  // เดิมเดาจากบรรทัดที่คอลัมน์แรก นับขาดเมื่อเนื้อเทมเพลตหรือความเห็นชิดซ้าย หรือปิดด้วย "  });" (ผู้ช่วยตรวจทานขั้น 13 ของ BUGS ข้อ 155)
  if (!parseSync) return out;
  const text = L.join("\n");
  const r = parseSync(p, text, { lang: p.endsWith(".tsx") ? "tsx" : "ts" });
  if (r.errors.length) {
    notes.push(
      `แยกโค้ด ${relOf(p)} ไม่ได้ ข้ามการวัดก้อนของไฟล์นี้ (${String(r.errors[0].message ?? r.errors[0]).slice(0, 80)})`,
    );
    return out;
  }
  const starts = [0];
  for (let i = 0; i < text.length; i++) if (text[i] === "\n") starts.push(i + 1);
  const lineOf = (o) => {
    let lo = 0,
      hi = starts.length - 1;
    while (lo < hi) {
      const m = (lo + hi + 1) >> 1;
      if (starts[m] <= o) lo = m;
      else hi = m - 1;
    }
    return lo;
  };
  for (const st of r.program.body) {
    const a = lineOf(st.start),
      b = lineOf(st.end);
    if (b - a + 1 <= BLOCK) continue;
    const d = st.declaration ?? st;
    const name =
      d.id?.name ??
      d.declarations?.[0]?.id?.name ??
      (st.type === "ExportDefaultDeclaration" ? "export default" : st.type);
    out.push({ name, line: a + 1, len: b - a + 1 });
  }
  return out;
}

const hint = (p, n) => {
  const h = cutHint(p, n);
  return h ? " · " + h : "";
};
const warn = [],
  fail = [],
  stale = [],
  blocks = [];
for (const p of files) {
  const rel = relOf(p),
    lines = count(p),
    { n, unit, warn: near, max } = sizeOf(p, lines),
    a = allow[rel];
  if (!blockAllow[rel] && (!STAGED || staged.has(rel)))
    for (const b of longBlocks(p, lines)) blocks.push(`${rel} ${b.name} บรรทัด ${b.line} ยาว ${b.len} บรรทัด`);
  if (a) {
    if (n > a.max) fail.push(`${rel} ${n} ${unit} เกินเพดานในรายการยกเว้น ${a.max} (${a.why})${hint(p, lines)}`);
    else if (n <= max) stale.push(`${rel} เหลือ ${n} ${unit} ไม่เกิน ${max} แล้ว เอาออกจากรายการยกเว้นได้`);
    continue;
  }
  if (n > max) fail.push(`${rel} ${n} ${unit} เกิน ${max}${hint(p, lines)}`);
  else if (n > near) warn.push(`${rel} ${n} ${unit}`);
}
for (const rel of Object.keys(allow))
  if (!files.some((p) => relOf(p) === rel)) stale.push(`${rel} ไม่มีไฟล์นี้แล้ว เอาออกจากรายการยกเว้น`);
for (const rel of Object.keys(blockAllow))
  if (!files.some((p) => relOf(p) === rel)) stale.push(`${rel} ไม่มีไฟล์นี้แล้ว เอาออกจากรายการยกเว้นก้อนยาว`);

// ตอน commit เตือนเฉพาะไฟล์ที่แตะ ให้แบ่งตอนแตะไฟล์นั้นตามกติกา ไม่พิมพ์รายการเดิมซ้ำทุก commit
if (STAGED) warn.splice(0, warn.length, ...warn.filter((x) => staged.has(x.split(" ")[0])));
if (STAGED) blocks.splice(0, blocks.length, ...blocks.filter((x) => staged.has(x.split(" ")[0])));
const out = [];
if (blocks.length)
  out.push(
    `ก้อนยาว (เกิน ${BLOCK} บรรทัด) ${blocks.length} ก้อน แยกเป็นส่วนย่อยตอนแตะ ไม่ต้องถามก่อน ตามแบบโครงใน CLAUDE.md หัวข้อแนวทางวางไฟล์ (เตือนอย่างเดียว ไม่กัน commit)`,
    ...blocks.map((x) => "  " + x),
  );
if (warn.length)
  out.push(
    `ใกล้ถึงเวลาแบ่ง (โค้ดเกิน ${WARN} บรรทัด CSS เกิน ${CSS_WARN} กฎ) ${warn.length} ไฟล์ แบ่งตอนแตะไฟล์นั้น ไม่ต้องถามก่อน`,
    ...warn.map((x) => "  " + x),
  );
if (stale.length) out.push("รายการยกเว้นที่ควรเก็บกวาด", ...stale.map((x) => "  " + x));
if (fail.length)
  out.push(
    `ควรแบ่ง (เกิน ${MAX} บรรทัด) ${fail.length} ไฟล์ · เตือนอย่างเดียว ไม่กัน commit · แบ่งเลย ไม่ต้องถามก่อน แนวทางวางไฟล์อยู่ CLAUDE.md หัวข้อแนวทางวางไฟล์`,
    ...fail.map((x) => "  " + x),
  );
if (notes.length) out.push("หมายเหตุ", ...notes.map((x) => "  " + x));
out.push(`ตรวจ ${files.length} ไฟล์ · ควรแบ่ง ${fail.length} · ใกล้ถึงเวลาแบ่ง ${warn.length} · ก้อนยาว ${blocks.length}`);
console.log(out.join("\n"));
/* เตือนอย่างเดียว จบด้วยรหัส 0 เสมอ ไม่กัน commit (พี่กันเคาะ 24 พ.ย. 2569 ครอบข้อ 600 ยืนยัน 26 พ.ย. 2569) */
process.exit(0);
