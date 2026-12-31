// มือของฉากตรวจการตัดและรวมฉาก เปิดหน้าต่าง อ่านเลขบนจอ ลากแถว (แผน encode ชั้น 2.5) · ชื่อ data-* ตามข้อตกลง 2.5 หัวข้อ 3
import { installFine } from "../check-encode/measure-fine.mjs";
import { installMeasure } from "../check-encode/measure.mjs";
import { installSee } from "../check-encode/measure-base.mjs";
import { SP, pick } from "../check-scene/page-kit.mjs";
import { missingIcons } from "../lib/icon-check.mjs";
import { openJoin } from "./sim.mjs";

export { SP, pick };
/** ทั้งหน้าต่าง ปุ่มตัดอยู่แถบล่างนอกเนื้อหา */
export const CUT = "[role=dialog]:has([data-sc-cut])",
  JOIN = "[data-sc-join]";
export const SC = {
  how: (kind) => `[data-sc-how="${kind}"]`,
  early: "[data-sc-early]",
  late: "[data-sc-late]",
  why: "[data-sc-why]",
  frames: "[data-sc-frames]",
  go: "[data-sc-go]",
  stop: "[data-sc-stop]",
  saved: "[data-sc-saved]",
  error: "[data-sc-error]",
  row: (id) => (id ? `[data-sc-join-row="${id}"]` : "[data-sc-join-row]"),
  grip: (id) => `[data-sc-join-row="${id}"] [data-sc-grip]`,
  fade: (at) => `[data-sc-fade="${at}"]`,
  name: "[data-sc-name]",
  keep: "[data-sc-keep]",
  play: "[data-sc-play]",
  skip: "[data-sc-skip]",
  list: (id) => (id ? `[data-sc-playlist="${id}"]` : "[data-sc-playlist]"),
};
/** เครื่องที่ทำงานเต็มทุกเธรดเปิดหน้าช้า รอเงื่อนไขได้นาน ของที่พังจริงจึงแดงช้าหน่อยแต่ไม่แดงผิด */
const LONG = 15_000;

/** ตัวเปิดของทุกฉาก */
export async function opener(page, options) {
  for (const f of [installSee, installFine, installMeasure]) await page.addInitScript(f);
  page.setDefaultTimeout(40_000);
  await openJoin(page, options);
  page.setDefaultTimeout(LONG);
}

/** รอเงื่อนไขในหน้า นานกว่าของกลาง */
export const until = (t, fn, arg) => t.until(fn, arg, LONG);
export const visible = (t, css) =>
  until(t, (css) => [...document.querySelectorAll(css)].some((e) => e.checkVisibility()), css);
export const hidden = (t, css) =>
  until(t, (css) => ![...document.querySelectorAll(css)].some((e) => e.checkVisibility()), css);
/** ข้อความที่ตาเห็นของทุกชิ้นที่ตรง css ไม่เห็นเลยได้ข้อความว่าง */
export const said = (t, css) =>
  t.eva(
    (css) =>
      [...document.querySelectorAll(css)]
        .filter((e) => e.checkVisibility({ visibilityProperty: true, opacityProperty: true }))
        .map((e) => e.innerText)
        .join("\n")
        .replace(/[\u200b\u2060\u00ad]/g, "")
        .replace(/[\u00a0\s]+/g, " "),
    css,
  );
/** รอจนข้อความใน css มีคำนี้ คืนข้อความล่าสุด */
export async function says(t, css, words) {
  for (const end = Date.now() + LONG; Date.now() < end; await t.page.waitForTimeout(40))
    if (words.test(await said(t, css))) return true;
  return false;
}

const FRAMES = /([\d,]+)\s*เฟรม/;
/** จำนวนเฟรมที่บอกบนจอ ยังไม่บอกได้ null */
export async function framesSaid(t, css) {
  const found = FRAMES.exec(await said(t, css));
  return found && Number(found[1].replaceAll(",", ""));
}
/** วินาทีที่บอกว่าเริ่มเร็วขึ้น ไม่บอกได้ null */
export async function earlySaid(t, root) {
  const found = /([\d.]+)\s*วินาที/.exec(await said(t, `${root} ${SC.early}`));
  return found && Number(found[1]);
}
/** แผนมาแล้ว เลขเฟรมขึ้นจอ */
export async function planned(t, root) {
  if (!(await says(t, `${root} ${SC.frames}`, FRAMES))) throw new Error("ไม่บอกว่าจะได้กี่เฟรม");
}
/** วิธีที่เลือกอยู่ copy หรือ encode */
export const chosen = (t, root) =>
  t.eva(
    (root) =>
      [...document.querySelectorAll(`${root} [data-sc-how]`)].find((e) =>
        ["aria-pressed", "aria-checked", "aria-selected"].some((a) => e.getAttribute(a) === "true"),
      )?.dataset.scHow ?? null,
    root,
  );
