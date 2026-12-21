// part-2 · ส่วนหนึ่งของ check-q113.mjs เนื้อในบล็อก try บรรทัด 473 ถึง 780 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// ไฟล์หลักเรียกตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import {
  FP,
  LATE,
  S,
  SHOT,
  TMP,
  c,
  check,
  esc,
  execFileSync,
  existsSync,
  nav,
  q,
  readdirSync,
  sleep,
  statSync,
  waitFor,
} from "./head.mjs";
import { at, ev0, sl } from "./part-1.mjs";

const p1 = await q("return window.__vidLib.get().pos");
check("คลิกแถบเลื่อน ภาพไปเฟรมตรงจุดที่คลิก (GetValueAtX)", Math.abs(p1 - 40) <= 1, p1);
await c.drag(at(40), sl.y, at(90), sl.y, { steps: 6 });
await sleep(300);
const p2 = await q("return window.__vidLib.get().pos");
check("ลากแถบเลื่อน ภาพตามไปเฟรมที่ปล่อย", Math.abs(p2 - 90) <= 1, p2);
const keys = await q("return window.__vidLib.keys().list");
const target = keys.find((k) => k > 10) ?? keys[0];
await c.send("Input.dispatchMouseEvent", {
  type: "mousePressed",
  x: at(target + 3),
  y: sl.y,
  button: "left",
  clickCount: 1,
  modifiers: 8,
});
await c.send("Input.dispatchMouseEvent", {
  type: "mouseReleased",
  x: at(target + 3),
  y: sl.y,
  button: "left",
  clickCount: 1,
  modifiers: 8,
});
await sleep(300);
check(
  "Shift คลิกเลย keyframe ไปนิดเดียว ดูดกลับไป keyframe ที่ใกล้ที่สุด",
  (await q("return window.__vidLib.get().pos")) === target,
  `${await q("return window.__vidLib.get().pos")} ${target}`,
);
// ตรรกะ keyframe ที่ใกล้ที่สุด (Aegisub ของจริงดูดไปตัวที่ตรงหรือหลังจุดคลิกเสมอเพราะซอร์สเขียนพลาด ที่นี่ทำตามที่ Aegisub ตั้งใจ)
const nk = await q(
  "const n = window.__vsLib.nearestKey; const K = [0, 96, 192]; return [n(K, 0), n(K, 10), n(K, 50), n(K, 47), n(K, 48), n(K, 99), n(K, 150), n(K, 300), n([], 7)];",
);
check(
  "keyframe ที่ใกล้ที่สุด ก่อนหรือหลังจุดคลิก ห่างเท่ากันเลือกตัวหลัง เลยตัวสุดท้ายได้ตัวสุดท้าย",
  JSON.stringify(nk) === JSON.stringify([0, 0, 96, 0, 96, 96, 192, 192, 7]),
  JSON.stringify(nk),
);
await q("window.__vidLib.seek(50); return 1;");
await sleep(200);
await c.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: at(50), y: sl.y, deltaX: 0, deltaY: 100 });
await sleep(250);
const w1 = await q("return window.__vidLib.get().pos");
await c.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: at(50), y: sl.y, deltaX: 0, deltaY: -100 });
await sleep(250);
const w2 = await q("return window.__vidLib.get().pos");
check("หมุนล้อบนแถบ ทีละหนึ่งเฟรม", w1 === 51 && w2 === 50, `${w1} ${w2}`);
await c.shot(`${SHOT}/06-แถบเลื่อนกับปุ่มเล่น.png`, "[data-vbox]", 6);

// ปุ่มเล่น เล่นเฉพาะบรรทัด หยุด · ความดังของหน้าแก้ซับเงียบอยู่แล้ว
check(
  "ยังไม่เล่น ปุ่มหยุดกดไม่ได้ บอกเหตุผล",
  await q(
    "const b = document.querySelector('[data-vstop]'); return b.getAttribute('aria-disabled') === 'true' && b.title === 'ยังไม่ได้เล่นหนัง'",
  ),
);
await q(`${S}.select([${ev0.id}], ${ev0.id}); window.__vidLib.seek(100); return 1;`);
await sleep(300);
await c.click("[data-vplayline]");
check("เล่นเฉพาะบรรทัด เริ่มเล่น", await waitFor("return window.__vidPlay().playing", 8000));
check(
  "ระหว่างเล่น ปุ่มหยุดกดได้",
  await q("return document.querySelector('[data-vstop]').getAttribute('aria-disabled') !== 'true'"),
);
check("เล่นจนจบบรรทัดแล้วหยุดเอง", await waitFor("return !window.__vidPlay().playing", 15000));
const endPos = await q(
  `const r = window.__vidLib.rate(); return [window.__vidLib.get().pos, r.frameAt(${ev0.end}, 'end')];`,
);
check("หยุดที่เฟรมสุดท้ายของบรรทัด ไม่เลยไปบรรทัดถัดไป", Math.abs(endPos[0] - endPos[1]) <= 2, endPos.join(" "));
await c.click("[data-vplay]");
await waitFor("return window.__vidPlay().playing", 8000);
await sleep(600);
await c.click("[data-vstop]");
check("กดหยุด หยุดเล่น", await waitFor("return !window.__vidPlay().playing", 4000));

