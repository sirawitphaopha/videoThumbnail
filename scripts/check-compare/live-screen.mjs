// มือกับตาของตัวตรวจหน้าเทียบเฟรมในโปรแกรมจริง กดเฟรม กดไฟล์ แล้วอ่านเลขเฟรมจากภาพถ่ายหน้าจอ (แผน encode ชั้น 4.1)
import { readFileSync } from "node:fs";
import { STRIP, readFrames } from "../lib/frame-code.mjs";
import { readPng } from "./png.mjs";

/** จุดที่ขาวกับดำสลับกันบนแถบเลข ละเอียดกว่าหนึ่งจุด · แถบเหมือนกันทุกไฟล์ของเฟรมเดียวกัน ภาพขยับจุดเดียวค่าพวกนี้ก็เลื่อน
 * p คือกรอบของภาพกับช่อง หน่วยจุดของจอ { x, y, w, h, left, right, top, bottom } */
export function edgesOf(file, p) {
  const img = readPng(readFileSync(file)),
    k = p.h / STRIP.height,
    half = (STRIP.cell * (STRIP.bits + 1) * k) / 2,
    y = Math.round(p.y + (STRIP.y + STRIP.cell / 2) * k),
    from = Math.max(p.left, p.x + p.w / 2 - half) + 2,
    to = Math.min(p.right, p.x + p.w / 2 + half) - 2,
    out = [];
  if (y < p.top || y >= p.bottom) return out;
  const at = (x) => img.data[(y * img.w + x) * img.n + 1];
  for (let x = Math.ceil(from); x < to - 1; x++) {
    const [a, b] = [at(x) - 127.5, at(x + 1) - 127.5];
    if (a * b < 0) out.push(x + a / (a - b));
  }
  return out;
}

export function screenKit({ c, t }) {
  /** กดแล้วรอจนภาพของที่กดขึ้นจอจริง ไม่ใช่แค่ปุ่มติด */
  const settle = async (what) => {
    const still = `(() => {
      const page = document.querySelector("[data-comparepage]");
      return !!page && !page.querySelector("[data-cmp-busy]") && !!page.querySelector("[data-cmp-img]");
    })()`;
    if (!(await t.until(() => c.evaluate(still), 60000, 40))) throw new Error(`${what} แล้วภาพไม่ขึ้น`);
    await c.evaluate("new Promise((go) => requestAnimationFrame(() => requestAnimationFrame(go)))");
  };
  const press = async (css, what) => {
    await c.click(css);
    await settle(what);
  };
  /** กรอบของภาพที่เห็นอยู่ หน่วยจุดจริงของจอ */
  const picture = () =>
    c.evaluate(`(() => {
      const r = devicePixelRatio,
        img = [...document.querySelectorAll("[data-cmp-view] [data-cmp-img]")].find((e) => e.checkVisibility({ visibilityProperty: true, opacityProperty: true })),
        [p, v] = [img, img.closest("[data-cmp-view]")].map((e) => e.getBoundingClientRect());
      return { x: p.left * r, y: p.top * r, w: p.width * r, h: p.height * r, left: v.left * r, right: v.right * r, top: v.top * r, bottom: v.bottom * r };
    })()`);

  return {
    ready: () => c.evaluate(`!!document.querySelector("[data-comparepage] [data-cmp-img]")`),
    sures: () => c.evaluate(`[...document.querySelectorAll("[data-cmp-file]")].map((e) => e.dataset.sure)`),
    linked: () =>
      c.evaluate(
        `((list) => list.length === 4 && list.every((e) => e.dataset.sure !== "none"))([...document.querySelectorAll("[data-cmp-file]")])`,
      ),
    /** ซูมแล้วเลื่อนให้แถบเลขอยู่ในช่อง ใต้ป้ายชื่อไฟล์ */
    async zoom(to) {
      await press(`[data-cmp-zoom="${to}"]`, `ซูม ${to}`);
      const p = await picture(),
        r = await c.evaluate("devicePixelRatio"),
        down = (p.top + 130 * r - (p.y + STRIP.y * (p.h / STRIP.height))) / r;
      if (to === "fit" || down <= 0) return p;
      const [x, y] = [(p.left + p.right) / 2 / r, (p.top + 60 * r) / r];
      for (let left = down; left > 0; left -= 200) await c.drag(x, y, x, y + Math.min(200, left));
      await settle("เลื่อนภาพ");
      return picture();
    },
    frame: (i) => press(`[data-cmp-frame="${i + 1}"]`, `กดเฟรมที่ ${i + 1}`),
    async file(n) {
      await press(`[data-cmp-file="${n}"] [data-cmp-pick]`, `กดไฟล์ ${n}`);
    },
    async read(file) {
      await c.shot(file);
      const p = await picture(),
        k = p.h / STRIP.height,
        [top, left] = [p.y + STRIP.y * k, p.x + STRIP.x * k],
        // ภาพใหญ่กว่าช่องได้ ขอแค่แถบเลขอยู่ในช่องทั้งแถบ
        inside =
          top >= p.top && top + STRIP.cell * k <= p.bottom && left >= p.left && 2 * (p.x + p.w / 2) - left <= p.right;
      return { number: inside ? readFrames(file, { crop: p })[0] : null, edges: edgesOf(file, p) };
    },
  };
}
