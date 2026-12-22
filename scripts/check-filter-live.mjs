// กดชื่อนักแสดงในแผงรายละเอียดเพื่อกรอง กดซ้ำเลิกกรอง (BUGS ข้อ 1026) กับชื่อญี่ปุ่นบรรทัดสอง (BUGS ข้อ 1025) · โปรแกรมจริงที่เปิดอยู่
// node scripts/check-filter-live.mjs [ไฟล์ภาพปุ่มชื่อ]
import { writeFileSync } from "node:fs";
import { connect } from "./lib/cdp-client.mjs";
const c = await connect({ guard: false });
let bad = 0;
const check = (name, ok, got) => {
  if (!ok) bad++;
  console.log(`${ok ? "✅" : "❌"} ${name}  ${JSON.stringify(got)}`);
};
const js = async (code) =>
  JSON.parse(
    await c.evaluate(
      `(async () => JSON.stringify(await (async () => { const W = (ms) => new Promise((r) => setTimeout(r, ms)), w = [...document.querySelectorAll('[data-pageslot="adult"] .shelfwrap')].find((x) => x.clientHeight), d = document.querySelector('[data-pageslot="adult"] [data-detail]'), chip = d?.querySelector('[data-jav-chip-act]'); ${code} })()))()`,
    ),
  );
await js(`document.querySelector('button.nav[aria-label="คลังหนังผู้ใหญ่"]').click(); await W(700); return 0;`);
const had = await js(`return !!d;`);
// เลือกเรื่องแรกที่ปุ่มชื่อมีชื่อญี่ปุ่น
await js(
  `w.scrollTop = 0; await W(300); for (const b of [...w.querySelectorAll('.book[data-mid]')].slice(0, 12)) { b.click(); await W(250); if (document.querySelector('[data-pageslot="adult"] [data-detail] [data-jav-chip-kanji]')) break; if (b.getAttribute('aria-pressed') === 'true') continue; } return 0;`,
);
const two = await js(
  `const a = chip.querySelector('.javchip-l1').getBoundingClientRect(), k = chip.closest('.javchip').querySelector('[data-jav-chip-kanji]'), z = k?.getBoundingClientRect(); return { มีคันจิ: !!k, อยู่ใต้ชื่อ: !!z && z.top >= a.bottom - 1, โดนตัด: !!k && k.scrollWidth > k.clientWidth + 1, ชิดซ้ายตรงกัน: !!z && Math.abs(z.left - a.left) < 1, สูงปุ่ม: Math.round(chip.closest('.javchip').getBoundingClientRect().height) };`,
);
check("ชื่อญี่ปุ่นอยู่บรรทัดสอง เห็นครบไม่โดนตัด ชิดซ้ายตรงกับชื่อบน", two.มีคันจิ && two.อยู่ใต้ชื่อ && !two.โดนตัด && two.ชิดซ้ายตรงกัน, two);
if (process.argv[2]) {
  const [x, y, w, h] = await js(
    `const r = chip.closest('.javacts').getBoundingClientRect(); return [r.left - 6, r.top - 4, r.width + 12, r.height + 8];`,
  );
  writeFileSync(
    process.argv[2],
    Buffer.from(
      (await c.send("Page.captureScreenshot", { format: "png", clip: { x, y, width: w, height: h, scale: 1 } })).data,
      "base64",
    ),
  );
}
const tap = () =>
  js(`const t0 = performance.now(); chip.click(); await new Promise((r) => requestAnimationFrame(() => { const h = new MessageChannel(); h.port1.onmessage = r; h.port2.postMessage(0); })); const paint = Math.round(performance.now() - t0), log = [];
  // ใบแรกของแต่ละแถว แถวยาวไม่เท่ากันเฉลี่ยทั้งแถวเทียบกันไม่ได้
  const rows = () => { const b = w.getBoundingClientRect(), g = new Map(); for (const e of w.querySelectorAll('.book[data-mid]')) { const r = e.getBoundingClientRect(); if (r.top < b.bottom - 30 && r.bottom > b.top) { const k = e.offsetTop; (g.get(k) ?? g.set(k, []).get(k)).push(+getComputedStyle(e).opacity); } } return [...g].sort((a, z) => a[0] - z[0]).map(([, l]) => +l[0].toFixed(2)); };
  for (let i = 0; i < 80; i++) { log.push(rows()); await new Promise((r) => requestAnimationFrame(r)); }
  await W(600); return { paint, log, จบ: rows(), เรื่อง: Number(document.querySelector('.shelfhead')?.innerText.match(/\\d[\\d,]*/)?.[0].replace(',', '') ?? 0) };`);
const on = [],
  off = [];
let last;
for (let i = 0; i < 4; i++) {
  on.push((await tap()).paint);
  last = await tap();
  off.push(last.paint);
}
const mid = (l) => [...l].sort((a, b) => a - b)[l.length >> 1];
check("กดกรองกับเลิกกรองขึ้นจอภายใน 150 ms", mid(on) < 150 && mid(off) < 150, { กรอง: on, เลิกกรอง: off });
const many = last.log.filter((l) => l.length > 1),
  order = many.every((l) => l.every((v, i) => !i || v <= l[i - 1] + 0.02)),
  faded = many.some((l) => l.at(-1) < 0.5 && l[0] > l.at(-1));
check("เลิกกรองแล้วปกลอยขึ้นไล่จากแถวบนลงล่าง ขึ้นครบ", order && faded && last.จบ.length > 1 && last.จบ.every((v) => v === 1), {
  แถว: last.จบ,
  ตัวอย่างเฟรม: many.filter((_, i) => i % 12 === 0).slice(0, 5),
});
if (!had) await js(`d?.querySelector('[data-detailclose]').click(); return 0;`);
console.log(bad ? `\nตก ${bad} ข้อ` : "\nผ่านครบ");
process.exit(bad ? 1 : 0);