/* ---------------------------------------------------------------- 114 รายการสิ่งที่ MP4 เก็บไม่ได้ */
const lost = await q(`return window.__subRemuxLib.mp4Lost([
  { kind: 'video', keep: true, lang: 'und' },
  { kind: 'audio', keep: true, lang: 'spa', langIetf: 'es-419', commentary: true },
  { kind: 'subtitle', keep: true, lang: 'chi', langIetf: 'zh-Hant', forced: true, hearingImpaired: true },
  { kind: 'subtitle', keep: false, lang: 'tha', langIetf: 'th-TH', original: true },
  { kind: 'subtitle', keep: true, lang: 'eng', langIetf: 'en' },
])`);
check(
  "MP4 บอกภาษาแบบละเอียด ป้ายพิเศษ ธงซับบังคับ ที่จะหาย เฉพาะแทร็กที่เก็บไว้",
  lost.length === 4 &&
    lost[0].includes("es-419") &&
    lost[1].includes("ป้ายเสียงบรรยาย") &&
    lost[2].includes("zh-Hant") &&
    lost[3].includes("ธงซับบังคับ") &&
    lost[3].includes("ป้ายซับคนหูหนวก") &&
    !lost.join(" ").includes("th-TH") &&
    !lost.join(" ").includes(" en "),
  lost.join(" | "),
);

/* ---------------------------------------------------------------- 118 ส่งออก PGS */
await c.click('[data-cmdmenu="tool"]');
await sleep(250);
await c.click('[data-cmd="pgs"]');
check("เมนูเครื่องมือ ส่งออกเป็น PGS เปิดหน้าต่าง", await waitFor("return !!document.querySelector('[data-pgs]')", 3000));
const pg = await q(
  "return { warn: document.querySelector('[data-pgs-warn]')?.innerText ?? '', size: document.querySelector('[data-pgs] .dd')?.innerText, path: document.querySelector('[data-pgs-path]')?.innerText }",
);
check(
  "ขนาดภาพตามหนัง ที่เก็บเป็น .sup ข้างหนัง",
  /ตามหนัง 640 × 360/.test(pg.size ?? "") && pg.path.endsWith(".sup"),
  JSON.stringify(pg),
);
check(
  "เตือนขนาดที่ไม่ใช่ของ Blu-ray (หนังทดสอบ 640 × 360)",
  pg.warn.includes("ไม่ใช่ขนาดของ Blu-ray"),
  pg.warn.replace(/\s+/g, " ").slice(0, 160),
);
await sleep(450); // รอหน้าต่างขึ้นจนทึบก่อนถ่าย
await c.shot(`${SHOT}/07-ส่งออก-PGS.png`, ".dlg", 8);
// หน้าต่างจำตัวสร้างที่เลือกครั้งล่าสุด (check-pgs เลือก SUPer ค้างได้ ซึ่งรับแค่ขนาดของ Blu-ray) · เลือกตัวสร้างของชั้นหนังเองก่อนส่งออก
await c.click('[data-pgs-engine="shelf"]');
await sleep(300);
const sup = `${TMP}/ออก.sup`;
await q(`window.__pgsTarget = ${JSON.stringify(sup)}; return 1;`);
await c.click("[data-pgs-browse]");
await sleep(200);
await c.click("[data-pgs-go]");
// แดงแล้วบอกสถานะปุ่มส่งออกกับตัวสร้างที่เลือกไว้ด้วย ไม่งั้นหน้าต่างไม่ขึ้นทั้งผลและกล่องผิดพลาดแล้วไม่รู้ว่าทำไม
check(
  "ส่งออกเสร็จ ขึ้นจำนวนภาพกับขนาด",
  await waitFor("return !!document.querySelector('[data-pgs-done]')", 120000),
  await q(
    "const g = document.querySelector('[data-pgs-go]'); const e = [...document.querySelectorAll('[data-pgs-engine]')].find((x) => x.getAttribute('aria-checked') === 'true'); return ((document.querySelector('[data-pgs-done]') ?? document.querySelector('[data-pgs-err]'))?.innerText?.replace(/\\s+/g, ' ') ?? '') + ' · ปุ่ม ' + (g?.getAttribute('aria-disabled') ?? 'กดได้') + ' ' + (g?.title ?? '') + ' · ตัวสร้าง ' + (e?.getAttribute('data-pgs-engine') ?? '?') + ' · ' + (document.querySelector('[data-pgs]')?.innerText.replace(/\\s+/g, ' ').slice(-200) ?? '')",
  ),
);
// ไฟล์เล็กกว่า 1 MB บอกเป็น KB ไม่ขึ้น 0 MB · ส่วนที่ลดสีต่อด้วยคำเชื่อม โดย
const doneT = await q("return document.querySelector('[data-pgs-done]')?.innerText?.replace(/\\s+/g, ' ') ?? ''");
check(
  "ผลส่งออกบอกขนาดเป็น KB ไม่ขึ้น 0 MB และต่อประโยคด้วยคำเชื่อม",
  /\d+ ภาพ ขนาด [\d,]+ KB/.test(doneT) && !/ 0 MB/.test(doneT) && (!/ลดสี/.test(doneT) || / โดยลดสี/.test(doneT)),
  doneT,
);
const pr = existsSync(sup)
  ? execFileSync(FP, ["-v", "error", "-show_entries", "stream=codec_name,width,height", "-of", "csv=p=0", sup])
      .toString()
      .trim()
  : "";
