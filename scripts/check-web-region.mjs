// ตัวตรวจ ลากกรอบในหน้าต่างเว็บ ต้องได้ทั้งป้ายและค่าของแต่ละบรรทัด (BUGS ข้อ 571.8.7)
// เอาโค้ดลากกรอบตัวจริง REGION_JS จาก src-tauri/src/app/javmeta/webview_js.rs มารันใน Playwright
// กับหน้าตัวอย่างที่เขียนแบบหน้าเรื่องของ JavBus (<p><span class="header">ป้าย</span> ค่า</p>) แล้วลากเมาส์จริง
// ไม่ต้องเปิดโปรแกรม ไม่ต่อเน็ต · PLAYWRIGHT_BROWSERS_PATH=0 node scripts/check-web-region.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");

const src = readFileSync(new URL("../src-tauri/src/app/javmeta/webview_js.rs", import.meta.url), "utf8");
const m = src.match(/pub\(super\) const REGION_JS: &str = r#"([\s\S]*?)"#;/);
if (!m) {
  console.log("❌ หา REGION_JS ในไฟล์ไม่เจอ");
  process.exit(1);
}
const REGION_JS = m[1];

// หน้าตัวอย่างแบบ JavBus ไม่มีชื่อหรือรูปจริง
const HTML = `<!doctype html><html><head><title>ตัวอย่าง</title><meta charset="utf-8"></head><body style="margin:0;font:14px sans-serif">
<h3 style="margin:10px">ABC-123 ชื่อเรื่องตัวอย่าง</h3>
<div class="info" style="position:absolute;left:40px;top:60px;width:300px">
<p><span class="header">識別碼:</span> <span>ABC-123</span></p>
<p><span class="header">發行日期:</span> 2026-07-31</p>
<p><span class="header">長度:</span> 120分鐘</p>
<p><span class="header">導演:</span> <a href="/director/x">ผู้กำกับ</a></p>
<p><span class="header">製作商:</span> <a href="/studio/x">ค่ายตัวอย่าง</a></p>
</div>
<div style="position:absolute;left:500px;top:60px">นอกกรอบ ไม่ควรติดมา</div>
</body></html>`;

let pass = 0,
  fail = 0;
const check = (ok, msg) => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "✅" : "❌"} ${msg}`);
};

const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 900, height: 500 } });
await p.setContent(HTML);
await p.evaluate(REGION_JS);
const box = await p.evaluate(() => {
  const r = document.querySelector(".info").getBoundingClientRect();
  return { x: r.left, y: r.top, w: r.width, h: r.height };
});
await p.mouse.move(box.x - 5, box.y - 5);
await p.mouse.down();
await p.mouse.move(box.x + box.w + 5, box.y + box.h + 5, { steps: 8 });
await p.mouse.up();
await p.waitForTimeout(200);
const title = await p.title();
await b.close();

const pre = "__MK_JAV_REGION__:";
check(title.startsWith(pre), `ลากแล้วส่งผลผ่านชื่อหน้า (${title.slice(0, 30)}…)`);
let got = { text: "", links: [] };
try {
  got = JSON.parse(title.slice(pre.length));
} catch {
  /* ผลไม่ใช่ JSON ข้อถัดไปแดงเอง */
}
const t = got.text || "";
for (const [label, value] of [
  ["識別碼:", "ABC-123"],
  ["發行日期:", "2026-07-31"],
  ["長度:", "120分鐘"],
  ["導演:", "ผู้กำกับ"],
  ["製作商:", "ค่ายตัวอย่าง"],
]) {
  check(t.includes(`${label} ${value}`), `ได้ป้ายพร้อมค่า "${label} ${value}"`);
}
check(t.indexOf("識別碼") < t.indexOf("發行日期") && t.indexOf("發行日期") < t.indexOf("製作商"), "เรียงตามลำดับในหน้า");
check(!t.includes("นอกกรอบ"), "ไม่เก็บข้อความนอกกรอบ");
check((t.match(/ABC-123/g) || []).length === 1, "บรรทัดเดียวกันไม่ซ้ำ (รหัสขึ้นครั้งเดียว)");
check((got.links || []).includes("ค่ายตัวอย่าง"), "ลิงก์ในกรอบยังเก็บแยกเหมือนเดิม");
console.log(`\nข้อความที่ได้: ${t}\nผ่าน ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
