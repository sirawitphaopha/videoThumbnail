// ตรวจรูปสันของชั้นกล่องดีวีดีกับปกจริงทั้งคลังในโปรแกรมที่เปิดอยู่ (BUGS ข้อ 1382.5) อ่านปกอย่างเดียว เขียนแค่ไฟล์พัก
// ใช้: node scripts/check-spine-pics-live.mjs [ไฟล์รวมภาพ.jpg] · โปรแกรมต้องเปิดผ่าน dev-app.ps1 · ภาพรวมมีสันของปกจริง ห้ามขึ้น git
import { writeFileSync } from "node:fs";
import { connect } from "./lib/cdp-client.mjs";

const OUT = process.argv[2];
let bad = 0;
const ok = (pass, name, got = "") => {
  if (!pass) bad++;
  console.log(`${pass ? "✅" : "❌"} ${name}${got === "" ? "" : `  ${got}`}`);
};
const c = await connect({ guard: false });
try {
  const r = await c.evaluate(`(async () => {
    const call = window.__TAURI_INTERNALS__.invoke, src = window.__TAURI_INTERNALS__.convertFileSrc;
    const covers = await call("jav_cover_list"), codes = covers.map((x) => x.code);
    const timed = async () => { const t = performance.now(); const v = await call("jav_spine_pics", { codes }); return [v, Math.round(performance.now() - t)]; };
    const [one, first] = await timed(), [two, again] = await timed();
    const spined = new Set(covers.filter((x) => x.spine).map((x) => x.code));
    const cv = document.createElement("canvas"), g = cv.getContext("2d");
    const real = one.filter((x) => x.file);
    const PER = 60, W = 24, H = 313;
    cv.width = PER * W; cv.height = Math.min(4, Math.ceil(real.length / PER)) * (H + 6);
    const wrong = []; let drawn = 0;
    const at = performance.now();
    await Promise.all(real.map(async (x, i) => {
      const im = new Image(); im.crossOrigin = "anonymous"; im.src = src(x.file);
      try { await im.decode(); } catch { wrong.push(x.code + " เปิดไม่ได้"); return; }
      if (im.naturalWidth !== 72 || im.naturalHeight !== 940) wrong.push(x.code + " " + im.naturalWidth + "x" + im.naturalHeight);
      if (i < PER * 4) g.drawImage(im, (i % PER) * W, Math.floor(i / PER) * (H + 6), W, H);
      drawn++;
    }));
    const load = Math.round(performance.now() - at);
    // อ่านจุดภาพคืนได้ แปลว่าการ์ดจอใช้รูปนี้เป็นลายได้ ไม่ติดกติกาข้ามที่มา
    let readable = true; try { g.getImageData(0, 0, 1, 1); } catch { readable = false; }
    const fills = {}; for (const x of one) fills[x.fill || "ไม่มี"] = (fills[x.fill || "ไม่มี"] ?? 0) + 1;
    return JSON.stringify({ n: codes.length, first, again, same: JSON.stringify(one) === JSON.stringify(two), order: one.every((x, i) => x.code === codes[i]), real: real.length,
      noFile: one.filter((x) => !x.file && spined.has(x.code)).length, extra: one.filter((x) => x.file && !spined.has(x.code)).length, noFill: fills["ไม่มี"] ?? 0, kinds: Object.keys(fills).length,
      drawn, load, wrong: wrong.slice(0, 5), readable, pic: cv.toDataURL("image/jpeg", 0.85) });
  })()`);
  const d = JSON.parse(r);
  ok(d.n > 0 && d.order, "ได้คำตอบครบทุกเรื่อง เรียงตามที่ขอ", `${d.n} เรื่อง`);
  ok(d.noFile === 0 && d.extra === 0, "เรื่องที่มีสันได้รูปสันทุกเรื่อง เรื่องที่ไม่มีไม่ได้", `มีสัน ${d.real} ไม่มี ${d.n - d.real}`);
  ok(
    d.drawn === d.real && !d.wrong.length && d.readable,
    "หน้าจอเปิดรูปสันได้ทุกใบ ขนาดถูก ใช้เป็นลายได้",
    `${d.load} ms ${d.wrong}`,
  );
  ok(d.same && d.again < 400, "ขอซ้ำได้ของเดิม ไม่ทำใหม่", `ครั้งนี้ ${d.first} ms ขอซ้ำ ${d.again} ms`);
  ok(d.kinds > 1, "สีประจำเรื่องต่างกันไปตามปก", `ไม่มีสีเด่น ${d.noFill} เรื่อง`);
  if (OUT) writeFileSync(OUT, Buffer.from(d.pic.split(",")[1], "base64"));
} finally {
  c.close();
}
console.log(bad ? `ตก ${bad} ข้อ` : "ผ่านทุกข้อ");
process.exitCode = bad ? 1 : 0;