check("ffprobe อ่านไฟล์ .sup ได้ เป็น PGS ขนาด 640 × 360", pr.startsWith("hdmv_pgs_subtitle"), pr);
await c.shot(`${SHOT}/08-ส่งออก-PGS-เสร็จ.png`, ".dlg", 8);
await c.click("[data-pgs-go]");
check("ส่งออกชื่อเดิมซ้ำ ไม่เขียนทับ ถามตั้งชื่อใหม่", await waitFor("return !!document.querySelector('[data-pgs-exists]')", 30000));
await c.click("[data-pgs-renum]");
check(
  "ตั้งชื่อใหม่ต่อเลขแล้วส่งออกได้",
  (await waitFor("return !!document.querySelector('[data-pgs-done]')", 120000)) &&
    readdirSync(TMP).filter((f) => f.endsWith(".sup")).length === 2,
  readdirSync(TMP)
    .filter((f) => f.endsWith(".sup"))
    .join(" "),
);
await esc();
await q("delete window.__pgsTarget; return 1;");

/* ---------------------------------------------------------------- 115 เวลาเฟรมแรกของภาพ */
await q(`window.__subClear(); window.__subOpen(${JSON.stringify(LATE)}); return 1;`);
await waitFor("return / - \\d+$/.test(document.querySelector('[data-vpos]')?.innerText ?? '')", 25000);
await sleep(500);
const zero = await q("return window.__audSrc?.zero");
// -itsoffset 0.3 ที่ 25 เฟรมต่อวินาที ไฟล์เก็บเฟรมแรกที่ 0.32 (ปัดไปขอบเฟรม) เทียบกับเวลาที่ ffprobe อ่านจากไฟล์
const vStart = Number(
  String(
    execFileSync(FP, [
      "-v",
      "error",
      "-select_streams",
      "v",
      "-show_entries",
      "stream=start_time",
      "-of",
      "csv=p=0",
      LATE,
    ]),
  ).trim(),
);
check(
  "หนังที่ภาพเริ่มช้า แหล่งเสียงได้เวลาเฟรมแรกของภาพตรงไฟล์ (เสียงเลื่อนตามภาพแบบ Aegisub)",
  vStart > 0.25 && Math.abs((zero ?? -1) - vStart) < 0.002,
  `${zero} ไฟล์ ${vStart}`,
);
await q("window.__subClear(); return 1;");

