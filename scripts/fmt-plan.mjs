// คำนวณว่าถ้าจัดรูปแบบไฟล์ที่ยังไม่ได้จัดทั้งหมด จะยาวขึ้นเท่าไหร่ และเกินเกณฑ์แบ่งไฟล์กี่ไฟล์ แยกตามโฟลเดอร์ (BUGS ข้อ 975)
// อ่านอย่างเดียว จัดลงหน่วยความจำ ไม่เขียนไฟล์ไหน · Rust ส่งเนื้อไฟล์ผ่าน stdin ให้ rustfmt จึงไม่ไล่ไปไฟล์ลูก แบบเดียวกับ fmt-status.mjs
// node scripts/fmt-plan.mjs [--json <ไฟล์ผล>]
import { execFile } from "node:child_process";
import { cpus } from "node:os";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import * as prettier from "prettier";
import { allFiles, ROOT, UI_FILES } from "./lib/edited-files.mjs";

const RUSTFMT = existsSync("D:/dev/cargo/bin/rustfmt.exe") ? "D:/dev/cargo/bin/rustfmt.exe" : "rustfmt";
const lines = (s) => s.split("\n").length - (s.endsWith("\n") ? 1 : 0);
const rust = (src) =>
  new Promise((ok) => {
    const p = execFile(
      RUSTFMT,
      ["--edition", "2024", "--emit", "stdout"],
      { maxBuffer: 1e9, encoding: "utf8", cwd: join(ROOT, "src-tauri"), windowsHide: true },
      (e, out) => ok(e ? null : out),
    );
    p.stdin.on("error", () => {});
    p.stdin.end(src);
  });
const ui = async (src, path) => {
  try {
    return await prettier.format(src, { ...(await prettier.resolveConfig(path)), filepath: path });
  } catch {
    return null;
  }
};
// ไฟล์เทสไม่นับเกณฑ์แบ่งไฟล์ (สกิล file-split ข้อ 1) · CSS นับกฎ ไม่นับบรรทัด จัดแล้วจำนวนกฎเท่าเดิม
const isTest = (f) => /(_tests\.rs|[\\/]tests\.rs|\.test\.|\.spec\.)/.test(f);
const allow = existsSync(join(ROOT, "scripts/file-size-allow.json"))
  ? Object.keys(JSON.parse(readFileSync(join(ROOT, "scripts/file-size-allow.json"), "utf8")).files ?? {})
  : [];

async function scan(name, globs, fmt) {
  const files = allFiles(globs);
  const rows = [];
  let next = 0;
  const worker = async () => {
    while (next < files.length) {
      const f = files[next++];
      const path = join(ROOT, f);
      const src = readFileSync(path, "utf8").replace(/\r\n/g, "\n");
      const out = await fmt(src, path);
      rows.push({ f, before: lines(src), after: out === null ? null : lines(out), done: out === src });
    }
  };
  await Promise.all(Array.from({ length: Math.max(2, cpus().length - 2) }, worker));
  return { name, rows };
}

const sides = [await scan("Rust", ["src-tauri/src/*.rs"], (s) => rust(s)), await scan("หน้าจอ", UI_FILES, ui)];
const group = (f) => {
  const d = dirname(f).replace(/\\/g, "/");
  const p = d.split("/");
  // src-tauri/src/app/javmeta → app/javmeta · src/pages/shelf → pages/shelf
  return (f.startsWith("src-tauri/src/") ? p.slice(2, 4) : p.slice(1, 3)).join("/") || ".";
};
const out = [];
for (const { name, rows } of sides) {
  const todo = rows.filter((r) => !r.done);
  const fail = todo.filter((r) => r.after === null);
  const ok = todo.filter((r) => r.after !== null);
  const sized = ok.filter((r) => !isTest(r.f) && !r.f.endsWith(".css") && !allow.includes(r.f));
  const g = new Map();
  for (const r of ok) {
    const k = group(r.f);
    const x = g.get(k) ?? { files: 0, before: 0, after: 0, over450: [], over600: [] };
    x.files++;
    x.before += r.before;
    x.after += r.after;
    if (sized.includes(r)) {
      if (r.after > 600) x.over600.push(`${r.f} ${r.before}→${r.after}`);
      else if (r.after > 450) x.over450.push(`${r.f} ${r.before}→${r.after}`);
    }
    g.set(k, x);
  }
  out.push({
    name,
    total: rows.length,
    done: rows.length - todo.length,
    todo: todo.length,
    fail: fail.map((r) => r.f),
    before: ok.reduce((a, r) => a + r.before, 0),
    after: ok.reduce((a, r) => a + r.after, 0),
    over450: sized.filter((r) => r.after > 450 && r.after <= 600).length,
    over600: sized.filter((r) => r.after > 600).length,
    alreadyOver: sized.filter((r) => r.before > 450).length,
    groups: [...g.entries()].sort((a, b) => b[1].files - a[1].files),
  });
}
const j = process.argv.indexOf("--json");
if (j > 0) writeFileSync(process.argv[j + 1], JSON.stringify(out, null, 1));
for (const s of out) {
  console.log(
    `${s.name} จัดแล้ว ${s.done} เหลือ ${s.todo} จาก ${s.total} ไฟล์ · จัดไม่ได้ ${s.fail.length} · บรรทัด ${s.before} → ${s.after} · เกิน 450 ${s.over450} เกิน 600 ${s.over600} (ก่อนจัดเกิน 450 อยู่แล้ว ${s.alreadyOver})`,
  );
  for (const [k, x] of s.groups)
    console.log(
      `  ${k} ${x.files} ไฟล์ ${x.before}→${x.after} · เกิน 450 ${x.over450.length} เกิน 600 ${x.over600.length}`,
    );
}
