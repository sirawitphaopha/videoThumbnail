// มือของฉากตรวจหน้าเทียบเฟรม กดไฟล์ กดเฟรม ซูม แล้วรอภาพขึ้นจอจริง (แผน encode ชั้น 4.1)
import { installFine } from "../check-encode/measure-fine.mjs";
import { installMeasure } from "../check-encode/measure.mjs";
import { installSee } from "../check-encode/measure-base.mjs";
import { VIEW, compare, look } from "./eye.mjs";
import { FILES, pathOf } from "./sim-files.mjs";
import { openCompare } from "./sim.mjs";

export const C = {
  page: "[data-comparepage]",
  view: VIEW,
  img: "[data-cmp-img]",
  busy: "[data-cmp-busy]",
  card: (n) => `[data-cmp-file="${n}"]`,
  pick: (n) => `[data-cmp-file="${n}"] [data-cmp-pick]`,
  in: (n, css) => `[data-cmp-file="${n}"] ${css}`,
  mode: (m) => `[data-cmp-mode="${m}"]`,
  frame: (n) => (n ? `[data-cmp-frame="${n}"]` : "[data-cmp-frame]"),
  zoom: (z) => `[data-cmp-zoom="${z}"]`,
  step: (d) => `[data-cmp-step="${d}"]`,
  shift: (d) => `[data-cmp-shift="${d}"]`,
  note: (n) => (n ? `[data-cmp-note="${n}"]` : "[data-cmp-note]"),
};
/** ลำดับสีของไฟล์ตัวอย่างในภาพ */
export const colorOf = (key) => Object.keys(FILES).indexOf(key);
export { pathOf };

/** ตัวเปิดของฉาก */
export const opener =
  (files, { at, ...sim } = {}) =>
  async (page, more) => {
    for (const f of [installSee, installFine, installMeasure]) await page.addInitScript(f);
    // เครื่องที่กำลังคอมไพล์เต็มทุกเธรด เปิดหน้าแรกนานเกินเวลารอปกติ ไม่ใช่หน้าจอพัง
    page.setDefaultTimeout(30_000);
    await openCompare(page, { ...more, files, at, ...sim });
    page.setDefaultTimeout(10_000);
  };

/** รอภาพของสิ่งที่กดขึ้นจอครบ */
export async function shown(t, ms = 15_000) {
  const ok = await t.until(
    ([page, img, busy]) => {
      const p = document.querySelector(page);
      return !!p && p.dataset.state !== "opening" && !p.querySelector(busy) && !!p.querySelector(img);
    },
    [C.page, C.img, C.busy],
    ms,
  );
  if (!ok) {
    const why = await said(t, "[data-cmp-fault]");
    throw new Error(why ? `แทนที่จะได้ภาพ ขึ้นข้อผิดพลาด ${why}` : "ภาพไม่ขึ้นหรือค้างอยู่ที่กำลังโหลด");
  }
  await t.drawn();
}
/** ไฟล์ที่ยังไม่รู้ระยะ หาเสร็จครบ */
export const linked = (t) => t.until(() => !document.querySelector("[data-cmp-matching]"), null, 5000);
export async function press(t, css) {
  await t.one(css).click();
  await t.drawn();
  await shown(t);
}
/** ข้อความที่ตาเห็นของทุกชิ้นที่ตรง css · innerText ของชิ้นที่ซ่อนอยู่ยังได้ข้อความกลับมา ต้องคัดที่เห็นเอง */
export const said = async (t, css) =>
  (
    await t.eva(
      (css) =>
        [...document.querySelectorAll(css)]
          .filter((e) => e.checkVisibility({ visibilityProperty: true, opacityProperty: true }))
          .map((e) => e.innerText)
          .join(" "),
      css,
    )
  )
    .replace(/[\u200b\u2060\u00ad]/g, "")
    .replace(/\u00a0/g, " ");
/** รอจนเห็นข้อความนี้บนจอ */
export async function sees(t, css, words, ms = 3000) {
  for (const end = Date.now() + ms; Date.now() < end; await t.page.waitForTimeout(40))
    if (words.test(await said(t, css))) return true;
  return false;
}
/** ช่องภาพช่องเดียวที่เห็นอยู่ */
export async function see(t) {
  const [one] = await look(t.page);
  if (!one?.at) throw new Error("ถ่ายจอแล้วไม่เห็นภาพในช่อง");
  return one;
}
/** สลับทุกไฟล์แล้วเทียบกับไฟล์แรก คืนสิ่งที่ผิดเป็นรายการ ว่างคือไม่ขยับ
 * loose ขยับได้กี่จุดจอ ใช้กับภาพที่สัดส่วนไม่เท่ากันตอนย่อ ปกติห้ามขยับเลย */
export async function flips(t, files, { loose = 0, by = (n) => press(t, C.pick(n + 1)) } = {}) {
  const bad = [];
  let first = null;
  for (const [n, key] of files.entries()) {
    await by(n);
    const one = await see(t);
    if (one.at.files.join() !== String(colorOf(key))) bad.push(`กดไฟล์ ${key} แต่เห็นภาพของไฟล์ลำดับ ${one.at.files}`);
    if (one.at.bend > 0.6) bad.push(`${key} ภาพเบี้ยว ${one.at.bend.toFixed(2)}`);
    if (!first) {
      first = one;
      continue;
    }
    const { pairs, moved, zoom, dots } = compare(first, one);
    if (!pairs) bad.push(`${key} ไม่มีเป้าให้เทียบ`);
    if (moved > (loose || 0.02) || zoom > 0.001 || (!loose && dots))
      bad.push(`${key} ขยับ ${moved.toFixed(3)} จุด ขนาดต่าง ${(zoom * 100).toFixed(3)}% จุดไม่เหมือน ${dots}`);
    if (first.at.frame !== null && one.at.frame !== null && first.at.frame !== one.at.frame)
      bad.push(`${key} เป็นเฟรม ${one.at.frame} ไฟล์แรกเป็น ${first.at.frame}`);
  }
  return { bad, first };
}
/** กลางช่องภาพ หน่วยของเมาส์ · dx dy เลื่อนจากกลางเป็นสัดส่วนของช่อง */
export async function spot(t, dx = 0, dy = 0) {
  const b = await t.box(C.view);
  return [Math.round(b.x + b.width * (0.5 + dx)), Math.round(b.y + b.height * (0.5 + dy))];
}
export async function wheel(t, turns, { ctrl = false, dx = 0, dy = 0 } = {}) {
  const p = await spot(t, dx, dy);
  await t.page.mouse.move(...p);
  if (ctrl) await t.page.keyboard.down("Control");
  for (let i = 0; i < Math.abs(turns); i++) await t.page.mouse.wheel(0, turns > 0 ? -100 : 100);
  if (ctrl) await t.page.keyboard.up("Control");
  await t.page.waitForTimeout(60);
  await t.drawn();
}
export async function drag(t, by, { dx = 0, dy = 0 } = {}) {
  const [x, y] = await spot(t, dx, dy);
  await t.page.mouse.move(x, y);
  await t.page.mouse.down();
  await t.page.mouse.move(x + by[0], y + by[1], { steps: 6 });
  await t.page.mouse.up();
  await t.drawn();
}
/** ภาพบนจอตอนนี้ตามที่ Rust จำลองบันทึกไว้ [{ file, frame }] */
export const onScreen = (t) =>
  t.eva(
    (css) =>
      [...document.querySelectorAll(css)].map((e) => {
        const a = window.__cmp.about(e.src);
        return a && { key: a.file, frame: a.frame, diff: a.diff ?? null };
      }),
    C.img,
  );
