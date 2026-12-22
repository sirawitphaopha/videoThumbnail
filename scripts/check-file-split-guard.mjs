// ตัวตรวจตัวบังคับแบ่งไฟล์ ~/.claude/hooks/file-split-guard.mjs (BUGS ข้อ 1027) · เตือนเฉพาะแชทที่แก้ไฟล์นั้นเอง
// สร้างที่เก็บ git กับบันทึกบทสนทนาจำลองในโฟลเดอร์ชั่วคราว ไม่แตะของจริง · node scripts/check-file-split-guard.mjs [ที่อยู่ตัวบังคับ]
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const HOOK = process.argv[2] ?? join(homedir(), ".claude/hooks/file-split-guard.mjs");
if (!existsSync(HOOK)) {
  console.log("เครื่องนี้ไม่มีตัวบังคับแบ่งไฟล์ในบ้าน ข้าม");
  process.exit(0);
}
const dir = realpathSync.native(mkdtempSync(join(tmpdir(), "split-"))),
  repo = join(dir, "repo"),
  chats = join(dir, "projects/p"),
  LONG = "src/Page.tsx",
  file = join(repo, LONG);
mkdirSync(join(repo, "src"), { recursive: true });
mkdirSync(chats, { recursive: true });
execFileSync("git", ["init", "-q"], { cwd: repo, windowsHide: true });
writeFileSync(file, "const a = 1;\n".repeat(460));

const T0 = Date.now() - 600_000; // เริ่มตอบเมื่อสิบนาทีก่อน
const at = (sec) => new Date(T0 + sec * 1000).toISOString();
let seq = 0;
const prompt = (sec) => ({ type: "user", timestamp: at(sec), message: { content: "ทำงาน" } });
/** เครื่องมือหนึ่งครั้ง เริ่มกับจบวินาทีที่เท่าไหร่ · จบ null คือยังไม่ตอบกลับ */
const tool = (name, input, from, to, result = "ok") => {
  const id = `t${++seq}`;
  const use = { type: "assistant", timestamp: at(from), message: { content: [{ type: "tool_use", id, name, input }] } };
  const done = {
    type: "user",
    timestamp: at(to),
    message: { content: [{ type: "tool_result", tool_use_id: id, content: result }] },
  };
  return to === null ? [use] : [use, done];
};
const edit = (from) =>
  tool("Edit", { file_path: file.replaceAll("/", "\\"), old_string: "a", new_string: "b" }, from, from + 1);
const bash = (command, from, to, result) => tool("Bash", { command }, from, to, result);

let pass = 0,
  fail = 0;
/** changed ไฟล์ถูกแก้วินาทีที่เท่าไหร่ · me กับ other เครื่องมือที่แต่ละแชทใช้ */
function run(name, want, changed, me, other) {
  const t = new Date(T0 + changed * 1000);
  utimesSync(file, t, t);
  const put = (f, list) =>
    writeFileSync(join(chats, f), [prompt(0), ...list.flat()].map((x) => JSON.stringify(x)).join("\n"));
  put("me.jsonl", me);
  rmSync(join(chats, "other.jsonl"), { force: true });
  if (other) put("other.jsonl", other);
  rmSync(join(dir, "state.json"), { force: true });
  const out = spawnSync(process.execPath, [HOOK], {
    input: JSON.stringify({ session_id: "me", cwd: repo, transcript_path: join(chats, "me.jsonl") }),
    encoding: "utf8",
    windowsHide: true,
    env: { ...process.env, SPLIT_GUARD_STATE: join(dir, "state.json"), SPLIT_GUARD_DEBUG: "1" },
  });
  const ok = out.stdout.includes("Page.tsx") === want && !out.stderr;
  if (ok) pass++;
  else fail++;
  console.log(
    `${ok ? "✅" : "❌"} ${want ? "เตือน" : "ไม่เตือน"} · ${name}${ok ? "" : `  ${out.stderr || out.stdout.slice(0, 120) || "เงียบ"}`}`,
  );
}

// แชทนี้แก้เอง ต้องเตือน
run("แก้ด้วยเครื่องมือแก้ไฟล์", true, 60, [edit(60)]);
run("แก้ด้วยคำสั่งที่บอกชื่อไฟล์", true, 65, [bash("sed -i s/a/b/ src/Page.tsx", 60, 70)]);
run("แก้ด้วยสคริปต์ที่ไม่บอกชื่อไฟล์ ไม่มีแชทอื่น", true, 65, [bash("python fix.py", 60, 70)]);
run("แก้ด้วยสคริปต์ แชทอื่นทำงานอยู่แต่ไม่เกี่ยวกับไฟล์นี้", true, 65, [bash("python fix.py", 60, 70)], [bash("npm test", 50, 90)]);
run("คำสั่งเบื้องหลังแก้หลังเครื่องมือตอบกลับแล้ว", true, 200, [
  bash("node long.mjs", 60, 70, "Command was moved to the background"),
]);
run("ผู้ช่วยของแชทนี้แก้", true, 200, [tool("Agent", { prompt: "แก้หน้า" }, 60, 61)]);
run("แชทนี้แก้ก่อน แล้วแชทอื่นแก้ต่อ เตือนทั้งคู่", true, 300, [edit(60)], [edit(300)]);
run(
  "บอกชื่อไฟล์ตอนแก้ แชทอื่นเคยอ่านไฟล์นี้",
  true,
  65,
  [bash("prettier --write src/Page.tsx", 60, 70)],
  [bash("cat src/Page.tsx", 10, 80)],
);

// แชทอื่นแก้ ต้องไม่เตือน
run("แชทนี้ไม่ได้ใช้เครื่องมือเลย", false, 60, []);
run("แชทอื่นแก้ แชทนี้ไม่ได้รันอะไรตอนนั้น", false, 300, [bash("node csv.mjs", 60, 70)], [edit(300)]);
run("แชทอื่นแก้ ตอนคำสั่งยาวของแชทนี้รันอยู่พอดี (เหตุการณ์จริง)", false, 100, [bash("node csv.mjs", 60, 180)], [edit(100)]);
run(
  "แชทอื่นแก้ด้วยสคริปต์ที่บอกชื่อไฟล์ คาบเกี่ยวกัน",
  false,
  100,
  [bash("node csv.mjs", 60, 180)],
  [bash("sed -i s/a/b/ src/Page.tsx", 95, 105)],
);
run(
  "แชทอื่นแก้แล้วจัดบรรทัดซ้ำด้วยคำสั่งรวม คาบเกี่ยวกัน",
  false,
  100,
  [bash("node csv.mjs", 60, 180)],
  [edit(80), bash("just fmt-ui-fix", 95, 105)],
);
run("แชทนี้แค่เปิดดูไฟล์หลังแชทอื่นแก้", false, 100, [bash("git diff src/Page.tsx; wc -l src/Page.tsx", 200, 202)], [edit(100)]);
run("แชทนี้เปิดดูไฟล์ จังหวะเดียวกับที่แชทอื่นแก้", false, 100, [bash("wc -l src/Page.tsx", 99, 101)], [edit(100)]);
run("แก้นอกแชท ไม่มีแชทไหนรันอะไร", false, 300, [bash("ls", 60, 61)]);

// ของเดิมยังอยู่
writeFileSync(file, "const a = 1;\n".repeat(440));
run("ไฟล์ไม่เกินเกณฑ์", false, 60, [edit(60)]);
rmSync(dir, { recursive: true, force: true });
console.log(`\nผ่าน ${pass} ตก ${fail}`);
process.exit(fail ? 1 : 0);
