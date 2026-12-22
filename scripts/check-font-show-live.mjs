// หน้าโชว์ฟอนต์ในหน้าตั้งค่า (BUGS ข้อ 1036) · โปรแกรมจริงที่เปิดอยู่
// node scripts/check-font-show-live.mjs [โฟลเดอร์ภาพ] · ดูครบทุกฟอนต์ที่จอปกติ แล้วดูการวางของที่ 1280 × 800 · ใส่โฟลเดอร์แล้วเก็บภาพที่ 1280 × 800
import { writeFileSync } from "node:fs";
import { connect, sleep } from "./lib/cdp-client.mjs";
const c = await connect({ guard: false });
let bad = 0;
const check = (name, ok, got) => {
  if (!ok) bad++;
  console.log(`${ok ? "✅" : "❌"} ${name}  ${JSON.stringify(got)}`);
};
const js = async (code) =>
  JSON.parse(
    await c.evaluate(
      `(async () => JSON.stringify(await (async () => { const W = (ms) => new Promise((r) => setTimeout(r, ms)), $ = (s) => document.querySelector(s), A = (s) => [...document.querySelectorAll(s)]; const until = async (f) => { for (let i = 0; i < 100; i++) { if (f()) return true; await W(40); } return false; }; ${code} })()))()`,
    ),
  );
await c.send("DOM.enable");
await c.send("CSS.enable");
/** ฟอนต์ที่วาดจริงของกล่องที่เลือก */
async function drawn(sel) {
  const { root } = await c.send("DOM.getDocument", { depth: 0 }),
    { nodeIds } = await c.send("DOM.querySelectorAll", { nodeId: root.nodeId, selector: sel });
  return Promise.all(
    nodeIds.map((nodeId) =>
      c.send("CSS.getPlatformFontsForNode", { nodeId }).then(
        (x) => x.fonts.map((f) => f.familyName + (f.isCustomFont ? "" : "*")),
        () => [],
      ),
    ),
  );
}
const show = (id) =>
  js(
    `$('[data-fs-pick="${id}"]').click(); const ok = await until(() => $('[data-fontshow="${id}"]')); await W(120); await document.fonts.ready; await W(150); return ok;`,
  );
const shot = async (file) => {
  if (process.argv[2])
    writeFileSync(
      `${process.argv[2]}/${file}.png`,
      Buffer.from((await c.send("Page.captureScreenshot", { format: "png" })).data, "base64"),
    );
};

await js(
  `$('button.nav[aria-label="ตั้งค่า"]').click(); await W(700); $('[data-setnav="fonts"]').click(); await W(300); A('[data-font-tabs] button')[0].click(); await W(300); return 0;`,
);
const lookAt = () =>
  js(
    `const b = A('[data-fs-open]'); return { ปุ่ม: b.length, ทับชื่อ: b.filter((x) => { const n = x.parentElement.querySelector('.jfsample > *').getBoundingClientRect(), r = document.createRange(); r.selectNodeContents(x.parentElement.querySelector('.jfsample > *')); return r.getBoundingClientRect().right > x.getBoundingClientRect().left && n.bottom > x.getBoundingClientRect().top; }).length };`,
  );
const look = await lookAt();
check("ทุกการ์ดมีปุ่มดูฟอนต์ ไม่ทับชื่อตัวอย่าง", look.ปุ่ม === 12 && !look.ทับชื่อ, look);
const opened = await js(
  `A('[data-jafont] [data-fs-open]')[3].click(); await until(() => $('[data-fontshow="shippori"]')); return { ฟอนต์: $('[data-fontshow]')?.dataset.fontshow, บนสุด: $('[data-settingsscroll]').scrollTop };`,
);
check("กดดูฟอนต์จากการ์ดแล้วเปิดหน้าของฟอนต์นั้น อยู่บนสุด", opened.ฟอนต์ === "shippori" && opened.บนสุด === 0, opened);

