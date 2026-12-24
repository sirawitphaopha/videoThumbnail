// วัดหน้าตาของหน้าเทียบเฟรมด้วยข้อวัดชุดเดียวกับหน้า encode กับไล่ไอคอนทุกจุด (แผน encode ชั้น 4.1 · BUGS ข้อ 1073.1)
import { missingIcons } from "../lib/icon-check.mjs";
import { C } from "./page-kit.mjs";

/** หัวข้อกับป้ายที่ไม่ใช่ปุ่มแต่ต้องมีไอคอนนำหน้า · เลขลำดับกับชนิดเฟรมเป็นตัวอักษรอยู่แล้ว */
const NEED = `${C.note()}, [data-cmp-fair], [data-cmp-fault], [data-cmp-need], [data-cmp-nopick], [data-cmp-broken], [data-cmp-nosets], [data-cmp-empty] h3`;

/** ของที่ตั้งใจให้ซ้อนหรือเลื่อนได้ ไม่เข้าข้อวัดทั่วไป มีฉากของตัวเอง · แถบเฟรมเลื่อนข้างได้ กับปุ่มที่ขึ้นตอนชี้ */
function layoutOf([css, frame]) {
  const undo = [],
    set = (e, name, value) => {
      const was = e.style[name];
      e.style[name] = value;
      undo.push(() => (e.style[name] = was));
    };
  for (const e of document.querySelectorAll(
    "[data-cmp-drop], .sidescroll-go, [data-cmp-base], [data-cmp-rename], [data-cmp-remove]",
  ))
    if (e.matches("button")) set(e, "visibility", "hidden");
  const first = document.querySelector(frame);
  let strip = first?.parentElement;
  while (strip && !/auto|scroll/.test(getComputedStyle(strip).overflowX)) strip = strip.parentElement;
  if (strip) {
    const w = strip.getBoundingClientRect();
    for (const e of strip.querySelectorAll(frame)) {
      const r = e.getBoundingClientRect();
      if (r.left < w.left - 1 || r.right > w.right + 1) set(e, "visibility", "hidden");
    }
    set(strip, "overflowX", "hidden");
  }
  const out = window.__measure.layout(css);
  undo.forEach((f) => f());
  return out;
}
export async function measure(t, name, css = C.page) {
  const wrong = (await t.eva(layoutOf, [css, C.frame()])).filter(([, bad]) => bad.length);
  t.same(`${name} วัดหน้าตาผ่านทุกข้อ`, Object.fromEntries(wrong), {});
  t.same(
    `${name} ไอคอนครบทุกจุด`,
    await t.eva(missingIcons, { root: css, need: css === C.page ? NEED : `${css} > span:first-child` }),
    [],
  );
}
