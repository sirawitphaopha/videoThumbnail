// ตรวจทานเอกสารก่อน commit ว่าลืมจดหรือลืมอัปเดตอะไร (BUGS ข้อ 1504.2)
// ใช้ร่วมกันสองที่ ตัวบังคับ scripts/hooks/docs-review-guard.mjs กับคำสั่ง scripts/docs-review.mjs
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** คำที่บอกว่างานยังไม่จบ บรรทัดแบบนี้ค้างอยู่ในรายงานหลังงานเสร็จบ่อยที่สุด */
const STALE = /ยังไม่(?:ได้)?\s*(?:push|รัน|เทส|ตรวจ|ปรับ|ทำ|แก้|ลอง|ติ๊ก|วัด)|ไม่ได้(?:รัน|เทส|ตรวจ)|กำลังทำ|รอ(?:รัน|เทส|commit)/;
/** คำว่า งานที่ยังไม่ commit บอกขอบเขต ไม่ใช่สถานะของรายงาน จึงไม่นับ */
const NOT_COMMITTED = /(?<!ที่)ยังไม่(?:ได้)?\s*commit/;
const CODE = /^(?:src|src-tauri|scripts)\//;
const WRITTEN = /^docs\/(?:REPORT|AUDIT|PLAN|REVIEW)-[^/]+\.md$/;
const BUGS = /^docs\/bugs\/BUGS-[^/]+\.md$/;

/** คำถามที่ต้องตอบใหม่ทุก commit เพราะคำตอบขึ้นกับของที่กำลังจะ commit */
const QUESTIONS = [
  "งานทุกชิ้นที่พี่กันสั่งหรือถามตั้งแต่ commit ก่อน มีแถวใน BUGS และสถานะตรงของจริงครบไหม",
  "ตัวเลขผลเทสกับผลตรวจในรายงาน เป็นของรอบล่าสุดไหม",
  "AUDIT PLAN ROADMAP และวิกิของเรื่องที่แก้ ต้องติ๊กหรือแก้สถานะไหม",
  "CLAUDE.md กับไฟล์กฎใน docs/claude ต้องแก้ตามงานนี้ไหม",
];

const id = (text) => createHash("sha256").update(text).digest("hex").slice(0, 12);
/** ตัดคำที่ยกมาจากพี่กันกับโค้ดออก คำในนั้นไม่ใช่สถานะของงาน */
const plain = (line) => line.replace(/\*?"[^"]*"\*?/g, "").replace(/`[^`]*`/g, "");

/**
 * สิ่งที่ต้องแก้ (errors) กับสิ่งที่ต้องตอบ (items) ของชุดที่ staged อยู่
 * @param {string} root โฟลเดอร์รากของที่เก็บ
 */
