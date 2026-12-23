// ตัวตรวจแถบเมนูซ้ายพอดีความสูงหน้าต่าง (BUGS ข้อ 203.66 · พี่กันบอก "คำว่า ย่อเมนูถูกตัด" ตอนหน้าต่างยังไม่ขยายเต็มจอ)
// ระบบจำลอง theme-live-app.html เบราว์เซอร์ไม่มีหน้าต่าง · ต้องมี vite พอร์ต 1420
// ทุกขนาดหน้าต่าง (เล็กสุดที่โปรแกรมยอม 1024 × 640 · ค่าเริ่ม 1280 × 800 · สูง 1000) ทั้งตอนกางและตอนย่อเมนู
// ① ปุ่มย่อขยายเมนูกับเลขรุ่นอยู่ในแถบครบ ไม่โดนตัด ② รายการเมนูไม่ทับส่วนท้าย ③ หน้าต่างเตี้ยกว่ารายการ รายการเลื่อนในตัวได้ถึงเมนูสุดท้าย
// ④ หน้าต่างสูง 800 ไม่ต้องเลื่อน ⑤ จุดตัวเลขมุมขวาบนตอนย่อเมนูไม่โดนตัด
import "./lib/browsers.mjs";
import { chromium } from "playwright";
let pass = 0,
  fail = 0;
