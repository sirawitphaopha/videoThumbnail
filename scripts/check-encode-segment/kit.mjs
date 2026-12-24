// เครื่องมือของฉากแบ่งท่อน เลือกวิธี เดินคิว อ่านแถบหลายช่องเทียบกับที่ Rust จำลองส่ง (แผน encode ชั้น 5.1) · ต่อจาก check-encode/kit.mjs
// คำตอบที่ถูกอ่านจากตัวจำลองตรง ๆ (window.__enc) ไม่ผ่านหน้าจอ
import { mkdirSync } from "node:fs";
import { openScene } from "../check-encode/kit.mjs";
import { hurtPage } from "../check-lab/hurt.mjs";
import { missingIcons } from "../lib/icon-check.mjs";
import { SEG } from "./names.mjs";

export const SHOTS = "test-media/ผลเทส/encode-คืนนี้/ภาพ-5.1";
mkdirSync(SHOTS, { recursive: true });
/** รอบที่ตั้งใจทำพังไม่เก็บภาพ */
export const BROKEN = process.argv.some((a) => a.startsWith("--case="));

/** หน้าที่ลงตัวทำพังให้ก่อนสคริปต์อื่น */
const hurtable = (browser, broken) => ({
  newPage: async (o) => {
    const page = await browser.newPage(o);
    if (broken) await hurtPage(page, broken);
    return page;
  },
});

/** แถบบนจอ ช่องละแถว · รันในหน้าเว็บ */
const readBar = (css) => {
  const bar = document.querySelector(css);
  if (!bar) return null;
  const box = bar.getBoundingClientRect(),
    cells = [...bar.querySelectorAll("[data-seg]")].map((e) => {
      const r = e.getBoundingClientRect();
      return {
        n: +e.dataset.seg,
        state: e.dataset.state,
        part: e.position,
        left: r.left,
        right: r.right,
        high: r.height,
        title: e.title,
      };
    });
  return {
    fold: bar.hasAttribute("data-fold"),
    count: +bar.dataset.segRow,
    width: box.width,
    cells,
    whole: bar.querySelector("progress:not([data-seg])")?.position ?? null,
  };
};

