// part-2 · ส่วนหนึ่งของ head.mjs บรรทัด 327 ถึง 610 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// ไฟล์หลักนำเข้าส่วนต่าง ๆ ตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import {
  A,
  broken,
  c,
  check,
  clickText,
  count,
  existsSync,
  hoverMid,
  inked,
  inv,
  join,
  openDrop,
  plotReady,
  q,
  scr,
  shot,
  shotHere,
  sleep,
  text,
  view,
  vtext,
  waitFor,
} from "./part-1.mjs";

check(
  "5.1 เลื่อนฝั่งกราฟได้ถ้าสูงเกินกล่อง แถวปุ่มล่างเห็นครบเสมอ",
  (scr.over === 0 || scr.top > 0) && scr.footBottom <= scr.boxBottom,
  JSON.stringify(scr),
);

await q("document.querySelector('[data-style=bars]').click()");
await sleep(300);
check(
  "ปุ่มแบบแท่ง เปลี่ยนเป็นแท่ง",
  (await q("return document.querySelector('[data-style=bars]').classList.contains('on')")) &&
    (await inked("[data-lane='FL'] canvas")) > 0.02,
);
await shot("04-รูปคลื่นแบบแท่ง.png");
await q("document.querySelector('[data-style=aud]').click()");
await sleep(200);

/* ---------- 3 ซูม ชี้อ่านค่า ซ่อนช่อง ---------- */
await c.evaluate(`document.querySelector('[data-zoom="30"]').click()`);
await sleep(1500);
const head30 = await text(".plothead");
// เส้นตั้งกับกล่องบอกค่าขึ้นเฉพาะตอนเมาส์ชี้ (พี่กัน 7 พ.ย. 2569 *"ต้องให้เเสดงเฉพาะเมาส์ชี้"*)
await c.move(500, 12);
await sleep(200);
const xhBefore = (await count("[data-plot] .xh")) + (await count("[data-plot] .tip"));
await hoverMid("[data-lanes]", 0.8, 0.4);
const tipRows = await count(".tip .r b"),
  tipAt = await text(".tip .t");
check(
  "ซูม 30 วินาที ก่อนชี้ไม่มีเส้นตั้งกับกล่องค่า · ชี้บนกราฟแล้วขึ้นกล่องค่าทุกช่องที่เวลานั้น 6 แถว",
  tipRows === 6 && /–/.test(head30) && xhBefore === 0,
  `${head30} · ก่อนชี้มี ${xhBefore} ชิ้น · ชี้แล้ว ${tipAt} · ${tipRows} แถว`,
);
await shotHere("05-ซูมแล้วชี้อ่านค่า.png");
await c.move(500, 12);
await sleep(200);
check("เอาเมาส์ออกจากกราฟ เส้นตั้งกับกล่องค่าหาย", (await count("[data-plot] .xh")) + (await count("[data-plot] .tip")) === 0);
await c.click('.spk .s[aria-label="ซ่อนช่อง LFE"]');
await sleep(300);
const hid = await text(".apanel .card h3");
check(
  "กดลำโพง LFE ในแผนผัง แถบอยู่ครบ 6 แถบ ช่องนั้นขึ้นปิดลำโพง",
  (await count("[data-lane]")) === 6 && (await count("[data-off]")) === 1 && hid.includes("แสดง 5 จาก 6 ช่อง"),
  hid,
);
await shot("06-ซ่อนช่องเบส.png");
await c.click('.spk .s[aria-label="แสดงช่อง LFE"]');
await sleep(200);

/* ---------- 4 ความถี่ · ชุด 5 รวมเข้าหน้าความถี่ ตรวจที่ส่วน 7 (11 พ.ย. 2569) ---------- */
await c.evaluate(`document.querySelector('[data-zoom="all"]').click()`).catch(() => {});
await sleep(300);

