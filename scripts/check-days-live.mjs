// คลังหนังผู้ใหญ่แบ่งตามวันวางขาย กับแถบปีขวามือ (BUGS ข้อ 1024 1024.1) · กดในโปรแกรมจริงที่เปิดอยู่ เทียบกับข้อมูลจริงทุกเรื่อง
// สลับสวิตช์แล้วคืนค่าเดิมให้ · node scripts/check-days-live.mjs [ไฟล์ภาพแถบปี] ถ่ายเฉพาะแถบขวาแคบ ๆ
import { writeFileSync } from "node:fs";
import { connect, sleep } from "./lib/cdp-client.mjs";
const c = await connect(); // เปลี่ยนมุมมอง ตัวเฝ้าคืนให้ตอนจบ
let bad = 0;
const check = (name, ok, got) => {
  if (!ok) bad++;
  console.log(`${ok ? "✅" : "❌"} ${name}  ${JSON.stringify(got)}`);
};
const js = async (code) =>
  JSON.parse(
    await c.evaluate(
      `(async () => JSON.stringify(await (async () => { const W = (ms) => new Promise((r) => setTimeout(r, ms)), w = [...document.querySelectorAll('[data-pageslot="adult"] .shelfwrap')].find((x) => x.clientHeight), s = w?.querySelector('[data-shelf]'), rail = document.querySelector('[data-yrail]'); ${code} })()))()`,
    ),
  );
const wheel = async (dy) => {
  const [x, y] = await js(`const r = w.getBoundingClientRect(); return [r.left + 300, r.top + r.height / 2];`);
  await c.send("Input.dispatchMouseEvent", { type: "mouseWheel", x, y, deltaX: 0, deltaY: dy });
};

await js(
  `document.querySelector('button.nav[aria-label="คลังหนังผู้ใหญ่"]').click(); await W(700); document.querySelector('[data-pageslot="adult"] [data-detailclose]')?.click(); await W(300); [...document.querySelectorAll('.shelfhead .seg button')].find((b) => b.offsetParent && b.textContent.includes('ภาพปก'))?.click(); await W(1500); return 0;`,
);
// ปุ่มอยู่ในแผงเพิ่มเติม (BUGS ข้อ 1404) เปิดแผงก่อนอ่านหรือกด แล้วปิด
const MORE = `const more = async (on) => { const b = document.querySelector('[data-jav-more]'); if ((b.ariaExpanded === 'true') !== on) { b.click(); await W(200); } };`;
const was = await js(
    `${MORE} await more(true); const v = document.querySelector('[data-jav-byday]').getAttribute('aria-pressed') === 'true'; await more(false); return v;`,
  ),
  flip = (on) =>
    js(
      `${MORE} await more(true); const b = document.querySelector('[data-jav-byday]'); if ((b.getAttribute('aria-pressed') === 'true') !== ${on}) b.click(); await more(false); await W(500); return 0;`,
    );
await flip(true);

// ① ไล่ทั้งคลัง ทุกการ์ดต้องอยู่ใต้หัวข้อวันของตัวเอง
const all =
  await js(`const meta = new Map((await window.__TAURI_INTERNALS__.invoke('jav_meta_list')).map((m) => [m.movieId, m.releaseDate])), M = ['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];
  const seenFar = (e) => { const r = e.getBoundingClientRect(), b = w.getBoundingClientRect(); return r.bottom > b.top + 1 && r.top < b.bottom - 1; }; const seen = new Map(), wrong = [], heads = new Map(), H = new Set(); let blank = 0; w.scrollTop = 0; await W(300); const len0 = w.scrollHeight;
  for (let y = 0; y < w.scrollHeight; y += w.clientHeight * 0.8) { w.scrollTop = y; await W(40); let day = null, far = false, b = w.getBoundingClientRect();
    for (const e of s.children) { if (e.matches('.shelf-day')) { day = e.firstChild.textContent; heads.set(day, parseInt(e.querySelector('.small').textContent)); H.add(e.offsetHeight); }
      else if (e.dataset.mid) { const d = meta.get(e.dataset.mid) ?? ''; if (day) { seen.set(e.dataset.mid, day); const [Y, m, D] = d.split('-').map(Number); if (d && !['วันนี้', 'เมื่อวานนี้'].includes(day) && !day.endsWith(D + ' ' + M[m - 1] + ' ' + Y)) wrong.push([e.dataset.movie, day, d]); } }
      else if (e.hasAttribute('data-far')) { day = null; if (seenFar(e)) far = true; } } if (far) { await W(150); if ([...s.children].some((e) => e.hasAttribute('data-far') && seenFar(e))) blank++; } }
  const days = [...s.querySelectorAll('[data-rowend][data-day]')].map((e) => e.dataset.day), order = days.filter(Boolean);
  const len1 = w.scrollHeight; w.scrollTop = 0; await W(200);
  return { เรื่องที่เห็นใต้หัวข้อ: seen.size, อยู่ผิดวัน: wrong.slice(0, 3), หัวข้อ: heads.size, วันทั้งหมด: days.length, รวมเลขหัวข้อ: [...heads.values()].reduce((a, b) => a + b, 0), ใหม่ไปเก่า: order.every((d, i) => !i || d < order[i - 1]), หัวข้อสูง: [...H], แถวว่าง: blank, ยาว: [len0, len1], ในคลัง: Number(document.querySelector('button.nav[aria-label="คลังหนังผู้ใหญ่"]').textContent.replace(/\\D/g, '')) };`);
