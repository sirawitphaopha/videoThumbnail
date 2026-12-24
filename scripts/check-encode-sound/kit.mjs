// เครื่องมือของฉากแต่งเสียงกับแทร็ก ต่อจากของชั้น 5.2 (แผน encode ชั้น 5.5)
import { mkdirSync } from "node:fs";
import { BROKEN, openDynamic } from "../check-encode-dynamic/kit.mjs";

export { BROKEN };
export const SHOTS = "test-media/ผลเทส/encode-คืนนี้/ภาพ-5.5";
mkdirSync(SHOTS, { recursive: true });

export const PANEL = "[data-codec-panel]";
export const audio = (n) => `[data-enc-audio="${n}"]`;
export const sub = (n) => `[data-enc-sub="${n}"]`;

export async function openSound(browser, url, scene, broken) {
  const t = await openDynamic(browser, url, scene, broken),
    { page, enc } = t;
  if (scene.w) await page.setViewportSize({ width: scene.w, height: scene.h });
  const shot = async (name, css) => {
    if (!BROKEN) await (css ? page.locator(css).first() : page).screenshot({ path: `${SHOTS}/${name}.png` });
  };
  /** หน้าจอรวบค่าที่แก้ไว้ครู่หนึ่งก่อนส่งเข้าคิว อ่านเร็วไปได้ค่าเก่า */
  const pick = async (stream) => {
    await page.waitForTimeout(500);
    return enc((n) => window.__enc.queue.items[0].job.tracks.find((p) => p.stream === n) ?? null, stream);
  };
  /** กดปุ่มในแถบเลือกด้วยคำบนปุ่ม */
  const seg = (css, label) => page.locator(`${css} .seg`).getByRole("button", { name: label, exact: true }).click();
  /** ลูกที่ล้นออกนอกกล่อง */
  const spills = (css) =>
    page.evaluate((css) => {
      const box = document.querySelector(css),
        r = box.getBoundingClientRect();
      return [...box.querySelectorAll("button, span, input")]
        .filter(
          (e) => e.offsetWidth && (e.getBoundingClientRect().right > r.right + 1 || e.scrollWidth > e.clientWidth + 1),
        )
        .filter((e) => getComputedStyle(e).textOverflow !== "ellipsis" && getComputedStyle(e).display !== "inline")
        .map((e) => `${e.className} ${e.innerText}`.trim());
    }, css);
  return { ...t, shot, pick, seg, spills };
}
