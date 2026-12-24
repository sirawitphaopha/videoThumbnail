// เครื่องมือของฉากคิวอัตโนมัติ ต่อจากของชั้น 5.2 (แผน encode ชั้น 5.4)
import { mkdirSync } from "node:fs";
import { BROKEN, openDynamic } from "../check-encode-dynamic/kit.mjs";
import { AUTO } from "./names.mjs";

export { BROKEN };
export const SHOTS = "test-media/ผลเทส/encode-คืนนี้/ภาพ-5.4";
mkdirSync(SHOTS, { recursive: true });

export async function openAuto(browser, url, scene, broken) {
  const t = await openDynamic(browser, url, scene, broken),
    { page, enc } = t;
  const shot = async (name, css) => {
    if (!BROKEN) await (css ? page.locator(css).first() : page).screenshot({ path: `${SHOTS}/${name}.png` });
  };
  /** เปิดหน้าต่างแล้วไปแท็บ หาด้วยคำบนปุ่ม */
  const tab = async (name, label) => {
    if (!(await page.locator(AUTO.dlg).count())) await page.click(AUTO.open);
    await page.locator(`${AUTO.dlg} .seg`).first().getByRole("button", { name: label, exact: true }).click();
    await t.has(AUTO.tab(name));
  };
  /** กล่องเลือกไฟล์ของ Windows ตอบที่อยู่นี้ แล้วกดปุ่ม */
  const choose = async (button, path) => {
    await enc((path) => (window.__pickNext = path), path);
    await page.click(button);
  };
  /** ช่องพิมพ์วางขีดท้ายคำตอนเข้าช่อง เลือกทั้งคำก่อนพิมพ์ทับ */
  const type = async (css, words) => {
    await page.click(css);
    await page.keyboard.press("Control+A");
    await page.keyboard.type(words);
  };
  const auto = () => enc(() => window.__enc.auto);
  return { ...t, shot, tab, choose, type, auto };
}
