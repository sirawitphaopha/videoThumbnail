// ตัวกันแคลร์ตอบพี่กันเป็นภาษาอังกฤษ ตัวเดียวใช้ทุกเครื่อง (กฎบนสุดข้อที่สาม สกิล working-with-gun)
// รวมสองตัวเป็นตัวเดียว 15 ธ.ค. 2569 พี่กันสั่ง "เอาข้อดีข้อเสียของเเต่ละ hook มารวมกันนะ" (ชั้นหนัง BUGS ข้อ 598)
//   ① ~/.claude/hooks/thai-guard.mjs ของเครื่อง รพ. (17 ต.ค. 2569 "กฎก็มีทำไมไม่อ่าน ไปตั้งกฎนี้ให้มันบังคับกว่านี้")
//      เอามา ตรวจสามจังหวะ ดูทั้งรอบคำตอบ จับทั้งก้อน ข้ามผู้ช่วยย่อย
//   ② scripts/hooks/thai-reply-guard.mjs ของชั้นหนัง (BUGS ข้อ 465 502 515 528)
//      เอามา จับรายบรรทัด คำโครงสร้างประโยค ไม่จับชื่อเทคนิค แก้แล้วไม่กันซ้ำ มีตัวตรวจ scripts/check-thai-reply-guard.mjs
//   ปิดรู ① บรรทัดอังกฤษสั้นในข้อความไทยหลุด แก้เป็นไทยแล้วยังโดนกันตอนจบ ② โดนกันแล้วไม่แก้แต่เรียกเครื่องมือต่อ หลุด
// 🔴 สองที่อยู่เป็นไฟล์เดียวกันทุกตัวอักษร ~/.claude/hooks/thai-guard.mjs กับ scripts/hooks/thai-reply-guard.mjs แก้แล้วคัดลอกทับอีกที่
//    เครื่องที่มีตัวในบ้านแล้ว ตัวในโปรเจกต์หลบเอง ไม่ทำงานซ้อน · 🔴 ห้ามถอด ห้ามแก้ให้หลวมลงเอง (พี่กันสั่ง)
//
// ใช้ node <ไฟล์นี้> <จังหวะ> ข้อมูลของระบบเข้าทาง stdin เป็น JSON
//   prompt         พี่กันส่งข้อความ แทรกกฎให้เห็นก่อนตอบ
//   pre (--pre)    ก่อนเรียกเครื่องมือ มีอังกฤษที่ยังไม่แก้ เตือนครั้งเดียวต่อก้อน เครื่องมือทำงานต่อ ห้ามหยุดงาน
//                  (BUGS ข้อ 609 610 · พี่กันสั่ง "เราเป้นคนสั่งหยุดงานเท่านั้น" เดิมกันด้วยรหัสออก 2 ข้อความที่พิมพ์คู่กับเครื่องมือยังไม่ขึ้นไฟล์ แก้เป็นไทยแล้วตัวกันมองไม่เห็น กันซ้ำจนงานหยุด)
//   post           ใช้เครื่องมือเสร็จ มีอังกฤษที่เพิ่งพิมพ์ เตือน
//   stop (ไม่ใส่)   ก่อนจบคำตอบ มีอังกฤษที่ยังไม่แก้ ไม่ให้จบ
// ตรวจทั้งข้อความที่ตอบและข้อความความคิดที่ขึ้นจอ (ชั้นหนัง BUGS ข้อ 830 พี่กันเคาะ 21 ธ.ค. 2569 "ตรวจด้วย")
//   ความคิดแก้ย้อนหลังไม่ได้ ข้อความไทยที่ตามมาถือว่าแก้แล้ว เหมือนข้อความตอบ
import { closeSync, existsSync, fstatSync, mkdirSync, openSync, readFileSync, readSync, writeFileSync } from "fs";
import { createHash } from "crypto";
import { homedir, tmpdir } from "os";
import { join } from "path";

