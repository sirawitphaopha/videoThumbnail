// ตรวจความครบถ้วนของงานปรับหน้าตาบนโปรแกรมจริง (พี่กันสั่ง 9 พ.ย. 2569 "เธอตรวจเทสความครบท่วนที่แก้มาให้ครบ")
// ใช้: เปิด scripts/dev-app.ps1 แบบอยู่หลังสุดก่อน แล้ว node scripts/check-look.mjs
// ใช้ไฟล์ test-media เท่านั้น · ไฟล์ผลแปลงเสียงลง D:\dev\tmp · ภาพลง docs/report-2026-11-09/โปรแกรมจริง
// แบ่งเป็นส่วนในโฟลเดอร์ check-look/ (BUGS ข้อ 936) part-1
import {
  MOVIES,
  OUT,
  R,
  before,
  c,
  check,
  done,
  join,
  nav,
  q,
  results,
  shot,
  skip,
  sleep,
  waitFor,
  writeFileSync,
} from "./check-look/part-1.mjs";

if (done) {
  await c.click("[data-qcmp]");
  const ready = await waitFor(
    "return !!document.querySelector('[data-compare]') && !document.querySelector('[data-cmploading]') && !!document.querySelector('[data-plot]');",
    120000,
  );
  check("หน้าเทียบสองไฟล์เปิดจากไฟล์จริง", ready);
  await sleep(800);
  const cmp = await q(
    `${R} const ag = document.querySelector('[data-compare]'), p = document.querySelector('[data-compare] .agb > .plot'), a = document.querySelector('[data-compare] .apanel'), svg = document.querySelector('[data-compare] .spk'); return { agScroll: ag.scrollHeight - ag.clientHeight, border: getComputedStyle(p).borderTopWidth, aRight: getComputedStyle(a).borderRightWidth, svgH: R(svg).h, wide: !!document.querySelector('[data-graphwide]'), stick: !!p.querySelector('.plotstick') };`,
  );
  check(
    "หน้าเทียบ แบ่งสองฝั่ง ไม่มีกรอบซ้อน",
    cmp.agScroll <= 1 && cmp.border === "0px" && cmp.aRight !== "0px",
    JSON.stringify(cmp),
  );
  const nSpk = await q("return document.querySelectorAll('[data-compare] .spk .s').length;");
  // ไฟล์ช่องเดียว แผนผังมีลำโพงตัวเดียว เตี้ยกว่าแบบหลายช่อง ตรวจว่าขึ้นครบไม่โดนตัด
  check("หน้าเทียบ วงที่นั่งฟังไม่โดนตัด", nSpk > 1 ? cmp.svgH >= 150 : cmp.svgH >= 50, `ลำโพง ${nSpk} ตัว สูง ${cmp.svgH}`);
  check("หน้าเทียบ มีปุ่มขยาย ตรึงหัวกราฟ", cmp.wide && cmp.stick);
  for (const k of await q("return [...document.querySelectorAll('[data-cmptab]')].map((e) => e.dataset.cmptab);")) {
    await q(`document.querySelector('[data-cmptab="${k}"]').click();`);
    await sleep(k === "psd" ? 2500 : 900);
    const st = await q(
      `${R} const p = document.querySelector('.agb > .plot'), ft = p.querySelector('.agfoot'); const f0 = R(ft); const over = p.scrollWidth - p.clientWidth; const last = [...p.children].at(-1) === ft; return { h: [p.scrollHeight, p.clientHeight], ftB: f0.b, pB: R(p).b, over, last };`,
    );
    check(
      `หน้าเทียบ ${k} แถวปุ่มอยู่ล่างสุด ไม่ล้น`,
      st.last && st.pB - st.ftB <= 1 && st.over <= 1 && st.h[0] <= st.h[1] + 2,
      JSON.stringify(st),
    );
    await shot(`11-เทียบ-${k}`);
  }
  await q(`document.querySelector('[data-cmptab="wave"]').click();`);
  await sleep(600);
  const cw = await q(
    "return [...document.querySelectorAll('.agfoot button')].map((b) => b.getBoundingClientRect().width);",
  );
  await q(`document.querySelector('[data-cmpzoom]:not(.on)')?.click();`);
  await sleep(500);
  await q(`[...document.querySelectorAll('[data-cmpzoom]')].at(-1)?.click();`);
  await sleep(500);
  const cw2 = await q(
    "return [...document.querySelectorAll('.agfoot button')].map((b) => b.getBoundingClientRect().width);",
  );
  check("หน้าเทียบ ปุ่มเปิดเล่นกว้างเท่าเดิมเมื่อเวลาเปลี่ยน", cw.join() === cw2.join(), `${cw.join(", ")} → ${cw2.join(", ")}`);
  await q(`[...document.querySelectorAll('[data-cmpzoom]')][0]?.click();`);
  await sleep(400);
  if (nSpk > 1) {
    await c.click(`[data-compare] .spk .s[aria-label^="ซ่อนช่อง"]`);
    await sleep(400);
    const co = await q(
      "return { off: document.querySelectorAll('[data-compare] [data-lanes] [data-off]').length, all: document.querySelectorAll('[data-compare] [data-lanes] [data-lane]').length };",
    );
    check("หน้าเทียบ ปิดลำโพงคงแถบทั้งสองไฟล์", co.off === 2 && co.all >= 4, JSON.stringify(co));
  } else {
    const one = await q(
      "return document.querySelector('[data-compare] .apanel')?.innerText.includes('ไฟล์นี้มีเสียงช่องเดียว');",
    );
    check(
      "หน้าเทียบ ไฟล์เสียงช่องเดียว บอกว่ามีช่องเดียว ไม่มีปุ่มปิดลำโพง",
      one && !(await q("return !!document.querySelector('[data-compare] .spk .s[aria-label^=\"ซ่อนช่อง\"]');")),
    );
  }
  await shot("12-เทียบ-ปิดลำโพง");
  await q("document.querySelector('[data-cmpback]').click();");
  await sleep(400);
}
await q("window.__conv.clearDone?.();");
await sleep(200);

