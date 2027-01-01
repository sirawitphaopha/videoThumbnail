// ตัวตรวจว่างาน OCR ที่ทำค้างไว้กลับมาครบ ในโปรแกรมจริง (BUGS ข้อ 1525 · รายงานตรวจรอบ 2 ข้อ 1)
// โหลดหน้าใหม่ · แก้ข้อมูลในไฟล์หนัง · เปลี่ยนชื่อไฟล์เองใน Explorer · วางหนังคนละเรื่องในชื่อเดิม ต้องไม่หยิบงานเก่ามาใส่
// ใช้: เปิด scripts/dev-app.ps1 ก่อน แล้ว node scripts/check-ocr-keep-real.mjs
// หนังทดสอบทำเองใน test-media/ชั้นเทสงาน OCR ค้าง จาก test-media/สร้าง/ocr/th.sup จบแล้วลบหนังกับงานที่เก็บไว้ของหนังทดสอบ
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { connect, sleep } from "./lib/cdp-client.mjs";

const ROOT = resolve("test-media/ชั้นเทสงาน OCR ค้าง"),
  SUP = resolve("test-media/สร้าง/ocr/th.sup"),
  TOOLS = resolve("src-tauri/tools"),
  SHOTS = process.env.SHOTS,
  WORK = join(process.env.LOCALAPPDATA ?? "", "com.pkh.medikammer", "ocr-work");
const run = (tool, args) => execFileSync(join(TOOLS, `${tool}.exe`), args, { windowsHide: true });
/** ลบงานที่เก็บไว้ของหนังทดสอบเท่านั้น ของจริงไม่แตะ */
function forget() {
  for (const name of existsSync(WORK) ? readdirSync(WORK).filter((f) => f.endsWith(".work")) : []) {
    const file = join(WORK, name);
    if (JSON.parse(readFileSync(file, "utf8").split("\n")[0]).path.startsWith(ROOT)) rmSync(file);
  }
}
rmSync(ROOT, { recursive: true, force: true });
mkdirSync(ROOT, { recursive: true });
const film = join(ROOT, "หนังซับภาพ.mkv"),
  other = join(ROOT, "คนละเรื่อง.mkv"),
  renamed = join(ROOT, "ชื่อใหม่.mkv"),
  base = join(ROOT, "ภาพ.mkv");
run("ffmpeg", "-v error -y -nostdin -f lavfi -i mandelbrot=s=640x360:r=25 -t 5 -c:v libx264".split(" ").concat(base));
run("mkvmerge", ["-q", "-o", film, base, SUP]);
// จำนวนภาพซับเท่ากัน แต่ขึ้นคนละเวลา
run("mkvmerge", ["-q", "-o", other, base, "--sync", "0:2500", SUP]);

const c = await connect();
const q = (js) => c.evaluate(`(async () => { ${js} })()`);
let pass = 0,
  fail = 0;
const check = (name, ok, note = "") => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "✅" : "❌"} ${name}${ok ? "" : ` · ${JSON.stringify(note)}`}`);
};
const until = async (js, ms = 30000) => {
  for (const t = Date.now(); Date.now() - t < ms; await sleep(200)) if (await q(js).catch(() => false)) return true;
  return false;
};
const TEXT = ["บรรทัดแรกที่แก้ไว้", "บรรทัดสองที่แก้ไว้", "บรรทัดสามที่แก้ไว้"];

/** เปิดซับภาพของหนังแบบที่คนใช้เปิด · คืนจำนวนภาพกับข้อความสามภาพแรก และที่แถบแจ้งบอก */
async function open(path) {
  await q(
    "[...document.querySelectorAll('[data-navbar] button')].find((b) => b.querySelector('.navtxt')?.textContent.trim() === 'ซับไตเติล')?.click(); return 1;",
  );
  await c.ready("__subClear");
  await q(`window.__subClear(); return 1;`);
  await sleep(400);
  await q(`window.__subOpen(${JSON.stringify(path)}); return 1;`);
  const here = `window.__ocrJob?.get().path === ${JSON.stringify(path)} && !window.__ocrJob.get().opening && window.__ocrJob.get().rows.length > 0`;
  // ปุ่มเข้าหน้า OCR กับปุ่มยืนยันว่าเปิดเรื่องนี้แทนเรื่องที่ยังค้างอยู่ กดเหมือนคนใช้
  const button = "document.querySelector('[data-ocr-open], [data-ocr-other-open]')";
  for (let n = 0; n < 2 && !(await q(`return ${here};`)); n++) {
    await until(`return (${here}) || !!${button};`);
    for (const pick of ["[data-ocr-open]", "[data-ocr-other-open]"])
      if (await q(`return !!document.querySelector('${pick}');`)) await c.click(pick);
  }
  if (!(await until(`return ${here};`))) return null;
  // ผลที่เก็บไว้ใส่กลับหลังเปิดเสร็จ
  await sleep(800);
  return q(
    "const g = window.__ocrJob.get(); return { n: g.rows.length, text: g.rows.slice(0, 3).map((r) => r.text), say: document.querySelector('[data-ocr-restored] b')?.textContent ?? '' };",
  );
}
const reload = async () => {
  await c.evaluate("location.reload()").catch(() => {});
  await sleep(2500);
  await until("return document.querySelectorAll('[data-navbar] button').length > 0;");
};
const back = (r) => r && JSON.stringify(r.text) === JSON.stringify(TEXT) && r.say.includes("3 ภาพ");

try {
  // รอบก่อนถูกหยุดกลางทาง งานยังอยู่ในหน่วยความจำของหน้าจอ
  await reload();
  forget();
  const first = await open(film);
  check("เตรียม เปิดซับภาพในหนัง ยังไม่มีงานค้าง", first?.n > 5 && first.say === "", first);
  await q(`${JSON.stringify(TEXT)}.forEach((t, i) => window.__ocrJob.setText(i, t)); return 1;`);
  await sleep(4500);

  await reload();
  const again = await open(film);
  check("โหลดหน้าใหม่แล้วเปิดเรื่องเดิม งานที่ทำค้างกลับมาครบ", back(again), again);
  if (SHOTS) await c.shot(join(SHOTS, "งาน-OCR-กลับมา.png"), "[data-ocr-restored]", 12);

  await open(other);
  run("mkvpropedit", [
    film,
    "--set",
    "title=แก้ชื่อในไฟล์",
    "--attachment-name",
    "cover.txt",
    "--add-attachment",
    resolve("package.json"),
  ]);
  const edited = await open(film);
  check("แก้ข้อมูลและแนบไฟล์ในหนังแล้ว งานที่ทำค้างยังอยู่", back(edited), edited);

  await open(other);
  renameSync(film, renamed);
  const moved = await open(renamed);
  check("เปลี่ยนชื่อไฟล์เองนอกโปรแกรมแล้ว งานที่ทำค้างยังอยู่", back(moved), moved);

  await q("window.__subClear(); return 1;");
  await sleep(500);
  renameSync(other, film);
  const fresh = await open(film);
  check(
    "วางหนังคนละเรื่องในชื่อเดิม ไม่เอางานของเรื่องเก่ามาใส่",
    fresh?.n === first?.n && fresh.say === "" && fresh.text.every((t) => t === ""),
    fresh,
  );
} finally {
  await q("window.__subClear(); return 1;").catch(() => {});
  await sleep(500);
  rmSync(ROOT, { recursive: true, force: true });
  forget();
}
console.log(`ผ่าน ${pass} จาก ${pass + fail} ข้อ`);
c.close();
process.exit(fail ? 1 : 0);
