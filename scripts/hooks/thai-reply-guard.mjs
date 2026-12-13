// ตัวกันแคลร์ตอบพี่กันเป็นภาษาอังกฤษ (BUGS ข้อ 465 พี่กันถาม "สร้าง hook กันไว้ได้ไหม การตอบภาษา")
// เป็น hook ชนิด Stop ของ Claude Code ตั้งใน .claude/settings.json ทำงานทุกครั้งที่แคลร์จะจบรอบคำตอบ
// อ่านบันทึกบทสนทนา (transcript_path) เฉพาะส่วนที่ต่อท้ายหลังการตรวจครั้งก่อน ดูทุกข้อความที่แคลร์พิมพ์นอกเครื่องมือ
// บรรทัดที่มีคำอังกฤษตั้งแต่ 3 คำขึ้นไปแต่ไม่มีอักษรไทยเลย นับว่าเป็นภาษาอังกฤษ (ตัดโค้ด ข้อความใน ` ` ลิงก์ ที่อยู่ไฟล์ออกก่อน)
// เจอแล้วกันไม่ให้จบรอบ บอกบรรทัดที่ผิด ให้แคลร์ส่งข้อความภาษาไทยแก้ก่อน · จุดที่ตรวจแล้วจดไว้ ไม่กันซ้ำที่บรรทัดเดิม
// ไฟล์บทสนทนาใหญ่หลายร้อย MB อ่านเฉพาะส่วนท้ายทีละบรรทัด ไม่โหลดทั้งไฟล์ (กฎ CLAUDE.md ไฟล์เกิน 50 MB)
// ตัวตรวจ scripts/check-thai-reply-guard.mjs
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "fs";
import { createInterface } from "readline";
import { tmpdir } from "os";
import { join } from "path";

