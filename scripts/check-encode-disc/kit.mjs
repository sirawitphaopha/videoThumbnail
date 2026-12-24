// เครื่องมือของฉากเปิดจากแผ่น ต่อจากของชั้น 5.2 (แผน encode ชั้น 5.3)
import { mkdirSync } from "node:fs";
import { BROKEN, openDynamic } from "../check-encode-dynamic/kit.mjs";
import { DISC } from "./names.mjs";

export { BROKEN };
export const SHOTS = "test-media/ผลเทส/encode-คืนนี้/ภาพ-5.3";
mkdirSync(SHOTS, { recursive: true });

export const FILM = "D:\\แผ่น\\หนัง",
  SERIES = "D:\\แผ่น\\ซีรีส์.iso",
  LOCKED = "D:\\แผ่น\\ล็อก";

export async function openDisc(browser, url, scene, broken) {
  const t = await openDynamic(browser, url, scene, broken),
    { page, enc } = t;
  const shot = async (name, css) => {
    if (!BROKEN) await (css ? page.locator(css).first() : page).screenshot({ path: `${SHOTS}/${name}.png` });
  };
  /** เปิดหน้าต่างแล้วเลือกแผ่นทางกล่องของ Windows */
  const insert = async (path, button = DISC.folder) => {
    if (!(await page.locator(DISC.dlg).count())) await page.click(DISC.open);
    await enc((path) => (window.__pickNext = path), path);
    await page.click(button);
  };
  /** ช่องพิมพ์วางขีดท้ายคำตอนเข้าช่อง เลือกทั้งคำก่อนพิมพ์ทับ */
  const rename = async (name) => {
    await page.click(DISC.name);
    await page.keyboard.press("Control+A");
    await page.keyboard.type(name);
  };
  const picks = () => enc((css) => [...document.querySelectorAll(css)].map((e) => +e.dataset.discTitle), DISC.picked);
  const copies = () => enc(() => window.__enc.discCopies);
  return { ...t, shot, insert, rename, picks, copies };
}
