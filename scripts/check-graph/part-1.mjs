// part-1 · ส่วนหนึ่งของ check-graph.mjs เนื้อในบล็อก if บรรทัด 615 ถึง 938 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// มี รูปคลื่นแบบ Audacity ตัวซูม ตัวเลื่อน (พี่กัน *"พวกตัวซูม พวกตัวขยาย ตัวเลื่อนซ้ายขวา เอามาได้เลย"*)
// ไฟล์หลักเรียกตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import {
  A,
  FF,
  SONG,
  c,
  check,
  copyFileSync,
  execFileSync,
  ff,
  inked,
  openDrop,
  plotReady,
  q,
  rmSync,
  shot,
  sleep,
  text,
  view,
} from "./head.mjs";

copyFileSync(SONG, A("เพลงจริง 96k 24-bit.flac"));
// ความยาวเพลงจริงเอาจากไฟล์ เดิมเขียน 315 วินาทีตายตัวตามเพลงบนคอมห้องยา เครื่องบ้านใช้เพลงอื่น 250 วินาที (เทสเต็มเครื่องบ้าน BUGS ข้อ 500)
var SONG_SECS = Math.floor(
  Number(
    execFileSync(
      FF.replace(/ffmpeg(\.exe)?$/i, "ffprobe$1"),
      ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", SONG],
      { encoding: "utf8" },
    ).trim(),
  ),
);
// พี่กันให้แปลงเองได้ · ตัด ปกเพลง ออก (-map 0:a) · MP3 กับ AAC ใช้ 48 kHz
ff([
  "-i",
  A("เพลงจริง 96k 24-bit.flac"),
  "-map",
  "0:a",
  "-ar",
  "48000",
  "-c:a",
  "libmp3lame",
  "-b:a",
  "320k",
  A("เพลงจริง MP3 320k.mp3"),
]);
ff([
  "-i",
  A("เพลงจริง 96k 24-bit.flac"),
  "-map",
  "0:a",
  "-ar",
  "48000",
  "-c:a",
  "aac",
  "-b:a",
  "256k",
  A("เพลงจริง AAC 256k.m4a"),
]);
ff([
  "-i",
  A("เพลงจริง 96k 24-bit.flac"),
  "-map",
  "0:a",
  "-ar",
  "44100",
  "-c:a",
  "libmp3lame",
  "-b:a",
  "128k",
  A("_เพลง 128k.mp3"),
]);
ff(["-i", A("_เพลง 128k.mp3"), "-c:a", "flac", A("เพลงจริง FLAC แปลงจาก MP3.flac")]);
rmSync(A("_เพลง 128k.mp3"));

const tSong = Date.now();
await openDrop(A("เพลงจริง 96k 24-bit.flac"), "เพลงจริง 96k 24-bit");
await plotReady();
const songSecs = ((Date.now() - tSong) / 1000).toFixed(1);
await view("wave");
const infoSong = await text("[data-graphinfo]");
check(
  "เพลงจริง FLAC 96 kHz 24 บิต เปิดได้ แถบ L R การ์ดบอก FLAC 2 channels 96 kHz 24-bit",
  (await q("return [...document.querySelectorAll('[data-lane]')].map(l => l.dataset.lane).join(' ')")) === "L R" &&
    /FLAC/.test(infoSong) &&
    infoSong.includes("2 channels") &&
    infoSong.includes("96 kHz") &&
    infoSong.includes("24-bit"),
  `${infoSong} · อ่านทั้งเพลง 5 นาที 14 วินาที ใช้ ${songSecs} วินาที`,
);
await shot("26-เพลงจริง-รูปคลื่น.png");

