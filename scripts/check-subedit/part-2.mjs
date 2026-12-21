// part-2 · ส่วนหนึ่งของ check-subedit.mjs เนื้อในบล็อก try บรรทัด 291 ถึง 617 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// มี เปิดไฟล์ ASS ข้างหนัง แก้ทุกช่อง · บันทึก · เปลี่ยนแทร็กตอนยังไม่บันทึก · 2,000 บรรทัด · ขนาดจอ
// ไฟล์หลักเรียกตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { S, TMP, c, check, existsSync, q, readFileSync, sleep, waitFor, writeFileSync } from "./head.mjs";
import { ASS2, ED, MKV, docNow, keyDown, rows, setInput } from "./part-1.mjs";

// ---------- เปิดไฟล์ ASS ข้างหนัง แก้ทุกช่อง ----------
await q("window.__subClear(); return 1;");
await q(`window.__subOpen(${JSON.stringify(ASS2)}); return 1;`);
await waitFor(`return !!document.querySelector('${ED} [data-se-text]')`, 10000);
await c.shot("docs/report-2026-11-13/แก้ซับ-ขั้น3/1-หน้าแก้ซับ-1280.png");
// พิมพ์ในช่องข้อความ
await c.click(`${ED} [data-se-text]`);
await q(
  `const t = document.querySelector('${ED} [data-se-text]'); t.setSelectionRange(t.value.length, t.value.length); return 1;`,
);
await c.type(" เพิ่ม");
await sleep(200);
const t1 = await q(
  `return { box: document.querySelector('${ED} [data-se-text]').value, row: document.querySelector('${ED} tr.on').lastElementChild.innerText, state: document.querySelector('[data-se-state]').innerText };`,
);
check(
  "พิมพ์ในช่อง ตารางเปลี่ยนตามทันที บอกว่าแก้แล้ว 1 บรรทัดยังไม่บันทึก",
  t1.box.endsWith(" เพิ่ม") && t1.row.endsWith(" เพิ่ม") && t1.state.includes("แก้แล้ว 1 บรรทัด"),
  JSON.stringify(t1),
);
check("แถวที่แก้มีแถบสีหน้าแถว", await q(`return document.querySelector('${ED} tr.on').classList.contains('se-edited');`));
// Ctrl+Z ตอนแป้นเป็นภาษาไทย (key เป็นตัวไทย code ยังเป็น KeyZ)
await keyDown("KeyZ", "ผ", 2);
await sleep(200);
check(
  "Ctrl+Z ตอนแป้นเป็นไทย เลิกทำได้ ข้อความกลับเป็นเดิม",
  await q(
    `return !document.querySelector('${ED} [data-se-text]').value.includes('เพิ่ม') && ${S}.get().dirty === false;`,
  ),
);
await keyDown("KeyY", "น", 2);
await sleep(200);
check("Ctrl+Y ทำซ้ำได้", await q(`return document.querySelector('${ED} [data-se-text]').value.endsWith(' เพิ่ม');`));
// เวลาเริ่ม จบ ความยาว
await setInput(`${ED} [data-se-time=start]`, "0:00:00.80");
await sleep(150);
const tm = await q(`const e = ${S}.get().doc.events.find((x) => x.id === ${S}.get().active); return [e.start, e.end];`);
check("พิมพ์เวลาเริ่มแล้วเปลี่ยน เวลาจบเท่าเดิม", tm[0] === 800 && tm[1] === 3400, JSON.stringify(tm));
await setInput(`${ED} [data-se-time=dur]`, "5");
await sleep(150);
const tm2 = await q(
  `const e = ${S}.get().doc.events.find((x) => x.id === ${S}.get().active); return [e.start, e.end];`,
);
check("พิมพ์ความยาว เปลี่ยนเวลาจบอย่างเดียว (แบบ Aegisub)", tm2[0] === 800 && tm2[1] === 5800, JSON.stringify(tm2));
await setInput(`${ED} [data-se-time=end]`, "abc");
await sleep(150);
check(
  "พิมพ์เวลาผิดรูปแบบ ช่องขอบแดง ค่าไม่เปลี่ยน",
  await q(
    `const el = document.querySelector('${ED} [data-se-time=end]'); return el.classList.contains('err') && ${S}.get().doc.events.find((x) => x.id === ${S}.get().active).end === 5800;`,
  ),
);
await setInput(`${ED} [data-se-time=end]`, "0:00:05.80");
// ปุ่มตัวหนา ห่อข้อความที่เลือก
await q(`const t = document.querySelector('${ED} [data-se-text]'); t.focus(); t.setSelectionRange(0, 5); return 1;`);
await q(`document.querySelector('${ED} [data-se-tag=b]').click(); return 1;`);
await sleep(150);
check(
  "ปุ่มตัวหนาห่อข้อความที่เลือกด้วย {\\b1} {\\b0}",
  await q(`return document.querySelector('${ED} [data-se-text]').value.startsWith('{\\\\b1}สวัสด{\\\\b0}');`),
);
// ช่องของ ASS
await setInput(`${ED} [data-se-actor]`, "เหนือ");
await setInput(`${ED} [data-se-margin='2']`, "40");
await sleep(150);
const ff = await q(
  `const e = ${S}.get().doc.events.find((x) => x.id === ${S}.get().active); return [e.actor, e.marginV];`,
);
check("แก้ตัวละครกับระยะขอบได้", ff[0] === "เหนือ" && ff[1] === 40, JSON.stringify(ff));
// หน้าต่างเลือกฟอนต์
await q(
  `const t = document.querySelector('${ED} [data-se-text]'); t.focus(); t.setSelectionRange(t.value.length - 5, t.value.length); return 1;`,
);
await q(`document.querySelector('${ED} [data-se-fn]').click(); return 1;`);
check(
  "ปุ่ม fn เปิดหน้าต่างเลือกฟอนต์ รายชื่อฟอนต์ในเครื่องขึ้น",
  await waitFor("return document.querySelectorAll('[data-font-dialog] [data-font]').length > 10", 15000),
);
await q(
  `const i = document.querySelector('[data-font-q]'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(i, 'arial'); i.dispatchEvent(new Event('input', { bubbles: true })); return 1;`,
);
await sleep(200);
await q(
  `document.querySelector('[data-font="Arial"]')?.click(); const s = document.querySelector('[data-font-size]'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(s, '64'); s.dispatchEvent(new Event('input', { bubbles: true })); return 1;`,
);
await sleep(150);
await sleep(400);
await c.shot("docs/report-2026-11-13/แก้ซับ-ขั้น3/2-เลือกฟอนต์.png", ".dlg", 10);
await q("document.querySelector('[data-font-apply]').click(); return 1;");
await sleep(200);
check(
  "ใช้ฟอนต์แล้วใส่ \\fn \\fs ตรงข้อความที่เลือก พร้อมแท็กคืนค่าท้าย",
  await q(
    `const v = document.querySelector('${ED} [data-se-text]').value; return v.includes('{\\\\fnArial\\\\fs64}') && v.endsWith('{\\\\fn\\\\fs}');`,
  ),
);
// แทรก แยก รวม ลบ
const n0 = (await docNow()).events.length;
await q(`document.querySelector('${ED} [data-se-insert]').click(); return 1;`);
await sleep(150);
// ยาว 3 วินาทีแต่ไม่ล้ำเวลาเริ่มของบรรทัดอื่นทุกบรรทัด รวมบรรทัดความคิดเห็น (insert_after ของ Aegisub ที่ขั้น 6 ลอกมา)
const ins = await q(
  `const d = ${S}.get(); const i = d.doc.events.findIndex((e) => e.id === d.active); const s = d.doc.events[i].start; return { n: d.doc.events.length, start: s, prevEnd: d.doc.events[i - 1].end, len: d.doc.events[i].end - s, want: Math.min(3000, ...d.doc.events.filter((e) => e.id !== d.active && e.start >= s).map((e) => e.start - s)) };`,
);
check(
  "แทรกบรรทัด เริ่มที่เวลาจบของบรรทัดก่อน ยาว 3 วินาทีแต่ไม่ล้ำบรรทัดถัดไป เลือกบรรทัดใหม่",
  ins.n === n0 + 1 && ins.start === ins.prevEnd && ins.len === ins.want && ins.len > 0,
  JSON.stringify(ins),
);
await q(`document.querySelector('${ED} [data-se-delete]').click(); return 1;`);
await sleep(150);
check("ลบบรรทัดที่แทรก จำนวนกลับเท่าเดิม", (await docNow()).events.length === n0);
// เลือกบรรทัด "ฉากที่สอง" แล้วแยกตรงคำว่า ขึ้นบรรทัดใหม่
await q(
  `const r = [...document.querySelectorAll('${ED} [data-sub-table] tbody tr[data-id]')].find((x) => x.innerText.includes('ฉากที่สอง')); r.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })); return 1;`,
);
await sleep(150);
await q(
  `const t = document.querySelector('${ED} [data-se-text]'); t.focus(); const k = t.value.indexOf('ขึ้นบรรทัดใหม่'); t.setSelectionRange(k, k); return 1;`,
);
await q(`document.querySelector('${ED} [data-se-split]').click(); return 1;`);
await sleep(150);
const sp = await q(
  `const d = ${S}.get(); const i = d.doc.events.findIndex((e) => e.id === d.active); const a = d.doc.events[i - 1], b = d.doc.events[i]; return { n: d.doc.events.length, a: a.text, b: b.text, cut: a.end === b.start, inside: a.start < a.end && b.start < b.end };`,
);
check(
  "แยกตรงเคอร์เซอร์ได้สองบรรทัด เวลาต่อกันพอดี",
  sp.n === n0 + 1 && sp.b === "ขึ้นบรรทัดใหม่" && !sp.a.endsWith("\\N") && sp.cut && sp.inside,
  JSON.stringify(sp),
);
await q(
  `const d = ${S}.get(); const i = d.doc.events.findIndex((e) => e.id === d.active); ${S}.select([d.doc.events[i - 1].id, d.active], d.doc.events[i - 1].id); return 1;`,
);
await q(`document.querySelector('${ED} [data-se-join]').click(); return 1;`);
await sleep(150);
const jn = await q(
  `const d = ${S}.get(); const e = d.doc.events.find((x) => x.id === d.active); return { n: d.doc.events.length, t: e.text };`,
);
check(
  "รวมสองบรรทัดที่เลือก ต่อข้อความด้วยเว้นวรรคแบบ Aegisub",
  jn.n === n0 && jn.t.endsWith(" ขึ้นบรรทัดใหม่"),
  JSON.stringify(jn),
);
// เลือกหลายแถว Ctrl และ Shift
await q(
  `const rs = [...document.querySelectorAll('${ED} [data-sub-table] tbody tr[data-id]')]; rs[1].dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })); rs[3].dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0, ctrlKey: true })); return 1;`,
);
await sleep(100);
const s1 = await q(`return ${S}.get().sel.length;`);
await q(
  `const rs = [...document.querySelectorAll('${ED} [data-sub-table] tbody tr[data-id]')]; rs[5].dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0, shiftKey: true })); return 1;`,
);
await sleep(100);
const s2 = await q(`return ${S}.get().sel.length;`);
check("Ctrl กับคลิกเลือกเพิ่มได้ Shift เลือกเป็นช่วง", s1 === 2 && s2 === 3, `${s1} ${s2}`);
// แท็กในตาราง
await q(
  `[...document.querySelectorAll('${ED} .se-gridbar .seg button')].find((b) => b.innerText.includes('ย่อเป็น')).click(); return 1;`,
);
await sleep(100);
check(
  "ย่อแท็กในตารางเป็น ☀",
  (await rows()).some((t) => t.includes("☀")) && !(await rows()).some((t) => t.includes("{\\")),
);
await q(
  `[...document.querySelectorAll('${ED} .se-gridbar .seg button')].find((b) => b.innerText.includes('แท็กเต็ม')).click(); return 1;`,
);

