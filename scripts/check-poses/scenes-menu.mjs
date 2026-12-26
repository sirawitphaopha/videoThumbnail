// ฉากตรวจเมนูท่า (BUGS ข้อ 1232 · แผนขั้น 8)
import { HAND, openPoses } from "./sim.mjs";

export const POSE_ICONS = { root: "[data-poses]", need: ".ps-title, .ps-got", skip: "[data-ps-card], .ps-forms" };
const page = (name, run, more = {}) => ({ name, open: openPoses, icons: POSE_ICONS, run, ...more });
const card = (name) => `[data-ps-card="${name}"]`;
const cards = (t) =>
  t.eva(() =>
    [...document.querySelectorAll("[data-ps-card]")].map((e) => ({
      name: e.dataset.psCard,
      none: e.classList.contains("none"),
      face: e.querySelector("[data-ps-face]")?.dataset.psFace,
      count: e.querySelector(".ps-count")?.innerText,
      cut: e.scrollWidth > e.clientWidth + 1,
    })),
  );
/** พิมพ์ทับของเดิม ช่องพิมพ์วางขีดท้ายคำเองตอนได้โฟกัส จึงเลือกทั้งหมดหลังโฟกัสแล้ว */
async function retype(t, css, text) {
  await t.one(css).click();
  await t.drawn();
  await t.page.keyboard.press("Control+A");
  await t.page.keyboard.type(text);
}
const ready = (t) => t.until(() => document.querySelector("[data-poses]")?.dataset.state === "ready", null);

