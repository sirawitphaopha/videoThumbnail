// เครื่องมือของฉากวัดคะแนนทั้งไฟล์ ในหน้าเทียบเฟรมกับชั้นไฟล์ที่แปลง (แผน encode ชั้น 4.2) · หน้าเทียบใช้ Rust จำลองของ check-compare
import { openShelfScene } from "../check-encode-shelf/kit.mjs";
import { installSee } from "../check-encode/measure-base.mjs";
import { installFine } from "../check-encode/measure-fine.mjs";
import { installMeasure } from "../check-encode/measure.mjs";
import { openCompare } from "../check-compare/sim.mjs";
import { stage } from "../check-scene/kit.mjs";
import { missingIcons } from "../lib/icon-check.mjs";
import { hurtPage } from "./hurt.mjs";
import { installLab } from "./in-page.mjs";
import { BROKEN, KIND, SCORE, SHOTS } from "./kit.mjs";

const READER = `(${installLab})(${JSON.stringify(KIND)});`;

/** ของที่ฉากคะแนนทั้งสองหน้าใช้เหมือนกัน · eva รันในหน้าเว็บ */
function scoring({ check, eva, page }) {
  const shown = (css) =>
    eva((css) => window.__see.all(document, css).map(window.__lab.said).filter(Boolean).join(" "), css);
  const reads = async (css, want, ms = 4000) => {
    for (const end = Date.now() + ms; Date.now() < end; await page.waitForTimeout(30))
      if (want.test(await shown(css))) return true;
    return false;
  };
  const named = async (name, css, scores, least) => {
    const list = scores.flatMap((s) =>
        [s.mean, s.low1, s.min, ...s.worst.map((w) => w.value)].map((value) => ({ kind: s.kind, value })),
      ),
      { met, bad } = await eva(([css, list]) => window.__lab.nameless(css, list), [css, list]);
    check(`${name} ทุกเลขคะแนนมีชื่อแบบวัดกำกับ`, met >= least && !bad.length, { เจอเลข: met, อย่างน้อย: least, bad });
  };
  const icons = async (name, root) => {
    const lost = await eva(missingIcons, { root });
    check(`${name} ไอคอนครบทุกจุด`, !lost.length, lost.slice(0, 6));
  };
  const button = (css) =>
    eva((css) => {
      const e = window.__see.all(document, css)[0];
      return { มีปุ่ม: !!e, กดได้: window.__lab.able(e), บอก: window.__lab.told(e) };
    }, css);
  return { shown, reads, named, icons, button };
}

/** scene { files: ชื่อใน check-compare/sim-files.mjs, at, sim, size } */
export async function openScoreCompare(browser, url, scene, broken) {
  const log = [];
  const newPage = async (o) => {
    const page = await browser.newPage(o);
    if (broken) await hurtPage(page, broken);
    for (const f of [installSee, installFine, installMeasure]) await page.addInitScript(f);
    await page.addInitScript({ content: READER });
    return page;
  };
  const { files, at, sim, size } = scene;
  const t = await stage(
    { newPage },
    url,
    { size, open: (page, more) => openCompare(page, { ...more, files, at, ...sim }) },
    { log, shots: BROKEN ? null : SHOTS },
  );
  if (!(await t.until((css) => !!window.__see.all(document, css)[0], SCORE.go, 8000)))
    throw new Error(`หน้าเทียบไม่มีปุ่มวัดคะแนน ${SCORE.go}`);
  /** ภาพที่เห็นอยู่ เป็นเฟรมไหนของต้นฉบับ */
  const frame = () =>
    t.eva(() => {
      const e = [...document.querySelectorAll("[data-cmp-img]")].find((x) => x.getClientRects().length);
      return e ? (window.__cmp.about(e.src)?.frame ?? null) : null;
    });
  const scored = () => t.eva(() => window.__cmp.scored);
  /** กดวัดแล้วรอคำตอบ คืนสิ่งที่ส่งกับที่ได้ */
  const measure = async () => {
    const was = (await scored()).length;
    await t.one(SCORE.go).click();
    if (!(await t.until((n) => window.__cmp.scored.length > n, was, 8000))) throw new Error("กดวัดแล้วไม่ได้คำตอบ");
    return (await scored()).at(-1);
  };
  return { ...t, log, ...scoring(t), frame, scored, measure };
}

/** ชั้นไฟล์ที่แปลงแบบทั่วไป */
export async function openScoreShelf(browser, url, scene, broken) {
  const newPage = async (o) => {
    const page = await browser.newPage(o);
    if (broken) await hurtPage(page, broken);
    return page;
  };
  const t = await openShelfScene({ newPage }, url, { ...scene, sim: { lab: true, ...scene.sim } });
  await t.page.evaluate(READER);
  await t.go(false);
  const shot = async (name, css) => {
    if (!BROKEN) await (css ? t.page.locator(css).first() : t.page).screenshot({ path: `${SHOTS}/${name}.png` });
  };
  return { ...t, ...scoring({ ...t, eva: t.enc }), shot };
}
