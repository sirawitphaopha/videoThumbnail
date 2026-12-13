// ค่าตั้งหัวข้อซับไตเติลในหน้าตั้งค่า กับผลในหน้าแก้ซับ (BUGS ข้อ 241.1 242.2 244.2 244.3)
// แยกจาก check-settings.mjs ให้รันเฉพาะส่วนนี้ได้ (พี่กันสั่ง "รันตรงจเเค่นั้น เต่ตั้งค่า")
// ใช้: เปิด scripts/dev-app.ps1 ก่อน แล้ว node scripts/check-subprefs.mjs
// ไฟล์ซับทดสอบเขียนลงโฟลเดอร์ชั่วคราวของเครื่อง · บันทึกเป็นไฟล์ใหม่ใช้ช่องทางทดสอบ __subSaveAs ไม่ให้กล่องของ Windows เด้ง
// ค่าตั้งของหน้าแก้ซับ (localStorage movieShelf.subPrefs) คืนค่าเดิมตอนจบ
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { connect, sleep } from "./lib/cdp-client.mjs";

const DIR = path.join(tmpdir(), "medikammer-check-subprefs").replace(/\\/g, "/");
rmSync(DIR, { recursive: true, force: true });
mkdirSync(DIR, { recursive: true });
const SRC = `${DIR}/prefs-test.srt`;
// บรรทัด 1 ขึ้น 0.3 วินาที · บรรทัด 2 ขึ้น 9 วินาที · บรรทัด 3 ห่างบรรทัดก่อน 20 ms · บรรทัด 4 ปกติ
writeFileSync(SRC, "1\n00:00:01,000 --> 00:00:01,300\nสั้น\n\n2\n00:00:02,000 --> 00:00:11,000\nบรรทัดนี้ขึ้นนานเก้าวินาที\n\n3\n00:00:11,020 --> 00:00:13,000\nชิดบรรทัดก่อนแค่ยี่สิบมิลลิวินาที\n\n4\n00:00:15,000 --> 00:00:17,000\nบรรทัดปกติ\n", "utf8");

const c = await connect();
const q = (js) => c.evaluate(`(async () => { ${js} })()`);
const results = [];
const check = (name, ok, note = "") => { results.push(!!ok); console.log(`${ok ? "✅" : "❌"} ${name}${note !== "" ? " · " + note : ""}`); };
const waitFor = async (js, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await q(js)) return true; await sleep(120); } return false; };
const nav = async (...labels) => { await q(`[...document.querySelectorAll('[data-navbar] button')].find((x) => ${JSON.stringify(labels)}.includes(x.querySelector('.navtxt')?.textContent.trim()))?.click(); return 1;`); await sleep(700); };
const toSettings = async () => { await nav("Settings", "ตั้งค่า"); await c.setNav("subtitle"); await sleep(300); };
const toSub = () => nav("Subtitle", "ซับไตเติล");
const setNum = async (k, v) => {
  await q(`const i = document.querySelector('[data-sub-num=${k}]'); i.focus(); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, ${JSON.stringify(String(v))}); i.dispatchEvent(new Event('input', { bubbles: true })); return 1;`);
  await sleep(80); await q(`document.querySelector('[data-sub-num=${k}]').blur(); return 1;`); await sleep(150);
};
const seg = async (row, label) => { await q(`[...document.querySelectorAll('[data-sub-row=${row}] button')].map((b) => [b, b.textContent.trim()]).sort((x, y) => (y[1] === ${JSON.stringify(label)}) - (x[1] === ${JSON.stringify(label)})).find(([, t]) => t.startsWith(${JSON.stringify(label)}))?.[0].click(); return 1;`); await sleep(150); };
const prefs = () => q("return JSON.parse(localStorage.getItem('movieShelf.subPrefs') || '{}');");
const probs = () => q("return [...document.querySelectorAll('[data-pad-prob]')].map((b) => b.dataset.padProb + ':' + b.textContent.replace(/\\s+/g, ' ').trim());");
const clickBtn = (text, scope = "document") => q(`[...${scope}.querySelectorAll('button')].find((b) => b.textContent.trim() === ${JSON.stringify(text)})?.click(); return 1;`);
const saveAs = async (target) => {
  await clickBtn("บันทึกเป็นไฟล์ใหม่"); await waitFor("return !!document.querySelector('[role=dialog]');");
  await q(`window.__subSaveAs = ${JSON.stringify(target)}; return 1;`);
  await q("[...document.querySelectorAll('[role=dialog] button')].find((b) => b.textContent.trim() === 'เปลี่ยนที่เก็บ')?.click(); return 1;"); await sleep(400);
  await q("[...document.querySelectorAll('[role=dialog] button')].find((b) => b.textContent.trim() !== 'ยกเลิก' && b.textContent.trim().endsWith('บันทึก'))?.click(); return 1;");
  await waitFor("return !document.querySelector('[role=dialog]');");
  await sleep(500);
};
const head = (f) => [...readFileSync(f).subarray(0, 3)].map((b) => b.toString(16).padStart(2, "0")).join(" ");