// ---------- รูปคลื่นแบบ Audacity ตัวซูม ตัวเลื่อน (พี่กัน *"พวกตัวซูม พวกตัวขยาย ตัวเลื่อนซ้ายขวา เอามาได้เลย"*) ----------
// ช่วงสั้นหัวกราฟแสดงทศนิยม (2:22.4 ถึง 3:27.0)
const range = async () => {
  const m = (await text(".plothead span")).match(/(\d+):(\d\d(?:\.\d+)?)–(\d+):(\d\d(?:\.\d+)?)/);
  return m ? [+m[1] * 60 + +m[2], +m[3] * 60 + +m[4]] : [NaN, NaN];
};
const rangeAfter = async (prev) => {
  const t = Date.now();
  let r = await range();
  while (Date.now() - t < 15000 && r[0] === prev[0] && r[1] === prev[1]) {
    await sleep(150);
    r = await range();
  }
  await sleep(200);
  return r;
};
await q("document.querySelector('[data-style=aud]').click()");
await sleep(500);
const audInk = await inked("[data-lane] canvas");
const r0 = await range();
await c.click("[data-zoomin]");
const r1 = await rangeAfter(r0);
const lb = await c.box("[data-lanes]");
await c.send("Input.dispatchMouseEvent", {
  type: "mouseWheel",
  x: lb.left + 96 + (lb.w - 96) * 0.25,
  y: lb.top + 30,
  deltaX: 0,
  deltaY: -120,
  modifiers: 2,
});
const r2 = await rangeAfter(r1);
const tb = await c.box("[data-tscroll] .thumb");
await c.send("Input.dispatchMouseEvent", {
  type: "mousePressed",
  x: tb.x,
  y: tb.y,
  button: "left",
  buttons: 1,
  clickCount: 1,
});
await c.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: tb.x + 120, y: tb.y, button: "left", buttons: 1 });
await c.send("Input.dispatchMouseEvent", {
  type: "mouseReleased",
  x: tb.x + 120,
  y: tb.y,
  button: "left",
  buttons: 0,
  clickCount: 1,
});
const r3 = await rangeAfter(r2);
await c.click('[data-vz="2"]');
await sleep(400);
const sp = (r) => r[1] - r[0];
check(
  "รูปคลื่นแบบ Audacity วาดได้ · ปุ่มซูมเข้าเหลือครึ่งช่วง",
  audInk > 0.05 && Math.abs(sp(r1) - sp(r0) / 2) <= 2,
  `${r0.join("–")} → ${r1.join("–")} วิ`,
);
check(
  "Ctrl หมุนล้อเมาส์ ซูมเข้าอีกครึ่ง ตรึงจุดที่ชี้",
  Math.abs(sp(r2) - sp(r1) / 2) <= 2 && r2[0] >= r1[0] - 1 && r2[1] <= r1[1] + 1,
  `${r1.join("–")} → ${r2.join("–")} วิ`,
);
check(
  "ลากแถบเลื่อนไปขวา ช่วงที่ดูเลื่อนตาม ความยาวช่วงเท่าเดิม",
  r3[0] > r2[0] && Math.abs(sp(r3) - sp(r2)) <= 1,
  `${r2.join("–")} → ${r3.join("–")} วิ`,
);
check("ปุ่มขยายแนวตั้ง 2× กดได้", await q("return document.querySelector('[data-vz=\"2\"]').classList.contains('on')"));
await shot("26ข-เพลงจริง-แบบAudacity-ซูม.png");

// ไม้บรรทัดตัวเลขอยู่นอกกราฟ (พี่กัน *"เอาตัวนี้ออกมาข้างนอก ไม่เอาทับกราฟ"*) · ขอบเวลา แถบทั้งเรื่อง แถบเลื่อน ตรงกับขอบคลื่นทั้งซ้ายขวา
const geo =
  await q(`const cv = document.querySelector('[data-lane] canvas.cv').getBoundingClientRect(), ru = document.querySelector('[data-lane] [data-vrul]')?.getBoundingClientRect();
  const e = (s) => document.querySelector(s).getBoundingClientRect(), tr = e('.ruler'), ts = e('[data-tscroll]'), ov = e('[data-ovw]');
  return { rulers: document.querySelectorAll('[data-vrul]').length, lanes: document.querySelectorAll('[data-lane]').length, rulRight: ru ? Math.round(ru.right - cv.left) : null,
    dl: [tr.left, ts.left, ov.left].map((x) => Math.round(x - cv.left)), dr: [tr.right, ts.right, ov.right].map((x) => Math.round(x - cv.right)) };`);
check(
  "แบบ Audacity มีไม้บรรทัดตัวเลขนอกกราฟทุกแถบ ชิดซ้ายของคลื่นไม่ทับ · ขอบเวลา แถบเลื่อน แถบทั้งเรื่อง ตรงขอบคลื่น",
  geo.rulers === geo.lanes && geo.rulRight <= 0 && [...geo.dl, ...geo.dr].every((d) => Math.abs(d) <= 1),
  JSON.stringify(geo),
);