/* ---------------------------------------------------------------- 119 หน้าบิตเรตไฟล์ FLAC */
await nav("บิตเรต");
await sleep(500);
await q("window.__bitrateView('new'); return 1;");
await sleep(400);
await q(`window.__brnOpen(${JSON.stringify(`${TMP}/เพลง 96k.flac`)}); return 1;`);
await waitFor(
  "return /เฉลี่ย \\d/.test(document.querySelector('.brn-side')?.innerText ?? '') && !document.querySelector('[data-brnprog]')",
  60000,
);
const br = await q(
  "return { ceil: document.querySelector('[data-brn-ceil]')?.dataset.brnCeil, text: document.querySelector('[data-brn-ceil]')?.innerText, pct: document.querySelector('[data-brn-rawpct]')?.innerText, btn: !!document.querySelector('[data-brn-graph]') }",
);
check(
  "FLAC 96 kHz 24 บิต สองช่อง เพดานเป็นเสียงดิบ 4,608 kbps",
  br.ceil === "raw" && /4[.,]6/.test(br.text ?? ""),
  JSON.stringify(br),
);
check("บอกบีบเหลือกี่เปอร์เซ็นต์ของเสียงดิบ มีปุ่มดูกราฟเสียง", /^\d+%/.test(br.pct ?? "") && br.btn, JSON.stringify(br));
await c.shot(`${SHOT}/09-บิตเรตเสียงดิบ.png`, ".brn-side", 6);
await c.click("[data-brn-graph]");
check(
  "ปุ่มดูกราฟเสียง ไปหน้ากราฟเสียงกับไฟล์เดียวกัน",
  await waitFor(
    "return getComputedStyle(document.querySelector('[data-pageslot=graph]')).display !== 'none' && (document.body.innerText.includes('เพลง 96k.flac'))",
    15000,
  ),
);

/* ---------------------------------------------------------------- 120 121 แปลงเสียง */
// หน้ากราฟเปิดไฟล์อยู่ ปุ่มสลับโหมดไม่แสดง ใช้ปุ่มแปลงเสียงบนหัวกราฟ (ใส่ไฟล์นี้เข้าคิวแล้วไปโหมดแปลง)
await waitFor("return !!document.querySelector('[data-graphconvert], [data-gmode]')", 15000);
await c.click(
  await q("return document.querySelector('[data-graphconvert]') ? '[data-graphconvert]' : '[data-gmode=\"convert\"]'"),
);
await waitFor("return !!document.querySelector('[data-convert]')", 5000);
await sleep(1200);
const drop = (paths) =>
  c.evaluate(
    `window.__TAURI_INTERNALS__.invoke('plugin:event|emit_to', { target: { kind: 'Webview', label: 'main' }, event: 'tauri://drag-drop', payload: { paths: ${JSON.stringify(paths)}, position: { x: 700, y: 400 } } })`,
  );
