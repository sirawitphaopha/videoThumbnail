// part-1 · ส่วนหนึ่งของ check-subtools.mjs เนื้อในบล็อก try บรรทัด 103 ถึง 276 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// มี ① ตรรกะ · ② กดจริง · เมนูเครื่องมือ
// ไฟล์หลักเรียกตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import {
  MOVIE,
  RS,
  S,
  SHOT,
  ST,
  c,
  check,
  clickSel,
  nav,
  q,
  setOrig,
  sleep,
  snapDoc,
  styles,
  waitFor,
} from "./head.mjs";

await q(
  `try { localStorage.setItem('se-aud', JSON.stringify({ link: false, volume: 0 })); localStorage.setItem('se-vauto', '0'); localStorage.removeItem('se-style-sample'); } catch {} return 1;`,
);
await q("location.reload(); return 1;").catch(() => {});
await sleep(2500);
await nav("ซับไตเติล");
await c.ready("__subClear");
await sleep(300);
await q("window.__subClear(); window.__subOpen(" + JSON.stringify(MOVIE) + "); return 1;");
check("เปิดหนังทดสอบแล้วมีเมนูเครื่องมือ", await waitFor("return !!document.querySelector('[data-cmdmenu=tool]')", 20000));
await waitFor("return !!window.__vidLib.rate()", 20000);
await sleep(600);
setOrig(await snapDoc());
const E0 = await q(
  `return ${S}.get().doc.events.map((e) => ({ id: e.id, start: e.start, style: e.style, text: e.text, comment: e.comment }));`,
);
const at = (ms) => E0.findIndex((e) => e.start === ms && !e.comment);
const A = at(500),
  B = at(4100),
  F = at(12000);
const S0 = await styles();
check(
  "ซับในหนังมี 3 สไตล์ Default ป้ายในฉาก Song",
  JSON.stringify(S0.map((f) => f[0])) === JSON.stringify(["Default", "ป้ายในฉาก", "Song"]),
  JSON.stringify(S0.map((f) => f[0])),
);

// ================================================================ ① ตรรกะ
const lib = await q(`const L = ${ST}, R = ${RS}, d = ${S}.get().doc;
  const c = L.parseColor('&H8000FF00');
  const same = d.styles.every((s) => JSON.stringify(L.writeStyle(d, L.readStyle(d, s), s)) === JSON.stringify(s.fields));
  // สไตล์ที่เขียนต่างจากแบบที่โปรแกรมเขียน (สีตัวพิมพ์เล็ก 2.50 052) แก้ช่องเดียว ช่องอื่นต้องได้ข้อความเดิม
  const odd = { id: 999, fields: d.styles[0].fields.map((x, i) => (i === 3 ? '&h00ffffff' : i === 16 ? '2.50' : i === 21 ? '036' : x)), pre: [], raw: [] };
  const ov = L.readStyle(d, odd); ov.size = 60;
  const oddOut = L.writeStyle(d, ov, odd);
  const r = R.resample(d, { srcW: 1280, srcH: 720, dstW: 1920, dstH: 1080, mode: 'add', margin: [0, 0, 0, 0] });
  const ev = (ms) => r.events.find((e) => e.start === ms && !e.comment);
  const ar = R.resample(d, { srcW: 640, srcH: 480, dstW: 1280, dstH: 720, mode: 'add', margin: [0, 0, 0, 0] });
  const sx = R.resample(d, { srcW: 640, srcH: 480, dstW: 1280, dstH: 720, mode: 'stretch', margin: [0, 0, 0, 0] });
  const rm = R.resample(d, { srcW: 640, srcH: 480, dstW: 1280, dstH: 720, mode: 'remove', margin: [0, 0, 0, 0] });
  const k = { margin: [0, 0, 0, 0], rx: 1.5, ry: 1.5, rm: 1.5, ar: 1 };
  const B = String.fromCharCode(92);
  const t = (s) => R.resampleText(s.split('~').join(B), k);
  return {
    color: [c, L.fmtColor(c), L.fmtColor(L.parseColor('&H00A0FF&')), L.parseColor('16777215')],
    g: [L.fmtG(48), L.fmtG(2.5), L.fmtG(1 / 3), L.fmtG(3.75)],
    same, odd: [oddOut[2], oddOut[3], oddOut[16], oddOut[21]], res: L.playRes(d),
    styles: r.styles.map((s) => s.fields),
    info: [L.infoGet(r, 'PlayResX'), L.infoGet(r, 'PlayResY')],
    p: ev(4000).text, d: [ev(8300).text, ev(8300).marginL, ev(8300).marginR, ev(8300).marginV], a: ev(500).text,
    tags: [
      t('{~move(10,20,30,40,0,500)~clip(0,0,100,100)}x'),
      t('{~t(0,500,~fs80~bord2.5)~fscx120~fs+5~blur2}x'),
      t('{~p1}m 0 0 l 100 0 100 100{~p0}ข้อความ'),
      t('{หมายเหตุ ไม่ใช่แท็ก}{~pos( 10 , 20 )~iclip(m 0 0 l 10 10)}x'),
      t('{~an8~pbo3~xbord1~yshad2}x'),
    ].map((x) => x.split(B).join('~')),
    arPos: R.resampleText('{' + B + 'pos(320,240)}x', { margin: [106, 106, 0, 0], rx: 1280 / 852, ry: 1.5, rm: Math.sqrt(1280 / 852 * 1.5), ar: 1 }).split(B).join('~'),
    arStyle: ar.styles[0].fields, sxStyle: sx.styles[0].fields, rmStyle: rm.styles[0].fields, arInfo: [L.infoGet(ar, 'PlayResX'), L.infoGet(ar, 'PlayResY')],
    pT: ev(4000).text.split(B).join('~'), dT: ev(8300).text.split(B).join('~'),
  };`);
