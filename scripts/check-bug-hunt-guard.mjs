// ตัวตรวจตัวบังคับตอนพี่กันสั่งหาบั๊ก ~/.claude/hooks/bug-hunt-guard.mjs (BUGS ข้อ 1517 1523)
// รัน node scripts/check-bug-hunt-guard.mjs [ไฟล์ตัวบังคับ] · จำสถานะในโฟลเดอร์ชั่วคราว ไม่แตะของจริง
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const HOOK = process.argv[2] ?? join(homedir(), ".claude/hooks/bug-hunt-guard.mjs");
if (!existsSync(HOOK)) {
  console.log("เครื่องนี้ยังไม่มีตัวบังคับนี้ ข้าม");
  process.exit(0);
}
const CHECKLIST = join(process.cwd(), "docs/claude/code-review-checklist.md"),
  AGENTS = join(homedir(), ".claude/skills/working-with-gun/agents-and-reports.md");
const dir = mkdtempSync(join(tmpdir(), "bug-hunt-"));
const results = [];
const check = (name, ok, got = "") => {
  results.push(ok);
  console.log(`${ok ? "✅" : "❌"} ${name}${ok ? "" : ` · ${got}`}`);
};
const run = (mode, input = {}) => {
  const r = spawnSync(process.execPath, [HOOK, mode], {
    input: JSON.stringify({ session_id: "s", cwd: process.cwd(), ...input }),
    encoding: "utf8",
    windowsHide: true,
    env: { ...process.env, BUG_HUNT_STATE: join(dir, "state.json") },
  });
  return r.stdout ? JSON.parse(r.stdout).hookSpecificOutput : null;
};
const say = (prompt) => run("prompt", { prompt })?.additionalContext ?? "";
const use = (tool_name, tool_input = {}, more = {}) =>
  run("pre", { tool_name, tool_input, ...more })?.permissionDecision ?? "ผ่าน";
const read = (file_path, more = {}) => run("post", { tool_name: "Read", tool_input: { file_path, ...more } });

// ประโยคที่พี่กันพิมพ์จริง กับแบบที่น่าจะพิมพ์
const ORDER = [
  "ส่งผู้ช่วยไปหาบั๊กรอบ 2 เลย",
  "หา bug ทั้งโปรเจกต์",
  "หาบักหน้าดูหนังให้หน่อย",
  "ไปหาบั๊กให้หน่อยได้ไหม",
  "ช่วยตรวจโค๊ดระบบ OCR",
  "รีวิวโค้ดหน้าแก้ซับ",
  "ทำ audit รอบ 2",
  "ให้เอเจนต์ 3 ตัวตรวจส่วนซับ",
  "ตรวจหาบั๊ก\nไม่ต้องแก้นะ",
];
const TALK = [
  "เราถามหน่อยทั้งโปรเจกต์ถ้าเราจะให้เธอส่งผู้ช่วยไปหาบั๊กจริงๆต้องใช้ประมาณกี่ตัว",
  "ตอนนี้เข้าใจหรือยังถ้าเราสั่งว่าให้ผู้ช่วยตรวจหาบั๊กต้องมีอะไรบ้างต้องตรวจอะไรบ้าง",
  "เขียนสคริปบอกตอนที่เราสั่งหา bug มันจะไปอ่านไฟลืนั้น และอ่านสกิลการส่งผุ้ช่วย",
];
const NONE = [
  "ตอนนี้มี bug กี่ข้อ เสนอกี่ข้อ",
  "19+8 ทำเลย และไม่ใช่แค่แก้ bug แต่ประเมินด้วยว่าควรทำให้มันดีขึ้นยังไง\n\nเริ่ม",
  "ถ้าเสร็จแล้ว ฝากส่ง audit เมื่อวานมาที เราตะเลือก",
  "เราฝากดูรายงานล่าสุดสุด อัปเกตครบยัง\nและฝากดู bugs ข้อแรกๆ ช่วงแรก",
  "ยังไม่ต้องหาบั๊กนะ ทำอันนี้ก่อน",
  "ห้ามส่งผู้ช่วยไปตรวจ",
  "ผู้ช่วยหายไปไหน",
  "ไปเทสคอมมิต เเละคอมมิค",
  "> หาบั๊กทั้งโปรเจกต์\n\nข้อนี้เสร็จแล้ว",
  '<pasted_content id="a">หาบั๊กทั้งโปรเจกต์</pasted_content id="a">\nแปลให้ที',
];
/** โปรเจกต์จำลองที่โจทย์ครบ ใช้รายการตรวจจริง · change แก้ให้ขาดทีละอย่างก่อนส่ง */
const RULES = "docs/claude/code-review-checklist.md";
function send(change = {}) {
  const home = join(dir, "project"),
    audit = join(home, "docs/audit");
  rmSync(home, { recursive: true, force: true });
  for (const d of [audit, join(home, "docs/claude"), join(home, "src/sub")]) mkdirSync(d, { recursive: true });
  cpSync(CHECKLIST, join(home, RULES));
  for (const f of ["a.rs", "a_tests.rs"]) writeFileSync(join(home, "src/sub", f), "");
  const rules = readFileSync(CHECKLIST, "utf8").replaceAll("\r\n", "\n"),
    two = rules.slice(rules.indexOf("### 2.1 "), rules.indexOf("## 3 "));
  const files = {
    "โจทย์.md": `อ่านอย่างเดียว ห้ามคอมไพล์ เขียนผลระหว่างทาง\nส่วนที่ตกหล่น เทสที่ตกหล่น ข้อเสนอแนะ คิดนอกรายการ\n${two}`,
    "รายชื่อ-1.txt": "# โค้ดจริง ต้องอ่านครบทุกบรรทัด\n10\tsrc/sub/a.rs\n# เทส ต้องอ่านครบทุกบรรทัด\n5\tsrc/sub/a_tests.rs\n",
  };
  for (const [name, text] of Object.entries(files)) writeFileSync(join(audit, name), change[name]?.(text) ?? text);
  if (change.rules) writeFileSync(join(home, RULES), change.rules(rules));
  const at = (n) => join(audit, n).replaceAll("\\", "/");
  const r = run("pre", {
    cwd: home,
    tool_name: "Agent",
    tool_input: {
      description: "ตรวจหาบั๊กระบบซับ",
      prompt: change.prompt ?? `โจทย์ ${at("โจทย์.md")}\nรายชื่อ ${at("รายชื่อ-1.txt")}\nเขียนผล ${at("ผล-1.md")}`,
    },
  });
  return r?.permissionDecision === "deny" ? r.permissionDecisionReason : "ผ่าน";
}
const HUNTER = { description: "ตรวจหาบั๊กระบบซับ", prompt: "อ่านไฟล์ในรายชื่อ" };

