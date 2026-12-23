// เครื่องมือของฉากในชั้นไฟล์ที่แปลง เปิดหน้า สลับหน้า กดการ์ด ปุ่ม เมนูคลิกขวา (BUGS ข้อ 1105) · ต่อจาก check-encode/kit.mjs
import { mkdirSync } from "node:fs";
import { MENU, openScene } from "../check-encode/kit.mjs";
import { installShelf } from "./in-page.mjs";
import { ES } from "./names.mjs";

export const SHOTS = "test-media/ผลเทส/encode-คืนนี้/ภาพ-1.5";
mkdirSync(SHOTS, { recursive: true });
/** รอบที่ตั้งใจทำพังไม่เก็บภาพ */
const BROKEN = process.argv.some((a) => a.startsWith("--case="));
/** ปุ่มที่เคยเห็นกับที่กดแล้วของทุกฉากรวมกัน */
export const known = { seen: new Set(), hit: new Set() };

/** scene { sim, adult, clock } · เข้าหน้าทั่วไปหรือผู้ใหญ่ให้แล้ว · hurt คือสคริปต์ที่ตั้งใจทำหน้าจอพัง (red.mjs) */
export async function openShelfScene(browser, url, scene, hurt) {
  const newPage = async (o) => {
    const page = await browser.newPage(o);
    await page.exposeFunction("__shelfNote", (kind, key) => void known[kind].add(key));
    return page;
  };
  const t = await openScene({ newPage }, url, scene);
  const { page, enc, until } = t;
  await page.evaluate(installShelf);
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  let adult = false;

  const shot = async (name, css) => {
    if (!BROKEN) await (css ? page.locator(css).first() : page).screenshot({ path: `${SHOTS}/${name}.png` });
  };
  /** รอจอวาดสองเฟรม */
  const drawn = () => enc(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  /** กดของที่เห็นอยู่ อีกหน้าที่ซ่อนไว้มีปุ่มชื่อเดียวกัน */
  const tap = (css) => page.locator(`${css}:visible`).first().click();
  /** ปิดของที่ซ้อนอยู่ทุกชั้น เมนูกับหน้าต่างปิดด้วย Esc แผงปิดด้วยปุ่มแบบเดียวกับชั้นวาง */
  const clear = async () => {
    for (let i = 0; i < 4 && (await t.count(`:is(${ES.menu}, .dlg, .infotip, ${MENU})`)); i++) {
      await page.keyboard.press("Escape");
      await drawn();
    }
    if (await t.count(ES.detail)) {
      await tap(ES.close);
      await until(() => !window.__see.all(document, "[data-es-detail]").length);
    }
  };
  const part = async (name, fn) => {
    try {
      await fn();
    } catch (e) {
      t.check(`${name} ทำไม่จบ`, false, e.message.split("\n").slice(0, 3).join(" "));
      await shot(`ตก-${name.replaceAll("/", " ").slice(0, 40)}`).catch(() => {});
      await clear().catch(() => {});
    }
  };

  /** ข้อความที่ตาเห็น เฉพาะหน้าที่เปิดอยู่ */
  const text = async (css) => {
    await page.locator(`${css}:visible`).first().waitFor();
    return enc(
      (css) =>
        window.__see
          .all(document, css)
          .map((e) => e.innerText)
          .join("\n")
          .replace(/[\u200b\u2060\u00ad]/g, "")
          .replace(/\u00a0/g, " "),
      css,
    );
  };
  /** กดเมนูซ้ายเข้าหน้าหนึ่ง */
  const go = async (toAdult) => {
    adult = toAdult;
    await page.click(`[data-nav="${adult ? "encadult" : "encshelf"}"]`);
    await page.waitForSelector(ES.page(adult), { state: "visible" });
  };
  /** รายการของหน้านี้จาก Rust ใหม่ไปเก่า */
  const list = (which = adult) =>
    enc(
      (adult) =>
        window.__enc
          .shelfList()
          .filter((x) => x.adult === adult)
          .toSorted((a, b) => b.at - a.at),
      which,
    );
  const item = async (id) => (await enc(() => window.__enc.shelfList())).find((x) => x.id === id);
  /** เลขรายการบนจอตามลำดับที่เห็น */
  const shown = () => enc(() => window.__shelf.ids());
  /** รอจนรายการบนจอครบตามที่ต้องได้ ไม่สนลำดับ คืนที่ได้จริงเมื่อไม่ครบ */
  const shows = async (name, want) => {
    const same = await until((want) => window.__shelf.ids().toSorted().join() === want, want.toSorted().join());
    t.check(name, same, same ? null : { ได้: await shown(), ต้องได้: want });
  };
  const load = async (what, ...args) => {
    await enc(
      ([what, args]) => {
        const { __enc: s } = window;
        s.shelfLoad(typeof what === "string" ? s[what](...args) : what);
      },
      [what, args],
    );
  };
  const box = () => page.locator(`${ES.search}:visible input`);
  const type = (words) => box().fill(words);
  const typed = () => box().inputValue();
  /** กางดรอปดาวน์ของหน้าที่เห็นอยู่ อีกหน้าที่ซ่อนไว้มีของชื่อเดียวกัน */
  const drop = async (css) => {
    await page.locator(`${css}:visible .dd`).click();
    await page.waitForSelector(MENU);
    return page.locator(`${MENU} [role="option"]`);
  };
  const pick = async (css, label) => {
    await (await drop(css)).filter({ hasText: label }).first().click();
    await page.waitForSelector(MENU, { state: "detached" });
  };
  /** คำของทุกตัวเลือก */
  const options = async (css) => {
    const all = await (await drop(css)).allInnerTexts();
    await page.keyboard.press("Escape");
    await page.waitForSelector(MENU, { state: "detached" });
    return all;
  };
  /** สลับชั้นปกกับตาราง grid table */
  const view = async (to) => {
    await page.click(`${ES.view(to)}:visible`);
    await page.waitForSelector(`${ES.view(to)}[aria-pressed="true"]:visible`);
  };

  const card = (id) => page.locator(`${ES.card(id)}:visible`).first();
  const top = () => enc(() => window.__shelf.scroller()?.scrollTo(0, 0));
  /** ชั้นวาดเฉพาะแถวใกล้จอ เลื่อนลงทีละครึ่งจอจนการ์ดขึ้น แล้วเลื่อนให้เห็นทั้งใบ */
  const reach = async (id) => {
    for (let step = 0; step < 60 && !(await card(id).count()); step++) {
      await enc((step) => {
        const list = window.__shelf.scroller();
        list.scrollTop = (step * list.clientHeight) / 2;
      }, step);
      await drawn();
    }
    await card(id).scrollIntoViewIfNeeded();
  };
  /** กดที่ปก แล้วรอรายละเอียดมาครบและแผงเลื่อนเข้าที่ */
  const open = async (id) => {
    await clear();
    await reach(id);
    await card(id).click({ position: { x: 24, y: 24 } });
    await page.waitForSelector(`[data-es-detail="${id}"][data-ready]`);
    await until(
      () => window.__see.all(document, "[data-es-detail]")[0]?.getBoundingClientRect().right <= innerWidth + 0.5,
    );
  };
  const menu = async (id) => {
    await clear();
    await reach(id);
    await card(id).click({ button: "right", position: { x: 24, y: 24 } });
    await page.waitForSelector(ES.menu);
  };
  const act = (name) => page.locator(`${ES.detail} ${ES.act(name)}:visible`);
  /** มีปุ่มไหม กดได้ไหม กับเหตุผลที่บอกตอนกดไม่ได้ */
  const able = (css) =>
    enc((css) => {
      const [e] = window.__see.all(document, css);
      return { has: !!e, on: !!e && e.getAttribute("aria-disabled") !== "true" && !e.disabled, why: e?.title ?? "" };
    }, css);
  const toast = (pattern) => t.reads(".toast", pattern);

  if (hurt) await enc(hurt);
  await go(!!scene.adult);
  return {
    ...t,
    shot,
    drawn,
    tap,
    clear,
    top,
    reach,
    part,
    text,
    drop,
    go,
    list,
    item,
    shown,
    shows,
    load,
    type,
    typed,
    pick,
    options,
    view,
    card,
    open,
    menu,
    act,
    able,
    toast,
  };
}
