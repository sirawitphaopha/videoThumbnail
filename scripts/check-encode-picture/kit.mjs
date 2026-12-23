// เครื่องมือของฉากในหน้าต่างปรับภาพ เปิดหน้าต่าง รอภาพ ใช้ ยกเลิก ถ่ายภาพ (BUGS ข้อ 1074) · ต่อจาก check-encode/kit.mjs ตัวตั้งค่าในช่องอยู่ controls.mjs
// ค่าที่ถึง Rust อ่านจากคำสั่ง venc_preview ครั้งล่าสุด ไม่อ่านจากจอ
import { mkdirSync } from "node:fs";
import { MENU, openScene, row } from "../check-encode/kit.mjs";
import { controls } from "./controls.mjs";
import { installPic } from "./in-page.mjs";
import { ENC, PIC, WIN } from "./names.mjs";

export const SHOTS = "test-media/ผลเทส/encode-คืนนี้/ภาพ-1.3";
mkdirSync(SHOTS, { recursive: true });
/** รอบที่ตั้งใจทำพังไม่เก็บภาพ */
const BROKEN = process.argv.some((a) => a.startsWith("--case="));
export const known = { seen: new Set(), hit: new Set() };

/** scene { sim, dpr } · hurt คือสคริปต์ที่ตั้งใจทำหน้าจอพัง (red.mjs) */
export async function openPicture(browser, url, scene, hurt) {
  const newPage = async (o) => {
    const page = await browser.newPage({ ...o, deviceScaleFactor: scene.dpr ?? 1 });
    await page.exposeFunction("__picNote", (kind, key) => void known[kind].add(key));
    return page;
  };
  // หน้าของ openScene เข้าหน้า encode ให้แล้ว ตัววัดของหน้าต่างนี้ลงทีหลังได้ หน้าต่างยังไม่เปิด
  const t = await openScene({ newPage }, url, scene);
  await t.page.evaluate(`(${installPic})(${JSON.stringify(WIN)})`);
  if (hurt) await t.page.evaluate(hurt);
  const { page, enc, until } = t;

  const shot = async (name, css) => {
    if (!BROKEN) await (css ? page.locator(css).first() : page).screenshot({ path: `${SHOTS}/${name}.png` });
  };
  /** ช่วงหนึ่งของฉาก ล้มกลางช่วงนับเป็นตกหนึ่งข้อ ปิดหน้าต่างที่ค้างแล้วไปช่วงถัดไป */
  const part = async (name, fn) => {
    try {
      await fn();
    } catch (e) {
      t.check(`${name} ทำไม่จบ`, false, e.message.split("\n").slice(0, 3).join(" "));
      await shot(`ตก-${name.replaceAll("/", " ").slice(0, 40)}`).catch(() => {});
      for (let i = 0; i < 3 && (await t.count(WIN)); i++) await page.keyboard.press("Escape").catch(() => {});
    }
  };

  /** เลือกเรื่องในคิวตามลำดับ แล้วเปิดหน้าต่าง รอภาพแรก */
  const open = async (...picks) => {
    await page.keyboard.press("Escape");
    for (const [i, n] of picks.entries())
      await page
        .locator("[data-enc-row] [data-enc-title]")
        .nth(n)
        .click({ modifiers: i ? ["Control"] : [] });
    if (picks.length)
      await page.waitForSelector(
        `[data-enc-target][data-n="${picks.length}"][data-kind="${picks.length > 1 ? "many" : "one"}"]`,
      );
    await page.click(ENC.open);
    await page.waitForSelector(WIN);
    await drawn();
  };
  /** ภาพหลังบนจอเป็นคำตอบของคำขอล่าสุด และโหลดเสร็จแล้ว */
  const drawn = () =>
    until((css) => {
      const last = window.__enc.shots.at(-1),
        img = document.querySelector(css);
      return (
        last?.state === "ok" &&
        img?.complete &&
        img.naturalWidth > 0 &&
        (img.getAttribute("src") ?? "").startsWith(last.answer.after)
      );
    }, PIC.after);
  /** เปิดอยู่แล้วใช้ต่อ ช่วงก่อนหน้าล้มจนหน้าต่างปิดค่อยเปิดใหม่ */
  const stay = async (n) => {
    if (!(await t.count(WIN))) await open(n);
  };
  const tab = async (id) => {
    await page.click(PIC.tab(id));
    await until(
      (css) => document.querySelector(css)?.matches(".on, [aria-selected=true], [aria-pressed=true], [aria-current]"),
      PIC.tab(id),
    );
  };
  const lastJob = () => enc(() => window.__enc.shots.at(-1)?.job ?? null);
  const shotsSoFar = () => enc(() => window.__enc.shots.length);

  const field = controls(t, { lastJob, tab });
  const apply = async () => {
    const at = await t.mark();
    await page.click(PIC.apply);
    await page.waitForSelector(WIN, { state: "detached" });
    return at;
  };
  const cancel = async () => {
    await page.click(PIC.cancel);
    await page.waitForSelector(WIN, { state: "detached" });
  };
  /** กดคืนค่าทั้งหน้าต่างแล้วรอจนคำขอล่าสุดปิดหมดจริง ทั้งตัวกรอง ขนาด ขอบ และซับ */
  const clear = async () => {
    await page.click(PIC.reset);
    return until(() => {
      const { job } = window.__enc.shots.at(-1),
        { short, aspect, filters } = job.spec.picture;
      return (
        !short &&
        !aspect &&
        !job.burn &&
        Object.values(job.crop ?? {}).every((n) => !n) &&
        JSON.stringify(filters) === JSON.stringify(window.__enc.filtersOff)
      );
    });
  };
  const jobs = () => enc(() => window.__enc.queue.items.map((i) => i.job));

  return {
    ...t,
    ...field,
    shot,
    part,
    open,
    stay,
    drawn,
    tab,
    lastJob,
    shotsSoFar,
    apply,
    cancel,
    clear,
    jobs,
  };
}

export { MENU, WIN, row };
