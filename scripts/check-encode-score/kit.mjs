// เครื่องมือของฉากตั้งคะแนนให้หา crf เลือกวิธี ใส่คะแนน สั่งหา อ่านผลบนจอเทียบกับที่ Rust จำลองส่ง (แผน encode ชั้น 4.3) · ต่อจาก check-encode-adv/kit.mjs
// คำตอบที่ถูกอ่านจากตัวจำลองตรง ๆ (finds) ไม่ผ่านหน้าจอ
import { mkdirSync } from "node:fs";
import { openAdv } from "../check-encode-adv/kit.mjs";
import { openShelfScene } from "../check-encode-shelf/kit.mjs";
import { hurtPage } from "../check-lab/hurt.mjs";
import { installLab } from "../check-lab/in-page.mjs";
import { missingIcons } from "../lib/icon-check.mjs";
import { installAim } from "./in-page.mjs";
import { AIM, KIND, QUALITY } from "./names.mjs";
import { gotWrong, resultWrong } from "./right.mjs";

/** ภาพของหน้าตัวแทนแยกโฟลเดอร์ ไม่งั้นปนกับภาพของหน้าจริง */
export const SHOTS = `test-media/ผลเทส/encode-คืนนี้/ภาพ-4.3${process.env.AIM_STAND_IN === "1" ? "-ตัวแทน" : ""}`;
mkdirSync(SHOTS, { recursive: true });
/** รอบที่ตั้งใจทำพังไม่เก็บภาพ */
export const BROKEN = process.argv.some((a) => a.startsWith("--case="));
const READER = `(${installLab})(${JSON.stringify(KIND)}); (${installAim})();`;
/** ของในกล่องที่ต้องมีไอคอนนอกจากปุ่ม */
const NEED = [AIM.word, AIM.round(), AIM.foundCrf, AIM.got, AIM.size, AIM.time, AIM.why].join(", ");

/** หน้าที่ลงตัวทำพังให้ก่อนสคริปต์อื่น */
export const hurtable = (browser, broken) => ({
  newPage: async (o) => {
    const page = await browser.newPage(o);
    if (broken) await hurtPage(page, broken);
    return page;
  },
});

/** ของที่ฉากทุกหน้าใช้เหมือนกัน อ่านข้อความ ชื่อแบบวัดข้างเลข ไอคอน */
export function seeing({ enc, check, page }) {
  const shown = (css) =>
    enc((css) => window.__see.all(document, css).map(window.__lab.said).filter(Boolean).join(" "), css);
  const reads = async (css, want, ms = 5000) => {
    for (const end = Date.now() + ms; Date.now() < end; await page.waitForTimeout(30))
      if (want.test(await shown(css))) return true;
    return false;
  };
  /** ทุกเลขคะแนนใน css มีชื่อแบบวัดอยู่ข้าง ๆ · least คือต้องเจออย่างน้อยกี่จุด ไล่ไปไม่เจออะไรเลยนับเป็นตก */
  const named = async (name, css, scores, least) => {
    const list = scores.flatMap(({ kind, ...s }) => [s.got, s.mean, s.low1].map((value) => ({ kind, value }))),
      { met, bad } = await enc(([css, list]) => window.__lab.nameless(css, list), [css, list]);
    check(`${name} ทุกเลขคะแนนมีชื่อแบบวัดกำกับ`, met >= least && !bad.length, {
      เจอเลขคะแนน: met,
      อย่างน้อย: least,
      ไม่มีชื่อ: bad.slice(0, 6),
    });
  };
  const icons = async (name, root, need = NEED) => {
    const lost = await enc(missingIcons, { root, need });
    check(`${name} ไอคอนครบทุกจุด`, !lost.length, lost.slice(0, 6));
  };
  const button = (css) => enc((css) => window.__aim.button(css), css);
  return { shown, reads, named, icons, button };
}

