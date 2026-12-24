// เครื่องมือของฉากห้องลองค่า เปิดห้อง ตั้งค่าที่ลอง สั่งลอง อ่านแถวบนจอ เทียบกับที่ Rust จำลองส่ง (แผน encode ชั้น 4.2) · ต่อจาก check-encode-adv/kit.mjs
// คำตอบที่ถูกอ่านจากตัวจำลองตรง ๆ (labRuns) ไม่ผ่านหน้าจอ
import { mkdirSync } from "node:fs";
import { openAdv } from "../check-encode-adv/kit.mjs";
import { UI } from "../check-encode-adv/names.mjs";
import { MENU } from "../check-encode/kit.mjs";
import { missingIcons } from "../lib/icon-check.mjs";
import { hurtPage } from "./hurt.mjs";
import { installLab } from "./in-page.mjs";
import { DLG, KIND, KINDS, LAB, ROOM, SCORE } from "./names.mjs";
import { rowWrong } from "./right.mjs";

export { DLG, KIND, KINDS, LAB, MENU, ROOM, SCORE };
/** ภาพของหน้าตัวแทนแยกโฟลเดอร์ ไม่งั้นปนกับภาพของหน้าจริง */
export const SHOTS = `test-media/ผลเทส/encode-คืนนี้/ภาพ-4.2${process.env.LAB_STAND_IN === "1" ? "-ตัวแทน" : ""}`;
mkdirSync(SHOTS, { recursive: true });
/** รอบที่ตั้งใจทำพังไม่เก็บภาพ */
export const BROKEN = process.argv.some((a) => a.startsWith("--case="));
/** ของในกล่องที่ต้องมีไอคอนนอกจากปุ่ม */
export const NEED = `${LAB.scene()}, ${LAB.near}, ${LAB.step}, [data-lab-why]`;
export const FIVE = ["16", "18", "20", "22", "24"];

