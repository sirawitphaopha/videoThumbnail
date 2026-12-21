// part-2 · ส่วนหนึ่งของ check-subtools.mjs เนื้อในบล็อก try บรรทัด 277 ถึง 584 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// มี ตัวจัดการสไตล์ · เปลี่ยนความละเอียด · ตัวช่วยแปล · ภาพเต็มหน้าไว้ประเมินหน้าตา (docs/REPORT-2026-11-14-ประเมินหน้าแก้ซับ.md)
// ไฟล์หลักเรียกตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import {
  ORIG,
  RS,
  S,
  SHOT,
  c,
  check,
  clickSel,
  dlgFit,
  lastDlg,
  menu,
  press,
  q,
  restore,
  setVal,
  sleep,
  snapDoc,
  styles,
  undoTop,
  waitFor,
} from "./head.mjs";
import { A, B, E0, F } from "./part-1.mjs";

// ---------- ตัวจัดการสไตล์ ----------
check(
  "เมนูเครื่องมือ สไตล์ของซับ เปิดได้",
  (await menu("styles")) === null && (await waitFor("return !!document.querySelector('[data-style-mgr]')", 3000)),
);
const rows = await q(
  "return [...document.querySelectorAll('[data-style-row]')].map((b) => b.innerText.replace(/\\s+/g, ' '));",
);
check(
  "รายการสไตล์ 3 ตัว Default ใช้ 5 บรรทัด (รวมบรรทัดความคิดเห็น) ป้ายในฉาก 1 Song 1",
  rows.length === 3 &&
    rows[0].includes("ใช้ 5 บรรทัด") &&
    rows[1].includes("ใช้ 1 บรรทัด") &&
    rows[2].includes("ใช้ 1 บรรทัด"),
  JSON.stringify(rows),
);
await dlgFit("2-สไตล์ของซับ");
await clickSel("[data-style-new]");
check(
  "เพิ่มสไตล์ใหม่ เปิดหน้าต่างแก้สไตล์ ชื่อตั้งต้นไม่ชนของเดิม",
  (await waitFor("return !!document.querySelector('[data-style-editor]')", 3000)) &&
    (await q("return document.querySelector('[data-style-name]').value;")) === "Default - สำเนา",
);
await setVal("[data-style-name]", "ทดสอบ");
await setVal("[data-style-num=size]", "60");
await clickSel("[data-style-tog=bold]");
await clickSel("[data-style-align='8']");
await sleep(150);
await dlgFit("3-แก้สไตล์");
await c.shot(`${SHOT}/3b-ตัวอย่างสไตล์.png`, "[data-style-preview]", 4).catch(() => {});
await clickSel("[data-style-save]");
await sleep(250);
let sts = await styles();
const nw = sts[3] ?? [];
check(
  "บันทึกสไตล์ใหม่ ต่อท้ายเป็นตัวที่ 4 ชื่อ ทดสอบ ขนาด 60 ตัวหนา -1 ตำแหน่ง 8 ช่องอื่นค่าตั้งต้นของ Aegisub",
  sts.length === 4 &&
    nw[0] === "ทดสอบ" &&
    nw[1] === "Arial" &&
    nw[2] === "60" &&
    nw[3] === "&H00FFFFFF" &&
    nw[4] === "&H000000FF" &&
    nw[7] === "-1" &&
    nw[18] === "8" &&
    nw[16] === "2" &&
    nw[19] === "10" &&
    (await undoTop()) === "เพิ่มสไตล์ ทดสอบ",
  JSON.stringify(nw),
);
check(
  "รายการในตัวจัดการสไตล์มี 4 ตัว ตัวใหม่ถูกเลือก",
  (
    await q(
      "return [document.querySelectorAll('[data-style-row]').length, document.querySelector('[data-style-row].on')?.dataset.styleRow];",
    )
  ).join() === "4,ทดสอบ",
);
await restore("เพิ่มสไตล์");
await sleep(150);
await clickSel('[data-style-row="Default"]');
await sleep(100);
await clickSel("[data-style-edit]");
await waitFor("return !!document.querySelector('[data-style-editor]')", 3000);
await setVal("[data-style-name]", "ปกติ");
await setVal("[data-style-num=outlineW]", "3");
await clickSel("[data-style-save]");
await sleep(250);
check(
  "เปลี่ยนชื่อสไตล์ที่มีบรรทัดใช้ ถามว่าจะเปลี่ยนในบรรทัดด้วยไหม บอกจำนวน 5 บรรทัด",
  (await waitFor("return !!document.querySelector('[data-style-rename-yes]')", 2000)) &&
    (await lastDlg()).includes("5 บรรทัด"),
);
await dlgFit("4-ถามเปลี่ยนชื่อในบรรทัด");
await clickSel("[data-style-rename-yes]");
await sleep(250);
sts = await styles();
const evs = await q(`return ${S}.get().doc.events.map((e) => e.style);`);
check(
  "เปลี่ยนชื่อเป็น ปกติ ขอบ 3 ช่องที่ไม่ได้แก้ข้อความเดิม (ขนาด 52 สี เงา) บรรทัดที่ใช้ Default ทั้ง 5 เปลี่ยนเป็น ปกติ ขั้นเลิกทำเดียว",
  sts[0][0] === "ปกติ" &&
    sts[0][16] === "3" &&
    sts[0][2] === "52" &&
    sts[0][6] === "&H80000000" &&
    sts[0][17] === "1" &&
    evs.filter((x) => x === "ปกติ").length === 5 &&
    !evs.includes("Default") &&
    (await undoTop()) === "เปลี่ยนสไตล์ Default เป็น ปกติ",
  JSON.stringify(sts[0]),
);
await restore("เปลี่ยนชื่อสไตล์");
await clickSel('[data-style-row="Song"]');
await sleep(100);
await clickSel("[data-style-edit]");
await waitFor("return !!document.querySelector('[data-style-editor]')", 3000);
await setVal("[data-style-name]", "เพลง");
await clickSel("[data-style-save]");
await sleep(200);
await waitFor("return !!document.querySelector('[data-style-rename-no]')", 2000);
await clickSel("[data-style-rename-no]");
await sleep(250);
const evs2 = await q(`return ${S}.get().doc.events.map((e) => e.style);`);
check("เลือกไม่เปลี่ยน สไตล์ชื่อใหม่ บรรทัดยังใช้ชื่อ Song", (await styles())[2][0] === "เพลง" && evs2[F] === "Song");
await restore("เปลี่ยนชื่อไม่เปลี่ยนบรรทัด");
await clickSel('[data-style-row="Song"]');
await sleep(100);
await clickSel("[data-style-edit]");
await waitFor("return !!document.querySelector('[data-style-editor]')", 3000);
await setVal("[data-style-name]", "default");
await clickSel("[data-style-save]");
await sleep(200);
check(
  "ตั้งชื่อชนสไตล์อื่น (ไม่สนตัวพิมพ์) บอกว่ามีชื่อนี้แล้ว ไม่บันทึก",
  (await q("return document.querySelector('[data-style-err]').innerText;")) === "มีสไตล์ชื่อนี้อยู่แล้ว ตั้งชื่ออื่น" &&
    (await snapDoc()) === ORIG,
);
await setVal("[data-style-name]", "Song");
await clickSel("[data-style-save]");
await sleep(200);
check(
  "กดบันทึกโดยไม่แก้อะไร ไม่เพิ่มขั้นเลิกทำ หน้าต่างปิด",
  (await snapDoc()) === ORIG && !(await q("return !!document.querySelector('[data-style-editor]');")),
);
await clickSel("[data-style-copy]");
await waitFor("return !!document.querySelector('[data-style-editor]')", 3000);
check(
  "คัดลอก Song ชื่อตั้งต้น Song - สำเนา",
  (await q("return document.querySelector('[data-style-name]').value;")) === "Song - สำเนา",
);
await clickSel("[data-style-save]");
await sleep(250);
sts = await styles();
check(
  "สำเนามีทุกช่องเหมือน Song ยกเว้นชื่อ",
  sts.length === 4 &&
    sts[3][0] === "Song - สำเนา" &&
    JSON.stringify(sts[3].slice(1)) === JSON.stringify(sts[2].slice(1)),
  JSON.stringify(sts[3]),
);
await restore("คัดลอกสไตล์");
await clickSel('[data-style-row="ป้ายในฉาก"]');
await sleep(100);
await clickSel("[data-style-del]");
await sleep(250);
check("ลบสไตล์ ถามก่อน บอกว่ามี 1 บรรทัดใช้อยู่", (await lastDlg()).includes("มี 1 บรรทัดใช้อยู่"));
await clickSel("[data-style-del-ok]");
await sleep(250);
sts = await styles();
check(
  "ลบแล้วเหลือ 2 สไตล์ บรรทัดที่ใช้ยังอยู่",
  sts.length === 2 && !sts.some((s) => s[0] === "ป้ายในฉาก") && (await q(`return ${S}.get().doc.events.length;`)) === 7,
);
await restore("ลบสไตล์");
await clickSel('[data-style-row="Song"]');
await sleep(100);
await clickSel("[data-style-up]");
await sleep(150);
check(
  "ย้าย Song ขึ้น",
  JSON.stringify((await styles()).map((s) => s[0])) === JSON.stringify(["Default", "Song", "ป้ายในฉาก"]),
);
await clickSel("[data-style-sort]");
await sleep(150);
// ลำดับที่คาดคิดในหน้าโปรแกรมเอง ภาษาของเครื่องต่างกันเรียงไทยกับอังกฤษคนละแบบ เดิมคิดใน node เครื่องบ้านเป็น th-TH ได้ไทยก่อน ตัวตรวจตกทั้งที่โปรแกรมถูก (เทสเต็มเครื่องบ้าน BUGS ข้อ 500)
const wantSort = await c.evaluate(
  'JSON.stringify(["Default", "Song", "ป้ายในฉาก"].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase())))',
);
check("เรียงตามชื่อ ไม่สนตัวพิมพ์", JSON.stringify((await styles()).map((s) => s[0])) === wantSort, wantSort);
await restore("ย้ายและเรียง", 2);
await c.key("Escape");
await sleep(200);
check("Esc ปิดตัวจัดการสไตล์", !(await q("return !!document.querySelector('[data-style-mgr]');")));