export async function openAim(browser, url, scene, broken) {
  const t = await openAdv(hurtable(browser, broken), url, { ...scene, sim: { aim: true, ...scene.sim } }),
    { page, enc, until, check } = t;
  await page.evaluate(READER);
  await page.addInitScript({ content: READER });
  const see = seeing(t);

  const shot = async (name, css) => {
    if (!BROKEN) await (css ? page.locator(css).first() : page).screenshot({ path: `${SHOTS}/${name}.png` });
  };
  /** ล้มกลางช่วงนับเป็นตกหนึ่งข้อ ปล่อยของที่ค้างแล้วไปช่วงถัดไป */
  const part = async (name, fn) => {
    try {
      await fn();
    } catch (e) {
      check(`${name} ทำไม่จบ`, false, e.message.split("\n").slice(0, 3).join(" "));
      await shot(`ตก-${name.replaceAll("/", " ").slice(0, 40)}`).catch(() => {});
      await enc(() => (window.__enc.findHold = null));
      for (let i = 0; i < 3; i++) await page.keyboard.press("Escape").catch(() => {});
    }
  };
  /** เลือกเรื่องในคิวตามลำดับ หลายเรื่องกด Ctrl ค้าง · ปุ่ม Esc เลิกเลือกของเดิมก่อน กดแถวที่เลือกอยู่แถวเดียวซ้ำคือเลิกเลือก */
  const pickItem = async (...list) => {
    await page.keyboard.press("Escape");
    for (const [i, n] of list.entries())
      await page
        .locator("[data-enc-row] [data-enc-title]")
        .nth(n)
        .click({ modifiers: i ? ["Control"] : [] });
  };
  const rate = async (n = 0) => (await t.items())[n].job.spec.video.rate;
  const press = async (css) => {
    if (!(await until((css) => window.__see.all(document, css).length > 0, css, 4000))) throw new Error(`ไม่มีปุ่ม ${css}`);
    await page.locator(`${css}:visible`).first().click();
  };
  /** เปลี่ยนเป็นวิธีนี้ รอจนงานในคิวเปลี่ยนตาม */
  const by = async (way, n = 0) => {
    await press(AIM.by(way));
    if (!(await until(([n, way]) => window.__enc.queue.items[n]?.job.spec.video.rate.mode === way, [n, way], 4000)))
      throw new Error(`กดวิธี ${way} แล้วงานในคิวไม่เปลี่ยน`);
  };
  /** พิมพ์คะแนนแล้วออกจากช่อง */
  const type = async (value) => {
    await page.locator(AIM.value).first().fill(String(value));
    await page.keyboard.press("Enter");
    await page.keyboard.press("Tab");
  };
  /** รอจนคะแนนที่ตั้งในคิวเป็นเลขนี้ */
  const aimed = (value, n = 0) =>
    until(([n, v]) => window.__enc.queue.items[n]?.job.spec.video.rate.score?.value === v, [n, value], 4000);
  const result = () => enc(() => window.__aim.result());
  const state = (want, ms) => until((css) => !!document.querySelector(css), AIM.state(want), ms);
  const finds = () => enc(() => window.__enc.finds);
  /** กดลองหา คืนงานที่ Rust จำลองเริ่มทำ */
  const go = async () => {
    const was = (await finds()).length;
    await press(AIM.go);
    if (!(await until((n) => window.__enc.finds.length > n, was, 4000))) throw new Error("กดลองหาแล้วไม่ได้สั่ง Rust");
    return (await finds()).at(-1);
  };
  /** ลองหาจนจบ คืนงานพร้อมคำตอบ */
  const find = async () => {
    await go();
    if (!(await until(() => window.__enc.finds.at(-1).state !== "work"))) throw new Error("หาไม่จบ");
    const run = (await finds()).at(-1);
    await state(run.answer?.crf === null ? "cannot" : "done", 4000);
    return run;
  };
  /** กล่องผลบนจอตรงกับคำตอบ ทั้งผลและทุกรอบ */
  const resultRight = async (name, answer) => {
    const seen = await result(),
      wrong = resultWrong(seen, answer);
    check(`${name} กล่องผลตรงกับที่ Rust ส่ง`, seen.state === "done" && !wrong.length, { สภาพ: seen.state, wrong });
    await roundsRight(name, answer);
    return seen;
  };
  const roundsRight = async (name, { kind, rounds }) => {
    const seen = (await result()).rounds,
      wrong = rounds.flatMap((r) => {
        const row = seen.find((x) => x.n === r.round);
        if (!row) return [`ไม่มีแถวของรอบที่ ${r.round}`];
        return [
          ...gotWrong(row.text, kind, r.got),
          ...(new RegExp(`(^|[^\\d.])${String(r.crf).replace(".", "\\.")}([^\\d.]|$)`).test(row.text)
            ? []
            : [`รอบที่ ${r.round} ไม่บอก crf ${r.crf} “${row.text}”`]),
        ];
      });
    check(`${name} ครบทุกรอบ แต่ละรอบบอก crf กับคะแนน`, seen.length === rounds.length && !wrong.length, {
      แถว: seen.length,
      ต้องได้: rounds.length,
      wrong,
    });
  };
  /** วัดหน้าตาครบทุกข้อเดิม กับค่าที่หลุดมาลอย */
  const layout = async (name, css) => {
    await t.layout(name, css);
    const stray = await enc((css) => window.__lab.strays(css), css);
    check(`${name} ไม่มีค่าหลุดลอยอยู่`, !stray.length, stray);
  };
  /** สั่งเริ่มคิวตรงถึง Rust ปุ่มเริ่มมีตัวตรวจของตัวเองแล้ว (check-encode.mjs) */
  const start = (ids) => enc((ids) => window.__enc.commands.venc_queue_start({ ids }), ids);
  const settle = (id, want) =>
    until(([id, want]) => window.__enc.queue.items.find((i) => i.id === id)?.state === want, [id, want], 15_000);
  return {
    ...t,
    ...see,
    shot,
    part,
    pickItem,
    rate,
    press,
    by,
    type,
    aimed,
    result,
    state,
    finds,
    go,
    find,
    resultRight,
    roundsRight,
    layout,
    start,
    settle,
    QUALITY,
  };
}

/** ชั้นไฟล์ที่แปลงแบบทั่วไป */
export async function openAimShelf(browser, url, scene, broken) {
  const t = await openShelfScene(hurtable(browser, broken), url, { ...scene, sim: { aim: true, ...scene.sim } });
  await t.page.evaluate(READER);
  const shot = async (name, css) => {
    if (!BROKEN) await (css ? t.page.locator(css).first() : t.page).screenshot({ path: `${SHOTS}/${name}.png` });
  };
  return { ...t, ...seeing(t), shot };
}
