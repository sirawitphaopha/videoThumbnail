// ตัวตรวจหน้าดูหนัง หน้าเฟรม และส่วนที่ต่อกับชั้นวางกับหน้าตั้งค่า (BUGS ข้อ 170 · ROADMAP ข้อ 28 · docs/PLAN-2026-11-29-เฟรม.md)
// รันกับระบบจำลองหน้าโปรแกรมบนเว็บ (theme-live-app.html) ไม่ต้องมีคอม Windows · เปิด vite พอร์ต 1420 ก่อน (npx vite --port 1420)
// ส่วนที่ต้องลองบนคอม (เล่นหนังด้วย mpv จริง ภาพตรงเฟรม คลิปบอร์ดจริง ไฟล์ที่บันทึกจริง) อยู่ท้าย BUGS ข้อ 170
// node scripts/check-framegrab.mjs [โฟลเดอร์ภาพ]  · SHOTS=1 ถ่ายภาพทุกจุดลงโฟลเดอร์นั้น
// แบ่งเป็นส่วนในโฟลเดอร์ check-framegrab/ (BUGS ข้อ 936) part-1 · part-2
import { MOVIE, b, check, fail, nav, noHScroll, overlaps, page, pass, shot, sleep } from "./check-framegrab/part-1.mjs";
import "./check-framegrab/part-2.mjs";

