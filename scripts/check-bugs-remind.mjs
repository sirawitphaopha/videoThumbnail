// ตัวตรวจตัวเตือนให้จด BUGS ~/.claude/hooks/bugs-remind.mjs (BUGS ข้อ 1115) · ทำงานไปสักพักแล้วไม่จด ต้องเตือนให้กลับไปอ่าน CLAUDE.md
// สร้างโปรเจกต์กับนาฬิกาจำลองในโฟลเดอร์ชั่วคราว ไม่แตะของจริง · node scripts/check-bugs-remind.mjs [ที่อยู่ตัวเตือน] [--red]
import { execFileSync, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HOOK = process.argv.slice(2).find((a) => !a.startsWith("--")) ?? join(homedir(), ".claude/hooks/bugs-remind.mjs");
if (!existsSync(HOOK)) {
  console.log("เครื่องนี้ยังไม่ได้วางตัวเตือนให้จด BUGS ข้าม");
  process.exit(0);
}
const dir = realpathSync.native(mkdtempSync(join(tmpdir(), "remind-"))),
  MIN = 60_000,
  T0 = Date.now() - 24 * 60 * MIN;

if (process.argv.includes("--red")) {
  // ทำตัวเตือนพังทีละแบบในสำเนา ตัวตรวจต้องตกทุกแบบ
  const code = readFileSync(HOOK, "utf8"),
    BREAKS = [
      ["ไม่เตือนเลย", "if (!files.length) return;", "return;"],
      ["นับเวลาที่รอพี่กัน", "const GAP = 3 * MIN;", "const GAP = 999 * MIN;"],
      ["จดแล้วไม่เริ่มนับใหม่", "return save(id, fresh());", "{}"],
      ["แค่ค้นในไฟล์ BUGS ก็นับว่าจด", "return bugs.some((b) => statSync(b).mtimeMs >", "return bugs.some((b) => 1e15 >"],
      ["เตือนผู้ช่วยด้วย", "if (d.agent_id ||", "if ("],
      ["อ่านหน้าแรกก็นับว่าครบ", "return end >= total - 1;", "return true;"],
      ["เตือนทุกครั้งไม่เว้น", "me.next = me.active + AGAIN;", ""],
      ["ไม่ดูว่าแก้ไฟล์ไหม", "if (!files.length) return;", ""],
    ];
  let missed = 0;
  for (const [name, from, to] of BREAKS) {
    if (!code.includes(from)) throw new Error(`หาจุดที่จะทำพังไม่เจอ ${name}`);
    const copy = join(dir, "พัง.mjs");
    writeFileSync(copy, code.replace(from, to));
    const { status } = spawnSync(process.execPath, [fileURLToPath(import.meta.url), copy], { windowsHide: true });
    if (!status) missed++;
    console.log(`${status ? "✓" : "✗"} ${name} · ${status ? "แดง" : "ยังเขียว"}`);
  }
  rmSync(dir, { recursive: true, force: true });
  console.log(missed ? `จับไม่ได้ ${missed} แบบ` : `ทำพัง ${BREAKS.length} แบบ แดงครบ`);
  process.exit(missed ? 1 : 0);
}

let pass = 0,
  fail = 0,
  turn = 0;
const check = (name, ok, info) => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "✓" : "✗"} ${name}${ok ? "" : ` · ${JSON.stringify(info)}`}`);
};

/** โปรเจกต์จำลองหนึ่งตัวกับหนึ่งแชท เวลานับเป็นนาทีจากตอนเริ่ม */
function project({ bugs = true } = {}) {
  const root = join(dir, `p${++turn}`),
    note = join(root, "docs/bugs/BUGS-001-099.md"),
    rules = join(root, "CLAUDE.md");
  let clock = 0;
  const at = () => T0 + clock * MIN;
  const touch = (file, text) => {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
    utimesSync(file, new Date(at()), new Date(at()));
  };
  mkdirSync(root, { recursive: true });
  execFileSync("git", ["init", "-q"], { cwd: root, windowsHide: true });
  clock = -5;
  touch(rules, "กฎ\n".repeat(400));
  if (bugs) touch(note, "| 1 | แถวแรก |\n");
  clock = 0;
  /** ใช้เครื่องมือหนึ่งครั้ง คืนข้อความเตือน ไม่เตือนได้ว่าง */
  const use = (tool_name, tool_input, extra = {}) => {
    const input = { session_id: `s${turn}`, cwd: root, tool_name, tool_input, ...extra };
    const r = spawnSync(process.execPath, [HOOK], {
      input: JSON.stringify(input),
      encoding: "utf8",
      windowsHide: true,
      env: {
        ...process.env,
        CLAUDE_PROJECT_DIR: root,
        BUGS_REMIND_STATE: join(dir, "state"),
        BUGS_REMIND_NOW: String(at()),
      },
    });
    if (r.status !== 0) throw new Error(`ตัวเตือนออกด้วยรหัส ${r.status} ${r.stderr}`);
    return r.stdout ? JSON.parse(r.stdout).hookSpecificOutput.additionalContext : "";
  };
  return {
    root,
    note,
    rules,
    touch,
    use,
    wait: (minutes) => (clock += minutes),
    /** ทำงานนาทีละครั้ง แก้ไฟล์ด้วย · คืนข้อความเตือนทุกครั้งที่ขึ้น พร้อมนาทีที่ขึ้น */
    work(minutes, { edit = true, extra } = {}) {
      const said = [];
      for (let i = 0; i < minutes; i++) {
        clock++;
        if (edit) touch(join(root, "src/หน้า.tsx"), `แก้ครั้งที่ ${clock}`);
        const text = use("Bash", { command: "ls src" }, extra);
        if (text) said.push({ minute: clock, text });
      }
      return said;
    },
    read(offset, numLines) {
      const file = { filePath: rules, startLine: offset, numLines, totalLines: 401 };
      return use("Read", { file_path: rules, offset, limit: numLines }, { tool_response: { type: "text", file } });
    },
  };
}

{
  const p = project();
  check("ทำงานสิบสี่นาทียังไม่เตือน", !p.work(14).length);
  const said = p.work(3);
  check("ครบสิบห้านาทีไม่จดเลย เตือนหนึ่งครั้ง", said.length === 1, said);
  const text = said[0]?.text ?? "";
  check("ข้อความบอกให้อ่าน CLAUDE.md ทั้งไฟล์ พร้อมที่อยู่", text.includes(p.rules) && text.includes("ทั้งไฟล์"), text);
  check("ข้อความบอกว่าแก้ไฟล์ไหนไป", text.includes("หน้า.tsx"), text);
  check("ยังไม่จด เตือนซ้ำทุกสิบนาที ไม่ใช่ทุกครั้ง", p.work(20).length === 2);
  p.touch(p.note, "| 2 | จดแล้ว |\n");
  p.use("Edit", { file_path: p.note, old_string: "a", new_string: "b" });
  check("จดด้วยเครื่องมือแก้ไฟล์แล้วเงียบ", !p.work(14).length);
  check("จดแล้วทำงานใหม่ต่ออีกสิบห้านาที เตือนอีก", p.work(3).length === 1);
}
{
  const p = project();
  p.work(12);
  p.wait(1);
  p.touch(p.note, "| 2 | จดด้วยสคริปต์ |\n");
  p.use("Bash", { command: "python -X utf8 close.py" });
  check("จดด้วยสคริปต์ก็นับ", !p.work(14).length);
}
{
  const p = project();
  p.work(12);
  p.use("Bash", { command: "grep -n 11 docs/bugs/BUGS-001-099.md" });
  check("แค่ค้นในไฟล์ BUGS ไม่นับว่าจด", p.work(5).length === 1);
}
check("ไม่ได้แก้ไฟล์เลย ไม่เตือน", !project().work(40, { edit: false }).length);
{
  const p = project();
  p.work(9);
  p.wait(300);
  check("รอพี่กันตอบห้าชั่วโมง ไม่นับเป็นเวลาทำงาน", !p.work(2).length);
}
{
  const p = project();
  let said = 0;
  for (let i = 0; i < 6; i++) {
    p.wait(3);
    p.touch(join(p.root, "a.ts"), `${i}`);
    if (p.use("Bash", { command: "ls" })) said++;
  }
  check("ใช้เครื่องมือไม่กี่ครั้ง ยังไม่เตือน", !said);
}
check("ผู้ช่วยไม่โดนเตือน", !project().work(40, { extra: { agent_id: "a1" } }).length);
check("โปรเจกต์ที่ไม่มี BUGS ไม่เตือน", !project({ bugs: false }).work(40).length);
{
  const p = project();
  p.work(16);
  p.read(1, 200);
  check("อ่าน CLAUDE.md แค่ครึ่งไฟล์ ยังเตือนซ้ำ", p.work(12).length === 1);
  p.read(201, 201);
  check("อ่านครบทุกบรรทัดแล้วเงียบ", !p.work(55).length);
  check("งานยาวแถวเดียวครบชั่วโมงหลังอ่าน เตือนให้ทวนอีก", p.work(10).length === 1);
}
{
  const r = spawnSync(process.execPath, [HOOK], { input: "ไม่ใช่ json", encoding: "utf8", windowsHide: true });
  check("ข้อมูลเพี้ยนแล้วปล่อยผ่าน ไม่ขวางงาน", r.status === 0 && !r.stdout, r);
}
rmSync(dir, { recursive: true, force: true });
console.log(`\nผ่าน ${pass} ไม่ผ่าน ${fail}`);
process.exit(fail ? 1 : 0);