const lang = await js(
  `return A('[data-fs-lang]').map((g) => { const l = [...g.children], t = l.map((x) => Math.round(x.getBoundingClientRect().left)); return [l[0].innerText, l.slice(1).map((x) => x.dataset.fsPick).join(' '), getComputedStyle(l[0]).borderTopWidth, t[0] < t[1]]; });`,
);
check(
  "แถวเลือกฟอนต์แบ่ง ไทย อังกฤษ ญี่ปุ่น คำนำหน้าไม่มีกรอบ อยู่หน้าปุ่ม (BUGS 1036.3)",
  lang.map((x) => x[0]).join() === "ไทย,อังกฤษ,ญี่ปุ่น" &&
    lang[0][1] === "sarabun" &&
    lang[1][1] === "roboto fraunces gloock dmserif" &&
    lang[2][1] === "yugothic zenkaku plex shippori zenold" &&
    lang.every((x) => x[2] === "0px" && x[3]),
  lang,
);
const lines = await js(
  `const sc = $('.setcard[data-setcard="fonts"]').getBoundingClientRect(), one = (e, side) => { const k = getComputedStyle(e), r = e.getBoundingClientRect(); return k['border' + side + 'Width'] === '1px' && Math.abs(r.left - sc.left) <= 2 && Math.abs(r.right - sc.right) <= 2; }; return { ใต้แถวเลือก: one($('.fs-pick'), 'Bottom'), เหนือส่วน: A('.fs-part').map((e) => one(e, 'Top')), ท้ายตาราง: A('.fs-part > .fs-table:last-child > .fs-row:last-child').map((e) => getComputedStyle(e).borderBottomWidth) };`,
);
check(
  "เส้นแบ่งแนวนอนห้าจุดเต็มความกว้าง ไม่มีเส้นซ้อนท้ายตาราง (BUGS 1036.4)",
  lines.ใต้แถวเลือก &&
    lines.เหนือส่วน.length === 4 &&
    lines.เหนือส่วน.every(Boolean) &&
    lines.ท้ายตาราง.every((x) => x === "0px"),
  lines,
);
const jump = await js(
  `const sc = $('[data-settingsscroll]'), out = []; for (const id of ['try', 'styles', 'glyphs']) { sc.scrollTop = 0; await W(150); $('[data-fs-go="' + id + '"]').click(); await W(500); out.push(Math.round($('[data-fs-part="' + id + '"]').getBoundingClientRect().top - $('.fs-jump').getBoundingClientRect().bottom)); } sc.scrollTop = 0; await W(200); return out;`,
);
check(
  "กดไปที่ส่วนจากบนสุดแล้วหัวส่วนอยู่ใต้แถบพอดี (BUGS 1036.5)",
  jump.every((v) => Math.abs(v) <= 2),
  jump,
);
const space = await js(
  `const y = (e) => e.getBoundingClientRect(); return [$('.fs-hero'), ...A('.fs-part')].slice(0, 4).map((e, i) => Math.round(y(A('.fs-part')[i].querySelector('.imghead')).top - y(e).bottom));`,
);
check(
  "ช่องว่างก่อนหัวข้อทุกส่วนเท่ากัน ไม่เกิน 24 จุด (BUGS 1036.5)",
  space.every((v) => v <= 24) && Math.max(...space) - Math.min(...space) <= 1,
  space,
);
const cols = await js(
  `const l = [...$('[data-fs-info]').children], x = l.map((e) => Math.round(e.getBoundingClientRect().left)), clear = (e) => /, 0\\)$|transparent/.test(getComputedStyle(e.querySelector('.mih')).borderTopColor); return l.map((e, i) => ({ หมวด: e.querySelector('.mih').innerText, หัวคอลัมน์: !!i && x[i] > x[i - 1] + 20, เส้นใส: clear(e) })).slice(1);`,
);
check(
  "รายละเอียดสองคอลัมน์ หมวดหัวคอลัมน์ขวาไม่มีเส้น หมวดอื่นมีเส้น (BUGS 1036.6)",
  cols.filter((x) => x.หัวคอลัมน์).length === 1 && cols.every((x) => x.หัวคอลัมน์ === x.เส้นใส),
  cols,
);
const ids = await js(`return A('[data-fs-pick]').map((b) => b.dataset.fsPick);`);
for (const id of ids) {
  await show(id);
  const r =
    await js(`const num = (t) => Number(t.replace(/\\D/g, '')), rows = A('[data-fs-row]'), n = rows.length + rows.filter((x) => x.querySelector('[data-fs-italic]')?.innerText.length > 1).length;
    const ink = rows.map((x) => { const e = x.querySelector('.fs-line'), k = getComputedStyle(e), g = Object.assign(document.createElement('canvas'), { width: 900, height: 90 }).getContext('2d'); g.font = k.fontWeight + ' 60px ' + k.fontFamily; g.fillText(e.innerText.slice(0, 8), 5, 65); let s = 0; const d = g.getImageData(0, 0, 900, 90).data; for (let i = 3; i < d.length; i += 4) s += d[i]; return Math.round(s / 255); });
    return { หัว: num(A('.fs-stats dd')[0].innerText), แบบ: [num(A('.fs-stats dd')[1].innerText), n], ตาราง: num($('[data-fs-grid]').dataset.fsGrid), กลุ่มรวม: A('[data-fs-group]').slice(1).reduce((a, b) => a + num(b.querySelector('small').innerText), 0), รายละเอียด: num(A('[data-fs-info] .mir').find((x) => x.children[0].innerText === 'Count').children[2].innerText), หนาขึ้น: ink.every((v, i) => !i || v > ink[i - 1]), หมึก: ink, หมวด: A('[data-fs-info] .mih').length };`);
  const count = new Set([r.หัว, r.ตาราง, r.กลุ่มรวม, r.รายละเอียด]).size === 1;
  check(`${id} จำนวนอักษรตรงกันทั้งสี่ที่ จำนวนแบบตรง หนาขึ้นทุกขั้น`, count && r.แบบ[0] === r.แบบ[1] && r.หนาขึ้น && r.หมวด === 7, r);
  // เปิดกล่อง ⓘ ครบเจ็ดหมวด ทุกบรรทัดบนจอกับทุกรหัส OpenType ต้องมีคำอธิบาย
  const tips =
    await js(`const miss = [], sec = [...$('[data-fs-info]').children]; let n = 0; for (const e of sec) { const b = e.querySelector('.mih button'), title = e.querySelector('.mih').innerText.trim(); if (!b) { miss.push(title); continue; } b.click(); await until(() => $('.infotip')); const t = $('.infotip').innerText; n++;
      for (const r of e.querySelectorAll('.mir')) { const k = r.children[0].innerText, want = title === 'Styles' ? k.split(' ').filter((w) => !/^\\d+$/.test(w)) : title === 'OpenType layout' ? [k, ...r.children[2].innerText.split('), ').map((x) => x.split(' (')[0]).filter((x) => x !== 'None')] : [k]; for (const w of want) if (!t.includes(w)) miss.push(title + ' ' + w); }
      b.click(); await W(20); } return { กล่อง: n, ขาด: miss };`);
  check(`${id} กล่องอธิบายครบเจ็ดหมวด ไม่มีบรรทัดไหนขาดคำแปล (BUGS 1036.7)`, tips.กล่อง === 7 && !tips.ขาด.length, tips);
  // หลังโหลดครบ ตัวอย่างทุกน้ำหนักและอักษรที่เห็นในตารางวาดด้วยฟอนต์เดียว
  const fam = [...(await drawn(".fs-row .fs-line")), ...(await drawn(".fs-grow > button:not(:has(small))"))].map(
    (l) => [
      ...new Set(
        l.map((f) => f.replace(/ (Thin|ExtraLight|Light|Medium|SemiBold|ExtraBold|Black|9pt)( |$|\*)/g, "$2").trim()),
      ),
    ],
  );
  const names = new Set(fam.flat());
  check(
    `${id} ตัวอย่างกับตารางไม่มีฟอนต์อื่นปน`,
    names.size <= 1 ||
      [...names].every((n) =>
        n.replace("*", "").startsWith([...names].sort((a, b) => a.length - b.length)[0].replace("*", "")),
      ),
    { ช่อง: fam.length, ฟอนต์: [...names] },
  );
}