// ---------- เปลี่ยนความละเอียด ----------
check(
  "เมนูเครื่องมือ เปลี่ยนความละเอียด เปิดได้",
  (await menu("resample")) === null && (await waitFor("return !!document.querySelector('[data-resample]')", 3000)),
);
const rv = await q("return [...document.querySelectorAll('[data-resample] input.inp')].map((x) => x.value);");
check(
  "ขนาดเดิมจากไฟล์ 1280 × 720 ขนาดใหม่ตั้งต้นเป็นขนาดภาพของหนัง 640 × 360",
  rv.slice(0, 4).join() === "1280,720,640,360",
  JSON.stringify(rv),
);
await clickSel("[data-rs-preset='1920x1080']");
await sleep(150);
await dlgFit("5-เปลี่ยนความละเอียด");
check(
  "สัดส่วนเท่ากัน ตัวเลือกสัดส่วนภาพกดไม่ได้พร้อมเหตุผล",
  await q("return !!document.querySelector('[data-resample] .seg.seg-off');"),
);
const expRs = await q(
  `const r = ${RS}.resample(${S}.get().doc, { srcW: 1280, srcH: 720, dstW: 1920, dstH: 1080, mode: 'add', margin: [0, 0, 0, 0] }); return JSON.stringify({ s: r.styles.map((x) => x.fields), e: r.events.map((e) => [e.id, e.style, e.text, e.marginL, e.marginR, e.marginV]), k: r.skeleton });`,
);
await clickSel("[data-rs-run]");
await sleep(300);
check(
  "กดเปลี่ยนความละเอียด ผลตรงกับตรรกะ ข้อความผลบอกขนาดใหม่",
  (await snapDoc()) === expRs &&
    (await undoTop()) === "เปลี่ยนความละเอียดเป็น 1920 × 1080" &&
    /1920 × 1080/.test(await q("return document.querySelector('[data-se-cnote]')?.innerText ?? '';")),
);
await restore("เปลี่ยนความละเอียด");
await menu("resample");
await waitFor("return !!document.querySelector('[data-resample]')", 3000);
await setVal("[data-rs='กว้างใหม่']", "640");
await setVal("[data-rs='สูงใหม่']", "480");
await sleep(150);
const arOn = await q("return !document.querySelector('[data-resample] .seg.seg-off');");
await q(
  "const b = [...document.querySelectorAll('[data-resample] .seg button')].find((x) => x.innerText.trim() === 'กำหนดเอง'); b.click(); return 1;",
);
await sleep(150);
check(
  "สัดส่วนต่างกัน ตัวเลือกสัดส่วนกดได้ เลือกกำหนดเองแล้วมีช่องระยะขอบ",
  arOn && (await q("return !!document.querySelector('[data-rs=\"ซ้าย\"]');")),
);
await dlgFit("5b-เปลี่ยนความละเอียด-กำหนดเอง");
await c.key("Escape");
await sleep(200);

