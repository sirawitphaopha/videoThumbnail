// ตรวจแผนระบบ encode ว่าฟังก์ชัน 100 ข้อกับคำเคาะทุกข้อในรายงานมีชั้นที่ทำ ชั้นในตารางตรงกับหัวข้อ และไม่มีเลขซ้ำ (BUGS ข้อ 1061.1)
import { existsSync, readFileSync } from "node:fs";
import { orderIn, allowed } from "../../../../scripts/hooks/test-order-guard.mjs";
const D = new URL("../../../", import.meta.url);
const read = (p) => readFileSync(new URL(p, D), "utf8").replaceAll("\r\n", "\n");
const plan = read("PLAN-2026-12-23-ระบบ-encode.md"),
  rep = read("REPORT-2026-12-22-คุยระบบเข้ารหัสวิดีโอ.md");
const bad = [];
// ข้อที่ต้องมี · ฟังก์ชันจากตารางหัวข้อ 7 กับ 8 · คำเคาะหัวข้อ 1 · คำถามที่ตอบแล้วหัวข้อ 14 กับ 18
const func = [...rep.matchAll(/^\| ([78]\.\d+\.\d+) \|/gm)].map((m) => m[1]);
const said = [...rep.matchAll(/^\*\*(1\.\d+|14\.(?:9|10|13|14|16|17)\.\d+|18\.[23567]\.\d+)\*\*/gm)].map((m) => m[1]);
const cut = plan.split("## ฟังก์ชัน 100 ข้อกับคำเคาะ อยู่ชั้นไหน")[1] ?? "";
const got = [...cut.matchAll(/^\| ([\d. ]+) \|/gm)].flatMap((m) => m[1].trim().split(/\s+/));
if (func.length !== 100) bad.push(`ฟังก์ชันในรายงานนับได้ ${func.length} ข้อ`);
for (const id of [...func, ...said]) if (!got.includes(id)) bad.push(`ข้อ ${id} ยังไม่มีชั้น`);
for (const id of got) if (!func.includes(id) && !said.includes(id)) bad.push(`ข้อ ${id} ในแผนไม่มีในรายงาน`);
for (const id of new Set(got)) if (got.filter((x) => x === id).length > 1) bad.push(`ข้อ ${id} อยู่สองแถว`);
// เลขข้อรายงานที่แผนอ้าง ต้องมีจริง
const has = (id) => rep.includes(`**${id}**`) || new RegExp(`^#{2,3} ${id.replaceAll(".", "\\.")} `, "m").test(rep) || rep.includes(`| ${id} |`);
for (const m of plan.matchAll(/ร\.(\d+(?:\.\d+)*(?: \d+(?:\.\d+)+)*)/g)) for (const id of m[1].split(" ")) if (!has(id)) bad.push(`แผนอ้าง ร.${id} ที่ไม่มีในรายงาน`);
// ชั้นในตารางความคืบหน้ามีหัวข้อครบ
const steps = [...plan.split("## ความคืบหน้า")[1].split("\n## ")[0].matchAll(/^\| (\d\.\d) \|/gm)].map((m) => m[1]);
for (const s of steps) if (!new RegExp(`^### ชั้น ${s.replace(".", "\\.")} `, "m").test(plan) && !plan.includes(`- **${s}** `)) bad.push(`ชั้น ${s} ไม่มีหัวข้อ`);
// ไฟล์เดิมที่แผนอ้าง ต้องมีจริง
const root = new URL("../", D);
const roots = ["", "src/", "src/lib/", "src/pages/", "src/components/", "src-tauri/src/", "scripts/", "docs/"];
const reuse = plan.split("## ของเดิมที่ใช้ซ้ำ")[1].split("\n## ")[0] + plan.split("### ไฟล์กลาง แชทหลักแก้คนเดียว")[1].split("\n## ")[0];
for (const m of reuse.matchAll(/`([\w./-]+(?:\/|\.(?:rs|tsx?|css|json|toml|lock|html)))`/g))
  if (!roots.some((r) => existsSync(new URL(r + m[1], root))) && !existsSync(new URL("src-tauri/" + m[1], root))) bad.push(`ไม่เจอไฟล์ ${m[1]}`);
// ทุกชั้นที่มีหน้าจอมีสคริปต์ตรวจจอ ชื่อไม่ชนกับของเดิม (BUGS ข้อ 1061.6)
const rows = [...plan.matchAll(/^\| (\d\.\d)(?: ถึง (\d\.\d))? \| `(check-[\w-]+\.mjs)` \|/gm)];
const seen = steps.filter((s) => rows.some((r) => s === r[1] || (r[2] && s >= r[1] && s <= r[2])));
for (const s of steps) if (!["0.1", "1.1"].includes(s) && !seen.includes(s)) bad.push(`ชั้น ${s} ไม่มีสคริปต์ตรวจจอ`);
for (const r of rows) {
  if (rows.filter((x) => x[3] === r[3]).length > 1) bad.push(`สคริปต์ ${r[3]} ซ้ำสองชั้น`);
  if (/⬜/.test(plan.match(new RegExp(`^\\| ${r[1].replace(".", "\\.")} \\|.*$`, "m"))?.[0] ?? "") && existsSync(new URL("scripts/" + r[3], root)))
    bad.push(`ชั้น ${r[1]} ยังไม่ทำ แต่มี scripts/${r[3]} อยู่แล้ว ชื่อชนกับของเดิม`);
}
if (!/24 เฟรมต่อวินาทีพอดี ยาว 60 วินาที รวม 1,440 เฟรม/.test(plan)) bad.push("ไม่มีไฟล์เทส 1 นาที");
// ประโยคที่ให้พี่กันวาง ตัวบังคับเทสต้องอ่านเป็นคำสั่งตอนนอน และชื่อผู้ช่วยต้องตรงรูปที่อนุญาต
const say = plan.split("```text\n")[1].split("\n```")[0];
if (orderIn(say) !== "night" || !allowed("commit", { id: "night", at: Date.now() }, { committed: Date.now() + 1 })) bad.push(`ตัวบังคับเทสอ่านประโยคสั่งงานเป็น ${orderIn(say)}`);
const pat = new RegExp(JSON.parse(plan.split("```json\n")[1].split("\n```")[0]).descriptionPattern, "u");
for (const n of ["encode ชั้น 1.2 หน้าจอ", "encode ชั้น 1.1 Rust", "encode ชั้น 2.4 ตัวตรวจ"]) if (!pat.test(n)) bad.push(`ชื่อผู้ช่วย ${n} ไม่ผ่าน`);
if (pat.test("หาไฟล์ทั่วไป")) bad.push("รูปแบบชื่อผู้ช่วยหลวมไป");
console.log(bad.length ? `ไม่ครบ ${bad.length} จุด\n  ${bad.join("\n  ")}` : `ครบ · ฟังก์ชัน ${func.length} ข้อ คำเคาะ ${said.length} ข้อ ชั้น ${steps.length} ชั้น สคริปต์ตรวจจอ ${rows.length} ตัว`);
process.exit(bad.length ? 1 : 0);