await show("sarabun");
const type =
  await js(`const p = $('[data-fs-pad]'), set = async (t) => { Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(p, t); p.dispatchEvent(new Event('input', { bubbles: true })); await W(80); }; const h = p.getBoundingClientRect().height, below = $('[data-fs-part="styles"]').getBoundingClientRect().top;
  await set('ทดสอบ 漢字かな'.repeat(6)); const miss = $('[data-fs-miss]').innerText; $('[data-fs-w="800"]').click(); A('.fs-ctl .seg')[0].children[1].click(); await W(100); const k = getComputedStyle(p);
  return { ฟ้องตัวที่ไม่มี: miss, หนา: k.fontWeight, เอียง: k.fontStyle, ของข้างล่างขยับ: $('[data-fs-part="styles"]').getBoundingClientRect().top - below, สูงเดิม: h === p.getBoundingClientRect().height };`);
check(
  "ช่องลองพิมพ์บอกตัวที่ฟอนต์ไม่มี ปรับหนากับเอียงได้ ของข้างล่างไม่ขยับ",
  /漢/.test(type.ฟ้องตัวที่ไม่มี) &&
    !/ท/.test(type.ฟ้องตัวที่ไม่มี.replace(/ฟอนต์นี้ไม่มีอักษร|ที่เห็นเป็นฟอนต์อื่น/g, "")) &&
    type.หนา === "800" &&
    type.เอียง === "italic" &&
    !type.ของข้างล่างขยับ &&
    type.สูงเดิม,
  type,
);

