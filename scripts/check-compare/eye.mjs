// ตาของตัวตรวจหน้าเทียบเฟรม ถ่ายจอเป็นจุดจริงของจอ แล้วอ่านด้วย gauge.mjs · เฝ้าทุกภาพที่จอวาดระหว่างกดสลับ (แผน encode ชั้น 4.1)
// ใช้ Page.captureScreenshot ตรง ๆ ไม่ผ่านตัวถ่ายของ Playwright จะได้จุดของจอครบทุกจุดบนจอ 125% กับ 150% (dense.mjs)
import { compare, exact, locate } from "./gauge.mjs";
import { readPng } from "./png.mjs";

const sessions = new WeakMap();
const cdp = (page) => {
  if (!sessions.has(page)) sessions.set(page, page.context().newCDPSession(page));
  return sessions.get(page);
};
export async function photo(page) {
  const { data } = await (await cdp(page)).send("Page.captureScreenshot", { format: "png", optimizeForSpeed: true });
  return readPng(Buffer.from(data, "base64"));
}

/** ช่องภาพที่เห็นอยู่กับของที่วางทับช่องนั้น เช่นป้ายชื่อกับเส้นแบ่ง หน่วยจุดจริงของจอ
 * ป้ายของแต่ละไฟล์กว้างไม่เท่ากัน เป้าที่โดนป้ายทับจึงใช้เทียบไม่ได้ */
const viewsOf = (page, css) =>
  page.evaluate((css) => {
    const r = devicePixelRatio,
      box = (e) => {
        const b = e.getBoundingClientRect();
        return { left: b.left * r, top: b.top * r, right: b.right * r, bottom: b.bottom * r };
      },
      paints = (e) => {
        const s = getComputedStyle(e),
          clear = /rgba\(.*, 0\)|transparent/.test(s.backgroundColor) && s.backgroundImage === "none";
        if (s.visibility === "hidden" || s.opacity === "0" || !e.getClientRects().length) return false;
        return (
          !clear || e.matches("svg, input") || [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())
        );
      };
    return [...document.querySelectorAll(css)]
      .filter((e) => e.getClientRects().length)
      .map((view) => {
        const b = box(view),
          over = [...document.querySelectorAll("body *")]
            .filter((e) => !e.contains(view) && !(view.contains(e) && e.matches("img")) && paints(e))
            .map(box)
            .filter((o) => o.right > b.left && o.left < b.right && o.bottom > b.top && o.top < b.bottom);
        return {
          rect: {
            left: Math.max(0, b.left),
            top: Math.max(0, b.top),
            right: Math.min(innerWidth * r, b.right),
            bottom: Math.min(innerHeight * r, b.bottom),
          },
          over,
        };
      });
  }, css);

export const VIEW = "[data-cmp-view]";
/** ทุกช่องภาพบนจอตอนนี้ [{ img, rect, over, at }] · at คือผลของ locate ไม่เจอเป้าเป็น null */
export async function look(page, css = VIEW) {
  const [views, img] = [await viewsOf(page, css), await photo(page)];
  return views.map(({ rect, over }) => ({ img, rect, over, at: locate(img, rect, over) }));
}

/** ไฟล์ภาพที่ Rust จำลองส่งมา ถอดเป็นจุดสี */
export async function fileOf(page, url) {
  const text = await page.evaluate(async (url) => {
    const bytes = new Uint8Array(await (await fetch(url)).arrayBuffer()),
      out = [];
    for (let i = 0; i < bytes.length; i += 8192) out.push(String.fromCharCode(...bytes.subarray(i, i + 8192)));
    return btoa(out.join(""));
  }, url);
  return readPng(Buffer.from(text, "base64"));
}

/** ทำ act แล้วเก็บทุกภาพที่จอวาดจนนิ่ง คืนรายการภาพที่ถอดแล้ว · ช่องว่างแวบเดียวก็อยู่ในรายการนี้ */
export async function film(page, act, ms = 350) {
  const s = await cdp(page),
    frames = [];
  const keep = ({ data, sessionId }) => {
    frames.push(data);
    s.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
  };
  s.on("Page.screencastFrame", keep);
  await s.send("Page.startScreencast", { format: "png", everyNthFrame: 1 });
  await page.waitForTimeout(80);
  const before = frames.length;
  await act();
  await page.waitForTimeout(ms);
  await s.send("Page.stopScreencast");
  s.off("Page.screencastFrame", keep);
  return frames.slice(before).map((data) => readPng(Buffer.from(data, "base64")));
}

export { compare, exact, locate };
