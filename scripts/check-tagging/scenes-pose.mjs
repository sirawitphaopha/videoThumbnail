// ฉากตรวจลากช่วง ติดท่า การกระทำ ฉากเสร็จ และทำ GIF จากช่วง (BUGS ข้อ 1230 · แผนขั้น 4) · เวลาเป็นวินาที หนังจำลอง 24 เฟรมต่อวินาที
import { chosen, dragCells, dragStrip, playAt, player, spansIn, spotAt, tagsOf, TG } from "./kit.mjs";
import { page } from "./scenes-map.mjs";
import { labels } from "./sim.mjs";

const F = 24,
  /** จุดบนจอหนึ่งจุดกินหลายเฟรม ลากด้วยเมาส์จึงคลาดได้เท่านี้ */
  close = (a, b, by = 30) => Math.abs(a - b) <= by;
const press = (t, css) => t.one(css).click();
/** เส้นเวลาเห็นหนึ่งนาทีรอบหัวเล่น */
async function minute(t, at) {
  await playAt(t, at);
  await t.page.locator("[data-tg-dock] button", { hasText: "หนึ่งนาที" }).first().click();
  await t.drawn();
}
const pins = async (t, id) => {
  await t.until(() => !document.querySelector('[data-tg-saved="busy"]'));
  return (await tagsOf(t, id)).pins;
};
const TWO = {
  a1: labels([
    ["Missionary", 590, 600],
    ["Cowgirl", 600, 612],
  ]),
};

