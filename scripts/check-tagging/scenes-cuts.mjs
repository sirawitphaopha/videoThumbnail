// ฉากตรวจเส้นแบ่งซีน ที่โปรแกรมแบ่งให้และที่ผู้ใช้แก้ (BUGS ข้อ 1231 · แผนขั้น 5)
import { mapNow, playAt, spotAt, tagsOf, TG } from "./kit.mjs";
import { page } from "./scenes-map.mjs";
import { FILMS } from "./sim.mjs";

const MADE = [
    { at: 1800, sure: true },
    { at: 3010, sure: false },
    { at: 5000, sure: true },
  ],
  films = FILMS.map((f) => (f.id === "a1" ? { ...f, made: MADE } : f));
const cuts = async (t) => {
  await t.until(() => !document.querySelector('[data-tg-saved="busy"]'));
  return (await tagsOf(t, "a1")).cuts;
};
/** แผนที่จบแล้วจึงมีเส้นแบ่ง */
const split = (t) => t.until(() => document.querySelectorAll("[data-tg-head]").length > 1, null, 6000);
/** แถวไกลจอเป็นกล่องเปล่า เลื่อนแผนที่จนป้ายขึ้น */
const showMaybe = (t) =>
  t.eva(async () => {
    const map = document.querySelector("[data-tg-map]");
    for (let y = 0; y < map.scrollHeight && !document.querySelector("[data-tg-maybe]"); y += 200) {
      map.scrollTop = y;
      await new Promise((go) => setTimeout(go, 60));
    }
    document.querySelector("[data-tg-maybe]")?.scrollIntoView({ block: "center" });
  });
const heads = async (t) => new Set((await mapNow(t)).heads.map((h) => h.n)).size;

export const cutScenes = [
  ...[
    ["1280", {}],
    ["2K มืด", { size: [2560, 1440], tone: "night" }],
  ].map(([size, more]) =>
    page(
      `โปรแกรมแบ่งซีนให้ ${size}`,
      { film: "a1", films },
      async (t) => {
        await split(t);
        t.same("เส้นที่แน่แบ่งเป็นสามซีน", await heads(t), 3);
        t.same("ยังไม่เขียนลงแท็กของผู้ใช้", await cuts(t), null);
        t.same("บอกว่าโปรแกรมแบ่งให้", await t.count(".tg-head .auto"), 1);
        const maybe = t.page.locator("[data-tg-maybe]");
        await showMaybe(t);
        t.same("จุดที่ไม่แน่เป็นป้ายให้กด", await maybe.count(), 1);
        await t.shot(`แบ่งซีน-${size}`);
        await maybe.click();
        t.same("กดแล้วเก็บทั้งชุดเป็นของผู้ใช้", await cuts(t), [1800, 3010, 5000]);
        t.same("แผนที่เป็นสี่ซีน", await heads(t), 4);
        t.same("กดป้ายแล้วไม่เปิดจอเล่น", await t.count(TG.dock), 0);
        await t.eva(() => (document.querySelector("[data-tg-map]").scrollTop = 0));
        await t.page.locator('[data-tg-join="2"]').click();
        t.same("รวมกับซีนก่อน เอาเส้นแรกออก", await cuts(t), [3010, 5000]);
        t.same("เส้นที่เอาออกไม่กลับมาเป็นป้าย", await maybe.count(), 0);
        await t.one(TG.step("undo")).click();
        await t.one(TG.step("undo")).click();
        t.same("เลิกทำจนกลับไปเป็นที่โปรแกรมแบ่งให้", await cuts(t), null);
      },
      more,
    ),
  ),
  page("ลากเส้นแบ่งบนเส้นเวลา", { film: "a1", films }, async (t) => {
    await split(t);
    await t.eva(() => document.querySelector('[data-tg-head="2"]').scrollIntoView({ block: "center" }));
    await t.drawn();
    await playAt(t, 1800);
    await t.page.locator("[data-tg-dock] button", { hasText: "หนึ่งนาที" }).first().click();
    await t.drawn();
    t.same("ภาพอยู่ตรงเส้น ปุ่มเป็นเอาเส้นออก", await t.count('[data-tg-cutbtn="drop"]'), 1);
    const top = (await t.box(TG.lanes)).y + 4,
      a = await spotAt(t, 1800 * 24),
      b = await spotAt(t, 1812 * 24);
    await t.page.mouse.move(a.x, top);
    await t.page.mouse.down();
    await t.page.mouse.move(b.x, top, { steps: 5 });
    await t.shot("ลากเส้นแบ่ง");
    await t.page.mouse.up();
    const [first, last] = await cuts(t);
    t.check(
      "เส้นไปอยู่ตรงที่ลาก ตรงเฟรม",
      Math.abs(first - 1812) < 1.3 && Math.abs(first * 24 - Math.round(first * 24)) < 0.01,
      first,
    );
    t.same("เส้นอื่นอยู่ที่เดิม", last, 5000);
    t.check("ลากเส้นแล้วหนังไม่กระโดด", Math.abs((await t.eva(() => window.__tag.player.t)) - 1800) < 0.1);
    await t.one('[data-tg-cutbtn="add"]').click();
    t.same("แบ่งตรงภาพที่เห็น", (await cuts(t)).length, 3);
  }),
];