await q("[...document.querySelectorAll('[data-qrow] [data-qremove]')].forEach((b) => b.click()); return 1;");
await drop([`${TMP}/เพลง 96k.flac`, `${TMP}/เพลง.mp3`]);
await waitFor(
  "return document.querySelectorAll('[data-qrow]').length === 2 && ![...document.querySelectorAll('[data-qwait]')].some((x) => x.innerText === 'กำลังอ่านไฟล์')",
  30000,
);
await c.click('[data-qrow="เพลง.mp3"] [data-qto]');
await waitFor("return !!document.querySelector('[data-codec-panel]')", 10000);
await q(
  "[...document.querySelectorAll('[data-codec-panel] .seg button')].find((b) => b.innerText.trim() === 'FLAC')?.click(); return 1;",
);
await waitFor("return document.querySelector('[data-cmpsum]')?.dataset.cmpsrc === 'probe'", 20000);
const mp3 = await q(
  "return { warn: [...document.querySelectorAll('[data-codec-panel] .stat.warn')].map((x) => x.innerText).join(' '), sum: document.querySelector('[data-cmpsum]')?.innerText }",
);
check(
  "MP3 เป็น FLAC คำเตือนบอกใหญ่ขึ้นกี่เท่า แต่คุณภาพไม่ดีขึ้น",
  /ใหญ่ขึ้นราว \d+ เท่า แต่คุณภาพเสียงไม่ดีขึ้น/.test(mp3.warn),
  mp3.warn.replace(/\s+/g, " ").slice(0, 140),
);
// การ์ดชุดค่าที่เลือกต้องขึ้นขนาดเท่าหัวแผง (เดิมการ์ดใช้สูตร 4.01 MB หัวแผงใช้ผลลองแปลง 3.79 MB ค่าตั้งเดียวกันได้สองตัวเลข)
// ขนาดที่คาดของแทร็กนี้กับการ์ดเป็นขนาดเสียงล้วนทั้งคู่ (ตารางเทียบด้านบนรวมรูปปก) ต่างกันได้แค่การปัดเศษ
const cardSz = await q(
  "const on = document.querySelector('[data-codec-panel] [data-preset].on'); const head = document.querySelector('[data-headsz] b')?.innerText ?? ''; const card = [...(on?.querySelectorAll('.small') ?? [])].map((x) => x.innerText).find((t) => /ทั้งแทร็กราว/.test(t)) ?? ''; const num = (t) => { const m = /([\\d.,]+)\\s*(KB|MB)/.exec(t); return m ? Number(m[1].replace(/,/g, '')) * (m[2] === 'MB' ? 1024 : 1) : 0; }; return [head, card, num(head), num(card)];",
);
check(
  "การ์ดชุดค่าที่เลือกขึ้นขนาดเท่าหัวแผง ไม่ขึ้นสองตัวเลขสำหรับค่าตั้งเดียวกัน",
  cardSz[2] > 0 && Math.abs(cardSz[2] - cardSz[3]) / cardSz[2] <= 0.005,
  JSON.stringify(cardSz.slice(0, 2)),
);
await c.shot(`${SHOT}/10-แผงแปลงเสียง-MP3-เป็น-FLAC.png`, "[data-codec-panel]", 6);
await esc();
await c.click('[data-qrow="เพลง 96k.flac"] [data-qto]');
await waitFor("return !!document.querySelector('[data-codec-panel]')", 10000);
await q(
  "[...document.querySelectorAll('[data-codec-panel] .seg button')].find((b) => b.innerText.trim() === 'FLAC')?.click(); return 1;",
);
check(
  "แผงตั้งค่าเสียง ลองแปลงจริงเสร็จ ป้ายขนาดใช้ผลลองแปลง",
  await waitFor("return document.querySelector('[data-cmpsum]')?.dataset.cmpsrc === 'probe'", 20000),
);
const est = await q("return document.querySelector('[data-cmpb=\"ขนาด\"]')?.innerText");
await c.shot(`${SHOT}/11-แผงแปลงเสียง-ลองแปลงจริง.png`, ".cpcmp", 6);
await c.click("[data-conv-use]");
await sleep(300);
// แปลงเฉพาะไฟล์ FLAC ไฟล์ใหม่อยู่ข้างไฟล์เดิมซึ่งอยู่ในโฟลเดอร์ทดสอบ (ปุ่มเลือกโฟลเดอร์เปิดกล่องของ Windows ไม่ใช้)
await q("document.querySelector('[data-qrow=\"เพลง.mp3\"] [data-qremove]')?.click(); return 1;");
await sleep(200);
await c.click("[data-qstart]");
check(
  "แปลง FLAC เป็น FLAC เสร็จ",
  await waitFor("return document.querySelector('[data-qrow=\"เพลง 96k.flac\"]')?.dataset.qstate === 'done'", 120000),
);
const same = await q(
  "return document.querySelector('[data-qsame]')?.dataset.qsame + ' ' + (document.querySelector('[data-qsame]')?.innerText ?? '')",
);
check(
  "แปลงเสร็จติ๊กเขียว เสียงเหมือนต้นฉบับทุกบิต (MD5 ของเสียงตรงกัน)",
  same.startsWith("yes") && same.includes("เสียงเหมือนต้นฉบับทุกบิต"),
  same,
);
const outs = readdirSync(TMP).filter((f) => /^เพลง 96k.*\.flac$/.test(f) && f !== "เพลง 96k.flac");
const real = outs.length ? statSync(`${TMP}/${outs[0]}`).size : 0;
const estB = (() => {
  const m = /([\d.]+)\s*(KB|MB)/i.exec(est ?? "");
  return m ? Number(m[1]) * (m[2].toUpperCase() === "MB" ? 1048576 : 1024) : 0;
})();
check(
  "ขนาดที่คาดใกล้ขนาดจริงของไฟล์ที่แปลง ไม่เกิน 5% (เพลงสั้นกว่า 1 นาที แปลงทั้งเพลง)",
  real > 0 && Math.abs(estB - real) / real < 0.05,
  `คาด ${est} จริง ${(real / 1048576).toFixed(2)} MB`,
);
await c.shot(`${SHOT}/12-แปลงเสร็จติ๊กเขียว.png`, '[data-qrow="เพลง 96k.flac"]', 6);

export {
  p1,
  p2,
  keys,
  target,
  nk,
  w1,
  w2,
  endPos,
  lost,
  pg,
  sup,
  doneT,
  pr,
  zero,
  vStart,
  br,
  drop,
  mp3,
  cardSz,
  est,
  same,
  outs,
  real,
  estB,
};
