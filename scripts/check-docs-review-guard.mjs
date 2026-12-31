// ตัวตรวจของตัวบังคับตรวจทานเอกสารก่อน commit (BUGS ข้อ 1504.2) · ลองในที่เก็บ git ชั่วคราว ไม่แตะของจริง
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const guard = join(here, "hooks", "docs-review-guard.mjs");
const list = resolve(here, "docs-review.mjs");
const box = mkdtempSync(join(tmpdir(), "docs-review-"));
const git = (...a) => execFileSync("git", a, { cwd: box, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
const put = (file, text) => {
  mkdirSync(dirname(join(box, file)), { recursive: true });
  writeFileSync(join(box, file), text);
};
const run = (command, cwd = box) => {
  const r = spawnSync("node", [guard], { input: JSON.stringify({ tool_input: { command }, cwd }), encoding: "utf8" });
  return { stop: r.status === 2, said: r.stderr };
};
/** ตอบทุกข้อในแบบฟอร์มด้วยข้อความที่ให้ */
const answer = (text) => {
  spawnSync("node", [list], { cwd: box });
  const f = join(box, ".git", "docs-review.json");
  const form = JSON.parse(readFileSync(f, "utf8"));
  writeFileSync(f, JSON.stringify(form.map((i) => ({ ...i, answer: text }))));
};

let good = 0;
let bad = 0;
const want = (name, ok) => {
  if (ok) good++;
  else bad++;
  console.log(`${ok ? "✅" : "❌"} ${name}`);
};
const REAL = "เปิดอ่านแล้ว ยังเป็นจริงตามนี้";
const index = (n) =>
  `| ช่วงข้อ | ไฟล์ | จำนวนแถว |\n|---|---|---|\n| 1 ถึง 99 | [docs/bugs/BUGS-001-099.md](bugs/BUGS-001-099.md) | ${n} |\n`;
const HEAD = "| ข้อ | วันที่ | เรื่อง | คำพี่กัน | ที่ไหน | สถานะ |\n|---|---|---|---|---|---|\n";
const row = (n, state) => `| ${n} | วันนี้ | เรื่องที่ ${n} | *"ทำ"* | หน้า | ${state} |\n`;

try {
  git("init", "-q");
  git("config", "user.email", "t@example.com");
  git("config", "user.name", "t");
  git("config", "core.autocrlf", "false");
  put("docs/BUGS.md", index(1));
  put("docs/bugs/BUGS-001-099.md", HEAD + row(1, "✅ เสร็จ"));
  put("src/a.ts", "1");
  git("add", ".");
  git("commit", "-qm", "x");

  want("คำสั่งอื่นผ่าน", !run("git status").stop);
  want("คำว่า commit ในเนื้อไฟล์ที่เขียน ไม่นับ", !run("cat > a.md <<'E'\ngit commit -F x\nE\nls").stop);
  want("commit หลังเนื้อไฟล์ ยังนับ", run("cat > a.md <<'E'\nx\nE\ngit commit -F x").stop);
  want("git commit-tree ไม่นับ", !run("git commit-tree abc").stop);

  put("src/a.ts", "2");
  git("add", "src/a.ts");
  answer(REAL);
  want("มีโค้ดแต่ไม่จด BUGS กันไว้", run("git commit -F m.txt").said.includes("ไม่มีแถวใหม่"));

  put("docs/bugs/BUGS-001-099.md", HEAD + row(1, "✅ เสร็จ") + row(2, "✅ เสร็จ"));
  git("add", "docs/bugs");
  answer(REAL);
  want("จำนวนแถวในสารบัญไม่ตรง กันไว้", run("git commit -F m.txt").said.includes("ของจริง 2 แถว"));

  put("docs/BUGS.md", index(2));
  git("add", "docs/BUGS.md");
  want("ยังไม่ตอบ กันไว้", run("git commit -F m.txt").stop);
  answer("ok");
  want("ตอบว่า ok ไม่นับ", run("git commit -F m.txt").stop);
  answer(REAL);
  want("ตอบครบ ผ่าน", !run("git commit -F m.txt").stop);
  want("เรียกผ่าน git -C จากโฟลเดอร์อื่น ผ่านด้วยชุดเดียวกัน", !run(`git -C "${box}" commit -F m.txt`, here).stop);
  want("add กับ commit ในคำสั่งเดียว กันไว้", run("git add . && git commit -F m.txt").said.includes("แยก git add"));
  want("commit -a กันไว้", run("git commit -a -F m.txt").said.includes("แยก git add"));

  put("src/a.ts", "3");
  git("add", "src/a.ts");
  want("ของใน commit เปลี่ยน ต้องตอบคำถามใหม่", run("git commit -F m.txt").said.includes("ต้องตอบ"));

  put("docs/REPORT-1.md", "# รายงาน\n\nBUGS ข้อ 2 · ยังไม่ commit\n");
  git("add", "docs/REPORT-1.md");
  answer(REAL);
  const fresh = run("git commit -F m.txt").said;
  want("รายงานเขียนว่ายังไม่ commit กันไว้", fresh.includes("เขียนว่ายังไม่ commit"));
  want("รายงานใหม่ไม่มีแถวลิงก์ไป กันไว้", fresh.includes("ไม่มีแถว BUGS ลิงก์ไป"));

  put("docs/REPORT-1.md", '# รายงาน\n\nพี่กันถาม *"ยังไม่ commit เหรอ"*\n- ตัวตรวจยังไม่ได้รัน\n');
  put("docs/bugs/BUGS-001-099.md", HEAD + row(1, "✅ เสร็จ") + row(2, "✅ [รายงาน](../REPORT-1.md)"));
  git("add", "docs");
  const old = run("git commit -F m.txt").said;
  want("คำที่ยกจากพี่กันไม่นับ", !old.includes("เขียนว่ายังไม่ commit"));
  want("บรรทัดยังไม่ได้รันในรายงาน ต้องตอบ", old.includes("ตัวตรวจยังไม่ได้รัน"));
  put("docs/REPORT-1.md", "# รายงาน\n\nเทสงานที่ยังไม่ commit ด้วย\n- ตัวตรวจยังไม่ได้รัน\n");
  git("add", "docs");
  want("งานที่ยังไม่ commit เป็นขอบเขต ไม่กัน", !run("git commit -F m.txt").said.includes("เขียนว่ายังไม่ commit"));
  answer(REAL);
  want("ยืนยันแล้วผ่าน", !run("git commit -F m.txt").stop);
  git("commit", "-qm", "y");

  // แบบที่หลุดจริงใน commit ab590ada รายงานไม่ได้แก้รอบนี้ แต่แถว BUGS ที่แก้ลิงก์ไป
  put("docs/bugs/BUGS-001-099.md", HEAD + row(1, "✅ เสร็จ") + row(2, "✅ ผ่านแล้ว [รายงาน](../REPORT-1.md)"));
  git("add", "docs");
  rmSync(join(box, ".git", "docs-review.json"), { force: true });
  want("รายงานเก่าที่แถวรอบนี้ลิงก์ไป ตรวจด้วย", run("git commit -F m.txt").said.includes("ตัวตรวจยังไม่ได้รัน"));

  put("docs/bugs/BUGS-001-099.md", HEAD + row(1, "✅ เสร็จ") + row(2, "⏳ กำลังทำ"));
  git("add", "docs");
  want("แถวที่ยัง ⏳ ต้องตอบ", run("git commit -F m.txt").said.includes("ข้อ 2 ยังเป็น ⏳"));
  put("docs/BUGS.md", index(2) + "\nแก้เพิ่ม\n");
  want("เอกสารที่แก้แล้วไม่ได้ใส่ ต้องตอบ", run("git commit -F m.txt").said.includes("ไม่ได้ใส่ใน commit"));

  rmSync(join(box, "docs"), { recursive: true });
  want("โปรเจกต์ที่ไม่มี docs/bugs ไม่ตรวจ", !run("git commit -F m.txt").stop);
} finally {
  rmSync(box, { recursive: true, force: true });
}
console.log(`ผ่าน ${good} จาก ${good + bad} ข้อ`);
process.exitCode = bad ? 1 : 0;