export async function choose(t, root, how) {
  await t.one(`${root} ${SC.how(how)}`).click();
  if (
    !(await until(
      t,
      ([root, how]) =>
        document
          .querySelector(`${root} [data-sc-how="${how}"]`)
          ?.matches("[aria-pressed=true], [aria-checked=true], [aria-selected=true]"),
      [root, how],
    ))
  )
    throw new Error(`กดเลือก ${how} แล้วไม่เลือก`);
  await t.drawn();
}
/** กดปุ่มของหน้าฉาก กดไม่ได้หยุดพร้อมเหตุผลที่ปุ่มบอก */
async function push(t, css, name) {
  const { on, why } = await t.able(css);
  if (!on) throw new Error(`ปุ่ม${name}กดไม่ได้ ${why}`);
  await t.one(css).click();
}

/** กดปุ่มที่พาไปหน้าอื่น กดไม่ได้แดงพร้อมเหตุผลที่ปุ่มบอก */
export async function follow(t, css, name) {
  const { on, why } = await t.able(css);
  t.check(`${name} กดได้`, on, why);
  if (on) await t.one(css).click();
  return on;
}

/** เลือกฉากแล้วเปิดหน้าต่างตัด */
export async function openCut(t, id) {
  await pick(t, id);
  await push(t, "[data-sp-cut]", "ตัดเป็นไฟล์");
  if (!(await visible(t, CUT))) throw new Error("กดตัดเป็นไฟล์แล้วหน้าต่างไม่ขึ้น");
}
/** ติ๊กฉากที่ยังไม่ได้ติ๊กตามลำดับ */
export async function tick(t, ids) {
  for (const id of ids) {
    // แถวไกลจอเป็นกล่องเปล่า เลื่อนไปหาก่อนแบบคนใช้ (lib/nearRows.ts)
    for (let y = 0; y < 4000 && !(await t.count(SP.row(id))); y += 80) {
      await t.eva((y) => (document.querySelector("[data-sp-list]").scrollTop = y), y);
      await t.drawn();
    }
    const box = t.one(`${SP.row(id)} [data-sp-check]`);
    if ((await box.getAttribute("aria-pressed")) !== "true") await box.click();
  }
}
/** ติ๊กแล้วเปิดแผงรวม */
export async function openPanel(t, ids) {
  await tick(t, ids);
  await until(t, () => document.querySelector("[data-sp-join]")?.getAttribute("aria-disabled") !== "true");
  await push(t, "[data-sp-join]", "รวมไฟล์");
  if (!(await visible(t, JOIN))) throw new Error("กดรวมไฟล์แล้วแผงไม่ขึ้น");
}
export const close = async (t, root) => {
  await t.page.keyboard.press("Escape");
  if (!(await hidden(t, root))) throw new Error("กด Esc แล้วไม่ปิด");
};
/** แถวในแผงรวมตามที่เห็น */
export const rows = (t) =>
  t.eva(() => [...document.querySelectorAll("[data-sc-join-row]")].map((e) => e.dataset.scJoinRow));
export const ordered = (t, ids) =>
  until(
    t,
    (want) => [...document.querySelectorAll("[data-sc-join-row]")].map((e) => e.dataset.scJoinRow).join() === want,
    ids.join(),
  );
/** จับที่จับของแถวหนึ่งลากไปวางครึ่งบนหรือครึ่งล่างของอีกแถว */
export async function dragRow(t, id, onto, { below = false, before } = {}) {
  const from = await t.box(SC.grip(id)),
    to = await t.box(SC.row(onto)),
    x = from.x + from.width / 2;
  await t.page.mouse.move(x, from.y + from.height / 2);
  await t.page.mouse.down();
  await t.page.mouse.move(x, to.y + (below ? to.height - 4 : 4), { steps: 12 });
  await t.drawn();
  await before?.();
  await t.page.mouse.up();
}

