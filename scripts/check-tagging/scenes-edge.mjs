// ฉากตรวจรายชื่อหนังกับสถานะที่ผิดปกติของหน้าติดแท็ก (BUGS ข้อ 1229 · แผนขั้น 3)
import { mapNow, tagsOf, TG } from "./kit.mjs";
import { page } from "./scenes-map.mjs";

export const edgeScenes = [
  ...[
    ["1280", {}],
    ["2K มืด", { size: [2560, 1440], tone: "night" }],
  ].map(([size, more]) =>
    page(
      `รายชื่อหนัง ${size}`,
      { crowd: 900 },
      async (t) => {
        const drawn = await t.eva(() => document.querySelectorAll("button[data-tg-film]").length);
        t.check("เก้าร้อยเรื่องวาดเฉพาะใกล้จอ", drawn > 5 && drawn < 200, drawn);
        await t.shot(`รายชื่อ-${size}`);
        await t.one(".tg-bar input").fill("DEMO-003");
        t.check(
          "ค้นแล้วเหลือเรื่องเดียว",
          await t.until(() => document.querySelectorAll("button[data-tg-film]").length === 1, null),
        );
        await t.one(".tg-bar input").fill("ไม่มีเรื่องนี้");
        t.check("ค้นไม่เจอบอกว่าไม่มี", await t.until(() => !!document.querySelector("[data-tg-none]"), null));
      },
      more,
    ),
  ),
  page("คลังไม่มีหนังผู้ใหญ่", { bare: true }, async (t) => {
    t.same("บอกให้ไปเพิ่มโฟลเดอร์", await t.count(TG.face("empty")), 1);
    await t.shot("ไม่มีหนัง");
  }),
  page("ทำแผนที่ค่อย ๆ มา", { film: "a1", sheets: 1 }, async (t) => {
    const m = await mapNow(t);
    t.check("แผ่นแรกมาแล้วเห็นภาพ ที่เหลือเป็นโครงจาง", m.waiting >= 0 && !m.blank.length, m.blank);
    const share = () => t.eva(() => Number(document.querySelector("[data-tg-share]")?.dataset.tgShare ?? 100));
    const before = await share();
    await t.eva(() => window.__tag.more(3));
    t.check(
      "แผ่นใหม่มาแล้วตัวเลขเพิ่ม",
      await t.until(([b]) => Number(document.querySelector("[data-tg-share]")?.dataset.tgShare ?? 100) > b, [before]),
      [before, await share()],
    );
    await t.eva(() => window.__tag.more(99));
    t.check("ครบแล้วตัวเลขหายไป", await t.until(() => !document.querySelector("[data-tg-share]"), null, 6000));
  }),
  page("ทำแผนที่ไม่ได้", { film: "a1", mapFail: "ถอดภาพไม่ได้" }, async (t) => {
    t.same("บอกเหตุผลจริง", await t.text(`${TG.face("nomap")} code`), "ถอดภาพไม่ได้");
    await t.shot("ทำแผนที่ไม่ได้");
    await t.eva(() => (window.__tag.S.mapFail = null));
    await t.one("[data-tg-again]").click();
    t.check("ลองใหม่แล้วได้แผนที่", await t.until(() => !!document.querySelector("[data-tg-map] [data-tg-pic]"), null));
  }),
  page("ไฟล์หนังหาย", { film: "a4" }, async (t) => {
    t.same("บอกว่าหาไฟล์ไม่เจอ", await t.count(TG.face("gone")), 1);
    t.same("ไม่สั่งทำแผนที่", (await t.calls("filmtag_map")).length, 0);
    await t.shot("ไฟล์หาย");
  }),
  page("อ่านแท็กไม่ได้ ห้ามแก้", { film: "a2", tagBroken: "ไฟล์เสีย" }, async (t) => {
    t.same("ขึ้นเหตุผล", await t.count("[data-tg-broken]"), 1);
    // ปุ่มบอกว่ากดไม่ได้ ตัวกดของ playwright ไม่ยอมกดให้
    await t.eva((css) => document.querySelector(css).click(), TG.done);
    t.same("กดติดครบแล้วไม่เขียนไฟล์", (await t.calls("filmtag_save")).length, 0);
    await t.shot("อ่านแท็กไม่ได้");
  }),
  page("หน้าอื่นแก้ไปก่อน", { film: "a1" }, async (t) => {
    await t.eva(() => {
      const f = window.__tag.S.films.find((x) => x.id === "a1");
      f.done = false;
      // แก้โดยไม่ประกาศ หน้านี้ยังถือรุ่นเก่า
      const emit = window.__emit;
      window.__emit = () => {};
      window.__tag.put("a1", { cuts: [600] });
      window.__emit = emit;
    });
    await t.one(TG.done).click();
    t.check("บอกว่าถูกแก้จากหน้าอื่น", await t.until(() => /แก้จากหน้าอื่น/.test(document.body.innerText), null));
    const now = await tagsOf(t, "a1");
    t.same("ของหน้าอื่นไม่ถูกทับ", [now.cuts, now.done], [[600], false]);
    t.check("เปิดชุดล่าสุดมาให้", await t.until(() => document.querySelectorAll("[data-tg-head]").length === 2, null));
  }),
  page("คลิปสั้นกับภาพ 4 ต่อ 3", { film: "a6" }, async (t) => {
    await t.page.waitForSelector("[data-tg-pic]");
    await t.drawn();
    const b = await t.box("[data-tg-cell]");
    t.check("ช่องเป็น 4 ต่อ 3 ตามหนัง", Math.abs(b.width / b.height - 4 / 3) < 0.04, b);
    await t.one("[data-tg-other]").click();
    await t.one(TG.film("a5")).click();
    await t.page.waitForSelector(TG.map);
    t.check("เรื่องไม่ถึงนาทีมีสามช่อง", await t.until(() => document.querySelectorAll("[data-tg-cell]").length === 3, null));
  }),
];
