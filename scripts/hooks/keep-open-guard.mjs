// พี่กันพิมพ์ว่า ห้ามปิดโปรแกรม แล้วแคลร์ปิดไม่ได้ จนกว่าพี่กันพิมพ์ให้ปิด (BUGS ข้อ 1200)
// จังหวะ UserPromptSubmit จำคำสั่งแยกโปรเจกต์ไว้ใน ~/.claude/keep-open · PreToolUse กันคำสั่งที่ทำให้โปรแกรมปิด รวมการแก้ไฟล์ Rust ที่โหมดพัฒนาปิดเปิดเอง
// อยู่ข้ามแชทและข้ามการย่อบทสนทนา ไม่มีหมดอายุ · ห้ามถอด ห้ามแก้ให้หลวมเอง · ตรวจ node scripts/check-keep-open-guard.mjs
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const APP = String.raw`(?:โปรแกรม|แอป|แอพ|medikammer|dev)`;
const TAIL = String.raw`(?:\s*(?:เรา|นะ|เลย|ได้|ก่อน|แล้ว|ละ|เด็ดขาด|ด้วย|ค่ะ|ครับ|จ้า|โว้ย|วะ|สิ|ตอนนี้|นี้|ทิ้ง|ไป))*\s*$`;
const KEEP = new RegExp(String.raw`(?:^|\s)(?:ห้าม|อย่า(?:เพิ่ง|พึ่ง)?|ไม่ให้|ไม่ต้อง)\s*ปิด\s*${APP}${TAIL}`);
const CLOSE = new RegExp(String.raw`(?:^|\s)(?:(?:เธอ|แคลร์|งั้น|โอเค|ไป)\s*)*ปิด\s*(?:${APP}\s*ได้|${APP}|ได้)${TAIL}`);
/** ถาม สมมุติ หรือเล่าถึงกฎ ไม่ใช่คำสั่ง */
const TALK = /ไหม|มั้ย|มั๊ย|ทำไม|เหรอ|หรอ|หรือ|\?|ถ้า|ยกเว้น|สมมุ?ติ|แปลว่า|คือ|บอกว่า|เวลา|ตอนที่|ยังไง|อะไร/;

/** ข้อความนี้สั่งห้ามปิด keep หรือให้ปิดได้ close · ไม่ใช่คำสั่งได้ null · บรรทัดหลังชนะ */
export function orderIn(text) {
  const own = String(text ?? "")
    .replace(
      /<(system-reminder|task-notification|pasted_content|agent-message|cross-session-message|side-sessions-event)[\s\S]*?<\/\1[^>]*>/g,
      "",
    )
    .replace(/เเ/g, "แ");
  let found = null;
  for (const l of own.split("\n").map((x) => x.trim().toLowerCase())) {
    if (!l || l.startsWith(">") || TALK.test(l)) continue;
    if (KEEP.test(l)) found = "keep";
    else if (CLOSE.test(l) && !/ห้าม|อย่า|ไม่/.test(l)) found = "close";
  }
  return found;
}

const RUST =
  /src-tauri[\\/](?!target|tools).*(?:\.rs|Cargo\.(?:toml|lock)|tauri\.conf\.json)|src-tauri[\\/]capabilities/i;