await show("yugothic");
const grid =
  await js(`const inp = $('.fs-gbar input'), set = async (t) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(inp, t); inp.dispatchEvent(new Event('input', { bubbles: true })); await W(150); return Number($('[data-fs-grid]').dataset.fsGrid); };
  const code = await set('U+306E'), one = $('.fs-grow button')?.innerText, text = await set('永遠'); await set(''); $('[data-fs-group="kanji"]').click(); await W(200); const first = $('.fs-grow button').innerText;
  const sc = $('[data-settingsscroll]'); sc.scrollTop = sc.scrollHeight / 2; await W(400); const b = sc.getBoundingClientRect(), seen = A('.fs-grow').filter((r) => { const x = r.getBoundingClientRect(); return x.bottom > b.top && x.top < b.bottom; });
  const mid = seen[seen.length >> 1].children[3]; mid.click(); await W(100); window.__shelfClipOut = []; $('[data-fs-copy]').click(); await W(100); const out = window.__shelfClipOut; delete window.__shelfClipOut;
  return { ค้นรหัส: [code, one], ค้นข้อความ: text, คันจิแรก: first, วาดแถว: A('.fs-grow > button').length, แถวที่เห็นว่าง: seen.filter((r) => !r.children.length).length, การ์ดตรง: $('[data-fs-glyph]').dataset.fsGlyph === mid.getAttribute('aria-label').slice(2), คัดลอก: out[0] === mid.innerText };`);
check(
  "ตารางหมื่นหกพันตัว ค้นได้ วาดเฉพาะใกล้จอ เลื่อนแล้วไม่ว่าง กดแล้วการ์ดกับคัดลอกตรงตัว",
  grid.ค้นรหัส[0] === 1 &&
    grid.ค้นรหัส[1] === "の" &&
    grid.ค้นข้อความ === 2 &&
    grid.คันจิแรก === "々" &&
    grid.วาดแถว < 4000 &&
    !grid.แถวที่เห็นว่าง &&
    grid.การ์ดตรง &&
    grid.คัดลอก,
  grid,
);

// เมนูซ้ายกางอยู่เนื้อหาแคบกว่าตอนพับ 136 จุด วัดแบบแคบเสมอ เสร็จแล้วคืนแบบเดิม (BUGS ข้อ 1043.1)
const mini = await js(`const m = !!$('.side.mini-nav'); if (m) { $('.navtoggle').click(); await W(700); } return m;`);
try {
  await c.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  await sleep(500);
  await js(`A('[data-font-tabs] button')[0].click(); await W(300); return 0;`);
  const small = await lookAt();
  check("การ์ดเลือกฟอนต์ที่ 1280 × 800 ปุ่มดูฟอนต์ไม่ทับชื่อตัวอย่าง", small.ปุ่ม === 12 && !small.ทับชื่อ, small);
  await shot("cards");
  await js(`A('[data-font-tabs] button')[1].click(); await until(() => $('[data-fs-pick]')); return 0;`);
  for (const id of ["sarabun", "roboto", "fraunces", "plex"]) {
    await show(id);
    const l = await js(`const sc = $('[data-settingsscroll]'), out = [], hit = [];
      for (const e of A('.fs *')) { const r = e.getBoundingClientRect(); if (r.width && r.right > sc.getBoundingClientRect().right + 1 && !e.closest('.fs-line')) out.push(e.className?.baseVal ?? e.className); }
      for (const box of A('.fs-ctl, .fs-jump, .fs-slides, .fs-gbar, .fs-hero')) { const k = [...box.children].map((x) => x.getBoundingClientRect()); for (let i = 0; i < k.length; i++) for (let j = i + 1; j < k.length; j++) if (k[i].left < k[j].right - 1 && k[j].left < k[i].right - 1 && k[i].top < k[j].bottom - 1 && k[j].top < k[i].bottom - 1) hit.push(box.className); }
      const cut = A('.fs-line').filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.closest('.fs-row').innerText.slice(0, 12).replace(/\\n/g, ' ')); return { เลยขอบ: [...new Set(out)], ทับกัน: hit, ตัวอย่างโดนตัด: cut, เลื่อนข้าง: sc.scrollWidth > sc.clientWidth + 1 };`);
    check(
      `${id} ที่ 1280 × 800 ไม่ล้น ไม่ทับกัน ตัวอย่างไม่โดนตัด`,
      !l.เลยขอบ.length && !l.ทับกัน.length && !l.ตัวอย่างโดนตัด.length && !l.เลื่อนข้าง,
      l,
    );
    await shot(id);
  }
} finally {
  await c.send("Emulation.clearDeviceMetricsOverride");
  if (mini) await js(`$('.navtoggle').click(); await W(700); return 0;`);
}
await js(
  `$('[data-settingsscroll]').scrollTop = 0; $('[data-fs-pick="sarabun"]').click(); await W(200); A('[data-font-tabs] button')[0].click(); return 0;`,
);
c.close();
console.log(bad ? `ตก ${bad} ข้อ` : "ผ่านทุกข้อ");
process.exit(bad ? 1 : 0);
