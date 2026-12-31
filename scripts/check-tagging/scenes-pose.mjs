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
  page("ปุ่มการกระทำอยู่ที่เดิมตอนกางและยุบ", { film: "a1", marks: TWO }, async (t) => {
    await minute(t, 600);
    for (const [width, height] of [
      [1920, 1080],
      [2560, 1392],
    ]) {
      await t.page.setViewportSize({ width, height });
      await t.drawn();
      const seen = [];
      for (let i = 0; i < 2; i++) {
        await t.page.waitForTimeout(200);
        seen.push(
          await t.eva((sel) => {
            const at = (e) => e.getBoundingClientRect(),
              b = document.querySelector(sel),
              r = at(b);
            return {
              open: b.dataset.tgActsOpen,
              x: Math.round(r.right),
              y: Math.round(r.top),
              wide: !!b.closest(".wide"),
              hit: [...document.querySelectorAll("[data-tg-pose], .tg-panel h3")].filter((e) => {
                const q = at(e);
                return q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top && !e.matches("h3");
              }).length,
            };
          }, TG.acts),
        );
        await press(t, TG.acts);
      }
      const [one, two] = seen;
      t.check(`${width} แผงกว้างสามคอลัมน์ กางกับยุบสลับกันจริง`, one.wide && one.open !== two.open, seen);
      t.check(`${width} ปุ่มไม่ขยับ`, Math.abs(one.x - two.x) <= 1 && Math.abs(one.y - two.y) <= 1, seen);
      t.same(`${width} ไม่ทับปุ่มท่า`, [one.hit, two.hit], [0, 0]);
      await t.shot(`ปุ่มการกระทำ-${width}`);
    }
  }),
  page("เขียนวิธีเลื่อนแถบเวลาไว้บนจอ", { film: "a1" }, async (t) => {
    await minute(t, 600);
    for (const [width, height, words] of [
      [1280, 800, null],
      [1600, 900, /^คลิกขวาค้างแล้วลากเพื่อเลื่อน$/],
      [2560, 1392, /หมุนล้อเพื่อซูม.*คลิกขวาค้างแล้วลากเพื่อเลื่อน/],
    ]) {
      await t.page.setViewportSize({ width, height });
      await t.drawn();
      const row = await t.eva(() => {
        const hint = document.querySelector("[data-tg-dock] [data-sp-wheel]"),
          bar = hint.closest(".sp-zoom");
        return {
          text: hint.offsetWidth ? hint.innerText.replace(/\s+/g, " ").trim() : "",
          over: bar.scrollWidth - bar.clientWidth,
        };
      });
      t.check(`${width} ข้อความพอดีที่`, (words ? words.test(row.text) : !row.text) && row.over <= 0, row);
    }
    const seen = () => t.eva(() => Number(document.querySelector("[data-tg-dock] [data-sp-strip]").dataset.from)),
      span = await t.eva(() => {
        const { from, to } = document.querySelector("[data-tg-dock] [data-sp-strip]").dataset;
        return to - from;
      }),
      b = await t.box("[data-tg-dock] [data-sp-strip]"),
      y = b.y + b.height / 2,
      was = await seen(),
      head = await t.eva(() => window.__tag.player.t);
    await t.page.mouse.move(b.x + b.width * 0.75, y);
    await t.page.mouse.down({ button: "right" });
    await t.page.mouse.move(b.x + b.width * 0.25, y, { steps: 6 });
    await t.page.mouse.up({ button: "right" });
    await t.drawn();
    const now = await seen();
    t.check("คลิกขวาลากครึ่งจอ เลื่อนไปครึ่งจอพอดี", Math.abs(now - was - span / 2) < span * 0.02, [was, now, span]);
    await t.page.mouse.move(b.x + b.width * 0.6, y, { steps: 3 });
    t.same("ปล่อยแล้วไม่เลื่อนตามเมาส์", await seen(), now);
    t.same(
      "หนังไม่กระโดด ไม่ได้ช่วงใหม่",
      [await t.eva(() => window.__tag.player.t), await t.count("[data-tg-dock] .sp-range")],
      [head, 0],
    );
  }),
  page("เลื่อนแถบเวลาค้างอยู่ก็มีภาพทุกช่อง", { film: "a1" }, async (t) => {
    await minute(t, 600);
    const b = await t.box("[data-tg-dock] [data-sp-strip]");
    await t.page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await t.page.keyboard.down("Shift");
    const bare = [];
    for (let i = 0; i < 14; i++) {
      await t.page.mouse.wheel(0, 400);
      await t.page.waitForTimeout(35);
      bare.push(
        await t.eva(
          () =>
            [...document.querySelectorAll("[data-tg-dock] .sp-cell")].filter(
              (c) => !c.querySelector("[data-sp-under], img:not(.wait)"),
            ).length,
        ),
      );
    }
    await t.page.keyboard.up("Shift");
    t.check(
      "ไม่มีช่องว่างระหว่างเลื่อน",
      bare.every((n) => n === 0),
      bare,
    );
    const sharp = () =>
      t.until(
        () =>
          [...document.querySelectorAll("[data-tg-dock] .sp-cell")].every((c) =>
            c.querySelector("[data-sp-cell]:not(.wait)"),
          ),
        null,
        8000,
      );
    t.check("หยุดแล้วภาพคมมาครบ", await sharp());
    await t.shot("แถบเวลาหลังเลื่อน");
  }),
  page("เลื่อนพ้นช่วงที่เลือกแล้วภาพไม่ซีด", { film: "a1", marks: TWO }, async (t) => {
    await minute(t, 600);
    await press(t, TG.span("s0"));
    const dim = () => t.count("[data-tg-dock] .sp-dim");
    t.check("เห็นช่วงอยู่ นอกช่วงจาง", (await dim()) === 2, await dim());
    const b = await t.box("[data-tg-dock] [data-sp-strip]"),
      y = b.y + b.height / 2;
    for (let i = 0; i < 3; i++) {
      await t.page.mouse.move(b.x + b.width * 0.95, y);
      await t.page.mouse.down({ button: "right" });
      await t.page.mouse.move(b.x + b.width * 0.05, y, { steps: 4 });
      await t.page.mouse.up({ button: "right" });
    }
    await t.drawn();
    t.same("พ้นจอแล้วไม่จาง", await dim(), 0);
  }),
  page("เลือกช่วงแล้วปุ่มไม่ขยับ", { film: "a1", marks: TWO }, async (t) => {
    await minute(t, 600);
    for (const [width, height] of [
      [1920, 1080],
      [2560, 1392],
    ]) {
      await t.page.setViewportSize({ width, height });
      await t.drawn();
      const top = async () => (await t.box('[data-tg-do="like"]')).y,
        empty = await top(),
        b = await t.box("[data-tg-dock] [data-sp-strip]"),
        y = b.y + b.height / 2;
      await t.page.mouse.move(b.x + b.width * 0.05, y);
      await t.page.mouse.down();
      await t.page.mouse.move(b.x + b.width * 0.15, y, { steps: 5 });
      await t.page.mouse.up();
      await t.page.waitForSelector("[data-tg-freshx]");
      const held = await top();
      t.check(`${width} ปุ่มอยู่ที่เดิม`, Math.abs(held - empty) < 0.5, [empty, held]);
      await press(t, "[data-tg-freshx]");
    }
  }),
  page("สร้างสามช่วงแล้วค้างไว้ครบ", { film: "a1", marks: TWO }, async (t) => {
    await minute(t, 600);
    const b = await t.box("[data-tg-dock] [data-sp-strip]"),
      y = b.y + b.height / 2,
      drag = async (from, to, n) => {
        await t.page.mouse.move(b.x + b.width * from, y);
        await t.page.mouse.down();
        await t.page.mouse.move(b.x + b.width * to, y, { steps: 5 });
        await t.page.mouse.up();
        await t.page.waitForFunction((k) => document.querySelectorAll("[data-tg-freshx]").length === k, n);
      },
      now = () => t.page.$$eval("[data-tg-fresh]", (l) => l.map((x) => x.dataset.tgFresh).join(" "));
    await drag(0.05, 0.15, 1);
    await drag(0.72, 0.8, 2);
    await drag(0.85, 0.95, 3);
    t.same("ลากสามครั้ง อยู่ครบสามช่วง เลือกช่วงล่าสุด", await now(), "off off on");
    await t.shot("สามช่วงค้างไว้");
    await t.page.click("[data-tg-fresh] >> nth=0");
    t.same("กดช่วงแรกแล้วเลือกช่วงแรก", await now(), "on off off");
    const had = (await spansIn(t, "a1")).length;
    await press(t, '[data-tg-pose="Lotus"]');
    await t.page.waitForFunction(() => document.querySelectorAll("[data-tg-fresh]").length === 2);
    t.same("ใส่ท่าแล้วช่วงนั้นติดไว้ อีกสองช่วงยังอยู่", [(await spansIn(t, "a1")).length - had, await now()], [1, "off off"]);
    await t.page.click("[data-tg-freshx] >> nth=0");
    t.same("กากบาทเอาออกเฉพาะช่วงนั้น", await now(), "off");
  }),
  page("กากบาทบนช่วงใหม่", { film: "a1", marks: TWO }, async (t) => {
    await minute(t, 600);
    const b = await t.box("[data-tg-dock] [data-sp-strip]"),
      y = b.y + b.height / 2,
      drag = async (from, to) => {
        await t.page.mouse.move(b.x + b.width * from, y);
        await t.page.mouse.down();
        await t.page.mouse.move(b.x + b.width * to, y, { steps: 5 });
        await t.page.mouse.up();
        await t.page.waitForSelector("[data-tg-freshx]");
      };
    await drag(0.72, 0.9);
    const before = await spansIn(t, "a1"),
      [span, x] = [await t.box("[data-tg-fresh]"), await t.box("[data-tg-freshx]")];
    t.check("อยู่ในช่วงชิดขวา", x.x >= span.x && Math.abs(x.x + x.width - span.x - span.width) < 1.5, [span, x]);
    await t.shot("กากบาทบนช่วงใหม่");
    await press(t, "[data-tg-freshx]");
    t.same("กดแล้วช่วงหาย แท็กเดิมอยู่ครบ", [await t.count("[data-tg-fresh]"), await spansIn(t, "a1")], [0, before]);
    await drag(0.8, 0.807);
    const [thin, out] = [await t.box("[data-tg-fresh]"), await t.box("[data-tg-freshx]")];
    t.check("ช่วงแคบ ปุ่มอยู่ข้าง ๆ กดได้", out.x >= thin.x + thin.width - 1, [thin, out]);
    await press(t, "[data-tg-freshx]");
    t.same("ลบช่วงแคบได้", await t.count("[data-tg-fresh]"), 0);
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
          "ดูแล้วเริ่มก่อนหมุด 30 วินาที",
          await t.until(() => {
            const p = window.__tag.player;
            return !p.paused && p.t >= 1169.9 && p.t < 1173;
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
