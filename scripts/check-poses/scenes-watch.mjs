// ฉากตรวจท่าในหน้าดูหนัง หน้าตั้งค่า และคลังใหญ่ (แยกจาก scenes-else.mjs BUGS ข้อ 1232)
import { HAND, openPoses, PIN } from "./sim.mjs";

const page = (name, to, run, more = {}) => ({ name, open: openPoses, run, ...more, sim: { to, ...more.sim } });

export const watchScenes = [
  page("แถวท่าในหน้าดูหนัง", "tagging", async (t) => {
    await t.one('[data-tg-film="a2"]').click();
    await t.page.waitForSelector("[data-tg-map] [data-tg-cell]");
    await t.one("[data-tg-cell]").click();
    await t.page.waitForSelector("[data-tg-dock]");
    const path = await t.eva(() => window.__watch().movie);
    await t.one('[data-nav="watch"]').click();
    // เรื่องของหน้าติดแท็กไม่ตามมาหน้าดูหนัง (BUGS ข้อ 1474) เปิดเองเหมือนกดจากชั้น
    t.check("หน้าดูหนังไม่เปิดเรื่องของหน้าติดแท็ก", await t.until((p) => window.__watch().movie !== p, path));
    await t.eva((p) => window.__watchOpen(p, "a2", 0), path);
    await t.page.waitForSelector("[data-ws-poses]", { state: "visible" });
    const lane = await t.eva(() => ({
      poses: [...document.querySelectorAll("[data-ws-pose-bar]")].map((e) => e.dataset.wsPoseBar),
      pins: document.querySelectorAll("[data-ws-pin]").length,
      over: (() => {
        const l = document.querySelector("[data-ws-poses]").getBoundingClientRect(),
          s = document.querySelector(".wsc-lanes")?.getBoundingClientRect();
        return s ? l.bottom - s.top : 0;
      })(),
    }));
    t.same("ช่องของทุกท่ากับหมุด", [lane.poses, lane.pins], [["Missionary", "Doggy Style"], 1]);
    t.check("ไม่ทับแถบฉาก", lane.over <= 0.5, lane.over);
    await t.one('[data-ws-pose-bar="Doggy Style"]').hover();
    t.check("ชี้แล้วบอกชื่อกับเวลา", (await t.text("[data-ws-tip]")).includes("Doggy Style"));
    await t.shot("แถวท่าหน้าดูหนัง");
    await t.one('[data-ws-pose-bar="Doggy Style"]').click();
    t.check("กดแล้วไปต้นช่วง", await t.until(() => Math.abs(window.__tag.player.t - 600) < 0.5, null));
    await t.one("[data-ws-pin]").click();
    t.check("กดหมุดแล้วไปก่อน 30 วินาที", await t.until((at) => Math.abs(window.__tag.player.t - at) < 0.5, PIN.at - 30));
  }),
  page("ตั้งรูปของท่าในหน้าตั้งค่า", "settings", async (t) => {
    await t.page.locator('[data-setnav="adult"]').click();
    const row = t.page.locator("[data-set-poseart]");
    await row.scrollIntoViewIfNeeded();
    await t.shot("ตั้งค่า-รูปของท่า");
    await row.locator("button", { hasText: "ภาพวาด" }).click();
    await t.one('[data-nav="poses"]').click();
    t.check(
      "เมนูท่าใช้ภาพวาดตามที่ตั้ง",
      await t.until(() => {
        const faces = [...document.querySelectorAll("[data-ps-face]")];
        return faces.length > 0 && faces.every((e) => e.dataset.psFace === "icon");
      }),
    );
  }),
  page("ตั้งช่องละกี่วินาทีในหน้าตั้งค่า", "settings", async (t) => {
    await t.page.locator('[data-setnav="adult"]').click();
    const row = t.page.locator("[data-set-tagcell]");
    await row.scrollIntoViewIfNeeded();
    await row.locator("button", { hasText: "10 วินาที" }).click();
    await t.shot("ตั้งค่า-ช่องละกี่วินาที");
    await t.one('[data-nav="tagging"]').click();
    await t.one('[data-tg-film="a2"]').click();
    await t.page.waitForSelector("[data-tg-map] [data-tg-cell]");
    t.same("เปิดเรื่องแล้วเริ่มที่ค่าที่ตั้ง", await t.eva(() => document.querySelector("[data-tg-map]").dataset.sec), "10");
  }),
  page(
    "สองหมื่นช่วงคลังภาพยังเร็ว",
    "poses",
    async (t) => {
      await t.until(() => document.querySelector("[data-poses]")?.dataset.state === "ready", null, 15_000);
      const from = Date.now();
      await t.one('[data-nav="galleryadult"]').click();
      await t.one('[data-gal-item=""]').click();
      await t.until(
        (n) => document.querySelectorAll('[data-gal-item][data-kind="scene"]').length === n,
        HAND.plain,
        15_000,
      );
      const ms = Date.now() - from;
      t.check(`เปิดคลังภาพใน ${ms} มิลลิวินาที`, ms < 2000, ms);
    },
    { alone: true, sim: { crowd: 800, crowdSpans: 25 } },
  ),
];