/** ตัดส่วนที่ไม่ใช่ประโยคออก โค้ด ข้อความใน backtick ลิงก์ ที่อยู่ไฟล์ */
export function proseLines(text) {
  // บล็อกโค้ดแทนด้วยบรรทัดว่างจำนวนเท่าเดิม ลำดับบรรทัดตรงกับข้อความเดิม
  const noFence = text.replace(/```[\s\S]*?```/g, (m) => m.replace(/[^\n]/g, ""));
  return noFence.split("\n").map((l) => l
    .replace(/`[^`]*`/g, " ")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[A-Za-z]:[\\/][^\s|]*/g, " ")
    // ที่อยู่ไฟล์แบบ / และ \ ของ Windows (src-tauri\src\app · Gemini เสนอ BUGS ข้อ 528)
    .replace(/(?:\.{0,2}[\\/])?[\w.-]+(?:[\\/][\w.-]+)+/g, " ")
    .replace(/\b[\w-]+\.(?:rs|ts|tsx|mjs|js|json|md|css|html|toml|ps1|sh|py|csv|nfo|mkv|txt|jpg|jpeg|png|webp|mp4|srt|ass|yml|yaml|lock|exe|bat|svg)\b/g, " "));
}

/** คำอังกฤษที่เป็นประโยค · ตัดชื่อเทคนิคออก (มีขีด ขีดล่าง ตัวเลข ตัวใหญ่กลางคำ หรือตัวใหญ่ทั้งคำ เช่น check-convert grab_full JavDB BUGS) */
export function proseWords(l) {
  return l.split(/[^A-Za-z0-9_\-]+/).filter((w) => /^[A-Za-z]{2,}$/.test(w) && !/^[A-Z]{2,}$/.test(w) && !/[a-z][A-Z]/.test(w));
}

/** คำโครงสร้างประโยคอังกฤษ · ประโยคสั้นอย่าง Looks good. Let me check. มีไม่ถึง 3 คำแต่เป็นประโยคชัด (Gemini เสนอ BUGS ข้อ 528) */
export const EN_STOP = new Set("the a an is are was were be been will would should can could do does did have has had let me this that these those with from into for to of in on at now here next then all done fixed checking updating running looking trying seems looks works good ok it its".split(" "));

/** บรรทัดที่เป็นภาษาอังกฤษ
 * ① คำอังกฤษตั้งแต่ 3 คำและไม่มีอักษรไทย
 * ② ประโยคอังกฤษที่แปะคำไทยไว้นิดเดียว คำอังกฤษที่เป็นประโยคตั้งแต่ 5 คำ และตัวอักษรของคำเหล่านั้นมากกว่าอักษรไทยสองเท่า (BUGS ข้อ 521 เกณฑ์ 4 คำจับบรรทัดไทยที่มีชื่อคำสั่ง just check just audit ผิด)
 * (BUGS ข้อ 502 เดิมมีแค่ ① ประโยคอย่าง While the tests run, แคลร์ will update BUGS หลุดผ่านเพราะมีคำว่า แคลร์ คำเดียว) */
export function englishLines(text) {
  const out = [];
  const raw = text.split("\n");
  const prose = proseLines(text);
  for (let i = 0; i < prose.length; i++) {
    const l = prose[i];
    // นับเฉพาะพยัญชนะกับสระหลักของไทย สระบนล่างกับวรรณยุกต์ไม่นับ ข้อความไทยไม่พองเกินจริง (Gemini เสนอ BUGS ข้อ 528)
    const thai = (l.match(/[\u0E00-\u0E7F]/g) ?? []).filter((c) => !/[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/.test(c)).length;
    const w = proseWords(l);
    const stops = w.filter((x) => EN_STOP.has(x.toLowerCase())).length;
    const iStart = /^\s*(?:[-*>]\s*|\d+\.\s*)?I(?:'m|'ll|'ve|'d)?\s/.test(l);
    let bad;
    if (thai === 0) {
      // ชื่อฟังก์ชันชื่อไฟล์คำเดียวไม่นับ (ใช้ proseWords ด้วย) · บรรทัดตาราง (รายชื่อนักแสดง) นับเฉพาะเมื่อมีคำโครงสร้างประโยค (แคลร์ปรับเพิ่ม)
      if (l.trim().startsWith("|")) bad = w.length >= 2 && stops >= 1;
      else bad = w.length >= 3 || (w.length >= 2 && stops >= 1) || (iStart && w.length >= 1);
    } else bad = (w.length >= 5 && w.join("").length > thai * 2) || (w.length >= 3 && stops >= 2);
    if (bad) out.push((raw[i] ?? l).trim().slice(0, 120));
  }
  return out;
}

/** ข้อความที่แคลร์พิมพ์ จากหนึ่งบรรทัดของบันทึกบทสนทนา */
export function assistantTexts(line) {
  let j;
  try { j = JSON.parse(line); } catch { return []; }
  if (j?.type !== "assistant" || j?.isSidechain) return [];
  const c = j?.message?.content;
  if (!Array.isArray(c)) return [];
  return c.filter((b) => b?.type === "text" && typeof b.text === "string").map((b) => b.text);
}

async function scan(path, start) {
  const bad = [];
  const rl = createInterface({ input: createReadStream(path, { start }), crlfDelay: Infinity });
  for await (const line of rl) {
    for (const t of assistantTexts(line)) bad.push(...englishLines(t));
  }
  return bad;
}

const PRE = process.argv.includes("--pre");

async function main() {
  let input = "";
  for await (const chunk of process.stdin) input += chunk;
  let ev = {};
  try { ev = JSON.parse(input || "{}"); } catch { /* ไม่มีข้อมูล ปล่อยผ่าน */ }
  const path = ev.transcript_path;
  if (!path || !existsSync(path)) return;
  const size = statSync(path).size;
  const dir = join(tmpdir(), "medikammer-thai-guard");
  mkdirSync(dir, { recursive: true });
  const stateFile = join(dir, `${String(ev.session_id ?? "x").replace(/[^\w-]/g, "_")}.json`);
  let from = Math.max(0, size - 2_000_000);
  try { const s = JSON.parse(readFileSync(stateFile, "utf8")); if (s.size <= size) from = s.size; } catch { /* ครั้งแรกของ session ดูแค่ส่วนท้าย */ }
  const bad = await scan(path, from);
  writeFileSync(stateFile, JSON.stringify({ size }));
  if (!bad.length) return;
  const list = bad.slice(0, 4).map((b, i) => `${i + 1}. ${b}`).join("\n");
  // โหมดก่อนเรียกเครื่องมือ (PreToolUse) กันทันทีระหว่างรอบ ไม่ต้องรอจบคำตอบ (BUGS ข้อ 515 พี่กันสั่ง "แก้เดี๋ยวนี้")
  // ออกด้วยรหัส 2 เครื่องมือนั้นไม่ทำงาน ข้อความใน stderr ส่งกลับให้แคลร์
  if (PRE) {
    process.stderr.write(`ข้อความก่อนเรียกเครื่องมือเป็นภาษาอังกฤษ ${bad.length} บรรทัด (BUGS ข้อ 465 515) เครื่องมือนี้ยังไม่ได้ทำงาน\n${list}\nพิมพ์ข้อความภาษาไทยแก้ให้พี่กันก่อน แล้วค่อยเรียกเครื่องมือใหม่`);
    process.exitCode = 2;
    return;
  }
  process.stdout.write(JSON.stringify({
    decision: "block",
    reason: `พิมพ์ถึงพี่กันเป็นภาษาอังกฤษ ${bad.length} บรรทัด (BUGS ข้อ 465) ทุกบรรทัดที่พิมพ์นอกเครื่องมือต้องเป็นภาษาไทย รวมบรรทัดสั้นคั่นระหว่างงาน\n${list}\nส่งข้อความภาษาไทยแก้แล้วค่อยจบรอบ`,
  }));
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("hooks/thai-reply-guard.mjs")) {
  main().catch(() => { /* ตัวกันพังเอง ไม่ขวางงาน */ });
}
