// ตรวจในโปรแกรมจริงว่าชั้นหนังผู้ใหญ่พับแถวที่วาดเกินเก็บเอง (BUGS ข้อ 1441.2)
// Windows เปลี่ยนขนาดหน้าต่างเองเป็นพัก ๆ จำนวนปกต่อแถวสลับไปมา ชั้นเคยวาดเพิ่มรอบละแถวจนครบทั้งคลัง · ตัวนี้สลับความกว้าง 40 รอบแล้วนับแถว
import { connect, sleep } from "./lib/cdp-client.mjs";

const c = await connect();
let bad = 0;
const check = (name, ok, got) => {
  if (!ok) bad++;
  console.log(`${ok ? "✅" : "❌"} ${name}  ${JSON.stringify(got)}`);
};
const rows = () =>
  c.evaluate(`(() => {
    const g = document.querySelector("[data-javgrid]"), all = g.querySelectorAll("[data-rowend]"),
      box = g.closest(".shelfwrap").getBoundingClientRect();
    const seen = [...all].filter((e) => { const r = e.getBoundingClientRect(); return r.bottom > box.top && r.top < box.bottom; });
    return { วาด: all.length - g.querySelectorAll("[data-far]").length, ทั้งหมด: all.length, ว่างบนจอ: seen.filter((e) => e.hasAttribute("data-far")).length };
  })()`);
const width = async (w, ms) => {
  await c.send("Emulation.setDeviceMetricsOverride", { width: w, height: 1383, deviceScaleFactor: 1, mobile: false });
  await sleep(ms);
};
const scroll = (js) =>
  c.evaluate(`(() => { const s = document.querySelector("[data-javgrid]").closest(".shelfwrap"); ${js} })()`);

await c.evaluate(`document.querySelector('button.nav[aria-label="คลังหนังผู้ใหญ่"]').click()`);
await sleep(1200);
try {
  await scroll("s.scrollTop = 0");
  await width(2544, 700);
  const first = await rows();
  for (let i = 0; i < 40; i++) await width(i % 2 ? 2544 : 2330, 220);
  await sleep(500);
  const after = await rows();
  check("สลับความกว้าง 40 รอบ จำนวนแถวที่วาดไม่สะสม", after.วาด <= Math.max(first.วาด, 12) + 4, { first, after });
  check("แถวบนจอมีปกครบ", after.ว่างบนจอ === 0, after);
  // เลื่อนลงทีละครึ่งจอ แถวข้างหลังต้องพับ แถวบนจอต้องไม่ว่าง
  let empty = 0;
  for (let i = 0; i < 20; i++) {
    await scroll("s.scrollTop += s.clientHeight / 2");
    await sleep(60);
    empty += (await rows()).ว่างบนจอ;
  }
  await sleep(500);
  const deep = await rows();
  check("เลื่อนลงแล้วไม่เห็นแถวว่าง และแถวที่ผ่านมาพับเก็บ", empty === 0 && deep.วาด <= 20, { empty, deep });
} finally {
  await scroll("s.scrollTop = 0");
  await c.send("Emulation.clearDeviceMetricsOverride");
}
console.log(bad ? `ตก ${bad} ข้อ` : "ผ่านทุกข้อ");
process.exit(bad ? 1 : 0);
