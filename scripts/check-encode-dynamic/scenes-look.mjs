// ฉากวัดหน้าตาของ Dolby Vision กับ HDR10+ สองขนาดจอ สองโทน (แผน encode ชั้น 5.2 · BUGS ข้อ 1073)
import { DYN, LIGHT } from "./names.mjs";

const PAGE = "[data-encodepage]",
  SEED = [{ file: "disc" }, { file: "dolby5" }, { file: "plus", estimate: null }, { file: "long" }];
const look = ({ w, h, tone }) => ({
  name: `หน้าตา ${w} ${tone ? "มืด" : "สว่าง"}`,
  weight: 30,
  sim: { tone: tone ?? null, seed: SEED },
  async run(t) {
    const label = `${w}-${tone ? "มืด" : "สว่าง"}`;
    await t.page.setViewportSize({ width: w, height: h });
    const measure = async (name, root) => {
      await t.layout(`${name} ${label}`, root);
      await t.icons(
        `${name} ${label}`,
        root,
        `${DYN.anyHint}, ${DYN.line()}, [data-light-line], [data-light-kind], .light-sum`,
      );
      await t.shot(`${name}-${label}`);
    };
    await t.part("หน้า encode", async () => {
      await t.pick(0);
      await t.has(DYN.line("convert81"));
      await t.page.locator(DYN.say).scrollIntoViewIfNeeded();
      const left = await t.enc(
        (css) =>
          [...document.querySelectorAll(css)].map((e) => Math.round(e.firstElementChild.getBoundingClientRect().left)),
        DYN.line(),
      );
      t.check(`ทุกบรรทัดชิดซ้ายเท่ากัน ${label}`, left.length === 2 && left[0] === left[1], left);
      await measure("แผ่น", PAGE);
      await t.segment(DYN.hdr, "เหลือ HDR10");
      await t.has(DYN.line("drop"));
      await measure("เหลือ HDR10", PAGE);
    });
    await t.part("หน้า MediaInfo", async () => {
      await t.openInfo("disc");
      await t.page.click(LIGHT.go);
      t.check(`กราฟขึ้น ${label}`, await t.has(LIGHT.graph));
      await t.page.locator(LIGHT.card).scrollIntoViewIfNeeded();
      await measure("กราฟ", LIGHT.card);
    });
  },
});
export const lookScenes = [
  look({ w: 1280, h: 800 }),
  look({ w: 1280, h: 800, tone: "night" }),
  look({ w: 2560, h: 1440 }),
  look({ w: 2560, h: 1440, tone: "night" }),
];
