#!/usr/bin/env node
// คำสั่งเทสตามระดับ (BUGS ข้อ 852) · เรียกผ่าน just test-file · test-page · test-commit · test-release · test-deep
// ตารางว่าระดับไหนมีอะไร อยู่สกิล rust-guardrails ไฟล์ test-tools.md ข้อ 6 · หน้าไหนใช้ตัวตรวจไหน อยู่ map.json
//   node scripts/test/level.mjs file [--since=<commit>]   ใส่ --since รวมไฟล์ที่ commit หลังจาก commit นั้นแตะด้วย
//     --only=<ไฟล์รายชื่อ> เฉพาะไฟล์ในรายชื่อ ใช้ตอนหลายแชทแก้พร้อมกัน ใช้กับเทสไฟล์เท่านั้น
//   node scripts/test/level.mjs page [หน้า…]           ไม่ใส่หน้า เลือกจากไฟล์ที่แก้
//   node scripts/test/level.mjs release [--no-install]  เทสโค้ดผ่านแล้วสร้างและเทสตัวติดตั้งต่อ เว้นแต่พี่กันบอกว่าไม่ต้องสร้าง (BUGS ข้อ 1512.1)
//   node scripts/test/level.mjs commit | release        ย้อนตั้งแต่รันเทสคอมมิตครั้งล่าสุดเอง ไม่ต้องใส่ --since
// ระดับใหญ่กว่ารันทุกอย่างของระดับที่เล็กกว่าด้วย · ตัวตรวจหน้าจอทั้งชุดอยู่เทสลึกที่เดียว (BUGS ข้อ 929 929.1)
//   node scripts/test/level.mjs deep [pages install code libs map mutants | failed]
//   เติม --plan บอกว่าจะรันอะไรและใช้เวลาเท่าไหร่ ยังไม่รัน
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { basename, dirname, join } from "node:path";
import { ROOT, editedFiles, git, lastCommitTest } from "../lib/edited-files.mjs";
import { takeTurn } from "../lib/heavy-turn.mjs";
import { begin, finish, staleInstaller } from "../lib/tested-state.mjs";
import { OUT, backup, openApp, processOpen, resetSettings, settle } from "./app.mjs";
import { MAP, checksOf, everyCheck, pick } from "./pick.mjs";
import { estimate, kindOfCheck, readTimes, runChecks, saveTime, threeLines } from "./run.mjs";
import { rustFilters } from "./rust-filter.mjs";
import { look } from "./sheets.mjs";
import { withVite } from "./vite.mjs";

const [level, ...rest] = process.argv.slice(2);
// --since=<commit> เทสไฟล์ที่แตะตั้งแต่ commit นั้น ส่งต่อให้ทุกขั้นผ่าน EDIT_BASE (lib/edited-files.mjs · BUGS ข้อ 970)
// เทสคอมมิตขึ้นไป ย้อนทุกไฟล์ที่เปลี่ยนตั้งแต่รันเทสคอมมิตครั้งล่าสุดให้เอง มีกี่ commit คั่นก็รวมหมด (BUGS ข้อ 1502)
const BACK = ["commit", "release", "deep"].includes(level),
  since = rest.find((a) => a.startsWith("--since="))?.slice(8) ?? (BACK ? lastCommitTest() : null);
if (since) process.env.EDIT_BASE = since;
// --only=<ไฟล์รายชื่อ> เทสไฟล์เฉพาะที่อยู่ในรายชื่อ ส่งต่อทุกขั้นผ่าน EDIT_ONLY (BUGS ข้อ 1048)
const only = rest.find((a) => a.startsWith("--only="))?.slice(7);
if (only) process.env.EDIT_ONLY = only;
const plan = rest.includes("--plan"),
  noInstall = rest.includes("--no-install"),
  want = rest.filter((a) => !a.startsWith("--"));
const started = Date.now();
const dir = join(
  OUT,
  `${new Date(started - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16).replace("T", "-").replace(":", "")}-${level}`,
);
const steps = [];
const node = (...a) => [process.execPath, ...a];
const just = (...a) => [process.env.JUST ?? "just", ...a];
const npx = (pkg, ...a) => node(join(ROOT, "node_modules", pkg), ...a);

