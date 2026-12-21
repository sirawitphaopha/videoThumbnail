// เทสหน้ากราฟเสียง ในหน้าต่างโปรแกรมจริง (มอคอัป docs/mockups/audio-graph.html · พี่กันสั่ง "ลงมือทำเลย" 7 พ.ย. 2569)
// ใช้: node scripts/check-graph.mjs  (โปรแกรมเปิดผ่าน scripts/dev-app.ps1)
//      node scripts/check-graph.mjs --built  (ตัวที่สร้างจริง scripts/dev-app.ps1 -Built) เช็กเพิ่มว่าไม่มีอะไรโดนกติกาความปลอดภัย (CSP) ตัวจริงกัน
// ไฟล์เสียงทดสอบสร้างด้วย ffmpeg ทุกรอบ ไม่ขึ้น git · ไฟล์จริงจากพี่กันค่อยเทสเพิ่มเมื่อได้มา
// ผ่านเมื่อ ทั้ง 6 แบบวาดจากข้อมูลจริง · 7.1 5.1 2.0 ช่องเดียว แถบครบทุกช่อง · ซ่อนช่องได้ · ชี้แล้วอ่านค่าได้ · ทางเข้า 3 ทาง
//          ไฟล์เสียงอย่างเดียวเปิดได้ · FLAC ปลอมขึ้นเตือน · เสียงฮัม 50 Hz ขึ้นเตือน · ไม่มีแทร็กเสียงขึ้นข้อความ · หยุดแล้วอ่านใหม่ได้
// แบ่งเป็นส่วนในโฟลเดอร์ check-graph/ (BUGS ข้อ 936) head · part-1 · part-2 · ไฟล์หลักคงบล็อกเดิมแล้วเรียกเนื้อทีละส่วน
import {
  A,
  AUD,
  BUILT,
  OUT,
  SONG,
  c,
  check,
  clickText,
  closeToasts,
  copyFileSync,
  count,
  existsSync,
  hoverMid,
  inv,
  join,
  openDrop,
  plotReady,
  q,
  readFileSync,
  results,
  shot,
  shotHere,
  sleep,
  text,
  view,
  waitFor,
  writeFileSync,
} from "./check-graph/head.mjs";

if (existsSync(SONG)) {
  await import("./check-graph/part-1.mjs");
  await import("./check-graph/part-2.mjs");
} else console.log("ข้าม เพลงจริงจากพี่กัน · ไม่มีไฟล์ " + SONG);

