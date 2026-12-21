// ตัวตรวจของตัวเปิดปิดโปรแกรมและตัวสำรองข้อมูลจริงตอนรันเทส scripts/test/app.mjs (BUGS ข้อ 852.1)
// รัน node scripts/check-test-app.mjs · ใช้โฟลเดอร์ชั่วคราวกับโปรแกรมจำลอง ไม่เปิดโปรแกรม ไม่แตะข้อมูลจริง
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "check-app-")),
  data = join(dir, "data");
process.env.TEST_OUT = join(dir, "out");
process.env.TEST_DATA = data;
const { backup, dataChanged, openApp, restore, settle } = await import("./test/app.mjs");
const { look } = await import("./test/sheets.mjs");

const results = [];
const check = (name, pass, detail = "") => {
  results.push(!!pass);
  console.log(`${pass ? "✅" : "❌"} ${name}${pass ? "" : ` · ${detail}`}`);
};
const fails = async (fn) => {
  try {
    await fn();
    return "";
  } catch (e) {
    return e.message;
  }
};
/** เครื่องจำลอง · ต่อเข้าโปรแกรมได้หลังรอครบจำนวนวินาที */
const machine = ({ upAfter = Infinity, dev = false, open = false, startUp = 3 } = {}) => {
  const m = { t: 0, started: 0, killed: 0, open, up: upAfter };
  m.sys = {
    reachable: async () => m.t >= m.up,
    devRunning: async () => dev,
    processOpen: () => m.open,
    sleep: async (ms) => void (m.t += ms / 1000),
    start: () => ((m.started++, (m.open = true), (m.up = m.t + startUp)), { pid: 1, exitCode: null }),
    kill: () => (m.killed++, (m.open = false)),
  };
  return m;
};
const open = (m, o = {}) => openApp({ sys: m.sys, log: () => {}, ...o });