// ---------- บันทึก ----------
await keyDown("KeyS", "ห", 2);
check(
  "Ctrl+S ตอนแป้นเป็นไทย บันทึกทับได้ บอกว่าบันทึกแล้ว",
  await waitFor(
    `return document.querySelector('[data-se-state]').innerText.includes('บันทึกแล้ว') && ${S}.get().dirty === false`,
    6000,
  ),
);
const savedTxt = readFileSync(ASS2, "utf8").replace(/\r\n/g, "\n");
check(
  "ในไฟล์มีที่แก้ บรรทัดที่ไม่ได้แก้เหมือนเดิม",
  savedTxt.includes("{\\fnArial\\fs64}") &&
    savedTxt.includes(",เหนือ,0,0,40,,") &&
    savedTxt.includes("Dialogue: 2,0:00:12.00,0:00:15.90,Song,,0,0,0,Banner;12;0;30,ร้องเพลง") &&
    savedTxt.includes("[Aegisub Extradata]"),
);
// ไฟล์ถูกแก้จากที่อื่น
writeFileSync(ASS2, savedTxt.replace("ฉากสุดท้าย", "แก้จากโปรแกรมอื่น"));
await q(`${S}.updateEvent(${S}.get().active, { effect: "x" }, "แก้เอฟเฟกต์"); return 1;`);
await q(`document.querySelector('[data-se-save]').click(); return 1;`);
check(
  "ไฟล์ถูกแก้จากที่อื่นหลังเปิด ถามก่อนบันทึกทับ",
  await waitFor("return !!document.querySelector('[data-se-changed-force]')", 5000),
);
await sleep(400);
await c.shot("docs/report-2026-11-13/แก้ซับ-ขั้น3/3-ไฟล์ถูกแก้จากที่อื่น.png", ".dlg", 10);
await q("document.querySelector('[data-se-changed-force]').click(); return 1;");
check(
  "กดบันทึกทับแล้วบันทึกได้",
  (await waitFor(`return ${S}.get().dirty === false`, 6000)) &&
    !readFileSync(ASS2, "utf8").replace(/\r\n/g, "\n").includes("แก้จากโปรแกรมอื่น"),
);
// บันทึกเป็น SRT เตือนสิ่งที่หาย · ชื่อชนตั้งชื่อใหม่ต่อเลข
await q(`document.querySelector('[data-se-saveas]').click(); return 1;`);
await waitFor("return !!document.querySelector('[data-se-saveas-dlg]')", 4000);
await q(
  `[...document.querySelectorAll('[data-se-saveas-dlg] .seg button')].find((b) => b.innerText === 'SRT').click(); return 1;`,
);
check(
  "เลือก SRT แล้วบอกสิ่งที่หายครบ",
  await waitFor(
    "const t = document.querySelector('[data-se-lost]')?.innerText ?? ''; return t.includes('ชื่อตัวละคร') && t.includes('ลำดับชั้น') && t.includes('ความคิดเห็น') && t.includes('ระยะขอบ') && t.includes('เอฟเฟกต์') && t.includes('แท็กฟอนต์')",
    5000,
  ),
);
check(
  "ที่เก็บตั้งต้นอยู่ข้างไฟล์เดิม นามสกุล .srt",
  await q("return document.querySelector('[data-se-saveas-path]').innerText.endsWith('ฉากตัด (2025).th.srt');"),
);
await sleep(400);
await c.shot("docs/report-2026-11-13/แก้ซับ-ขั้น3/4-บันทึกเป็น-SRT.png", ".dlg", 10);
await q("document.querySelector('[data-se-saveas-ok]').click(); return 1;");
check(
  "มีไฟล์ชื่อนี้อยู่แล้ว ไม่เขียนทับ ถามตั้งชื่อใหม่",
  (await waitFor("return !!document.querySelector('[data-se-exists-renum]')", 5000)) &&
    readFileSync(`${TMP}/ฉากตัด (2025).th.srt`, "utf8").replace(/\r\n/g, "\n").includes("<font"),
);
await q("document.querySelector('[data-se-exists-renum]').click(); return 1;");
const s2path = `${TMP}/ฉากตัด (2025).th (2).srt`;
check(
  "ตั้งชื่อใหม่ต่อเลข ได้ไฟล์ SRT ใหม่ หน้าแก้เปิดไฟล์ใหม่นั้น",
  (await waitFor(
    `return ${S}.get().doc?.kind === 'srt' && ${S}.get().doc.source?.path.endsWith('ฉากตัด (2025).th (2).srt')`,
    8000,
  )) &&
    existsSync(s2path) &&
    /^\uFEFF1\r?\n/.test(readFileSync(s2path, "utf8")),
);
// SRT ช่องของ ASS กดไม่ได้ เปลี่ยนเป็น ASS แล้วบันทึกเป็นไฟล์ใหม่
check(
  "ซับ SRT ช่องของ ASS กดไม่ได้ มีปุ่มเปลี่ยนเป็น ASS",
  await q(
    `return document.querySelector('${ED} [data-se-actor]').disabled && document.querySelector('${ED} [data-se-color="1c"]').getAttribute('aria-disabled') === 'true' && !!document.querySelector('${ED} [data-se-toass]');`,
  ),
);
await q(`document.querySelector('${ED} [data-se-toass]').click(); return 1;`);
check(
  "เปลี่ยนเป็น ASS ในหน้านี้ ช่องของ ASS ใช้ได้ ปุ่มบันทึกพาไปบันทึกไฟล์ใหม่",
  await waitFor(
    `return ${S}.get().doc.kind === 'ass' && !document.querySelector('${ED} [data-se-actor]').disabled`,
    4000,
  ),
);
await q(`document.querySelector('[data-se-save]').click(); return 1;`);
check(
  "บันทึกหลังเปลี่ยนชนิด ขึ้นหน้าต่างบันทึกเป็นไฟล์ใหม่ .ass",
  await waitFor("return document.querySelector('[data-se-saveas-path]')?.innerText.endsWith('.ass')", 4000),
);
await q(
  "document.querySelector('.dlg [data-se-saveas-ok]') && [...document.querySelectorAll('.dlg .btn-ghost')].find((b) => b.innerText === 'ยกเลิก').click(); return 1;",
);

