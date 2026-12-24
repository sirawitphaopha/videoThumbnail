// ฉากวัดหน้าตาของวิธีตั้งคะแนน สองขนาดจอ สองโทน ทุกสภาพของกล่องผล (แผน encode ชั้น 4.3 · BUGS ข้อ 1073)
import { AIM, QUALITY } from "./names.mjs";

const look = ({ w, h, tone }) => ({
  name: `หน้าตา ${w} ${tone ? "มืด" : "สว่าง"}`,
  weight: 45,
  sim: { tone: tone ?? null, seed: [{ file: "long" }, { file: "main" }] },
  async run(t) {
    const label = `${w}-${tone ? "มืด" : "สว่าง"}`,
      page = "[data-encodepage]";
    const measure = async (name) => {
      await t.page.locator(QUALITY).scrollIntoViewIfNeeded();
      await t.layout(`${name} ${label}`, page);
      await t.icons(`${name} ${label}`, QUALITY);
      await t.shot(`${name}-${label}`);
    };
    await t.page.setViewportSize({ width: w, height: h });
    await t.pickItem(0);
    await t.by("score");
    await t.part("ยังไม่ได้หา", () => measure("ยังไม่ได้หา"));
    await t.part("กำลังหา", async () => {
      await t.enc(() => (window.__enc.findHold = 3));
      await t.go();
      await t.until((css) => !!document.querySelector(css), AIM.round(2), 4000);
      await measure("กำลังหา");
      await t.enc(() => (window.__enc.findHold = null));
    });
    await t.part("หาจบ", async () => {
      await t.state("done");
      await measure("หาจบ");
    });
    await t.part("ทำไม่ได้ครบหกรอบ", async () => {
      await t.enc(() => (window.__enc.scoreCap = { [window.__enc.files.long.path]: 82 }));
      await t.type(95);
      await t.aimed(95);
      const { answer } = await t.find();
      t.same("ไฟล์เทสทำให้ครบหกรอบจริง", [answer.crf, answer.rounds.length], [null, 6]);
      await measure("ทำไม่ได้");
    });
  },
});
export const lookScenes = [
  look({ w: 1280, h: 800 }),
  look({ w: 1280, h: 800, tone: "night" }),
  look({ w: 2560, h: 1440 }),
];