export async function openRoom(browser, url, scene, broken) {
  const newPage = async (o) => {
    const page = await browser.newPage(o);
    if (broken) await hurtPage(page, broken);
    return page;
  };
  const t = await openAdv({ newPage }, url, { ...scene, sim: { lab: true, ...scene.sim } }),
    { page, enc, until, check } = t;
  const reader = `(${installLab})(${JSON.stringify(KIND)});`;
  await page.evaluate(reader);
  await page.addInitScript({ content: reader });

  const shot = async (name, css) => {
    if (!BROKEN) await (css ? page.locator(css).first() : page).screenshot({ path: `${SHOTS}/${name}.png` });
  };
  /** ล้มกลางช่วงนับเป็นตกหนึ่งข้อ ปิดของที่ค้างแล้วไปช่วงถัดไป */
  const part = async (name, fn) => {
    try {
      await fn();
    } catch (e) {
      check(`${name} ทำไม่จบ`, false, e.message.split("\n").slice(0, 3).join(" "));
      await shot(`ตก-${name.replaceAll("/", " ").slice(0, 40)}`).catch(() => {});
      await enc(() => (window.__enc.labHold = null));
      for (let i = 0; i < 3; i++) await page.keyboard.press("Escape").catch(() => {});
      if (await t.count("[data-adv-leave-go]")) await t.tap("[data-adv-leave-go]").catch(() => {});
    }
  };
  /** ข้อความที่เห็นตอนนี้ ไม่เห็นอะไรได้ข้อความว่าง */
  const shown = (css) =>
    enc((css) => window.__see.all(document, css).map(window.__lab.said).filter(Boolean).join(" "), css);
  const reads = async (css, want, ms = 4000) => {
    for (const end = Date.now() + ms; Date.now() < end; await page.waitForTimeout(30))
      if (want.test(await shown(css))) return true;
    return false;
  };
  const rows = () => enc(() => window.__lab.rows());
  /** ครั้งล่าสุดที่ลอง ตามที่ Rust จำลองจดไว้ */
  const lastRun = () => enc(() => window.__enc.labRuns.at(-1) ?? null);
  const runs = () => enc(() => window.__enc.labRuns.length);
  const roomState = (state, ms) => until((css) => !!document.querySelector(css), LAB.state(state), ms);

  /** กดปุ่มเปิดห้องของค่านี้ within คือที่ที่ปุ่มอยู่ */
  const enter = async (field, within = LAB.quality) => {
    if (!(await until((css) => !!document.querySelector(css), LAB.open(field, within), 5000)))
      throw new Error(`ไม่มีปุ่มเปิดห้องลอง ${LAB.open(field, within)}`);
    await page.locator(LAB.open(field, within)).first().scrollIntoViewIfNeeded();
    await t.tap(LAB.open(field, within));
    await page.locator(ROOM).waitFor({ state: "visible" });
    await until((css) => document.querySelectorAll(css).length > 0, LAB.scene());
  };
  /** ค่าที่อยู่ในช่องตอนนี้ ช่องว่างไม่นับ */
  const values = () =>
    enc((css) => {
      const box = document.querySelector(css),
        typed = [...box.querySelectorAll("input")].map((e) => e.value.trim()),
        picked = [...box.querySelectorAll("[data-lab-value][aria-pressed=true]")].map((e) => e.dataset.labValue);
      return [...typed.filter(Boolean), ...picked];
    }, LAB.values);
  /** ตั้งค่าที่จะลอง ช่องกรอกห้าช่อง หรือปุ่มตัวเลือก */
  const setValues = async (list) => {
    const inputs = page.locator(`${LAB.values} input`),
      count = await inputs.count();
    if (count) {
      for (let i = 0; i < count; i++) await inputs.nth(i).fill(list[i] ?? "");
      await page.keyboard.press("Tab");
      return;
    }
    const now = await values();
    for (const value of now.filter((v) => !list.includes(v))) await t.tap(`${LAB.values} [data-lab-value="${value}"]`);
    for (const value of list.filter((v) => !now.includes(v))) await t.tap(`${LAB.values} [data-lab-value="${value}"]`);
  };
  const kinds = async (want) => {
    for (const kind of KINDS) {
      const on = (await page.getAttribute(LAB.kind(kind), "aria-pressed")) === "true";
      if (on !== want.includes(kind)) await t.tap(LAB.kind(kind));
    }
  };
  /** กดเริ่มลอง คืนจุดในรายการคำสั่งก่อนกด */
  const go = async () => {
    const at = await t.mark(),
      was = await runs();
    await t.tap(LAB.go);
    if (!(await until((was) => window.__enc.labRuns.length > was, was, 4000))) throw new Error("กดเริ่มแล้วไม่ได้สั่งลอง");
    return at;
  };
  /** รอจนลองจบ */
  const done = async () => {
    if (!(await until(() => !["work"].includes(window.__enc.labRuns.at(-1).state), null, 20_000)))
      throw new Error("ลองไม่จบ");
    await roomState((await lastRun()).state, 4000);
  };
  /** ลองจนจบ คืนงานที่ Rust จำลองทำ */
  const whole = async (list) => {
    if (list) await setValues(list);
    await go();
    await done();
    return lastRun();
  };
  /** รอจนแถวนี้อยู่ในสภาพนี้ */
  const rowState = (value, state, ms = 8000) =>
    until(([css, state]) => document.querySelector(css)?.dataset.state === state, [LAB.row(value), state], ms);

  /** ทุกช่องที่เสร็จแล้วบนจอตรงกับที่ Rust ส่ง ขนาด คะแนน ภาพ */
  const rowsRight = async (name, run) => {
    // ช่องสุดท้ายเพิ่งส่งมา จอวาดตามทีหลัง
    await until(
      (n) => window.__lab.rows().filter((r) => r.state === "done").length === n,
      run.cells.filter((c) => c.state === "done").length,
      3000,
    );
    const seen = await rows();
    t.same(
      `${name} แถวครบตามค่าที่ลอง เรียงตามที่สั่ง`,
      seen.map((r) => r.value),
      run.cells.map((c) => c.value),
    );
    for (const cell of run.cells.filter((c) => c.state === "done")) {
      const row = seen.find((r) => r.value === cell.value);
      if (!row) continue;
      const about = await enc((urls) => urls.map((u) => window.__enc.labAbout(u)), row.shots);
      check(
        `${name} แถว ${cell.value || "ตัวที่แนบ"} ตรงกับผลของ Rust`,
        !rowWrong(row, cell, about).length,
        rowWrong(row, cell, about),
      );
    }
    return seen;
  };
  /** ทุกเลขคะแนนใน css มีชื่อแบบวัดอยู่ข้าง ๆ · least คือต้องเจอเลขอย่างน้อยกี่จุด ไม่งั้นไล่ไปไม่เจออะไรเลยก็ผ่าน */
  const named = async (name, css, scores, least) => {
    const list = scores.flatMap((s) =>
        [s.mean, s.low1, s.min, ...s.worst.map((w) => w.value)]
          .filter((v) => v !== null)
          .map((value) => ({ kind: s.kind, value })),
      ),
      { met, bad } = await enc(([css, list]) => window.__lab.nameless(css, list), [css, list]);
    check(`${name} ทุกเลขคะแนนมีชื่อแบบวัดกำกับ`, met >= least && !bad.length, {
      เจอเลขคะแนน: met,
      อย่างน้อย: least,
      ไม่มีชื่อ: bad.slice(0, 6),
    });
  };
  /** วัดหน้าตาครบทุกข้อเดิม แล้วเติมข้อที่ตาเจอแต่ข้อเดิมจับไม่ได้ */
  const layout = async (name, css) => {
    await t.layout(name, css);
    const [stray, crooked] = await enc((css) => [window.__lab.strays(css), window.__lab.crooked()], css);
    check(`${name} ไม่มีค่าหลุดลอยอยู่`, !stray.length, stray);
    check(`${name} ช่องเดียวกันอยู่แนวเดียวกันทุกแถว`, !crooked.length, crooked);
  };
  const icons = async (name, root, need = NEED) => {
    const lost = await enc(missingIcons, { root, need, skip: "[data-lab-shot]" });
    check(`${name} ไอคอนครบทุกจุด`, !lost.length, lost.slice(0, 6));
  };
  /** ไปแท็บที่ค่านี้อยู่ แล้วพาแถวมาให้เห็น คืนตัวหาของแถว */
  const toRow = async (name, codec = "x265") => {
    await t.tab(t.field(codec, name).tab);
    await t.reach(UI.row(name));
    return UI.row(name);
  };
  /** เลือกเรื่องในคิวตามลำดับ */
  const pickItem = (n) => page.locator("[data-enc-row] [data-enc-title]").nth(n).click();
  const video = async (n = 0) => (await t.items())[n].job.spec.video;
  return {
    ...t,
    shot,
    part,
    shown,
    reads,
    rows,
    lastRun,
    runs,
    roomState,
    enter,
    values,
    setValues,
    kinds,
    go,
    done,
    whole,
    rowState,
    rowsRight,
    named,
    layout,
    icons,
    toRow,
    pickItem,
    video,
  };
}