/* ---------- 12ค ไฟล์ทดสอบลำโพงจริงจากพี่กัน 5.1 กับ 7.1 (ได้มา 7 พ.ย. 2569 · ไม่ขึ้น git) ---------- */
// ไฟล์เล่นทีละช่อง ช่องละราว 2 วินาที · หาว่าแต่ละช่องดังช่วงไหนจากภาพรวมที่โปรแกรมอ่าน แล้วเทียบกับชื่อแถบบนจอ
for (const [file, name] of [
  ["surround-test-5.1.wav", "5.1"],
  ["surround-test-7.1.wav", "7.1"],
]) {
  const src = join("test-media", "จากพี่กัน", file);
  if (!existsSync(src)) {
    console.log("ข้าม ไม่มีไฟล์ " + src);
    continue;
  }
  const dst = A(`ทดสอบลำโพงจริง ${name}.wav`);
  copyFileSync(src, dst);
  await view("wave");
  await openDrop(dst, `ทดสอบลำโพงจริง ${name}`);
  await plotReady();
  const shown = await q("return [...document.querySelectorAll('[data-lane]')].map(l => l.dataset.lane)");
  const g = await inv("graph_info", { path: dst });
  const o = await inv("graph_overview", { path: dst, track: 0 });
  // ช่วงที่ช่องนั้นดังกว่ายอดของตัวเอง −20 dB · ได้เวลาเริ่ม จบ ของแต่ละช่อง
  const spans = o.env.map((e) => {
    const rms = [];
    for (let k = 0; k < o.cols; k++) rms.push(e[k * 3 + 2]);
    const top = Math.max(...rms),
      on = rms.map((v, k) => (v > top * 0.1 ? k : -1)).filter((k) => k >= 0);
    return on.length ? [(on[0] / o.cols) * o.duration, ((on[on.length - 1] + 1) / o.cols) * o.duration] : [NaN, NaN];
  });
  const order = g.tracks[0].names.map((c, i) => [c, spans[i]]).sort((a, b) => a[1][0] - b[1][0]);
  const overlap = order.some((x, i) => i && x[1][0] < order[i - 1][1][1] - 0.3);
  check(
    `ไฟล์ทดสอบลำโพงจริง ${name} แถบครบ ${g.tracks[0].names.length} ช่อง แต่ละช่องดังคนละช่วง ไม่ทับกัน`,
    shown.length === g.tracks[0].names.length && !overlap,
    `แถบบนจอ ${shown.join(" ")} · ลำดับที่ดัง ${order.map(([c, [a, b]]) => `${c} ${a.toFixed(1)}–${b.toFixed(1)} วิ`).join(" · ")}`,
  );
  await hoverMid("[data-lanes]", 0.05, 0.3);
  await shotHere(`33-ทดสอบลำโพงจริง-${name}.png`);
  await c.move(500, 12);
  // ความถี่เฉลี่ยซ้อนทุกช่องของแทร็กหลายช่อง ได้เส้นละช่อง ไม่มีเส้นกลางกับเส้นข้าง (มีเฉพาะแทร็กสองช่อง)
  await view("psd");
  await q("document.querySelector('[data-psdch=all]').click()");
  const nCh = g.tracks[0].names.length;
  await waitFor(
    `return document.querySelectorAll('[data-psdkey]').length === ${nCh} && !/—/.test(document.querySelector('[data-psdcursor]').textContent)`,
    30000,
  ).catch(() => {});
  const surKeys = await q(
    "return [...document.querySelectorAll('[data-psdkey]')].map((b) => b.dataset.psdkey).join(' ')",
  );
  check(
    `ไฟล์ทดสอบลำโพงจริง ${name} ความถี่เฉลี่ยซ้อนทุกช่อง ได้ ${nCh} เส้นตามช่อง ไม่มีเส้นกลางเส้นข้าง`,
    surKeys === g.tracks[0].names.join(" "),
    surKeys,
  );
  if (name === "7.1") await shot("33ข-ทดสอบลำโพงจริง-7.1-ซ้อนทุกช่อง.png");
  await q("document.querySelector('[data-psdch=mix]').click()");
  await sleep(200);
  await view("wave");
}

/* ---------- 13 บันทึกรูป บันทึกตาราง (ตัวเขียนไฟล์ฝั่ง Rust · กล่องบันทึกของ Windows กดจากตัวเทสไม่ได้) ---------- */
await openDrop(A("ทดสอบลำโพง 7.1.flac"), "ทดสอบลำโพง 7.1");
await plotReady();
const png = join(AUD, "บันทึก กราฟเสียง.png");
const s1 = await c.evaluate(
  `window.__TAURI_INTERNALS__.invoke('graph_save', { path: ${JSON.stringify(png)}, b64: document.querySelector('[data-lane] canvas').toDataURL('image/png'), text: null })`,
);
const s2 = await c.evaluate(
  `window.__TAURI_INTERNALS__.invoke('graph_save', { path: ${JSON.stringify(png)}, b64: document.querySelector('[data-lane] canvas').toDataURL('image/png'), text: null })`,
);
const head = readFileSync(s1).subarray(0, 8).toString("hex");
check(
  "บันทึกเป็นรูป ได้ไฟล์ PNG จริง · บันทึกซ้ำชื่อเดิมไม่เขียนทับ ได้ชื่อ (2)",
  head === "89504e470d0a1a0a" && s2.endsWith("บันทึก กราฟเสียง (2).png"),
  `${s1} · ${s2}`,
);
const csv = await inv("graph_save", { path: join(AUD, "ตาราง.csv"), b64: null, text: "Hz,รวมทุกช่อง dB\r\n50.00,-30.0" });
check("ส่งออกเป็นตาราง CSV มี BOM ให้ Excel อ่านภาษาไทยถูก", readFileSync(csv).subarray(0, 3).toString("hex") === "efbbbf");

