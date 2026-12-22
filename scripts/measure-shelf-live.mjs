// จับเวลาบนโปรแกรมจริง เข้าเมนูคลังหนังผู้ใหญ่ กับเปิดปิดแผงรายละเอียด (BUGS ข้อ 1012.1 1012.3)
// node scripts/measure-shelf-live.mjs [จำนวนรอบ] · กดในโปรแกรมที่เปิดอยู่ ใช้ตอนไม่มีใครใช้หน้าต่าง · ไม่เขียนอะไร กลับหน้าเดิมให้
import { connect, sleep } from "./lib/cdp-client.mjs";
const rounds = Number(process.argv[2] ?? 5),
  c = await connect({ guard: false });
/** กดแล้วรอเฟรมแรกที่ขึ้นจอ กับเฟรมช้าสุดใน 700 ms */
const tap = async (find) =>
  JSON.parse(
    await c.evaluate(`(async () => {
    const t = ${find};
    if (!t) return JSON.stringify({ หาไม่เจอ: true });
    const t0 = performance.now();
    t.click();
    await new Promise((r) => requestAnimationFrame(() => { const h = new MessageChannel(); h.port1.onmessage = r; h.port2.postMessage(0); }));
    const paint = performance.now() - t0;
    let gap = 0, last = performance.now(), stop = false;
    const beat = () => { const n = performance.now(); gap = Math.max(gap, n - last); last = n; if (!stop) requestAnimationFrame(beat); };
    beat();
    await new Promise((r) => setTimeout(r, 700));
    stop = true;
    return JSON.stringify({ paint: Math.round(paint), gap: Math.round(gap) });
  })()`),
  );
const nav = (l) => `document.querySelector('button.nav[aria-label="${l}"]')`,
  live = `[...document.querySelectorAll('[data-pageslot="adult"] .shelfwrap')].find((w) => w.clientHeight)`,
  book = `(() => { const w = ${live}, b = w.getBoundingClientRect(); return [...w.querySelectorAll('.book[data-mid]')].filter((x) => { const r = x.getBoundingClientRect(); return r.top >= b.top && r.bottom <= b.bottom; })[3]; })()`,
  shut = `[...document.querySelectorAll('[data-pageslot="adult"] button')].find((x) => x.getClientRects().length && /^ปิด/.test(x.getAttribute('aria-label') ?? x.title ?? ''))`;
const was = await c.evaluate(`document.querySelector('button.nav.on')?.getAttribute('aria-label') ?? 'คลังหนังผู้ใหญ่'`);
const out = { เข้าเมนู: [], เปิดแผง: [], ปิดแผง: [], กลางคลังเปิดแผง: [], กลางคลังปิดแผง: [] };
await tap(nav("คลังหนังผู้ใหญ่"));
if (await c.evaluate(`!!${shut}`)) await tap(shut);
for (let i = 0; i < rounds; i++) {
  await tap(nav("ชั้นวางหนัง"));
  out.เข้าเมนู.push(await tap(nav("คลังหนังผู้ใหญ่")));
  out.เปิดแผง.push(await tap(book));
  out.ปิดแผง.push(await tap(shut));
}
const top = await c.evaluate(`${live}.scrollTop`);
await c.evaluate(`{ const w = ${live}; w.scrollTop = w.scrollHeight / 2; }`);
await sleep(900);
for (let i = 0; i < rounds; i++) {
  out.กลางคลังเปิดแผง.push(await tap(book));
  out.กลางคลังปิดแผง.push(await tap(shut));
}
await c.evaluate(`${live}.scrollTop = ${top}`);
if (was !== "คลังหนังผู้ใหญ่") await tap(nav(was));
await sleep(100);
const mid = (l) => [...l].sort((a, b) => a - b)[l.length >> 1];
for (const [k, l] of Object.entries(out))
  console.log(
    `${k}  ภาพแรกขึ้น ${mid(l.map((x) => x.paint))} ms  เฟรมช้าสุดหลังจากนั้น ${mid(l.map((x) => x.gap))} ms  ทุกรอบ ${l.map((x) => (x.หาไม่เจอ ? "หาไม่เจอ" : x.paint)).join(" ")}`,
  );
console.log(
  await c.evaluate(
    `(() => { const w = ${live}; return w ? 'จอ ' + innerWidth + 'x' + innerHeight + ' การ์ดที่วาด ' + w.querySelectorAll('.book').length : ''; })()`,
  ),
);
process.exit(0);
