// ตัวตรวจ hook กันแคลร์ตอบเป็นภาษาอังกฤษ (BUGS ข้อ 465 · scripts/hooks/thai-reply-guard.mjs · .claude/settings.json)
// รันตัวตรวจภาษากับข้อความตัวอย่าง แล้วรัน hook จริงกับไฟล์บทสนทนาจำลอง ใช้ได้ทั้งเครื่องคลาวด์และคอม
// node scripts/check-thai-reply-guard.mjs
import {
  copyFileSync,
  existsSync,
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  appendFileSync,
  readFileSync,
  rmSync,
} from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { spawnSync } from "child_process";
import { assistantTexts, badOf, hasHomeGuard } from "./hooks/thai-reply-guard.mjs";

const results = [];
const check = (name, ok, got) => {
  results.push(ok);
  console.log(`${ok ? "✅" : "❌"} ${name}${ok ? "" : `  ได้ ${JSON.stringify(got)}`}`);
};

// ข้อความไทยที่มีคำเทคนิคอังกฤษปน ต้องไม่โดนจับ
const thai = [
  "commit รุ่น 0.13.8 แล้วค่ะ (BUGS ข้อ 462) ยังไม่ได้ push",
  "| รหัส commit | 097625b (ก่อนหน้า 7fc8931) |",
  "แก้ `src-tauri/src/app/javmeta/merge.rs` กับ fetch.rs ให้ดึง JavDB JavBus JavLibrary มารวมกัน",
  "ข้อ 70 .nfo ครบแบบ Javinizer ให้ Jellyfin ขึ้นเรื่องย่อ",
  '```rust\nlet x = some_function(call, with, many, words);\nfn main() { println!("hello world from rust"); }\n```',
  "ดูไฟล์ที่ docs/AUDIT-2026-12-12.md หรือ https://github.com/example/repo/blob/main/README.md",
  "| ไฟล์ | 34 ไฟล์ เพิ่ม 533 ลบ 244 |",
  "- **ของใน commit นี้:** AUDIT ข้อ 61 ถึง 69",
  "",
  "| | ค่า |\n|---|---|",
  "- `cargo check --tests --message-format short`",
].join("\n");
check("ข้อความไทยปนคำเทคนิค ลิงก์ โค้ด ตาราง ไม่โดนจับ", badOf(thai).length === 0, badOf(thai));

// ข้อ 1253 ดูทั้งข้อความ คำตอบไทยที่มีบรรทัดอังกฤษแทรกไม่โดน ข้อความอังกฤษเกือบทั้งก้อนโดน
const answer =
  "**วิธีลดขนาดไฟล์แรมสำรอง**\n1. กด Win + R แล้วกด Enter\n3. เอาติ๊ก **Automatically manage paging file size for all drives** ออก\n4. กด Set as default for all of the files in this folder\nLooks good. Let me check.\nรีสตาร์ตเครื่องแล้วไดรฟ์จะว่างเพิ่มค่ะ";
check("1253 คำตอบไทยที่มีชื่อปุ่มกับบรรทัดอังกฤษแทรก ไม่โดนจับ", badOf(answer).length === 0, badOf(answer));
check(
  "1253 บรรทัดที่โดนเตือนผิด 27 ธ.ค. 2569 อยู่เดี่ยว ๆ ก็ไม่โดน",
  badOf(answer.split("\n")[2]).length === 0,
  badOf(answer.split("\n")[2]),
);
const almost =
  "I changed the setting and restarted the server, then ran every check again to be sure.\nThe page now loads quickly and the menu works as expected.\nเสร็จแล้วค่ะ";
