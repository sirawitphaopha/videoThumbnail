// part-3 · ส่วนหนึ่งของ check-subcmds.mjs เนื้อในบล็อก try บรรทัด 739 ถึง 914 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// มี ค้นและแทนที่ · ③ หน้าตา
// ไฟล์หลักเรียกตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import {
  ORIG,
  S,
  SHOT,
  activeId,
  c,
  check,
  dlgMsg,
  ev,
  focusGrid,
  press,
  q,
  restore,
  sel,
  setVal,
  shotDlg,
  sleep,
  swFind,
  undoTop,
  waitFor,
} from "./head.mjs";
import { A, B, E0, G, R } from "./part-1.mjs";

let e1; // ส่วนนี้กำหนดค่าใหม่ก่อนใช้ทุกครั้ง ใช้ตัวแปรของตัวเอง (แบ่งไฟล์ BUGS ข้อ 936)
// ---------- ค้นและแทนที่ ----------
await sel([A]);
await focusGrid();
await press("KeyH", 2);
check("Ctrl+H เปิดค้นและแทนที่", await waitFor("return !!document.querySelector('[data-find-repl]')", 3000));
await setVal("[data-find-text]", "ฉาก");
await setVal("[data-find-repl]", "ตอน");
await q("document.querySelector('[data-find-next]').click(); return 1;");
await sleep(150);
let fm = await q(`return { a: ${S}.get().active, m: document.querySelector('[data-dlgmsg]')?.innerText ?? '' };`);
check(`ค้นต่อไป เจอที่บรรทัด ${R(A)} จากทั้งหมด 3 จุด`, fm.a === E0[A].id && fm.m === `เจอที่บรรทัด ${R(A)} จากทั้งหมด 3 จุด`, fm.m);
await q("document.querySelector('[data-find-next]').click(); return 1;");
await sleep(150);
fm = await q(`return { a: ${S}.get().active, m: document.querySelector('[data-dlgmsg]')?.innerText ?? '' };`);
check(`ค้นต่อไปอีกครั้ง ไปบรรทัด ${R(B)}`, fm.a === E0[B].id && fm.m.startsWith(`เจอที่บรรทัด ${R(B)}`), fm.m);
await shotDlg("6-ค้นและแทนที่");
await q("document.querySelector('[data-find-one]').click(); return 1;");
await sleep(200);
e1 = await ev();
fm = await q(`return { a: ${S}.get().active, m: document.querySelector('[data-dlgmsg]')?.innerText ?? '' };`);
check(
  `แทนที่ทีละจุด แทนที่บรรทัด ${R(B)} แล้วไปจุดถัดไปที่บรรทัด ${R(G)}`,
  e1[B].text.startsWith("ตอนที่สอง") &&
    e1[A].text === E0[A].text &&
    fm.a === E0[G].id &&
    fm.m === `เจอที่บรรทัด ${R(G)} จากทั้งหมด 2 จุด`,
  `${e1[B].text.slice(0, 12)} ${fm.m}`,
);
await restore("แทนที่ทีละจุด");
await q("document.querySelector('[data-find-all]').click(); return 1;");
await sleep(200);
e1 = await ev();
check(
  "แทนที่ทั้งหมด 3 จุด เลิกทำได้ทีเดียว",
  e1[A].text.includes("ตอนแรก") &&
    e1[G].text.startsWith("ตอนสุดท้าย") &&
    (await undoTop()) === "แทนที่ทั้งหมด 3 จุด" &&
    (await dlgMsg()) === "แทนที่แล้ว 3 จุด",
);
await restore("แทนที่ทั้งหมด");
// รูปแบบค้นหากับกลุ่ม
await swFind("รูปแบบค้นหา");
await setVal("[data-find-text]", "ฉาก(แรก|สุดท้าย)");
await setVal("[data-find-repl]", "[$1]");
await q("document.querySelector('[data-find-all]').click(); return 1;");
await sleep(200);
e1 = await ev();
check("รูปแบบค้นหา แทนที่ด้วยกลุ่มที่จับ $1", e1[A].text === "สวัสดีค่ะ นี่คือ[แรก]" && e1[G].text.startsWith("[สุดท้าย]"), e1[A].text);
await restore("แทนที่ด้วยกลุ่ม");
await swFind("รูปแบบค้นหา");
await swFind("ตรงทั้งคำ");
await setVal("[data-find-text]", "ฉาก");
await q("document.querySelector('[data-find-next]').click(); return 1;");
await sleep(150);
check("ตรงทั้งคำ ค้น ฉาก ในประโยคไทยที่ไม่เว้นวรรค ไม่เจอ (แบบที่ ⓘ บอก)", (await dlgMsg()) === "ไม่เจอคำนี้");
await swFind("ตรงทั้งคำ");
await setVal("[data-find-text]", "i1");
await q("document.querySelector('[data-find-next]').click(); return 1;");
await sleep(150);
const withTag = await dlgMsg();
await swFind("ข้ามแท็ก");
await q("document.querySelector('[data-find-next]').click(); return 1;");
await sleep(150);
const skipTag = await dlgMsg();
check(
  "ค้น i1 เจอในแท็ก {\\i1} แต่เปิดข้ามแท็กแล้วไม่เจอ",
  withTag.startsWith(`เจอที่บรรทัด ${R(B)}`) && skipTag === "ไม่เจอคำนี้",
  `${withTag} / ${skipTag}`,
);
await swFind("ข้ามแท็ก");
await c.key("Escape");
await sleep(150);
await sel([A]);
await focusGrid();
await press("F3");
check(
  "F3 ค้นต่อด้วยคำเดิมโดยไม่เปิดหน้าต่าง",
  (await activeId()) === E0[B].id && !(await q("return !!document.querySelector('[data-find]');")),
);
await press("KeyF", 2);
check(
  "Ctrl+F เปิดหน้าต่างค้นหาแบบไม่มีช่องแทนที่",
  await waitFor("return !!document.querySelector('[data-find]') && !document.querySelector('[data-find-repl]')", 3000),
);
await c.key("Escape");
await sleep(150);
check("หลังทุกคำสั่ง เอกสารเหมือนตอนเปิดทุกช่อง", JSON.stringify(await ev()) === ORIG);