const REBUILD = "แก้ไฟล์ Rust แล้วโปรแกรมปิดเปิดเอง";
/** คำสั่งในเทอร์มินัลที่ทำให้โปรแกรมปิด */
const SHELL = [
  [/taskkill|stop-process|\bpkill\b|\bkillall\b|closemainwindow|\bkill\s+-?\w/i, "ปิดโปรเซส"],
  [/restart-computer|stop-computer|\bshutdown\b|\blogoff\b/i, "ปิดหรือรีสตาร์ตเครื่อง"],
  [/dev-app\.ps1/i, "เปิดโหมดพัฒนาใหม่"],
  [/test[\\/]app\.mjs/i, "ตัวสำรองกับคืนข้อมูลต้องปิดโปรแกรม"],
];
/** ทำให้โหมดพัฒนาของ Tauri สร้างใหม่แล้วโปรแกรมปิดเปิดเอง */
const REBUILDS = [
  [/fmt-edit-fix|fmt-new-fix|just(?:\.exe)?["']?\s+fix\b|fmt-edited\.mjs[^;|&]*--fix/i, REBUILD],
  [/\brustfmt\b(?![^;|&]*--check)|cargo\s+fmt\b(?![^;|&]*--check)|clippy[^;|&]*--fix/i, REBUILD],
  [
    /git\s+(?:-\S+\s+\S+\s+)*(checkout|restore|reset|stash|pull|merge|rebase|switch|revert|cherry-pick)\b/i,
    "เปลี่ยนไฟล์ Rust ได้ทั้งโปรเจกต์",
  ],
  [/tauri\s+(dev|build)\b|cargo\s+run\b/i, "สร้างโปรแกรมทับตัวที่เปิดอยู่"],
];
const LEVELS = /\btest-(file|page|commit|release|deep)\b|level\.mjs\s+(file|page|commit|release|deep)\b/;
const WRITES =
  /\bsed\s+-i|>\s*\S|\btee\b|\bcp\b|\bmv\b|\brm\b|\btouch\b|writeFile|(?:set-content|out-file|(?:copy|move|remove)-item)\b/i;

export function shellCloses(cmd, tauri = true) {
  const c = String(cmd ?? "");
  if (/\.claude[\\/]+keep-open\b/i.test(c)) return "แตะไฟล์ที่จำคำสั่งห้ามปิด";
  if (/--(plan|dry-run)\b/.test(c)) return null;
  for (const [r, why] of SHELL) if (r.test(c)) return why;
  // ที่เหลือคือโปรแกรมปิดเปิดเองเมื่อไฟล์ Rust เปลี่ยน มีเฉพาะโปรเจกต์ Tauri
  if (!tauri) return null;
  for (const [r, why] of REBUILDS) if (r.test(c)) return why;
  // เทสในโฟลเดอร์คอมไพล์แยกไม่แตะโปรแกรมที่เปิดอยู่
  if (LEVELS.test(c) && !/CARGO_TARGET_DIR/.test(c)) return "เทสระดับนี้ปิดเปิดโปรแกรมหรือจัดไฟล์ Rust";
  return WRITES.test(c) && RUST.test(c) ? REBUILD : null;
}

/** เครื่องมือนี้ทำให้โปรแกรมปิดไหม ได้เหตุผลหรือ null */
export function closes(tool, input = {}, tauri = true) {
  if (/^(Bash|PowerShell)$|run_in_terminal$/.test(tool)) return shellCloses(input.command, tauri);
  if (tool.endsWith("stop_terminal_tab") || tool.endsWith("preview_stop")) return "หยุดแท็บที่โปรแกรมรันอยู่";
  if (!/^(Edit|Write|NotebookEdit)$/.test(tool)) return null;
  const f = String(input.file_path ?? input.notebook_path ?? "");
  if (/\.claude[\\/]+keep-open\b/i.test(f)) return "แตะไฟล์ที่จำคำสั่งห้ามปิด";
  return tauri && RUST.test(f) ? REBUILD : null;
}

/** ตัวเดียวกันอยู่ในบ้านแล้ว ตัวในโปรเจกต์หลบให้ เครื่องคลาวด์ที่ไม่มีตัวในบ้านใช้ตัวในโปรเจกต์ (BUGS ข้อ 1208) */
const HOME = process.env.CLAUDE_HOOK_HOME ?? homedir();
const slash = (p) => p.replaceAll("\\", "/").toLowerCase();
const yields = () => {
  const home = join(HOME, ".claude/hooks/keep-open-guard.mjs");
  return existsSync(home) && slash(home) !== slash(fileURLToPath(import.meta.url));
};

function remember(prompt, memo) {
  const o = orderIn(prompt);
  if (o === "keep") {
    mkdirSync(dirname(memo), { recursive: true });
    writeFileSync(memo, JSON.stringify({ at: new Date().toISOString() }));
    console.log("🔒 พี่กันสั่งห้ามปิดโปรแกรม ตัวบังคับกันไว้แล้ว จนกว่าพี่กันพิมพ์ว่า ปิดโปรแกรมได้");
  } else if (o === "close" && existsSync(memo)) {
    rmSync(memo);
    console.log("🔓 พี่กันให้ปิดโปรแกรมได้แล้ว");
  }
}

function main() {
  let d;
  try {
    d = JSON.parse(readFileSync(0, "utf8"));
  } catch {
    return;
  }
  if (yields()) return;
  const root = process.env.CLAUDE_PROJECT_DIR ?? d.cwd ?? ".",
    memo = join(HOME, ".claude/keep-open", `${createHash("sha1").update(slash(root)).digest("hex")}.json`);
  if (d.hook_event_name === "UserPromptSubmit") return remember(d.prompt, memo);
  if (!existsSync(memo)) return;
  const why = closes(d.tool_name, d.tool_input, existsSync(join(root, "src-tauri")));
  if (!why) return;
  const reason = `🔒 พี่กันสั่งห้ามปิดโปรแกรม คำสั่งนี้ทำให้ปิด (${why}) ห้ามรันและห้ามหาทางเลี่ยง · ทำงานส่วนที่ไม่ต้องปิดต่อ แล้วบอกพี่กันว่างานไหนรอ · ปลดได้ทางเดียวคือพี่กันพิมพ์ว่า ปิดโปรแกรมได้ · เปิดอ่านกฎเต็มที่สกิล working-with-gun ไฟล์ ~/.claude/skills/working-with-gun/top-rules-2.md หัวข้อ ปิดเปิดโปรแกรม (BUGS ข้อ 1200)`;
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: reason },
    }),
  );
}
if (process.argv[1] && slash(fileURLToPath(import.meta.url)) === slash(process.argv[1])) main();