// แถบเลื่อนแนวตั้งบีบคลื่น (พี่กัน *"ขอเส้นเเนวตั้ง ที่เอาไว้เลื่อนบีบเส้นกราฟด้วย เพราะตามรูป ตัวกราฟมันเกินกรอบไป"*)
// นับจุดสีคลื่นในแถวบนสุด 6% ของแถบแรก · 2 เท่าคลื่นล้นถึงขอบ บีบแล้วต้องไม่มี
const topInk = () =>
  q(`const cv = document.querySelector('[data-lane] canvas.cv'), g = cv.getContext('2d'), rows = Math.max(2, Math.round(cv.height * 0.06));
  const [r, gg, b] = getComputedStyle(document.querySelector('.agfoot .lg i')).backgroundColor.match(/\\d+/g).map(Number), d = g.getImageData(0, 0, cv.width, rows).data;
  let n = 0; for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - r) + Math.abs(d[i + 1] - gg) + Math.abs(d[i + 2] - b) < 18) n++; return n / (d.length / 4);`);
const ink2 = await topInk();
const kb = await c.box("[data-vzknob]");
const vzEnd = await q("return document.querySelector('[data-vzoom]').getBoundingClientRect().bottom - 2");
await c.send("Input.dispatchMouseEvent", {
  type: "mousePressed",
  x: kb.x,
  y: kb.y,
  button: "left",
  buttons: 1,
  clickCount: 1,
});
await c.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: kb.x, y: vzEnd, button: "left", buttons: 1 });
await c.send("Input.dispatchMouseEvent", {
  type: "mouseReleased",
  x: kb.x,
  y: vzEnd,
  button: "left",
  buttons: 0,
  clickCount: 1,
});
await sleep(400);
const vzSq = await text("[data-vzval]"),
  inkSq = await topInk(),
  segOff = await q("return !document.querySelector('[data-vz].on')");
check(
  "ลากแถบแนวตั้งลง บีบคลื่นเหลือต่ำกว่า 1 เท่า คลื่นไม่ล้นกรอบ · ปุ่ม 1× 2× 4× ไม่ติดสักปุ่ม",
  parseFloat(vzSq) < 1 && ink2 > 0.2 && inkSq === 0 && segOff,
  `2× สีคลื่นในแถวบน ${(ink2 * 100).toFixed(0)}% · บีบ ${vzSq} เหลือ ${(inkSq * 100).toFixed(1)}%`,
);
await shot("26ค-เพลงจริง-บีบแนวตั้ง.png");
const tk = await c.box("[data-vzoom] .track");
await c.send("Input.dispatchMouseEvent", {
  type: "mousePressed",
  x: tk.x,
  y: tk.top + 8,
  button: "left",
  buttons: 1,
  clickCount: 1,
});
await c.send("Input.dispatchMouseEvent", {
  type: "mouseReleased",
  x: tk.x,
  y: tk.top + 8,
  button: "left",
  buttons: 0,
  clickCount: 1,
});
await sleep(200);
const vzHi = await text("[data-vzval]");
await c.send("Input.dispatchMouseEvent", {
  type: "mousePressed",
  x: tk.x,
  y: tk.top + 8,
  button: "left",
  buttons: 1,
  clickCount: 2,
});
await c.send("Input.dispatchMouseEvent", {
  type: "mouseReleased",
  x: tk.x,
  y: tk.top + 8,
  button: "left",
  buttons: 0,
  clickCount: 2,
});
await c.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: tk.x - 300, y: tk.top + 8 });
await sleep(300);
// ที่จับใต้กราฟ ลากลงขยายความสูง (พี่กัน *"ใ้ห้ระบบมันขยายกราฟลงมาได้มากกว่านี้ ตอนนี้มันเเค่สองเเถบที่โคตรจะชิดกัน"*)
const laneHs = () =>
  q(
    "return [...document.querySelectorAll('[data-lane] canvas.cv')].map((c) => Math.round(c.getBoundingClientRect().height))",
  );
const gapPx = await q(
  "const l = [...document.querySelectorAll('[data-lane]')]; return Math.round(l[1].getBoundingClientRect().top - l[0].getBoundingClientRect().bottom)",
);
const h0 = await laneHs();
check(
  "แถบกราฟสองช่องสูงอย่างน้อย 120 เท่ากัน ห่างกัน 6 px · ไม่มีที่จับลากปรับความสูง (พี่กันสั่งเอาออก 9 พ.ย. 2569)",
  h0.length === 2 &&
    h0[0] >= 120 &&
    h0[0] === h0[1] &&
    gapPx === 6 &&
    !(await q("return !!document.querySelector('[data-lanegrip]')")),
  h0.join(" · "),
);

