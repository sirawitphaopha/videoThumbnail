// ปุ่มอ่านทั้งหน้าในหน้าต่างเว็บ อ่านครบทุกช่องที่หน้าเว็บมี (BUGS ข้อ 987.8 เดิมไม่เคยอ่านความยาวหนัง)
// เอาโค้ดอ่านตัวจริง GRAB_JS จาก src-tauri/src/app/javmeta/webview_js.rs มารันกับหน้าตัวอย่างที่เขียนตามโครงของแต่ละเว็บ
// ดักทุกคำขอไว้ ไม่ต่อเน็ต ไม่ต้องเปิดโปรแกรม · PLAYWRIGHT_BROWSERS_PATH=0 node scripts/check-web-grab.mjs
import { readFileSync } from "node:fs";
process.env.PLAYWRIGHT_BROWSERS_PATH ??= "0";
const { chromium } = await import("playwright");

const src = readFileSync(new URL("../src-tauri/src/app/javmeta/webview_js.rs", import.meta.url), "utf8");
const GRAB_JS = src.match(/pub\(super\) const GRAB_JS: &str = r#"([\s\S]*?)"#;/)?.[1];
if (!GRAB_JS) {
  console.log("❌ หา GRAB_JS ในไฟล์ไม่เจอ");
  process.exit(1);
}

const item = (id, label, body) =>
  `<div id="${id}" class="item"><table><tbody><tr><td class="header">${label}</td>${body}</tr></tbody></table></div>`;
const row = (k, v) => `<p><span class="header">${k}</span> ${v}</p>`;
const block = (k, v) => `<div class="panel-block"><strong>${k}</strong> <span class="value">${v}</span></div>`;
const PAGES = {
  JavLibrary: [
    "https://www.javlibrary.com/en/test.html",
    `<div id="video_title"><a href="#">TEST-001 ชื่อเรื่อง</a></div>
${item("video_id", "ID:", '<td class="text">TEST-001</td>')}
${item("video_date", "Release Date:", '<td class="text">2021-12-07</td>')}
${item("video_length", "Length:", '<td><span class="text">120</span> min(s)</td>')}
${item("video_director", "Director:", '<td class="text"><span class="director"><a>ผู้กำกับ</a></span></td>')}
${item("video_maker", "Maker:", '<td class="text"><span class="maker"><a>ค่าย</a></span></td>')}`,
  ],
  JavBus: [
    "https://www.javbus.com/TEST-001",
    `<h3>TEST-001 ชื่อเรื่อง</h3><div class="info">${row("識別碼:", "<span>TEST-001</span>")}${row("發行日期:", "2021-12-07")}${row("長度:", "120分鐘")}${row("導演:", "<a>ผู้กำกับ</a>")}${row("製作商:", "<a>ค่าย</a>")}</div>`,
  ],
  "JavBus อังกฤษ": [
    "https://www.javbus.com/en/TEST-001",
    `<h3>TEST-001 ชื่อเรื่อง</h3><div class="info">${row("ID:", "<span>TEST-001</span>")}${row("Release Date:", "2021-12-07")}${row("Length:", "120min")}${row("Director:", "<a>ผู้กำกับ</a>")}${row("Studio:", "<a>ค่าย</a>")}</div>`,
  ],
  JavDB: [
    "https://javdb.com/v/test",
    `<div class="video-detail"><strong class="current-title">ชื่อเรื่อง</strong></div><nav class="movie-panel-info">${block("番號:", "TEST-001")}${block("日期:", "2021-12-07")}${block("時長:", "120 分鍾")}${block("導演:", "<a>ผู้กำกับ</a>")}${block("片商:", "<a>ค่าย</a>")}</nav>`,
  ],
  "JavDB อังกฤษ": [
    "https://javdb.com/v/test?locale=en",
    `<div class="video-detail"><strong class="current-title">ชื่อเรื่อง</strong></div><nav class="movie-panel-info">${block("ID:", "TEST-001")}${block("Released Date:", "2021-12-07")}${block("Duration:", "120 minute(s)")}${block("Director:", "<a>ผู้กำกับ</a>")}${block("Maker:", "<a>ค่าย</a>")}</nav>`,
  ],
};

let pass = 0,
  fail = 0;
const b = await chromium.launch();
const p = await b.newPage();
await p.route("**/*", (r) => {
  const hit = Object.values(PAGES).find(([u]) => u === r.request().url());
  return hit
    ? r.fulfill({ contentType: "text/html; charset=utf-8", body: `<!doctype html><title>ตัวอย่าง</title>${hit[1]}` })
    : r.abort();
});
for (const [name, [url]] of Object.entries(PAGES)) {
  await p.goto(url);
  await p.evaluate(GRAB_JS);
  const got = JSON.parse((await p.title()).replace(/^__MK_JAV__:/, ""));
  const want = { code: "TEST-001", releaseDate: "2021-12-07", director: "ผู้กำกับ", studio: "ค่าย" };
  const bad = Object.keys(want).filter((k) => got[k] !== want[k]);
  if (!/^120\D*$/.test(got.runtime ?? "")) bad.push("runtime");
  if (bad.length) fail++;
  else pass++;
  console.log(
    `${bad.length ? "❌" : "✅"} ${name} อ่านรหัส วันวางขาย ความยาว ผู้กำกับ ค่าย ครบ  ${JSON.stringify(got.runtime)} ${bad.join()}`,
  );
}
await b.close();
console.log(`\nผ่าน ${pass} จาก ${pass + fail} ข้อ`);
process.exit(fail ? 1 : 0);
