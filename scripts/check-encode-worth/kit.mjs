// เครื่องมือของฉากหาเรื่องที่คุ้ม เปิดหน้าต่าง เลื่อนรายการ ติ๊ก ใส่คิว เทียบกับคำตอบของ Rust จำลอง (แผน encode ชั้น 4.3) · ต่อจาก check-encode/kit.mjs
import { mkdirSync } from "node:fs";
import { openScene } from "../check-encode/kit.mjs";
import { installAim } from "../check-encode-score/in-page.mjs";
import { hurtable, seeing } from "../check-encode-score/kit.mjs";
import { installLab } from "../check-lab/in-page.mjs";
import { installWorth } from "./in-page.mjs";
import { ROOM, WORTH } from "./names.mjs";
import { rowWrong } from "./right.mjs";

export const SHOTS = `test-media/ผลเทส/encode-คืนนี้/ภาพ-4.3${process.env.AIM_STAND_IN === "1" ? "-ตัวแทน" : ""}`;
mkdirSync(SHOTS, { recursive: true });
/** รอบที่ตั้งใจทำพังไม่เก็บภาพ */
export const BROKEN = process.argv.some((a) => a.startsWith("--case="));
const READER = `(${installLab})({}); (${installAim})(); (${installWorth})();`;

export async function openWorth(browser, url, scene, broken) {
  const t = await openScene(hurtable(browser, broken), url, { ...scene, sim: { aim: true, ...scene.sim } }),
    { page, enc, until, check } = t;
  await page.evaluate(READER);
  await page.addInitScript({ content: READER });
  const see = seeing(t);

  const shot = async (name, css) => {
    if (!BROKEN) await (css ? page.locator(css).first() : page).screenshot({ path: `${SHOTS}/คุ้ม-${name}.png` });
  };
  const part = async (name, fn) => {
    try {
      await fn();
    } catch (e) {
      check(`${name} ทำไม่จบ`, false, e.message.split("\n").slice(0, 3).join(" "));
      await shot(`ตก-${name.replaceAll("/", " ").slice(0, 40)}`).catch(() => {});
    }
  };
  /** คำตอบของ Rust จำลอง กับหนังทั้งคลัง */
  const answer = (adult = false) => enc((adult) => window.__enc.worthAnswer(adult), adult);
  const films = (adult = false) => enc((adult) => window.__enc.worthFilms(adult), adult);
  const state = (want, ms) => until((css) => !!document.querySelector(css), WORTH.state(want), ms);
  /** กดเปิด ไม่รอผล */
  const press = async () => {
    if (!(await until((css) => window.__see.all(document, css).length > 0, WORTH.open, 5000)))
      throw new Error(`ไม่มีปุ่มเปิดหน้าต่าง ${WORTH.open}`);
    await page.locator(`${WORTH.open}:visible`).first().click();
  };
  const open = async () => {
    await press();
    if (!(await state("done"))) throw new Error("เปิดแล้วรายการไม่ขึ้น");
    await until(() => window.__worth.seen().length > 0 || !!document.querySelector("[data-worth-none]"));
  };
  const lib = async (adult) => {
    await page.click(WORTH.lib(adult));
    await until((css) => document.querySelector(css)?.getAttribute("aria-pressed") === "true", WORTH.lib(adult));
  };
  const seen = () => enc(() => window.__worth.seen());
  /** พาไปถึงแถวที่ n ของรายการ เลื่อนตามสัดส่วนแล้วขยับจนเห็น คืนแถวที่เห็น */
  const reach = async (rows, n) => {
    const { movie } = rows[n],
      place = new Map(rows.map((r, i) => [r.movie, i]));
    for (let i = 0, share = n / Math.max(1, rows.length - 1); i < 12; i++) {
      await enc((share) => window.__worth.jump(share), Math.min(1, Math.max(0, share)));
      const now = await seen(),
        hit = now.find((r) => r.movie === movie);
      if (hit) return hit;
      const middle = now[Math.floor(now.length / 2)];
      if (!middle) break;
      share += (n - place.get(middle.movie)) / rows.length;
    }
    throw new Error(`เลื่อนไปไม่ถึงแถวที่ ${n + 1}`);
  };
  /** กดกลางแถว ไม่ใช่ที่ช่องติ๊ก */
  const pressRow = (movie) => page.locator(`${WORTH.in(movie, "why")}`).click();
  const pressTick = (movie) => page.locator(`${WORTH.in(movie, "tick")}`).click();
  const read = (movie) => enc((css) => window.__worth.read(document.querySelector(css)), WORTH.row(movie));
  /** ติ๊กแถวที่ n คืนเรื่องนั้น · ครึ่งหนึ่งกดที่แถว ครึ่งหนึ่งกดที่ช่อง */
  const tick = async (rows, n) => {
    await reach(rows, n);
    const { movie } = rows[n],
      was = (await read(movie)).ticked;
    await (n % 2 ? pressRow : pressTick)(movie);
    if (
      !(await until(
        ([css, was]) => window.__worth.read(document.querySelector(css)).ticked !== was,
        [WORTH.row(movie), was],
        3000,
      ))
    )
      throw new Error(`กดแถวที่ ${n + 1} แล้วไม่ติ๊ก`);
    return rows[n];
  };
  /** แถวที่เห็นอยู่ตรงกับคำตอบ ทั้งเรื่อง ลำดับ และข้อความ */
  const rowsRight = async (name, rows, at = 0) => {
    const now = await seen(),
      from = rows.findIndex((r) => r.movie === now[0]?.movie),
      wrong = now.flatMap((r, i) => rowWrong(r, rows[from + i] ?? { gain: {}, title: "" }));
    check(`${name} แถวที่เห็นตรงกับที่ Rust ส่งและเรียงถูก`, now.length > 0 && from >= at && !wrong.length, {
      เห็น: now.length,
      เริ่มที่: from,
      wrong: wrong.slice(0, 5),
    });
    return now;
  };
  const layout = async (name) => {
    await t.layout(name, ROOM);
    const stray = await enc((css) => window.__lab.strays(css), ROOM);
    check(`${name} ไม่มีค่าหลุดลอยอยู่`, !stray.length, stray);
  };
  return {
    ...t,
    ...see,
    shot,
    part,
    answer,
    films,
    state,
    press,
    open,
    lib,
    seen,
    reach,
    pressRow,
    pressTick,
    read,
    tick,
    rowsRight,
    layout,
  };
}