check("1253 ข้อความอังกฤษเกือบทั้งก้อน มีไทยปิดท้ายสั้น ๆ ยังโดนจับ", badOf(almost).length === 2, badOf(almost));
// ข้อ 502 ประโยคอังกฤษที่แปะคำไทยคำเดียวต้องโดนจับ (ประโยคที่หลุดจริง 14 ธ.ค. 2569) ข้อความไทยปนชื่อเทคนิคไม่โดน
const mixedBad = [
  "While the tests run, แคลร์ will update BUGS items 500.7 (clippy) and 500.8.",
  "A source-text test still looks for the old exact_pass line that แคลร์ changed in item 7.1, so แคลร์ will update that test to match the new code.",
  "Now แคลร์ will wait for the full test run to finish.",
];
check(
  "502 ประโยคอังกฤษที่มีคำว่า แคลร์ ปนโดนจับครบ",
  mixedBad.every((l) => badOf(l).length === 1),
  mixedBad.map((l) => badOf(l).length),
);
const mixedOk = [
  "2. กฎ just check กับ just audit ลง CLAUDE.md และสกิล rust-guardrails",
  "แคลร์จะรัน check-convert กับ check-graph ต่อค่ะ",
  "แคลร์จะลง cargo audit กับ just ให้ค่ะ",
  "ตัวอ่าน PaddleOCR Tesseract กับตัวอ่านแบบสอนเอง",
  "**justfile** คือไฟล์รวมคำสั่งที่ใช้บ่อยไว้ที่เดียว แล้วเรียกสั้น ๆ",
];
check(
  "502 ข้อความไทยปนชื่อเทคนิคหรือคำอังกฤษไม่เกิน 3 คำไม่โดนจับ",
  mixedOk.every((l) => badOf(l).length === 0),
  mixedOk.map((l) => badOf(l)),
);
check("คำอังกฤษสั้นสองคำไม่นับ (เช่น OK หรือ Linear Log)", badOf("OK\nLinear Log").length === 0, badOf("OK\nLinear Log"));
check(
  "บรรทัดหลังบล็อกโค้ดยังชี้บรรทัดถูก",
  badOf("```\na\nb\n```\nThis line is English text").join() === "This line is English text",
  badOf("```\na\nb\n```\nThis line is English text"),
);

const line = (role, content, side = false) =>
  JSON.stringify({ type: role, isSidechain: side, message: { role, content } });
check(
  "อ่านข้อความที่แคลร์พิมพ์ ไม่อ่านความคิด เครื่องมือ หรือผู้ช่วยย่อย",
  assistantTexts(
    line("assistant", [
      { type: "thinking", thinking: "This is all English thinking here" },
      { type: "tool_use", input: { command: "echo Now writing tests here" } },
      { type: "text", text: "ข้อความไทย" },
    ]),
  ).join() === "ข้อความไทย" &&
    assistantTexts(line("assistant", [{ type: "text", text: "Sub agent writes English report" }], true)).length === 0 &&
    assistantTexts(line("user", "please write in English now")).length === 0,
  null,
);

