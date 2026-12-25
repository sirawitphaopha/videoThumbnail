// ตัวตรวจของตัวบังคับห้ามปิดโปรแกรม scripts/hooks/keep-open-guard.mjs (BUGS ข้อ 1200) · จำลองในโฟลเดอร์ชั่วคราว ไม่แตะคำสั่งจริง
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { closes, orderIn } from "./hooks/keep-open-guard.mjs";

let ok = 0,
  all = 0;
const same = (name, got, want) => {
  all++;
  if (got === want) ok++;
  console.log(`${got === want ? "✅" : "❌"} ${name}${got === want ? "" : ` · ได้ ${got} ควรได้ ${want}`}`);
};
for (const [t, want] of [
  ["ห้ามปิดโปรแกรม", "keep"],
  ["เราใช้อยู่ ห้ามปิดโปรแกรมนะ", "keep"],
  ["อย่าเพิ่งปิดโปรแกรม", "keep"],
  ["ทำงานต่อ\nห้ามปิดโปรแกรมเด็ดขาด", "keep"],
  ["ปิดโปรแกรมได้", "close"],
  ["ปิดได้แล้ว", "close"],
  ["ปิดโปรแกรมเลย", "close"],
  ["ห้ามปิดโปรแกรม\nปิดโปรแกรมได้", "close"],
  ["ปิดโปรแกรมได้ไหม", null],
  ["ทำไมปิดโปรแกรม", null],
  ["ไปสร้างตัวกัน ถ้าเราสั่ง ห้ามปิดโปรแกรม เธอไม่สามารถปิดได้ จนกว่าเราจะสั่งให้ปิด", null],
  ["ยกเว้นเราบอกว่า ห้ามปิดโปรแกรม คือห้ามปิด", null],
  ["<agent-message>\nปิดโปรแกรมได้\n</agent-message>", null],
  ["ทำต่อเลย", null],
])
  same(`พี่กันพิมพ์ ${t.replace(/\n/g, " ⏎ ").slice(0, 60)}`, orderIn(t), want);

const sh = (command) => ["Bash", { command }],
  term = (command) => ["mcp__terminal__run_in_terminal", { command }],
  edit = (file_path) => ["Edit", { file_path }];
for (const [name, [tool, input], want] of [
  ["ปิดโปรเซส", sh("taskkill /IM medikammer.exe /F"), true],
  ["ปิดผ่าน PowerShell", ["PowerShell", { command: "Stop-Process -Name medikammer" }], true],
  ["หยุดแท็บ Terminal", ["mcp__terminal__stop_terminal_tab", { tab_id: "c13" }], true],
  ["เปิดโหมดพัฒนาใหม่ในแท็บ", term("powershell -File scripts/dev-app.ps1"), true],
  ["แก้ไฟล์ Rust", edit("D:\\movie-shelf\\src-tauri\\src\\lib.rs"), true],
  ["แก้ Rust ด้วย sed", sh("sed -i s/a/b/ src-tauri/src/lib.rs"), true],
  ["จัดบรรทัด Rust", sh("just fmt-edit-fix"), true],
  ["เทสไฟล์", sh("just test-file"), true],
  ["เทสคอมมิต", sh("node scripts/test/level.mjs commit"), true],
  ["ย้อนไฟล์ด้วย git", sh("git checkout -- src"), true],
  ["ลบไฟล์ที่จำคำสั่ง", sh("rm -r ~/.claude/keep-open"), true],
  ["เทสคอมมิตในโฟลเดอร์แยก", sh("CARGO_TARGET_DIR=D:/dev/x just test-commit"), false],
  ["แก้หน้าจอ", edit("D:\\movie-shelf\\src\\App.tsx"), false],
  ["อ่านไฟล์ Rust", sh("sed -n 1,20p src-tauri/src/lib.rs"), false],
  ["Prettier", sh("just fmt-ui-fix"), false],
  ["oxlint", sh("just lint-ui"), false],
  ["ตรวจบรรทัด Rust อย่างเดียว", sh("just fmt-edit"), false],
  ["clippy", sh("just clippy"), false],
  ["ดูประวัติ git", sh("git log -3"), false],
  ["ดูว่าโปรแกรมเปิดไหม", sh("tasklist | grep medikammer"), false],
])
  same(`${want ? "กัน" : "ปล่อย"} ${name}`, !!closes(tool, input), want);

// ทั้งวงจร สั่งห้าม กันจริง สั่งให้ปิด ปล่อย
const dir = mkdtempSync(join(tmpdir(), "keep-open-")),
  hook = fileURLToPath(new URL("./hooks/keep-open-guard.mjs", import.meta.url));
const run = (d) =>
  spawnSync(process.execPath, [hook], {
    input: JSON.stringify(d),
    encoding: "utf8",
    windowsHide: true,
    env: { ...process.env, CLAUDE_PROJECT_DIR: dir, CLAUDE_HOOK_HOME: dir },
  }).stdout;
const type = (prompt) => run({ hook_event_name: "UserPromptSubmit", prompt });
const kill = () =>
  run({ hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command: "taskkill /IM medikammer.exe" } });
same("ยังไม่สั่งห้าม ปิดได้", kill(), "");
type("ห้ามปิดโปรแกรม");
same("สั่งห้ามแล้ว ปิดไม่ได้", /"deny"/.test(kill()), true);
same("ข้อความที่กันบอกให้อ่านสกิลไหน", /top-rules-2\.md/.test(kill()), true);
type("ทำต่อเลย");
same("คุยเรื่องอื่นแล้วยังปิดไม่ได้", /"deny"/.test(kill()), true);
type("ปิดโปรแกรมได้");
same("พี่กันให้ปิดแล้ว ปิดได้", kill(), "");
same("ลบคำสั่งที่จำไว้แล้ว", readdirSync(join(dir, ".claude/keep-open")).length > 0, false);
same("โปรเจกต์ที่ไม่ใช่ Tauri จัดไฟล์ Rust ได้", closes("Bash", { command: "cargo fmt" }, false), null);
same("โปรเจกต์ที่ไม่ใช่ Tauri ยังกันปิดโปรเซส", !!closes("Bash", { command: "taskkill /IM node.exe" }, false), true);
same("หยุดเซิร์ฟเวอร์ตัวอย่างของเว็บ กันด้วย", !!closes("mcp__Claude_Browser__preview_stop", {}, false), true);
type("ห้ามปิดโปรแกรม");
mkdirSync(join(dir, ".claude/hooks"), { recursive: true });
writeFileSync(join(dir, ".claude/hooks/keep-open-guard.mjs"), "");
same("มีตัวในบ้านแล้ว ตัวในโปรเจกต์หลบ", kill(), "");
rmSync(dir, { recursive: true, force: true });
console.log(`\nผ่าน ${ok} จาก ${all} ข้อ`);
process.exit(ok === all ? 0 : 1);