function note(name, ok, why = "") {
  steps.push({ name, ok, why });
  console.log(`${ok ? "✅" : "❌"} ${name}${why ? ` · ${why}` : ""}`);
}

/** รันคำสั่งหนึ่งตัว ตกแล้วจดไว้ ไม่หยุด จะได้เห็นผลครบในรอบเดียว */
function step(name, [cmd, ...args], { okCodes = [0], env = {} } = {}) {
  if (plan) return console.log(`จะรัน ${name}`);
  console.log(`\n── ${name}`);
  const t0 = Date.now();
  const r = spawnSync(cmd, args, { cwd: ROOT, stdio: "inherit", windowsHide: true, env: { ...process.env, ...env } });
  const seconds = (Date.now() - t0) / 1000,
    ok = okCodes.includes(r.status);
  if (ok) saveTime(`ขั้น ${name}`, seconds);
  note(name, ok, `${Math.round(seconds)} วินาที${ok ? "" : ` รหัส ${r.status ?? r.error?.message}`}`);
  return ok;
}

const needClosed = () => {
  // คอมไพล์ในโฟลเดอร์แยก ไม่เขียนทับไฟล์ของโปรแกรมที่เปิดอยู่ (commit-copy.mjs · BUGS ข้อ 1127)
  if (plan || process.env.CARGO_TARGET_DIR || !processOpen()) return;
  console.log("🛑 ปิดโปรแกรม Medikammer ก่อน เทส Rust เขียนทับไฟล์ที่โปรแกรมเปิดอยู่ไม่ได้");
  process.exit(3);
};

/** จัดบรรทัดให้เลยก่อนเทส ไม่ใช่แค่ฟ้อง (BUGS ข้อ 1199) */
const tidySteps = () => {
  // ในสำเนาของ commit-copy.mjs ตรวจอย่างเดียว จัดในสำเนาแล้วไม่กลับมาที่ตัวจริง
  const fix = basename(ROOT) === "commit-copy" ? "" : "-fix";
  step("rustfmt ไฟล์ที่แก้", just(`fmt-edit${fix}`));
  step("Prettier ไฟล์หน้าจอกับสคริปต์ที่แก้", just(`fmt-ui${fix}`));
};

/** ตรวจอย่างเดียว ไม่แตะโค้ด */
const checkSteps = () => {
  step("guard", node("scripts/check-rust-guard.mjs"));
  step("contract", node("scripts/check-contract.mjs"));
  step("clippy ต้องเป็น 0", node("scripts/check-clippy.mjs"));
  step("cargo test ทั้งชุด", just("test"));
  step("oxlint ไฟล์ที่แก้", just("lint-ui"));
  step("ตัวนับโค้ดหน้าจอ", just("debt-ui"));
  step("tsc ชนิดข้อมูล", npx("typescript/bin/tsc", "--noEmit", "-p", "."));
  step("Vitest ทั้งชุด", npx("vitest/vitest.mjs", "run", "--reporter=dot"));
};

/** ครอบทุกอย่างในเทสไฟล์ สั่งเทสคอมมิตอย่างเดียวพอ */
const commitSteps = () => {
  tidySteps();
  checkSteps();
};

/** ที่เทสรุ่นเพิ่มจากเทสคอมมิต */
const auditSteps = () => {
  step("cargo audit", just("audit"));
  // Node รุ่นใหม่ไม่ยอมเปิดไฟล์ .cmd ตรง ๆ ต้องผ่าน cmd.exe (BUGS ข้อ 1511 · เดิมขั้นนี้ไม่เคยได้เช็กจริง)
  step("npm audit", process.platform === "win32" ? ["cmd.exe", "/c", "npm", "audit"] : ["npm", "audit"]);
};

/** ติดตั้งลงโฟลเดอร์ทดสอบแบบเงียบ เปิด แล้วถอน ไม่แตะตัวที่พี่กันใช้ */
const checkInstall = () =>
  step(
    "check-install ติดตั้งจริง เปิด แล้วถอน",
    node("scripts/heavy-guard.mjs", "--", process.execPath, "scripts/check-install.mjs"),
  );