/* ---------- 5 ความดัง ---------- */
await view("loud");
const tiles = await text("[data-graphtiles]");
check("แบบความดัง การ์ดความดังรวมเป็นตัวเลข LUFS จาก EBU R128", /−?\d+\.\d LUFS/.test(tiles) && /dBTP/.test(tiles), tiles);
const loudTip = await (async () => {
  await hoverMid("[data-loudbox]", 0.5, 0.5);
  return text(".tip");
})();
check("เส้นความดังต่อเนื่อง ชี้กลางเรื่องได้ค่าราว −22 LUFS ไม่ตกลง −70", /−2\d\.\d LUFS/.test(loudTip), loudTip);
await shot("09-ความดัง.png");
await c.click("[data-table]");
await sleep(200);
check("ดูเป็นตาราง ขึ้นตารางยอดเสียงทุกช่อง 6 แถว", (await count("[data-graphtable] tbody tr")) === 6);
await shot("09ข-ความดัง-ตาราง.png", "[data-graphtable]");
await c.click("[data-table]");

/* ---------- 6 ซ้อนเทียบ · ไม่มีแบบนี้แล้วตั้งแต่ชุด 5 (11 พ.ย. 2569) ---------- */

/* ---------- 7 วิเคราะห์ ---------- */
await view("spek");
await sleep(600);
const spekInk = await inked("[data-spek]");
const vTone = await vtext();
check(
  "แบบวิเคราะห์ วาดความถี่พื้นดำ · ไฟล์เสียงโทนล้วน บอกว่าแทบไม่มีเสียงสูง ดูไม่ได้ว่าแปลงมาไหม ไม่หาว่าไฟล์ปลอม",
  spekInk > 0.02 && vTone.includes("แทบไม่มีเสียงสูง"),
  `จุดที่มีสี ${spekInk} · ${vTone}`,
);
await shot("11-วิเคราะห์-ความร้อน.png");

/* ---------- 8 ความถี่เฉลี่ย ---------- */
await view("psd");
await waitFor("return !!document.querySelector('[data-psdchecks]')", 30000);
await hoverMid("[data-psdbox]", 0.35, 0.5);
// ช่องบอกค่าใต้กราฟแบบ Cursor กับ Peak ของ Audacity · รูปแบบ 1,234 Hz (A5) = −30 dB
const psdCur = await text("[data-psdcursor]"),
  psdPk = await text("[data-psdpeak]");
