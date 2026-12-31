// ตรวจทานเอกสารก่อน commit (BUGS ข้อ 1504.2) · git add ให้ครบก่อน แล้วรัน node scripts/docs-review.mjs
// พิมพ์สิ่งที่ต้องแก้กับสิ่งที่ต้องตอบ แล้วเขียนแบบฟอร์มลง .git/docs-review.json · เปิดเอกสารดูจริงก่อนเขียนคำตอบทีละข้อ
// บรรทัดเดิมที่ตอบไว้แล้วไม่ต้องตอบซ้ำ คำถามสี่ข้อท้ายต้องตอบใหม่ทุกครั้งที่ของใน commit เปลี่ยน
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { answered, answerFile, answers, review } from "./lib/docs-review.mjs";

const root = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8", windowsHide: true }).trim();
const { errors, items } = review(root);
const old = answers(root);
const form = items.map((i) => ({ ...i, answer: old[i.key] ?? "" }));
writeFileSync(answerFile(root), JSON.stringify(form, null, 2) + "\n");

const open = form.filter((i) => !answered(i.answer));
for (const e of errors) console.log(`❌ ต้องแก้ ${e}`);
for (const i of open) console.log(`❓ ${i.key} ${i.ask}`);
console.log(
  errors.length || open.length
    ? `ต้องแก้ ${errors.length} เรื่อง ต้องตอบ ${open.length} จาก ${form.length} ข้อ ที่ .git/docs-review.json`
    : `✅ ตรวจทานเอกสารครบ ${form.length} ข้อ`,
);
process.exitCode = errors.length || open.length ? 1 : 0;
