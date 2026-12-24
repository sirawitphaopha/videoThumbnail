// เครื่องมือของฉาก Dolby Vision กับ HDR10+ ต่อจาก check-encode/kit.mjs (แผน encode ชั้น 5.2)
// คำตอบที่ถูกอ่านจากตัวจำลองตรง ๆ (window.__enc) ไม่ผ่านหน้าจอ
import { mkdirSync } from "node:fs";
import { openScene } from "../check-encode/kit.mjs";
import { hurtPage } from "../check-lab/hurt.mjs";
import { missingIcons } from "../lib/icon-check.mjs";
import { DYN, LIGHT } from "./names.mjs";

export const SHOTS = "test-media/ผลเทส/encode-คืนนี้/ภาพ-5.2";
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

export async function openDynamic(browser, url, scene, broken) {
  const t = await openScene(hurtable(browser, broken), url, scene),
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
    }
  };
  const shown = (css) =>
    enc(
      (css) =>
        window.__see.all(document, css).map((e) =>
          e.innerText
            .trim()
            .replace(/[\u200b\u2060\u00ad]/g, "")
            .replace(/\s+/g, " "),
        ),
      css,
    );
  const has = (css, ms = 4000) => until((css) => window.__see.all(document, css).length > 0, css, ms);
  const gone = (css, ms = 4000) => until((css) => !window.__see.all(document, css).length, css, ms);
  const says = (css, word, ms = 4000) =>
    until(
      ([css, word]) =>
        window.__see.all(document, css).some((e) =>
          e.innerText
            .replace(/[\u200b\u2060\u00ad]/g, "")
            .replace(/\s+/g, " ")
            .includes(word),
        ),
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
  /** ป้ายในแถวกับชะตาของทุกแบบ ตรงกับที่ Rust จำลองตอบ */
  const rowRight = async (name, n) => {
    const { id, want } = await enc((n) => {
        const { id, job } = window.__enc.queue.items[n];
        return { id, want: window.__enc.dynamicRows(job) };
      }, n),
      read = () =>
        enc(
          (id) =>
            [...document.querySelectorAll(`[data-enc-row="${id}"] :is([data-enc-dv], [data-enc-plus])`)].map((e) => ({
              kind: e.dataset.encHint,
              fate: e.dataset.encDv ?? e.dataset.encPlus,
              title: e.title || e.dataset.htitle || "",
            })),
          id,
        );
    await until(
      ([id, want]) =>
        [...document.querySelectorAll(`[data-enc-row="${id}"] :is([data-enc-dv], [data-enc-plus])`)]
          .map((e) => e.dataset.encDv ?? e.dataset.encPlus)
          .join() === want,
      [id, want.map((r) => r.fate).join()],
      4000,
    );
    const got = await read();
    check(
      `${name} ป้ายในแถวตรงกับที่ Rust ตอบทุกแบบ`,
      got.length === want.length && want.every((r, i) => got[i].kind === r.kind && got[i].fate === r.fate),
      { จอ: got, Rust: want },
    );
    check(
      `${name} ชี้ป้ายแล้วบอกชื่อเต็มกับเหตุผล`,
      want.every((r, i) => got[i]?.title.includes(r.name) && got[i].title.includes(r.why)),
      got,
    );
    return { id, want };
  };
  const icons = async (name, root, need = "") => {
    const lost = await enc(missingIcons, { root, need });
    check(`${name} ไอคอนครบทุกจุด`, !lost.length, lost.slice(0, 6));
  };
  /** เปิดไฟล์ในหน้า MediaInfo ผ่านกล่องเลือกไฟล์ */
  const openInfo = async (file) => {
    await page.click('[data-nav="mediainfo"]');
    await enc((file) => (window.__pickNext = window.__enc.files[file].path), file);
    const back = page.locator("[data-info-page] button", { hasText: "เลือกไฟล์อื่น" });
    if (await back.count()) await back.first().click();
    await page.locator(".drop:visible").first().click();
    await has("[data-info-page] .mih");
  };
  return { ...t, shot, part, shown, has, gone, says, pick, rowRight, icons, openInfo, DYN, LIGHT };
}
