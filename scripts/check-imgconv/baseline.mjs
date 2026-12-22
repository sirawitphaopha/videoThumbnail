// สวิตช์จัดเส้นฐานให้เท่ากัน (BUGS ข้อ 983.1) · ส่วนหนึ่งของ check-imgconv.mjs
// ซับลอยทำจาก th.sup เลื่อนทุกภาพให้ขอบล่างของตัวหนังสือเท่ากัน บรรทัดที่มีหางจึงลอย · เปิดสวิตช์แล้วขอบล่างต้องต่างกันเท่าหาง
// การวัดเส้นฐานจริงของไฟล์ผลทั้งสามชนิดอยู่เทส Rust src-tauri/src/subtitle/imgconv/baseline_tests.rs
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import {
  TMP,
  c,
  check,
  click,
  closeDlg,
  info,
  openDlg,
  openSub,
  parseInfo,
  prevDone,
  q,
  rowsOk,
  sleep,
  sw,
} from "./head.mjs";

const PIC = "docs/report-2026-12-22/เส้นฐาน";
mkdirSync(PIC, { recursive: true });
const FLOAT = `${TMP}/ซับลอย.sup`;
// ขอบล่างของตัวหนังสือในแต่ละภาพของ th.sup · 0 คือภาพที่มีทั้งซับบนกับซับล่าง ไม่เลื่อน
const BOTTOM = [1017, 1003, 0, 1015, 1003, 1003, 1017, 1017, 1003, 1017, 1003, 0, 1017, 1003, 1003, 1003, 1017];
const d = readFileSync("test-media/สร้าง/ocr/th.sup");
let k = -1;
let by = 0;
const add = (o) => d.writeUInt16BE(d.readUInt16BE(o) + by, o);
for (let i = 0; i + 13 <= d.length;) {
  const kind = d[i + 10];
  const p = i + 13;
  if (kind === 0x16) {
    if (d[p + 10] > 0 && d[p + 7] & 0x80) by = BOTTOM[++k] ? 1017 - BOTTOM[k] : 0;
    for (let j = 0, o = p + 11; j < d[p + 10]; j++) {
      add(o + 6);
      o += d[o + 3] & 0x80 ? 16 : 8;
    }
  }
  if (kind === 0x17) for (let j = 0; j < d[p]; j++) add(p + 1 + j * 9 + 3);
  i = p + d.readUInt16BE(i + 11);
}
writeFileSync(FLOAT, d);

/** รอภาพตัวอย่างของภาพที่เพิ่งเลือก · รอให้เริ่มแปลงก่อน ไม่งั้นอ่านได้ค่าของภาพเดิม */
const ready = async () => {
  await sleep(1000);
  await prevDone();
  await sleep(200);
};
/** ตำแหน่งแนวตั้งของภาพที่จะได้ ภาพที่ 1 (มีสระอู) กับภาพที่ 2 (ไม่มีหาง) */
const tops = async () => {
  await ready();
  const a = parseInfo(await info("out"));
  await click("[data-icv-next]");
  await ready();
  const b = parseInfo(await info("out"));
  await click("[data-icv-prev]");
  await ready();
  return [a.y + a.h, b.y + b.h];
};
await openSub(FLOAT);
await openDlg();
const off = await tops();
await c.shot(`${PIC}/ปิด.png`, ".dlg", 6);
check(
  "สวิตช์จัดเส้นฐานให้เท่ากันมีในหัวข้อตำแหน่ง ตั้งต้นปิด",
  await q(
    "const b = document.querySelector('[data-icv-row=base] button.switch'); return b?.getAttribute('aria-checked') === 'false'",
  ),
);
await sw("จัดเส้นฐานให้เท่ากัน", true);
const on = await tops();
await q("document.querySelector('[data-icv-row=base]').scrollIntoView({ block: 'center' }); return 1;");
await sleep(200);
await c.shot(`${PIC}/เปิด.png`, ".dlg", 6);
const move = [on[0] - off[0], on[1] - off[1]];
check(
  "เปิดแล้วภาพที่มีสระอูกับภาพที่ไม่มีหางขยับเข้าหากัน 14 จุด",
  Math.abs(Math.abs(move[0] - move[1]) - 14) <= 1,
  `ปิด ${off} เปิด ${on}`,
);
await rowsOk("เปิดจัดเส้นฐาน");
await sw("จัดเส้นฐานให้เท่ากัน", false);
check("ปิดสวิตช์แล้วกลับตำแหน่งเดิม", JSON.stringify(await tops()) === JSON.stringify(off));
await closeDlg();