// ---------- เปลี่ยนแทร็กตอนยังไม่บันทึก ----------
await q("window.__subClear(); return 1;");
await q(`window.__subOpen(${JSON.stringify(MKV)}); return 1;`);
await waitFor(`return !!document.querySelector('${ED} [data-se-text]')`, 15000);
await q(`${S}.updateEvent(${S}.get().active, { text: "แก้แล้วยังไม่บันทึก" }, "แก้ข้อความ"); return 1;`);
await q("window.__subPick(1); return 1;");
check("เปลี่ยนแทร็กตอนยังไม่บันทึก ถามก่อน", await waitFor("return !!document.querySelector('[data-sub-guard-back]')", 4000));
await sleep(400); // รอหน้าต่างค่อย ๆ ปรากฏจนเต็มก่อนถ่าย
await c.shot("docs/report-2026-11-13/แก้ซับ-ขั้น3/5-ถามก่อนเปลี่ยนแทร็ก.png", ".dlg", 10);
await q("document.querySelector('[data-sub-guard-back]').click(); return 1;");
await sleep(200);
check("กลับไปแก้ต่อ ยังเป็นแทร็กเดิม ที่แก้ยังอยู่", await q(`return ${S}.get().doc.kind === 'ass' && ${S}.get().dirty;`));
await q("window.__subPick(1); return 1;");
await waitFor("return !!document.querySelector('[data-sub-guard-skip]')", 4000);
await q("document.querySelector('[data-sub-guard-skip]').click(); return 1;");
check("ไม่บันทึก แล้วเปลี่ยนเป็นแทร็ก SRT", await waitFor(`return ${S}.get().doc?.kind === 'srt' && !${S}.get().dirty`, 8000));