// ---------- ตัวช่วยแปล ----------
await q(`const e = ${S}.get().doc.events; ${S}.select([e[${A}].id], e[${A}].id); return 1;`);
await sleep(150);
check(
  "เมนูเครื่องมือ ตัวช่วยแปล เปิดได้",
  (await menu("translate")) === null && (await waitFor("return !!document.querySelector('[data-translate]')", 3000)),
);
await sleep(300);
const t0 = await q(
  "return { line: document.querySelector('[data-tr-line]').innerText, cur: document.querySelector('[data-tr-orig] .se-trcur')?.innerText, focus: document.activeElement?.hasAttribute('data-tr-box') };",
);
check(
  `เปิดที่บรรทัด ${A + 1} ท่อนที่เน้นคือข้อความทั้งบรรทัด โฟกัสอยู่ที่ช่องคำแปล`,
  t0.line === `บรรทัด ${A + 1} จาก 7` && t0.cur === E0[A].text && t0.focus,
  JSON.stringify(t0),
);
await dlgFit("6-ตัวช่วยแปล");
await c.type("Hello");
await press("Enter");
let e1 = await q(`return ${S}.get().doc.events.map((e) => e.text);`);
const t1 = await q(
  "return { line: document.querySelector('[data-tr-line]').innerText, cur: document.querySelector('[data-tr-orig] .se-trcur')?.innerText, box: document.querySelector('[data-tr-box]').value };",
);
check(
  "พิมพ์คำแปลแล้ว Enter บรรทัดเป็น Hello แล้วไปบรรทัดถัดไป ท่อนแรก ฉากที่สอง ช่องคำแปลว่าง",
  e1[A] === "Hello" &&
    t1.line === `บรรทัด ${B + 1} จาก 7` &&
    t1.cur === "ฉากที่สอง" &&
    t1.box === "" &&
    (await undoTop()) === "ตัวช่วยแปล",
  JSON.stringify(t1),
);
await c.type("ฉากสอง");
await press("Enter");
const t2 = await q("return document.querySelector('[data-tr-orig] .se-trcur')?.innerText;");
e1 = await q(`return ${S}.get().doc.events.map((e) => e.text);`);
const bs = String.fromCharCode(92);
check(
  "แปลท่อนแรก แท็กตัวเอียงอยู่ที่เดิม แล้วไปท่อน ตัวเอียง",
  e1[B].startsWith(`ฉากสอง{${bs}i1}ตัวเอียง{${bs}i0}`) && t2 === "ตัวเอียง",
  `${e1[B].slice(0, 30)} · ${t2}`,
);
await press("Insert");
check(
  "Insert แทรกข้อความเดิมของท่อนลงช่องคำแปล",
  (await q("return document.querySelector('[data-tr-box]').value;")) === "ตัวเอียง",
);
await setVal("[data-tr-box]", "");
await press("PageDown");
check(
  "PageDown ข้ามไปท่อน และ โดยไม่เปลี่ยนข้อความ",
  (await q("return document.querySelector('[data-tr-orig] .se-trcur')?.innerText;")) === " และ",
);
await press("PageUp");
check(
  "PageUp กลับท่อน ตัวเอียง",
  (await q("return document.querySelector('[data-tr-orig] .se-trcur')?.innerText;")) === "ตัวเอียง",
);
await c.type("ตัวลาย");
await press("F8");
e1 = await q(`return ${S}.get().doc.events.map((e) => e.text);`);
check(
  "F8 ใส่คำแปลแต่อยู่ท่อนเดิม",
  e1[B].includes(`{${bs}i1}ตัวลาย{${bs}i0}`) &&
    (await q("return document.querySelector('[data-tr-orig] .se-trcur')?.innerText;")) === "ตัวลาย",
);
await c.key("Escape");
await sleep(200);
check("Esc ปิดตัวช่วยแปล", !(await q("return !!document.querySelector('[data-translate]');")));
await restore("ตัวช่วยแปล", 3);

// ---------- ภาพเต็มหน้าไว้ประเมินหน้าตา (docs/REPORT-2026-11-14-ประเมินหน้าแก้ซับ.md) ----------
await q(`const e = ${S}.get().doc.events; ${S}.select([e[${B}].id], e[${B}].id); return 1;`);
await sleep(400);
await c.shot(`${SHOT}/9-หน้าแก้ซับ-1280x800.png`);
await c.send("Emulation.setDeviceMetricsOverride", {
  width: 1920,
  height: 1032,
  deviceScaleFactor: 1,
  mobile: false,
});
await sleep(900);
await c.shot(`${SHOT}/9b-หน้าแก้ซับ-1920x1032.png`);
await c.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
await sleep(600);

export { rows, sts, nw, evs, evs2, wantSort, rv, expRs, arOn, t0, e1, t1, t2, bs };