check(
  "สี &H8000FF00 อ่านได้เขียว ความโปร่ง 128 เขียนกลับเหมือนเดิม · สีแท็กไม่มี alpha กับสีเลขฐานสิบของ SSA อ่านได้",
  lib.color[0].g === 255 &&
    lib.color[0].a === 128 &&
    lib.color[1] === "&H8000FF00" &&
    lib.color[2] === "&H0000A0FF" &&
    lib.color[3].r === 255 &&
    lib.color[3].b === 255,
  JSON.stringify(lib.color),
);
check(
  "ตัวเลขแบบ %g 48 2.5 0.333333 3.75",
  JSON.stringify(lib.g) === '["48","2.5","0.333333","3.75"]',
  JSON.stringify(lib.g),
);
check("อ่านสไตล์แล้วเขียนกลับ ได้ข้อความเดิมทุกช่องทุกสไตล์", lib.same);
check(
  "แก้ขนาดช่องเดียว ช่องอื่นที่เขียนแปลก (สีตัวพิมพ์เล็ก 2.50 036) ได้ข้อความเดิมทุกตัวอักษร",
  JSON.stringify(lib.odd) === '["60","&h00ffffff","2.50","036"]',
  JSON.stringify(lib.odd),
);
check("ขนาดภาพของซับ 1280 × 720", JSON.stringify(lib.res) === "[1280,720]", JSON.stringify(lib.res));
const [sd, sp, ss] = lib.styles;
check(
  "720p เป็น 1080p สไตล์ Default ขนาด 52 เป็น 78 ขอบ 2.5 เป็น 3.75 เงา 1 เป็น 1.5 ระยะขอบ 40 40 36 เป็น 60 60 54 ช่องอื่นข้อความเดิม",
  sd[2] === "78" &&
    sd[16] === "3.75" &&
    sd[17] === "1.5" &&
    sd[19] === "60" &&
    sd[20] === "60" &&
    sd[21] === "54" &&
    sd[3] === "&H00FFFFFF" &&
    sd[11] === "100" &&
    sd[22] === "222",
  JSON.stringify(sd),
);
check(
  "ป้ายในฉาก ขนาด 40 เป็น 60 ระยะตัวอักษร 1.5 เป็น 2.25 ขอบ 3 เป็น 4.5 เงา 0 คงเดิม",
  sp[2] === "60" && sp[13] === "2.25" && sp[16] === "4.5" && sp[17] === "0" && sp[19] === "30",
  JSON.stringify(sp),
);
check(
  "Song ย่อขยายแนวนอน 95 คงเดิม (สัดส่วนเท่ากัน) ระยะขอบ 60 60 50 เป็น 90 90 75",
  ss[11] === "95" && ss[19] === "90" && ss[21] === "75",
  JSON.stringify(ss),
);
check(
  "PlayResX PlayResY ในไฟล์เปลี่ยนเป็น 1920 1080",
  JSON.stringify(lib.info) === '["1920","1080"]',
  JSON.stringify(lib.info),
);
check("แท็ก pos(640,90) เป็น pos(960,135) ข้อความหลังแท็กเดิม", lib.pT.startsWith("{~pos(960,135)}ร้านกาแฟ"), lib.pT);
check(
  "fs60 เป็น fs90 ชื่อฟอนต์กับสีเดิม ระยะขอบของบรรทัด 25 30 48 เป็น 38 45 72",
  lib.dT.startsWith("{~fnLeelawadee UI~fs90~c&H00A0FF&}") && lib.d[1] === 38 && lib.d[2] === 45 && lib.d[3] === 72,
  JSON.stringify([lib.dT, ...lib.d.slice(1)]),
);
check("บรรทัดที่ไม่มีแท็กข้อความเดิมทุกตัวอักษร", lib.a === E0[A].text);
const T = lib.tags;
check(
  "move ตำแหน่งคูณ เวลาคงเดิม · clip สี่เหลี่ยมเป็นจำนวนเต็ม",
  T[0] === "{~move(15,30,45,60,0,500)~clip(0,0,150,150)}x",
  T[0],
);
check(
  "แท็กซ้อนใน t คูณด้วย · fscx ไม่เปลี่ยน · fs+ กับ blur ไม่เปลี่ยน",
  T[1] === "{~t(0,500,~fs120~bord3.75)~fscx120~fs+5~blur2}x",
  T[1],
);
check("รูปวาดหลัง p1 คูณทุกพิกัด ข้อความหลัง p0 เดิม", T[2] === "{~p1}m 0 0 l 150 0 150 150{~p0}ข้อความ", T[2]);
check(
  "บล็อกหมายเหตุไม่แตะ · pos มีช่องว่างอ่านได้ · iclip รูปวาดคูณ",
  T[3] === "{หมายเหตุ ไม่ใช่แท็ก}{~pos(15,30)~iclip(m 0 0 l 15 15)}x",
  T[3],
);
check("an ไม่เปลี่ยน pbo จำนวนเต็ม xbord ตามแนวนอน yshad ตามแนวตั้ง", T[4] === "{~an8~pbo5~xbord1.5~yshad3}x", T[4]);
check("4:3 เป็น 16:9 แบบเพิ่มขอบ ตำแหน่งกลางภาพ 320,240 ไปกลางภาพใหม่ 640,360", lib.arPos === "{~pos(640,360)}x", lib.arPos);
check(
  "แบบเพิ่มขอบ ขนาดตัวอักษรคูณตามแนวตั้ง 52 เป็น 78 ย่อขยายแนวนอนคงเดิม",
  lib.arStyle[2] === "78" && lib.arStyle[11] === "100" && JSON.stringify(lib.arInfo) === '["1280","720"]',
  JSON.stringify(lib.arStyle),
);
check(
  "แบบยืด ย่อขยายแนวนอน 100 เป็น 133.333 · แบบตัดขอบ ขนาดคูณมากกว่าแบบเพิ่มขอบ",
  lib.sxStyle[11] === "133.333" && parseFloat(lib.rmStyle[2]) > 78,
  `${lib.sxStyle[11]} ${lib.rmStyle[2]}`,
);