// ================================================================ ③ หน้าตา
await sel([A]);
const NM = { time: "เวลา", line: "บรรทัด", sel: "เลือก" };
const geom = async (tag, shots) => {
  const g = await q(`const b = document.querySelector('.se-gridbar'), pw = document.querySelector('.pagewrap');
    const kids = [...b.querySelectorAll('[data-se-cmds] > *, [data-se-count], .seg')].map((k) => k.getBoundingClientRect()).map((r) => [Math.round(r.left), Math.round(r.right)]);
    let overlap = 0; for (let i = 1; i < kids.length; i++) if (kids[i][0] < kids[i - 1][1]) overlap++;
    return { sw: b.scrollWidth, cw: b.clientWidth, overlap, over: pw.scrollHeight - pw.clientHeight, overX: pw.scrollWidth - pw.clientWidth, h: Math.round(b.getBoundingClientRect().height) };`);
  check(
    `${tag} แถบเหนือตารางไม่ล้น ปุ่มไม่ซ้อน หน้าไม่เลื่อน แถบสูงไม่เกิน 28`,
    g.sw <= g.cw && !g.overlap && g.over <= 0 && g.overX <= 0 && g.h <= 28,
    JSON.stringify(g),
  );
  for (const m of ["time", "line", "sel"]) {
    await q(`document.querySelector('[data-cmdmenu=${m}]').click(); return 1;`);
    await sleep(250);
    const p = await q(`const el = document.querySelector('[data-cmdpanel=${m}]'); const r = el.getBoundingClientRect();
      const cut = [...el.querySelectorAll('.se-cml, .se-ckey')].filter((x) => x.scrollWidth > x.clientWidth + 1 || x.getBoundingClientRect().right > r.right).length;
      return { top: Math.round(r.top), bottom: Math.round(r.bottom), right: Math.round(r.right), sh: el.scrollHeight, ch: el.clientHeight, vh: innerHeight, vw: innerWidth, cut };`);
    check(
      `${tag} เมนู${NM[m]} อยู่ในหน้าต่างทั้งกล่อง ไม่ต้องเลื่อนในเมนู ข้อความไม่โดนตัด`,
      p.top >= 0 && p.bottom <= p.vh && p.right <= p.vw && p.sh <= p.ch + 1 && !p.cut,
      JSON.stringify(p),
    );
    if (shots) await c.shot(`${SHOT}/7-เมนู${NM[m]}.png`, `[data-cmdpanel=${m}]`, 6);
    await q(`document.querySelector('[data-cmdmenu=${m}]').click(); return 1;`);
    await sleep(150);
  }
};
const sideW = () => q("return Math.round(document.querySelector('.side').getBoundingClientRect().width);");
const w1 = await sideW();
await geom(w1 < 100 ? "เมนูซ้ายย่อ" : "เมนูซ้ายกาง", true);
await c.shot(`${SHOT}/8-แถบเหนือตาราง-${w1 < 100 ? "เมนูซ้ายย่อ" : "เมนูซ้ายกาง"}.png`, ".se-gridbar", 6);
// สลับเมนูซ้ายแล้ววัดอีกแบบ แล้วคืน
await q("document.querySelector('.side .navtoggle').click(); return 1;");
await sleep(700);
const w2 = await sideW();
check("สลับเมนูซ้ายได้", w2 !== w1, `${w1} ${w2}`);
await geom(w2 < 100 ? "เมนูซ้ายย่อ" : "เมนูซ้ายกาง", false);
await c.shot(`${SHOT}/8-แถบเหนือตาราง-${w2 < 100 ? "เมนูซ้ายย่อ" : "เมนูซ้ายกาง"}.png`, ".se-gridbar", 6);
await q("document.querySelector('.side .navtoggle').click(); return 1;");
await sleep(700);
// กดในกล่อง ⓘ ของเมนูแล้วเมนูไม่ปิด
await q("document.querySelector('[data-cmdmenu=line]').click(); return 1;");
await sleep(200);
await q("document.querySelector('[data-cmdpanel=line] .se-cmh button.infob').click(); return 1;");
await sleep(300);
const tipOk = await q("return !!document.querySelector('.infotip[data-tip=\"เมนูบรรทัด\"]');");
if (tipOk) {
  await c.click('.infotip[data-tip="เมนูบรรทัด"] .tw');
  await sleep(200);
}
check(
  "ⓘ หัวเมนูบรรทัดเปิดคำอธิบาย กดในกล่องคำอธิบายแล้วเมนูยังเปิดอยู่",
  tipOk && (await q("return !!document.querySelector('[data-cmdpanel=line]');")),
);
await c.shot(`${SHOT}/9-คำอธิบายเมนูบรรทัด.png`, ".infotip", 6).catch(() => {});
await c.key("Escape");
await sleep(150);
await c.key("Escape");
await sleep(150);
// เมนูวิดีโอของขั้น 4 ที่มี ⓘ ข้างในได้ผลเดียวกัน
await q("document.querySelector('[data-vmenu]').click(); return 1;");
await sleep(250);
await q("document.querySelector('[data-vmenupanel] button.infob').click(); return 1;");
await sleep(300);
const vtip = await q("return document.querySelector('.infotip')?.dataset.tip ?? null;");
if (vtip) {
  await c.click(".infotip .tw");
  await sleep(200);
}
check(
  "เมนูวิดีโอ กดในกล่องคำอธิบายแล้วเมนูยังเปิดอยู่",
  !!vtip && (await q("return !!document.querySelector('[data-vmenupanel]');")),
  String(vtip),
);
await c.key("Escape");
await sleep(150);
await c.key("Escape");
await sleep(150);

export { fm, withTag, skipTag, NM, geom, sideW, w1, w2, tipOk, vtip };
