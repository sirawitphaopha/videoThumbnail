// part-2 · ส่วนหนึ่งของ check-av.mjs บรรทัด 241 ถึง 495 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// มี ตัวช่วยหาดีเลย์ (ขั้น 5) · พากย์ไทยที่เลื่อนจริง 120 ms · เสียง PAL 25 fps · ตัวดูซับ (ขั้น 6) · ซับตัวหนังสือ แบบ Aegisub แบบอ่านยาว แบบ notepad · ดีเลย์ +500 ของซับไทยเลื่อนเวลาที่แสดง
// ไฟล์หลักนำเข้าส่วนต่าง ๆ ตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { AV, MOVIE, c, check, drop, h0, ident, join, q, sha, shot, sleep, waitFor } from "./part-1.mjs";

// ---------- ตัวช่วยหาดีเลย์ (ขั้น 5) · พากย์ไทยที่เลื่อนจริง 120 ms · เสียง PAL 25 fps ----------
const clickTextAny = (sel, text) =>
  c.evaluate(
    `[...document.querySelectorAll(${JSON.stringify(sel)})].find(b => b.innerText.trim() === ${JSON.stringify(text)}).click()`,
  );
const findRow = (text) =>
  `[...document.querySelectorAll('.trk:not(.head)')].find(r => r.innerText.includes(${JSON.stringify(text)}))`;
// กดเลือกเฉพาะแถวที่ยังไม่ได้เลือก · เพิ่มไฟล์แล้วโปรแกรมเลือกแถวนั้นให้เอง และกดแถวเดิมซ้ำเป็นการพับเก็บส่วนตั้งค่าแทร็ก (BUGS ข้อ 33)
const selectRow = (text) =>
  c.evaluate(`(() => { const r = ${findRow(text)}; if (!r.classList.contains("sel")) r.click(); return true; })()`);
await selectRow("พากย์ไทย DELAY");
await waitFor("return !!document.querySelector('[data-find-delay]')", 8000);
await c.evaluate("document.querySelector('[data-find-delay]').click()");
await waitFor("return !!document.querySelector('[data-delay-dialog]')", 8000);
const gotRes = await waitFor(
  "const r = document.querySelector('[data-delay-res]')?.dataset.delayRes; return r && r !== 'finding'",
  60000,
);
await waitFor("return !!document.querySelector('[data-lane=b]')", 20000);
await sleep(400);
const dres = await q(
  "return document.querySelector('[data-delay-res]')?.dataset.delayRes + ' · ' + document.querySelector('[data-delay-res]')?.innerText.replace(/\\s+/g, ' ')",
);
const dnum = Number((dres.match(/โปรแกรมหาให้(?:ได้)? ([−+]?[\d,]+) ms/) || [])[1]?.replace("−", "-").replace(",", ""));
check(
  "กดหาค่าดีเลย์ของพากย์ไทย (เลื่อนจริง 120 ms ชื่อไฟล์ DELAY -120ms) โปรแกรมหาได้ −120 ±10 ms ตรงกับค่าในชื่อไฟล์ เทียบ 3 ช่วงได้ค่าเดียวกัน ไม่ต้องตั้งความเร็ว",
  gotRes &&
    dres.startsWith("ok") &&
    Math.abs(dnum + 120) <= 10 &&
    dres.includes("ตรงกับค่าในชื่อไฟล์") &&
    dres.includes("ไม่ต้องตั้งความเร็วเสียง"),
  dres.slice(0, 200),
);
const lanes = await q(
  "return [...document.querySelectorAll('[data-lane]')].map(cv => { const g = cv.getContext('2d'), d = g.getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 2] > d[i] + 40 || d[i] < 230) n++; return n; })",
);
check(
  "คลื่นเสียงเดิมกับเสียงใหม่วาดซ้อนกันสองเลน มีคลื่นจริงทั้งคู่",
  lanes.length === 2 && lanes.every((n) => n > 2000),
  lanes.join(","),
);
// ปุ่ม + สามครั้ง ดีเลย์บนจอเลื่อนตาม บอกว่าต่างจากที่โปรแกรมหาได้ · พิมพ์กลับ
for (let i = 0; i < 3; i++)
  await c.evaluate("document.querySelector('[data-delay-dialog] [aria-label=\"เพิ่มดีเลย์ 10 ms\"]').click()");