// รัน hook จริง
const dir = mkdtempSync(join(tmpdir(), "thai-guard-"));
// โฟลเดอร์บ้านจำลองที่ไม่มีตัวกันในบ้าน ผลไม่ขึ้นกับเครื่องที่รัน (เครื่อง รพ. มีตัวในบ้าน ตัวในโปรเจกต์หลบ ข้อ 598)
const realHome = process.env.USERPROFILE ?? process.env.HOME ?? "";
process.env.USERPROFILE = process.env.HOME = join(dir, "home-empty");
const tp = join(dir, "t.jsonl");
writeFileSync(tp, line("user", "ทำข้อ 72") + "\n" + line("assistant", [{ type: "text", text: "กำลังทำค่ะ" }]) + "\n");
const run = () => {
  const r = spawnSync(process.execPath, ["scripts/hooks/thai-reply-guard.mjs"], {
    input: JSON.stringify({ transcript_path: tp, session_id: `chk-${process.pid}` }),
    encoding: "utf8",
  });
  return r.stdout;
};
check("ตอบไทยล้วน hook ปล่อยผ่าน ไม่พิมพ์อะไร", run() === "", run());
// 1274 เตือนเรื่องความคิดแล้วระบบของ Claude บล็อกทั้งแชท ทุกจังหวะต้องเงียบ แม้ความคิดเป็นอังกฤษล้วน
{
  const only = join(dir, "thinking.jsonl");
  writeFileSync(
    only,
    [
      line("user", "ทำข้อ 72"),
      line("assistant", [{ type: "thinking", thinking: "This is all English thinking here" }]),
      line("assistant", [{ type: "tool_use", input: {} }]),
    ].join("\n") + "\n",
  );
  const said = ["pre", "post", "stop"].map(
    (mode) =>
      spawnSync(process.execPath, ["scripts/hooks/thai-reply-guard.mjs", mode], {
        input: JSON.stringify({ transcript_path: only, session_id: `chk-think-${process.pid}-${mode}` }),
        encoding: "utf8",
      }).stdout,
  );
  check("1274 ความคิดภาษาอังกฤษ ไม่เตือนและไม่กันทั้งสามจังหวะ", said.join("") === "", said);
}
appendFileSync(
  tp,
  line("assistant", [{ type: "text", text: "Now writing the merge module that combines sites." }]) + "\n",
);
const out = run();
let j = {};
try {
  j = JSON.parse(out);
} catch {
  /* */
}
check(
  "พิมพ์อังกฤษ hook กันด้วย decision block บอกบรรทัดเป็นภาษาไทย",
  j.decision === "block" && j.reason.includes("Now writing the merge module") && j.reason.includes("BUGS ข้อ 465"),
  out,
);
check("598 โดนกันแล้วยังไม่พิมพ์ไทยแก้ จบคำตอบไม่ได้", run().includes("Now writing the merge module"), null);
appendFileSync(tp, line("assistant", [{ type: "text", text: "กำลังเขียนตัวรวมข้อมูลจากหลายเว็บค่ะ" }]) + "\n");
check("แก้เป็นไทยแล้ว รอบถัดไปไม่กันซ้ำที่บรรทัดเดิม", run() === "", null);
appendFileSync(tp, line("assistant", [{ type: "text", text: "Another English progress line here." }]) + "\n");
check("บรรทัดอังกฤษใหม่หลังจากนั้นยังโดนกัน", run().includes("Another English progress line"), null);
check(
  "ไม่มีไฟล์บทสนทนา ปล่อยผ่านเงียบ",
  spawnSync(process.execPath, ["scripts/hooks/thai-reply-guard.mjs"], { input: "{}", encoding: "utf8" }).stdout === "",
  null,
);
// ข้อ 528 Gemini เสนอ ต้องไม่จับชื่อเทคนิค ที่อยู่ไฟล์ ตารางรายชื่อ บรรทัดไทยที่มีชื่อคำสั่ง · ต้องจับประโยคสั้นที่มีคำโครงสร้างประโยค
const okLines = [
  "jav_rename_preview",
  "check-thai-reply-guard",
  "matuoka_miou.jpg",
  "src-tauri\\src\\app\\javmeta",
  "| SSIS-001 | Ono Rikka | JavDB |",
  "| Shishido Riho | Ono Rikka |",
  "แคลร์รัน just check กับ cargo test ผ่านแล้วค่ะ",
  "OK",
  "Linear Log",
];
check(
  "528 ชื่อเทคนิค ที่อยู่ไฟล์ ตารางรายชื่อ บรรทัดไทยที่มีชื่อคำสั่ง ไม่โดนจับ",
  okLines.every((l) => badOf(l).length === 0),
  okLines.map((l) => badOf(l).length),
);
const badLines = [
  "I fixed it.",
  "Looks good.",
  "Let me check.",
  "All done.",
  "แคลร์ will check the file",
  "โอเคค่ะพี่กัน Let me check the code first.",
];
check(
  "528 ประโยคสั้นอังกฤษ และไทยปนประโยคอังกฤษที่มีคำโครงสร้างสองคำ โดนจับ",
  badLines.every((l) => badOf(l).length === 1),
  badLines.map((l) => badOf(l).length),
);
// ข้อ 515 โหมดก่อนเรียกเครื่องมือ กันทันทีด้วยรหัสออก 2 ข้อความใน stderr
const pre = () =>
  spawnSync(process.execPath, ["scripts/hooks/thai-reply-guard.mjs", "--pre"], {
    input: JSON.stringify({ transcript_path: tp, session_id: `pre-${process.pid}` }),
    encoding: "utf8",
  });