// ================================================================ ② กดจริง
// ---------- เมนูเครื่องมือ ----------
await clickSel("[data-cmdmenu=tool]");
await sleep(250);
await c.shot(`${SHOT}/1-เมนูเครื่องมือ.png`, "[data-cmdpanel=tool]", 6);
const tp = await q(
  `const el = document.querySelector('[data-cmdpanel=tool]'); const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, right: r.right, vw: innerWidth, vh: innerHeight, n: el.querySelectorAll('[data-cmd]').length };`,
);
// 5 คำสั่ง สไตล์ เปลี่ยนความละเอียด ตัวช่วยแปล กับคุณสมบัติสคริปต์ ส่งออกเป็น PGS ที่เพิ่มในชุด BUGS ข้อ 113 118
check(
  "เมนูเครื่องมือ 5 คำสั่ง อยู่ในหน้าต่าง",
  tp.n === 5 && tp.top >= 0 && tp.bottom <= tp.vh && tp.right <= tp.vw,
  JSON.stringify(tp),
);
await clickSel("[data-cmdmenu=tool]");
await sleep(150);
const bar = await q(
  `const b = document.querySelector('.se-gridbar'); const pw = document.querySelector('.pagewrap'); return { sw: b.scrollWidth, cw: b.clientWidth, over: pw.scrollHeight - pw.clientHeight };`,
);
check("แถบเหนือตารางที่มีเมนูที่สี่ ไม่ล้น หน้าไม่เลื่อน", bar.sw <= bar.cw && bar.over <= 0, JSON.stringify(bar));

export { E0, at, A, B, F, S0, lib, sd, sp, ss, T, tp, bar };
