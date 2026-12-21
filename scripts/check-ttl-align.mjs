// ตัวตรวจแนวของแถบบนหน้าชั้นวาง (BUGS ข้อ 203.31 "ย้ายอันนี้ขยับไปขวาสุดหน่อย เเละขยายเเถบค้นหาห้ยาวขึ้น เเต่ก็ต้องยังเรียงเป็นเเนวด้วย")
// ระบบจำลอง theme-live-app.html เบราว์เซอร์ไม่มีหน้าต่าง · ต้องมี vite พอร์ต 1420 · รันด้วย PLAYWRIGHT_BROWSERS_PATH=0
// ช่องค้นหาครอบกลุ่มภาพปก/ตารางถึงกลุ่มเล็ก/กลาง/ใหญ่ ปุ่มเรียงชิดขวาสุดตรงกลุ่มปกตั้ง/ปกนอน ต่างไม่เกิน 1 จุด · ลองสองขนาดหน้าต่าง
import { chromium } from "playwright";
let pass = 0,
  fail = 0;
const check = (name, ok, info = "") => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "✓" : "✗"} ${name}${info ? "  · " + info : ""}`);
};
const b = await chromium.launch();
for (const [w, h] of [
  [1280, 800],
  [1600, 900],
]) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  await p.goto("http://localhost:1420/docs/mockups/theme-live-app.html");
  await p.waitForSelector(".shelfhead.solo", { timeout: 15000 });
  await p.waitForTimeout(1200);
  const r = await p.evaluate(() => {
    const hd = document.querySelector(".shelfhead.solo");
    const row = document.querySelector("[data-shelfttl]");
    const g = (e) => e?.getBoundingClientRect();
    const v = g(hd.children[1]),
      z = g(hd.children[2]),
      o = g(hd.children[3]),
      s = g(row?.querySelector(".search")),
      so = g(row?.querySelector(".shelfsort")),
      rr = g(row);
    return s && so
      ? {
          sL: s.left,
          vL: v.left,
          sR: s.right,
          zR: z.right,
          oL: o.left,
          soL: so.left,
          soR: so.right,
          rowR: rr.right,
          soW: so.width,
        }
      : null;
  });
  const d = (a, c) => Math.abs(a - c) <= 1;
  check(
    `จอ ${w} × ${h} ช่องค้นหาครอบกลุ่มภาพปก/ตารางถึงกลุ่มเล็ก/กลาง/ใหญ่`,
    !!r && d(r.sL, r.vL) && d(r.sR, r.zR),
    JSON.stringify(r && { sL: r.sL, vL: r.vL, sR: r.sR, zR: r.zR }),
  );
  check(
    `จอ ${w} × ${h} ปุ่มเรียงชิดขวาสุด ขอบซ้ายตรงกลุ่มปกตั้ง/ปกนอน กว้างพอไม่ตัดชื่อ`,
    !!r && d(r.soL, r.oL) && d(r.soR, r.rowR) && r.soW >= 110,
    JSON.stringify(r && { soL: r.soL, oL: r.oL, soR: r.soR, rowR: r.rowR, soW: r.soW }),
  );
  await p.close();
}
await b.close();
console.log(`\nผ่าน ${pass} ไม่ผ่าน ${fail}`);
process.exit(fail ? 1 : 0);