/** พิมพ์ชื่อแทนของเดิมแบบที่คนทำ คลิก เลือกทั้งหมด แล้วพิมพ์ · fill ของ Playwright เลือกแล้วช่องพิมพ์ไทยย้ายขีดไปท้ายคำ ชื่อเก่าจึงไม่หาย */
export async function rename(t, text) {
  await t.one(`${JOIN} ${SC.name} input, ${JOIN} input${SC.name}`).click();
  await t.page.keyboard.press("Control+a");
  await (text ? t.page.keyboard.type(text) : t.page.keyboard.press("Delete"));
}
/** ใส่เลขในช่องที่อยู่ใน css หรือตัว css เองเป็นช่อง */
export async function fill(t, css, value) {
  const box = t.one(`${css} input, input${css}`);
  await box.fill(String(value));
  await box.press("Enter");
}
/** ความคืบหน้าร้อยละบนจอ อ่านจากตัวเลขหรือจากแถบ */
export const progress = (t, root, want) =>
  until(
    t,
    ([root, want]) => {
      const box = document.querySelector(root);
      return (
        !!box &&
        (new RegExp(`\\b${want}\\s*%`).test(box.innerText) ||
          [...box.querySelectorAll("[role=progressbar]")].some((e) => Math.round(Number(e.ariaValueNow)) === want))
      );
    },
    [root, want],
  );

/** ของที่ข้อวัดกลางไม่เห็น เจอจริงบนแผงรวม · รันในหน้า */
function clipped(root) {
  const box = document.querySelector(root),
    seen = (e) => e.checkVisibility() && e.getBoundingClientRect().width > 0;
  return {
    // ช่องแคบกว่าของข้างใน ลูกศรของช่องเลือกเหลือครึ่งตัว
    icons: [...box.querySelectorAll("button svg")].filter(seen).flatMap((svg) => {
      const btn = svg.closest("button"),
        [b, r] = [btn, svg].map((e) => e.getBoundingClientRect());
      return r.right > b.right + 0.5 || r.left < b.left - 0.5
        ? [
            `${btn.ariaLabel || btn.title || btn.textContent.trim()} เกินขอบ ${Math.round(Math.max(r.right - b.right, b.left - r.left))} px`,
          ]
        : [];
    }),
    values: [...box.querySelectorAll("[data-sc-specs] [data-elip]")]
      .filter((e) => seen(e) && e.scrollWidth > e.clientWidth + 1)
      .map((e) => `${e.textContent} ขาดไป ${e.scrollWidth - e.clientWidth} px`),
  };
}

/** หัวข้อกับป้ายที่ต้องมีไอคอนนำหน้า นอกจากปุ่ม (BUGS ข้อ 1073) */
const NEED = ["h3", "h4", SC.early, SC.late, SC.why, SC.skip, SC.saved, SC.error].join(", ");
/** วัดหน้าตาทุกข้อของกล่องหนึ่งในสถานะตอนนี้ */
export async function measured(t, root, state, skip) {
  await t.page.mouse.move(3, t.height - 3);
  await t.drawn();
  const seen = await t.eva((css) => {
    // ข้อความที่ตั้งใจให้เหลือไม่กี่บรรทัดแล้วจบด้วยจุดสามจุด ชี้แล้วเห็นเต็ม ไม่นับว่าโดนตัด
    const fine = [...document.querySelectorAll(`${css} *`)]
      .filter((e) => getComputedStyle(e).webkitLineClamp !== "none" && e.closest("[title]"))
      .map((e) => `${window.__see.nameOf(e)} ตัดบนล่าง`);
    return window.__measure.layout(css).map(([name, bad]) => [name, bad.filter((x) => !fine.includes(x))]);
  }, root);
  // ข้อไอคอนของกลางรู้จักเฉพาะชื่อของหน้า encode ใช้ตัวไล่ไอคอนข้างล่างแทน
  for (const [name, bad] of seen) if (name !== "ไอคอนครบทุกจุด") t.same(`${state} ${name}`, bad, []);
  const { icons, values } = await t.eva(clipped, root);
  t.same(`${state} ไอคอนในปุ่มไม่เกินขอบปุ่ม`, icons, []);
  t.same(`${state} ชื่อชุดค่าเห็นครบ`, values, []);
  t.same(`${state} ไอคอนครบ`, await t.eva(missingIcons, { root, need: NEED, skip }), []);
}