await sleep(250);
const moved = await q(
  "return document.querySelector('[data-dv]').innerText + ' · ' + (document.querySelector('[data-delay-moved]')?.innerText ?? '')",
);
check(
  "กดปุ่ม + สามครั้ง ดีเลย์บนเลนเสียงใหม่เปลี่ยนตาม บอกว่าต่างจากค่าที่โปรแกรมหาได้",
  moved.startsWith(String(dnum + 30).replace("-", "−")) && moved.includes("ต่างจากที่โปรแกรมหาได้"),
  moved.slice(0, 120),
);
await c.evaluate(
  `(() => { const i = document.querySelector('[data-delay-num]'); i.focus(); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, ${JSON.stringify(String(dnum))}); i.dispatchEvent(new Event('input', { bubbles: true })); })()`,
);
await sleep(80);
await c.evaluate(
  "document.querySelector('[data-delay-num]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))",
);
await sleep(250);
await shot("15-ตัวช่วยหาดีเลย์.png", "[role=dialog]", 8);
// ลองฟัง 20 วินาที · รุ่นทดสอบทำไฟล์แต่ไม่เปิดโปรแกรมเล่น (ไม่ให้เด้งขึ้นจอ)
await c.evaluate("window.__delayDry = true; document.querySelector('[data-delay-play]').click()");
await waitFor("return !!document.querySelector('[data-delay-preview]')", 60000);
const pfile = await q("return document.querySelector('[data-delay-preview]')?.dataset.file ?? ''");
const pj = pfile ? ident(pfile) : {};
const pt = (pj.tracks ?? []).map((t) => t.type + ":" + t.codec).join(",");
const pdur = (pj.container?.properties?.duration ?? 0) / 1e9;
check(
  "ลองฟัง 20 วินาที ทำไฟล์ชั่วคราวในโฟลเดอร์ของโปรแกรม ภาพจากหนัง เสียงพากย์ไทยใส่ดีเลย์ ยาวราว 20 วินาที · ไฟล์หนังไม่ถูกแก้",
  pfile.includes("delay-preview-") &&
    pt.startsWith("video:") &&
    pt.includes("audio:AC-3") &&
    !pt.includes("AAC") &&
    pdur > 18 &&
    pdur < 23 &&
    sha(MOVIE) === h0,
  `${pt} · ${pdur.toFixed(1)} วินาที`,
);
await c.evaluate("document.querySelector('[data-delay-use]').click()");
await sleep(300);
const rowDelay = await q(`return ${findRow("พากย์ไทย DELAY")}.querySelector('.avnum').value`);
check(
  "กดใช้ค่านี้ ช่องดีเลย์ของแถวพากย์ไทยเป็นค่าที่หาได้",
  rowDelay === String(dnum).replace("−", "-") || Number(rowDelay.replace("−", "-")) === dnum,
  rowDelay,
);
// เสียง PAL 25 fps · เทียบตรง ๆ ไม่ติด ยืดแล้วตรง เสนอคู่ 25 → 23.976 · ปุ่มไปตั้งในแผงตั้งค่าเสียง
await drop([join(AV, "ดาวตก (2024) PAL 25fps.ac3")]);
await waitFor(`return !!${findRow("PAL 25fps")}`, 20000);
await selectRow("PAL 25fps");
await waitFor("return !!document.querySelector('[data-find-delay]')", 8000);
await c.evaluate("document.querySelector('[data-find-delay]').click()");
const gotPal = await waitFor(
  "const r = document.querySelector('[data-delay-res]')?.dataset.delayRes; return r && r !== 'finding'",
  60000,
);
await waitFor("return !!document.querySelector('[data-lane=b]')", 20000);
await sleep(400);
const pres = await q(
  "return document.querySelector('[data-delay-res]')?.dataset.delayRes + ' · ' + document.querySelector('[data-delay-res]')?.innerText.replace(/\\s+/g, ' ')",
);
check(
  "เสียง PAL 25 fps โปรแกรมบอกว่าเร็วไม่เท่าหนัง เสนอคู่ความเร็ว 25 → 23.976 บอกว่าเทียบตรง ๆ ตรงกันน้อย",
  gotPal && pres.startsWith("speed") && pres.includes("25 → 23.976") && pres.includes("แผ่นยุโรป PAL"),
  pres.slice(0, 200),
);
// ต้องยืดความเร็ว ไฟล์ลองฟังใส่ได้แค่ดีเลย์ ช่วงกลางเรื่องจะคนละฉาก · ปุ่มลองฟังกดไม่ได้ พร้อมบอกเหตุ (ผู้ช่วยตรวจขั้น 10 ข้อ 7)
const np = await q(
  "return (document.querySelector('[data-delay-play]')?.getAttribute('aria-disabled') ?? '') + ' · ' + (document.querySelector('[data-delay-noplay]')?.innerText ?? '')",
);
check(
  "เสียงต้องยืดความเร็ว ปุ่มลองฟังกดไม่ได้ บอกว่าลองฟังยังใส่ความเร็วไม่ได้",
  np.startsWith("true · ") && np.includes("ใส่ความเร็วเสียงไม่ได้"),
  np,
);
const palFound = await q("return document.querySelector('[data-delay-num]').value");
await shot("16-ตัวช่วยหาดีเลย์-PAL.png", "[role=dialog]", 8);
await c.evaluate("document.querySelector('[data-delay-speed]').click()");
await waitFor("return !!document.querySelector('[data-codec-panel]')", 15000);
await sleep(400);
const spd = await q(
  "return [...document.querySelectorAll('[data-codec-panel] [data-extra] .dd')].map(d => d.innerText).join('|')",
);
check("กดปุ่มตั้งความเร็วในตัวช่วยหาดีเลย์ แผงตั้งค่าเสียงเปิดพร้อมความเร็ว 25 → 23.976", spd.includes("25 → 23.976"), spd);
await clickTextAny("[role=dialog] button", "ยกเลิก");
await sleep(300);
// กดตั้งความเร็วแล้ว ดีเลย์ที่หาได้ต้องใส่ให้แถวด้วย (ข้อ 8 · เดิมค่าหาย)
const palRow = await q(`return ${findRow("PAL 25fps")}.querySelector('.avnum').value`);
check(
  "กดตั้งความเร็วจากตัวช่วยหาดีเลย์ ช่องดีเลย์ของแถวเป็นค่าที่หาได้ ไม่หาย",
  palRow.replace("−", "-") === palFound.replace("−", "-") && palRow !== "0",
  `แถว ${palRow} · หาได้ ${palFound}`,
);
await c.evaluate(`${findRow("PAL 25fps")}.querySelector('[data-remove]').click()`);
await sleep(300);
check(
  "เอาไฟล์ PAL ที่ลากมาทดสอบออกแล้ว แถวกลับเป็นเหมือนเดิม",
  !(await q(`return !!${findRow("PAL 25fps")}`)) && !(await q("return !!document.querySelector('[data-codec-panel]')")),
);

