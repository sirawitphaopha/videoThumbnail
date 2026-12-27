// ตัวตรวจ hook สองตัวในบ้าน ตัวแบ่งไฟล์ยาวกับตัวเลขข้อ BUGS (BUGS ข้อ 849.1)
// รัน node scripts/check-home-hooks.mjs [โฟลเดอร์ hook] · ทำในโปรเจกต์จำลอง ไม่แตะไฟล์จริง
import { execFileSync, spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const HOOKS = process.argv[2] ?? join(homedir(), ".claude/hooks");
if (!existsSync(join(HOOKS, "bugs-number-guard.mjs"))) {
  console.log("เครื่องนี้ยังไม่มี hook สองตัวนี้ ข้าม");
  process.exit(0);
}
const dir = mkdtempSync(join(tmpdir(), "check-home-hooks-"));
const proj = join(dir, "proj");
const results = [];
const check = (name, pass, detail = "") => {
  results.push(pass);
  console.log(`${pass ? "✅" : "❌"} ${name}${pass ? "" : ` · ${detail}`}`);
};
const hook = (file, args, input, env) => {
  const r = spawnSync(process.execPath, [join(HOOKS, file), ...args], {
    input: JSON.stringify({ cwd: proj, ...input }),
    encoding: "utf8",
    windowsHide: true,
    env: {
      ...process.env,
      SPLIT_GUARD_STATE: join(dir, "split.json"),
      BUGS_GUARD_STATE: join(dir, "bugs"),
      BUGS_GUARD_ROOTS: dir,
      ...env,
    },
  });
  return r.stdout;
};

try {
  mkdirSync(join(proj, "src"), { recursive: true });
  mkdirSync(join(proj, "docs"));
  execFileSync("git", ["init", "-q"], { cwd: proj, windowsHide: true });

  // ---------- ตัวแบ่งไฟล์ยาว
  const now = Date.now();
  const at = (s) => new Date(now + s * 1000).toISOString();
  const user = (s, content, more = {}) => ({ type: "user", timestamp: at(s), message: { content }, ...more });
  // ตัวบังคับเตือนเฉพาะแชทที่แก้ไฟล์เอง (BUGS ข้อ 1027) บทสนทนาจำลองจึงต้องมีการแก้ไฟล์
  const edited = {
    type: "assistant",
    timestamp: at(-20),
    message: { content: [{ type: "tool_use", id: "e1", name: "Edit", input: { file_path: join(proj, "src/a.ts") } }] },
  };
  let n = 0;
  const blocked = (rows) => {
    const t = join(dir, `t${++n}.jsonl`);
    writeFileSync(t, rows.map((r) => JSON.stringify(r)).join("\n") + "\n");
    return hook("file-split-guard.mjs", [], { transcript_path: t, session_id: `s${n}` }).includes('"block"');
  };
  const code = (lines) => writeFileSync(join(proj, "src/a.ts"), "x\n".repeat(lines));
  code(650);
  check("แก้ไฟล์ 650 บรรทัด จบคำตอบไม่ได้", blocked([user(-60, "ทำงาน"), edited]));
  check(
    "ไฟล์ที่แก้ก่อนระบบย่อบทสนทนา ยังโดนตรวจ",
    blocked([user(-60, "ทำงาน"), edited, user(30, "บทสรุป", { isCompactSummary: true })]),
  );
  const big = {
    type: "assistant",
    timestamp: at(-40),
    message: { content: [{ type: "tool_use", input: { command: "x".repeat(9 << 20) } }] },
  };
  check(
    "คำตอบยาวจนจุดเริ่มเลยส่วนที่อ่าน ยังโดนตรวจ",
    blocked([user(-60, "ทำงาน"), big, { ...big, timestamp: at(-30) }, edited]),
  );
  check("ไฟล์ยาวที่ไม่ได้แก้ในคำตอบนี้ ไม่โดน", !blocked([edited, user(60, "ทำงาน")]));
  code(500);
  check("ไฟล์ 500 บรรทัด แค่เตือน ไม่กัน", !blocked([user(-60, "ทำงาน"), edited]));

  // ---------- ตัวเลขข้อ BUGS
  const file = join(proj, "docs/BUGS.md");
  const base = "# บันทึก\n| ข้อ | เรื่อง |\n|---|---|\n| 1 | ก |\n| 2 | ข |\n";
  const read = () => readFileSync(file, "utf8");
  let job = 0;
  /** เขียนไฟล์ระหว่าง pre กับ post แบบคำสั่งเดียว */
  const shell = (write, command = "x") => {
    const input = { tool_name: "Bash", tool_use_id: `j${++job}`, tool_input: { command } };
    hook("bugs-number-guard.mjs", ["pre"], input);
    write();
    return hook("bugs-number-guard.mjs", ["post"], input).includes('"block"');
  };
  const add = (t) => appendFileSync(file, t);
  const reset = (t = base) => writeFileSync(file, t);

  reset();
  check("ข้อย่อยไม่บอกว่าต่อจากข้อไหน โดนเอาออก", shell(() => add("| 2.1 | ค |\n")) && read() === base, read());
  check("ข้อย่อยที่บอกว่าต่อจากข้อเดิม เขียนได้", !shell(() => add("| 2.1 | ต่อจาก 2 |\n")) && read().includes("| 2.1 |"));
  reset();
  let hit = shell(() => {
    add("| 3 | อีกแชทจดถูก |\n");
    add("| 2.1 | ค |\n");
  });
  check("อีกแชทจดถูกในช่วงเดียวกัน แถวนั้นยังอยู่ เอาออกเฉพาะแถวผิด", hit && read() === `${base}| 3 | อีกแชทจดถูก |\n`, read());
  const ten = base + Array.from({ length: 9 }, (_, i) => `| 2.${i + 1} | ต่อจาก 2 |\n`).join("");
  reset(ten);
  hit = shell(() => {
    add("| 2.10 | ต่อจาก 2 อีกแชท |\n");
    add("| 2.11 | ต่อจาก 2 |\n");
  }, "เขียน | 2.11 |");
  check("ข้อย่อยเกิน 10 เอาออกเฉพาะแถวของคำสั่งนี้", hit && read() === `${ten}| 2.10 | ต่อจาก 2 อีกแชท |\n`, read().slice(-90));
  reset();
  hit = shell(() => reset("| 1 | ก |\n| 3 | ใหม่ |\n| 4.1 | ผิด |\n"));
  check("เลขเดิมหาย คืนของเดิม เหลือแถวใหม่ที่ถูก", hit && read() === `${base}| 3 | ใหม่ |\n`, read());
  reset(base.replaceAll("\n", "\r\n"));
  hit = shell(() => add("| 2.1 | ค |\r\n| 3 | ใหม่ |\r\n"));
  check(
    "ไฟล์ที่จบบรรทัดแบบ Windows คงแบบเดิม",
    hit && read() === `${base}| 3 | ใหม่ |\n`.replaceAll("\n", "\r\n"),
    JSON.stringify(read().slice(-40)),
  );
  const edit = (new_string) =>
    hook("bugs-number-guard.mjs", ["pre"], {
      tool_name: "Edit",
      tool_input: { file_path: file, old_string: "| 2 | ข |", new_string },
    });
  reset();
  check(
    "เขียนด้วยเครื่องมือแก้ไฟล์ แถวผิดไม่ให้เขียน แถวถูกเขียนได้",
    edit("| 2 | ข |\n| 2.1 | ค |").includes("deny") && edit("| 2 | ข |\n| 3 | ค |") === "",
  );
} finally {
  rmSync(dir, { recursive: true, force: true });
}
const ok = results.filter(Boolean).length;
console.log(`\nผ่าน ${ok} จาก ${results.length} ข้อ`);
process.exit(ok === results.length ? 0 : 1);