const p0 = pre();
appendFileSync(tp, line("assistant", [{ type: "text", text: "ต่อไปแคลร์จะรันตัวตรวจค่ะ" }]) + "\n");
const p1 = pre();
check("515 ก่อนเรียกเครื่องมือ ข้อความไทยปล่อยผ่าน รหัสออก 0", p1.status === 0 && p1.stderr === "", [
  p0.status,
  p1.status,
  p1.stderr,
]);
appendFileSync(
  tp,
  line("assistant", [{ type: "text", text: "Now แคลร์ will add a check of the new mode to the hook checker." }]) + "\n",
);
const p2 = pre();
check(
  "610 ก่อนเรียกเครื่องมือ ประโยคอังกฤษปนชื่อแคลร์ เตือนพร้อมบรรทัด ไม่หยุดงาน รหัสออก 0",
  p2.status === 0 &&
    p2.stdout.includes("Now แคลร์ will add") &&
    p2.stdout.includes("additionalContext") &&
    p2.stderr === "",
  [p2.status, p2.stdout.slice(0, 80)],
);
check(
  "945 คำเตือนก่อนเรียกเครื่องมือขึ้นบนจอให้พี่กันเห็น (systemMessage) พร้อมบรรทัดที่หลุด",
  /"systemMessage":"⚠️ ตัวกันภาษา:[^"]*Now แคลร์ will add/.test(p2.stdout),
  p2.stdout.slice(0, 120),
);
const p3 = pre();
check("610 เตือนแล้ว เรียกเครื่องมือซ้ำไม่เตือนซ้ำ ไม่กัน (เดิมกันซ้ำจนงานหยุด BUGS ข้อ 609)", p3.status === 0 && p3.stdout === "", [
  p3.status,
  p3.stdout,
]);
const p4 = [pre().status, pre().status];
check("610 ก่อนเรียกเครื่องมือไม่มีรหัสออก 2 เลย", p4.join() === "0,0", p4);
appendFileSync(tp, line("assistant", [{ type: "text", text: "แคลร์จะเพิ่มข้อตรวจโหมดใหม่ค่ะ" }]) + "\n");
check("515 พิมพ์ไทยแก้แล้ว ไม่กันซ้ำบรรทัดเดิม", pre().status === 0, null);