check(
  "ทุกเรื่องอยู่ใต้วันวางขายของตัวเอง ครบทั้งคลัง",
  all.เรื่องที่เห็นใต้หัวข้อ > 0 && !all.อยู่ผิดวัน.length && all.หัวข้อ === all.วันทั้งหมด && all.รวมเลขหัวข้อ === all.ในคลัง,
  all,
);
check(
  "เรียงใหม่ไปเก่า หัวข้อสูง 48 ไม่มีแถวว่าง แถบเลื่อนยาวใกล้จริง",
  all.ใหม่ไปเก่า && all.หัวข้อสูง.join() === "48" && !all.แถวว่าง && Math.abs(all.ยาว[0] - all.ยาว[1]) / all.ยาว[1] < 0.03,
  { ยาว: all.ยาว, ใหม่ไปเก่า: all.ใหม่ไปเก่า, หัวข้อสูง: all.หัวข้อสูง, แถวว่าง: all.แถวว่าง },
);

// ② แถบปี · รอบไล่คลังข้างบนเพิ่งเลื่อน รอให้แถบหายก่อน
await sleep(2100);
const calm = await js(`return +getComputedStyle(rail).opacity;`);
await wheel(300);
await sleep(350);
const up = await js(
  `const r = rail.getBoundingClientRect(), y = [...rail.querySelectorAll('.yrail-y')].map((e) => e.getBoundingClientRect()); return { ทึบ: +getComputedStyle(rail).opacity, ปี: [...rail.querySelectorAll('.yrail-y')].map((e) => e.textContent), จุด: rail.querySelectorAll('.yrail-m').length, ป้าย: rail.querySelector('.yrail-now').textContent, ทับกัน: y.filter((a, i) => i && a.top < y[i - 1].bottom - 0.5).length, พ้นแถบเลื่อน: r.right <= w.getBoundingClientRect().right - 10 };`,
);
if (process.argv[2]) {
  const [x, y, h] = await js(`const r = w.getBoundingClientRect(); return [r.right - 74, r.top, r.height];`);
  writeFileSync(
    process.argv[2],
    Buffer.from(
      (await c.send("Page.captureScreenshot", { format: "png", clip: { x, y, width: 74, height: h, scale: 1 } })).data,
      "base64",
    ),
  );
}
await sleep(2100);
const gone = await js(
  `return { ทึบ: +getComputedStyle(rail).opacity, กดโดน: !!document.elementFromPoint(rail.getBoundingClientRect().right - 8, rail.getBoundingClientRect().top + 60)?.closest('[data-yrail]') };`,
);
check("แถบปีซ่อนอยู่ เลื่อนแล้วขึ้น หยุดสักพักหาย ตอนหายไม่บังการ์ด", calm === 0 && up.ทึบ === 1 && gone.ทึบ === 0 && !gone.กดโดน, {
  calm,
  up,
  gone,
});
check("เลขปีครบ ไม่ทับกัน ไม่ทับแถบเลื่อน มีป้ายเดือน", up.ปี.length > 1 && !up.ทับกัน && up.พ้นแถบเลื่อน && /\d{4}/.test(up.ป้าย), up);