// ---------- ตัวดูซับ (ขั้น 6) · ซับตัวหนังสือ แบบ Aegisub แบบอ่านยาว แบบ notepad · ดีเลย์ +500 ของซับไทยเลื่อนเวลาที่แสดง ----------
const openSub = async (text) => {
  await c.evaluate(`${findRow(text)}.querySelector('[data-subview]').click()`);
  await waitFor("return !!document.querySelector('[data-subviewer]')", 8000);
};
// ปุ่มปิดของตัวดูซับ (data-sv-close) ซับตัวหนังสืออยู่แถบล่าง ซับรูปอยู่แถวปุ่มเปลี่ยนหน้า (BUGS ข้อ 141)
const closeDlg = async () => {
  await c.evaluate("document.querySelector('[data-sv-close]').click()");
  await sleep(250);
};
await openSub("(2024).th.srt");
await waitFor("return document.querySelectorAll('[data-sub-table] tbody tr').length > 0", 15000);
const subRows = await q(
  "return [...document.querySelectorAll('[data-sub-table] tbody tr')].map(r => [...r.children].map(td => td.innerText).join('|'))",
);
const subHead = await q("return document.querySelector('[data-subviewer] .small').innerText");
check(
  "กดรูปตาในแถวซับไทย เปิดแบบ Aegisub ตาราง 3 บรรทัด เวลาเลื่อนตามดีเลย์ +500 (1.00 เป็น 1.50) ช่องตัว/วิ ข้อความภาษาไทยครบ",
  subRows.length === 3 &&
    subRows[0].startsWith("1|0:00:01.50|0:00:04.50|3.00|") &&
    subRows[0].includes("ซับไตเติลภาษาไทย") &&
    subHead.includes("ดีเลย์ +500 ms") &&
    subHead.includes("3 บรรทัด"),
  subRows[0] + " · " + subHead,
);
const frameOk = await waitFor(
  "const i = document.querySelector('[data-vframe] img'); return i && i.complete && i.naturalWidth > 0",
  20000,
);
const audOk = await waitFor("return !!document.querySelector('[data-aud]')", 20000);
await c.evaluate("document.querySelectorAll('[data-sub-table] tbody tr')[1].click()");
await waitFor("return document.querySelector('[data-vframe] .vsub')?.innerText.includes('ไฟล์ทดสอบ')", 8000);
const vsub = await q(
  "return document.querySelector('[data-vframe] .vsub').innerText + ' · ' + document.querySelector('[data-vframe] .vtime').innerText + ' · ' + document.querySelectorAll('[data-sub-table] tr.on').length",
);
check(
  "ภาพหนังตรงเวลานั้นขึ้น คลื่นเสียงช่วงนั้นขึ้น · กดบรรทัด 2 ซับที่ทับภาพกับเวลาเปลี่ยนเป็นบรรทัด 2",
  frameOk && audOk && vsub.startsWith("ไฟล์ทดสอบของโปรแกรม") && vsub.includes("0:00:05.50 · 1"),
  vsub,
);
await sleep(800);
await shot("17-ดูซับ-Aegisub.png", "[role=dialog]", 8);
const findH = await q(
  "return [...new Set([...document.querySelectorAll('[data-sub-q], [data-sub-q] ~ button')].map(e => Math.round(e.getBoundingClientRect().height)))]",
);
check("แถวค้นในซับ ช่องค้นกับปุ่มก่อนหน้า ถัดไป สูงเท่ากัน", findH.length === 1, findH.join(","));
await clickTextAny("[data-subviewer] .seg button", "ความถี่");
const specOk = await waitFor(
  "const cv = document.querySelector('[data-aud]'); if (!cv) return false; const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let light = 0, all = 0; for (let i = 0; i < d.length; i += 16) { all++; if (d[i + 1] > 235) light++; } return all > 1000 && light / all < 0.1",
  20000,
);
const playBtn = await q("return (document.querySelector('[data-sub-play]')?.innerText ?? '').replace(/\\s+/g, ' ')");
check(
  "แบบ Aegisub กดความถี่ คลื่นเปลี่ยนเป็นภาพความถี่ (คำสั่งเดียวกับหน้ากราฟเสียง) · มีปุ่มเปิดเล่นที่เวลาบรรทัด (ไม่กด เพราะจะเปิดโปรแกรมเล่นขึ้นจอ)",
  specOk && playBtn.startsWith("เปิดเล่นที่ 0:00:05"),
  playBtn,
);
await sleep(300);
await shot("17-ดูซับ-ความถี่.png", "[data-subviewer] .aegtop", 8);
await clickTextAny("[data-subviewer] .seg button, [role=dialog] .seg button", "แบบอ่านยาว");
await waitFor("return !!document.querySelector('[data-long-view]')", 5000);
await c.evaluate(
  `(() => { const i = document.querySelector('[data-sub-q]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, 'ไฟล์'); i.dispatchEvent(new Event('input', { bubbles: true })); })()`,
);
await sleep(300);
const longHit = await q(
  "return document.querySelector('[data-sub-hits]').innerText + ' · ' + document.querySelectorAll('[data-long-view] mark').length",
);
check("แบบอ่านยาว ค้นคำว่า ไฟล์ เจอ 1 ที่ ไฮไลต์คำที่เจอ", longHit.startsWith("เจอ 1 ที่") && longHit.endsWith("· 1"), longHit);
await clickTextAny("[role=dialog] .seg button", "แบบ notepad");
await waitFor("return !!document.querySelector('[data-notepad-view]')", 5000);
await c.evaluate(
  `(() => { const i = document.querySelector('[data-sub-q]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, '-->'); i.dispatchEvent(new Event('input', { bubbles: true })); })()`,
);
await sleep(300);
const pad = await q(
  "return document.querySelectorAll('[data-notepad-view] .npl').length + ' · ' + document.querySelector('[data-notepad-view] .npl .ln').innerText + ' · ' + document.querySelector('[data-sub-hits]').innerText + ' · ' + document.querySelector('.npst').innerText.replace(/\\s+/g, ' ')",
);
check(
  "แบบ notepad เปิดไฟล์จริงมีเลขบรรทัด ค้น --> เจอ 3 ที่ (บรรทัดเวลาของ 3 บรรทัดซับ) บอก SRT UTF-8",
  Number(pad.split(" · ")[0]) >= 11 &&
    pad.includes("· 1 ·") &&
    pad.includes("เจอ 3 ที่") &&
    pad.includes("SRT") &&
    pad.includes("UTF-8"),
  pad,
);
await shot("18-ดูซับ-notepad.png", "[role=dialog]", 8);
await closeDlg();
// ซับไทยเข้ารหัสแบบเก่า อ่านได้เหมือนซับ UTF-8
await openSub("tis620");
await clickTextAny("[role=dialog] .seg button", "แบบ Aegisub"); // ตัวดูซับจำแบบที่ใช้ล่าสุด รอบก่อนปิดไว้ที่แบบ notepad
await waitFor("return document.querySelectorAll('[data-sub-table] tbody tr').length > 0", 15000);
const tisRow = await q("return document.querySelector('[data-sub-table] tbody tr td:last-child').innerText");
await clickTextAny("[role=dialog] .seg button", "แบบ notepad");
await waitFor("return !!document.querySelector('.npst')", 5000);
const tisCs = await q("return document.querySelector('.npst').innerText");
check(
  "ซับไทย TIS-620 อ่านได้ ข้อความเหมือนซับ UTF-8 บอกว่าเป็น TIS-620",
  tisRow.includes("ซับไตเติลภาษาไทย") && tisCs.includes("TIS-620"),
  tisRow + " · " + tisCs.replace(/\s+/g, " "),
);
await closeDlg();
// ซับ VTT
await openSub(".en.vtt");
await clickTextAny("[role=dialog] .seg button", "แบบ Aegisub"); // ตัวดูซับจำแบบที่ใช้ล่าสุด รอบก่อนปิดไว้ที่แบบ notepad
await waitFor("return document.querySelectorAll('[data-sub-table] tbody tr').length > 0", 15000);
const vttRows = await q(
  "return document.querySelectorAll('[data-sub-table] tbody tr').length + ' · ' + document.querySelector('[data-sub-table] tbody tr td:last-child').innerText",
);
check("ซับ VTT เปิดได้ 2 บรรทัด", vttRows.startsWith("2 · "), vttRows);
await closeDlg();

export {
  clickTextAny,
  findRow,
  selectRow,
  gotRes,
  dres,
  dnum,
  lanes,
  moved,
  pfile,
  pj,
  pt,
  pdur,
  rowDelay,
  gotPal,
  pres,
  np,
  palFound,
  spd,
  palRow,
  openSub,
  closeDlg,
  subRows,
  subHead,
  frameOk,
  audOk,
  vsub,
  findH,
  specOk,
  playBtn,
  longHit,
  pad,
  tisRow,
  tisCs,
  vttRows,
};
