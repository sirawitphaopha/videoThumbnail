// part-2 · ส่วนหนึ่งของ check-framegrab-names.mjs บรรทัด 296 ถึง 382 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// มี ③ ที่ว่างไม่พอ แตกเฟรมไม่ได้ ย้ายโฟลเดอร์แคช
// ไฟล์หลักนำเข้าส่วนต่าง ๆ ตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { check, clickText, nav, page, section, shot, sleep } from "./part-1.mjs";

// ---------------------------------------------------------------- ③ ที่ว่างไม่พอ แตกเฟรมไม่ได้ ย้ายโฟลเดอร์แคช
await section(async () => {
  const p = await page();
  await p.evaluate(() => {
    window.__grabFree = 1e9;
  });
  const m = await p.evaluate(() => document.querySelector("[data-mid]")?.dataset.mid);
  await p.click(`[data-mid='${m}']`, { button: "right" });
  await sleep(400);
  await clickText(p, "[data-moviemenu]", "แยกเฟรม");
  await sleep(1800);
  const go = await p.$eval("[data-rangego]", (e) => ({ off: e.getAttribute("aria-disabled"), why: e.title }));
  check(
    "170.5 ③ ที่ว่างไม่พอ ปุ่มแตกเฟรมกดไม่ได้ บอกเหตุผลติดปุ่ม",
    go.off === "true" && /ไดรฟ์ C เหลือ 0\.9 GB แต่ต้องใช้/.test(go.why),
    JSON.stringify(go),
  );
  check(
    "170.5 ③ หน้าต่างเลือกเวลาบอกเหตุผลกับทางแก้",
    /ย้ายโฟลเดอร์แคช/.test(await p.$eval("[data-range-space]", (e) => e.textContent).catch(() => "")),
  );
  await shot(p, "04-ที่ว่างไม่พอ-หน้าต่าง");
  await p.$eval("[data-rangego]", (e) => e.click());
  await sleep(600);
  check(
    "170.5 ③ กดแตกเฟรมแล้วไม่แตก หน้าต่างยังเปิดอยู่",
    !!(await p.$("[data-rangedlg]")) && (await p.$$eval("[data-gcell]", (e) => e.length)) === 0,
  );
  await p.keyboard.press("Escape");
  await sleep(300);
  const note = await p
    .$eval("[data-gspace]", (e) => {
      const s = e.querySelector("span"),
        lh = parseFloat(getComputedStyle(s).lineHeight) || 20;
      return {
        t: e.textContent,
        lines: Math.round(s.getBoundingClientRect().height / lh),
        sw: e.scrollWidth,
        cw: e.clientWidth,
      };
    })
    .catch(() => null);
  check(
    "170.5 ③ หน้าเฟรมขึ้นแถบเตือนทันที ข้อความบรรทัดเดียว ไม่ล้น",
    !!note && /แตกเฟรมไม่ได้/.test(note.t) && note.lines === 1 && note.sw <= note.cw + 1,
    JSON.stringify(note),
  );
  await shot(p, "05-ที่ว่างไม่พอ-แถบเตือน");
  await p.click("[data-gspace-move]");
  await sleep(700);
  check(
    "170.5 ③ ปุ่มย้ายโฟลเดอร์แคชพาไปหน้าตั้งค่าหัวข้อเฟรม",
    await p.evaluate(() => {
      const c = document.querySelector("[data-setcard=frames]");
      return !!c && !c.hidden && !!c.querySelector("[data-frames-row=cache]");
    }),
  );
  check(
    "170.5 ③ หน้าตั้งค่าบอกที่เก็บแคชกับที่ว่างของไดรฟ์ C",
    /ไดรฟ์ C ซึ่งเหลือที่ว่าง 0\.9 GB/.test(await p.$eval("[data-frames-cache-at]", (e) => e.textContent)),
    await p.$eval("[data-frames-cache-at]", (e) => e.textContent),
  );
  await shot(p, "06-ตั้งค่า-แคช");
  await p.evaluate(() => {
    window.__pickNext = "D:\\แคชเฟรม";
  });
  await p.click("[data-frames-cache-pick]");
  await sleep(700);
  const at = await p.$eval("[data-frames-cache-at]", (e) => e.textContent);
  check("170.5 ③ เลือกโฟลเดอร์แคชใหม่ หน้าตั้งค่าบอกโฟลเดอร์กับที่ว่างของไดรฟ์ D", /D:\\แคชเฟรม บนไดรฟ์ D ซึ่งเหลือที่ว่าง/.test(at), at);
  await nav(p, "เฟรม");
  await sleep(800);
  check("170.5 ③ ย้ายแล้วกลับมาหน้าเฟรม แถบเตือนหายเอง", !(await p.$("[data-gspace]")));
  await p.click("[data-gask]");
  await sleep(500);
  await p.click("[data-rangego]");
  await p.waitForFunction(() => !window.__grab().thumbBusy, null, { timeout: 20000 }).catch(() => {});
  await sleep(300);
  check("170.5 ③ ย้ายแล้วแตกเฟรมได้", (await p.$$eval("[data-gcell]", (e) => e.length)) > 0);
  await nav(p, "ตั้งค่า");
  await sleep(400);
  await p.$eval("[data-frames-cache-reset]", (e) => e.click()).catch(() => {});
  await sleep(300);
  check("ไม่มีข้อผิดพลาดในหน้า", p.errs.length === 0, p.errs.join(" | "));
  await p.close();
});