try {
  const one = (t) => t.replace(/\n+/g, " / ").slice(0, 60);
  for (const t of ORDER) check(`เป็นคำสั่ง: ${one(t)}`, say(t).includes("พี่กันสั่งหาบั๊ก"), say(t));
  for (const t of TALK) check(`แค่พูดถึง: ${one(t)}`, say(t).includes("พี่กันพูดถึง"), say(t));
  for (const t of NONE) check(`ไม่เกี่ยว: ${one(t)}`, say(t) === "", say(t));

  run("start");
  const told = say("หาบั๊กหน้าดูหนัง").replaceAll("\\", "/");
  check(
    "บอกที่อยู่รายการตรวจกับสกิลส่งผู้ช่วยครบ",
    told.includes("docs/claude/code-review-checklist.md") && told.includes("working-with-gun/agents-and-reports.md"),
    told,
  );
  check("สั่งแล้วยังไม่อ่าน รันคำสั่งไม่ได้", use("Bash") === "deny");
  check("สั่งแล้วยังไม่อ่าน ส่งผู้ช่วยไม่ได้", use("Agent", HUNTER) === "deny");
  check("ระหว่างนั้นเปิดไฟล์อ่านได้", use("Read") === "ผ่าน");
  read(CHECKLIST, { offset: 1, limit: 20 });
  read(AGENTS);
  check("อ่านแค่ท่อนเดียวไม่นับ", use("Bash") === "deny");
  check("ผู้ช่วยไม่โดนกัน", use("Bash", {}, { agent_id: "a1" }) === "ผ่าน");
  run("post", { tool_name: "Read", tool_input: { file_path: CHECKLIST }, agent_id: "a1" });
  check("ที่ผู้ช่วยอ่านไม่นับว่าแคลร์อ่าน", use("Bash") === "deny");
  read(CHECKLIST);
  check("อ่านครบสองไฟล์ ทำงานต่อได้", use("Bash") === "ผ่าน" && send() === "ผ่าน", send());

  const brief = "โจทย์.md",
    names = "รายชื่อ-1.txt",
    first = "- [ ] ชื่อไฟล์ไทย ยาว มีเครื่องหมายพิเศษ\n";
  const stops = (name, change, ...words) => {
    const got = send(change);
    check(`ส่งไม่ออก: ${name}`, got !== "ผ่าน" && words.every((w) => got.includes(w)), got);
  };
  stops("ไม่มีไฟล์โจทย์", { prompt: "อ่านโค้ดซับแล้วหาบั๊ก" }, "ข้อ 2.1", "ไม่มีไฟล์รายชื่อ", "และอีก");
  stops("โจทย์ขาดหนึ่งข้อ", { [brief]: (t) => t.replace(first, "") }, "ขาด 1 ข้อ", "ข้อ 2.1 ชื่อไฟล์ไทย");
  stops(
    "เขียนด้วยคำของตัวเองแทนการคัด",
    { [brief]: (t) => t.replace(first, "- [ ] ดูชื่อไฟล์แปลก ๆ ด้วย\n") },
    "ข้อ 2.1 ชื่อไฟล์ไทย",
  );
  stops("โจทย์ไม่ห้ามคอมไพล์", { [brief]: (t) => t.replace("ห้ามคอมไพล์", "") }, "ห้ามคอมไพล์");
  stops(
    "เทสสั่งแค่ให้ดูว่าคุมอะไร แบบที่พลาดจริงรอบ 2",
    { [names]: (t) => t.replace("# เทส ต้องอ่านครบทุกบรรทัด", "# เทส อ่านเพื่อดูว่าคุมอะไรแล้ว") },
    "ขาด 1 ข้อ",
    "# เทส อ่านเพื่อดูว่าคุมอะไรแล้ว",
  );
  stops("รายชื่อไม่มีหัวบอกว่าต้องอ่านยังไง", { [names]: (t) => t.replace(/^#.*\n/gm, "") }, "ไม่มีหัว");
  stops("ไฟล์เทสตกจากรายชื่อ", { [names]: (t) => t.replace("5\tsrc/sub/a_tests.rs\n", "") }, "src/sub/a_tests.rs");
  const screen = (t) => t.replace(/### 2\.7 [\s\S]*?(?=### 2\.9 )/, "");
  stops("ข้ามข้อ 2.7 กับ 2.8 โดยไม่บอกเหตุผล", { [brief]: screen }, "ข้อ 2.7", "ข้อ 2.8");
  const why = "\nไม่ตรวจข้อ 2.7 เพราะ รอบนี้ไม่ตรวจหน้าจอ\nไม่ตรวจข้อ 2.8 เพราะ รอบนี้ไม่ตรวจหน้าจอ\n";
  check("ข้ามแบบบอกเหตุผลส่งได้", send({ [brief]: (t) => screen(t) + why }) === "ผ่าน");
  stops(
    "เติมข้อใหม่ในรายการตรวจแล้วโจทย์เก่ายังไม่มี",
    { rules: (t) => t.replace(first, `${first}- [ ] ข้อที่เพิ่งเติม\n`) },
    "ขาด 1 ข้อ",
    "ข้อที่เพิ่งเติม",
  );
  const real = (n) => join(process.cwd(), "docs/audit-2027-01-01-รอบ2", n).replaceAll("\\", "/");
  const sample = send({ prompt: `${real("โจทย์.md")} ${real("รายชื่อ-1.txt")}` });
  check("ต้นแบบโจทย์รอบ 2 ผ่านด่าน", sample === "ผ่าน", sample);
  say("หาบั๊กหน้าแก้ซับ");
  check("สั่งรอบใหม่ ต้องอ่านใหม่", use("Bash") === "deny");

  run("start");
  check("ย่อบทสนทนาแล้ว งานอื่นไม่โดนกัน", use("Bash") === "ผ่าน");
  check("พี่กันพิมพ์แค่ ตกลงทำเลย ส่งผู้ช่วยหาบั๊กยังโดนกัน", say("ตกลงทำรอบที่2เลย") === "" && use("Agent", HUNTER) === "deny");
  check("ส่งผู้ช่วยงานอื่นไม่โดนกัน", use("Agent", { description: "สรุปหน้าเว็บ", prompt: "อ่านแล้วสรุป" }) === "ผ่าน");
  say("ต้องใช้ผู้ช่วยหาบั๊กกี่ตัว");
  check("แค่ถาม ไม่โดนกัน", use("Bash") === "ผ่าน");

  const hooks = JSON.parse(readFileSync(join(homedir(), ".claude/settings.json"), "utf8")).hooks ?? {};
  for (const [event, mode] of Object.entries({
    SessionStart: "start",
    UserPromptSubmit: "prompt",
    PreToolUse: "pre",
    PostToolUse: "post",
  }))
    check(
      `ผูกไว้ที่ ${event}`,
      (hooks[event] ?? []).some((g) => g.hooks.some((h) => h.command.endsWith(`bug-hunt-guard.mjs ${mode}`))),
    );
} finally {
  rmSync(dir, { recursive: true, force: true });
}
const pass = results.filter(Boolean).length;
console.log(`ผ่าน ${pass} จาก ${results.length} ข้อ`);
process.exitCode = pass === results.length ? 0 : 1;