// ---------------------------------------------------------------- หัวใจ ชั้นวาง หน้าตั้งค่า
{
  const p = await page();
  const m = await p.evaluate(() => {
    const b = document.querySelector("[data-mid]");
    return b?.dataset.mid;
  });
  check("ชั้นวางมีหนังให้ลอง", !!m);
  await p.click(`[data-mid='${m}']`);
  await sleep(500);
  check(
    "28.27.3 แผงขวามีปุ่มดูหนัง เล่นด้วย และแยกเฟรม",
    !!(await p.$("[data-detail-watch]")) &&
      !!(await p.$("[data-detail-playwith]")) &&
      !!(await p.$("[data-detail-grab]")),
  );
  await p.click("[data-detail-playwith]");
  await sleep(400);
  const pw = await p.evaluate(() => document.querySelector("[data-playwith-menu]")?.textContent ?? "");
  check("28.27.3 ปุ่มเล่นด้วยเลือกได้ว่าเล่นด้วยโปรแกรมไหน", /ดูใน Medikammer/.test(pw) && /โปรแกรมที่ตั้งไว้/.test(pw), pw);
  await p.keyboard.press("Escape");
  await sleep(200);
  await p.click(`[data-mid='${m}']`, { button: "right" });
  await sleep(400);
  const sm = await p.evaluate(() => document.querySelector("[data-moviemenu]")?.textContent ?? "");
  check(
    "28.25.1 เมนูคลิกขวาของชั้นวางมี ดูใน Medikammer กับ แยกเฟรม",
    /ดูใน Medikammer/.test(sm) && /แยกเฟรม/.test(sm),
    sm.slice(0, 80),
  );
  await p.evaluate(() =>
    [...document.querySelectorAll("[data-moviemenu] *")]
      .find((x) => x.textContent.trim() === "แยกเฟรม" && x.closest("button,[role=menuitem]"))
      ?.closest("button,[role=menuitem]")
      ?.click(),
  );
  await sleep(1500);
  check("28.25.1 แยกเฟรมจากชั้นวาง พาเข้าหน้าเฟรมพร้อมหน้าต่างเลือกเวลา", !!(await p.$("[data-rangedlg]")));
  await p.click("[data-rangego]");
  await sleep(2500);
  await p.click("[data-gcell]:nth-child(3)");
  await sleep(400);
  await p.click("[data-gvlike]");
  await sleep(400);
  const rec = await p.evaluate((m) => window.__grab().id === m, m);
  check(
    "เรื่องบนชั้นวาง กดหัวใจได้",
    rec && (await p.$eval("[data-gvlike]", (e) => e.getAttribute("aria-pressed"))) === "true",
  );
  await p.keyboard.press("Escape");
  await sleep(200);
  check(
    "28.20 ตารางมีป้ายหัวใจบนภาพที่กด",
    (await p.$$eval("[data-grab] [data-gcell] [data-gliked]", (e) => e.length)) === 1,
  );
  await p.evaluate(() => window.__setGrab({ tab: "likes" }));
  await sleep(500);
  check("28.20.1 แท็บเฟรมที่ชอบมีภาพที่กดหัวใจ", (await p.$$eval("[data-grab] [data-glike]", (e) => e.length)) === 1);
  await shot(p, "11-เฟรม-เฟรมที่ชอบ");
  await nav(p, "ชั้นวางหนัง");
  await sleep(500);
  check(
    "28.24.10 ชั้นวางขึ้นหัวใจพร้อมจำนวน",
    (await p.$$eval(`[data-mid='${m}'] [data-likeb]`, (e) => e.map((x) => x.dataset.likeb))).join() === "1",
  );
  check("28.24.7 แผงขวาของชั้นวางมีการ์ดเฟรมที่ชอบ", !!(await p.$("[data-detail-frames] [data-glike]")));
  await shot(p, "12-ชั้นวาง-หัวใจ");
  await p.click("[data-shelfsort]");
  await sleep(300);
  await p.evaluate(() =>
    [...document.querySelectorAll("[data-shelfsortmenu] button, [data-shelfsortmenu] [role=menuitem]")]
      .find((x) => /ดาว|คะแนน/.test(x.textContent))
      ?.click(),
  );
  await sleep(300);
  await p.evaluate(() =>
    [...document.querySelectorAll("[role=menuitem], [role=menuitemradio], .mm button")]
      .find((x) => x.textContent.trim().startsWith("มีเฟรมที่ชอบ"))
      ?.click(),
  );
  await sleep(400);
  const shown = await p.$$eval("[data-mid]", (e) => e.length);
  check("28.20 กรองชั้นวางเฉพาะเรื่องที่มีเฟรมที่ชอบ", shown === 1, String(shown));
  // หน้าตั้งค่า
  await nav(p, "ตั้งค่า");
  await sleep(400);
  await p.click("[data-setnav=frames]");
  await sleep(300);
  check(
    "หน้าตั้งค่ามีหัวข้อเฟรม ชนิดไฟล์ คุณภาพ ที่เก็บ",
    !!(await p.$("[data-setcard=frames] [data-frames-row=format]")) &&
      !!(await p.$("[data-frames-row=quality]")) &&
      !!(await p.$("[data-frames-row=dir]")),
  );
  await shot(p, "13-ตั้งค่า-เฟรม");
  // สวิตช์บีบไฟล์ PNG (BUGS ข้อ 309) ตั้งต้นปิด กดแล้วค่าตั้งจำ คำอธิบายบอกว่าภาพเหมือนเดิม
  const sw = () =>
    p.$eval("[data-frames-row=pngopt] [role=switch]", (e) => e.getAttribute("aria-checked")).catch(() => null);
  const swTxt = () => p.$eval("[data-frames-row=pngopt] .small", (e) => e.textContent).catch(() => "");
  check(
    "309 แถวบีบไฟล์ PNG อยู่ใต้คุณภาพ สวิตช์ตั้งต้นปิด",
    (await sw()) === "false" &&
      (await p.evaluate(() => {
        const r = [...document.querySelectorAll("[data-setcard=frames] .setrow")].map((x) => x.dataset.framesRow);
        return r.indexOf("pngopt") === r.indexOf("quality") + 1;
      })),
    String(await sw()),
  );
  check("309 คำอธิบายตอนเลือก PNG บอกว่าภาพเหมือนเดิมทุกพิกเซล", /ทุกพิกเซล/.test(await swTxt()), await swTxt());
  check(
    "309.1 311.1 คำอธิบายบอกว่าบีบด้วย crate oxipng (ห้องสมุด Rust) ให้เครดิต",
    (await swTxt()).replace(/[​⁠]/g, "").replace(/\s+/g, " ").includes("บีบด้วย crate oxipng (ห้องสมุด Rust)"),
    await swTxt(),
  );
  await p.click("[data-frames-row=pngopt] [role=switch]");
  await sleep(400);
  check("309 กดสวิตช์แล้วเปิด ค่าตั้งจำไว้", (await sw()) === "true", String(await sw()));
  const swBox = await p.$eval("[data-frames-row=pngopt]", (r) => {
    const a = r.getBoundingClientRect(),
      b = r.querySelector("[role=switch]").getBoundingClientRect();
    return b.right <= a.right + 0.5 && b.top >= a.top - 0.5 && b.bottom <= a.bottom + 0.5;
  });
  check("309 สวิตช์อยู่ในกรอบแถว ไม่ล้น", swBox);
  const swEdge = await p.evaluate(() => {
    const s = document.querySelector("[data-frames-row=pngopt] [role=switch]").getBoundingClientRect(),
      f = document
        .querySelector("[data-frames-row=format] [role=radiogroup], [data-frames-row=format] .seg")
        ?.getBoundingClientRect();
    return {
      s: Math.round(s.right),
      f: f ? Math.round(f.right) : null,
      tip: !!document.querySelector("[data-frames-row=pngopt] [data-info]"),
    };
  });
  check(
    "309 สวิตช์ขอบขวาตรงแนวแถบชนิดไฟล์ และมีปุ่ม ⓘ",
    swEdge.f !== null && Math.abs(swEdge.s - swEdge.f) <= 2 && swEdge.tip,
    JSON.stringify(swEdge),
  );
  await shot(p, "13b-ตั้งค่า-เฟรม-บีบPNG");
  await p.evaluate(() =>
    [...document.querySelectorAll("[data-frames-row=format] button")]
      .find((x) => x.textContent.trim() === "JPG")
      ?.click(),
  );
  await sleep(400);
  check("309 เปลี่ยนเป็น JPG คำอธิบายบอกว่าใช้กับ PNG เท่านั้น", /ใช้กับ PNG เท่านั้น/.test(await swTxt()), await swTxt());
  await nav(p, "เฟรม");
  await sleep(300);
  await p.evaluate(() => window.__setGrab({ tab: "grid" }));
  await sleep(200);
  await p.click("[data-gcell]:nth-child(2)");
  await sleep(300);
  check(
    "28.15 เปลี่ยนชนิดในหน้าตั้งค่าเป็น JPG ปุ่มบันทึกบอก JPG",
    /JPG/.test(await p.$eval("[data-gvsave]", (e) => e.textContent)),
  );
  await p.close();
}

// ---------------------------------------------------------------- จอใหญ่
{
  const p = await page(1920, 1032);
  await nav(p, "ดูหนัง");
  await sleep(300);
  await p.evaluate((m) => window.__watchOpen(m, null, 12_000), MOVIE);
  await sleep(1300);
  check(
    "1920 × 1032 หน้าดูหนังไม่ล้นแนวนอนและแถวปุ่มไม่ทับกัน",
    (await noHScroll(p)) && (await overlaps(p, "[data-wbar] .wrow > .wgrp > *")).length === 0,
  );
  await shot(p, "14-ดูหนัง-1920");
  const errs = p.errs;
  check("ไม่มีข้อผิดพลาดของหน้าเว็บ", errs.length === 0, errs.slice(0, 3).join(" | "));
  await p.close();
}

await b.close();
console.log(`\nผ่าน ${pass} ตก ${fail}`);
process.exit(fail ? 1 : 0);
