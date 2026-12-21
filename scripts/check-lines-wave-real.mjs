// ตัวตรวจในโปรแกรมจริง หัวข้อบรรทัดโค้ดในหน้าตั้งค่า (BUGS ข้อ 160) กับรูปคลื่นในหน้าบิตเรตเสียงกับเพลงยาว (BUGS ข้อ 163.6)
// ใช้: เปิด scripts/dev-app.ps1 ก่อน แล้ว node scripts/check-lines-wave-real.mjs
// เพลงยาว D:\dev\tmp\ชั้นเทสไฟล์ค้าง\เพลงยาว.wav (เสียงชมพู 40 นาที สร้างด้วย ffmpeg) · อ่านอย่างเดียว
import { existsSync, readFileSync } from "node:fs";
// เลขรุ่นปัจจุบันอ่านจาก package.json ไม่เขียนตายตัว ขยับรุ่นแล้วไม่ต้องแก้ตัวตรวจ
const VER = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8").replace(/\r\n/g, "\n"),
).version;
const VER_RE = new RegExp(VER.split(".").join("\\."));
import { connect, sleep } from "./lib/cdp-client.mjs";

const SONG = "D:\\dev\\tmp\\ชั้นเทสไฟล์ค้าง\\เพลงยาว.wav";
const c = await connect();
const q = (js) => c.evaluate(`(async () => { ${js} })()`);
let pass = 0,
  fail = 0;
const check = (name, ok, info = "") => {
  if (ok) {
    pass++;
    console.log("✅ " + name + (info ? "  ·  " + info : ""));
  } else {
    fail++;
    console.log("❌ " + name + (info ? "  →  " + info : ""));
  }
};
const waitFor = async (js, ms) => {
  const t = Date.now();
  while (Date.now() - t < ms) {
    if (await q(js).catch(() => false)) return Date.now() - t;
    await sleep(200);
  }
  return -1;
};
const nav = (t) =>
  q(
    `[...document.querySelectorAll("[data-navbar] button")].find((x) => x.querySelector(".navtxt")?.textContent.trim() === ${JSON.stringify(t)})?.click(); return 1;`,
  );

// ---------- 160 หัวข้อบรรทัดโค้ด ----------
await nav("ตั้งค่า");
await sleep(600);
await q(
  `[...document.querySelectorAll("button,a,li")].filter((x) => !x.closest("[data-navbar]")).find((x) => x.textContent.trim() === "บรรทัดโค้ด")?.click(); return 1;`,
);
const t = await waitFor(
  "return !!document.querySelector('[data-lines-chart] path') && !document.querySelector('[data-lines-empty]');",
  30000,
);
// รายชื่อกลุ่มอยู่ในกล่องตัวกรอง กดเปิดก่อนนับ แล้วกดปิด
const filterBtn = () => q("document.querySelector('[data-lines-filterbtn]')?.click(); return 1;");
await filterBtn();
await sleep(400);
const info = await q(`const last = document.querySelector('[data-lines-last]')?.innerText.replace(/\\s+/g, ' ') ?? '';
  return { last: last.slice(0, 160), paths: document.querySelectorAll('[data-lines-chart] path').length, groups: document.querySelectorAll('[data-lines-group]').length, rows: document.querySelectorAll('[data-lines] table tbody tr, [data-lines-table] tbody tr, table tbody tr').length };`);
await filterBtn();
check(
  "160 โปรแกรมจริง หัวข้อบรรทัดโค้ดขึ้นตัวเลขสรุป กราฟ และกลุ่ม",
  t >= 0 && /[0-9]/.test(info.last) && info.paths > 0 && info.groups >= 9,
  JSON.stringify(info),
);
check(
  `160 โปรแกรมจริง ตัวเลขล่าสุดเป็นรุ่น ${VER}`,
  VER_RE.test(info.last) ||
    VER_RE.test(await q("return document.querySelector('[data-lines]')?.innerText ?? document.body.innerText;")),
  info.last,
);

// ---------- 163.6 รูปคลื่นในหน้าบิตเรตเสียง เพลงยาว ----------
if (existsSync(SONG)) {
  await q("localStorage.removeItem('br-wave-fold'); localStorage.removeItem('br-ov-fold'); return 1;");
  await nav("บิตเรต");
  await sleep(800);
  const t0 = Date.now();
  await q(`window.__brnOpen(${JSON.stringify(SONG)}, "a0"); return 1;`);
  const plot = await waitFor("return !!document.querySelector('[data-brnplot]');", 180000);
  const wave = await waitFor(
    "return document.querySelector('[data-brnwavecv]')?.dataset.brnwavecv === 'ready';",
    180000,
  );
  const secs = ((Date.now() - t0) / 1000).toFixed(1);
  const ink = await q(
    "const cv = document.querySelector('[data-brnwavecv]'); if (!cv) return -1; const g = cv.getContext('2d'), d = g.getImageData(Math.round(cv.width * 0.3), 0, Math.round(cv.width * 0.4), cv.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200 && d[i] < 200) n++; return n;",
  );
  const msg = await q("return document.querySelector('[data-brnwavemsg]')?.textContent ?? '';");
  check(
    "163.6 เพลงยาว 40 นาที หน้าบิตเรตขึ้นกราฟและรูปคลื่นวาดคลื่นจริง",
    plot >= 0 && wave >= 0 && ink > 500,
    `${secs} วินาที จุดหมึก ${ink} ${msg}`,
  );
} else check("163.6 เพลงยาว", false, "ไม่มีไฟล์ " + SONG);
console.log(`ผ่าน ${pass} จาก ${pass + fail} ข้อ`);
c.close();
process.exit(fail ? 1 : 0);
