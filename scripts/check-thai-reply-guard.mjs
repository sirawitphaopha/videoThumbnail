// ตัวตรวจ hook กันแคลร์ตอบเป็นภาษาอังกฤษ (BUGS ข้อ 465 · scripts/hooks/thai-reply-guard.mjs · .claude/settings.json)
// รันตัวตรวจภาษากับข้อความตัวอย่าง แล้วรัน hook จริงกับไฟล์บทสนทนาจำลอง ใช้ได้ทั้งเครื่องคลาวด์และคอม
// node scripts/check-thai-reply-guard.mjs
import { mkdtempSync, writeFileSync, appendFileSync, readFileSync, rmSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { spawnSync } from "child_process";
import { englishLines, assistantTexts } from "./hooks/thai-reply-guard.mjs";

const results = [];
const check = (name, ok, got) => { results.push(ok); console.log(`${ok ? "✅" : "❌"} ${name}${ok ? "" : `  ได้ ${JSON.stringify(got)}`}`); };

// ข้อความไทยที่มีคำเทคนิคอังกฤษปน ต้องไม่โดนจับ
const thai = [
  "commit รุ่น 0.13.8 แล้วค่ะ (BUGS ข้อ 462) ยังไม่ได้ push",
  "| รหัส commit | 097625b (ก่อนหน้า 7fc8931) |",
  "แก้ `src-tauri/src/app/javmeta/merge.rs` กับ fetch.rs ให้ดึง JavDB JavBus JavLibrary มารวมกัน",
  "ข้อ 70 .nfo ครบแบบ Javinizer ให้ Jellyfin ขึ้นเรื่องย่อ",
  "```rust\nlet x = some_function(call, with, many, words);\nfn main() { println!(\"hello world from rust\"); }\n```",
  "ดูไฟล์ที่ docs/AUDIT-2026-12-12.md หรือ https://github.com/example/repo/blob/main/README.md",
  "| ไฟล์ | 34 ไฟล์ เพิ่ม 533 ลบ 244 |",
  "- **ของใน commit นี้:** AUDIT ข้อ 61 ถึง 69",
  "",
  "| | ค่า |\n|---|---|",
  "- `cargo check --tests --message-format short`",
].join("\n");
check("ข้อความไทยปนคำเทคนิค ลิงก์ โค้ด ตาราง ไม่โดนจับ", englishLines(thai).length === 0, englishLines(thai));

const eng = "ตอนนี้กำลังทำข้อ 72\nNow writing merge tests.\nTaking a look at the screenshot of the new chip.\nOK\nทำต่อค่ะ";
const got = englishLines(eng);
check("บรรทัดอังกฤษล้วนโดนจับครบ บรรทัดไทยไม่โดน", got.length === 2 && got[0] === "Now writing merge tests." && got[1].startsWith("Taking a look"), got);
// ข้อ 502 ประโยคอังกฤษที่แปะคำไทยคำเดียวต้องโดนจับ (ประโยคที่หลุดจริง 14 ธ.ค. 2569) ข้อความไทยปนชื่อเทคนิคไม่โดน
const mixedBad = ["While the tests run, แคลร์ will update BUGS items 500.7 (clippy) and 500.8.", "A source-text test still looks for the old exact_pass line that แคลร์ changed in item 7.1, so แคลร์ will update that test to match the new code.", "Now แคลร์ will wait for the full test run to finish."];
check("502 ประโยคอังกฤษที่มีคำว่า แคลร์ ปนโดนจับครบ", mixedBad.every((l) => englishLines(l).length === 1), mixedBad.map((l) => englishLines(l).length));
const mixedOk = ["2. กฎ just check กับ just audit ลง CLAUDE.md และสกิล rust-guardrails", "แคลร์จะรัน check-convert กับ check-graph ต่อค่ะ", "แคลร์จะลง cargo audit กับ just ให้ค่ะ", "ตัวอ่าน PaddleOCR Tesseract กับตัวอ่านแบบสอนเอง", "**justfile** คือไฟล์รวมคำสั่งที่ใช้บ่อยไว้ที่เดียว แล้วเรียกสั้น ๆ"];
check("502 ข้อความไทยปนชื่อเทคนิคหรือคำอังกฤษไม่เกิน 3 คำไม่โดนจับ", mixedOk.every((l) => englishLines(l).length === 0), mixedOk.map((l) => englishLines(l)));
check("คำอังกฤษสั้นสองคำไม่นับ (เช่น OK หรือ Linear Log)", englishLines("OK\nLinear Log").length === 0, englishLines("OK\nLinear Log"));
check("บรรทัดหลังบล็อกโค้ดยังชี้บรรทัดถูก", englishLines("```\na\nb\n```\nThis line is English text").join() === "This line is English text", englishLines("```\na\nb\n```\nThis line is English text"));

const line = (role, content, side = false) => JSON.stringify({ type: role, isSidechain: side, message: { role, content } });
check("อ่านเฉพาะข้อความที่แคลร์พิมพ์ ไม่อ่านเครื่องมือ ความคิด หรือผู้ช่วยย่อย",
  assistantTexts(line("assistant", [{ type: "thinking", thinking: "This is all English thinking here" }, { type: "tool_use", input: { command: "echo Now writing tests here" } }, { type: "text", text: "ข้อความไทย" }])).join() === "ข้อความไทย"
  && assistantTexts(line("assistant", [{ type: "text", text: "Sub agent writes English report" }], true)).length === 0
  && assistantTexts(line("user", "please write in English now")).length === 0, null);

// รัน hook จริง
const dir = mkdtempSync(join(tmpdir(), "thai-guard-"));
const tp = join(dir, "t.jsonl");
writeFileSync(tp, line("user", "ทำข้อ 72") + "\n" + line("assistant", [{ type: "text", text: "กำลังทำค่ะ" }]) + "\n");
const run = () => { const r = spawnSync(process.execPath, ["scripts/hooks/thai-reply-guard.mjs"], { input: JSON.stringify({ transcript_path: tp, session_id: `chk-${process.pid}` }), encoding: "utf8" }); return r.stdout; };
check("ตอบไทยล้วน hook ปล่อยผ่าน ไม่พิมพ์อะไร", run() === "", run());
appendFileSync(tp, line("assistant", [{ type: "text", text: "Now writing the merge module that combines sites." }]) + "\n");
const out = run();
let j = {}; try { j = JSON.parse(out); } catch { /* */ }
check("พิมพ์อังกฤษ hook กันด้วย decision block บอกบรรทัดเป็นภาษาไทย", j.decision === "block" && j.reason.includes("Now writing the merge module") && j.reason.includes("BUGS ข้อ 465"), out);
check("แก้เป็นไทยแล้ว รอบถัดไปไม่กันซ้ำที่บรรทัดเดิม", run() === "", null);
appendFileSync(tp, line("assistant", [{ type: "text", text: "Another English progress line here." }]) + "\n");
check("บรรทัดอังกฤษใหม่หลังจากนั้นยังโดนกัน", run().includes("Another English progress line"), null);
check("ไม่มีไฟล์บทสนทนา ปล่อยผ่านเงียบ", spawnSync(process.execPath, ["scripts/hooks/thai-reply-guard.mjs"], { input: "{}", encoding: "utf8" }).stdout === "", null);
// ข้อ 528 Gemini เสนอ ต้องไม่จับชื่อเทคนิค ที่อยู่ไฟล์ ตารางรายชื่อ บรรทัดไทยที่มีชื่อคำสั่ง · ต้องจับประโยคสั้นที่มีคำโครงสร้างประโยค
const okLines = ["jav_rename_preview", "check-thai-reply-guard", "matuoka_miou.jpg", "src-tauri\\src\\app\\javmeta", "| SSIS-001 | Ono Rikka | JavDB |", "| Shishido Riho | Ono Rikka |", "แคลร์รัน just check กับ cargo test ผ่านแล้วค่ะ", "OK", "Linear Log"];
check("528 ชื่อเทคนิค ที่อยู่ไฟล์ ตารางรายชื่อ บรรทัดไทยที่มีชื่อคำสั่ง ไม่โดนจับ", okLines.every((l) => englishLines(l).length === 0), okLines.map((l) => englishLines(l).length));
const badLines = ["I fixed it.", "Looks good.", "Let me check.", "All done.", "แคลร์ will check the file", "โอเคค่ะพี่กัน Let me check the code first."];
check("528 ประโยคสั้นอังกฤษ และไทยปนประโยคอังกฤษที่มีคำโครงสร้างสองคำ โดนจับ", badLines.every((l) => englishLines(l).length === 1), badLines.map((l) => englishLines(l).length));
// ข้อ 515 โหมดก่อนเรียกเครื่องมือ กันทันทีด้วยรหัสออก 2 ข้อความใน stderr
const pre = () => spawnSync(process.execPath, ["scripts/hooks/thai-reply-guard.mjs", "--pre"], { input: JSON.stringify({ transcript_path: tp, session_id: `pre-${process.pid}` }), encoding: "utf8" });
const p0 = pre();
appendFileSync(tp, line("assistant", [{ type: "text", text: "ต่อไปแคลร์จะรันตัวตรวจค่ะ" }]) + "\n");
const p1 = pre();
check("515 ก่อนเรียกเครื่องมือ ข้อความไทยปล่อยผ่าน รหัสออก 0", p1.status === 0 && p1.stderr === "", [p0.status, p1.status, p1.stderr]);
appendFileSync(tp, line("assistant", [{ type: "text", text: "Now แคลร์ will add a check of the new mode to the hook checker." }]) + "\n");
const p2 = pre();
check("515 ก่อนเรียกเครื่องมือ ประโยคอังกฤษปนชื่อแคลร์ กันด้วยรหัสออก 2 บอกบรรทัดใน stderr", p2.status === 2 && p2.stderr.includes("Now แคลร์ will add") && p2.stdout === "", [p2.status, p2.stderr.slice(0, 80)]);
const p3 = pre();
check("515 กันแล้วครั้งถัดไปไม่กันซ้ำบรรทัดเดิม", p3.status === 0, p3.status);
const cfg = JSON.parse(readFileSync(".claude/settings.json", "utf8"));
check("515 ตั้ง hook ชนิด PreToolUse ทุกเครื่องมือ เรียกสคริปต์นี้ด้วย --pre", (cfg.hooks?.PreToolUse ?? []).some((h) => h.matcher === "*" && h.hooks.some((x) => x.command.includes("thai-reply-guard.mjs") && x.command.includes("--pre"))), null);
rmSync(dir, { recursive: true, force: true });

const s = (() => { try { return JSON.parse(readFileSync(".claude/settings.json", "utf8").replace(/\r\n/g, "\n")); } catch { return {}; } })();
const cmds = (s.hooks?.Stop ?? []).flatMap((x) => x.hooks ?? []).map((h) => h.command ?? "");
check("ตั้ง hook ชนิด Stop ใน .claude/settings.json เรียกสคริปต์นี้", cmds.some((c) => c.includes("scripts/hooks/thai-reply-guard.mjs")), cmds);

const bad = results.filter((x) => !x).length;
console.log(`\nผ่าน ${results.length - bad} ตก ${bad}`);
process.exit(bad ? 1 : 0);
