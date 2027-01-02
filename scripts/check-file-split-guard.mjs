// ตัวตรวจตัวบังคับแบ่งไฟล์ ~/.claude/hooks/file-split-guard.mjs (BUGS ข้อ 1027) · เตือนเฉพาะแชทที่แก้ไฟล์นั้นเอง
// บังคับแบ่งเฉพาะที่เกิน 600 บรรทัดหรือ CSS เกิน 200 กฎ ที่เหลือเตือนครั้งเดียวไม่กัน (BUGS ข้อ 1270.8)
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
writeFileSync(file, "const a = 1;\n".repeat(610));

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
const editOf = (path, from) =>
  tool("Edit", { file_path: path.replaceAll("/", "\\"), old_string: "a", new_string: "b" }, from, from + 1);
const edit = (from) => editOf(file, from);
const bash = (command, from, to, result) => tool("Bash", { command }, from, to, result);

let pass = 0,
  fail = 0;
const put = (f, list) =>
  writeFileSync(join(chats, f), [prompt(0), ...list.flat()].map((x) => JSON.stringify(x)).join("\n"));
const stop = () =>
  spawnSync(process.execPath, [HOOK], {
    input: JSON.stringify({ session_id: "me", cwd: repo, transcript_path: join(chats, "me.jsonl") }),
    encoding: "utf8",
    windowsHide: true,
    env: { ...process.env, SPLIT_GUARD_STATE: join(dir, "state.json"), SPLIT_GUARD_DEBUG: "1" },
  });
