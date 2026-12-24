// ฉากการ์ดความสว่างรายฉากในหน้า MediaInfo (แผน encode ชั้น 5.2)
import { LIGHT } from "./names.mjs";

/** ตำแหน่งบนมาตรา PQ คิดจากสูตรในมาตรฐานเอง ไม่ใช้ของหน้าจอ */
const pq = (nits) => {
  const y = (nits / 10000) ** 0.1593017578125;
  return ((0.8359375 + 18.8515625 * y) / (1 + 18.6875 * y)) ** 78.84375;
};
const time = (s) => {
  const [h, m, sec] = [Math.floor(s / 3600), Math.floor((s % 3600) / 60), Math.floor(s % 60)];
  const two = (n) => String(n).padStart(2, "0");
  return h ? `${h}:${two(m)}:${two(sec)}` : `${m}:${two(sec)}`;
};

const read = {
  name: "อ่านแล้วดูกราฟ",
  weight: 30,
  sim: { seed: [] },
  async run(t) {
    await t.part("ก่อนอ่าน", async () => {
      await t.openInfo("main");
      t.check("หนังทั่วไปไม่มีการ์ด", (await t.count(LIGHT.card)) === 0);
      await t.openInfo("disc");
      t.check("ไฟล์ที่มีข้อมูลขึ้นการ์ด", await t.has(LIGHT.card));
      t.check("ไม่อ่านทั้งไฟล์เองตอนเปิดหน้า", (await t.enc(() => window.__enc.lightReads)) === 0);
      await t.page.locator(LIGHT.card).scrollIntoViewIfNeeded();
      await t.shot("การ์ดก่อนอ่าน", LIGHT.card);
    });
    await t.part("ระหว่างอ่าน", async () => {
      await t.enc(() => (window.__enc.lightHold = 40));
      await t.page.click(LIGHT.go);
      t.check("บอกความคืบหน้า", await t.says(LIGHT.step, "40%"), await t.shown(LIGHT.step));
      await t.shot("กำลังอ่าน", LIGHT.card);
      await t.page.click(LIGHT.stop);
      t.check("หยุดแล้วกลับไปก่อนอ่าน ไม่บอกว่าพัง", (await t.has(LIGHT.go)) && (await t.count(LIGHT.why)) === 0);
      await t.enc(() => (window.__enc.lightHold = null));
    });
    await t.part("กราฟ", async () => {
      await t.page.click(LIGHT.go);
      t.check("อ่านจบแล้วกราฟขึ้น", await t.has(LIGHT.graph));
      const curve = await t.enc(() => window.__enc.light.curves[0]),
        { top, x, y } = await t.enc(
          ([area, peak]) => {
            const a = document.querySelector(area).getBoundingClientRect(),
              p = document.querySelector(peak).getBoundingClientRect();
            return {
              top: +document.querySelector("[data-dv-graph]").dataset.top,
              x: (p.left + p.width / 2 - a.left) / a.width,
              y: (p.top + p.height / 2 - a.top) / a.height,
            };
          },
          [LIGHT.area, LIGHT.peak],
        );
      t.check("จุดสว่างสุดอยู่ถูกเวลา", Math.abs(x - curve.peakAt / 7200) < 0.005, x);
      t.check("จุดสว่างสุดอยู่ถูกความสูงบนมาตรา PQ", Math.abs(y - (1 - pq(curve.peak) / pq(top))) < 0.01, { y, top });
      const sum = (await t.shown(LIGHT.sum))[0];
      t.check("บอกความสว่างสุดกับเวลา", sum.includes("1,023 nits") && sum.includes(time(curve.peakAt)), sum);
      const ticks = await t.enc(
        (css) =>
          [...document.querySelectorAll(css)]
            .map((e) => e.getBoundingClientRect())
            .sort((a, b) => a.top - b.top)
            .map((r) => [r.top, r.bottom, r.left, r.right]),
        LIGHT.tick,
      );
      const area = await t.page.locator(LIGHT.area).boundingBox(),
        card = await t.page.locator(LIGHT.card).boundingBox();
      t.check(
        "ตัวเลขบนแกนอยู่นอกเส้นกราฟและไม่ล้นการ์ด",
        ticks.every(([, , left, right]) => left >= area.x + area.width - 0.5 && right <= card.x + card.width + 0.5),
        ticks,
      );
      t.check(
        "ตัวเลขบนแกนไม่ทับกัน",
        ticks.length > 3 && ticks.slice(1).every(([top], i) => top >= ticks[i][1] - 0.5),
        ticks,
      );
      await t.shot("กราฟ Dolby Vision", LIGHT.card);
    });
    await t.part("ชี้แล้วอ่านค่า", async () => {
      const box = await t.page.locator(LIGHT.area).boundingBox();
      for (const part of [0.2, 0.55, 0.9]) {
        await t.page.mouse.move(box.x + box.width * part, box.y + 60);
        await t.has(LIGHT.seen);
        const said = (await t.shown(LIGHT.seen))[0],
          p = await t.enc((at) => window.__enc.light.curves[0].points.filter((p) => p.at <= at).at(-1), part * 7200),
          near = await t.enc(
            (at) => window.__enc.light.curves[0].points.filter((p) => Math.abs(p.at - at) < 20),
            part * 7200,
          );
        t.check(
          `ชี้ที่ ${part * 100}% ได้ค่าของฉากนั้น`,
          near.some((q) => said.startsWith(time(q.at))),
          { said, p },
        );
        const inside = await t.enc(
          ([seen, area]) => {
            const s = document.querySelector(seen).getBoundingClientRect(),
              a = document.querySelector(area).getBoundingClientRect();
            return s.left >= a.left - 1 && s.right <= a.right + 1;
          },
          [LIGHT.seen, LIGHT.area],
        );
        t.check(`ป้ายที่ ${part * 100}% ไม่ล้นกราฟ`, inside);
      }
      await t.shot("ชี้แล้วอ่านค่า", LIGHT.card);
    });
    await t.part("สลับกับซ่อนเส้น", async () => {
      const paths = () =>
        t.enc(() => ({ max: !!document.querySelector(".light-max"), avg: !!document.querySelector(".light-avg") }));
      await t.page.click(LIGHT.line("avg"));
      t.same("ซ่อนค่าเฉลี่ย เส้นสูงสุดยังอยู่", await paths(), { max: true, avg: false });
      await t.page.click(LIGHT.line("max"));
      await t.page.click(LIGHT.line("avg"));
      t.same("ซ่อนค่าสูงสุด", await paths(), { max: false, avg: true });
      await t.page.click(LIGHT.line("max"));
      await t.page.click(LIGHT.kind("plus"));
      t.check("สลับไปดู HDR10+ เลขเปลี่ยน", await t.says(LIGHT.sum, "650 nits"), await t.shown(LIGHT.sum));
      await t.shot("กราฟ HDR10+", LIGHT.card);
    });
    await t.part("ไปหน้าอื่นแล้วกลับ", async () => {
      await t.page.click('[data-nav="encode"]');
      await t.openInfo("plus");
      t.check("ไฟล์อื่นไม่เห็นกราฟของไฟล์ก่อน", (await t.has(LIGHT.go)) && (await t.count(LIGHT.graph)) === 0);
      await t.openInfo("disc");
      t.check("กลับมาไฟล์เดิม กราฟยังอยู่ ไม่ต้องอ่านใหม่", await t.has(LIGHT.graph));
      t.check("อ่านจริงแค่ที่กด", (await t.enc(() => window.__enc.lightReads)) === 2);
    });
    await t.part("เช็กเวลาแก้ไฟล์ไม่ได้", async () => {
      await t.enc(() => (window.__enc.noStamp = true));
      await t.openInfo("dolby8");
      await t.page.click(LIGHT.go);
      t.check("ผลที่อ่านมาทั้งเรื่องยังขึ้น ไม่หายเงียบ ๆ", await t.has(LIGHT.graph));
      await t.enc(() => (window.__enc.noStamp = false));
    });
    await t.part("อ่านไม่ได้", async () => {
      await t.enc(() => (window.__enc.lightFail = "ไฟล์เสียกลางเรื่อง"));
      await t.openInfo("plus");
      await t.page.click(LIGHT.go);
      t.check("บอกเหตุที่อ่านไม่ได้", await t.says(LIGHT.why, "ไฟล์เสียกลางเรื่อง"));
      await t.shot("อ่านไม่ได้", LIGHT.card);
    });
  },
};
export const lightScenes = [read];