/* ---------- เสียงและซับ ---------- */
await nav("เสียงและซับ");
await q(`await window.__avDrop([${JSON.stringify(join(MOVIES, "ดาวเหนือ (2023).mkv"))}], 400, 300);`);
const avOk = await waitFor("return !!document.querySelector('.trk:not(.head)');", 30000);
check("เสียงและซับ เปิดไฟล์จริงแล้วขึ้นแทร็ก", avOk);
await sleep(500);
// ไฟล์ทดสอบ 6 แทร็กที่ 1280 × 800 หน้าไม่ยาวพอให้เลื่อน (ย้ายการ์ดผลลัพธ์ไปแถบล่างแล้ว BUGS ข้อ 63) · ใส่ที่ว่างชั่วคราวเหนือกรอบตรึงล่างให้หน้าเลื่อนได้ แล้ววัดว่าแถบบนกับแถบล่างตรึงจริง เสร็จแล้วเอาออก
const av = await q(
  `${R} const s = document.querySelector('[data-pageslot=av] .pagewrap') || document.querySelector('.pagewrap'), top = R(document.querySelector('.avtop')), row = R(document.querySelector('.trk:not(.head)')), f0 = R(document.querySelector('.avfoot')); const short = s.scrollHeight <= s.clientHeight; let sp = null; if (short) { sp = document.createElement('div'); sp.style.height = '900px'; const dock = document.querySelector('.avdock'); (dock ? dock.parentNode : document.querySelector('.avwrap')).insertBefore(sp, dock); } s.scrollTop = 99999; await new Promise((r) => setTimeout(r, 200)); const f1 = R(document.querySelector('.avfoot')); const t1 = R(document.querySelector('.avtop')); const moved = s.scrollTop; s.scrollTop = 0; sp?.remove(); await new Promise((r) => setTimeout(r, 100)); return { top, row, f0, f1, t1, sc: R(s), short, moved };`,
);
check(
  "เสียงและซับ ตารางตรงแนวแถบชื่อไฟล์",
  av.top.l === av.row.l && av.top.r === av.row.r,
  `${av.top.l}–${av.top.r} กับ ${av.row.l}–${av.row.r}`,
);
check(
  "เสียงและซับ แถบปุ่มล่างไม่ขยับตอนเลื่อนสุด",
  av.f0.b === av.f1.b && av.f1.b === av.sc.b,
  `${av.f0.b} → ${av.f1.b} กล่อง ${av.sc.b}`,
);
check(
  "เสียงและซับ แถบชื่อไฟล์ตรึงบน",
  av.moved > 0 && av.t1.t <= av.sc.t + 1,
  `${av.t1.t} กล่อง ${av.sc.t} เลื่อนไป ${av.moved}${av.short ? " (ใส่ที่ว่างชั่วคราวเพราะหน้าสั้น)" : ""}`,
);
await shot("13-เสียงซับ");
const mw = await q(
  "const b = [...document.querySelectorAll('.avfoot button')].at(-1); return b.getBoundingClientRect().width;",
);
const mp4 = await q(
  "const b = [...document.querySelectorAll('.seg button')].find((x) => x.textContent.trim() === 'MP4'); if (!b) return false; b.click(); return true;",
);
await sleep(500);
if (mp4) {
  const mw2 = await q(
    "const b = [...document.querySelectorAll('.avfoot button')].at(-1); return b.getBoundingClientRect().width;",
  );
  check("ปุ่มรวม สลับ MKV กับ MP4 กว้างเท่าเดิม", mw === mw2, `${mw} → ${mw2}`);
  await q("[...document.querySelectorAll('.seg button')].find((x) => x.textContent.includes('MKV')).click();");
  await sleep(300);
}
await q("[...document.querySelectorAll('button')].find((x) => x.textContent.includes('ล้างทั้งหมด'))?.click();");
await sleep(300);