const RULE =
  "🔴 กฎบนสุดข้อที่สาม (สกิล working-with-gun · CLAUDE.md): ทุกข้อความที่พิมพ์ถึงพี่กันเป็นภาษาไทย รวมข้อความสั้นคั่นระหว่างเรียกเครื่องมือ สรุปความคืบหน้า และหลังระบบย่อบทสนทนา · ก่อนพิมพ์ทุกบรรทัดดูว่าเป็นประโยคภาษาไทย";
/** ไฟล์บทสนทนาใหญ่หลายร้อย MB อ่านเฉพาะท้ายไฟล์ คำตอบรอบเดียวอยู่ในช่วงนี้ */
const TAIL = 8 * 1024 * 1024;
/** กันตอนจบติดกันไม่เกินเท่านี้ กันวนไม่จบ */
const MAX_STOP = 3;

/** ตัดส่วนที่ไม่ใช่ประโยคออก โค้ด ข้อความใน backtick ลิงก์ ที่อยู่ไฟล์ */
export function proseLines(text) {
  // บล็อกโค้ดแทนด้วยบรรทัดว่างจำนวนเท่าเดิม ลำดับบรรทัดตรงกับข้อความเดิม
  const noFence = text.replace(/```[\s\S]*?```/g, (m) => m.replace(/[^\n]/g, ""));
  return noFence.split("\n").map((l) =>
    l
      .replace(/`[^`]*`/g, " ")
      .replace(/https?:\/\/\S+/g, " ")
      .replace(/[A-Za-z]:[\\/][^\s|]*/g, " ")
      // ที่อยู่ไฟล์แบบ / และ \ ของ Windows (src-tauri\src\app · Gemini เสนอ BUGS ข้อ 528)
      .replace(/(?:\.{0,2}[\\/])?[\w.-]+(?:[\\/][\w.-]+)+/g, " ")
      .replace(
        /\b[\w-]+\.(?:rs|ts|tsx|mjs|js|json|md|css|html|toml|ps1|sh|py|csv|nfo|mkv|txt|jpg|jpeg|png|webp|mp4|srt|ass|yml|yaml|lock|exe|bat|svg)\b/g,
        " ",
      ),
  );
}

/** คำอังกฤษที่เป็นประโยค · ตัดชื่อเทคนิคออก (มีขีด ขีดล่าง ตัวเลข ตัวใหญ่กลางคำ หรือตัวใหญ่ทั้งคำ เช่น check-convert grab_full JavDB BUGS) */
export function proseWords(l) {
  return l
    .split(/[^A-Za-z0-9_-]+/)
    .filter((w) => /^[A-Za-z]{2,}$/.test(w) && !/^[A-Z]{2,}$/.test(w) && !/[a-z][A-Z]/.test(w));
}

/** คำโครงสร้างประโยคอังกฤษ · ประโยคสั้นอย่าง Looks good. Let me check. มีไม่ถึง 3 คำแต่เป็นประโยคชัด (Gemini เสนอ BUGS ข้อ 528) */
export const EN_STOP = new Set(
  "the a an is are was were be been will would should can could do does did have has had let me this that these those with from into for to of in on at now here next then all done fixed checking updating running looking trying seems looks works good ok it its".split(
    " ",
  ),
);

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
    const thai = (l.match(/[\u0E00-\u0E7F]/g) ?? []).filter(
      (c) => !/[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/.test(c),
    ).length;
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

/** ข้อความที่แคลร์พิมพ์กับข้อความความคิด จากหนึ่งบรรทัดของบันทึกบทสนทนา · kind คือ text หรือ thinking
 * ความคิดที่ระบบซ่อนเนื้อไว้ (ข้อความว่าง) ไม่นับ · ไม่อ่านเครื่องมือกับผู้ช่วยย่อย */
export function assistantParts(line) {
  let j;
  try {
    j = JSON.parse(line);
  } catch {
    return [];
  }
  if (j?.type !== "assistant" || j?.isSidechain) return [];
  const c = j?.message?.content;
  if (!Array.isArray(c)) return [];
  return c.flatMap((b) => {
    if (b?.type === "text" && typeof b.text === "string") return [{ kind: "text", text: b.text }];
    if (b?.type === "thinking" && typeof b.thinking === "string" && b.thinking.trim())
      return [{ kind: "thinking", text: b.thinking }];
    return [];
  });
}

/** เฉพาะข้อความที่แคลร์พิมพ์ถึงพี่กัน */
export const assistantTexts = (line) =>
  assistantParts(line)
    .filter((x) => x.kind === "text")
    .map((x) => x.text);

/** ทั้งก้อนเป็นอังกฤษ · ไม่มีไทยเลยแต่มีอังกฤษตั้งแต่ 12 ตัว หรืออังกฤษตั้งแต่ 80 ตัวและมากกว่าไทยสามเท่า
 * นับเฉพาะคำที่เป็นประโยค ชื่อเทคนิคไม่นับ รายชื่อไฟล์หรือตารางชื่อล้วนไม่โดน · จับก้อนยาวที่แต่ละบรรทัดไม่ถึงเกณฑ์ */
export function englishBlock(text) {
  const rows = proseLines(String(text)).filter((l) => !l.trim().startsWith("|"));
  const thai = (rows.join("\n").match(/[\u0E00-\u0E7F]/g) ?? []).length;
  const words = rows.flatMap(proseWords);
  const latin = words.join("").length;
  return (thai === 0 && latin >= 12 && words.length >= 3) || (latin >= 80 && latin > thai * 3);
}

/** บรรทัดที่ผิดของข้อความหนึ่งก้อน ว่าง = ภาษาไทย */
export function badOf(text) {
  const l = englishLines(String(text));
  if (l.length) return l;
  return englishBlock(text) ? [String(text).replace(/\s+/g, " ").trim().slice(0, 120)] : [];
}

/** ข้อความกับความคิดของแคลร์ในรอบนี้ ตั้งแต่ข้อความล่าสุดของพี่กัน เรียงเก่าไปใหม่ */
export function roundTexts(path) {
  const fd = openSync(path, "r");
  let buf, cut;
  try {
    const size = fstatSync(fd).size;
    cut = size > TAIL;
    buf = Buffer.alloc(Math.min(size, TAIL));
    readSync(fd, buf, 0, buf.length, size - buf.length);
  } finally {
    closeSync(fd);
  }
  const rows = buf.toString("utf8").split("\n");
  if (cut) rows.shift(); // บรรทัดแรกอาจขาดครึ่ง
  const out = [];
  for (let i = rows.length - 1; i >= 0; i--) {
    if (!rows[i].trim()) continue;
    let r;
    try {
      r = JSON.parse(rows[i]);
    } catch {
      continue;
    }
    // ผู้ช่วยย่อย กับข้อความที่ระบบใส่เอง (No response requested.) ไม่ใช่แคลร์พิมพ์ถึงพี่กัน
    if (r?.isSidechain || r?.message?.model === "<synthetic>") continue;
    const c = r?.message?.content;
    if (r?.type === "user" && (typeof c === "string" || (Array.isArray(c) && c.some((x) => x?.type === "text")))) break;
    out.unshift(...assistantParts(rows[i]).filter((x) => x.text.trim()));
  }
  return out;
}

/** เครื่องนี้ผูกตัวกันนี้ไว้ที่บ้าน (~/.claude) ครบทั้งก่อนเรียกเครื่องมือและตอนจบไหม · ขาดอย่างใดอย่างหนึ่งหรือไฟล์หาย นับว่าไม่มี */
export function hasHomeGuard(home = homedir()) {
  try {
    if (!existsSync(join(home, ".claude", "hooks", "thai-guard.mjs"))) return false;
    const h = JSON.parse(readFileSync(join(home, ".claude", "settings.json"), "utf8")).hooks ?? {};
    const has = (ev, mode) =>
      (h[ev] ?? []).some((g) =>
        (g.hooks ?? []).some((x) => new RegExp(`thai-guard\\.mjs"?\\s+${mode}\\b`).test(x.command ?? "")),
      );
    return has("PreToolUse", "pre") && has("Stop", "stop");
  } catch {
    return false;
  }
}