// ลากไฮไลต์ตัวหนังสือไม่ได้ ยกเว้นหน้าข้อมูลไฟล์ (พี่กัน *"โปรแกรมไม่ควรไฮไลต์แบบนี้ได้ ยกเว้นหน้าที่ปล่อยให้ copy"*)
const ib = await c.box("[data-graphinfo]");
await c.send("Input.dispatchMouseEvent", {
  type: "mousePressed",
  x: ib.left + 10,
  y: ib.top + 10,
  button: "left",
  buttons: 1,
  clickCount: 1,
});
await c.send("Input.dispatchMouseEvent", {
  type: "mouseMoved",
  x: ib.left + ib.w - 10,
  y: ib.top + ib.h - 10,
  button: "left",
  buttons: 1,
});
await c.send("Input.dispatchMouseEvent", {
  type: "mouseReleased",
  x: ib.left + ib.w - 10,
  y: ib.top + ib.h - 10,
  button: "left",
  buttons: 0,
  clickCount: 1,
});
const selTxt = await q("return getSelection().toString()");
const copyPage = await q(
  "const d = document.createElement('div'); d.dataset.infoPage = ''; const b = document.createElement('button'); d.append(b); document.body.append(d); const r = [getComputedStyle(d).userSelect, getComputedStyle(b).userSelect]; d.remove(); return r.join(' ')",
);
check(
  "ลากเมาส์ทับการ์ดข้อมูลเสียง ไม่ติดไฮไลต์ · หน้าข้อมูลไฟล์ยังเลือกข้อความได้ ปุ่มในหน้านั้นไม่ได้",
  selTxt === "" && copyPage === "text none",
  `ไฮไลต์ได้ "${selTxt.slice(0, 30)}" · หน้าข้อมูลไฟล์ ${copyPage}`,
);
check(
  "กดบนแถบแนวตั้งกระโดดไปจุดนั้น · ดับเบิลคลิกกลับ 1 เท่า ปุ่ม 1× ติด",
  parseFloat(vzHi) > 4 &&
    (await text("[data-vzval]")) === "1×" &&
    (await q("return document.querySelector('[data-vz=\"1\"]').classList.contains('on')")),
  `กดบนสุด ${vzHi} · ดับเบิลคลิก ${await text("[data-vzval]")}`,
);
// แถบซูมเวลาแนวนอน ระหว่างปุ่มแว่นขยาย (พี่กัน *"เรามีย่อขยายเเนวตั้งเเล้ว ยังเหลือย่อขยายเเนวนอนนะ"* · *"เอาตอนนี้เลย"*)
const drag = async (x0, y0, x1) => {
  await c.send("Input.dispatchMouseEvent", {
    type: "mousePressed",
    x: x0,
    y: y0,
    button: "left",
    buttons: 1,
    clickCount: 1,
  });
  await c.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: x1, y: y0, button: "left", buttons: 1 });
  await c.send("Input.dispatchMouseEvent", {
    type: "mouseReleased",
    x: x1,
    y: y0,
    button: "left",
    buttons: 0,
    clickCount: 1,
  });
  await sleep(600);
};
const rh0 = await range(),
  hk = await c.box("[data-hzknob]");
await drag(hk.x, hk.y, hk.x + 18);
const rh1 = await rangeAfter(rh0),
  mid = (r) => (r[0] + r[1]) / 2;
await shot("26จ-เพลงจริง-แถบซูมเวลา.png");
const hk1 = await c.box("[data-hzknob]"),
  htr = await c.box("[data-hzoom] .track");
await drag(hk1.x, hk1.y, htr.left - 40);
const rh2 = await rangeAfter(rh1),
  allOn = await q("return document.querySelector('[data-zoom=\"all\"]').classList.contains('on')");
const kxAll = (await c.box("[data-hzknob]")).x;
await c.click("[data-zoomin]");
await sleep(500);
const kxIn = (await c.box("[data-hzknob]")).x;

export {
  SONG_SECS,
  tSong,
  songSecs,
  infoSong,
  range,
  rangeAfter,
  audInk,
  r0,
  r1,
  lb,
  r2,
  tb,
  r3,
  sp,
  geo,
  topInk,
  ink2,
  kb,
  vzEnd,
  vzSq,
  inkSq,
  segOff,
  tk,
  vzHi,
  laneHs,
  gapPx,
  h0,
  ib,
  selTxt,
  copyPage,
  drag,
  rh0,
  hk,
  rh1,
  mid,
  hk1,
  htr,
  rh2,
  allOn,
  kxAll,
  kxIn,
};
