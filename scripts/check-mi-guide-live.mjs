// คู่มือ MediaInfo กับปุ่ม ⓘ ในหน้าข้อมูลไฟล์ (BUGS ข้อ 1038) · โปรแกรมจริงที่เปิดอยู่
// node scripts/check-mi-guide-live.mjs <ไฟล์หนังทดสอบที่เข้ารหัสด้วย x264> [ไฟล์ภาพ]
// รายชื่อช่องที่ต้องมีคำอธิบายอยู่ scripts/lib/mi-labels.json มาจากซอร์ส MediaInfoLib 26.12 (ช่องที่ MediaInfo แสดงบนจอ) อัปเดต MediaInfo แล้วทำรายชื่อใหม่
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { connect } from "./lib/cdp-client.mjs";
let bad = 0;
const check = (name, ok, got) => {
  if (!ok) bad++;
  console.log(`${ok ? "✅" : "❌"} ${name}  ${JSON.stringify(got)}`);
};
const J = (f) => JSON.parse(readFileSync(f, "utf8")),
  G = (n) => J(`src/lib/miWiki/${n}.json`),
  field = ["common", "file", "video", "color", "audio", "text", "other", "title", "people", "dates"].map(G),
  all = [...field, G("x264"), G("x265")];
const have = new Set(field.flatMap((g) => g.items.map((i) => i.k))),
  miss = J("scripts/lib/mi-labels.json").filter((k) => !have.has(k));
check("ทุกช่องในซอร์ส MediaInfo มีคำอธิบายในคู่มือ", !miss.length, { ช่อง: have.size, ขาด: miss });
const odd = all.flatMap((g) =>
  g.items
    .filter((i) => !/[ก-๙]/.test(i.w) || / · /.test(i.w + (i.t ?? "")) || g.items.filter((x) => x.k === i.k).length > 1)
    .map((i) => `${g.id} ${i.k}`),
);
check("คำอธิบายเป็นภาษาไทยทุกหัวข้อ ไม่มีจุดกลางคั่น ชื่อไม่ซ้ำในหมวดเดียวกัน", !odd.length, odd);

const file = process.argv[2] && resolve(process.argv[2]);
if (!file) {
  console.log("➖ ไม่ได้ส่งไฟล์ทดสอบ ข้ามส่วนที่เปิดในโปรแกรม");
  process.exit(bad ? 1 : 0);
}
const c = await connect({ guard: false });
const js = async (code) =>
  JSON.parse(
    await c.evaluate(
      `(async () => JSON.stringify(await (async () => { const W = (ms) => new Promise((r) => setTimeout(r, ms)), $ = (s) => document.querySelector(s), A = (s) => [...document.querySelectorAll(s)], until = async (f) => { for (let i = 0; i < 150; i++) { if (f()) return true; await W(40); } return false; }, nav = async (t) => { $('button.nav[aria-label="' + t + '"]').click(); await W(400); }; ${code} })()))()`,
    ),
  );
