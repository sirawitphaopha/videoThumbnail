// ตัวบังคับ ก่อน commit ต้องตรวจทานเอกสารว่าลืมจดหรือลืมอัปเดตอะไร (BUGS ข้อ 1504.2)
// พี่กันสั่ง 1 ม.ค. 2570 "เขียน hook ตัวใหม่ ให้ก่อนจะ commit เธอจัต้องไปตรวจทานเอกสารว่าลืมจด หรือลืมอัปเดตอะไรหรือยัง"
// ผูกที่ .claude/settings.json ส่วน PreToolUse · ห้ามถอด ห้ามแก้ให้หลวมเอง · ตัวตรวจ scripts/check-docs-review-guard.mjs
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { answered, answers, review, usesBugs } from "../lib/docs-review.mjs";

const GIT = String.raw`\bgit\b(?:\s+(?:-C\s+(?:"[^"]*"|'[^']*'|\S+)|-c\s+\S+|--?[\w-]+(?:=\S+)?))*\s+`;
const COMMIT = new RegExp(`${GIT}commit\\b(?!-)`);
const ADD = new RegExp(`${GIT}(?:add|rm|mv|reset|restore)\\b`);

function block(lines) {
  process.stderr.write(`🛑 ห้าม commit · ยังตรวจทานเอกสารไม่ครบ (BUGS ข้อ 1504.2)\n${lines.join("\n")}\n`);
  process.exit(2);
}

/** โฟลเดอร์ที่คำสั่ง commit ทำงานจริง ดู git -C ก่อน แล้ว cd ตัวสุดท้ายก่อนคำสั่ง */
function folder(cmd, cwd) {
  const at = cmd.search(COMMIT);
  const own = cmd.slice(at).match(/^git\s+(?:-c\s+\S+\s+)*-C\s+("[^"]*"|'[^']*'|\S+)/);
  const cds = [...cmd.slice(0, at).matchAll(/\b(?:cd|Set-Location)\s+("[^"]*"|'[^']*'|[^\s;&|]+)/g)];
  const said = own?.[1] ?? cds.at(-1)?.[1];
  if (!said) return cwd;
  const path = said.replace(/^["']|["']$/g, "").replace(/^\/([a-zA-Z])(?=\/|$)/, "$1:");
  return resolve(cwd, path);
}

let raw = "";
process.stdin.on("data", (d) => (raw += d));
process.stdin.on("end", () => {
  let input;
  try {
    input = JSON.parse(raw);
  } catch {
    process.exit(0);
  }
  // เนื้อที่เขียนลงไฟล์ด้วย heredoc พูดถึง commit ได้ ไม่ใช่คำสั่ง
  const cmd = String(input?.tool_input?.command ?? "").replace(
    /<<-?\s*(['"]?)(\w+)\1([^\n]*)\n[\s\S]*?\n\2(?=\n|$)/g,
    "$3",
  );
  if (!COMMIT.test(cmd)) process.exit(0);

  let root;
  try {
    root = execFileSync("git", ["rev-parse", "--show-toplevel"], {
      cwd: folder(cmd, String(input?.cwd || process.cwd())),
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      windowsHide: true,
    }).trim();
  } catch {
    process.exit(0); // ไม่ใช่ที่เก็บ git ให้ git บอกเอง
  }
  if (!usesBugs(root)) process.exit(0);

  // ของที่ add ในคำสั่งเดียวกันยังไม่ staged ตอนตรวจ จะตรวจผิดชุด
  const tail = cmd.slice(cmd.search(COMMIT)).split(/&&|;|\|/)[0];
  if (ADD.test(cmd.slice(0, cmd.search(COMMIT))) || /\s(?:-a|-am|--all|-i|--include|-o|--only)(?=\s|$)/.test(tail))
    block(["- แยก git add ออกเป็นคำสั่งก่อนหน้า แล้วรัน node scripts/docs-review.mjs ก่อน commit"]);

  let found;
  try {
    found = review(root);
  } catch (e) {
    block([`- ตรวจเอกสารไม่ได้ ${e instanceof Error ? e.message.split("\n")[0] : e}`]);
  }
  const have = answers(root);
  const open = found.items.filter((i) => !answered(have[i.key]));
  if (!found.errors.length && !open.length) process.exit(0);
  block([
    ...found.errors.slice(0, 12).map((e) => `- ต้องแก้ ${e}`),
    ...open.slice(0, 12).map((i) => `- ต้องตอบ ${i.ask}`),
    `รวมต้องแก้ ${found.errors.length} เรื่อง ต้องตอบ ${open.length} ข้อ`,
    "รัน node scripts/docs-review.mjs เปิดเอกสารแต่ละบรรทัดดูจริง ของเก่าแก้ในเอกสาร ของที่ยังจริงเขียนเหตุผลลง .git/docs-review.json แล้ว commit ใหม่",
  ]);
});
