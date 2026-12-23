// ตัวตรวจ / คั่นปุ่มตัวเลือกแบบไม่มีกรอบ (BUGS ข้อ 203.26 203.27 203.29 · พี่กันสั่ง "ฝากเช็คทุกหน้า ว่าไฮไลต์มันทับ / ไหม ถ้าทับ แก้ด้วย")
// ระบบจำลอง theme-live-app.html เบราว์เซอร์ไม่มีหน้าต่าง · ต้องมี vite พอร์ต 1420
// ไล่ทุกหน้าในเมนูซ้าย ทุกกลุ่มปุ่มที่มี / ต้อง ① ช่องว่างระหว่างปุ่ม 14 จุด ② / อยู่ในช่องว่าง ห่างไฮไลต์ปุ่มทั้งสองข้างอย่างน้อย 2 จุด (วัดความกว้างตัวอักษร / จริง)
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
const pages = await p.$$eval("aside button", (xs) =>
  xs.map((x) => x.textContent.trim()).filter((t) => t && !/ขยายเมนู|Expand/.test(t)),
);
let groups = 0;
for (const name of pages) {
  await p.evaluate(
    (n) => [...document.querySelectorAll("aside button")].find((x) => x.textContent.trim() === n)?.click(),
    name,
  );
  await p.waitForTimeout(700);
  const res = await p.evaluate(() => {
    const cv = document.createElement("canvas").getContext("2d");
    return [...document.querySelectorAll(".seg.seg")]
      .filter((s) => s.offsetParent && s.querySelector(":scope > button + button"))
      .map((s) => {
        const btns = [...s.querySelectorAll(":scope > button")];
        const pairs = btns
          .slice(1)
          .map((nx, i) => {
            const be = getComputedStyle(nx, "::before");
            if (be.content !== '"/"') return null;
            cv.font = `${be.fontWeight} ${be.fontSize} ${be.fontFamily}`;
            const w = cv.measureText("/").width;
            const prevR = btns[i].getBoundingClientRect().right,
              nextL = nx.getBoundingClientRect().left;
            const mid = nextL + parseFloat(be.left);
            return {
              gap: Math.round(nextL - prevR),
              l: +(mid - w / 2 - prevR).toFixed(1),
              r: +(nextL - (mid + w / 2)).toFixed(1),
            };
          })
          .filter(Boolean);
        return { lab: s.getAttribute("aria-label") ?? "", pairs };
      })
      .filter((g) => g.pairs.length);
  });
  for (const g of res) {
    groups++;
    const ok = g.pairs.every((x) => x.gap === 14 && x.l >= 2 && x.r >= 2);
    check(
      `หน้า ${name} กลุ่ม ${g.lab} ช่องว่าง 14 จุด / ไม่ทับไฮไลต์`,
      ok,
      g.pairs.map((x) => `ห่าง ${x.gap} ซ้าย ${x.l} ขวา ${x.r}`).join(" | "),
    );
  }
}
check("เจอกลุ่มปุ่มที่มี / อย่างน้อย 3 กลุ่ม (ชั้นวาง คลังภาพ)", groups >= 3, `${groups} กลุ่ม`);
await b.close();
console.log(`\nผ่าน ${pass} ไม่ผ่าน ${fail}`);
process.exit(fail ? 1 : 0);