// ③ กดปี กับลาก ด้วยเมาส์จริง
await wheel(200);
await sleep(200);
const to = await js(
  `const l = [...rail.querySelectorAll('.yrail-y')], e = l[1], r = e.getBoundingClientRect(); return { ปี: e.textContent, x: r.left + r.width / 2, y: r.top + r.height / 2 };`,
);
const mouse = (type, x, y, buttons) =>
  c.send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons, clickCount: 1 });
await mouse("mousePressed", to.x, to.y, 1);
await mouse("mouseReleased", to.x, to.y, 0);
await sleep(400);
const landed = await js(
  `const b = w.getBoundingClientRect(), h = [...s.querySelectorAll('.shelf-day')].find((e) => e.getBoundingClientRect().bottom > b.top + 1); return { หัวข้อบนสุด: h?.firstChild.textContent, สุดคลัง: w.scrollTop + w.clientHeight >= w.scrollHeight - 2 };`,
);
check("กดเลขปีแล้วไปถึงปีนั้น", landed.หัวข้อบนสุด?.endsWith(to.ปี) || landed.สุดคลัง, { กด: to.ปี, ...landed });
const g = await js(`const r = rail.getBoundingClientRect(); return { x: r.right - 6, top: r.top, h: r.height };`);
await mouse("mousePressed", g.x, g.top + g.h * 0.2, 1);
for (const k of [0.3, 0.5, 0.7]) await mouse("mouseMoved", g.x, g.top + g.h * k, 1);
await sleep(150);
const at = await js(`return w.scrollTop / (w.scrollHeight - w.clientHeight);`);
await mouse("mouseReleased", g.x, g.top + g.h * 0.7, 0);
check("ลากแถบปีแล้วคลังเลื่อนตาม", Math.abs(at - 0.7) < 0.03, +at.toFixed(3));

// ④ สวิตช์สองที่ ค่าเดียวกัน
await js(`w.scrollTop = 0; return 0;`);
await flip(false);
const off = await js(
  `return { หัวข้อ: s.querySelectorAll('.shelf-day').length, แถบ: !!document.querySelector('[data-yrail]') };`,
);
const set =
  await js(`${MORE} document.querySelector('button.nav[aria-label="ตั้งค่า"]').click(); await W(500); const nav = document.querySelector('[data-setnav="adult"]'), old = document.querySelector('[data-setnav].on')?.dataset.setnav; nav.click(); await W(500);
  const b = [...document.querySelectorAll('[data-set-adult] [role="switch"]')].find((x) => x.ariaLabel === 'แยกคลังตามวันวางขาย'), a = b?.getAttribute('aria-checked'); b?.click(); await W(200); const z = b?.getAttribute('aria-checked');
  if (old) document.querySelector('[data-setnav="' + old + '"]').click(); document.querySelector('button.nav[aria-label="คลังหนังผู้ใหญ่"]').click(); await W(600);
  await more(true);
  return { ในหน้าตั้งค่า: [a, z], ปุ่มบนคลัง: document.querySelector('[data-jav-byday]').getAttribute('aria-pressed'), หัวข้อ: document.querySelectorAll('[data-javgrid] .shelf-day').length };`);
check(
  "ปิดแล้วไม่มีหัวข้อ เปิดจากหน้าตั้งค่าแล้วคลังเปลี่ยนตาม",
  !off.หัวข้อ && !off.แถบ && set.ในหน้าตั้งค่า.join() === "false,true" && set.ปุ่มบนคลัง === "true" && set.หัวข้อ > 0,
  { off, set },
);
await flip(was);
const bar = await js(
  `const r = [...document.querySelectorAll('[data-jav-bar] > *')].filter((e) => e.getClientRects().length).map((e) => Math.round(e.getBoundingClientRect().top)); return { แถว: new Set(r).size, จอ: innerWidth };`,
);
check("แถบตัวกรองจอนี้ยังอยู่แถวเดียว", bar.จอ < 2400 || bar.แถว === 1, bar);
console.log(bad ? `\nตก ${bad} ข้อ` : "\nผ่านครบ");
process.exit(bad ? 1 : 0);