/* ---------- ใส่โปสเตอร์ ข้อมูลไฟล์ ---------- */
await nav("ใส่โปสเตอร์");
await q(`await window.__posterDrop([${JSON.stringify(join(MOVIES, "ดาวเหนือ (2023).mkv"))}], 400, 300);`);
await sleep(1500);
const pst = await q(
  `${R} const a = document.querySelector('[data-poster-page] .pactions'); const s = document.querySelector('.pagewrap'); return a ? { a: R(a), sc: R(s), scroll: s.scrollHeight - s.clientHeight } : null;`,
);
check("ใส่โปสเตอร์ ปุ่มเริ่มตรึงล่าง", pst && pst.a.b <= pst.sc.b && pst.sc.b - pst.a.b <= 20, JSON.stringify(pst));
await shot("14-ใส่โปสเตอร์");

/* ---------- เมนูชั้นวางจากหน้าข้อมูลไฟล์ (พี่กันสั่งแก้ 9 พ.ย. 2569) ---------- */
await nav("ชั้นวางหนัง");
if (!(await q("return !!document.querySelector('[data-detail]');")))
  await c.click('.book[data-movie="ดาวเหนือ (2023)"]');
await sleep(400);
await q(
  "[...document.querySelectorAll('[data-detail] button')].find((b) => b.textContent.includes('MediaInfo')).click();",
);
const infoOpen = await waitFor("return !!document.querySelector('[data-info-page]');", 15000);
check("เปิดหน้าข้อมูลไฟล์จากแผงขวาได้", infoOpen);
await c.click("button.nav:first-of-type");
await sleep(600);
const backShelf = await q(
  "return { info: !!document.querySelector('[data-info-page]'), shelf: document.querySelectorAll('.book[data-movie], .lv tbody tr').length, detail: !!document.querySelector('[data-detail]') };",
);
check(
  "อยู่หน้าข้อมูลไฟล์ กดเมนูชั้นวางแล้วกลับชั้นวาง แผงขวายังอยู่",
  !backShelf.info && backShelf.shelf > 5 && backShelf.detail,
  JSON.stringify(backShelf),
);

const errs = await q("return window.__errs;");
check("ไม่มีข้อผิดพลาดในหน้าโปรแกรมตลอดการตรวจ", errs.length === 0, errs.slice(0, 4).join(" | "));
await q(
  `await window.__TAURI_INTERNALS__.invoke('set_settings', { patch: { tone: ${JSON.stringify(before.tone)} } });`,
);
await nav("ชั้นวางหนัง");

skip("ลากรูปจาก Explorer จริง", "พี่กันต้องลองเอง เทสอัตโนมัติจำลองได้แค่ตัวรับไฟล์");
skip("ปุ่มขยายอ่านสีมุมรูปภายใต้ CSP", "ต้องลองกับตัวโปรแกรมที่สร้างจริง");
const fail = results.filter((r) => r.ok === false);
console.log(
  `\nรวม ผ่าน ${results.filter((r) => r.ok).length} · ไม่ผ่าน ${fail.length} · ยังไม่ได้ตรวจ ${results.filter((r) => r.ok === null).length}`,
);
writeFileSync(`${OUT}/ผลเทส.json`, JSON.stringify(results, null, 1));
c.close();
process.exitCode = fail.length ? 1 : 0;
