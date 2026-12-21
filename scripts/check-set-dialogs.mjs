#!/usr/bin/env node
// หน้าต่างในหน้าตั้งค่าที่ปุ่มอยู่คนละหัวข้อ กดแล้วต้องขึ้น · หมายเหตุข้างตัวอย่างเมนูคลิกขวาตรงข้อ ไม่ทับกัน · ประวัติรุ่นในหน้าขอบคุณ (BUGS ข้อ 727.1 728)
// เคยพังตั้งแต่ ecacea9 หัวข้อที่ปิดอยู่ไม่ถูกคิดใหม่ หน้าต่างที่ฝังไว้ใต้หัวข้ออื่นจึงไม่ขึ้น · ระบบจำลอง ไม่แตะข้อมูลจริง
// ใช้: node scripts/check-set-dialogs.mjs (ต้องเปิด Vite พอร์ต 1420)
import { chromium } from "playwright";

const URL = "http://localhost:1420/docs/mockups/theme-live-app.html";
let pass = 0,
  fail = 0;
const check = (name, ok, info) => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "✅" : "❌"} ${name}${info === undefined ? "" : "  " + JSON.stringify(info)}`);
};
const b = await chromium.launch(),
  errors = [];
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
p.setDefaultTimeout(6000);
p.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
await p.goto(URL);
await p.waitForSelector("[data-navbar]");
await p.waitForTimeout(1200);
await p.evaluate(() =>
  [...document.querySelectorAll("[data-navlist] button.nav")]
    .find((e) => e.querySelector(".navtxt").textContent.trim() === "ตั้งค่า")
    .click(),
);
await p.waitForTimeout(700);
const go = async (id) => {
  await p.evaluate((x) => document.querySelector(`[data-setnav="${x}"]`).click(), id);
  await p.waitForTimeout(350);
};
const title = () =>
  p.evaluate(() => {
    const d = [...document.querySelectorAll(".dlg")].filter((e) => e.offsetWidth).pop();
    return d ? d.innerText.split("\n")[0] : null;
  });

// ---- ① สามหน้าต่าง เปิดจากหัวข้อของปุ่ม ปิดได้ทั้งปุ่มและ Esc · ไม่เคยผ่านหัวข้อขอบคุณมาก่อน
const DIALOGS = [
  ["folders", "[data-removefolder]", /^เอา .+ออกจากชั้น$/, "ยกเลิก"],
  ["tools", "[data-icaroshelp]", /^วิธีลง Icaros$/, "ปิด"],
  ["link", "[data-link-migrate-go]", /^ย้าย .+ไปแบบ /, "ยังไม่ย้าย"],
];
for (const [sec, btn, want, close] of DIALOGS) {
  await go(sec);
  // ปุ่มย้ายขึ้นเมื่อมีเรื่องที่จับคู่ไว้แบบอื่น เลือกวิธีเก็บอีกแบบให้ปุ่มขึ้น
  if (sec === "link" && !(await p.locator(btn).count())) {
    await p.locator('[data-link-mode="app"] h4').click();
    await p.waitForTimeout(300);
  }
  for (const how of ["ปุ่ม", "Esc"]) {
    await p
      .locator(btn)
      .first()
      .click()
      .catch(() => {});
    await p.waitForTimeout(350);
    const t = await title();
    if (t && how === "Esc") await p.keyboard.press("Escape");
    else if (t) await p.locator(".dlg button:visible", { hasText: close }).first().click();
    await p.waitForTimeout(350);
    check(`หัวข้อ ${sec} กดปุ่มแล้วหน้าต่างขึ้น ปิดด้วย${how}`, !!t && want.test(t) && (await title()) === null, t);
  }
}

// ---- ② หมายเหตุข้างตัวอย่างเมนูคลิกขวา ทุกข้อความตรงกลางข้อที่ชี้ ไม่ทับกัน ไม่ทับช่องติ๊ก · รอให้หัวข้อถูกเตรียมตอนซ่อนก่อน
for (const [w, h] of [
  [1280, 800],
  [2560, 1392],
]) {
  await p.setViewportSize({ width: w, height: h });
  await go("folders");
  await p.waitForTimeout(2500);
  await go("ctxmenu");
  await p.waitForTimeout(300);
  const notes = await p.evaluate(() =>
    [...document.querySelectorAll("[data-ctxpreview]")].flatMap((pv) => {
      const grid = pv.parentElement.querySelector(".ctxgrid").getBoundingClientRect(),
        all = [...pv.querySelectorAll("[data-ctxnote]")].map((e) => [e, e.getBoundingClientRect()]);
      return all.map(([e, r]) => {
        const it = pv.querySelector(`.mm-demo [data-mm="${e.dataset.ctxnote}"]`).getBoundingClientRect();
        return {
          เมนู: pv.dataset.ctxpreview,
          ข้อ: e.dataset.ctxnote,
          ห่าง: Math.abs((r.top + r.bottom - it.top - it.bottom) / 2),
          ทับ: all.some(([o, q]) => o !== e && q.top < r.bottom - 1 && r.top < q.bottom - 1),
          เลยช่องติ๊ก: Math.round(grid.right - r.left),
        };
      });
    }),
  );
  check(
    `จอ ${w} หมายเหตุข้างเมนูตรงข้อ ไม่ทับกัน`,
    notes.filter((n) => n.เมนู === "javTag").length === 2 && notes.every((n) => n.ห่าง < 1.5 && !n.ทับ && n.เลยช่องติ๊ก <= 0),
    notes.filter((n) => n.ห่าง >= 1.5 || n.ทับ || n.เลยช่องติ๊ก > 0),
  );
}

// ---- ของที่กางในการ์ดที่ไม่วาดตอนอยู่นอกจอ (content-visibility) ต้องออกนอกการ์ด ไม่งั้นโดนตัดที่ขอบการ์ด กดรายการล่างไม่ได้ (BUGS ข้อ 744)
{
  await p.setViewportSize({ width: 1600, height: 1300 });
  await go("adult");
  await p.waitForTimeout(500);
  const dd = p.locator("[data-jav-fields-grid] button").last();
  await dd.scrollIntoViewIfNeeded();
  await dd.click();
  await p.waitForTimeout(350);
  const r = await p.evaluate(() => {
    const m = [...document.querySelectorAll("[role=listbox]")].filter((e) => e.offsetWidth).pop();
    if (!m) return null;
    const a = m.getBoundingClientRect();
    return {
      ในการ์ด: !!m.closest("[data-jav-fields]"),
      บน: m.contains(document.elementFromPoint(a.left + 20, a.top + 8)),
      ล่าง: m.contains(document.elementFromPoint(a.left + 20, a.bottom - 8)),
    };
  });
  check("รายการเว็บของช่องสุดท้ายกางครบ กดได้ตั้งแต่บนสุดถึงล่างสุด", !!r && !r.ในการ์ด && r.บน && r.ล่าง, r);
  await p.keyboard.press("Escape");
}

// ---- ③ ประวัติรุ่นท้ายหน้าขอบคุณ เรียงล่าสุดลงไป วันไม่ซ้ำ ไม่ล้น
for (const [w, h] of [
  [1280, 800],
  [2560, 1392],
]) {
  await p.setViewportSize({ width: w, height: h });
  await go("thanks");
  const r = await p.evaluate(() => {
    const box = document.querySelector("[data-thanks-history]"),
      rows = [...box.querySelectorAll("[data-enc-hist]")];
    return {
      วัน: rows.map((e) => e.dataset.encHist),
      แรก: rows[0].innerText.replace(/\s+/g, " "),
      ล้น: [...box.querySelectorAll("*")].filter((e) => e.scrollWidth > e.clientWidth + 1 && e.clientWidth).length,
    };
  });
  check(
    `จอ ${w} ประวัติรุ่นเรียงจากล่าสุด วันไม่ซ้ำ ไม่ล้น`,
    r.วัน.length >= 12 && r.วัน.every((d, i) => !i || d < r.วัน[i - 1]) && r.ล้น === 0,
    { แถว: r.วัน.length, แรก: r.แรก, ล้น: r.ล้น },
  );
}
check("ไม่มีข้อผิดพลาดของหน้า", errors.length === 0, errors);
console.log(`ผ่าน ${pass} ตก ${fail}`);
await b.close();
process.exit(fail ? 1 : 0);