/* ---------- 14 ไฟล์ยาว กดหยุด อ่านใหม่ จับเวลา ---------- */
await openDrop(A("ยาว 20 นาที 5.1.ac3"), "ยาว 20 นาที 5.1");
await waitFor("return !!document.querySelector('[data-graphloading]')", 10000);
await waitFor("return parseInt(document.querySelector('[data-graphloading] b')?.innerText ?? '0') >= 5", 30000);
const jobs = await inv("running_jobs");
check("ระหว่างอ่านเสียง นับเป็นงานที่รันอยู่ ปิดโปรแกรมแล้วถามก่อน", jobs >= 1, `งาน ${jobs}`);
await shot("23-ไฟล์ยาว-กำลังอ่าน.png");
await clickText("[data-graphloading] button", "หยุด");
await waitFor("return !!document.querySelector('[data-grapherror]')", 10000);
const stopped = await text("[data-grapherror]");
check(
  "กดหยุดกลางทาง ขึ้นว่าหยุดอ่านเสียงแล้ว พร้อมปุ่มอ่านใหม่",
  stopped.includes("หยุดอ่านเสียงแล้ว") && (await count("[data-graphretry]")) === 1,
  stopped,
);
await shot("24-กดหยุดแล้ว.png");
await sleep(500);
check("หยุดแล้วงานที่รันอยู่หายไป", (await inv("running_jobs")) === 0);
await c.click("[data-graphretry]");
const tLong = Date.now();
await waitFor("return !!document.querySelector('[data-graphloading]')", 10000);
await plotReady();
const secs = (Date.now() - tLong) / 1000;
check(
  "กดอ่านใหม่ อ่านจนจบ ขึ้นกราฟ 6 ช่อง",
  (await count("[data-lane]")) === 6,
  `ไฟล์ 20 นาที 5.1 อ่านทั้งเรื่อง ${secs.toFixed(1)} วินาที`,
);
// เปิดซ้ำ ใช้ผลที่อ่านไว้ ขึ้นทันที
await openDrop(A("เสียงเดียว.mp3"), "เสียงเดียว");
await plotReady();
const tAgain = Date.now();
await openDrop(A("ยาว 20 นาที 5.1.ac3"), "ยาว 20 นาที 5.1");
await plotReady();
const again = Date.now() - tAgain;
check("เปิดไฟล์เดิมซ้ำ ใช้ผลที่อ่านไว้ ขึ้นภายใน 2 วินาที", again < 2000, `${again} ms`);
await shot("25-ไฟล์ยาว-อ่านเสร็จ.png");

/* ---------- 15 หน้ารวมกราฟเสียง (คิว 7) ---------- */
// พี่กัน *"หาวิธีที่เราจะกดกลับไปน้าเสียงรวมที ตอนที่เราอยู่หน้านี้ เเละไฟล์เสียงไหนที่เราโหลดเข้ามาเเล้ว ทำไมมันไม่อยู่ในหน้ารวมเสียงเลย"*
const recNames = () =>
  q("return [...document.querySelectorAll('[data-graphrecentpick]')].map((b) => b.dataset.graphrecentpick)");
await c.click("[data-graphhome]");
await sleep(500);
const home = await q("return !!document.querySelector('[data-graphdrop]')"),
  rec = await recNames();