const check = (name, ok, info = "") => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "✓" : "✗"} ${name}${info ? "  · " + info : ""}`);
};
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
await p.goto("http://localhost:1420/docs/mockups/theme-live-app.html");
await p.waitForSelector("aside [data-navlist] .nav", { timeout: 20000 });
await p.waitForTimeout(500);
const measure = () =>
  p.evaluate(() => {
    const s = document.querySelector("[data-navbar]"),
      sb = s.getBoundingClientRect(),
      l = s.querySelector("[data-navlist]");
    const r = (e) => (e ? e.getBoundingClientRect() : null);
    const tg = r(s.querySelector(".navtoggle")),
      ver = r(s.querySelector("[data-version]")),
      foot = r(s.querySelector(".foot")),
      lb = r(l);
    const badge = r(s.querySelector(".nav .count"));
    return {
      sideB: Math.round(sb.bottom),
      tgB: tg && Math.round(tg.bottom),
      verB: ver && Math.round(ver.bottom),
      verVis: ver ? getComputedStyle(s.querySelector("[data-version]")).visibility : null,
      listB: lb && Math.round(lb.bottom),
      // ย่อเมนูในหน้าต่างเตี้ย บรรทัดพื้นที่ซ่อนอยู่และไม่กินที่ในผัง (BUGS ข้อ 1038.3) ของถัดจากรายการคือปุ่มย่อขยาย
      next: Math.round((foot && getComputedStyle(s.querySelector(".foot")).position !== "absolute" ? foot : tg).top),
      n: l?.querySelectorAll(".nav").length,
      sh: l?.scrollHeight,
      ch: l?.clientHeight,
      badgeT: badge && Math.round(badge.top),
      listT: lb && Math.round(lb.top),
      // ขอบขวาของป้ายกับรายการ (BUGS ข้อ 249) · กึ่งกลางข้อความเลขรุ่นเทียบกึ่งกลางแถบ (BUGS ข้อ 250)
      badgeR: badge && Math.round(badge.right),
      listR: lb && Math.round(lb.right),
      verMid: (() => {
        const v = s.querySelector("[data-version]");
        if (!v) return null;
        const g = document.createRange();
        g.selectNodeContents(v);
        const t = g.getBoundingClientRect();
        return Math.round((t.left + t.right) / 2 - (sb.left + sb.right) / 2);
      })(),
    };
  });
for (const [w, h] of [
  [1024, 640],
  [1280, 800],
  [1280, 1000],
]) {
  await p.setViewportSize({ width: w, height: h });
  for (const mini of [false, true]) {
    const isMini = await p.evaluate(() => !!document.querySelector(".side.mini-nav"));
    if (isMini !== mini) {
      await p.click(".navtoggle");
      await p.waitForTimeout(500);
    }
    const m = await measure();
    const tag = `${w} × ${h} ${mini ? "ย่อเมนู" : "กางเมนู"}`;
    check(
      `${tag} ปุ่มย่อขยายเมนูกับเลขรุ่นอยู่ในแถบครบ ไม่โดนตัด`,
      m.tgB <= m.sideB && m.verB <= m.sideB && m.verVis === "visible",
      JSON.stringify(m),
    );
    check(`${tag} รายการเมนูไม่ทับส่วนท้าย`, m.listB <= m.next + 1, JSON.stringify({ listB: m.listB, next: m.next }));
    if (m.sh > m.ch) {
      await p.$eval("[data-navlist]", (e) => {
        e.scrollTop = e.scrollHeight;
      });
      const last = await p.evaluate(() => {
        const l = document.querySelector("[data-navlist]"),
          n = [...l.querySelectorAll(".nav")].pop();
        return n.getBoundingClientRect().bottom <= l.getBoundingClientRect().bottom + 1;
      });
      await p.$eval("[data-navlist]", (e) => {
        e.scrollTop = 0;
      });
      check(`${tag} รายการเตี้ยกว่าเมนู เลื่อนในตัวได้ถึงเมนูสุดท้าย`, last, JSON.stringify({ sh: m.sh, ch: m.ch }));
    }
    // เกิน 18 ปุ่มปล่อยยาวแล้วเลื่อน ไม่บีบปุ่ม (BUGS ข้อ 1065) ตรวจต่อใน check-encode-nav.mjs
    if (h >= 800 && m.n <= 18) check(`${tag} ไม่ต้องเลื่อนรายการเมนู`, m.sh <= m.ch, JSON.stringify({ sh: m.sh, ch: m.ch }));
    if (mini && m.badgeT != null)
      check(
        `${tag} จุดตัวเลขมุมขวาบนไม่โดนขอบรายการตัดทั้งขอบบนและขอบขวา (BUGS ข้อ 249)`,
        m.badgeT >= m.listT && m.badgeR <= m.listR,
        JSON.stringify({ badgeT: m.badgeT, listT: m.listT, badgeR: m.badgeR, listR: m.listR }),
      );
    if (mini)
      check(
        `${tag} เลขรุ่นอยู่กึ่งกลางแถบเมนู (BUGS ข้อ 250)`,
        m.verMid != null && Math.abs(m.verMid) <= 1,
        JSON.stringify({ verMid: m.verMid }),
      );
  }
  if (await p.evaluate(() => !!document.querySelector(".side.mini-nav"))) {
    await p.click(".navtoggle");
    await p.waitForTimeout(500);
  }
}
// ไล่ทุกความสูง 800 ถึง 1400 ไม่ใช่แค่สามขนาด · เดิมสูง 870 ถึง 980 ล้น 2 ถึง 5 จุด แถบเลื่อนขึ้นทับเมนู (BUGS ข้อ 724) · ปิดการค่อย ๆ เปลี่ยนไว้ก่อน ไม่งั้นวัดได้ค่าระหว่างเลื่อน
const still = await p.addStyleTag({ content: "*, *::before, *::after { transition: none !important; }" });
for (const mini of [false, true]) {
  if ((await p.evaluate(() => !!document.querySelector(".side.mini-nav"))) !== mini) {
    await p.click(".navtoggle");
    await p.waitForTimeout(500);
  }
  const over = [];
  for (let h = 800; h <= 1400; h += 5) {
    await p.setViewportSize({ width: 1600, height: h });
    const m = await measure();
    if (m.sh > m.ch && m.n <= 18) over.push(`${h}:${m.sh - m.ch}`);
  }
  check(
    `ความสูง 800 ถึง 1400 ทุก 5 จุด ${mini ? "ย่อเมนู" : "กางเมนู"} ไม่มีความสูงไหนที่เมนูล้น`,
    over.length === 0,
    over.join(" "),
  );
}
await still.evaluate((e) => e.remove());
await p.click(".navtoggle");
await p.waitForTimeout(500);
// กดย่อขยายเมนู แถบเปลี่ยนทันที บันทึกค่าตั้งหลังเมนูเลื่อนจบ ไม่บันทึกระหว่างเลื่อน (BUGS ข้อ 203.67 เดิมบันทึกทันที ทุกหน้าที่เปิดค้างวาดใหม่ระหว่างเลื่อน กระตุก)
await p.setViewportSize({ width: 1280, height: 800 });
await p.evaluate(() => {
  const ti = window.__TAURI_INTERNALS__,
    orig = ti.invoke.bind(ti);
  window.__log = [];
  ti.invoke = async (c, a) => {
    window.__log.push({ c, t: performance.now() });
    return orig(c, a);
  };
});
const t0 = await p.evaluate(() => {
  window.__log = [];
  const t = performance.now();
  document.querySelector(".navtoggle").click();
  return t;
});
await p.waitForTimeout(150);
const mid = await p.evaluate(() => ({
  mini: !!document.querySelector(".side.mini-nav"),
  saves: window.__log.filter((x) => x.c === "set_settings").length,
}));
await p.waitForTimeout(600);
const end = await p.evaluate(() => window.__log.filter((x) => x.c === "set_settings").map((x) => x.t));
check("203.67 กดย่อเมนู แถบเปลี่ยนทันที ยังไม่บันทึกระหว่างเลื่อน", mid.mini && mid.saves === 0, JSON.stringify(mid));
check(
  "203.67 บันทึกค่าตั้งครั้งเดียวหลังเมนูเลื่อนจบ (ไม่ก่อน 250 ms)",
  end.length === 1 && end[0] - t0 >= 250,
  JSON.stringify({ saves: end.map((t) => Math.round(t - t0)) }),
);
await p.click(".navtoggle");
await p.waitForTimeout(600);
// เลขรุ่นต่อท้ายชื่อบนแถบชื่อหน้าต่าง ตรงกับเลขรุ่นท้ายแถบเมนู อยู่ถัดจากชื่อในแถวเดียวกัน (BUGS ข้อ 203.68)
const tv = await p.evaluate(() => {
  const t = document.querySelector("[data-ttl-ver]"),
    n = document.querySelector("[data-version]");
  if (!t) return null;
  const r = t.getBoundingClientRect(),
    pr = t.parentElement.getBoundingClientRect();
  return { t: t.textContent, n: n?.textContent, inRow: r.top >= pr.top && r.bottom <= pr.bottom };
});
check(
  "203.68 เลขรุ่นต่อท้ายชื่อบนแถบชื่อหน้าต่าง ตรงกับท้ายแถบเมนู",
  !!tv && /^v\d+\.\d+\.\d+/.test(tv.t) && tv.t === tv.n && tv.inRow,
  JSON.stringify(tv),
);
console.log(`\nผ่าน ${pass} ไม่ผ่าน ${fail}`);
await b.close();
process.exit(fail ? 1 : 0);