export function review(root) {
  const git = (...args) =>
    execFileSync("git", ["-c", "core.quotepath=false", ...args], {
      cwd: root,
      encoding: "utf8",
      maxBuffer: 1 << 28,
      stdio: ["ignore", "pipe", "ignore"],
      windowsHide: true,
    });
  const lines = (text) => text.split(/\r?\n/).filter(Boolean);
  const staged = lines(git("diff", "--cached", "--name-only", "--no-renames", "--diff-filter=d"));
  const fresh = new Set(lines(git("diff", "--cached", "--name-only", "--no-renames", "--diff-filter=A")));
  const show = (file) => git("show", `:${file}`).split(/\r?\n/);
  const added = (file) =>
    git("diff", "--cached", "--no-renames", "-U0", "--", file)
      .split(/\r?\n/)
      .filter((l) => l.startsWith("+") && !l.startsWith("+++"))
      .map((l) => l.slice(1));

  const errors = [];
  const items = [];
  const ask = (text) => items.push({ key: id(text), ask: text });

  const bugs = staged.filter((f) => BUGS.test(f));
  const rows = bugs.flatMap(added).filter((l) => /^\|\s*\d/.test(l));
  if (staged.some((f) => CODE.test(f)) && !rows.length) errors.push("มีโค้ดใน commit นี้ แต่ไม่มีแถวใหม่หรือแถวที่แก้ใน docs/bugs");

  // แถวที่ยังไม่เสร็จต้องยืนยันว่ายังไม่เสร็จจริง
  for (const r of rows) {
    const cells = r.split("|").map((c) => c.trim());
    if (cells.some((c) => c.startsWith("⏳"))) ask(`BUGS ข้อ ${cells[1]} ยังเป็น ⏳ · ${cells[3]?.slice(0, 90)}`);
  }

  // รายงานที่ staged กับรายงานที่แถว BUGS รอบนี้ลิงก์ไป อ่านทั้งไฟล์ เพราะบรรทัดเก่าที่ลืมแก้ไม่อยู่ใน diff
  const linked = rows.flatMap((r) => [...r.matchAll(/\]\(\.\.\/(REPORT-[^)]+\.md)\)/g)].map((m) => `docs/${m[1]}`));
  const tracked = new Set(lines(git("ls-files", "docs")));
  const reports = new Set([...staged.filter((f) => WRITTEN.test(f)), ...linked.filter((f) => tracked.has(f))]);
  for (const f of reports) {
    // AUDIT กับ PLAN ยาวและมีข้อที่ยังไม่ทำเป็นร้อย ดูเฉพาะบรรทัดที่เพิ่มรอบนี้
    const text = /\/REPORT-/.test(f) ? show(f) : added(f);
    text.forEach((line) => {
      const l = plain(line);
      if (NOT_COMMITTED.test(l)) errors.push(`${f} เขียนว่ายังไม่ commit · ${line.trim().slice(0, 110)}`);
      else if (STALE.test(l)) ask(`${f} · ${line.trim().slice(0, 160)}`);
    });
  }

  // รายงานใหม่ต้องมีแถว BUGS ชี้ไป
  const news = staged.filter((f) => WRITTEN.test(f) && fresh.has(f));
  if (news.length) {
    const all = lines(git("ls-files", "docs/bugs"))
      .filter((f) => BUGS.test(f))
      .map((f) => show(f).join("\n"))
      .join("\n");
    for (const f of news) if (!all.includes(f.slice(5))) errors.push(`${f} เป็นไฟล์ใหม่ แต่ไม่มีแถว BUGS ลิงก์ไป`);
  }

  // จำนวนแถวในสารบัญ docs/BUGS.md ต้องเท่ากับของจริงในไฟล์ที่แก้
  if (bugs.length && tracked.has("docs/BUGS.md")) {
    const index = show("docs/BUGS.md");
    for (const f of bugs) {
      const cell = index.find((l) => l.startsWith("|") && l.includes(`(${f.slice(5)}) |`));
      const said = Number(cell?.split("|")[3]?.trim());
      const real = show(f).filter((l) => /^\|\s*\d/.test(l)).length;
      if (said !== real) errors.push(`docs/BUGS.md บอกว่า ${f.slice(10)} มี ${said || "ไม่ระบุ"} แถว ของจริง ${real} แถว`);
    }
  }

  // เอกสารที่แก้แล้วแต่ไม่ได้ใส่ใน commit
  const left = lines(git("status", "--porcelain", "-uall", "--", "docs", "CLAUDE.md", "README.md"))
    .filter((l) => l[1] !== " " && l.replace(/"$/, "").endsWith(".md"))
    .map((l) => l.slice(3).replace(/^"|"$/g, ""));
  for (const f of left) ask(`${f} แก้แล้วแต่ไม่ได้ใส่ใน commit นี้`);

  const tree = git("write-tree").trim();
  for (const q of QUESTIONS) items.push({ key: id(tree + q), ask: q });
  const seen = new Set();
  return { errors: [...new Set(errors)], items: items.filter((i) => !seen.has(i.key) && seen.add(i.key)) };
}

/** ที่เก็บคำตอบ อยู่ใน .git จึงไม่ขึ้นที่เก็บและไม่ค้างในรายชื่อไฟล์ */
export const answerFile = (root) => join(root, ".git", "docs-review.json");

/** คำตอบที่เขียนไว้ คีย์ → ข้อความ */
export function answers(root) {
  const f = answerFile(root);
  if (!existsSync(f)) return {};
  try {
    const list = JSON.parse(readFileSync(f, "utf8"));
    return Object.fromEntries(list.map((x) => [x.key, String(x.answer ?? "").trim()]));
  } catch {
    return {};
  }
}

/** คำตอบต้องเป็นภาษาไทยอย่างน้อย 10 ตัวอักษร คำว่า ok หรือขีดเปล่าไม่นับ */
export const answered = (text) => (String(text ?? "").match(/[ก-๙]/g) ?? []).length >= 10;

/** โปรเจกต์นี้ใช้ระบบ BUGS ไหม โปรเจกต์อื่นไม่ตรวจ */
export const usesBugs = (root) =>
  existsSync(join(root, "docs", "bugs")) && readdirSync(join(root, "docs", "bugs")).length > 0;
