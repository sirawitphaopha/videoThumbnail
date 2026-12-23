// เครื่องมือของฉากในหน้าต่างตั้งค่าละเอียด เปิดหน้าต่าง ตั้งค่า คืนค่า รอคำสั่ง (BUGS ข้อ 1075) · ต่อจาก check-encode/kit.mjs
// ค่าที่หน้าจอตั้งจริงอ่านจากงานที่ส่งไปกับ venc_command_parts ครั้งล่าสุด แล้วเทียบคำสั่งบนจอกับที่ตัวจำลองต่อจากงานนั้น ไม่เชื่อแค่ข้อความบนจอ
import { mkdirSync } from "node:fs";
import { commandParts, lineOf } from "../check-encode/adv-command.mjs";
import { FIELDS, codecOf } from "../check-encode/adv-data.mjs";
import { MENU, openScene, row as queueRow } from "../check-encode/kit.mjs";
import { installAdv, installNotes } from "./in-page.mjs";
import { IN, UI, WIN } from "./names.mjs";
import { kindOf } from "./values.mjs";

export const SHOTS = "test-media/ผลเทส/encode-คืนนี้/ภาพ-1.4";
mkdirSync(SHOTS, { recursive: true });
/** รอบที่ตั้งใจทำพังไม่เก็บภาพ */
const BROKEN = process.argv.some((a) => a.startsWith("--case="));
export const known = { seen: new Set(), hit: new Set() };
export { IN, MENU, UI, WIN, queueRow };

/** ลำดับช่องไม่มีความหมาย Rust เรียงตามชื่อ หน้าจอเรียงตามที่ตั้ง · ไม่มีเครื่องเล่นกับว่างแปลว่าอย่างเดียวกัน */
const sorted = (x) =>
  x && typeof x === "object" && !Array.isArray(x)
    ? Object.fromEntries(
        Object.keys(x)
          .filter((k) => k !== "device" || x[k])
          .sort()
          .map((k) => [k, sorted(x[k])]),
      )
    : Array.isArray(x)
      ? x.map(sorted)
      : x;

