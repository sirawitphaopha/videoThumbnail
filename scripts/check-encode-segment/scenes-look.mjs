// ฉากวัดหน้าตาของการแบ่งท่อน สองขนาดจอ สองโทน ทุกสภาพของแถวกับหัวข้อความเร็ว (แผน encode ชั้น 5.1 · BUGS ข้อ 1073)
import { LONG, SEG } from "./names.mjs";

const PAGE = "[data-encodepage]",
  kept = { done: 3, total: 12, bytes: 1.94e9, next: 3 };
const STATES = [
  { file: "long", state: "work", estimate: LONG },
  { file: "long", state: "stop", segments: { ...kept, done: 38, total: 60, next: 37, bytes: 61.3e9 } },
  { file: "broken", state: "fail", segments: kept },
  { file: "vertical", segments: kept },
  { file: "long", title: "เรื่องที่จะแบ่งท่อน", estimate: LONG },
  { file: "main" },
];

const look = ({ w, h, tone }) => ({
  name: `หน้าตา ${w} ${tone ? "มืด" : "สว่าง"}`,
  weight: 40,
  sim: { tone: tone ?? null, hold: 47, seed: [] },
  async run(t) {
    const label = `${w}-${tone ? "มืด" : "สว่าง"}`;
    const measure = async (name) => {
      await t.page.locator(SEG.sec).scrollIntoViewIfNeeded();
      await t.layout(`${name} ${label}`, PAGE);
      await t.icons(
        `${name} ${label}`,
        PAGE,
        "[data-seg-line], [data-seg-grow], [data-seg-count], [data-seg-resume], [data-enc-hint]",
      );
      await t.shot(`${name}-${label}`);
    };
    await t.page.setViewportSize({ width: w, height: h });
    await t.load(STATES);
    const ids = await t.ids();
    await t.reach(ids[0], 47);
    await t.part("ทุกสภาพ", async () => {
      await t.has(SEG.count(ids[0]));
      t.check(`ขึ้นครบทุกสภาพ ${label}`, (await t.has(SEG.hint(ids[4]))) && (await t.count("[data-seg-resume]")) === 3);
      await measure("ทุกสภาพ");
    });
    await t.part("เลือกเรื่องที่หยุดไว้", async () => {
      await t.pick(1);
      await t.has(SEG.keepNote);
      await measure("เลือกเรื่องที่หยุดไว้");
    });
    await t.part("เลือกเรื่องที่จะแบ่ง", async () => {
      await t.pick(4);
      await t.has(SEG.line("on"));
      await measure("เลือกเรื่องที่จะแบ่ง");
    });
    await t.part("แบ่งไม่ได้", async () => {
      await t.enc(async (id) => {
        const S = window.__enc,
          item = S.queue.items.find((i) => i.id === id);
        S.segNo = { [item.job.src]: "การลดนอยส์แบบ hqdn3d ต้องเห็นเฟรมข้างเคียง จึงทำรวดเดียว" };
        await S.commands.venc_queue_set({ ids: [id], segments: "on" });
      }, ids[5]);
      await t.pick(5);
      await t.has(SEG.line("cannot"));
      await measure("แบ่งไม่ได้");
    });
    await t.part("ลบท่อน", async () => {
      await t.page.click(SEG.drop(ids[1]));
      await t.page.waitForSelector(SEG.ask);
      await t.layout(`ลบท่อน ${label}`, SEG.ask);
      await t.shot(`ลบท่อน-${label}`);
      await t.page.keyboard.press("Escape");
    });
  },
});
/** ชี้ปุ่มใหม่แล้วสีต้องเปลี่ยน */
const hover = {
  name: "ชี้ปุ่ม",
  weight: 15,
  sim: { seed: [{ file: "main", state: "stop", segments: kept }] },
  async run(t) {
    const [id] = await t.ids(),
      face = (css) =>
        t.enc((css) => {
          const s = getComputedStyle(document.querySelector(css));
          return [s.backgroundColor, s.color, s.borderColor, s.boxShadow].join();
        }, css);
    await t.pick(0);
    for (const css of [SEG.by("auto"), SEG.by("on"), SEG.by("off"), SEG.drop(id)])
      await t.part(`ชี้ ${css}`, async () => {
        await t.page.locator(css).scrollIntoViewIfNeeded();
        await t.page.mouse.move(2, 2);
        await t.page.waitForTimeout(250);
        const before = await face(css);
        await t.page.hover(css);
        t.check(
          `ชี้แล้วเปลี่ยนสี ${css.split(" ").at(-1)}`,
          await t.until(
            ([css, was]) => {
              const s = getComputedStyle(document.querySelector(css));
              return [s.backgroundColor, s.color, s.borderColor, s.boxShadow].join() !== was;
            },
            [css, before],
            1500,
          ),
        );
      });
  },
};
export const lookScenes = [
  look({ w: 1280, h: 800 }),
  look({ w: 1280, h: 800, tone: "night" }),
  look({ w: 2560, h: 1440 }),
  look({ w: 2560, h: 1440, tone: "night" }),
  hover,
];
