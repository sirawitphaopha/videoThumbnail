// ตัวตรวจ AUDIT ข้อ 94 (ซับรูป DVB) กับ 114 (ปกในคิวแปลงเป็นภาพย่อ) ในโปรแกรมจริง
// ใช้: เปิดโปรแกรมก่อน แล้ว node scripts/check-audit-misc-real.mjs · อ่านอย่างเดียว
// ไฟล์ DVB D:\dev\tmp\ชั้นเทสซับรูปยาว\ซับทีวี (2025).ts (แปลง PGS ของหนังซับรูปทดสอบเป็น dvb_subtitle ใน MPEG-TS ด้วย ffmpeg · ใน MKV ที่ ffmpeg ทำ mkvmerge ข้ามแทร็กเพราะไม่มีหัวที่ถูกต้อง) · เพลงที่มีปก test-media\สร้าง\เสียงซับ\เพลงทดสอบ 96k.flac (ปก 1000 × 1500)
import { connect, sleep } from "./lib/cdp-client.mjs";

const DVB = "D:\\dev\\tmp\\ชั้นเทสซับรูปยาว\\ซับทีวี (2025).ts",
  SONG = "D:\\movie-shelf\\test-media\\สร้าง\\เสียงซับ\\เพลงทดสอบ 96k.flac";
const c = await connect();
const q = (js) => c.evaluate(`(async () => { ${js} })()`);
const inv = (cmd, a) =>
  c.evaluate(
    `window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(a)}).then((r) => r, (e) => ({ error: String(e) }))`,
  );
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

// ---------- 94 ซับ DVB ----------
await q(
  `[...document.querySelectorAll("[data-navbar] button")].find((x) => x.querySelector(".navtxt")?.textContent.trim() === "ซับไตเติล")?.click(); return 1;`,
);
await sleep(800);
await q(`window.__subClear(); window.__subOpen(${JSON.stringify(DVB)}); return 1;`);
const t = await waitFor(
  "return / จาก [0-9,]+ ภาพ/.test(document.querySelector('[data-simg-count]')?.textContent ?? '') || !!document.querySelector('[data-simg-retry]');",
  120000,
);
const cnt = await q("return document.querySelector('[data-simg-count]')?.textContent ?? '';");
const label = await q("return document.body.innerText.match(/DVB[^\\n]{0,40}/)?.[0] ?? '';");
const n = Number((cnt.match(/จาก ([0-9,]+) ภาพ/) ?? [0, "0"])[1].replace(/,/g, ""));
check("AUDIT 94 ซับ DVB เปิดในตัวดูซับรูปได้ ถอดเป็นภาพ", t >= 0 && n > 0, `${n} ภาพ ${t} ms`);
check("AUDIT 94 หน้าจอบอกว่าเป็นซับ DVB", /DVB/.test(label), label);
await q("window.__subClear(); return 1;");

// ---------- 114 ปกในคิวแปลง ----------
const full = await inv("convert_cover", { path: SONG, known: null, thumb: null });
const th = await inv("convert_cover", { path: SONG, known: null, thumb: 96 });
const dims = (r) =>
  q(
    `const r = ${JSON.stringify(r)}; const u = r?.url ?? r?.data ?? r?.src ?? (typeof r === "string" ? r : ""); if (!u) return { keys: r ? Object.keys(r).join(",") : "null" }; return await new Promise((ok) => { const im = new Image(); im.onload = () => ok({ w: im.naturalWidth, h: im.naturalHeight, len: u.length }); im.onerror = () => ok({ err: 1, len: u.length, head: u.slice(0, 30) }); im.src = u; });`,
  );
const dF = await dims(full),
  dT = await dims(th);
check(
  "AUDIT 114 ปกสำหรับแถวคิวย่อด้านยาวไม่เกิน 96 จุด เล็กกว่าปกเต็มมาก",
  dT.h <= 96 && dT.w <= 96 && dF.h >= 1000 && dT.len < dF.len / 5,
  `เต็ม ${JSON.stringify(dF)} ย่อ ${JSON.stringify(dT)}`,
);
console.log(`ผ่าน ${pass} จาก ${pass + fail} ข้อ`);
c.close();
process.exit(fail ? 1 : 0);