check(
  "ปุ่ม หน้ารวม กลับหน้ารวมกราฟเสียง · รายการเปิดล่าสุดมีไฟล์ที่เปิดแล้ว รวมไฟล์เสียงที่ไม่ได้อยู่บนชั้นวาง อันล่าสุดอยู่บนสุด",
  home && rec[0] === "ยาว 20 นาที 5.1.ac3" && rec.includes("เสียงเดียว.mp3") && rec.some((n) => n.endsWith(".flac")),
  rec.join(" · "),
);
await shot("34-หน้ารวม-เปิดล่าสุด.png");
// ข้อมูลในรายการต้องเป็นของไฟล์นั้นเอง (เดิมวิดีโอไม่มีเสียงได้ข้อมูลของไฟล์ก่อนหน้า ขึ้นว่าไฟล์เสียง 0:10) · ข้อความขวาไม่โดนตัด
const vidMeta = await q(
  "return document.querySelector('[data-graphrecentpick=\"อัดหน้าจอไม่มีเสียง.mp4\"]')?.innerText.replace(/\\s+/g, ' ') ?? ''",
);
const cut = await q(
  "return [...document.querySelectorAll('[data-graphrecentpick] > .small')].filter((s) => s.scrollWidth > s.clientWidth + 1 || s.getBoundingClientRect().right > s.parentElement.getBoundingClientRect().right).length",
);
check(
  "รายการเปิดล่าสุด ข้อมูลตรงกับไฟล์ของแถวนั้น (วิดีโอไม่มีเสียงไม่ขึ้นว่าไฟล์เสียง) · ความยาวกับช่องเสียงด้านขวาไม่โดนตัด",
  !vidMeta.includes("ไฟล์เสียง") && cut === 0,
  `${vidMeta || "ไม่มีในรายการ"} · โดนตัด ${cut} แถว`,
);
await c.click('[data-graphforget="เสียงเดียว.mp3"]');
await sleep(300);
const rec2 = await recNames();
check(
  "ปุ่มกากบาทเอาไฟล์ออกจากรายการเปิดล่าสุด ไฟล์ในเครื่องยังอยู่",
  !rec2.includes("เสียงเดียว.mp3") && rec2.length === rec.length - 1 && existsSync(A("เสียงเดียว.mp3")),
  `เหลือ ${rec2.length} ไฟล์`,
);

/* ---------- 16 ผลอ่านคลื่นเก็บลงเครื่อง (คิว 8) ---------- */
// พี่กัน *"ไฟล์ไหนที่แปลงคลื่นเเล้ว มันต้องรันใหม่ทุกครั้งเลยไหม มันเเบบรันครั้เดียวเเล้วดูตลอดได้มั้ย เเบบบันทึกข้อมูลไว้นเครื่องี้"*
await sleep(800); // ให้เขียนไฟล์ผลของอันล่าสุดเสร็จ
const ci = await inv("graph_cache_info");
await inv("graph_dev_forget"); // ลืมผลในหน่วยความจำ เหมือนปิดเปิดโปรแกรมใหม่
const tDisk = Date.now();
await c.click('[data-graphrecentpick="ยาว 20 นาที 5.1.ac3"]');
await waitFor("return (document.querySelector('.fchip .nm')?.innerText ?? '').startsWith('ยาว 20 นาที 5.1')", 10000);
await plotReady();
const diskMs = Date.now() - tDisk;
check(
  "ผลอ่านคลื่นเก็บลงเครื่อง · ลืมผลในหน่วยความจำแล้วเปิดไฟล์ 20 นาทีเดิมจากรายการเปิดล่าสุด ขึ้นภายใน 2 วินาที ไม่ต้องอ่านใหม่",
  ci.files >= 3 && diskMs < 2000 && (await count("[data-lane]")) === 6,
  `เก็บไว้ ${ci.files} ไฟล์ ${(ci.bytes / 1048576).toFixed(1)} MB · เปิดใหม่ ${diskMs} ms (อ่านจริงตอนแรก ${secs.toFixed(1)} วินาที)`,
);

if (BUILT) {
  const csp = await q("return window.__csp ?? null");
  check(
    "ตัวโปรแกรมที่สร้างจริง ไม่มีอะไรโดนกติกาความปลอดภัยกันตลอดการเทส",
    Array.isArray(csp) && csp.length === 0,
    JSON.stringify(csp),
  );
}
await closeToasts();
const pass = results.filter((r) => r.pass).length;
console.log(`\nผ่าน ${pass} จาก ${results.length}`);
writeFileSync(`${OUT}/ผลเทส.json`, JSON.stringify(results, null, 1));
await c.close?.();
process.exit(pass === results.length ? 0 : 1);
