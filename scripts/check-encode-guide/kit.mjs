// เปิดคู่มือ encode หรือหน้า encode ในหน้าจำลอง กับความจริงจากไฟล์ข้อมูล (BUGS ข้อ 1133)
import { readFileSync, readdirSync } from "node:fs";
import { encodeSim, openEncode } from "../check-encode/sim.mjs";

const DATA = "src/lib/encode/data",
  json = (p) => JSON.parse(readFileSync(p, "utf8"));
/** ค่าของแต่ละตัวเข้ารหัสจากไฟล์ข้อมูล */
export const FIELDS = Object.fromEntries(
  readdirSync(`${DATA}/fields`).map((f) => {
    const d = json(`${DATA}/fields/${f}`);
    return [d.encoder, d.fields];
  }),
);
export const PRESETS = json(`${DATA}/presets.json`);
export const GUIDE = "[data-guide=encode]";

/** เปิดคู่มือจากเมนูซ้าย */
export async function openGuide(page, options) {
  await encodeSim(page, options);
  await page.goto(options.url);
  await page.click('[data-nav="encguide"]');
  await page.waitForSelector(`${GUIDE} [data-wsec]`);
}
/** เปิดหน้า encode มีหนังหนึ่งเรื่องในคิว */
export const openPage = (page, options) => openEncode(page, { seed: [{ file: "main", state: "wait" }], ...options });

/** รันในหน้า หัวข้อที่ขอเลื่อนมาอยู่ในจอไหม */
export function whereIs([root, key]) {
  const page = document.querySelector(root),
    row = [...page.querySelectorAll("[data-wk]")].find((x) => x.dataset.wk === key);
  if (!row) return { found: false };
  const r = row.getBoundingClientRect(),
    b = page.getBoundingClientRect();
  return {
    found: true,
    top: Math.round(r.top - b.top),
    seen: r.top >= b.top && r.bottom <= b.bottom + 1,
    end: page.scrollTop + page.clientHeight >= page.scrollHeight - 2,
    flash: row.hasAttribute("data-flash"),
    drawn: !!row.firstElementChild,
    book: page.querySelector("[data-wg].on")?.dataset.wg ?? null,
  };
}
/** หัวข้ออยู่ใต้ขอบบนพอดี ที่เว้นให้หัวหน้าลอย 44 หรือท้ายหน้าที่เลื่อนต่อไม่ได้ */
export const landed = (w) => w.found && w.seen && w.flash && w.drawn && (Math.abs(w.top - 44) <= 3 || w.end);