/** ท้ายเทสรุ่น ได้ไฟล์ติดตั้งที่ลองลงเครื่องจริงแล้ว · สร้างไม่ผ่านไม่มีอะไรให้เทส */
const installerSteps = () => {
  const make = ". ./dev.ps1 | Out-Null; node scripts/third-party.mjs; npm run tauri build; exit $LASTEXITCODE";
  const shell = ["powershell.exe", "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", make];
  if (step("สร้างตัวติดตั้ง", node("scripts/heavy-guard.mjs", "--", ...shell)) || plan) checkInstall();
};

/** รันตัวตรวจหน้าจอ เปิดโปรแกรมให้เอง สำรองข้อมูลจริงก่อน และคืนตอนจบ */
async function pages(names, title, { built = false } = {}) {
  const est = estimate(names);
  const kinds = names.reduce((o, n) => ({ ...o, [kindOfCheck(n)]: (o[kindOfCheck(n)] ?? 0) + 1 }), {});
  console.log(
    `\n── ${title} ${names.length} ไฟล์ (โปรแกรมจริง ${kinds.live ?? 0} หน้าจำลอง ${kinds.sim ?? 0} อ่านโค้ด ${kinds.read ?? 0}) คาดว่า ${est.minutes} นาที${est.unknown ? ` ยังไม่เคยจับเวลา ${est.unknown} ไฟล์` : ""}`,
  );
  if (plan || !names.length) return console.log(names.join(" "));
  const t0 = Date.now(),
    dirty = git("diff", "--name-only", "--", "docs");
  let app = null,
    results = [];
  try {
    if (kinds.live) {
      app = await openApp({ built });
      await backup();
    }
    results = await withVite(() => runChecks(names, dir), !!kinds.sim);
  } catch (e) {
    note(title, false, e.message);
  }
  if (app) {
    await resetSettings({ test: false }).catch((e) => note("คืนค่าตั้งจริง", false, e.message));
    await app.close();
    settle(app.mine, note);
  }
  console.log(`\n${threeLines(results, names)}`);
  const bad = results.filter((r) => !r.ok).map((r) => r.name);
  if (results.length)
    note(title, !bad.length && results.length === names.length, bad.length ? `ตก ${bad.join(" ")}` : "");
  look(newShots(join(ROOT, "docs"), t0), dirty, join(dir, "แผ่นภาพ"), note);
}

function newShots(root, since) {
  return readdirSync(root, { recursive: true })
    .filter((f) => /\.(png|jpe?g)$/i.test(f))
    .map((f) => join(root, f))
    .filter((f) => statSync(f).mtimeMs > since);
}

function choose(files) {
  const { areas, shared, checks } = pick(files);
  for (const [id, why] of areas)
    console.log(
      `หน้า ${MAP.areas.find((a) => a.id === id).name} เพราะแก้ ${why.slice(0, 3).join(" ")}${why.length > 3 ? ` และอีก ${why.length - 3} ไฟล์` : ""}`,
    );
  if (shared.length)
    console.log(
      `ชิ้นกลางหรือไฟล์ที่ไม่ผูกกับหน้าไหน ${shared.slice(0, 3).join(" ")}${shared.length > 3 ? ` และอีก ${shared.length - 3} ไฟล์` : ""} รันชุดกลาง ${MAP.shared.checks.join(" ")}`,
    );
  return checks;
}

const UI = ["src/*.ts", "src/*.tsx", "src/*.css", "src/*.json"],
  SCRIPTS = ["scripts/*.mjs"],
  RUST = ["src-tauri/*.rs", "src-tauri/Cargo.toml"];
