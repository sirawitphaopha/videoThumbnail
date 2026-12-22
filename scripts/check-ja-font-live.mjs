// ฟอนต์อักษรญี่ปุ่นทั้งโปรแกรมตรงกับที่เลือกในหน้าตั้งค่า ไม่มีฟอนต์จีนปน (BUGS ข้อ 1034) · โปรแกรมจริงที่เปิดอยู่
// node scripts/check-ja-font-live.mjs [ไฟล์ภาพการ์ดเลือกฟอนต์] · อ่านชื่อฟอนต์ที่ Chrome วาดจริงทีละข้อความ จบแล้วคืนฟอนต์เดิมที่เลือกไว้
import { writeFileSync } from "node:fs";
import { connect, sleep } from "./lib/cdp-client.mjs";
const c = await connect({ guard: false });
let bad = 0,
  total = 0;
const check = (name, ok, got) => {
  if (!ok) bad++;
  console.log(`${ok ? "✅" : "❌"} ${name}  ${JSON.stringify(got)}`);
};
const js = async (code) =>
  JSON.parse(
    await c.evaluate(
      `(async () => JSON.stringify(await (async () => { const W = (ms) => new Promise((r) => setTimeout(r, ms)); ${code} })()))()`,
    ),
  );
const FONTS = {
  yugothic: "Yu Gothic",
  zenkaku: "Zen Kaku Gothic New",
  plex: "IBM Plex Sans JP",
  shippori: "Shippori Mincho",
  zenold: "Zen Old Mincho",
};
// อักษรจีนตัวย่อที่ฟอนต์ญี่ปุ่นทุกตัวไม่มี ข้อความที่มีสองตัวนี้ข้าม
const SKIP = "传尔";
await c.send("DOM.enable");
await c.send("CSS.enable");

// ฟอนต์ที่วาดเครื่องหมายปนในข้อความได้ (● … ☆) ทุกตัวไม่มีอักษรญี่ปุ่นอยู่ข้างใน จึงไม่ใช่อักษรญี่ปุ่นหลุด อยู่ในรายชื่อ ok ข้างล่าง
/** ฟอนต์ที่วาดจริงของทุกข้อความญี่ปุ่นที่วาดอยู่ รวมที่ต้องเลื่อนไปดู */
async function drawn() {
  const texts = await js(`document.querySelectorAll('[data-jaf]').forEach((e) => e.removeAttribute('data-jaf'));
    const out = [], tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), J = /[\\u3040-\\u30ff\\u3400-\\u9fff]/, seen = new Set();
    for (let n; (n = tw.nextNode()) && out.length < 150; ) { const e = n.parentElement; if (!J.test(n.data) || seen.has(e) || /[${SKIP}]/.test(e.textContent) || e.closest('[data-jafont]')) continue; const r = e.getBoundingClientRect(); if (!r.width || !e.checkVisibility({ contentVisibilityAuto: true, visibilityProperty: true })) continue; seen.add(e); e.setAttribute('data-jaf', out.length); out.push((e.className?.baseVal ?? e.className) || e.tagName); }
    return out;`);
  const { root } = await c.send("DOM.getDocument", { depth: 0 });
  const { nodeIds } = await c.send("DOM.querySelectorAll", { nodeId: root.nodeId, selector: "[data-jaf]" });
  const fonts = await Promise.all(
    nodeIds.map((nodeId) =>
      c.send("CSS.getPlatformFontsForNode", { nodeId }).then(
        (x) => x.fonts.map((f) => f.familyName.replace(/ (Medium|SemiBold)$/, "")),
        () => [],
      ),
    ),
  );
  await js(`document.querySelectorAll('[data-jaf]').forEach((e) => e.removeAttribute('data-jaf')); return 0;`);
  return fonts.map((f, i) => ({ f, at: texts[i] }));
}
const nav = (label) =>
  js(`const b = document.querySelector('button.nav[aria-label="${label}"]'); b?.click(); await W(900); return !!b;`);
const openFonts = async () => {
  await nav("ตั้งค่า");
  await js(
    `document.querySelector('[data-setnav="fonts"]')?.click(); await W(400); document.querySelector('[data-font-tabs] button')?.click(); await W(300); return 0;`,
  );
};
const pick = (id) =>
  js(
    `document.querySelector('[data-jafont-pick="${id}"]').click(); for (let i = 0; i < 40 && document.documentElement.dataset.jaFont !== '${id}'; i++) await W(50); await W(150); return document.documentElement.dataset.jaFont;`,
  );