export const poseScenes = [
  page("ลากแล้วติดท่า", { film: "a1" }, async (t) => {
    await minute(t, 600);
    await dragStrip(t, 590 * F, 605 * F, { alt: true });
    const { id, r } = await chosen(t);
    t.check("ลากแล้วได้ช่วงใหม่ตรงที่ลาก", id === "new" && close(r[0], 590 * F) && close(r[1], 605 * F), { id, r });
    await press(t, TG.pose("Cowgirl"));
    t.same("ติดแล้วลงไฟล์", await spansIn(t, "a1"), [`Cowgirl ${r[0]}-${r[1]}`]);
    await press(t, TG.form("Squatting Cowgirl"));
    await press(t, TG.kind("Anal"));
    t.same("แบบย่อยกับชนิดต่อท้าย", await spansIn(t, "a1"), [`Cowgirl/Squatting Cowgirl/Anal ${r[0]}-${r[1]}`]);
    await press(t, TG.do("like"));
    await spansIn(t, "a1");
    t.same("หัวใจอยู่กับช่วง", (await tagsOf(t, "a1")).spans[0].liked, true);
    t.same("เรื่องที่เล่นคนเดียวใส่ชื่อให้เอง", (await tagsOf(t, "a1")).spans[0].cast, ["Aoi Sample"]);
    await t.shot("ติดท่า-1280");
    await press(t, TG.do("drop"));
    t.same("ลบแล้วหายจากไฟล์", await spansIn(t, "a1"), []);
    await press(t, TG.step("undo"));
    t.same("เลิกทำครั้งเดียวคืนครบ", (await spansIn(t, "a1")).length, 1);
    // เปิดโปรแกรมใหม่ หน้าติดแท็กกลับไปเริ่มที่รายชื่อหนัง
    await t.page.reload();
    t.same("เปิดโปรแกรมใหม่แล้วยังอยู่", (await tagsOf(t, "a1")).spans.length, 1);
    await t.one('[data-nav="tagging"]').click();
    await t.page.waitForSelector("[data-tagpage]", { state: "visible" });
  }),
  page("ท่าใหม่ทับกลางท่าเดิม", { film: "a1", marks: { a1: labels([["Missionary", 580, 620]]) } }, async (t) => {
    await minute(t, 600);
    await dragStrip(t, 595 * F, 605 * F, { alt: true });
    const { r } = await chosen(t);
    await press(t, TG.pose("Lotus"));
    t.same("ของเดิมแบ่งเป็นสองข้าง ไม่มีเฟรมซ้อน", await spansIn(t, "a1"), [
      `Missionary ${580 * F}-${r[0] - 1}`,
      `Lotus ${r[0]}-${r[1]}`,
      `Missionary ${r[1] + 1}-${620 * F - 1}`,
    ]);
    await press(t, TG.step("undo"));
    t.same("เลิกทำครั้งเดียวกลับเป็นช่วงเดิม", await spansIn(t, "a1"), [`Missionary ${580 * F}-${620 * F - 1}`]);
  }),
  page("ลากรอยต่อขยับทั้งคู่", { film: "a1", marks: TWO }, async (t) => {
    await minute(t, 600);
    const a = await spotAt(t, 600 * F, "lane"),
      b = await spotAt(t, 604 * F, "lane");
    await t.page.keyboard.down("Alt");
    await t.page.mouse.move(a.x, a.y);
    await t.page.mouse.down();
    await t.page.mouse.move(b.x, b.y, { steps: 5 });
    await t.page.mouse.up();
    await t.page.keyboard.up("Alt");
    const got = (await spansIn(t, "a1")).map((s) =>
      s
        .match(/(\d+)-(\d+)$/)
        .slice(1)
        .map(Number),
    );
    t.check("รอยต่อย้ายไปที่ลาก", close(got[1][0], 604 * F), got);
    t.same("สองท่ายังชิดกันพอดี", got[0][1] + 1, got[1][0]);
    t.same("ปลายอีกข้างไม่ขยับ", [got[0][0], got[1][1]], [590 * F, 612 * F - 1]);
  }),
  page("การกระทำซ้อนท่าได้", { film: "a1", marks: TWO }, async (t) => {
    await minute(t, 600);
    await press(t, TG.span("s0"));
    await press(t, TG.acts);
    await press(t, TG.act("Kiss"));
    t.same("ท่าอยู่ครบ มีการกระทำเพิ่ม", (await spansIn(t, "a1")).sort(), [
      `Cowgirl ${600 * F}-${612 * F - 1}`,
      `Kiss ${590 * F}-${600 * F - 1}`,
      `Missionary ${590 * F}-${600 * F - 1}`,
    ]);
    const near = await t.eva(() => {
      const edge = document.querySelector(".tg-swap").getBoundingClientRect().right;
      return [...document.querySelectorAll("[data-tg-act]")]
        .filter((e) => edge - e.getBoundingClientRect().right < 10)
        .map((e) => e.dataset.tgAct);
    });
    t.same("แถบเลื่อนไม่ทับปุ่มการกระทำ", near, []);
    await t.shot("การกระทำ-1280");
  }),
  page("ปุ่มเริ่มกับจบ และลากบนแผนที่", { film: "a1" }, async (t) => {
    await minute(t, 600);
    await press(t, TG.mark("in"));
    await t.eva(() => window.__tag.jumpTo(608));
    await t.until(() => Math.abs(window.__tag.player.t - 608) < 0.1);
    await t.page.waitForTimeout(250);
    await press(t, TG.mark("out"));
    const { r } = await chosen(t);
    t.check("เริ่มกับจบตรงภาพที่เห็น", close(r[0], 600 * F, 2) && close(r[1], 608 * F, 3), r);
    await press(t, TG.pose("Spooning"));
    await dragCells(t, 640, 680);
    const map = await chosen(t);
    t.check("ลากคลุมช่องได้ช่วงเต็มช่อง", close(map.r[0], 640 * F, 3) && close(map.r[1], 700 * F, 3), map.r);
    await press(t, TG.pose("Lotus"));
    t.same("ติดทั้งสองทางลงไฟล์ครบ", (await spansIn(t, "a1")).length, 2);
  }),
  page("แท็กอ่านไม่ได้ ติดท่าไม่ได้", { film: "a1", tagBroken: "ไฟล์เสีย" }, async (t) => {
    await minute(t, 600);
    for (const css of [TG.pose("Cowgirl"), TG.mark("in"), "[data-tg-finish]"]) {
      const { on, why } = await t.able(css);
      t.check(`${css} กดไม่ได้และบอกเหตุผล`, !on && why.length > 5, why);
    }
  }),
  page(
    "ทำ GIF จากช่วง",
    { film: "a1", marks: TWO },
    async (t) => {
      await minute(t, 600);
      await press(t, TG.span("s1"));
      await t.page.keyboard.press("Space");
      t.check("หนังเล่นอยู่", await t.until(() => !window.__tag.player.paused));
      await press(t, TG.do("gif"));
      t.check("หน้าต่างทำภาพเคลื่อนไหวขึ้น", await t.until(() => !!document.querySelector("[role=dialog]"), null, 6000));
      t.same("หนังหยุดก่อน", (await player(t)).paused, true);
      await t.shot("ทำ-GIF");
    },
    { icons: undefined },
  ),
  ...[
    ["1280", {}],
    ["2K มืด", { size: [2560, 1440], tone: "night" }],
  ].map(([size, more]) =>
    page(
      `หมุดฉากเสร็จ ${size}`,
      { film: "a1" },
      async (t) => {
        await minute(t, 1200);
        await press(t, '[data-tg-finish="add"]');
        t.same("ผู้ชายห้าแบบ ผู้หญิง และกลืนน้ำ", await t.count("[data-tg-pinhow]"), 7);
        await t.shot(`เมนูเสร็จ-${size}`);
        await press(t, '[data-tg-pinhow="face"]');
        const [pin] = await pins(t, "a1");
        t.same("ได้หมุดเดียวตรงภาพที่เห็น", [pin?.who, pin?.how, pin?.frame, pin?.end], ["male", "face", 1200 * F, null]);
        await press(t, "[data-tg-pinat]");
        await t.page.waitForSelector("[data-tg-pincard]");
        const out = await t.eva(() => {
          const r = document.querySelector("[data-sp-menu]").getBoundingClientRect();
          return r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight;
        });
        t.check("การ์ดของหมุดอยู่ในจอทั้งใบ", !out);
        await t.shot(`การ์ดหมุด-${size}`);
        await press(t, '[data-tg-pindo="play"]');
        t.check(
          "ดูแล้วเริ่มก่อนหมุดหนึ่งนาที",
          await t.until(() => {
            const p = window.__tag.player;
            return !p.paused && p.t >= 1139.9 && p.t < 1143;
          }),
        );
        t.same("ระหว่างดู ปุ่มเสร็จเป็นปุ่มจบตรงนี้", await t.count('[data-tg-finish="end"]'), 1);
        await t.eva(() => window.__tag.jumpTo(1209));
        await t.page.waitForTimeout(300);
        await press(t, '[data-tg-finish="end"]');
        const [ended] = await pins(t, "a1");
        t.check("จุดจบเป็นภาพที่กดหยุด", close(ended.end, 1209.4, 0.8), ended.end);
        t.same("หนังหยุด", (await player(t)).paused, true);
        // หนังเดินไปแล้ว หมุดอาจพ้นช่วงที่เห็น ดูทั้งเรื่องก่อน
        await t.page.locator("[data-tg-dock] button", { hasText: "ทั้งเรื่อง" }).first().click();
        await t.drawn();
        await press(t, "[data-tg-pinat]");
        await press(t, '[data-tg-pindo="like"]');
        t.same("หัวใจของหมุด", (await pins(t, "a1"))[0].liked, true);
        await press(t, '[data-tg-pindo="unend"]');
        t.same("เอาจุดจบออกได้", (await pins(t, "a1"))[0].end, null);
        await press(t, '[data-tg-pindo="drop"]');
        t.same("ลบหมุดแล้วหาย", await pins(t, "a1"), []);
        await press(t, TG.step("undo"));
        t.same("เลิกทำแล้วหมุดกลับมา", (await pins(t, "a1")).length, 1);
      },
      more,
    ),
  ),
];