export async function openAdv(browser, url, scene) {
  const newPage = async (o) => {
    const page = await browser.newPage(o);
    await page.exposeFunction("__advNote", (kind, key) => void known[kind].add(key));
    return page;
  };
  const t = await openScene({ newPage }, url, scene);
  // หน้านี้โหลดไปแล้ว ลงตัววัดตรงนี้ · โหลดใหม่รอบหน้าลงให้เองก่อนสคริปต์ของหน้า
  const tools = [installAdv, installNotes].map((f) => `(${f})(${JSON.stringify(WIN)});`).join("\n");
  await t.page.evaluate(tools);
  await t.page.addInitScript({ content: tools });
  const { page, enc, until, check } = t;

  const shot = async (name, css) => {
    if (!BROKEN) await (css ? page.locator(css).first() : page).screenshot({ path: `${SHOTS}/${name}.png` });
  };
  /** ช่วงหนึ่งของฉาก ล้มกลางช่วงนับเป็นตกหนึ่งข้อ ปิดหน้าต่างที่ค้างแล้วไปช่วงถัดไป */
  const part = async (name, fn) => {
    try {
      await fn();
    } catch (e) {
      check(`${name} ทำไม่จบ`, false, e.message.split("\n").slice(0, 3).join(" "));
      await shot(`ตก-${name.replaceAll("/", " ").slice(0, 40)}`).catch(() => {});
      for (let i = 0; i < 4 && (await t.count(WIN)); i++) {
        await page.keyboard.press("Escape").catch(() => {});
        if (await t.count(UI.leaveGo)) await page.click(UI.leaveGo).catch(() => {});
      }
    }
  };

  const same = (name, got, want) => t.same(name, sorted(got), sorted(want));

  const ready = () => page.waitForSelector(`${WIN}[data-ready]`);
  /** เลือกเรื่องในคิวตามลำดับ แล้วเปิดหน้าต่าง */
  const open = async (...picks) => {
    await page.keyboard.press("Escape");
    for (const [i, n] of picks.entries())
      await page
        .locator("[data-enc-row] [data-enc-title]")
        .nth(n)
        .click({ modifiers: i ? ["Control"] : [] });
    await page.click(UI.open);
    await ready();
    await settled();
  };

  const lastJob = () => enc(() => window.__enc.calls.findLast((c) => c.cmd === "venc_command_parts")?.args.job ?? null);
  /** คำสั่งที่ตัวจำลองต่อจากงานนี้ */
  const lineFor = async (job) => {
    const source = await enc((path) => window.__enc.readSource(path), job.src);
    return commandParts(job, source).map(lineOf).join("\n");
  };
  /** รอจนคำสั่งบนจอเป็นคำตอบของค่าล่าสุด คืนข้อความบนจอ */
  const settled = async () => {
    // หน้าจอหน่วงก่อนถาม จึงรอให้นิ่งสองรอบติดกัน ไม่ใช่แค่ไม่มีงานค้าง
    await until(() => {
      const calls = window.__enc.calls.filter((c) => c.cmd === "venc_command_parts"),
        quiet = calls.length && calls.at(-1).ok !== null && !document.querySelector("[data-adv-cmd][data-busy]"),
        now = `${calls.length} ${quiet}`;
      const same = window.__advQuiet?.now === now ? window.__advQuiet : { now, since: performance.now() };
      window.__advQuiet = same;
      return quiet && performance.now() - same.since > 180;
    });
    return enc(() => window.__adv.command());
  };
  const state = (css) => enc((css) => window.__adv.state(css), css);
  const reach = async (css) => {
    if (!(await enc((css) => window.__adv.reach(css), css))) throw new Error(`พาไปถึงแถว ${css} ไม่ได้`);
  };

  const tab = async (id) => {
    await page.click(UI.tab(id));
    await page.waitForSelector(`${UI.tab(id)}[aria-selected=true]`);
  };
  const full = async (on) => {
    if (((await page.getAttribute(UI.full, "aria-checked")) === "true") !== on) await page.click(UI.full);
    await page.waitForSelector(`${UI.full}[aria-checked=${on}]`);
  };
  /** ตัวเลือกในดรอปดาวน์ที่กางอยู่ ข้อความตรงทั้งคำ ไม่ใช่แค่มีคำนี้ */
  const option = async (label) => {
    const at = await enc((label) => window.__adv.optionAt(label), label);
    if (at < 0) throw new Error(`ไม่มีตัวเลือก ${label}`);
    await page.locator(`${MENU} [role=option]`).nth(at).click();
    await page.waitForSelector(MENU, { state: "detached" });
  };
  const codec = async (id) => {
    await page.click(`${UI.codec} .dd`);
    await page.waitForSelector(MENU);
    await option(codecOf(id).label);
    await page.waitForSelector(`${WIN}[data-ready][data-codec="${id}"]`);
  };

  /** ตั้งค่าหนึ่งช่องด้วยมือแบบที่คนทำ · css คือแถว value ว่างคือกดไม่ตั้ง */
  const put = async (css, kind, { value, label }) => {
    await reach(css);
    const box = `${WIN} ${css} ${IN.box}`;
    if (kind === "switch") return page.click(`${box} [role=switch]`);
    if (kind === "choice") {
      await page.click(`${box} .dd`);
      await page.waitForSelector(MENU);
      return option(label ?? value);
    }
    if (kind === "many") return page.click(`${box} ${IN.many(value)}`);
    if (kind === "parts") {
      for (const [i, v] of value.entries()) await page.locator(`${box} input`).nth(i).fill(v);
      return;
    }
    if (kind === "matrix") {
      await page.click(`${box} ${IN.grid}`);
      await page.waitForSelector(UI.matrix);
      await page.click(UI.fill("flat"));
      await page.click(UI.matrixOk);
      return page.waitForSelector(UI.matrix, { state: "detached" });
    }
    await page.fill(`${box} input`, value);
  };
  const set = (f, { value, label }) =>
    put(UI.row(f.name), kindOf(f), { value: f.kind === "parts" ? value.split(f.join) : value, label });
  /** ตั้งหลายช่องรวดเดียวในหน้าเว็บ คืนสภาพของแต่ละแถว */
  const setAll = (list) =>
    enc(
      (jobs) => window.__adv.edit(jobs),
      list.map(({ f, next }) => ({
        css: UI.row(f.name),
        kind: kindOf(f),
        value: f.kind === "parts" ? next.value.split(f.join) : next.value,
        label: next.label,
      })),
    );
  const resetAll = (list) =>
    enc(
      (rows) => window.__adv.undo(rows),
      list.map(({ f }) => UI.row(f.name)),
    );
  const reset = async (css) => {
    await reach(css);
    await page.click(`${WIN} ${css} ${IN.reset}`);
  };
  const type = (css, text) => put(css, "text", { value: text });
  const field = (id, name) => FIELDS[id].fields.find((f) => f.name === name);

  const closed = () => page.waitForSelector(WIN, { state: "detached" });
  /** กดใช้ค่านี้ คืนจุดในรายการคำสั่งก่อนกด */
  const apply = async () => {
    const at = await t.mark();
    await page.click(UI.ok);
    await closed();
    return at;
  };
  const cancel = async () => {
    await page.click(UI.cancel);
    if (await t.count(UI.leaveGo)) await page.click(UI.leaveGo);
    await closed();
  };
  /** เลื่อนดูทีละจอจนสุดแท็บ เรียก each ทุกจอ */
  const eachScreen = async (each) => {
    await enc(() => window.__adv.scroll("top"));
    for (let n = 0; n < 60; n++) {
      await each(n);
      if (!(await enc(() => window.__adv.scroll("down")))) return n + 1;
    }
    throw new Error("เลื่อนไม่สุดแท็บสักที");
  };
  return {
    ...t,
    same,
    shot,
    part,
    ready,
    open,
    lastJob,
    lineFor,
    settled,
    state,
    reach,
    tab,
    full,
    option,
    codec,
    put,
    set,
    setAll,
    resetAll,
    reset,
    type,
    field,
    apply,
    cancel,
    closed,
    eachScreen,
  };
}