// ---------- ข้อ 598 ตัวรวม ----------
const G = "scripts/hooks/thai-reply-guard.mjs";
let no = 0;
/** บทสนทนาใหม่หนึ่งชุด · call(จังหวะ, ข้อมูลเพิ่ม, ไฟล์, บ้าน) */
const talk = (...rows) => {
  const f = join(dir, `n${++no}.jsonl`),
    id = `n${no}-${process.pid}`;
  writeFileSync(f, rows.join("\n") + "\n");
  return {
    add: (...r) => appendFileSync(f, r.join("\n") + "\n"),
    call: (mode, extra = {}, file = G, home) => {
      const r = spawnSync(process.execPath, [file, ...(mode ? [mode] : [])], {
        input: JSON.stringify({ transcript_path: f, session_id: id, ...extra }),
        encoding: "utf8",
        env: home ? { ...process.env, USERPROFILE: home, HOME: home } : process.env,
      });
      return r.status === 2 || r.stdout.includes('"block"')
        ? "กัน"
        : r.stdout.includes("additionalContext")
          ? "เตือน"
          : "ผ่าน";
    },
  };
};
const say = (x) => line("assistant", [{ type: "text", text: x }]);
const tool = () => [
  line("assistant", [{ type: "tool_use", id: "a", name: "Bash", input: {} }]),
  line("user", [{ type: "tool_result", tool_use_id: "a", content: "x" }]),
];
const ask = line("user", "ทำต่อเลย");
{
  const t = talk(ask, say("Now writing the merge tests for this module."));
  const r = [t.call("pre")];
  t.add(...tool(), say("ข้อความก่อนหน้าเขียนว่า กำลังเขียนเทสค่ะ"));
  r.push(t.call("pre"));
  t.add(...tool(), say("เสร็จแล้วค่ะ"));
  r.push(t.call("stop"));
  check("598 แก้เป็นไทยระหว่างทางแล้ว ตอนจบไม่กันซ้ำ · ก่อนเรียกเครื่องมือเตือนไม่กัน (BUGS ข้อ 610)", r.join() === "เตือน,ผ่าน,ผ่าน", r);
}
{
  const t = talk(ask, say("แก้เสร็จแล้วค่ะ\nLooks good. Let me check.\nไปต่อข้อถัดไป เรื่องหน้าตั้งค่ากับตัวตรวจ"));
  check("1253 บรรทัดอังกฤษสั้นแทรกในข้อความไทย ไม่เตือนและไม่กัน", t.call("pre") === "ผ่าน" && t.call("stop") === "ผ่าน", null);
}
{
  const t = talk(ask, say("Checking the output of the last run."), ...tool());
  const r = [t.call("post"), t.call("post")];
  t.add(say("เมื่อกี้แคลร์บอกว่ากำลังดูผลรอบล่าสุดค่ะ"));
  r.push(t.call("pre"), t.call("stop"));
  check("598 หลุดไปถึงหลังเรียกเครื่องมือ เตือนครั้งเดียว แก้แล้วไม่กันซ้ำ", r.join() === "เตือน,ผ่าน,ผ่าน,ผ่าน", r);
}
{
  const t = talk(ask, say("Checking the output of the last run."), ...tool(), say("เสร็จแล้วค่ะ"));
  check("598 ประโยคอังกฤษที่ไม่เคยถูกเตือน มีไทยตามมาก็ยังกันตอนจบ", t.call("stop") === "กัน", null);
}
{
  const t = talk(ask, say("All tests are passing right now."));
  const r = [t.call("stop")];
  for (let i = 0; i < 3; i++) {
    t.add(line("user", "Stop hook feedback"), say(`Here is the rewritten answer number ${"abcd"[i]} for you.`));
    r.push(t.call("stop", { stop_hook_active: true }));
  }
  check("598 เขียนแก้แล้วยังเป็นอังกฤษ กันต่อ มีเพดาน 3 ครั้งไม่วนไม่จบ", r.join() === "กัน,กัน,กัน,ผ่าน", r);
}
{
  const bad = say("The helper agent writes this report in English.");
  const t = talk(line("user", "x"), bad);
  check(
    "598 ผู้ช่วยย่อยไม่ตรวจ",
    t.call("stop", { agent_id: "a1" }) === "ผ่าน" &&
      talk(ask, line("assistant", [{ type: "text", text: "Sub agent English report line" }], true)).call("stop") ===
        "ผ่าน",
    null,
  );
  const old = talk(line("user", "รอบก่อน"), bad, ask, say("รอบนี้ไทยล้วนค่ะ"));
  check("598 ประโยคอังกฤษของรอบคำตอบก่อนหน้า ไม่ย้อนมากัน", old.call("stop") === "ผ่าน", null);
}
check(
  "598 ข้อความที่ระบบใส่เองไม่นับ",
  talk(
    ask,
    JSON.stringify({
      type: "assistant",
      message: { role: "assistant", model: "<synthetic>", content: [{ type: "text", text: "No response requested." }] },
    }),
  ).call("stop") === "ผ่าน",
  null,
);
check(
  "598 รายชื่อไฟล์ ชื่อเทคนิค ตารางชื่อ ก้อนที่ไม่มีไทย ไม่โดนจับทั้งก้อน",
  [
    "`a.rs`\n`b.rs`",
    "jav_rename_preview\ncheck-thai-reply-guard\nJavDB",
    "| SSIS-001 | Ono Rikka |\n| SSIS-002 | Aoi Shino |",
  ].every((x) => badOf(x).length === 0),
  null,
);
check(
  "598 ก้อนอังกฤษที่แตกเป็นบรรทัดสั้น โดนจับทั้งก้อน",
  badOf("Reading files\nWriting notes\nSaving output").length === 3,
  badOf("Reading files\nWriting notes\nSaving output"),
);
// เครื่องที่มีตัวในบ้าน ตัวในโปรเจกต์หลบ
const hk = (mode) => [
  { hooks: [{ type: "command", command: `node C:/Users/X/.claude/hooks/thai-guard.mjs ${mode}` }] },
];
const mkHome = (name, file, hooks) => {
  const h = join(dir, name);
  mkdirSync(join(h, ".claude", "hooks"), { recursive: true });
  if (file) copyFileSync(G, join(h, ".claude", "hooks", "thai-guard.mjs"));
  writeFileSync(join(h, ".claude", "settings.json"), JSON.stringify({ hooks }));
  return h;
};
const both = { PreToolUse: hk("pre"), Stop: hk("stop") };
const full = mkHome("home-full", true, both);
const homes = [
  hasHomeGuard(full),
  hasHomeGuard(mkHome("home-nofile", false, both)),
  hasHomeGuard(mkHome("home-stoponly", true, { Stop: hk("stop") })),
  hasHomeGuard(join(dir, "home-empty")),
];
check("598 หลบเฉพาะเครื่องที่ผูกตัวในบ้านครบสองจังหวะและไฟล์มีจริง", homes.join() === "true,false,false,false", homes);
{
  const inHome = join(full, ".claude", "hooks", "thai-guard.mjs");
  const r = ["pre", "stop"].map((m) => {
    const t = talk(ask, say("Now running the last check here."));
    return [t.call(m === "pre" ? "--pre" : "", {}, G, full), t.call(m, {}, inHome, full)].join("+");
  });
  check("598 เครื่องมีทั้งสองตัว ทำงานตัวเดียวทุกจังหวะ ตัวในโปรเจกต์เงียบ ตัวในบ้านกัน", r.join() === "ผ่าน+เตือน,ผ่าน+กัน", r);
}
const lf = (f) => readFileSync(f, "utf8").replace(/\r\n/g, "\n");
const homeFile = join(realHome, ".claude", "hooks", "thai-guard.mjs");
if (existsSync(homeFile)) check("598 ตัวในบ้านของเครื่องนี้เป็นไฟล์เดียวกับในโปรเจกต์ทุกตัวอักษร", lf(homeFile) === lf(G), homeFile);
const cfg = JSON.parse(readFileSync(".claude/settings.json", "utf8"));
check(
  "515 ตั้ง hook ชนิด PreToolUse ทุกเครื่องมือ เรียกสคริปต์นี้ด้วย --pre",
  (cfg.hooks?.PreToolUse ?? []).some(
    (h) =>
      h.matcher === "*" &&
      h.hooks.some((x) => x.command.includes("thai-reply-guard.mjs") && x.command.includes("--pre")),
  ),
  null,
);
rmSync(dir, { recursive: true, force: true });

const s = (() => {
  try {
    return JSON.parse(readFileSync(".claude/settings.json", "utf8").replace(/\r\n/g, "\n"));
  } catch {
    return {};
  }
})();
const cmds = (s.hooks?.Stop ?? []).flatMap((x) => x.hooks ?? []).map((h) => h.command ?? "");
check(
  "ตั้ง hook ชนิด Stop ใน .claude/settings.json เรียกสคริปต์นี้",
  cmds.some((c) => c.includes("scripts/hooks/thai-reply-guard.mjs")),
  cmds,
);

const bad = results.filter((x) => !x).length;
console.log(`\nผ่าน ${results.length - bad} ตก ${bad}`);
process.exit(bad ? 1 : 0);
