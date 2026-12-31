// ตัวตรวจตัวบังคับเรื่องคำด่า scripts/hooks/scold-guard.mjs (BUGS ข้อ 821) · ไฟล์ในบ้านกับในโปรเจกต์ต้องตรงกันทุกตัวอักษร
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
const HOOK = join(process.cwd(), "scripts/hooks/scold-guard.mjs"),
  HOME = join(homedir(), ".claude/hooks/scold-guard.mjs");
const dir = mkdtempSync(join(tmpdir(), "scold-")),
  log = join(dir, ".claude/skills/working-with-gun/SCOLDING-LOG.md"),
  tr = join(dir, "t.jsonl");
let pass = 0,
  fail = 0;
const check = (n, ok, got = "") => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "✅" : "❌"} ${n}${ok ? "" : `  ${got}`}`);
};
mkdirSync(join(dir, ".claude/skills/working-with-gun"), { recursive: true });
mkdirSync(join(dir, "home"), { recursive: true });
const run = (mode, input) =>
  spawnSync(process.execPath, [HOOK, mode], {
    input: JSON.stringify({ session_id: "s", cwd: dir, transcript_path: tr, ...input }),
    encoding: "utf8",
    env: {
      ...process.env,
      USERPROFILE: join(dir, "home"),
      HOME: join(dir, "home"),
      SCOLD_STATE: join(dir, "state.json"),
    },
  }).stdout;
const yes = [
  "ทำไมไม่ทำตาม",
  "ตอบเเค่นี้เหรอออ",
  "เราบอกละนี่ ห้ามรันเบื้องหลัง",
  "มึงไปเปิดสกิล",
  "จะทำไรยุ่งยากวะ",
  "โว้ยย",
  "เราบอกเป้นร้อยรอบเเล้วใช่มั้ย",
];
const no = [
  "รันเทสทั้งหมดเลย",
  "กู้ไฟล์คืนได้ไหม",
  "สัดส่วนปกเท่าไหร่",
  "ลดระยะห่างแถวที",
  "ใส่ icon หน่อย",
  "คำด่า เปลี่ยนได้ อ่านเฉพาะจุดว่าต้องจดไม่ต้องอ่านหมด และอ่านหลังย่อ",
  "> มึงทำอะไร\n\nใช้ของจริงสิ",
];
for (const t of yes) check(`จับได้ว่าด่า: ${t}`, run("prompt", { prompt: t }).includes("SCOLDING-LOG"));
for (const t of no) check(`ไม่จับผิดตัว: ${t.replace(/\n+/g, " / ")}`, run("prompt", { prompt: t }) === "");
const now = Date.now(),
  at = (ms) => new Date(now + ms).toISOString(),
  put = (...l) => writeFileSync(tr, l.map((x) => JSON.stringify(x)).join("\n"));
const user = (t, ms) => ({ type: "user", timestamp: at(ms), message: { content: t } }),
  queued = (t, ms) => ({ type: "queue-operation", operation: "enqueue", timestamp: at(ms), content: t });
const logged = (ms) => {
    writeFileSync(log, "x");
    utimesSync(log, new Date(now + ms), new Date(now + ms));
  },
  read = () => run("post", { tool_name: "Read", tool_input: { file_path: "C:/x/priority-and-upset.md" } });
run("start", {});
logged(-60000);
put(user("ทำไมไม่ฟังเรา", -1000));
// ตอบครั้งเดียวเสมอ ตอนจบคำตอบห้ามเด้งกลับ (พี่กันสั่ง 31 ธ.ค. 2569)
check("ด่าแล้วยังไม่จด จบคำตอบได้ ไม่เด้ง", run("stop", {}) === "");
read();
check("อ่านแล้วแต่ยังไม่จด จบได้ ไม่เด้ง", run("stop", {}) === "");
logged(1000);
check("อ่านและจดแล้ว จบได้", run("stop", {}) === "");
run("start", {});
check("ย่อบทสนทนาแล้ว จบได้ ไม่เด้ง", run("stop", {}) === "");
read();
put(user("ทำต่อ", -5000), queued("มึงทำอะไรอยู่", 2000));
check(
  "ข้อความที่แทรกระหว่างทำงาน เตือนหลังเครื่องมือถัดไป",
  run("post", { tool_name: "Bash", tool_input: {} }).includes("มึงทำอะไรอยู่"),
);
check("ข้อความที่แทรก ยังไม่จด จบได้ ไม่เด้ง", run("stop", {}) === "");
put(user("รันเทสทั้งหมดเลย", 3000));
check("ไม่มีคำด่า จบได้ตามปกติ", run("stop", {}) === "");
check("เริ่มงานหรือย่อบทสนทนา สั่งให้อ่านสกิลใหม่", run("start", {}).includes("identity-language-golden.md"));
if (existsSync(HOME)) {
  check("ไฟล์ในบ้านตรงกับในโปรเจกต์", readFileSync(HOME, "utf8") === readFileSync(HOOK, "utf8"));
  const h = JSON.parse(readFileSync(join(homedir(), ".claude/settings.json"), "utf8")).hooks ?? {};
  check(
    "ผูกครบสี่จังหวะ",
    [
      ["SessionStart", "start"],
      ["UserPromptSubmit", "prompt"],
      ["PostToolUse", "post"],
      ["Stop", "stop"],
    ].every(([e, m]) => JSON.stringify(h[e] ?? "").includes(`scold-guard.mjs ${m}`)),
    Object.keys(h).join(" "),
  );
}
rmSync(dir, { recursive: true, force: true });
console.log(`\nผ่าน ${pass} ตก ${fail}`);
process.exit(fail ? 1 : 0);