const levels = {
  file() {
    const ui = editedFiles(UI),
      scripts = editedFiles(SCRIPTS),
      rust = editedFiles(RUST);
    if (!ui.length && !scripts.length && !rust.length) return console.log("ไม่มีไฟล์โค้ดที่แก้ เพิ่ม หรือแบ่ง");
    console.log(`แตะหน้าจอ ${ui.length} สคริปต์ ${scripts.length} Rust ${rust.length} ไฟล์`);
    if (ui.length) step("just ui ไฟล์หน้าจอที่แตะ", just("ui"));
    else if (scripts.length) step("oxlint สคริปต์ที่แตะ", just("lint-ui"));
    if (!rust.length) return;
    step("rustfmt ไฟล์ที่แตะ", just("fmt-edit-fix"));
    step("guard", node("scripts/check-rust-guard.mjs"));
    if (!ui.length) step("contract", node("scripts/check-contract.mjs"));
    step("clippy ต้องเป็น 0", node("scripts/check-clippy.mjs"));
    if (plan) return console.log(`จะรัน cargo test ของ ${rust.length} ไฟล์`);
    const f = rustFilters(rust);
    for (const x of f.none) console.log(`ไม่มีเทส Rust ของ ${x}`);
    if (f.error) note("cargo test ไฟล์ที่แตะ", false, f.error);
    else if (f.filters.length) step(`cargo test ${f.count} ข้อ ของไฟล์ที่แตะ`, f.command);
  },
  async page() {
    const bad = want.filter((w) => !MAP.areas.some((a) => a.id === w || a.name === w));
    if (bad.length) {
      console.log(`❌ ไม่มีหน้า ${bad.join(" ")} มี ${MAP.areas.map((a) => `${a.id} (${a.name})`).join(" ")}`);
      process.exit(2);
    }
    const ids = MAP.areas.filter((a) => want.includes(a.id) || want.includes(a.name)).map((a) => a.id);
    const names = want.length ? checksOf(ids) : choose(editedFiles(["src", "src-tauri/src", "src-tauri/crates"]));
    if (!names.length) return console.log("ไม่มีหน้าที่แก้");
    await pages(names, "เทสหน้าจอ");
  },
  commit() {
    needClosed();
    commitSteps();
  },
  release() {
    needClosed();
    // จำหน้าตาโค้ดหลังจัดบรรทัด · เดิมจำก่อน ลืมจัดไฟล์เดียวก็ฟ้องว่าโค้ดเปลี่ยน เสียทั้งรอบ (BUGS ข้อ 1535)
    tidySteps();
    const stamp = plan ? null : begin(ROOT);
    checkSteps();
    auditSteps();
    if (!plan) {
      const ok = steps.every((s) => s.ok),
        moved = finish(ROOT, stamp, ok);
      if (moved.length) note("โค้ดไม่เปลี่ยนระหว่างเทส", false, moved.slice(0, 5).join(" "));
      if (!ok || moved.length) return console.log("ยังไม่สร้างตัวติดตั้ง แก้ขั้นที่ตกก่อน");
    }
    if (noInstall) return console.log("ไม่สร้างตัวติดตั้งตามที่สั่ง");
    installerSteps();
  },
  async deep() {
    if (want.includes("failed")) return pages(lastFailed(), "ไฟล์ที่ตกรอบก่อน");
    const unknown = want.filter((w) => !(w in deep));
    if (unknown.length) {
      console.log(`❌ ไม่มี ${unknown.join(" ")} มี ${Object.keys(deep).join(" ")} failed`);
      process.exit(2);
    }
    if (!want.length) {
      needClosed();
      commitSteps();
      auditSteps();
    }
    for (const k of want.length ? Object.keys(deep).filter((x) => want.includes(x)) : Object.keys(deep))
      await deep[k]();
  },
};