await js(
  `await nav('MediaInfo'); window.__miOpen(${JSON.stringify(file)}); return await until(() => $('[data-mi] .mih button'));`,
);
const page = await js(
  `const out = []; for (const e of $('[data-mi]').children) { const b = e.querySelector('.mih button'); b?.click(); await until(() => $('.infotip')?.innerText.trim()); const t = $('.infotip')?.innerText ?? ''; const rows = [...e.querySelectorAll('.mir')].map((r) => r.children[0].innerText); out.push({ หมวด: e.querySelector('.mih').innerText.trim(), แถว: rows.length, กล่องขาด: rows.filter((k) => !t.includes(k)), กดไม่ได้: [...e.querySelectorAll('.mir')].filter((r) => !r.querySelector('[data-mi-key]')).length }); b?.click(); await W(40); } return out;`,
);
check(
  "ทุกหมวดมีปุ่ม ⓘ อธิบายครบทุกบรรทัด และกดชื่อช่องไปคู่มือได้",
  page.length >= 2 && page.every((x) => x.แถว && !x.กล่องขาด.length && (x.หมวด === "Menu" || !x.กดไม่ได้)),
  page,
);
const tipw = await js(
  `const b = $('[data-mi] .mih button'); b.click(); await until(() => $('.infotip')?.innerText.trim()); await W(100); const t = $('.infotip'), r = t.getBoundingClientRect(), end = Math.max(...[...t.querySelectorAll('*')].filter((e) => !e.children.length && e.innerText?.trim()).map((e) => { const g = document.createRange(); g.selectNodeContents(e); return g.getBoundingClientRect().right; }).filter((x) => x < r.right - 30)); b.click(); return { กว้าง: Math.round(r.width), ว่างขวา: Math.round(r.right - end), พ้นจอ: r.right > innerWidth };`,
);
check("กล่อง ⓘ กว้างเท่าบรรทัดที่ยาวสุด ไม่เหลือที่ว่างขวา", tipw.ว่างขวา < 60 && !tipw.พ้นจอ, tipw);
// กล่อง ⓘ ห้ามทับชื่อช่อง ทั้งของหมวดที่กดและหมวดอื่น (ข้อ 1038.6)
const COVER = `const out = []; for (const h of A('[data-mi] .mih')) { h.scrollIntoView({ block: 'center' }); await W(60); const b = h.querySelector('button'); b.click(); await until(() => $('.infotip')?.innerText.trim()); await W(60); const bar = $('[data-info-page]').getBoundingClientRect().top + parseFloat($('[data-info-page]').style.getPropertyValue('--mi-top')) - 12, t = $('.infotip').getBoundingClientRect(); const on = A('[data-mi] .mir > span:first-child').filter((k) => { const g = document.createRange(); g.selectNodeContents(k); const r = g.getBoundingClientRect(); return r.right > t.left && r.left < t.right && r.bottom > t.top && r.top < t.bottom; }); out.push({ หมวด: h.innerText.trim(), ทับ: on.length, ทับแถบบน: t.top < bar, กว้าง: Math.round(t.width), พ้นจอ: t.right > innerWidth || t.bottom > innerHeight || t.top < 0 }); b.click(); await W(60); } return out;`;
const cover = { จอเต็ม: await js(COVER) };
await c.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
cover.จอเล็ก = await js(`await W(400); ${COVER}`);
await c.send("Emulation.clearDeviceMetricsOverride");
await js(`await W(400); return 1;`);
check(
  "กล่อง ⓘ ไม่ทับชื่อช่องสักบรรทัด ไม่ทับแถบชื่อไฟล์ ไม่พ้นจอ ทั้งจอเต็มกับ 1280 × 800",
  [...cover.จอเต็ม, ...cover.จอเล็ก].every((x) => !x.ทับ && !x.ทับแถบบน && !x.พ้นจอ),
  cover,
);
// ผลเทียบค่า hash ที่วาง คิดจากค่าที่คำนวณล่าสุดเสมอ ลบค่าที่วางแล้วผลต้องหาย (FileInfoPage.tsx)
const hash = await js(
  `const box = $('[data-hash]'), b = box.querySelector('[data-hash-start]'); if (!box.querySelector('.hrow')) b.click(); await until(() => box.querySelector('.hrow')); const v = [...box.querySelectorAll('.hrow')].find((r) => r.querySelector('.halg').innerText === 'SHA-256').querySelector('.hval').innerText.trim(), i = box.querySelector('input:not([type=checkbox])'), put = async (t) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, t); i.dispatchEvent(new Event('input', { bubbles: true })); await W(400); return box.innerText; }, none = await put(''), good = await put(v), bad = await put(v.slice(0, -2) + (v.endsWith('00') ? '11' : '00')), clear = await put(''); return { ยาว: v.length, ตรง: good !== none && !/ไม่ตรง/.test(good), ไม่ตรง: /ไม่ตรง/.test(bad), ลบแล้วหาย: clear === none };`,
);
check("วางค่า hash ตรงกับไม่ตรงบอกถูก ลบค่าแล้วผลหาย", hash.ยาว === 64 && hash.ตรง && hash.ไม่ตรง && hash.ลบแล้วหาย, hash);
const one = await js(
  `const r = A('[data-mi] [data-mi-key="Frame rate"]').at(-1), v = r.closest('.mir').children[2].innerText; r.click(); await until(() => $('[data-miguide]')?.checkVisibility() && $('[data-wk="Frame rate"]')); await W(300); const e = $('[data-wk="Frame rate"]'), p = $('[data-miguide]').getBoundingClientRect(), y = e.getBoundingClientRect(); return { เมนู: $('button.nav.on').getAttribute('aria-label'), เห็นหัวข้อ: y.top >= p.top && y.bottom <= p.bottom, ป้าย: e.querySelector('[data-wnow]')?.innerText, ค่า: v };`,
);
check("กดชื่อช่องแล้วไปคู่มือตรงหัวข้อ มีป้ายค่าของไฟล์นั้น", one.เมนู === "คู่มือ MediaInfo" && one.เห็นหัวข้อ && one.ป้าย === one.ค่า, one);
const enc = await js(
  `await nav('MediaInfo'); const r = $('[data-mi] [data-mi-key="Encoding settings"]'); if (!r) return null; const v = r.closest('.mir').children[2].innerText.split(' / ').map((x) => x.trim().split('=')[0]); r.click(); await until(() => $('[data-wsec="x264"]')); await W(200); const k = A('[data-wsec="x264"] [data-wk]'); return { ค่าในไฟล์: v.length, มีป้าย: k.filter((x) => x.querySelector('[data-wnow]')).length, ขาด: v.filter((x) => !k.some((y) => y.dataset.wk === x)) };`,
);
check(
  "กด Encoding settings แล้วเปิดหมวด x264 ทุกค่ามีคำอธิบายกับป้าย",
  !!enc && !enc.ขาด.length && enc.มีป้าย === enc.ค่าในไฟล์,
  enc,
);
const find = await js(
  `const i = $('.wk-nav input'), set = async (t) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, t); i.dispatchEvent(new Event('input', { bubbles: true })); await W(200); }; await set('HDR10'); const a = A('[data-wk]').length, g = A('[data-wsec]').length; await set('ไม่มีคำนี้แน่'); const none = !!$('.wk-none'); await set(''); $('[data-wfile] button').click(); await W(150); return { เจอ: a, หมวด: g, ไม่เจอบอก: none, เลิกเทียบแล้วป้ายหาย: !$('[data-wnow]') && !$('[data-wfile]') };`,
);
check(
  "ค้นได้ทุกหมวดพร้อมกัน ไม่เจอบอกตรง ๆ เลิกเทียบกับไฟล์แล้วป้ายหาย",
  find.เจอ > 1 && find.หมวด > 1 && find.ไม่เจอบอก && find.เลิกเทียบแล้วป้ายหาย,
  find,
);
// เส้นแบ่งเหมือนหน้าตั้งค่า (ข้อ 1038.4) เส้นตั้งคั่นหมวดยาวเต็มหน้า เส้นนอนใต้ชื่อหน้าชนเส้นตั้ง
const LINES = (root) =>
  `(() => { const r = $('${root}'), n = r.querySelector('.setnav'), h = [...r.querySelectorAll('.setcard > h3')].find((x) => x.checkVisibility()), a = n.getBoundingClientRect(), b = h.getBoundingClientRect(), p = r.closest('.pagewrap').getBoundingClientRect(); return { ตั้ง: getComputedStyle(n).borderRight, นอน: getComputedStyle(h).borderBottom, เต็มสูง: a.top <= p.top + 1 && a.bottom >= p.bottom - 1, ชนกัน: Math.round(b.left - a.right), ถึงขอบขวา: Math.round(p.right - b.right), ระดับเส้น: Math.round(b.bottom - p.top) }; })()`;
