// part-3 · ส่วนหนึ่งของ check-subtools.mjs เนื้อในบล็อก try บรรทัด 585 ถึง 613 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// มี ซับ SRT
// ไฟล์หลักเรียกตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { S, SRT, c, check, menu, q, sleep, waitFor } from "./head.mjs";

// ---------- ซับ SRT ----------
await q("window.__subClear(); window.__subOpen(" + JSON.stringify(SRT) + "); return 1;");
await waitFor(`return ${S}.get().doc?.kind === 'srt' && !!document.querySelector('[data-cmdmenu=tool]');`, 15000);
await sleep(500);
const w1 = await menu("styles"),
  w2 = await menu("resample");
check(
  "ซับ SRT สไตล์กับเปลี่ยนความละเอียดกดไม่ได้ บอกให้เปลี่ยนเป็น ASS ก่อน",
  w1?.startsWith("ซับ SRT ไม่มีสไตล์") && w2?.startsWith("ซับ SRT ไม่มีสไตล์"),
  `${w1} / ${w2}`,
);
await q(
  `const e = ${S}.get().doc.events; const i = e.findIndex((x) => x.text.includes('<')); const k = i < 0 ? 0 : i; ${S}.select([e[k].id], e[k].id); return 1;`,
);
await sleep(150);
check(
  "ซับ SRT ตัวช่วยแปลใช้ได้",
  (await menu("translate")) === null && (await waitFor("return !!document.querySelector('[data-translate]')", 3000)),
);
const so = await q(
  "return [...document.querySelectorAll('[data-tr-orig] span')].map((s) => s.className + ':' + s.innerText);",
);
check(
  "แท็ก <i> ของ SRT เป็นท่อนแท็ก ไม่ต้องแปล",
  so.some((x) => x.startsWith("se-trtag:<")),
  JSON.stringify(so),
);
await c.key("Escape");
await sleep(200);

export { w1, w2, so };