await openFonts();
const was = await js(`return document.documentElement.dataset.jaFont;`);
const ui = await js(
  `const l = [...document.querySelectorAll('[data-jafont-pick]')]; return { แบบ: l.map((e) => e.dataset.jafontPick), เลือกอยู่: l.filter((e) => e.getAttribute('aria-checked') === 'true').map((e) => e.dataset.jafontPick), ล้น: l.filter((e) => e.scrollWidth > e.clientWidth || e.querySelector('.jfsample').scrollWidth > e.clientWidth - 28).length, ฟอนต์ชื่อ: !!document.querySelector('[data-setcard="fonts"] [data-namefont]'), โทนสี: !!document.querySelector('[data-setcard="tone"] [data-namefont]') };`,
);
check(
  "หัวข้อฟอนต์มีห้าแบบ เลือกอยู่หนึ่งแบบ ตัวอย่างไม่ล้น ฟอนต์ชื่อโปรแกรมอยู่ที่นี่ที่เดียว",
  ui.แบบ.length === 5 && ui.เลือกอยู่.join() === was && !ui.ล้น && ui.ฟอนต์ชื่อ && !ui.โทนสี,
  ui,
);
await js(
  `await Promise.all([...document.querySelectorAll('[data-jafont] .jfsample > span')].map((e) => { const k = getComputedStyle(e); return document.fonts.load(k.fontWeight + ' 16px ' + k.fontFamily.split(',')[0], 'あ'); })); await W(300); return 0;`,
);
{
  const { root } = await c.send("DOM.getDocument", { depth: 0 });
  const { nodeIds } = await c.send("DOM.querySelectorAll", {
    nodeId: root.nodeId,
    selector: "[data-jafont] .jfsample > span",
  });
  const got = await Promise.all(
    nodeIds.map((nodeId) =>
      c
        .send("CSS.getPlatformFontsForNode", { nodeId })
        .then((x) => x.fonts.map((f) => f.familyName.replace(/ Medium$/, "")).join("+")),
    ),
  );
  const want = ui.แบบ.flatMap((id) => [FONTS[id], FONTS[id], FONTS[id]]);
  check("การ์ดตัวอย่างวาดด้วยฟอนต์ของตัวเองครบทั้งสามบรรทัด", got.join() === want.join(), got);
}
const main = await js(
  `const b = document.querySelector('[data-mainfont]'), e = b?.querySelector('.nfcard'); return { มี: !!e, อยู่บนสุด: !!b && !!(b.compareDocumentPosition(document.querySelector('[data-jafont]')) & 4), ฟอนต์: e ? getComputedStyle(e.querySelector('.jfname')).fontFamily.split(',')[0] : '', ล้น: !!e && e.scrollWidth > e.clientWidth };`,
);
check(
  "ฟอนต์ตัวหนังสือทั้งโปรแกรมอยู่บนสุด เป็น Sarabun ไม่ล้น (BUGS 1034.3)",
  main.มี && main.อยู่บนสุด && main.ฟอนต์ === "Sarabun" && !main.ล้น,
  main,
);
const pair = await js(
  `return [...document.querySelectorAll('[data-mainfont-card]')].map((e) => { const l = [...e.querySelectorAll('.jfsample > *')]; return { id: e.dataset.mainfontCard, ฟอนต์: [...new Set(l.map((x) => getComputedStyle(x).fontFamily.split(',')[0]))].join(), ล้น: e.scrollWidth > e.clientWidth }; });`,
);
check(
  "ช่องฟอนต์ทั้งโปรแกรมมี Sarabun กับ Roboto วาดด้วยฟอนต์ของตัวเอง (BUGS 1034.4)",
  pair.map((x) => x.ฟอนต์).join() === "Sarabun,Roboto" && pair.every((x) => !x.ล้น),
  pair,
);
const big = await js(
  `return [...document.querySelectorAll('[data-setcard="fonts"] .nfbox .nflabel b')].map((b) => [b.innerText, parseFloat(getComputedStyle(b).fontSize), b.getBoundingClientRect().right > b.closest('.nfcard').getBoundingClientRect().right - 10]);`,
);
check(
  "ชื่อฟอนต์บนการ์ดทุกใบสูงอย่างน้อย 18 จุด ไม่ล้นการ์ด (BUGS 1034.5)",
  big.length === 12 && big.every((x) => x[1] >= 18 && !x[2]),
  big,
);
const mark = await js(
  `return [...document.querySelectorAll('[data-setcard="fonts"] .nfbox')].map((b) => { const m = b.querySelector('.nflabel > .nfmark:first-child'), f = (e) => getComputedStyle(e).fontFamily.split(',')[0]; const s = b.querySelector('.jfsample > *'); return !!m && f(m) === f(s) && m.getBoundingClientRect().width === 32; });`,
);
check("ทุกการ์ดมีตราหน้าชื่อ วาดด้วยฟอนต์ของการ์ดนั้น (BUGS 1034.6)", mark.length === 12 && mark.every(Boolean), mark);
const abc = await js(
  `return [...document.querySelectorAll('[data-namefont-pick]')].map((e) => { const l = [...e.querySelectorAll('.jfsample > *')], big = getComputedStyle(l[0]).fontFamily; return { id: e.dataset.namefontPick, บรรทัด: l.length, ฟอนต์เดียวกัน: l.every((x) => getComputedStyle(x).fontFamily === big), ล้น: e.scrollWidth > e.clientWidth }; });`,
);
check(
  "การ์ดฟอนต์ชื่อโปรแกรมมีตัวอย่างสามบรรทัด ฟอนต์ของตัวเอง ไม่ล้น (BUGS 1034.2)",
  abc.length === 5 && abc.every((x) => x.บรรทัด === 3 && x.ฟอนต์เดียวกัน && !x.ล้น),
  abc,
);
if (process.argv[2]) {
  const [x, y, w, h] = await js(
    `const r = document.querySelector('[data-jafont]').getBoundingClientRect(); return [r.left - 8, r.top - 8, r.width + 16, r.height + 16];`,
  );
  writeFileSync(
    process.argv[2],
    Buffer.from(
      (await c.send("Page.captureScreenshot", { format: "png", clip: { x, y, width: w, height: h, scale: 1 } })).data,
      "base64",
    ),
  );
}
try {
  for (const [id, name] of Object.entries(FONTS)) {
    await openFonts();
    await pick(id);
    // ตั้งต้นไล่ทุกหน้าที่มีข้อความญี่ปุ่น แบบอื่นดูหน้าคลังหน้าเดียว ใช้ตัวแปรเดียวกันทั้งโปรแกรม
    const pages = id === "yugothic" ? ["คลังหนังผู้ใหญ่", "ดึงล่าสุด", "นักแสดง", "แดชบอร์ด", "เทียบข้อมูลจากเว็บ"] : ["คลังหนังผู้ใหญ่"];
    for (const p of pages) {
      if (p === "เทียบข้อมูลจากเว็บ") {
        await nav("ตั้งค่า");
        await js(`document.querySelector('[data-setnav="sites"]').click(); await W(1500); return 0;`);
      } else if (!(await nav(p))) {
        console.log(`➖ ไม่มีปุ่มเมนู ${p}`);
        continue;
      }
      if (p === "คลังหนังผู้ใหญ่")
        await js(
          `if (!document.querySelector('[data-pageslot="adult"] [data-detail]')) { [...document.querySelectorAll('[data-pageslot="adult"] .book[data-mid]')].find((b) => b.getBoundingClientRect().width)?.click(); await W(700); } return 0;`,
        );
      const l = await drawn(),
        ok = new Set([name, "Yu Gothic", "Sarabun", "Roboto", "Consolas", "Tahoma", "Arial", "Segoe UI Symbol"]);
      const stray = l.filter((x) => x.f.some((f) => !ok.has(f))),
        hit = l.filter((x) => x.f.includes(name)).length;
      total += l.length;
      if (!l.length) {
        console.log(`➖ เลือก ${name} หน้า ${p} ไม่มีข้อความญี่ปุ่นบนจอตอนนี้`);
        continue;
      }
      check(`เลือก ${name} หน้า ${p} ข้อความญี่ปุ่นเป็นฟอนต์นี้`, !stray.length && hit === l.length, {
        ข้อความ: l.length,
        จุด: [...new Set(l.map((x) => x.at))].slice(0, 9),
        ตรง: hit,
        หลุด: stray.slice(0, 4),
      });
    }
  }
} finally {
  await openFonts();
  await pick(was);
}
check("เจอข้อความญี่ปุ่นให้ตรวจอย่างน้อย 20 จุด", total >= 20, total);
check("คืนฟอนต์เดิมที่เลือกไว้", (await js(`return localStorage.getItem('ms.jaFont') ?? 'yugothic';`)) === was, was);
await sleep(50);
c.close();
console.log(bad ? `ตก ${bad} ข้อ` : "ผ่านทุกข้อ");
process.exit(bad ? 1 : 0);