check(
  "แบบความถี่เฉลี่ย (หน้าตาแบบ Audacity) ชี้แล้วช่องใต้กราฟบอกความถี่ โน้ต ค่า และยอดใกล้สุด",
  /^[\d,]+ Hz \([A-G]#?-?\d+\) = /.test(psdCur) && /^[\d,]+ Hz \([A-G]#?-?\d+\) = −?[\d.]+ dB$/.test(psdPk),
  `${psdCur} · ${psdPk}`,
);
await shotHere("12-ความถี่เฉลี่ย.png");
const psdXhOn = await count("[data-psdbox] .xh");
await c.move(500, 12);
await sleep(200);
check(
  "ความถี่เฉลี่ย เส้นตั้งขึ้นตอนชี้ เอาเมาส์ออกแล้วหาย ช่องบอกค่าใต้กราฟยังอยู่",
  psdXhOn === 1 && (await count("[data-psdbox] .xh")) === 0 && (await count("[data-psdcursor]")) === 1,
  `ชี้ ${psdXhOn} เส้น · ออกแล้ว ${await count("[data-psdbox] .xh")} เส้น`,
);
await c.click('[data-psdrange="60"]');
await c.click("[data-psdgrid] .switch");
await sleep(300);
const gridOff = await q("return document.querySelector('[data-psdgrid] .switch').getAttribute('aria-checked')");
check(
  "ปุ่มช่วง 60 dB กับสวิตช์เส้นตาราง กดได้",
  (await q("return document.querySelector('[data-psdrange=\"60\"]').classList.contains('on')")) && gridOff === "false",
  `เส้นตาราง ${gridOff}`,
);
await shot("12ข-ความถี่เฉลี่ย-60dB-ไม่มีเส้นตาราง.png");
await c.click('[data-psdrange="90"]');
await c.click("[data-psdgrid] .switch");
await sleep(200);

/* ---------- 9 ชุดสี ---------- */
await view("wave");
await c.click('[data-theme="ฟ้า"]');
await sleep(300);
const pref = await q("return JSON.parse(localStorage.getItem('graph-prefs') ?? '{}')");
check(
  "เปลี่ยนชุดสีเป็นฟ้า จำค่าไว้ เปิดครั้งหน้ายังเป็นฟ้า",
  pref.theme === "ฟ้า" && (await q("return document.querySelector('.sws .sw.on')?.dataset.theme")) === "ฟ้า",
  JSON.stringify(pref),
);
await shot("13-ชุดสีฟ้า.png");
await c.click('[data-theme="ชมพู"]');
await sleep(200);

/* ---------- 10 ทางเข้าจากหน้าต่างผลตรวจ ---------- */
await clickText("button.nav", "ตรวจไฟล์");
await waitFor("return !!document.querySelector('[data-ckrow=\"เสียกลางเรื่อง (2022)\"]')", 5000);
await c.click('[data-ckrow="เสียกลางเรื่อง (2022)"] .ckname');
await sleep(400);
const realSpans = await text("[data-ckspans]");
check(
  "ผลตรวจจริงที่เสียแค่ภาพ ไม่มีปุ่มดูกราฟเสียงช่วงนี้ (มอคอัป ปุ่มนี้มีเฉพาะจุดเสียที่เป็นเสียง)",
  !(await count("[data-ckgraph]")) && !/เสียง/.test(realSpans.replace("เสียอะไร", "")),
  realSpans,
);
await c.evaluate("[...document.querySelectorAll('.dlg .btn')].find(b => b.innerText === 'ปิด')?.click()");
await sleep(200);
// ผลตรวจที่มีจุดเสียเป็นเสียง ตั้งด้วยคำสั่งเทส (ตัวตรวจจริงจับไฟล์ทดสอบนี้ได้แค่ภาพแตก)
await inv("dev_set_check", {
  path: broken.path,
  status: "bad",
  sha256: null,
  checkAt: Math.floor(Date.now() / 1000),
  spans: [{ from: 30, to: 31, what: "ภาพแตกเป็นสี่เหลี่ยมและเสียงเงียบหายไป 1 วินาที" }],
});
await sleep(400);
await c.click('[data-ckrow="เสียกลางเรื่อง (2022)"] .ckname');
await sleep(400);
const hasCkGraph = await count("[data-ckgraph]");
await shot("14-หน้าต่างผลตรวจ-ปุ่มดูกราฟเสียง.png", ".dlg");
await c.click("[data-ckgraph]");
await plotReady();
await sleep(1500);
const headCk = await text(".plothead");
const marks = await text("[data-mark]");
check(
  "หน้าต่างผลตรวจ ปุ่มดูกราฟเสียงช่วงนี้ พาไปหน้ากราฟ ซูม 30 วินาทีรอบจุดเสีย และมีแถบแดงผลตรวจ",
  hasCkGraph === 1 && headCk.includes("0:15–0:45") && marks.includes("ผลตรวจ"),
  `${headCk} · ${marks}`,
);
await shot("15-กราฟจากผลตรวจ-แถบแดง.png");

/* ---------- 11 ทางเข้าจากแผงขวาของชั้นวาง ---------- */
await clickText("button.nav", "ชั้นวางหนัง");
await sleep(500);
await c.book("ดาวเหนือ (2023)");
await sleep(300);
// แผงขวายาวกว่าจอ ปุ่มที่ 7 อยู่ล่างสุด เลื่อนแผงลงก่อนถ่ายกลุ่มปุ่ม
await c.evaluate("document.querySelector('[data-shelfgraph]').scrollIntoView({ block: 'end' })");
await sleep(200);
await shot("16-แผงขวา-ปุ่มกราฟเสียง.png", ".detail .actions");
await c.click("[data-shelfgraph]");
await plotReady();
check(
  "แผงขวาของชั้นวาง ปุ่มกราฟเสียงเต็มแถว พาไปหน้ากราฟของเรื่องนั้น",
  (await text(".fchip .nm")).startsWith("ดาวเหนือ (2023)"),
  await text(".fchip .nm"),
);

/* ---------- 12 ไฟล์เสียงอย่างเดียว ลากมาวาง ---------- */
const d71 = await openDrop(A("ทดสอบลำโพง 7.1.flac"), "ทดสอบลำโพง 7.1");
await plotReady();
const lanes71 = await q("return [...document.querySelectorAll('[data-lane]')].map(l => l.dataset.lane).join(' ')");
const meta71 = await text(".fchip .meta");
check(
  "ลากไฟล์เสียง 7.1 มาวาง เปิดได้ แถบ 8 ช่อง แผนผังลำโพง 8 ตัว บอกว่าเป็นไฟล์เสียง",
  d71 && lanes71 === "FL FR FC LFE BL BR SL SR" && (await count(".spk .s")) === 8 && meta71.includes("ไฟล์เสียง"),
  `${lanes71} · ${meta71}`,
);
await shot("17-ไฟล์เสียง-7.1.png");

await openDrop(A("เพลง 96k 24-bit.flac"), "เพลง 96k 24-bit");
await plotReady();
const info96 = await text("[data-graphinfo]");
await view("spek");
await sleep(500);
const v96 = await vtext();
check(
  "FLAC 96 kHz 24 บิต การ์ดบอก 96 kHz 24-bit · วิเคราะห์ไม่ขึ้นเตือนไฟล์ปลอม",
  info96.includes("96 kHz") && info96.includes("24-bit") && !v96.includes("แปลงมาจาก"),
  `${info96} · ${v96}`,
);
await shot("18-FLAC-96k-ของจริง.png");

await openDrop(A("FLAC แปลงจาก MP3.flac"), "FLAC แปลงจาก MP3");
await plotReady();
await sleep(500);
const vFake = await vtext();
check("FLAC ที่แปลงมาจาก MP3 ขึ้นเตือนว่าน่าจะแปลงมา คุณภาพไม่ได้ดีกว่าต้นทาง", vFake.includes("แปลงมาจาก MP3 หรือ AAC"), vFake);
await shot("19-FLAC-ปลอม.png");

// AUDIT ข้อ 2 · เดิม WavPack ที่แปลงจาก MP3 ขึ้นว่าไม่มีร่องรอยการตัด และ TTA ไม่ถูกตรวจ
for (const [f, nm] of [
  ["WavPack แปลงจาก MP3.wv", "WavPack"],
  ["TTA แปลงจาก MP3.tta", "TTA"],
]) {
  await openDrop(A(f), f.replace(/\.[^.]+$/, ""));
  await plotReady();
  await sleep(500);
  const v = await vtext();
  check(
    `${nm} ที่แปลงมาจาก MP3 ขึ้นเตือนว่าน่าจะแปลงมา`,
    (await count("[data-spekverdict].warn")) === 1 &&
      v.includes(`เป็นไฟล์ ${nm}`) &&
      v.includes("แปลงมาจาก MP3 หรือ AAC") &&
      !v.includes("ไม่มีร่องรอย"),
    v,
  );
}
await openDrop(A("WavPack แปลงจาก MP3 320.wv"), "WavPack แปลงจาก MP3 320");
await plotReady();
await sleep(500);
const v320 = await vtext();
check(
  "WavPack ขอบตัดตรงแต่สูงกว่าเกณฑ์ ไม่ขึ้นเตือน และไม่บอกว่าไม่มีร่องรอย",
  (await count("[data-spekverdict].warn")) === 0 && v320.includes("ขอบบนตัดตรงแต่อยู่สูง") && !v320.includes("ไม่มีร่องรอย"),
  v320,
);

await openDrop(A("อัดใกล้ปลั๊ก มีเสียงฮัม.wav"), "อัดใกล้ปลั๊ก");
await plotReady();
await view("psd");
await waitFor("return !!document.querySelector('[data-psdchecks]')", 30000);
const vHum = await text("[data-psdcheck=hum]").catch(() => "");
const pkHum = await text("[data-psdpeak]");
check(
  "เสียงอัดใกล้ปลั๊ก ความถี่เฉลี่ยขึ้นเตือนเสียงฮัมจากไฟบ้าน ยอดแคบที่ 50 100 150 Hz · ยอดใกล้สุดบอก 50 Hz",
  vHum.includes("เสียงหึ่งจากไฟบ้าน") && vHum.includes("ยอดแคบที่ 50 100 150 Hz") && pkHum.startsWith("50 Hz"),
  `${vHum} · ${pkHum}`,
);
await shot("20-เสียงฮัม-50Hz.png");

await view("wave");
await openDrop(A("เสียงเดียว.mp3"), "เสียงเดียว");
await plotReady();
const lanesMono = await q("return [...document.querySelectorAll('[data-lane]')].map(l => l.dataset.lane).join(' ')");
// ไม่มีปุ่มซ้อนเทียบแล้วตั้งแต่ชุด 6 (รวมเข้าความดัง) ตรวจแค่แถบเดียวชื่อ M
check("MP3 เสียงเดียว แถบเดียวชื่อ M", lanesMono === "M", lanesMono);
await shot("21-เสียงเดียว.png");

await openDrop(A("อัดหน้าจอไม่มีเสียง.mp4"), "อัดหน้าจอไม่มีเสียง");
await waitFor("return !!document.querySelector('[data-grapherror]')", 10000);
const noAudio = await text("[data-grapherror]");
check(
  "วิดีโอไม่มีแทร็กเสียง ขึ้นข้อความบอก ไม่มีปุ่มอ่านใหม่",
  noAudio.includes("ไม่มีแทร็กเสียง") && !(await count("[data-graphretry]")),
  noAudio,
);
await shot("22-ไม่มีแทร็กเสียง.png");

/* ---------- 12ข เพลงจริงจากพี่กัน FLAC 96 kHz 24 บิต (ได้มา 7 พ.ย. 2569 · ไม่ขึ้น git · สำเนาตั้งชื่อกลาง ๆ) ---------- */
// ใช้เพลงแรกที่มี · 12 CRYst-Alise อยู่เครื่อง รพ. · 01. Avid อยู่เครื่องบ้าน FLAC 96 kHz 24 บิต มีปก (พี่กันให้ใช้แทน 13 ธ.ค. 2569 "อันนี้ใช้เป็นตัวเทสเสียง")
const SONG =
  ["12 CRYst-Alise.flac", "01. Avid.flac"].map((n) => join("test-media", "จากพี่กัน", n)).find((p) => existsSync(p)) ??
  join("test-media", "จากพี่กัน", "12 CRYst-Alise.flac");

export {
  head30,
  xhBefore,
  tipRows,
  tipAt,
  hid,
  tiles,
  loudTip,
  spekInk,
  vTone,
  psdCur,
  psdPk,
  psdXhOn,
  gridOff,
  pref,
  realSpans,
  hasCkGraph,
  headCk,
  marks,
  d71,
  lanes71,
  meta71,
  info96,
  v96,
  vFake,
  v320,
  vHum,
  pkHum,
  lanesMono,
  noAudio,
  SONG,
};
