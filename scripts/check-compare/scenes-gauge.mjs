// ฉากที่ตรวจตัววัดเอง วางภาพไว้ที่รู้คำตอบแล้วตัววัดต้องอ่านได้ตรง ขยับจุดเดียวต้องจับได้ (แผน encode ชั้น 4.1)
// ตัววัดที่อ่านผิดทำให้ทุกฉากหลังจากนี้เชื่อไม่ได้
import { compare, exact, fileOf, film, look } from "./eye.mjs";
import { dense } from "./dense.mjs";
import { MARK, simDraw } from "./sim-draw.mjs";

const VIEW = { x: 40, y: 32, w: 1180, h: 700 };

/** หน้าเปล่ามีช่องภาพช่องเดียวกับสองภาพซ้อนกัน แบบเดียวกับหน้าเทียบ */
const blank = async (page) => {
  await page.setContent(
    `<style>body{margin:0;background:#222}
    [data-cmp-view]{position:absolute;overflow:hidden;left:${VIEW.x}px;top:${VIEW.y}px;width:${VIEW.w}px;height:${VIEW.h}px;background:#111}
    img{position:absolute;left:0;top:0;transform-origin:0 0}</style><div data-cmp-view><img id="a"><img id="b"></div>`,
  );
  await page.addScriptTag({ content: `window.S = {}; (${simDraw})(window.S, ${JSON.stringify(MARK)});` });
  await page.evaluate(async () => {
    const put = async (id, file, frame, h) => {
      const img = document.getElementById(id);
      img.src = await window.S.picture({ w: 1920, h, wide: 1920, frame, fps: 24, file, coarse: 1 + file * 6 });
      await img.decode();
    };
    await put("a", 0, 14700, 1080);
    await put("b", 2, 14700, 800);
    /** x y กลางภาพ หน่วยจุดจริงของจอนับจากมุมหน้า · s จุดจอต่อจุดภาพ */
    window.lay = (id, x, y, s, show = true) => {
      const img = document.getElementById(id),
        r = devicePixelRatio,
        { left, top } = img.parentElement.getBoundingClientRect(),
        k = s / r;
      img.style.visibility = show ? "" : "hidden";
      img.style.transform = `translate(${(x / r - left - (img.naturalWidth * k) / 2).toFixed(6)}px, ${(y / r - top - (img.naturalHeight * k) / 2).toFixed(6)}px) scale(${k})`;
    };
  });
};
const lay = (t, ...args) => t.eva((a) => window.lay(...a), args);
const near = (a, b, by) => Math.abs(a - b) <= by;

const read = (ratio) => async (t) => {
  const mid = { x: Math.round((VIEW.x + VIEW.w / 2) * ratio), y: Math.round((VIEW.y + VIEW.h / 2) * ratio) };
  for (const s of [0.16, 0.28, 0.6 * ratio, 1, 2, 4]) {
    await lay(t, "b", mid.x, mid.y, s, false);
    await lay(t, "a", mid.x, mid.y, s);
    const [one] = await look(t.page),
      at = one.at;
    t.check(
      `ขยาย ${s} อ่านกลางภาพกับขนาดได้ตรง`,
      at && near(at.x, mid.x, 0.3) && near(at.y, mid.y, 0.3) && near(at.s / s, 1, s < 0.2 ? 0.01 : 0.004),
      at && { x: at.x - mid.x, y: at.y - mid.y, s: at.s },
    );
    if (!at) continue;
    t.same(`ขยาย ${s} รู้ว่าเป็นภาพของไฟล์ไหน`, at.files, [0]);
    if (s <= 1) t.same(`ขยาย ${s} อ่านเลขเฟรมบนภาพได้`, at.frame, 14700);
    // ไฟล์ที่เตี้ยกว่าวางกลางตรงกัน แล้วขยับหนึ่งจุดของจอ
    await lay(t, "a", mid.x, mid.y, s, false);
    await lay(t, "b", mid.x, mid.y, s);
    const [two] = await look(t.page),
      still = two.at && compare(one, two);
    t.check(`ขยาย ${s} วางที่เดิม วัดได้ว่าไม่ขยับ`, still && still.moved < 0.35 && still.pairs > 0, still);
    if (Number.isInteger(s)) t.same(`ขยาย ${s} วางที่เดิม ทุกจุดในเป้าเหมือนเดิม`, still?.dots, 0);
    await lay(t, "b", mid.x + 1, mid.y, s);
    const [three] = await look(t.page),
      moved = three.at && compare(one, three);
    t.check(`ขยาย ${s} ขยับหนึ่งจุดแล้วจับได้`, moved && near(moved.moved, 1, 0.35) && moved.dots > 0, moved);
  }
  const file = await fileOf(t.page, await t.eva(() => document.getElementById("a").src));
  await lay(t, "b", mid.x, mid.y, 1, false);
  await lay(t, "a", mid.x, mid.y, 1);
  const sharp = exact((await look(t.page))[0], file);
  t.check("ขนาดจริง ตรงกับไฟล์ภาพทุกจุดทุกเป้า", sharp.seen > 4 && sharp.same === sharp.seen, sharp);
  await lay(t, "a", mid.x + 0.5, mid.y, 1);
  const soft = exact((await look(t.page))[0], file);
  t.check("วางคร่อมครึ่งจุด รู้ว่าไม่คม", soft.same === 0, soft);
  await lay(t, "a", mid.x, mid.y, ratio === 1 ? 1.25 : ratio);
  const big = exact((await look(t.page))[0], file);
  t.check("ขยายเกินขนาดจริง รู้ว่าไม่ตรงกับไฟล์", big.same === 0, big);
};

/** ตัวเฝ้าต้องเห็นช่องว่างที่ขึ้นแค่ภาพเดียว */
async function blink(t) {
  const mid = [Math.round(VIEW.x + VIEW.w / 2), Math.round(VIEW.y + VIEW.h / 2)];
  await lay(t, "a", ...mid, 0.5);
  await lay(t, "b", ...mid, 0.5, false);
  const swap = (gap) =>
    film(t.page, () =>
      t.eva(
        async ([mid, gap]) => {
          const wait = () => new Promise((go) => requestAnimationFrame(() => requestAnimationFrame(go)));
          window.lay("a", ...mid, 0.5, false);
          if (gap) await wait();
          window.lay("b", ...mid, 0.5);
          await wait();
        },
        [mid, gap],
      ),
    );
  const { locate } = await import("./gauge.mjs"),
    rect = { left: VIEW.x, top: VIEW.y, right: VIEW.x + VIEW.w, bottom: VIEW.y + VIEW.h };
  const clean = (await swap(false)).map((img) => locate(img, rect));
  t.check("สลับในภาพเดียว ไม่มีภาพว่าง", clean.length > 0 && clean.every(Boolean), clean.length);
  await lay(t, "b", ...mid, 0.5, false);
  await lay(t, "a", ...mid, 0.5);
  const dirty = (await swap(true)).map((img) => locate(img, rect));
  t.check("หายไปแค่ภาพเดียวก็เห็น", dirty.some((x) => !x) && dirty.at(-1), dirty.map(Boolean));
}

export const gaugeScenes = [
  { name: "ตัววัดเอง 1", open: blank, run: read(1) },
  ...[1.25, 1.5].map((ratio) => dense(ratio, { name: "ตัววัดเอง", open: blank, run: read(ratio) })),
  { name: "ตัววัดเอง กะพริบ", open: blank, run: blink },
];