await c.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
const keep = await q("return localStorage.getItem('movieShelf.subPrefs');");
const vkeep = await q("return localStorage.getItem('movieShelf.watchPrefs');");
try {
  // ---------- หน้าตั้งค่า แถวครบ ช่องตัวเลขบีบค่า หน้าต่างคำของผู้ใช้ (ย้ายจาก check-settings) ----------
  for (let i = 0; i < 3 && await q("return !!document.querySelector('.dlg, .infotip');"); i++) { await c.key("Escape"); await sleep(250); }
  await toSettings();
  const rows = await q("return [...document.querySelectorAll('[data-setcard=subtitle] [data-sub-row]')].map((r) => r.dataset.subRow);");
  const want = ["thaiseg", "ocrlang", "dict", "maxline", "cps", "dur", "gap", "autosave", "keep", "enc", "player", "font"];
  check("หัวข้อซับไตเติลมีแถวค่าตั้งครบ (BUGS 242.2)", JSON.stringify(rows) === JSON.stringify(want.filter((k) => k !== "player" || rows.includes("player"))), JSON.stringify(rows));
  // ช่องตัวเลข กรอบแบบกลาง กว้างเท่ากัน สูงเท่าปุ่มตัวเลือก (BUGS ข้อ 248) · หน่วยอยู่นอกกรอบ (BUGS ข้อ 248.2) ขอบขวาของกรอบสุดท้ายทุกแถวตรงกัน หน่วยชิดซ้ายแนวเดียวกัน
  const nums = await q(`return [...document.querySelectorAll('[data-setcard=subtitle] [data-sub-row]')].filter((r) => r.querySelector('.subbox')).map((r) => {
    const bs = [...r.querySelectorAll('.subbox')], last = bs[bs.length - 1].getBoundingClientRect(), us = [...r.querySelectorAll('.subunit')], u = us[us.length - 1];
    const range = document.createRange(); range.selectNodeContents(u);
    return { row: r.dataset.subRow, boxR: Math.round(last.right), unitL: Math.round(u.getBoundingClientRect().left), w: bs.map((b) => Math.round(b.getBoundingClientRect().width)), h: Math.round(last.height),
      out: bs.every((b) => !b.querySelector('span')) && us.every((x) => !x.closest('.imgnum')), fit: range.getBoundingClientRect().width <= u.getBoundingClientRect().width + 0.5 };
  });`);
  check("ช่องตัวเลขทุกแถว หน่วยอยู่นอกกรอบ กรอบสุดท้ายขอบขวาตรงกัน หน่วยชิดซ้ายแนวเดียวกันไม่เบียดช่อง กรอบกว้างเท่ากัน สูง 32 เท่าปุ่มตัวเลือก (BUGS 248 248.2)",
    nums.length === 5 && nums.every((n) => n.out && n.fit && n.h === 32) && new Set(nums.map((n) => n.boxR)).size === 1 && new Set(nums.map((n) => n.unitL)).size === 1 && new Set(nums.flatMap((n) => n.w)).size === 1, JSON.stringify(nums));
  // ปุ่มทุกแถวเรียงเป็นแนว ขอบซ้ายห่างขอบขวาของแถว 391 260 หรือ 126 แบบหัวข้อกราฟเสียง ใส่โปสเตอร์ · ไม่มีปุ่มตกสองบรรทัด (BUGS ข้อ 248.1)
  const cols = await q(`return [...document.querySelectorAll('[data-setcard=subtitle] [data-sub-row]')].map((r) => { const ctl = r.querySelector('.subctl'), R = ctl.getBoundingClientRect().right, L = Math.min(...[...ctl.children].map((e) => e.getBoundingClientRect().left));
    return { row: r.dataset.subRow, w: Math.round(R - L), tall: [...ctl.querySelectorAll('.seg button')].filter((b) => b.getBoundingClientRect().height > 34).length }; });`);
  check("ปุ่มทุกแถวขอบซ้ายตรงแนว 391 260 หรือ 126 จุดจากขอบขวา ไม่มีปุ่มตกสองบรรทัด (BUGS 248.1)", cols.every((x) => [391, 260, 126].includes(x.w) && x.tall === 0), JSON.stringify(cols));
  check("แถวตัวเล่นหนังย้ายจากหัวข้อเสียงและซับมาหัวข้อซับไตเติล ไม่มีซ้ำสองที่", await q("return !document.querySelector('[data-setcard=av] [data-subplayer-set]');"));
  await setNum("cps", 99);
  const cps = await q("return { box: document.querySelector('[data-sub-num=cps]').value, saved: JSON.parse(localStorage.getItem('movieShelf.subPrefs') || '{}').cpsMax };");
  check("ช่องตัวอักษรต่อวินาทีพิมพ์ 99 แล้วบีบเป็น 40 และเก็บลงค่าตั้ง", cps.box === "40" && cps.saved === 40, JSON.stringify(cps));
  await setNum("cps", 20);
  await c.click("[data-sub-dict]"); await sleep(500);
  const ud = await q("return { open: !!document.querySelector('[data-udict]'), files: [...document.querySelectorAll('[data-udict-file]')].map((f) => f.dataset.udictFile), note: document.querySelector('[data-udict]')?.closest('[role=dialog]')?.innerText ?? '' };");
  check("ปุ่มดูและแก้คำเปิดหน้าต่างคำที่ผู้ใช้เพิ่ม มีไฟล์คำไทยกับอังกฤษเสมอ", ud.open && ud.files.includes("th_TH_user.xml") && ud.files.includes("en_US_user.xml"), JSON.stringify(ud.files));
  check("คำอธิบายหน้าต่างบอกว่าคำไทยมีผลกับป้ายในหน้าแก้ซับ (BUGS 242.6)", ud.note.includes("ป้ายคำที่ไม่รู้จักในหน้าแก้ซับ"));
  await c.key("Escape"); await sleep(250);
  const deny = await q("try { await window.__TAURI_INTERNALS__.invoke('user_dict_set', { file: '..\\\\settings.json', from: '', to: 'x' }); return 'เขียนได้'; } catch (e) { return String(e); }");
  check("คำสั่งพจนานุกรมผู้ใช้ไม่ยอมเขียนไฟล์นอกรายการ", deny.includes("ไม่ถูกต้อง"), deny);

  // ---------- เวลาขึ้นสั้นสุด นานสุด ช่องว่าง ในแบบ notepad (BUGS 244.2) ----------
  await setNum("mindur", 0.7); await setNum("maxdur", 7); await setNum("gap", 80);
  await toSub();
  await q(`window.__subClear(); window.__subOpen(${JSON.stringify(SRC)}); return 1;`);
  await waitFor("return document.querySelectorAll('tr[data-i]').length === 4;");
  await clickBtn("แบบ notepad"); await waitFor("return !!document.querySelector('[data-notepad-view]');"); await sleep(500);
  const p1 = await probs();
  check("ค่าตั้งต้น 0.7 ถึง 7 วินาที ช่องว่าง 80 ms ขึ้นสั้นไป นานไป ชิดกัน ครบสามจุด", p1.length === 3 && p1[0].startsWith("short:") && p1[1].startsWith("long:") && p1[2].startsWith("gap:") && p1[2].includes("น้อยกว่า 80 ms"), JSON.stringify(p1));
  // เปลี่ยนค่าตอนหน้าแก้ซับเปิดค้าง ต้องคำนวณใหม่ทันที (เดิมจำผลตามข้อความอย่างเดียว ยังขึ้นตามค่าเก่า)
  await toSettings(); await setNum("mindur", 0.2); await setNum("maxdur", 10); await setNum("gap", 10);
  await toSub(); await sleep(500);
  const p2 = await probs();
  check("เปลี่ยนเป็น 0.2 ถึง 10 วินาที ช่องว่าง 10 ms หน้าแก้ซับที่เปิดค้างคำนวณใหม่ ไม่มีปัญหา", p2.length === 0, JSON.stringify(p2));
  await toSettings(); await setNum("mindur", 0.5); await setNum("maxdur", 8); await setNum("gap", 50);
  await toSub(); await sleep(500);
  const p3 = await probs();
  check("เปลี่ยนเป็นช่องว่าง 50 ms ข้อความในรายการบอกค่าใหม่", p3.length === 3 && p3[2].includes("น้อยกว่า 50 ms"), JSON.stringify(p3));
  await clickBtn("แบบ Aegisub"); await waitFor("return !!document.querySelector('[data-se-cps]');");

  // ---------- ขนาดตัวหนังสือ ช่องแก้กับตาราง เลขเวลาไม่โดนตัด (BUGS 244.2) ----------
  const fonts = {};
  for (const n of [14, 16, 20]) {
    await toSettings(); await seg("font", String(n)); await toSub(); await sleep(400);
    fonts[n] = await q("const t = document.querySelector('.se textarea'); const tds = [...document.querySelectorAll('tr[data-i] td')].filter((td) => !td.matches(':last-child')); return { edit: getComputedStyle(t).fontSize, grid: getComputedStyle(document.querySelector('tr[data-i] td:last-child')).fontSize, over: tds.filter((td) => td.scrollWidth > td.clientWidth).map((td) => td.textContent) };");
  }
  check("ขนาดตัวหนังสือ 14 16 20 ช่องแก้ได้ 14 16 20 จุด ตารางย่อ 2.5 จุด", fonts[14].edit === "14px" && fonts[16].edit === "16px" && fonts[20].edit === "20px" && fonts[14].grid === "11.5px" && fonts[20].grid === "17.5px", JSON.stringify(fonts));
  check("ตัวหนังสือทุกขนาด เลขเวลาและตัวเลขในตารางไม่ล้นช่อง (เดิม 20 จุดเลขท้ายโดนตัด)", [14, 16, 20].every((n) => fonts[n].over.length === 0), JSON.stringify([14, 16, 20].map((n) => fonts[n].over)));
  await toSettings(); await seg("font", "16");

  // ---------- รหัสอักษรตอนบันทึกเป็นไฟล์ใหม่ (BUGS 244.2) ----------
  await seg("enc", "UTF-8 พร้อม BOM");
  await toSub();
  await c.click("tr[data-i='3'] td:last-child"); await sleep(200);
  await c.click(".se textarea"); await c.key("End"); await c.type(" แก้"); await sleep(400);
  await saveAs(`${DIR}/out-bom.srt`);
  const undoOk = await q("const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'เลิกทำ'); return !!b && b.getAttribute('aria-disabled') !== 'true';");
  check("ตั้ง UTF-8 พร้อม BOM ไฟล์ใหม่ขึ้นต้นด้วย BOM (ไฟล์เดิมไม่มี)", head(`${DIR}/out-bom.srt`) === "ef bb bf" && head(SRC) !== "ef bb bf", head(`${DIR}/out-bom.srt`));
  check("บันทึกเป็นไฟล์ชนิดเดิมแต่เปลี่ยนรหัสอักษร ประวัติเลิกทำยังอยู่ (เดิมเปิดไฟล์ใหม่ ประวัติหาย)", undoOk);
  await toSettings(); await seg("enc", "UTF-8"); await toSub();
  await saveAs(`${DIR}/out-utf8.srt`);
  const u8 = readFileSync(`${DIR}/out-utf8.srt`, "utf8").replace(/\r\n/g, "\n");
  check("ตั้ง UTF-8 บันทึกจากไฟล์ที่มี BOM ได้ไฟล์ไม่มี BOM ข้อความที่แก้อยู่ครบ", head(`${DIR}/out-utf8.srt`) !== "ef bb bf" && u8.includes("บรรทัดปกติ แก้"), head(`${DIR}/out-utf8.srt`));

  // ---------- จำนวนฉบับบันทึกอัตโนมัติ (BUGS 244.2 · ลองจับเวลาจริง 30 วินาทีด้วยมือแล้ว ตัวตรวจเรียกคำสั่งตรงไม่ต้องรอ) ----------
  const auto = await q(`const i = window.__TAURI_INTERNALS__; const doc = await i.invoke('subdoc_open', { path: ${JSON.stringify(SRC)}, inMovie: false, tid: 0, ff: 0, charset: null });
    for (let n = 0; n < 3; n++) { await i.invoke('subdoc_autosave', { doc, name: 'check-subprefs.srt', keep: 2 }); await new Promise((r) => setTimeout(r, 1100)); }
    return (await i.invoke('subdoc_autosaves')).filter((x) => JSON.stringify(x).includes('check-subprefs')).length;`);
  check("ตั้งเก็บ 2 ฉบับ บันทึกอัตโนมัติสามครั้งเหลือ 2 ฉบับ", auto === 2, `${auto} ฉบับ`);
  await toSettings();
  check("ตัวเลือกบันทึกอัตโนมัติมีปิด ค่าที่เก็บเป็น 0", await (async () => { await seg("autosave", "ปิด"); return (await prefs()).autosaveSec === 0; })());

  // ---------- หัวข้อการเล่นวิดีโอ (BUGS ข้อ 256.1) แถวครบ เรียงแนว 260 กับ 391 ไม่มีปุ่มตกบรรทัด กดแล้วเก็บค่าตั้ง ----------
  await c.setNav("video"); await sleep(400);
  const vrows = await q(`return [...document.querySelectorAll("[data-setcard=video] [data-vid-row]")].map((r) => { const c = r.querySelector(".subctl"), R = c.getBoundingClientRect().right, L = Math.min(...[...c.children].map((e) => e.getBoundingClientRect().left));
    return { row: r.dataset.vidRow, w: Math.round(R - L), tall: [...c.querySelectorAll(".seg button")].filter((b) => b.getBoundingClientRect().height > 34).length }; });`);
  check("หัวข้อการเล่นวิดีโอมี 11 แถว ปุ่มเรียงแนว 260 หรือ 391 ไม่มีปุ่มตกบรรทัด (BUGS 256.1)", vrows.length === 11 && vrows.every((x) => [260, 391].includes(x.w) && x.tall === 0), JSON.stringify(vrows));
  await q("[...document.querySelectorAll(\"[data-vid-row=seek] button\")].find((b) => b.textContent.trim() === \"30 วินาที\")?.click(); return 1;"); await sleep(150);
  const vp = await q("return JSON.parse(localStorage.getItem(\"movieShelf.watchPrefs\") || \"{}\");");
  check("กดข้ามทีละ 30 วินาทีแล้วเก็บลงค่าตั้งการเล่นวิดีโอ", vp.seekSec === 30, JSON.stringify(vp));

  // ---------- ปุ่มเปิดหน้าแก้ซับเปล่า (BUGS ข้อ 251 258.4) ----------
  await toSub(); await q("window.__subClear(); return 1;"); await sleep(600);
  const pick2 = await q("return [...document.querySelectorAll(\"[data-sub-newpick] .subnew-opt b\")].map((b) => [b.textContent, Math.round(b.getBoundingClientRect().top)]);");
  // ซับภาพกดไม่ได้เพราะยังไม่ได้ทำ บอกเหตุผลติดปุ่ม (261.4) · กล่องตัวเลือกกว้างเต็มหน้า (261.6)
  const pickBox = await q("const w = [...document.querySelectorAll(\"[data-sub-newpick]\")].find((x) => x.offsetParent), p = w.parentElement, cs = getComputedStyle(p), img = w.querySelector(\"[data-sub-new-image]\"); return { w: Math.round(w.getBoundingClientRect().width), inner: Math.round(p.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)), imgOff: img.getAttribute(\"aria-disabled\") === \"true\", imgWhy: img.textContent.includes(\"ยังไม่ได้ทำ\") };");
  check("ซับภาพกดไม่ได้ บอกว่ายังไม่ได้ทำติดปุ่ม · กล่องตัวเลือกกว้างเต็มหน้า (BUGS 261.4 261.6)", pickBox.imgOff && pickBox.imgWhy && Math.abs(pickBox.w - pickBox.inner) <= 1, JSON.stringify(pickBox));
  check("หน้าซับตอนยังไม่เปิดไฟล์มีตัวเลือกเปิดหน้าแก้ซับเปล่าวางในหน้า ไม่เด้งหน้าต่าง สามแบบ ซับตัวหนังสือ ซับภาพ OCR หัวข้อตรงแนวกัน (BUGS 251.2 261.5)", !(await q("return !!document.querySelector(\"[role=dialog]\");")) && pick2.length === 3 && pick2.map((x) => x[0]).join("|") === "ซับตัวหนังสือ|ซับภาพ|OCR" && pick2.every((x) => x[1] === pick2[0][1]), JSON.stringify(pick2));
  await c.click("[data-sub-new-text]");
  check("เลือกซับตัวหนังสือ เปิดหน้าแก้ซับไฟล์ ซับใหม่ n.ass มีหนึ่งบรรทัด", await waitFor("return document.querySelectorAll(\"tr[data-i]\").length === 1 && /ซับใหม่ [0-9]+[.]ass/.test(document.querySelector(\"[data-ttl-slot]\")?.textContent ?? \"\");", 8000));
  // ปุ่มบนแถบชื่อของซับใหม่พากลับหน้าซับไตเติล ไม่ใช่ไปหน้าเสียงและซับ (BUGS ข้อ 260)
  const backTxt = await q("return [...document.querySelectorAll(\"[data-subtitle-go-back]\")].find((b) => b.offsetParent)?.textContent ?? null;");
  const avBtn = await q("return [...document.querySelectorAll(\"[data-subtitle-go-av]\")].some((b) => b.offsetParent);");
  await q("[...document.querySelectorAll(\"[data-subtitle-go-back]\")].find((b) => b.offsetParent)?.click(); return 1;");
  const backed = await waitFor("return [...document.querySelectorAll(\"[data-sub-new-text]\")].some((b) => b.offsetParent) && !document.body.hasAttribute(\"data-dialog-open\");", 3000);
  check("ซับใหม่มีปุ่มกลับหน้าซับไตเติลแทนปุ่มไปหน้าเสียงและซับ กดแล้วกลับหน้าเลือกแบบซับ (BUGS 260)", backTxt === "กลับหน้าซับไตเติล" && !avBtn && backed, JSON.stringify({ backTxt, avBtn, backed }));
  await c.click("[data-sub-new-text]");
  await waitFor("return document.querySelectorAll(\"tr[data-i]\").length === 1;", 8000);
  await c.click(".se textarea"); await c.type("ซับใหม่ทดสอบ"); await sleep(400);
  await q(`window.__subSaveAs = ${JSON.stringify(`${DIR}/new-text.ass`)}; [...document.querySelectorAll("button")].find((b) => b.textContent.trim().startsWith("บันทึกกำลังบันทึก"))?.click(); return 1;`);
  await sleep(1500);
  let nt = ""; try { nt = readFileSync(`${DIR}/new-text.ass`, "utf8").replace(/\r\n/g, "\n"); } catch { /* ไม่มีไฟล์ */ }
  check("ซับตัวหนังสือใหม่ กดบันทึกครั้งแรกบันทึกไปที่ที่เลือก ไม่บันทึกทับในโฟลเดอร์ของโปรแกรม", nt.includes("ซับใหม่ทดสอบ") && nt.includes("[V4+ Styles]"), nt.slice(0, 60));
  await q("window.__subClear(); return 1;"); await sleep(600);
  await c.click("[data-sub-new-image]"); await sleep(600);
  check("กดซับภาพแล้วไม่เปิดอะไร ยังอยู่หน้าเลือกแบบซับ (BUGS 261.4)", await q("return [...document.querySelectorAll(\"[data-sub-new-text]\")].some((b) => b.offsetParent) && !document.querySelector(\"[data-sub-name]\")?.offsetParent;"));
  await c.click("[data-sub-new-ocr]");
  await waitFor("return [...document.querySelectorAll(\"[data-ocr-page]\")].some((x) => x.offsetParent);", 8000);
  // ซับภาพใหม่เปิดแบบหน้าแก้ซับภาพ เมนูสามแบบ เลือกแก้ซับกับวิดีโอ ดูซับกับ OCR กดไม่ได้ ไม่มีแถบแบบการดูของซับตัวหนังสือ (BUGS ข้อ 261.1 · ปุ่ม OCR ข้อ 261.5)
  const nimg = await q("const s = [...document.querySelectorAll(\"[data-sub-newimage]\")].find((x) => x.offsetParent); return { seg: s ? [...s.querySelectorAll(\"button\")].map((b) => [b.textContent.trim(), b.getAttribute(\"aria-pressed\") === \"true\", b.getAttribute(\"aria-disabled\") === \"true\"]) : null, tabs: [...document.querySelectorAll(\"[data-sub-tabs]\")].some((x) => x.offsetParent) };");
  const blankOcr = await q("const v = (s) => [...document.querySelectorAll(s)].find((x) => x.offsetParent); return { page: !!v(\"[data-ocr-page]\"), empty: document.querySelectorAll(\"tr[data-ocr-empty]\").length, emptyH: Math.round(v(\"tr[data-ocr-empty]\")?.getBoundingClientRect().height ?? 0), start: v(\"[data-ocr-start]\")?.getAttribute(\"aria-disabled\") ?? null, edit: !!v(\"[data-ocr-edit-empty]\"), editBtns: [...(v(\"[data-ocr-edit-empty]\")?.querySelectorAll(\"button.btn-wait\") ?? [])].length, sum: !!v(\"[data-ocr-sum]\"), vob: !!v(\"[data-ocr-vob-open]\"), opening: !!v(\".ocr-opening, [data-ocr-opening]\") };");
  check("ซับภาพใหม่เปิดหน้า OCR แบบเปล่า เมนูเลือก OCR ไว้ ดูซับกดไม่ได้ ตารางมีแถวว่าง 30 แถว มีโครงครบ แถบสรุป ช่องแก้ข้อความ ปุ่มเริ่มอ่านกดไม่ได้ ไม่มีสีของ VobSub ไม่มีแถบแบบการดู (BUGS 261.3 261.7 261.8)", JSON.stringify(nimg.seg) === JSON.stringify([["ดูซับ", false, true], ["OCR เป็นตัวหนังสือ", true, false], ["แก้ซับกับวิดีโอ", false, false]]) && !nimg.tabs && blankOcr.page && blankOcr.empty === 30 && blankOcr.emptyH >= 36 && blankOcr.start === "true" && blankOcr.edit && blankOcr.editBtns === 7 && blankOcr.sum && !blankOcr.vob && !blankOcr.opening, JSON.stringify({ nimg, blankOcr }));
  // สลับไปแก้ซับกับวิดีโอ พิมพ์ข้อความแล้วบันทึกเป็น PGS ได้เหมือนเดิม
  await q("[...document.querySelectorAll(\"[data-sub-newimage] button\")].find((b) => b.textContent.trim() === \"แก้ซับกับวิดีโอ\")?.click(); return 1;");
  await waitFor("return document.querySelectorAll(\"tr[data-i]\").length === 1 && !!document.querySelector(\".se textarea\");", 8000);
  await c.click(".se textarea"); await c.type("ภาพ"); await sleep(400);
  await q("[...document.querySelectorAll(\"button\")].find((b) => b.textContent.trim().startsWith(\"บันทึกกำลังบันทึก\"))?.click(); return 1;");
  check("ซับภาพใหม่ กดบันทึกแล้วเปิดหน้าต่างส่งออก PGS", await waitFor("return [...document.querySelectorAll(\".dlg, [role=dialog]\")].some((d) => d.innerText.startsWith(\"ส่งออกเป็น PGS\"));", 4000));
  await c.key("Escape"); await sleep(300);
  await q("window.__subClear(); return 1;");
} finally {
  await q(vkeep == null ? "localStorage.removeItem(\"movieShelf.watchPrefs\"); return 1;" : `localStorage.setItem("movieShelf.watchPrefs", ${JSON.stringify(vkeep)}); return 1;`).catch(() => {});
  await q(keep == null ? "localStorage.removeItem('movieShelf.subPrefs'); return 1;" : `localStorage.setItem('movieShelf.subPrefs', ${JSON.stringify(keep)}); return 1;`);
  await q("window.__subClear?.(); delete window.__subSaveAs; location.reload(); return 1;").catch(() => {});
  await c.send("Emulation.clearDeviceMetricsOverride", {}).catch(() => {});
  c.close();
}
const pass = results.filter(Boolean).length;
console.log(`\n${pass === results.length ? "✅" : "❌"} ผ่าน ${pass} จาก ${results.length}`);
process.exit(pass === results.length ? 0 : 1);