const mark = (s) => createHash("sha1").update(s).digest("hex").slice(0, 16);
const thaiText = (t) => /[\u0E01-\u0E2E]/.test(t) && badOf(t).length === 0;

/** สถานะต่อ session · seen = ก้อนที่เตือนหรือกันแล้ว นับจำนวนครั้งที่กันก่อนเรียกเครื่องมือ · stops = กันตอนจบติดกันกี่ครั้ง */
function openState(id) {
  const dir = join(tmpdir(), "claude-thai-guard");
  const file = join(dir, `${String(id ?? "x").replace(/[^\w-]/g, "_")}.json`);
  let s = { seen: {}, stops: 0 };
  try {
    s = { ...s, ...JSON.parse(readFileSync(file, "utf8")) };
  } catch {
    /* ครั้งแรกของ session */
  }
  s.save = () => {
    try {
      mkdirSync(dir, { recursive: true });
      writeFileSync(
        file,
        JSON.stringify({ seen: Object.fromEntries(Object.entries(s.seen).slice(-300)), stops: s.stops }),
      );
    } catch {
      /* จดไม่ได้ กันซ้ำตามเดิม ไม่หลวมลง */
    }
  };
  return s;
}

async function main() {
  const arg = (process.argv[2] ?? "stop").replace(/^--/, "");
  const mode = ["prompt", "pre", "post"].includes(arg) ? arg : "stop";
  // ตัวในโปรเจกต์หลบเมื่อเครื่องนั้นมีตัวในบ้านแล้ว ไม่กันซ้อนสองรอบ
  if ((process.argv[1] ?? "").endsWith("thai-reply-guard.mjs") && hasHomeGuard()) return;
  if (mode === "prompt") {
    process.stdout.write(
      JSON.stringify({ hookSpecificOutput: { hookEventName: "UserPromptSubmit", additionalContext: RULE } }),
    );
    return;
  }
  let input = "";
  for await (const chunk of process.stdin) input += chunk;
  let ev = {};
  try {
    ev = JSON.parse(input || "{}");
  } catch {
    /* ไม่มีข้อมูล ปล่อยผ่าน */
  }
  const path = ev.transcript_path;
  // ผู้ช่วยย่อยคุยกับแคลร์ ไม่ได้คุยกับพี่กัน
  if (ev.agent_id || /[\\/]subagents[\\/]/.test(String(path ?? ""))) return;
  if (!path || !existsSync(path)) return;

  const all = roundTexts(path);
  const st = openState(ev.session_id);
  // เตือนหรือกันไปแล้ว และมีข้อความไทยตามมา = แก้แล้ว · ยังไม่มีไทยตามมา = ยังไม่แก้
  const open = all
    .map((x, i) => ({
      id: mark(x.text),
      kind: x.kind,
      bad: badOf(x.text),
      answered: all.slice(i + 1).some((y) => y.kind === "text" && thaiText(y.text)),
    }))
    .filter((x) => x.bad.length && !(x.id in st.seen && x.answered));

  if (mode === "post") {
    const fresh = open.filter((x) => !(x.id in st.seen));
    if (!fresh.length) return;
    for (const x of fresh) st.seen[x.id] = 0;
    st.save();
    process.stdout.write(
      JSON.stringify({
        // ขึ้นบนจอให้พี่กันเห็นด้วย ไม่ใช่เตือนแคลร์คนเดียว (BUGS ข้อ 945 พี่กัน "ก็ให้มันเตือน เเต่เห้นเเล้วมันไม่เตือนอะไรเบลย")
        systemMessage: `⚠️ ตัวกันภาษา: ${whatOf(fresh)}ของแคลร์หลุดเป็นภาษาอังกฤษ «${fresh.at(-1).bad[0]}»`,
        hookSpecificOutput: {
          hookEventName: "PostToolUse",
          additionalContext: `🔴🔴 ${whatOf(fresh)}ที่เพิ่งขึ้นจอเป็นภาษาอังกฤษ: «${fresh.at(-1).bad[0]}» · ผิดกฎบนสุดข้อที่สาม · คิดและพิมพ์ต่อจากนี้เป็นภาษาไทย ข้อความถัดไปบอกพี่กันเป็นภาษาไทยว่าเขียนว่าอะไร`,
        },
      }),
    );
    return;
  }

  if (mode === "pre") {
    // ห้ามหยุดงาน พี่กันเป็นคนสั่งหยุดคนเดียว (BUGS ข้อ 610) · เตือนครั้งเดียวต่อก้อน เครื่องมือทำงานต่อ · ตอนจบยังกันจนกว่ามีไทยตามมาเหมือนเดิม
    const hit = open.filter((x) => !(x.id in st.seen));
    if (!hit.length) return;
    for (const x of hit) st.seen[x.id] = 0;
    st.save();
    const bad = hit.flatMap((x) => x.bad);
    process.stdout.write(
      JSON.stringify({
        // ขึ้นบนจอให้พี่กันเห็นด้วย ไม่ใช่เตือนแคลร์คนเดียว (BUGS ข้อ 945 พี่กัน "ก็ให้มันเตือน เเต่เห้นเเล้วมันไม่เตือนอะไรเบลย")
        systemMessage: `⚠️ ตัวกันภาษา: ${whatOf(hit)}ของแคลร์หลุดเป็นภาษาอังกฤษ ${bad.length} บรรทัด «${bad[0]}»`,
        hookSpecificOutput: {
          hookEventName: "PreToolUse",
          additionalContext: `🔴🔴 ${whatOf(hit)}ก่อนเรียกเครื่องมือเป็นภาษาอังกฤษ ${bad.length} บรรทัด (กฎบนสุดข้อที่สาม)\n${listOf(bad)}\nข้อความถัดไปบอกพี่กันเป็นภาษาไทยว่าบรรทัดนั้นเขียนว่าอะไร ไม่ยกคำอังกฤษมาซ้ำ งานทำต่อได้`,
        },
      }),
    );
    return;
  }

  if (!ev.stop_hook_active) st.stops = 0;
  if (!open.length || st.stops >= MAX_STOP) {
    st.save();
    return;
  }
  for (const x of open) st.seen[x.id] ??= 0;
  st.stops += 1;
  st.save();
  const bad = open.flatMap((x) => x.bad);
  process.stdout.write(
    JSON.stringify({
      decision: "block",
      reason: `🔴🔴 ${whatOf(open)}เป็นภาษาอังกฤษ ${bad.length} บรรทัด ผิดกฎบนสุดข้อที่สาม (สกิล working-with-gun · ชั้นหนัง BUGS ข้อ 465 598 830) ทุกบรรทัดที่ขึ้นจอต้องเป็นภาษาไทย รวมความคิดกับบรรทัดสั้นคั่นระหว่างงาน\n${listOf(bad)}\nห้ามจบคำตอบ เขียนเนื้อหาของบรรทัดเหล่านั้นใหม่เป็นภาษาไทยก่อน`,
    }),
  );
}

/** บอกว่าเป็นความคิดหรือข้อความตอบ */
const whatOf = (xs) =>
  xs.every((x) => x.kind === "thinking")
    ? "ความคิดของแคลร์"
    : xs.some((x) => x.kind === "thinking")
      ? "ข้อความกับความคิดของแคลร์"
      : "ข้อความที่แคลร์พิมพ์ถึงพี่กัน";
const listOf = (bad) =>
  bad
    .slice(0, 4)
    .map((b, i) => `${i + 1}. ${b}`)
    .join("\n");

if (/hooks\/thai-(reply-)?guard\.mjs$/.test((process.argv[1] ?? "").replace(/\\/g, "/"))) {
  main().catch(() => {
    /* ตัวกันพังเอง ไม่ขวางงาน */
  });
}