// ---------- 2,000 บรรทัด ----------
await q("window.__subClear(); return 1;");
const t0 = Date.now();
await q(`window.__subOpen(${JSON.stringify(`${TMP}/ยาว 2000 บรรทัด.th.srt`)}); return 1;`);
await waitFor(
  `return ${S}.get().doc?.events.length === 2000 && !!document.querySelector('${ED} [data-se-text]')`,
  15000,
);
const ms = Date.now() - t0;
const dom = await q(`return document.querySelectorAll('${ED} [data-sub-table] tbody tr[data-id]').length;`);
check("เปิด 2,000 บรรทัด วาดแถวแค่ที่เห็นกับเผื่อ ไม่ถึง 100 แถว", dom > 0 && dom < 100, `${dom} แถว เปิดใน ${ms} ms`);
await q(
  `const g = document.querySelector('${ED} [data-sub-table]'); g.scrollTop = g.scrollHeight; g.dispatchEvent(new Event('scroll')); return 1;`,
);
await sleep(200);
check(
  "เลื่อนลงสุด แถวสุดท้ายขึ้น ความสูงตารางเท่าทุกแถวจริง",
  await q(
    `const g = document.querySelector('${ED} [data-sub-table]'); return [...g.querySelectorAll('tbody tr[data-id]')].some((r) => r.firstElementChild.innerText === '2000') && Math.abs(g.scrollHeight - (2000 * 30 + 28)) < 40;`,
  ),
);
await q(`document.querySelector('${ED} [data-sub-table]').focus(); return 1;`);
const a0 = await q(`const d = ${S}.get(); return d.doc.events.findIndex((e) => e.id === d.active);`);
const tk = Date.now();
for (let i = 0; i < 20; i++) await c.key("ArrowDown");
const a1 = await q(`const d = ${S}.get(); return d.doc.events.findIndex((e) => e.id === d.active);`);
check("ลูกศรลงในตาราง 20 ครั้ง บรรทัดที่แก้เลื่อนลง 20 บรรทัด", a1 === a0 + 20, `${a0} → ${a1} ใช้ ${Date.now() - tk} ms`);

// ---------- ขนาดจอ ----------
for (const [w, h] of [
  [1280, 800],
  [1600, 852],
]) {
  await c.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  await sleep(400);
  const over = await q(
    `const W = innerWidth; return [...document.querySelectorAll('${ED} button, ${ED} input, ${ED} .seg, ${ED} .dd')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > W - 1; }).length + [...document.querySelectorAll('${ED} .se-erow, ${ED} .se-tools')].filter((r) => r.scrollWidth > r.clientWidth + 1).length;`,
  );
  const fit = await q(
    `const g = document.querySelector('${ED} [data-sub-table]').getBoundingClientRect(); return g.bottom <= innerHeight + 1 && g.height >= 80;`,
  );
  check(`หน้าต่าง ${w} × ${h} ไม่มีปุ่มล้นขวา ตารางอยู่ในจอ`, over === 0 && fit, `ล้น ${over}`);
}
await c.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });

export { t1, tm, tm2, ff, n0, ins, sp, jn, s1, s2, savedTxt, s2path, t0, ms, dom, a0, tk, a1 };
