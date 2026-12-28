// part-1 · ส่วนหนึ่งของ check-stage6.mjs บรรทัด 1 ถึง 348 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// มี 1 ก่อนตรวจ · 2 ตรวจแบบเร็วทุกเรื่อง (ไม่รวมวิดีโอยาว) · 3 แก้ไฟล์ 1 ไบต์ ตรวจแบบเร็วต้องขึ้นไฟล์ถูกเปลี่ยน · 4 ตรวจละเอียด ไฟล์เสียกลางเรื่อง · 5 ปุ่มเปิดเล่นที่นาที
// ไฟล์หลักนำเข้าส่วนต่าง ๆ ตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import {
  mkdirSync,
  writeFileSync,
  copyFileSync,
  rmSync,
  existsSync,
  readFileSync,
  openSync,
  readSync,
  writeSync,
  closeSync,
  readdirSync,
} from "node:fs";
import { join } from "node:path";
import { connect, sleep } from "../lib/cdp-client.mjs";

const SRC = join("test-media", "สร้าง", "หนัง");
// โฟลเดอร์ชื่อใหม่ทุกรอบ · คัดลอกไฟล์ทับที่อยู่เดิม Windows เก็บเวลาแก้ไขเดิมไว้ ตัวอ่านโฟลเดอร์ถือว่าเป็นไฟล์เดิม ผลตรวจรอบก่อนติดมา
// คลังทิ้งหนังของโฟลเดอร์ที่ไม่ได้ตั้งไว้แล้ว ใช้ชื่อใหม่จึงได้คลังสะอาด
const TMP = "D:\\dev\\tmp";
for (const d of readdirSync(TMP)) if (d.startsWith("ชั้นตรวจไฟล์")) rmSync(join(TMP, d), { recursive: true, force: true });
const DIR = join(TMP, `ชั้นตรวจไฟล์-${Date.now()}`);
const FAKE = "D:\\dev\\tmp\\fakeplayer";
const BUILT = process.argv.includes("--built");
const OUT = BUILT ? "docs/report-2026-11-07/ขั้น6-ตัวจริง" : "docs/report-2026-11-07/ขั้น6";
const LIB = join(process.env.APPDATA, "com.pkh.medikammer", "library.json");
mkdirSync(OUT, { recursive: true });
rmSync(DIR, { recursive: true, force: true });
mkdirSync(DIR, { recursive: true });
for (const f of [
  "ดาวเหนือ (2023).mkv",
  "เสียกลางเรื่อง (2022).mkv",
  "ขาดท้าย (2022).mkv",
  "The Last Orchard (2022).mp4",
  "บ้านริมคลอง (2017).ts",
])
  copyFileSync(join(SRC, f), join(DIR, f));
copyFileSync(join(SRC, "ดาวเหนือ (2023).mkv"), join(DIR, "แก้หนึ่งไบต์ (2023).mkv"));
// วิดีโอจริงยาว 4 นาที 21 วินาที ไว้ถ่ายภาพตอนกำลังตรวจ กับเทสหยุดกลางทาง · ชื่อเปลี่ยนเป็นชื่อกลาง ๆ ภาพขึ้นรายงาน
// ใช้ไฟล์แรกที่มี · TED-Ed อยู่เครื่อง รพ. · วิดีโอยาว.mp4 เครื่องบ้านเป็นลิงก์แข็งไปคลิปอัดหน้าจอ ShareX 31 นาที 1080p (พี่กันสั่ง 13 ธ.ค. 2569 "ใช้ mp4 อันอื่น") · ข้อนี้กดหยุดกลางทาง ยาวกว่าไม่เป็นไร
const LONG =
  ["TED-Ed เมนเดเลเยฟ.mp4", "วิดีโอยาว.mp4"].map((n) => join("test-media", "จากพี่กัน", n)).find((p) => existsSync(p)) ??
  join("test-media", "จากพี่กัน", "TED-Ed เมนเดเลเยฟ.mp4");
const hasLong = existsSync(LONG);
if (hasLong) copyFileSync(LONG, join(DIR, "วิดีโอยาว (2024).mp4"));
const truth = JSON.parse(readFileSync(join(SRC, "เสียกลางเรื่อง (2022).json"), "utf8").replace(/\r\n/g, "\n"));
// โปรแกรมเล่นจำลอง · จดข้อโต้แย้งที่ได้รับลงไฟล์ (เครื่องนี้ไม่มี VLC MPC-HC PotPlayer mpv)
rmSync(FAKE, { recursive: true, force: true });
mkdirSync(FAKE, { recursive: true });
writeFileSync(join(FAKE, "vlc-fake.cmd"), `@echo %* > "${FAKE}\\args.txt"\r\n`);

