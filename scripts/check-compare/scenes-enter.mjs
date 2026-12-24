// ฉากทางเข้าหน้าเทียบเฟรม คลิกขวาหนังบนชั้น กับเฟรมที่กดหัวใจในคลังภาพ (แผน encode ชั้น 4.1 · รายงานข้อ 14.17.4)
// หน้านี้ไม่มีปุ่มในเมนูซ้าย ไม่มีข้อในเมนูคลิกขวาก็คือเปิดไม่ได้เลย
import { still } from "../lib/still.mjs";
import { C, onScreen, pathOf, shown } from "./page-kit.mjs";
import { compareSim } from "./sim.mjs";

const NAME = "เทียบเฟรม";
const from = (nav) => async (page, more) => {
  await compareSim(page, { converted: ["x265"], ...more });
  await page.goto(more.url);
  await still(page);
  await page.click(`[data-nav="${nav}"]`);
};
/** คลิกขวาแล้วกดข้อเทียบเฟรม · คืนว่ามีข้อนี้ไหม */
async function choose(t, css) {
  const target = t.page.locator(`${css}:visible`).first();
  await target.waitFor();
  await target.click({ button: "right", position: { x: 30, y: 30 } });
  await t.page.locator("[data-ctxmenu]").first().waitFor();
  const item = t.page.locator("[data-ctxmenu] [role=menuitem]").filter({ hasText: NAME }).first(),
    has = (await item.count()) > 0;
  t.check(`เมนูคลิกขวามีข้อ ${NAME}`, has, await t.text("[data-ctxmenu]"));
  if (!has) return false;
  t.check("ข้อนี้มีไอคอน", (await item.locator("svg").count()) > 0);
  await item.click();
  await shown(t);
  return true;
}
const paths = (t) => t.eva(() => [...document.querySelectorAll("[data-cmp-file] [data-cmp-pick]")].map((e) => e.title));

async function shelf(t) {
  if (!(await choose(t, '[data-mid="m0"]'))) return;
  t.same("เปิดหนังเรื่องนั้นพร้อมไฟล์ที่แปลงไว้", await paths(t), ["main", "x265"].map(pathOf));
}
async function heart(t) {
  if (!(await choose(t, '[data-gal-item][data-kind="still"]'))) return;
  t.same("เปิดหนังเรื่องของเฟรมนั้น", (await paths(t))[0], pathOf("main"));
  const liked = await t.eva(() => window.__cmp.likes.map((at) => Math.round(at * 24))),
    [now] = await onScreen(t);
  t.check("เปิดมาที่เฟรมที่กดหัวใจ", liked.includes(now?.frame), [now?.frame, liked]);
  t.check("ป้ายใต้ภาพเล็กบอกว่าหัวใจ", (await t.count(`${C.frame()}[data-why="like"]`)) > 0);
}
export const enterScenes = [
  { name: "ทางเข้าจากชั้นวาง", open: from("shelf"), run: shelf },
  { name: "ทางเข้าจากคลังภาพ", open: from("gallery"), run: heart },
];