export async function openSegment(browser, url, scene, broken) {
  const t = await openScene(hurtable(browser, broken), url, { ...scene, sim: { segment: true, ...scene.sim } }),
    { page, enc, until, check } = t;

  const shot = async (name, css) => {
    if (!BROKEN) await (css ? page.locator(css).first() : page).screenshot({ path: `${SHOTS}/${name}.png` });
  };
  /** ช่วงหนึ่งของฉาก ล้มกลางช่วงนับเป็นตกหนึ่งข้อ แล้วไปช่วงถัดไป */
  const part = async (name, fn) => {
    try {
      await fn();
    } catch (e) {
      check(`${name} ทำไม่จบ`, false, e.message.split("\n").slice(0, 3).join(" "));
      await shot(`ตก-${name.replaceAll("/", " ").slice(0, 40)}`).catch(() => {});
      for (let i = 0; i < 2; i++) await page.keyboard.press("Escape").catch(() => {});
    }
  };
  /** ข้อความที่เห็นของทุกชิ้นใน css ต่อกัน ไม่มีคือว่าง */
  const shown = (css) =>
    enc(
      (css) =>
        window.__see
          .all(document, css)
          .map((e) => e.innerText.trim().replace(/\s+/g, " "))
          .join(" | "),
      css,
    );
  const has = (css, ms = 4000) => until((css) => window.__see.all(document, css).length > 0, css, ms);
  const gone = (css, ms = 4000) => until((css) => !window.__see.all(document, css).length, css, ms);
  /** รอจนข้อความใน css มีคำนี้ */
  const says = (css, word, ms = 4000) =>
    until(
      ([css, word]) => window.__see.all(document, css).some((e) => e.innerText.replace(/\s+/g, " ").includes(word)),
      [css, word],
      ms,
    );
  /** เลือกเรื่องในคิวตามลำดับ หลายเรื่องกด Ctrl ค้าง */
  const pick = async (...list) => {
    await page.keyboard.press("Escape");
    for (const [i, n] of list.entries())
      await page
        .locator("[data-enc-row] [data-enc-title]")
        .nth(n)
        .click({ modifiers: i ? ["Control"] : [] });
  };
  /** กดวิธีแบ่งท่อน รอจนงานของทุกเรื่องที่ให้มาเปลี่ยนตาม */
  const by = async (way, ...list) => {
    await page.click(SEG.by(way));
    if (
      !(await until(
        ([list, way]) => list.every((n) => window.__enc.queue.items[n].job.segments === way),
        [list, way],
        4000,
      ))
    )
      throw new Error(`กด ${way} แล้วงานในคิวไม่เปลี่ยน`);
  };
  /** ปุ่มที่กดอยู่ และปุ่มที่กดไม่ได้พร้อมเหตุที่ขึ้นตอนชี้ */
  const ways = () =>
    enc(() =>
      Object.fromEntries(
        [...document.querySelectorAll("[data-enc-seg]")].map((e) => [
          e.dataset.encSeg,
          {
            กดอยู่: e.getAttribute("aria-pressed") === "true",
            ปิด: e.getAttribute("aria-disabled") === "true",
            บอก: e.title,
          },
        ]),
      ),
    );
  const pressed = async () => Object.entries(await ways()).flatMap(([way, w]) => (w["กดอยู่"] ? [way] : []));
  /** คำตอบของ Rust จำลองสำหรับงานตอนนี้ */
  const plan = (n) => enc((n) => window.__enc.segmentPlan(window.__enc.queue.items[n].job), n);
  const bar = (id) => enc(readBar, SEG.bar(id));
  /** ทุกช่องบนจอตรงกับที่ Rust ส่งล่าสุด รอให้คิวค้างที่ S.hold ก่อน */
  const barRight = async (name, id) => {
    const same = await until(
      ([id, css]) => {
        const want = window.__enc.segRows(id),
          got = [...document.querySelectorAll(css)];
        return (
          want?.length === got.length &&
          want.every(
            (r, i) =>
              got[i].dataset.state === r.state &&
              Math.abs(got[i].position - (r.state === "done" ? 1 : r.at / r.frames)) < 0.02,
          )
        );
      },
      [id, SEG.cell(id)],
      4000,
    );
    check(`${name} ทุกช่องตรงกับที่ Rust ส่ง ทั้งสภาพและส่วนที่ทำไป`, same, {
      จอ: (await bar(id))?.cells.map((c) => `${c.state} ${c.part.toFixed(2)}`).slice(0, 12),
      Rust: (await enc((id) => window.__enc.segRows(id), id))
        ?.map((r) => `${r.state} ${(r.at / r.frames).toFixed(2)}`)
        .slice(0, 12),
    });
  };
  const icons = async (name, root, need = "") => {
    const lost = await enc(missingIcons, { root, need });
    check(`${name} ไอคอนครบทุกจุด`, !lost.length, lost.slice(0, 6));
  };
  const hold = (at) => enc((at) => (window.__enc.hold = at), at);
  const start = (ids) => enc((ids) => window.__enc.commands.venc_queue_start({ ids }), ids);
  const settle = (id, want) =>
    until(([id, want]) => window.__enc.queue.items.find((i) => i.id === id)?.state === want, [id, want], 15_000);
  /** รอจนเรื่องนี้ทำไปถึงร้อยละนี้ */
  const reach = (id, at) => until(([id, at]) => (window.__enc.pct.get(id) ?? 0) >= at - 0.01, [id, at], 15_000);
  const ids = async () => (await t.items()).map((i) => i.id);
  const parts = () => enc(() => window.__enc.parts);
  return {
    ...t,
    shot,
    part,
    shown,
    has,
    gone,
    says,
    pick,
    by,
    ways,
    pressed,
    plan,
    bar,
    barRight,
    icons,
    hold,
    start,
    settle,
    reach,
    ids,
    parts,
  };
}
