// ซับภาพที่ไฟล์เสียต้องบอกจำนวนภาพที่หาย และส่งออก PGS ตอนฟอนต์ขาดต้องเตือนก่อน ในโปรแกรมจริง (BUGS ข้อ 1526 · รายงานตรวจรอบ 2 ข้อ 14 19 20)
// ใช้: เปิด scripts/dev-app.ps1 ก่อน แล้ว node scripts/check-broken-subs-real.mjs [โฟลเดอร์เก็บภาพ]
// ไฟล์ทดสอบทำเองในโฟลเดอร์ชั่วคราวจาก test-media/สร้าง/ocr/th-480.idx ไม่กดส่งออกจริง จบแล้วลบเอง
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { connect, sleep } from "./lib/cdp-client.mjs";

const DIR = "D:\\dev\\tmp\\ชั้นเทสซับเสีย",
  SRC = resolve("test-media/สร้าง/ocr"),
  shots = process.argv[2],
  MISSING = "ZZ ไม่มีฟอนต์นี้";
rmSync(DIR, { recursive: true, force: true });
mkdirSync(DIR, { recursive: true });
const idx = readFileSync(join(SRC, "th-480.idx"), "utf8"),
  sub = readFileSync(join(SRC, "th-480.sub"));
const starts = [...idx.matchAll(/^timestamp: .*filepos: (\w+)/gm)].map((m) => parseInt(m[1], 16));
// ตัดท้ายไฟล์ตรงต้นภาพที่หก เหลือห้าภาพที่อ่านได้ · ภาษาแรกว่าง ภาพอยู่ภาษาที่สอง
const good = 5,
  lost = starts.length - good;
writeFileSync(join(DIR, "ขาดท้าย.idx"), idx.replace(/^id: .*$/m, "id: en, index: 0\n$&"));
writeFileSync(join(DIR, "ขาดท้าย.sub"), sub.subarray(0, starts[good]));
writeFileSync(
  join(DIR, "ฟอนต์ขาด.ass"),
  `[Script Info]
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,${MISSING},72,&H00FFFFFF,&H000000FF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,3,0,2,10,10,40,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,0:00:01.00,0:00:03.00,Default,,0,0,0,,ทดสอบฟอนต์ที่ขาด
`,
);

const c = await connect();
const q = (js) => c.evaluate(`(async () => { ${js} })()`);
let pass = 0,
  fail = 0;
const check = (name, ok, info = "") => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "✅" : "❌"} ${name}${ok ? "" : `  ${JSON.stringify(info)}`}`);
};
const until = async (js, ms = 30000) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(200)) {
    const got = await q(js).catch(() => null);
    if (got) return got;
  }
  return null;
};
const press = (name) =>
  q(
    `const b = [...document.querySelectorAll("button")].find((x) => x.offsetParent && x.innerText.trim() === ${JSON.stringify(name)}); b?.click(); return !!b;`,
  );
const open = async (file) => {
  await q("window.__subClear(); return 1;");
  await sleep(400);
  await q(`window.__subOpen(${JSON.stringify(join(DIR, file))}); return 1;`);
};
try {
  await q(
    "[...document.querySelectorAll('[data-navbar] button')].find((b) => b.querySelector('.navtxt')?.textContent.trim() === 'ซับไตเติล')?.click(); return 1;",
  );
  await c.ready("__subClear");

  await open("ขาดท้าย.idx");
  const count = await until(
    "const t = document.querySelector('[data-simg-count]')?.innerText ?? ''; return /จาก \\d+ ภาพ/.test(t) ? t : null;",
    90000,
  );
  check("ภาษาแรกว่าง ยังเปิดซับของภาษาถัดไปได้", count?.includes(`จาก ${good} ภาพ`), count);
  check("ตัวดูซับบอกจำนวนภาพที่อ่านไม่ได้", count?.includes(`อ่านจากไฟล์ไม่ได้อีก ${lost} ภาพ`), count);
  if (shots) await c.shot(join(shots, "ซับภาพขาดท้าย.png"), "[data-simg-count]", 16);

  for (let n = 0; n < 2; n++) {
    await until("return !!document.querySelector('[data-ocr-open], [data-ocr-other-open]');");
    for (const pick of ["[data-ocr-open]", "[data-ocr-other-open]"])
      if (await q(`return !!document.querySelector('${pick}');`)) await c.click(pick);
    if (
      await until(
        "return window.__ocrJob.get().path.includes('ขาดท้าย') && window.__ocrJob.get().rows.length > 0;",
        6000,
      )
    )
      break;
  }
  const said = await until("return document.querySelector('[data-ocr-broken]')?.innerText;", 15000);
  check("หน้า OCR บอกว่าไฟล์เสียกี่ภาพ", said?.includes(`ไฟล์ซับเสีย ${lost} ภาพ`), said);
  if (shots) await c.shot(join(shots, "หน้า-OCR-ซับเสีย.png"), "[data-ocr-broken]", 40);

  await q(
    "[...document.querySelectorAll('[data-navbar] button')].find((b) => b.querySelector('.navtxt')?.textContent.trim() === 'ซับไตเติล')?.click(); return 1;",
  );
  await open("ฟอนต์ขาด.ass");
  await until(
    "return [...document.querySelectorAll('button')].some((b) => b.offsetParent && b.innerText.trim() === 'แก้ซับ');",
  );
  await press("แก้ซับ");
  await until("return !!document.querySelector('[data-se-saveas]');");
  await c.click("[data-se-saveas]");
  await until("return !!document.querySelector('[data-se-saveas-dlg]');");
  await press("PGS ภาพ");
  const warn = await until(
    "const t = document.querySelector('[data-pgs-warn]')?.innerText ?? ''; return t.includes('ไม่พบฟอนต์') ? t : null;",
    20000,
  );
  check("หน้าต่างส่งออก PGS เตือนชื่อฟอนต์ที่ขาดก่อนกด", warn?.includes(MISSING), warn);
  if (shots) await c.shot(join(shots, "ส่งออก-PGS-ฟอนต์ขาด.png"), "[data-pgs-warn]", 16);
} catch (e) {
  check("ไปจนจบ", false, String(e));
} finally {
  await c.key("Escape");
  await sleep(300);
  await q("window.__subClear(); return 1;").catch(() => {});
  rmSync(DIR, { recursive: true, force: true });
  c.close?.();
}
console.log(`\nผ่าน ${pass} จาก ${pass + fail} ข้อ`);
process.exit(fail ? 1 : 0);
