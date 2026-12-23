// เครื่องมือของฉากในตัวตรวจระบบฉาก เปิดหน้า เลื่อนเวลาหนัง อ่านคำสั่งที่ส่งไป Rust จำลอง (BUGS ข้อ 1112)
import { mkdirSync } from "node:fs";
import { FILM, openScenePage, openWatch } from "./sim.mjs";

const OPEN = { watch: openWatch, page: openScenePage };

/** scene { open: "watch" | "page" | ตัวเปิดเอง, sim, size: [กว้าง, สูง], tone: "night", before สคริปต์ก่อนโหลดหน้า, install(page) Rust จำลองของระบบอื่น, many กี่ฉาก } · hurt { css, script } ทำหน้าจอพังหลังเปิด */
export async function stage(browser, url, scene, { log, shots, hurt }) {
  const [width, height] = scene.size ?? [1280, 800],
    page = await browser.newPage({ viewport: { width, height } }),
    errors = [];
  page.setDefaultTimeout(6000);
  page.on("pageerror", (e) => errors.push(e.message));
  if (scene.before) await page.addInitScript(scene.before);
  await scene.install?.(page);
  await (OPEN[scene.open] ?? scene.open)(page, { url, tone: scene.tone, ...scene.sim });
  if (scene.many) await page.evaluate((n) => window.__scene.many(n), scene.many);
  if (hurt?.css) await page.addStyleTag({ content: hurt.css });
  if (hurt?.script) await page.evaluate(hurt.script);

  const check = (name, ok, info) => log.push({ ok: !!ok, name, info }),
    same = (name, got, want) => check(name, JSON.stringify(got) === JSON.stringify(want), { ได้: got, ต้องได้: want }),
    eva = (fn, arg) => page.evaluate(fn, arg),
    count = (css) => page.locator(`${css}:visible`).count(),
    one = (css) => page.locator(`${css}:visible`).first();
  const until = async (fn, arg, ms = 3000) => {
    for (const end = Date.now() + ms; Date.now() < end; await page.waitForTimeout(40))
      if (await eva(fn, arg)) return true;
    return false;
  };
  const text = async (css) =>
    ((await one(css).innerText()) ?? "").replace(/[\u200b\u2060\u00ad]/g, "").replace(/\u00a0/g, " ");
  /** กดได้ไหม กับเหตุผลที่บอกตอนกดไม่ได้ */
  const able = (css) =>
    one(css).evaluate((e) => ({ on: e.getAttribute("aria-disabled") !== "true" && !e.disabled, why: e.title }));
  const box = (css) => one(css).boundingBox();
  const calls = (cmd) => eva((cmd) => window.__scene.calls.filter((c) => c.cmd === cmd), cmd);
  /** รอจนส่งคำสั่งนี้เป็นครั้งที่ nth คืนค่าที่ส่ง */
  const sent = async (cmd, nth = 1) => {
    const ok = await until(
      ([cmd, nth]) => window.__scene.calls.filter((c) => c.cmd === cmd && c.ok !== null).length >= nth,
      [cmd, nth],
    );
    if (!ok) throw new Error(`ไม่ได้ส่ง ${cmd} ครั้งที่ ${nth}`);
    return (await calls(cmd))[nth - 1].args;
  };
  const list = () => eva(() => window.__scene.list());
  const shot = async (name, css) => {
    if (!shots) return;
    mkdirSync(shots, { recursive: true });
    await (css ? one(css) : page).screenshot({ path: `${shots}/${name}.png` });
  };
  const drawn = () => eva(() => new Promise((go) => requestAnimationFrame(() => requestAnimationFrame(go))));
  return {
    page,
    tone: scene.tone,
    errors,
    check,
    same,
    eva,
    count,
    one,
    until,
    text,
    able,
    box,
    calls,
    sent,
    list,
    shot,
    drawn,
    FILM,
    width,
    height,
  };
}