const sizes = [
  ["1280", {}],
  ["2K มืด", { size: [2560, 1440], tone: "night" }],
];
export const menuScenes = [
  ...sizes.map(([size, more]) =>
    page(
      `การ์ดท่า ${size}`,
      async (t) => {
        await ready(t);
        const all = await cards(t);
        t.same("การ์ดครบสิบเจ็ดท่า", all.length, 17);
        t.same("ที่เจอแล้วกี่ท่า", all.filter((c) => !c.none).length, HAND.got);
        t.check("หัวหน้าบอกจำนวนเดียวกัน", (await t.text("[data-ps-got]")).includes(`${HAND.got} จาก 17`));
        for (const [name, times, films] of HAND.rows)
          t.same(`${name} นับตรง`, all.find((c) => c.name === name)?.count, `${times} ครั้ง จาก ${films} เรื่อง`);
        t.same("ท่าที่ยังไม่เจอขึ้นไอคอน", new Set(all.filter((c) => c.none).map((c) => c.face)).size, 1);
        const squeezed = await t.eva(() =>
          [...document.querySelectorAll("[data-ps-card] [data-ps-face]")]
            .map((e) => [e.offsetHeight, e.parentElement.clientHeight, e.offsetWidth])
            .filter(([h, card, w]) => h > card - 60 || Math.abs(h - w / 1.6) > 2),
        );
        t.same("รูปเต็มสัดส่วนทุกใบ เหลือที่ให้ชื่อ", squeezed, []);
        t.check(
          "ไม่มีการ์ดไหนล้น",
          !all.some((c) => c.cut),
          all.filter((c) => c.cut).map((c) => c.name),
        );
        t.check(
          "ท่าที่เจอมีรูปจากวิดีโอ",
          await t.until(() => !!document.querySelector('[data-ps-card="Cowgirl"] [data-ps-face="video"] img'), null),
        );
        // เรื่องเดียวที่มีท่านี้หาไฟล์ไม่เจอ ไม่มีภาพให้ถอด
        t.same("ท่าที่มีแต่ในหนังที่หายไปขึ้นไอคอน", all.find((c) => c.name === "Lotus")?.face, "icon");
        await t.one(card("Cowgirl")).click();
        await t.page.waitForSelector("[data-ps-detail='Cowgirl']");
        await t.drawn();
        await t.shot(`เมนูท่า-${size}`);
      },
      more,
    ),
  ),
  page("แผงของท่า", async (t) => {
    await ready(t);
    // การ์ดแถวกลาง แผงกางแล้วกริดเหลือสามใบต่อแถว การ์ดตกลงไปหลายแถว
    await t.one(card("Lotus")).click();
    await t.page.waitForSelector("[data-ps-detail='Lotus']");
    await t.drawn();
    const at = await t.box(card("Lotus")),
      grid = await t.box("[data-ps-grid]");
    t.check("กดแล้วการ์ดนั้นยังเห็นทั้งใบ", at.y >= grid.y - 1 && at.y + at.height <= grid.y + grid.height + 1, [at, grid]);
    await t.one(card("Cowgirl")).click();
    const side = await t.text("[data-ps-detail]");
    t.check("แบบย่อยนับแยก", /Squatting Cowgirl[\s\S]*?1 ครั้ง/.test(side), side.slice(0, 400));
    t.check("รวมเวลา", side.includes("7 นาที"), side.slice(0, 200));
    t.check("บอกวิธีดูท่า", side.includes("ดูยังไงว่าใช่ท่านี้"));
    t.check("นักแสดงที่เจอบ่อย", (await t.text("[data-ps-who]")).includes("Aoi Sample"));
    t.check("เรื่องหลายคนที่ไม่ได้เลือกชื่อไม่เดาชื่อ", !(await t.text("[data-ps-who]")).includes("Rin Demo"));
    await t.one(card("Full Nelson")).click();
    t.same("ท่าที่ยังไม่เจอ ปุ่มดูฉากกดไม่ได้พร้อมเหตุผล", await t.able("[data-ps-scenes]"), {
      on: false,
      why: "ยังไม่มีฉากของท่านี้ ติดได้ในหน้าติดแท็ก",
    });
    await t.one(card("Lotus")).click();
    t.same("หนังหายแล้วเล่นไม่ได้ บอกเหตุผล", (await t.able("[data-ps-play]")).why, "หาไฟล์หนังของทุกฉากไม่เจอ");
    await t.one(card("Lotus")).click();
    t.same("กดการ์ดเดิมซ้ำแผงหุบ", await t.count("[data-ps-detail]"), 0);
  }),
  page("แก้ชื่อ เพิ่มท่า ใส่ภาพวาด", async (t) => {
    await ready(t);
    await t.one(card("Cowgirl")).click();
    await t.one("[data-ps-rename]").click();
    await t.one("[data-ps-name-input]").fill("คาวเกิร์ล");
    await t.page.keyboard.press("Enter");
    t.check(
      "ชื่อบนการ์ดเปลี่ยน จำนวนไม่เปลี่ยน",
      await t.until(() => {
        const s = document.querySelector('[data-ps-card="Cowgirl"]').innerText;
        return s.includes("คาวเกิร์ล") && s.includes("3 ครั้ง");
      }, null),
    );
    await t.one("[data-ps-add]").click();
    t.check("ยังไม่พิมพ์ชื่อ ปุ่มเพิ่มกดไม่ได้", !(await t.able("[data-ps-add-ok]")).on);
    await t.one("[data-ps-add-name]").fill("lotus");
    await t.one("[data-ps-add-ok]").click();
    t.check(
      "ชื่อซ้ำบอกเหตุผล",
      await t.until(() => !!document.querySelector(".ps-why")?.innerText.includes("อยู่แล้ว"), null),
    );
    await t.shot("เพิ่มท่าชื่อซ้ำ");
    await retype(t, "[data-ps-add-name]", "Wheelbarrow");
    await t.one("[data-ps-add-ok]").click();
    t.check(
      "เพิ่มแล้วเปิดแผงของท่านั้น",
      await t.until(() => !!document.querySelector("[data-ps-detail='Wheelbarrow']"), null),
    );
    t.same("การ์ดเพิ่มเป็นสิบแปด", (await cards(t)).length, 18);
    t.check("ตัวหารยังเป็นสิบเจ็ด", (await t.text("[data-ps-got]")).includes("จาก 17"));
    await t.eva(() => (window.__pickImage = "D:\\ภาพ\\ล้อเข็น.png"));
    await t.one("[data-ps-art]").click();
    await t.page.locator(".ps-bar .seg button", { hasText: "ภาพวาด" }).click();
    t.check(
      "เลือกภาพวาดแล้วขึ้นภาพที่ใส่",
      await t.until(() => !!document.querySelector('[data-ps-card="Wheelbarrow"] [data-ps-face="drawing"] img'), null),
    );
    t.same("ท่าที่ยังไม่มีภาพวาดขึ้นไอคอน", (await cards(t)).find((c) => c.name === "Cowgirl")?.face, "icon");
    await t.shot("ภาพวาด");
    await t.one("[data-ps-remove]").click();
    t.check("เอาท่าที่เพิ่มเองออกได้", await t.until(() => !document.querySelector('[data-ps-card="Wheelbarrow"]'), null));
  }),
  page(
    "สมุดท่าอ่านไม่ได้",
    async (t) => {
      await ready(t);
      const why = await t.eva(() => document.querySelector("[data-ps-bookfail]")?.innerText ?? "");
      const told = why.includes("ไม่ได้") && why.includes("ไฟล์เสีย");
      t.check("บอกว่าชื่อที่ตั้งเองอ่านไม่ได้ พร้อมเหตุผล", told, why);
      if (!told) return;
      t.same("ท่าที่มากับโปรแกรมยังครบ", (await cards(t)).length, 17);
      await t.shot("สมุดท่าอ่านไม่ได้");
      await t.eva(() => (window.__poseFail = null));
      await t.one("[data-ps-bookfail] button").click();
      t.check("อ่านใหม่ได้แล้วข้อความหาย", await t.until(() => !document.querySelector("[data-ps-bookfail]"), null));
    },
    { sim: { bookFail: "ไฟล์เสีย poses.json" } },
  ),
  page(
    "เล่นทุกฉากต่อกัน",
    async (t) => {
      await ready(t);
      await t.one(card("Cowgirl")).click();
      await t.one("[data-ps-play]").click();
      t.check("ไปหน้าฉากแล้วเล่นฉากแรก", await t.until(() => !!document.querySelector("[data-sf-player]"), null, 6000));
      t.check("นับทุกช่วงของท่านี้", (await t.text("[data-sf-player]")).includes(`จาก ${HAND.scenes.Cowgirl}`));
      t.same("ช่วงจากหน้าติดแท็กเก็บเป็นรายการไม่ได้ ไม่มีปุ่มเก็บ", await t.count("[data-sf-save]"), 0);
      await t.shot("เล่นต่อกัน");
    },
    { icons: undefined },
  ),
];