try {
  let m = machine({ upAfter: 120, dev: true });
  let app = await open(m);
  check(
    "โปรแกรมกำลังสร้างใหม่ในแท็บอื่น รอแล้วใช้ตัวนั้น ไม่เปิดซ้อน",
    m.started === 0 && !app.mine && m.t >= 120,
    JSON.stringify(m),
  );
  await app.close();
  check("ไม่ปิดโปรแกรมที่ตัวเองไม่ได้เปิด", m.killed === 0);
  m = machine({ upAfter: 0, open: true });
  app = await open(m);
  check("โปรแกรมเปิดอยู่แล้ว ใช้ตัวนั้น", m.started === 0 && !app.mine);
  m = machine();
  app = await open(m);
  await app.close();
  check("ไม่มีใครเปิด เปิดเองแล้วปิดเอง", m.started === 1 && app.mine && m.killed === 1 && !m.open);
  m = machine({ open: true });
  const why = await fails(() => open(m));
  check("โปรแกรมเปิดอยู่แต่ต่อไม่ได้ ไม่เปิดซ้อน", m.started === 0 && why.includes("เปิดอยู่"), why);
  m = machine({ open: true, dev: true, upAfter: 0 });
  check(
    "จะเทสตัวที่สร้างจริง แต่มีตัวอื่นเปิดอยู่ ไม่ยอมเริ่ม",
    (await fails(() => open(m, { built: true }))).includes("เปิดอยู่") && m.started === 0,
  );

  mkdirSync(data, { recursive: true });
  const real = { folders: ["หนังจริง"], tone: "ชมพู" };
  const put = (o) => writeFileSync(join(data, "settings.json"), JSON.stringify(o));
  const now = () => JSON.parse(readFileSync(join(data, "settings.json"), "utf8"));
  put(real);
  check(
    "เห็นข้อมูลคนละชุดกับที่โปรแกรมใช้ ไม่ยอมเริ่ม",
    (await fails(() => backup(async () => ({ settings: { folders: ["อื่น"] } })))).includes("Terminal"),
  );
  const live = async () => ({ settings: now() });
  await backup(live);
  put({ ...real, folders: ["หนังจริง", "หนังทดสอบ"] });
  check("บอกได้ว่าข้อมูลจริงเปลี่ยน", dataChanged().length === 1);
  check("รอบก่อนยังไม่คืน ไม่สำรองทับของดี", (await fails(() => backup(live))).includes("ยังไม่ได้คืน"));
  check(
    "โปรแกรมเปิดอยู่ ไม่คืน",
    (await fails(() => restore(() => true))).includes("ยังเปิดอยู่") && now().folders.length === 2,
  );
  restore(() => false);
  check("คืนแล้วตรงกับก่อนเทส", JSON.stringify(now()) === JSON.stringify(real) && dataChanged().length === 0);
  check("คืนครบแล้ว รอบถัดไปเริ่มได้", (await fails(() => backup(live))) === "");

  // จบเทสแล้วคืนข้อมูลไม่ได้ ต้องขึ้นว่าตก ไม่ล้มและไม่ผ่านเงียบ
  const said = [],
    say = (name, ok, text) => said.push({ name, ok, text }),
    quiet = { log: () => {} };
  put({ ...real, tone: "ฟ้า" });
  const broke = await fails(() => settle(true, say, { ...quiet, open: () => true }));
  check(
    "ปิดโปรแกรมไม่หมดจนคืนไม่ได้ ขึ้นว่าตกพร้อมวิธีคืน ไม่ล้มกลางทาง",
    !broke && said.length === 1 && !said[0].ok && said[0].text.includes("app.mjs restore"),
    broke || JSON.stringify(said),
  );
  said.length = 0;
  settle(false, say, quiet);
  check("โปรแกรมเปิดอยู่ก่อนเทส ข้อมูลยังต่าง ขึ้นว่าตก", said.length === 1 && !said[0].ok && now().tone === "ฟ้า");
  said.length = 0;
  settle(true, say, { ...quiet, open: () => false });
  check("คืนได้ ไม่ขึ้นว่าตก และข้อมูลกลับเหมือนเดิม", !said.length && now().tone === "ชมพู");

  // ภาพที่ตัวตรวจถ่ายทับ ต้องไม่ค้างรอขึ้น git
  const repo = join(dir, "repo"),
    at = (f) => join(repo, f);
  const g = (...a) =>
    execFileSync("git", ["-c", "core.quotepath=false", "-C", repo, ...a], {
      encoding: "utf8",
      windowsHide: true,
      stdio: ["ignore", "pipe", "ignore"],
    })
      .split("\n")
      .filter(Boolean);
  mkdirSync(at("docs/ภาพ"), { recursive: true });
  for (const f of ["docs/ภาพ/ก.png", "docs/ภาพ/ข.png", "docs/a.md"]) writeFileSync(at(f), "เดิม");
  g("init", "-q");
  g("add", "docs");
  g("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "x");
  writeFileSync(at("docs/ภาพ/ข.png"), "แก้ค้างก่อนเทส");
  const dirty = g("diff", "--name-only", "--", "docs");
  writeFileSync(at("docs/ภาพ/ก.png"), "ภาพใหม่");
  writeFileSync(at("docs/a.md"), "เอกสารที่แก้ระหว่างนั้น");
  const read = (f) => readFileSync(at(f), "utf8");
  look([at("docs/ภาพ/ก.png")], dirty, join(dir, "แผ่น"), say, { ...quiet, run: g, merge: () => ["แผ่น"] });
  check("ภาพที่ตัวตรวจถ่ายทับ คืนของเดิมใน git", read("docs/ภาพ/ก.png") === "เดิม" && !said.length);
  check(
    "ภาพที่แก้ค้างก่อนเทสกับเอกสาร ไม่ถูกแตะ",
    read("docs/ภาพ/ข.png") === "แก้ค้างก่อนเทส" && read("docs/a.md") === "เอกสารที่แก้ระหว่างนั้น",
  );
  writeFileSync(at("docs/ภาพ/ก.png"), "ภาพใหม่");
  writeFileSync(at("docs/ภาพ/ค.png"), "ไฟล์ใหม่");
  look([at("docs/ภาพ/ก.png"), at("docs/ภาพ/ค.png")], dirty, join(dir, "แผ่น"), say, {
    ...quiet,
    run: g,
    merge: () => {
      throw new Error("รวมไม่ได้");
    },
  });
  check(
    "รวมภาพไม่สำเร็จ ยังคืนของเดิมและขึ้นว่าตก",
    read("docs/ภาพ/ก.png") === "เดิม" && said.some((x) => x.name.includes("รวมภาพ") && !x.ok),
  );
  check(
    "ภาพชื่อใหม่ที่ git ยังไม่รู้จัก เตือนให้ดูก่อน ไม่ลบเอง",
    existsSync(at("docs/ภาพ/ค.png")) && said.some((x) => x.text.includes("ค.png")),
  );
} finally {
  if (existsSync(dir)) rmSync(dir, { recursive: true, force: true });
}
const ok = results.filter(Boolean).length;
console.log(`\nผ่าน ${ok} จาก ${results.length} ข้อ`);
process.exit(ok === results.length ? 0 : 1);