const c = await connect();
const results = [];
const check = (name, pass, detail = "") => {
  results.push({ name, pass: !!pass, detail: String(detail) });
  console.log(`${pass ? "✅" : "❌"} ${name}${detail ? " · " + detail : ""}`);
};
const inv = (cmd, args = {}) =>
  c.evaluate(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(args)})`);
const q = (js) => c.evaluate(`(() => { ${js} })()`);
const shot = async (f, sel) => {
  await c.move(100, 700);
  await sleep(250);
  return c.shot(`${OUT}/${f}`, sel, 0);
};
const waitFor = async (js, ms = 30000) => {
  for (let t = 0; t < ms; t += 150) {
    if (await q(js)) return true;
    await sleep(150);
  }
  return false;
};
const rowText = (name) =>
  q(
    `return document.querySelector(${JSON.stringify(`[data-ckrow=${JSON.stringify(name)}]`)})?.innerText.replace(/\\s+/g, ' ') ?? ''`,
  );
const clickText = (sel, text) =>
  c.evaluate(
    `[...document.querySelectorAll(${JSON.stringify(sel)})].find(b => b.innerText.includes(${JSON.stringify(text)}))?.click()`,
  );
const closeToasts = () => c.evaluate("document.querySelectorAll('.toast .x, .toast button').forEach(b => b.click())");
const idle = () => waitFor("return !document.querySelector('[data-ckstop]')", 120000);
const goCheck = async () => {
  await clickText("button.nav", "ตรวจไฟล์");
  await waitFor("return !!document.querySelector('[data-check] table.ck tbody tr[data-ckrow]')");
  await sleep(200);
};
const selectOnly = async (names) => {
  // ช่องติ๊กหัวตาราง ตอนเลือกบางเรื่องกดแล้วเลือกทั้งหมด กดอีกทีถึงล้าง · รอหน้าจอเปลี่ยนก่อนอ่านทุกครั้ง
  for (let i = 0; i < 3; i++) {
    if ((await q("return document.querySelector('table.ck thead .cbx').getAttribute('aria-checked')")) === "false")
      break;
    await c.evaluate("document.querySelector('table.ck thead .cbx').click()");
    await sleep(200);
  }
  for (const n of names)
    await c.evaluate(`document.querySelector(${JSON.stringify(`[data-ckrow=${JSON.stringify(n)}] .cbx`)}).click()`);
  await sleep(150);
};
const mode = (m) => clickText(".mode", m === "quick" ? "ตรวจแบบเร็ว" : "ตรวจละเอียด");
const startCheck = async () => {
  await c.evaluate("document.querySelector('[data-ckstart]').click()");
  await waitFor("return !!document.querySelector('[data-ckstop]')", 5000);
};

await inv("set_settings", {
  patch: {
    folders: [DIR],
    adultFolders: [],
    playerPath: "",
    recheckReminderDays: 30,
    defaultCheck: "quick",
    quickCheckOnStart: false,
  },
});
if (BUILT) {
  // จดทุกครั้งที่กติกาความปลอดภัยกันของ ตั้งแต่ก่อนหน้าโหลด · ตัวเทสโหลดหน้าใหม่ครั้งเดียวบรรทัดถัดไป จึงครอบทั้งการเทส
  await c.send("Page.enable");
  await c.send("Page.addScriptToEvaluateOnNewDocument", {
    source:
      "window.__csp = []; document.addEventListener('securitypolicyviolation', (e) => window.__csp.push({ dir: e.violatedDirective, uri: e.blockedURI, sample: e.sample }));",
  });
}
await c.evaluate("location.hash = ''; location.reload()");
await sleep(2500);
if (BUILT) {
  const origin = await q("return location.origin");
  check("ตัวโปรแกรมที่สร้างจริง หน้าโหลดจากตัวโปรแกรม ไม่ใช่ dev server", origin === "http://tauri.localhost", origin);
}
await waitFor(`return document.querySelectorAll('.book').length >= ${hasLong ? 7 : 6}`, 60000);
await goCheck();

// ---------- 1 ก่อนตรวจ ----------
// ตารางมีหนังของคลังหนังผู้ใหญ่จริงด้วย ตัวตรวจจับเฉพาะเรื่องในโฟลเดอร์ที่สร้างเอง ไม่แตะเรื่องของจริง
const allRows = await q("return [...document.querySelectorAll('[data-ckrow]')].map(r => r.dataset.ckrow)");
const mine = new Set(readdirSync(DIR).map((f) => f.replace(/\.[^.]+$/, "")));
const names = allRows.filter((n) => mine.has(n));
const count0 = await q("return document.querySelector('[data-ckcount]').innerText");
const quickOn = await q("return document.querySelector('.mode.on')?.innerText ?? ''");
await shot("01-ก่อนตรวจ.png", ".main");
check(
  "หน้าตรวจไฟล์ ทุกเรื่องขึ้นตาราง เลือกไว้ทั้งหมด ตั้งต้นตรวจแบบเร็ว ผลเป็น ยังไม่เคยตรวจ",
  names.length === (hasLong ? 7 : 6) &&
    count0.includes(`เลือกไว้ ${allRows.length} เรื่อง`) &&
    quickOn.includes("ตรวจแบบเร็ว") &&
    (await rowText("ดาวเหนือ (2023)")).includes("ยังไม่เคยตรวจ"),
  `${names.length} เรื่อง · ${count0} · ${quickOn.split("\n")[0]}`,
);

// เริ่มตรวจตอนไม่ได้เลือก · ปุ่มเป็นสีรอ ไม่เริ่ม
await selectOnly([]);
const waitBtn = await q(
  "const b = document.querySelector('[data-ckstart]'); return [b.className, b.getAttribute('aria-disabled'), b.title]",
);
await c.evaluate("document.querySelector('[data-ckstart]').click()");
await sleep(400);
check(
  "ไม่ได้เลือกเรื่อง ปุ่มเริ่มตรวจเป็นสีรอ บอกเหตุผลตอนชี้ กดแล้วไม่เริ่ม",
  waitBtn[0].includes("btn-wait") &&
    waitBtn[1] === "true" &&
    waitBtn[2].includes("เลือกเรื่อง") &&
    !(await q("return !!document.querySelector('[data-ckstop]')")),
  waitBtn.join(" | "),
);

// ---------- 2 ตรวจแบบเร็วทุกเรื่อง (ไม่รวมวิดีโอยาว) ----------
const quickSet = names.filter((n) => n !== "วิดีโอยาว (2024)");
await clickText(".ckacts .btn", "เลือกเฉพาะที่ยังไม่เคยตรวจ");
await sleep(150);
const neverRows = await q(
  "return [...document.querySelectorAll('[data-ckrow]')].filter((r) => r.innerText.includes('ยังไม่เคยตรวจ')).length",
);
const allUnchecked = await q("return document.querySelector('[data-ckcount]').innerText");
await selectOnly(quickSet);
await mode("quick");
await startCheck();
await idle();
await sleep(400);
const after = Object.fromEntries(await Promise.all(quickSet.map(async (n) => [n, await rowText(n)])));
const sum = await q("return document.querySelector('[data-cksum]')?.innerText.replace(/\\s+/g, ' ') ?? ''");
await shot("02-สรุปตรวจแบบเร็ว.png", ".main");
check(
  "เลือกเฉพาะที่ยังไม่เคยตรวจ ได้ครบทุกเรื่อง",
  neverRows >= names.length && allUnchecked.includes(`เลือกไว้ ${neverRows} เรื่อง`),
  allUnchecked,
);
check(
  "ตรวจแบบเร็ว ไฟล์ดีสมบูรณ์ จดค่า hash · ไฟล์ขาดท้ายเสียหาย บอกว่าหายไปเท่าไหร่ · TS ได้ตรวจได้บางส่วน ไม่บอกว่าโครงไฟล์ครบ (AUDIT ข้อ 28)",
  after["ดาวเหนือ (2023)"].includes("ไฟล์สมบูรณ์") &&
    after["ดาวเหนือ (2023)"].includes("จดค่า hash") &&
    after["ขาดท้าย (2022)"].includes("ไฟล์เสียหาย") &&
    after["ขาดท้าย (2022)"].includes("หายไปราว") &&
    after["บ้านริมคลอง (2017)"].includes("ตรวจได้บางส่วน") &&
    after["บ้านริมคลอง (2017)"].includes("บอกไม่ได้ว่าไฟล์ครบ") &&
    !after["บ้านริมคลอง (2017)"].includes("โครงไฟล์ครบ") &&
    after["The Last Orchard (2022)"].includes("ไฟล์สมบูรณ์"),
  `ขาดท้าย: ${after["ขาดท้าย (2022)"]} · TS: ${after["บ้านริมคลอง (2017)"]}`,
);
check(
  "สรุปหลังตรวจครบ จำนวนตรง ตรวจกี่เรื่อง เสร็จเมื่อไหร่ ใช้เวลา มีปุ่มดูเฉพาะที่มีปัญหา ตรวจละเอียดเรื่องที่มีปัญหา",
  sum.includes(`${quickSet.length - 2} ไฟล์สมบูรณ์`) &&
    sum.includes("ตรวจได้บางส่วน 1 เรื่อง") &&
    sum.includes("1 ไฟล์เสียหาย") &&
    sum.includes(`ตรวจ ${quickSet.length} เรื่องเสร็จ`) &&
    sum.includes("ใช้เวลา") &&
    sum.includes("ดูเฉพาะที่มีปัญหา") &&
    sum.includes("ตรวจละเอียดเรื่องที่มีปัญหา"),
  sum,
);
// ดูเฉพาะที่มีปัญหา
await clickText("[data-cksum] .btn", "ดูเฉพาะที่มีปัญหา");
await sleep(250);
const onlyBad = (await q("return [...document.querySelectorAll('[data-ckrow]')].map(r => r.dataset.ckrow)")).filter(
  (n) => mine.has(n),
);
await clickText("[data-cksum] .btn", "ดูทุกเรื่อง");
await sleep(200);
check(
  "ดูเฉพาะที่มีปัญหา เหลือไฟล์ขาดท้ายกับ TS ที่ตรวจได้บางส่วน กดอีกทีกลับมาทุกเรื่อง",
  onlyBad.length === 2 &&
    onlyBad.includes("ขาดท้าย (2022)") &&
    onlyBad.includes("บ้านริมคลอง (2017)") &&
    (await q("return document.querySelectorAll('[data-ckrow]').length")) === allRows.length,
  onlyBad.join(", "),
);
// คลังเขียนลงไฟล์แล้ว (เขียนรวมตอนจบชุด)
await sleep(500);
const saved = JSON.parse(readFileSync(LIB, "utf8").replace(/\r\n/g, "\n")).movies.filter((m) => m.path.startsWith(DIR));
const sv = (n) => saved.find((m) => m.name === n);
check(
  "ผลตรวจเขียนลงไฟล์คลังแล้ว สถานะ ผลตรวจ ค่า hash",
  sv("ดาวเหนือ (2023)")?.status === "ok" &&
    /^[0-9a-f]{64}$/.test(sv("ดาวเหนือ (2023)")?.sha256 ?? "") &&
    sv("ขาดท้าย (2022)")?.status === "bad" &&
    sv("ขาดท้าย (2022)")?.check?.mode === "quick",
  `ดาวเหนือ ${sv("ดาวเหนือ (2023)")?.status} · ขาดท้าย ${sv("ขาดท้าย (2022)")?.status}`,
);
await closeToasts();

// ---------- 3 แก้ไฟล์ 1 ไบต์ ตรวจแบบเร็วต้องขึ้นไฟล์ถูกเปลี่ยน ----------
const one = join(DIR, "แก้หนึ่งไบต์ (2023).mkv");
{
  const fd = openSync(one, "r+");
  const b = Buffer.alloc(1);
  const pos = 8_000_000;
  readSync(fd, b, 0, 1, pos);
  b[0] ^= 0xff;
  writeSync(fd, b, 0, 1, pos);
  closeSync(fd);
}
await selectOnly(["แก้หนึ่งไบต์ (2023)"]);
await startCheck();
await idle();
await sleep(300);
const changed = await rowText("แก้หนึ่งไบต์ (2023)");
await shot("03-ไฟล์ถูกเปลี่ยน.png", "[data-ckrow='แก้หนึ่งไบต์ (2023)']");
const savedHash = JSON.parse(readFileSync(LIB, "utf8").replace(/\r\n/g, "\n")).movies.find(
  (m) => m.name === "แก้หนึ่งไบต์ (2023)",
)?.sha256;
check(
  "แก้ไฟล์ 1 ไบต์ ตรวจแบบเร็วขึ้นไฟล์ถูกเปลี่ยน คำตามต้นแบบ · ค่า hash ในคลังยังเป็นค่าเดิม",
  changed.includes("ไฟล์ถูกเปลี่ยน") &&
    changed.includes("ค่า hash ไม่ตรงกับตอนตรวจครั้งก่อน") &&
    savedHash === sv("แก้หนึ่งไบต์ (2023)")?.sha256,
  changed,
);
await closeToasts();

// ---------- 4 ตรวจละเอียด ไฟล์เสียกลางเรื่อง ----------
await selectOnly(["เสียกลางเรื่อง (2022)", "ขาดท้าย (2022)", "ดาวเหนือ (2023)"]);
await mode("full");
await startCheck();
await idle();
await sleep(400);
const broken = await rowText("เสียกลางเรื่อง (2022)");
const cut = await rowText("ขาดท้าย (2022)");
const good = await rowText("ดาวเหนือ (2023)");
check("ตรวจละเอียด ไฟล์ดีสมบูรณ์ ไม่พบที่เสีย", good.includes("ไฟล์สมบูรณ์") && good.includes("ตรวจละเอียด ไม่พบที่เสีย"), good);
check("ตรวจละเอียด ไฟล์ขาดท้ายจับได้ บอกนาทีที่เสียกับบอกว่าขาดท้าย", cut.includes("ไฟล์เสียหาย") && /ไฟล์ขาดท้าย/.test(cut), cut);
// หน้าต่างผลตรวจ
// คลิกเมาส์จริง · คลิกด้วยคำสั่ง ระบบถือว่าเป็นคีย์บอร์ด ปุ่มแรกในหน้าต่างขึ้นกรอบโฟกัสในภาพ ทั้งที่คลิกเมาส์จริงไม่ขึ้น
await c.click("[data-ckrow='เสียกลางเรื่อง (2022)'] td:nth-child(2)");
await waitFor("return !!document.querySelector('.dlg [data-ckspans]')", 5000);
const dlg = await q("return document.querySelector('.dlg').innerText.replace(/\\s+/g, ' ')");
const spanFrom = await q(
  "const t = document.querySelector('.dlg [data-ckspans] tbody td').innerText; const [m, s] = t.split(/[–\\s]/)[0].split(':').map(Number); return m * 60 + s",
);
await shot("04-หน้าต่างผลตรวจ.png", ".dlg");
check(
  "ตรวจละเอียด ไฟล์เสียกลางเรื่องจับได้ นาทีที่บอกห่างจากจุดที่ทำเสียไม่เกิน 5 วินาที · บอกว่าเสียที่ภาพหรือเสียง",
  broken.includes("ไฟล์เสียหาย") && Math.abs(spanFrom - truth["วินาทีเริ่ม"]) <= 5 && /ภาพ|เสียง/.test(dlg),
  `บอก ${spanFrom} วินาที จุดจริง ${truth["วินาทีเริ่ม"]}–${truth["วินาทีจบ"]} · ${broken}`,
);
check(
  "หน้าต่างผลตรวจตามต้นแบบ หัว ผลตรวจ ชื่อไฟล์ · แบบตรวจ วันที่ ความยาว · ตาราง ช่วงเวลา เสียอะไร (คำ ภาพแตกเป็นสี่เหลี่ยม ตามต้นแบบ) · ต้นเหตุที่พบบ่อย · ปุ่มเปิดเล่นที่ ปิด",
  dlg.includes("ผลตรวจ เสียกลางเรื่อง (2022).mkv") &&
    dlg.includes("ตรวจละเอียด") &&
    dlg.includes("ความยาว 1 นาที") &&
    dlg.includes("ช่วงเวลา") &&
    dlg.includes("เสียอะไร") &&
    /ภาพแตกเป็นสี่เหลี่ยม|เสียงเงียบหายไป/.test(dlg) &&
    dlg.includes("ต้นเหตุที่พบบ่อย") &&
    dlg.includes(`เปิดเล่นที่ 0:${String(spanFrom).padStart(2, "0")}`) &&
    dlg.includes("ปิด"),
  dlg,
);

// ---------- 5 ปุ่มเปิดเล่นที่นาที ----------
// ไม่ได้ตั้งโปรแกรมเล่น และเครื่องนี้ไม่มีโปรแกรมที่เปิดตรงนาทีได้ · เปิดด้วยโปรแกรมหลักของ Windows แล้วบอกว่าเปิดตรงนาทีไม่ได้
// (เทสข้อนี้ไม่กดจริง เพราะจะเปิดโปรแกรมเล่นของ Windows ค้างบนจอพี่กัน · ข้อความดูได้จากโค้ด)
await inv("set_settings", { patch: { playerPath: join(FAKE, "vlc-fake.cmd") } });
await c.evaluate("document.querySelector('[data-ckplay]').click()");
let args = "";
for (let i = 0; i < 40 && !args; i++) {
  await sleep(150);
  if (existsSync(join(FAKE, "args.txt"))) args = readFileSync(join(FAKE, "args.txt"), "latin1");
}
const toastPlay = await q(
  "return [...document.querySelectorAll('.toast')].map(t => t.innerText.replace(/\\s+/g, ' ')).join(' | ')",
);
await shot("05-เปิดเล่นที่นาที.png", ".app");
check(
  // ช่วงแรกคือก้อนข้อมูลที่ CRC ไม่ตรง เริ่มก่อนจุดที่ภาพแตกไม่กี่วินาที (ตัวตรวจ CRC เพิ่มมาทีหลัง)
  "ปุ่มเปิดเล่นที่นาทีแรกที่เสีย ส่งเวลาให้โปรแกรมเล่นตรงนาที (VLC --start-time) พร้อมไฟล์ · แถบบอกว่าเปิดด้วยโปรแกรมไหนที่นาทีไหน",
  args.includes(`--start-time=${spanFrom}`) &&
    args.includes(".mkv") &&
    toastPlay.includes(`เปิดด้วย vlc-fake ที่ 0:${String(spanFrom).padStart(2, "0")}`),
  `${args.trim()} · ${toastPlay}`,
);
await inv("set_settings", { patch: { playerPath: "D:\\ไม่มีจริง\\vlc.exe" } });
await c.evaluate("document.querySelector('[data-ckplay]').click()");
await sleep(600);
const toastMissing = await q(
  "return [...document.querySelectorAll('.toast')].map(t => t.innerText.replace(/\\s+/g, ' ')).join(' | ')",
);
// หาไม่เจอ พากลับไปหน้าตั้งค่าเหมือนปุ่มเปิดเล่นบนชั้นวาง (สเปกข้อ 9 · ผู้ช่วยตรวจสเปกข้อ 26) · หน้าต่างผลตรวจปิดเอง
const wentSettings = await q(
  "return !!document.querySelector('[data-settingsscroll]') && !document.querySelector('.dlg')",
);
check(
  "โปรแกรมเล่นที่ตั้งไว้หาไม่เจอ บอกให้ไปตั้งใหม่ที่หน้าตั้งค่า แล้วพาไปหน้าตั้งค่า",
  toastMissing.includes("หาโปรแกรมเล่นหนัง") && toastMissing.includes("หน้าตั้งค่า") && wentSettings,
  `${toastMissing} · ไปหน้าตั้งค่า ${wentSettings}`,
);
await inv("set_settings", { patch: { playerPath: "" } });
await c.evaluate("[...document.querySelectorAll('button.nav')].find(n => n.innerText.includes('ตรวจไฟล์')).click()");
await sleep(500);
await closeToasts();

export {
  mkdirSync,
  writeFileSync,
  copyFileSync,
  rmSync,
  existsSync,
  readFileSync,
  openSync,
  readSync,
  writeSync,
  closeSync,
  readdirSync,
  join,
  connect,
  sleep,
  SRC,
  TMP,
  DIR,
  FAKE,
  BUILT,
  OUT,
  LIB,
  LONG,
  hasLong,
  truth,
  c,
  results,
  check,
  inv,
  q,
  shot,
  waitFor,
  rowText,
  clickText,
  closeToasts,
  idle,
  goCheck,
  selectOnly,
  mode,
  startCheck,
  allRows,
  mine,
  names,
  count0,
  quickOn,
  waitBtn,
  quickSet,
  neverRows,
  allUnchecked,
  after,
  sum,
  onlyBad,
  saved,
  sv,
  one,
  changed,
  savedHash,
  broken,
  cut,
  good,
  dlg,
  spanFrom,
  args,
  toastPlay,
  toastMissing,
  wentSettings,
};
