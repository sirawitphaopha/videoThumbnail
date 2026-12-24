// ฉากวัดหน้าตาของห้องลองค่า สองขนาดจอ สองโทน แน่นสุดห้าระดับสี่แบบวัดสามฉาก มีแถวล้มปนอยู่ (แผน encode ชั้น 4.2 · BUGS ข้อ 1073)
import { DLG, FIVE, KINDS, LAB, ROOM } from "./kit.mjs";

const look = ({ w, h, tone }) => ({
  name: `หน้าตา ${w} ${tone === "night" ? "มืด" : "สว่าง"}`,
  weight: 45,
  sim: { tone: tone === "night" ? "night" : null, seed: [{ file: "long" }, { file: "main" }] },
  async run(t) {
    const label = `${w}-${tone === "night" ? "มืด" : "สว่าง"}`;
    await t.page.setViewportSize({ width: w, height: h });
    await t.pickItem(0);
    await t.enter("rate.crf");
    await t.part("ห้องที่ยังไม่ได้ลอง", async () => {
      await t.layout("ห้องเปล่า", DLG);
      await t.icons("ห้องเปล่า", DLG);
      await t.shot(`ห้องเปล่า-${label}`);
    });
    await t.part("ห้องที่แน่นสุด", async () => {
      await t.kinds(KINDS);
      await t.enc(() => (window.__enc.labFail = { 22: "x265 บอกว่า ใช้ค่านี้กับ preset ที่เลือกไว้ไม่ได้ ลดค่าหรือเปลี่ยน preset" }));
      const run = await t.whole(FIVE);
      await t.rowsRight("แน่นสุด", run);
      for (const value of FIVE) await t.page.locator(LAB.row(value)).scrollIntoViewIfNeeded();
      await t.layout("ห้องแน่นสุด", DLG);
      await t.icons("ห้องแน่นสุด", DLG);
      const wide = await t.enc(
        (css) => window.__see.all(document, css).map((e) => e.getBoundingClientRect().width),
        `${ROOM} [data-lab-shot]`,
      );
      t.check(
        "ภาพทุกช่องกว้างเท่ากันและใหญ่พอดูออก",
        Math.min(...wide) >= 90 && Math.max(...wide) - Math.min(...wide) < 1.5,
        wide,
      );
      await t.shot(`ห้องแน่นสุด-${label}`);
      await t.page.locator(LAB.row("16")).scrollIntoViewIfNeeded();
      await t.shot(`ห้องแน่นสุดแถวแรก-${label}`);
    });
  },
});
export const lookScenes = [
  look({ w: 1280, h: 800, tone: "pink" }),
  look({ w: 1280, h: 800, tone: "night" }),
  look({ w: 2560, h: 1440, tone: "pink" }),
];
