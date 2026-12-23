// พันรายการเลื่อนลื่นไหม วาดกี่ใบ มีช่องโหว่ไหม หนักกว่าชั้นวางเดิมไหม (BUGS ข้อ 1105) · ฉากที่จับเวลารันก่อนฉากอื่น
// เครื่องที่งานอื่นใช้อยู่ทำให้เวลาต่อเฟรมแกว่งหลายเท่า จึงเทียบกับชั้นวางเดิมที่มีพันเรื่องเท่ากัน วัดสลับกันในนาทีเดียวกัน

const COUNT = 1000;
/** หนักกว่าชั้นวางเดิมได้ไม่เกินเท่านี้ เผื่อการวัดแกว่ง · ไม่ถึงสองเฟรมถือว่าลื่นอยู่แล้ว ไม่ต้องเทียบ */
const SLACK = 1.35,
  LIGHT = 33;
/** หมุนล้อกี่ครั้งต่อการวัดหนึ่งรอบ */
const TURNS = 15;
const VIEWS = [
  { name: "ชั้นปก", view: "grid", nth: 0 },
  { name: "ตาราง", view: "table", nth: 1 },
];

/** วางเมาส์กลางกล่องที่เห็นแล้วหมุนล้อ */
async function wheel(t, step, times) {
  const { x, y } = await t.enc(() => {
    const r = window.__see.all(document, ".shelfwrap")[0].getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  await t.page.mouse.move(x, y);
  for (let i = 0; i < times; i++) {
    await t.page.mouse.wheel(0, step);
    await t.page.waitForTimeout(16);
  }
}
/** หน้าเว็บทำงานกี่มิลลิวินาทีต่อการหมุนล้อหนึ่งครั้ง นับเวลาซีพียูของหน้านี้ ไม่ใช่เวลานาฬิกา */
async function cost(t, cdp) {
  const spent = async () =>
    (await cdp.send("Performance.getMetrics")).metrics.find((m) => m.name === "TaskDuration").value;
  const from = await spent();
  await wheel(t, 240, TURNS);
  return Math.round((((await spent()) - from) * 1000) / TURNS);
}
const top = (t) => t.enc(() => window.__see.all(document, ".shelfwrap")[0].scrollTo(0, 0));
/** ล้างก่อนวาง รายการชุดเดิมวางซ้ำแล้วตำแหน่งเลื่อนค้างที่เดิม */
const fill = async (t) => {
  await t.load([]);
  await t.until(() => !window.__shelf.ids().length);
  await t.load("shelfMany", COUNT);
  return t.until(() => window.__shelf.ids()[0] === "enc-n-many-0");
};

async function drawnRows(t) {
  for (const [{ name, view }, w, h, most] of [
    [VIEWS[0], 1280, 800, 110],
    [VIEWS[0], 2560, 1440, 220],
    [VIEWS[1], 1280, 800, 110],
  ])
    await t.part(`${name} ${w}`, async () => {
      const who = `${name} ${w}`;
      await t.page.setViewportSize({ width: w, height: h });
      await t.view(view);
      t.check(`${who} วางพันรายการแล้วขึ้น`, await fill(t));
      await t.enc(() => window.__shelf.watchFrames());
      await wheel(t, 700, 14);
      await wheel(t, -400, 6);
      const seen = await t.enc(() => window.__shelf.stop());
      t.check(`${who} วาดเฉพาะใกล้จอ ไม่เกิน ${most} จาก ${COUNT}`, seen.การ์ดที่วาด <= most, seen);
      t.check(`${who} เลื่อนเร็วแล้วไม่มีช่องโหว่`, seen.โหว่ < 0.6, seen);
      await t.enc(() => {
        const list = window.__shelf.scroller();
        list.scrollTop = list.scrollHeight;
      });
      t.check(
        `${who} เลื่อนลงสุดเห็นเรื่องสุดท้าย`,
        await t.until((id) => window.__shelf.ids().at(-1) === id, `enc-n-many-${COUNT - 1}`),
        (await t.shown()).at(-1),
      );
      await t.shot(`พันรายการ-${name}-${w}`);
    });
  await t.page.setViewportSize({ width: 1280, height: 800 });
}

async function againstShelf(t) {
  await t.part("เทียบกับชั้นวางเดิม", async () => {
    await fill(t);
    // ชั้นวางเดิมมีหนังพันเรื่อง ปกชุดเดียวกัน
    await t.enc(async () => {
      const lib = await window.__TAURI_INTERNALS__.invoke("get_library"),
        movies = window.__enc.shelfList().map((x, i) => ({
          ...lib.movies[0],
          id: `old-${i}`,
          path: `D:\\หนัง\\${x.title}.mkv`,
          name: x.title,
          hasCover: !!x.cover,
          thumb: x.cover,
          coverAspect: x.coverAspect,
          linked: [],
        }));
      window.__emit("scan-finished", { ...lib, movies });
    });
    const cdp = await t.page.context().newCDPSession(t.page);
    await cdp.send("Performance.enable", { timeDomain: "threadTicks" });
    for (const { name, view, nth } of VIEWS) {
      const measure = async (enter) => {
        await enter();
        await top(t);
        await t.page.waitForTimeout(300);
        return cost(t, cdp);
      };
      const mine = [],
        old = [],
        smooth = () => Math.min(...mine) <= Math.max(LIGHT, Math.min(...old) * SLACK);
      // แกว่งเป็นบางรอบ ของที่หนักจริงหนักทั้งสามรอบ
      do {
        mine.push(
          await measure(async () => {
            await t.go(false);
            await t.view(view);
          }),
        );
        old.push(
          await measure(async () => {
            await t.tap('[data-nav="shelf"]');
            await t.page.locator('.seg[aria-label="มุมมอง"] button:visible').nth(nth).click();
          }),
        );
      } while (!smooth() && mine.length < 3);
      console.log(`   ${name} พันเรื่อง เลื่อนหนึ่งครั้งใช้ ${Math.min(...mine)} ms ชั้นวางเดิม ${Math.min(...old)} ms`);
      t.check(`${name} พันเรื่องเลื่อนลื่น หรือไม่หนักกว่าชั้นวางเดิมที่มีพันเรื่องเท่ากัน`, smooth(), {
        ไฟล์ที่แปลง: mine,
        ชั้นวางเดิม: old,
      });
    }
  });
  await t.part("พันรายการ ค้นกับเปลี่ยนหน้า", async () => {
    await t.go(false);
    await t.view("grid");
    await t.type("0777");
    t.check(
      "ค้นในพันรายการเจอเรื่องเดียว",
      await t.until(() => window.__shelf.ids().join() === "enc-n-many-776"),
      await t.shown(),
    );
    await t.type("");
    await t.go(true);
    const from = Date.now();
    await t.go(false);
    await t.drawn();
    t.check("กลับเข้าหน้าที่มีพันรายการไม่เกินหนึ่งวินาที", Date.now() - from < 1000, `${Date.now() - from} ms`);
  });
}

/** จับเวลา ต้องรันตอนไม่มีฉากอื่น */
export const timedScenes = [{ name: "พันรายการ เทียบ", run: againstShelf, sim: {} }];
export const manyScenes = [{ name: "พันรายการ วาด", run: drawnRows, sim: {} }];