const deep = {
  async pages() {
    await pages(everyCheck(), "ตัวตรวจทุกหน้า");
    needClosed();
    await pages(MAP.built.checks, MAP.built.name, { built: true });
  },
  install() {
    // เทสลึกไม่สร้างตัวติดตั้งเอง ไฟล์ที่มีอยู่ไม่ตรงกับโค้ด ให้ตก ไม่ลองของเก่าแล้วบอกว่าผ่าน
    const why = plan ? "" : staleInstaller(ROOT);
    if (why) note("check-install ติดตั้งจริง เปิด แล้วถอน", false, `${why} สั่งเทสตัวติดตั้งให้สร้างใหม่ก่อน`);
    else checkInstall();
  },
  code() {
    step("oxlint ทั้งโปรเจกต์", just("lint-ui-all"));
    step("knip โค้ดหน้าจอที่ไม่มีใครเรียก", just("dead-ui"));
    step("jscpd โค้ดซ้ำ", just("dup"));
    step("typos คำสะกดผิด", just("typos"));
  },
  libs: () => step("ห้องสมุด ช่องโหว่ เลขรุ่น สัญญา ตัวที่ไม่ได้ใช้", just("deps")),
  map() {
    needClosed();
    step("cargo llvm-cov แผนที่เทส", just("cov"));
    // ไฟล์ชั่วคราวของแผนที่ 7 GB กว่า ผลที่เป็นหน้าเว็บอยู่ target/llvm-cov คนละโฟลเดอร์ (BUGS ข้อ 846)
    if (!plan) rmSync(join(ROOT, "src-tauri/target/llvm-cov-target"), { recursive: true, force: true });
  },
  mutants() {
    if (plan) return console.log("จะรัน แกล้งโค้ดผิด ทุกไฟล์ใน mutants.json ที่ยังไม่ได้ทำ");
    needClosed();
    const file = join(OUT, "แกล้งโค้ดผิด.json"),
      done = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
    for (const p of JSON.parse(readFileSync(join(ROOT, "scripts/mutants.json"), "utf8"))) {
      const key = mutantKey(p);
      if (done[p.id] === key) {
        console.log(`ข้าม ${p.id} ทำครบแล้ว โค้ดกับเทสไม่เปลี่ยน`);
        continue;
      }
      // รหัส 2 มีข้อที่เทสจับไม่ได้ รหัส 3 มีข้อที่เกินเวลา ทั้งคู่แปลว่ารันจบแล้ว
      if (step(`แกล้งโค้ดผิด ${p.id}`, node("scripts/mutants.mjs", p.id), { okCodes: [0, 2, 3] })) {
        mkdirSync(OUT, { recursive: true });
        writeFileSync(file, JSON.stringify({ ...done, [p.id]: key }, null, 1));
        done[p.id] = key;
      }
    }
  },
};

/** โค้ดของจุดนั้นกับเทสในโฟลเดอร์เดียวกัน เปลี่ยนเมื่อไหร่ต้องแกล้งใหม่ */
function mutantKey(p) {
  const f = join(ROOT, "src-tauri", p.file),
    d = dirname(f);
  const all = [
    f,
    ...readdirSync(d)
      .filter((n) => /tests?\.rs$/.test(n))
      .sort()
      .map((n) => join(d, n)),
  ];
  return createHash("sha256")
    .update(all.map((x) => readFileSync(x, "utf8")).join("\0"))
    .digest("hex");
}

/** ไฟล์ที่ตกหรือยังไม่ได้รันในรอบล่าสุดที่มีตัวตรวจหน้าจอ */
function lastFailed() {
  const last = readdirSync(OUT)
    .filter((d) => existsSync(join(OUT, d, "สรุป.json")))
    .sort()
    .pop();
  if (!last) return [];
  const s = JSON.parse(readFileSync(join(OUT, last, "สรุป.json"), "utf8"));
  return [...s.results.filter((r) => !r.ok).map((r) => r.name), ...s.left];
}

if (!(level in levels)) {
  console.log("ใช้: just test-file · test-page · test-commit · test-release · test-deep");
  process.exit(2);
}
// ถือคิวงานหนักตลอดทั้งชุด งานคอมไพล์อื่นรอจนเทสจบ เทสก่อน commit ขึ้นไปได้คิวก่อน (BUGS ข้อ 1158)
if (!plan) await takeTurn(`เทส ${level}`, { first: level !== "file" });
if (BACK && since) {
  const between = git("rev-list", "--count", `${since}..HEAD`)[0];
  console.log(`ย้อนเทสตั้งแต่ครั้งล่าสุด ${since} · ${between} commit กับงานที่ยังไม่ commit · ${editedFiles(["."]).length} ไฟล์`);
}
const usual = readTimes()[`ระดับ ${level}`]?.seconds;
if (usual && !want.length) console.log(`รอบก่อนระดับนี้ใช้ ${Math.ceil(usual / 60)} นาที`);
await levels[level]();
const bad = steps.filter((s) => !s.ok);
if (steps.length) {
  const seconds = (Date.now() - started) / 1000;
  if (!want.length && !bad.length && !noInstall) saveTime(`ระดับ ${level}`, seconds);
  console.log(
    `\n${bad.length ? `❌ ตก ${bad.length} จาก ${steps.length} ขั้น\n${bad.map((s) => `   ${s.name} · ${s.why}`).join("\n")}` : `✅ ผ่านครบ ${steps.length} ขั้น`} · ${Math.ceil(seconds / 60)} นาที`,
  );
}
process.exit(bad.length ? 1 : 0);