const fresh = () => rmSync(join(dir, "state.json"), { force: true });
/** changed ไฟล์ถูกแก้วินาทีที่เท่าไหร่ · me กับ other เครื่องมือที่แต่ละแชทใช้ */
function run(name, want, changed, me, other) {
  const t = new Date(T0 + changed * 1000);
  utimesSync(file, t, t);
  put("me.jsonl", me);
  rmSync(join(chats, "other.jsonl"), { force: true });
  if (other) put("other.jsonl", other);
  fresh();
  const out = stop();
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
rmSync(file);

// ระดับ บังคับ เตือน เงียบ (BUGS ข้อ 1270.8)
const ALLOW = "scripts/file-size-allow.json";
mkdirSync(join(repo, "scripts"));
const kindOf = (out) => {
  if (out.stderr) return out.stderr;
  if (out.stdout.includes('"decision":"block"')) return "บังคับ";
  return out.stdout.includes('"additionalContext"') ? "เตือน" : "เงียบ";
};
/** แก้ไฟล์หนึ่งไฟล์แล้วจบคำตอบตามจำนวนครั้งใน want */
function level(name, want, rel, text, allow = {}) {
  const path = join(repo, rel);
  writeFileSync(join(repo, ALLOW), JSON.stringify({ files: allow }));
  writeFileSync(path, text);
  const t = new Date(T0 + 60_000);
  utimesSync(path, t, t);
  put("me.jsonl", [editOf(path, 60)]);
  fresh();
  const got = want.map(() => kindOf(stop()));
  const ok = got.join() === want.join();
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "✅" : "❌"} ${want.join(" แล้ว ")} · ${name}${ok ? "" : `  ได้ ${got.join(" แล้ว ")}`}`);
}
const ts = (n) => "const a = 1;\n".repeat(n);
const css = (n) => ".a { top: 0 }\n".repeat(n);
const fn = (name, n) => `fn ${name}() {\n${"    work();\n".repeat(n)}}\n`;
level("โค้ด 601 บรรทัด บังคับสามครั้งแล้วปล่อย", ["บังคับ", "บังคับ", "บังคับ", "เงียบ"], "src/a.ts", ts(601));
level("โค้ด 600 บรรทัด เตือนครั้งเดียว", ["เตือน", "เงียบ"], "src/a.ts", ts(600));
level("โค้ด 450 บรรทัด", ["เงียบ"], "src/a.ts", ts(450));
level("ไฟล์ข้อมูลในรายการยกเว้น ไม่มีเพดาน", ["เงียบ"], "src/a.ts", ts(900), { "src/a.ts": { why: "ข้อมูล" } });
level("ไฟล์ยกเว้นยังไม่เกินเพดานของมัน", ["เงียบ"], "src/a.ts", ts(700), { "src/a.ts": { max: 700, why: "เรื่องเดียว" } });
level("ไฟล์ยกเว้นโตเกินเพดาน", ["เตือน", "เงียบ"], "src/a.ts", ts(701), { "src/a.ts": { max: 700, why: "เรื่องเดียว" } });
level("CSS 201 กฎ", ["บังคับ"], "src/a.css", css(201));
level("CSS 151 กฎ", ["เตือน", "เงียบ"], "src/a.css", css(151));
level("ฟังก์ชัน Rust 122 บรรทัดในไฟล์ใหม่", ["เตือน", "เงียบ"], "src/a.rs", fn("long", 120));
const git = (...a) =>
  execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...a], {
    cwd: repo,
    windowsHide: true,
    stdio: "ignore",
  });
git("add", "src/a.rs");
git("commit", "-qm", "t");
level("แก้ฟังก์ชันสั้น ฟังก์ชันยาวในไฟล์เดียวกันไม่ได้แตะ", ["เงียบ"], "src/a.rs", fn("long", 120) + fn("short", 3));
level("แก้ฟังก์ชันยาว 20 บรรทัด", ["เงียบ"], "src/a.rs", fn("long", 140));
level("แก้ฟังก์ชันยาว 21 บรรทัด", ["เตือน", "เงียบ"], "src/a.rs", fn("long", 141));
// งานจิ๋ว แก้ไม่เกิน 20 บรรทัดในไฟล์ที่เกิน 600 อยู่แล้ว ไม่เตือน (BUGS ข้อ 1446 เดิมข้อ 1270.9 แค่เตือน)
const old = (n) => Array.from({ length: n }, (_, i) => `const a${i} = 1;\n`);
const turned = (n) =>
  old(700)
    .map((l, i) => (i < n ? l.replace("= 1", "= 9") : l))
    .join("");
const past = { GIT_AUTHOR_DATE: at(-3600), GIT_COMMITTER_DATE: at(-3600) };
writeFileSync(join(repo, "src/big.ts"), old(700).join(""));
git("add", "src/big.ts");
execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "b"], {
  cwd: repo,
  windowsHide: true,
  stdio: "ignore",
  env: { ...process.env, ...past },
});
level("ไฟล์ 700 บรรทัด แก้ 20 บรรทัด", ["เงียบ"], "src/big.ts", turned(20));
level("ไฟล์ 700 บรรทัด แก้ 21 บรรทัด", ["บังคับ"], "src/big.ts", turned(21));
git("commit", "-qam", "c");
level("แก้ 21 บรรทัดแล้ว commit ไปในคำตอบนี้ ยังนับ", ["บังคับ"], "src/big.ts", turned(21));
// เตือนไฟล์ละครั้งต่อแชท ข้อความอัตโนมัติเข้ามานับเป็นคำตอบใหม่ก็ไม่เตือนไฟล์เดิมซ้ำ (BUGS ข้อ 1527)
/** คำตอบรอบใหม่ เริ่มวินาทีที่เท่าไหร่ แล้วแก้ไฟล์ไหนบ้าง */
function again(name, want, sec, rels) {
  for (const rel of rels) utimesSync(join(repo, rel), new Date(T0 + (sec + 5) * 1000), new Date(T0 + (sec + 5) * 1000));
  const list = [prompt(sec), ...rels.flatMap((rel) => editOf(join(repo, rel), sec + 5))];
  writeFileSync(join(chats, "me.jsonl"), list.map((x) => JSON.stringify(x)).join("\n"));
  const out = stop(),
    got = [kindOf(out), ...rels.filter((rel) => out.stdout.includes(rel))].join(" ");
  if (got === want) pass++;
  else fail++;
  console.log(`${got === want ? "✅" : "❌"} ${want} · ${name}${got === want ? "" : `  ได้ ${got}`}`);
}
fresh();
writeFileSync(join(repo, "src/one.ts"), ts(460));
writeFileSync(join(repo, "src/two.ts"), ts(470));
writeFileSync(join(repo, "src/huge.ts"), ts(601));
again("ไฟล์แรกของแชท", "เตือน src/one.ts", 100, ["src/one.ts"]);
again("คำตอบใหม่ แก้ไฟล์เดิมอีก", "เงียบ", 200, ["src/one.ts"]);
again("คำตอบใหม่ แก้ไฟล์เดิมกับไฟล์ใหม่ เตือนเฉพาะไฟล์ใหม่", "เตือน src/two.ts", 300, ["src/one.ts", "src/two.ts"]);
again("ไฟล์เกิน 600 บรรทัด ยังบังคับทุกคำตอบ", "บังคับ src/huge.ts", 400, ["src/huge.ts"]);
again("คำตอบถัดไป ไฟล์เกิน 600 บรรทัดยังบังคับ", "บังคับ src/huge.ts", 500, ["src/huge.ts"]);
rmSync(dir, { recursive: true, force: true });
console.log(`\nผ่าน ${pass} ตก ${fail}`);
process.exit(fail ? 1 : 0);