const mine = await js(`return ${LINES("[data-miguide]")};`),
  theirs = await js(
    `await nav('ตั้งค่า'); await W(300); const was = $('.setnav-b.on[data-setnav]'); $('[data-setnav="folders"], .setnav-b[data-setnav]').click(); await W(400); const x = ${LINES("[data-settingsscroll]")}; was?.click(); await W(200); await nav('คู่มือ MediaInfo'); return x;`,
  );
check(
  "เส้นตั้งกับเส้นนอนตรงกับหน้าตั้งค่าทุกค่า",
  mine.เต็มสูง && mine.ชนกัน === 0 && mine.ถึงขอบขวา === 0 && JSON.stringify(mine) === JSON.stringify(theirs),
  { คู่มือ: mine, ตั้งค่า: theirs },
);
const icons = await js(
  `const b = A('.wk-nav [data-wg]'), s = b.map((x) => x.querySelector('svg')?.getBoundingClientRect()), like = $('[data-setnav] svg').getAttribute('width'); return { หมวด: b.length, ไม่มีไอคอน: b.filter((x) => !x.querySelector('svg')).map((x) => x.dataset.wg), ขนาด: [...new Set(b.map((x) => x.querySelector('svg')?.getAttribute('width')))], ตั้งค่า: like, แนวซ้าย: new Set(s.map((r) => Math.round(r?.left))).size, ตกบรรทัด: b.filter((x) => x.scrollWidth > x.clientWidth || x.querySelector('span:not(:has(svg))').getClientRects().length > 1).length };`,
);
check(
  "ทุกหมวดมีไอคอน ขนาดเท่าหน้าตั้งค่า เรียงแนวเดียวกัน ชื่อไม่ตกบรรทัด",
  icons.หมวด === 12 &&
    !icons.ไม่มีไอคอน.length &&
    icons.ขนาด.length === 1 &&
    icons.ขนาด[0] === icons.ตั้งค่า &&
    icons.แนวซ้าย === 1 &&
    !icons.ตกบรรทัด,
  icons,
);
const long = await js(
  `$('[data-wg="x265"]').click(); await W(400); const p = $('[data-miguide]'), all = () => A('[data-wsec="x265"] [data-wk]'), empty = () => { const b = p.getBoundingClientRect(); return all().filter((e) => { const r = e.getBoundingClientRect(); return r.bottom > b.top && r.top < b.bottom && e.hasAttribute('data-far'); }).length; }; const first = all().filter((e) => !e.hasAttribute('data-far')).length; let gap = 0; for (let i = 1; i <= 12; i++) { p.scrollTop = (p.scrollHeight * i) / 12; await W(60); gap = Math.max(gap, empty()); } const end = all().at(-1).getBoundingClientRect().bottom <= p.getBoundingClientRect().bottom; p.scrollTop = 0; await W(60); return { แถว: all().length, วาดตอนแรก: first, แถวว่างที่เห็น: gap, ถึงท้าย: end };`,
);
check(
  "หมวดยาวเกินร้อยแถววาดเฉพาะแถวใกล้จอ เลื่อนแล้วไม่เห็นแถวว่าง",
  long.แถว > 100 && long.วาดตอนแรก < long.แถว && !long.แถวว่างที่เห็น && long.ถึงท้าย,
  long,
);
try {
  const size = (h) =>
      c.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: h, deviceScaleFactor: 1, mobile: false }),
    fits = [];
  for (let r = 0; r < 2; r++) {
    for (const h of [760, 800, 861, 977, 1080]) {
      await size(h);
      fits.push(
        await js(
          `await W(200); const l = $('[data-navlist]'), t = $('.navtoggle').getBoundingClientRect(); return { สูง: ${h}, พับ: !!$('.side.mini-nav'), ปุ่ม: l.children.length, เลื่อน: l.scrollHeight - l.clientHeight, ปุ่มย่อห่างก้น: Math.round(innerHeight - t.bottom) };`,
        ),
      );
    }
    await js(`$('.navtoggle').click(); await W(700); return 1;`);
  }
  await size(800);
  // พับแล้วปุ่มสูงอย่างน้อย 32 จึงพอดีตั้งแต่ 800 เตี้ยกว่านั้นเลื่อนแทน กติกาเดียวกับ check-adult-dash
  const tall = fits.filter((x) => x.เลื่อน > 0 && (!x.พับ || x.สูง >= 800)),
    at = (h) => new Set(fits.filter((x) => x.สูง === h).map((x) => x.ปุ่มย่อห่างก้น)).size;
  check(
    "เมนูซ้ายไม่ขึ้นแถบเลื่อนทั้งกางและพับ ปุ่มย่อเมนูอยู่ที่เดิม",
    !tall.length && fits.some((x) => x.พับ) && [800, 861, 1080].every((h) => at(h) === 1),
    tall.length ? tall : fits.filter((x) => x.สูง === 800),
  );
  const s = await js(
    `await W(300); const p = $('[data-miguide]'), i = (t) => $('button.nav[aria-label="' + t + '"]'), a = i('MediaInfo'), b = i('คู่มือ MediaInfo'); $('[data-wg="x264"]').click(); await W(200); const r = A('[data-wk="deblock"] .nobr').find((x) => x.innerText.includes('1:0:0')); return { ล้นข้าง: p.scrollWidth - p.clientWidth, ถัดจากแม่: a.nextElementSibling === b, เยื้อง: Math.round(b.querySelector('svg').getBoundingClientRect().left - a.querySelector('svg').getBoundingClientRect().left), เลขไม่ขาดกลาง: r?.getClientRects().length === 1 };`,
  );
  check(
    "ที่ 1280 × 800 หน้าไม่ล้นข้าง เมนูย่อยเยื้องอยู่ใต้ MediaInfo เลข 1:0:0 ไม่ขาดกลาง",
    s.ล้นข้าง <= 0 && s.ถัดจากแม่ && s.เยื้อง > 10 && s.เลขไม่ขาดกลาง,
    s,
  );
  if (process.argv[3])
    writeFileSync(
      process.argv[3],
      Buffer.from((await c.send("Page.captureScreenshot", { format: "png" })).data, "base64"),
    );
} finally {
  await c.send("Emulation.clearDeviceMetricsOverride");
}
c.close();
console.log(bad ? `ตก ${bad} ข้อ` : "ผ่านทุกข้อ");
process.exit(bad ? 1 : 0);
