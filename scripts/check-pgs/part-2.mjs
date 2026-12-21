// part-2 · ส่วนหนึ่งของ check-pgs.mjs เนื้อในบล็อก try บรรทัด 662 ถึง 985 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// ไฟล์หลักเรียกตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import {
  FP,
  MOVIE,
  SAMI,
  SBV,
  SHOT,
  TMP,
  c,
  caps,
  check,
  click,
  clickAt,
  closeDlg,
  countPx,
  estDone,
  execFileSync,
  left,
  openDlg,
  openSub,
  parseSize,
  prevDone,
  q,
  readdirSync,
  rowsOk,
  seg,
  setColor,
  setSample,
  sleep,
  tipCheck,
  waitFor,
} from "./head.mjs";
import { imgL1 } from "./part-1.mjs";

await sleep(200);
await prevDone();
await sleep(200);
check(
  "กดบรรทัดถัดไป ภาพตัวอย่างเปลี่ยนเป็นบรรทัดจริงบรรทัดถัดไป",
  (await q("return document.querySelector('[data-pgs-img-pgs=dark]')?.src ?? ''")) !== imgL1 &&
    /บรรทัดที่ 2 จาก/.test(await q("return document.querySelector('[data-pgs-line]')?.innerText ?? ''")),
);
const img0 = await q("return document.querySelector('[data-pgs-img-pgs=dark]')?.src ?? ''");
// สีตัวอักษรแดง ขอบน้ำเงิน หนาขึ้น (ช่องเลือกสีของระบบ ตั้งค่าแล้วยิงเหตุการณ์ input ไม่เปิดหน้าต่างเลือกสี)
await setColor("color", "#ff0000");
await setColor("outline", "#0000ff");
const ob = await c.box("[data-pgs-outline] .range");
await clickAt(ob.left + ob.w * 0.8, ob.top + ob.h / 2);
await sleep(200);
await prevDone();
await sleep(300);
const st = await q("return JSON.parse(localStorage.getItem('pgs-style') ?? '{}')");
const img1 = await q("return document.querySelector('[data-pgs-img-pgs=dark]')?.src ?? ''");
check(
  "ตั้งสีตัวอักษรแดง ขอบน้ำเงิน ขอบหนาขึ้น ค่าเข้าและภาพตัวอย่างเปลี่ยน",
  st.color === "#FF0000" && st.outlineColor === "#0000FF" && st.outline >= 7 && img1 && img1 !== img0,
  JSON.stringify(st),
);
const red = await countPx("[data-pgs-img-pgs=dark]", "a === 255 && r > 245 && gg < 12 && b < 12");
const blue = await countPx("[data-pgs-img-pgs=dark]", "a === 255 && b > 245 && r < 12 && gg < 12");
check("ภาพตัวอย่างมีตัวอักษรแดงกับขอบน้ำเงินจริง", red > 200 && blue > 200, `แดง ${red} น้ำเงิน ${blue}`);
// ประโยคที่พิมพ์เอง ยังใช้ได้คู่กับบรรทัดจริง
check(
  "สลับเป็นประโยคที่พิมพ์ ขึ้นช่องพิมพ์แทนปุ่มเลือกบรรทัด",
  (await seg("ข้อความในภาพตัวอย่าง", "ประโยคที่พิมพ์")) &&
    (await waitFor(
      "return !!document.querySelector('[data-pgs-sample]') && !document.querySelector('[data-pgs-line]')",
      2000,
    )),
);
await prevDone();
await sleep(200);
const imgT = await q("return document.querySelector('[data-pgs-img-pgs=dark]')?.src ?? ''");
await setSample("ทดสอบประโยคตัวอย่าง ยาวขึ้นอีกนิด");
await sleep(200);
await prevDone();
await sleep(300);
check(
  "พิมพ์ประโยคตัวอย่างใหม่ ภาพตัวอย่างเปลี่ยนตาม",
  (await q("return document.querySelector('[data-pgs-img-pgs=dark]')?.src ?? ''")) !== imgT,
);
// ตำแหน่งเก้าจุด กดกลางบน ค่าเข้าและป้ายบอกชื่อ
await click('[data-pgs-align-n="8"]');
await sleep(200);
check(
  "กดตำแหน่งกลางบน ปุ่มนั้นถูกเลือก ป้ายบอกกลางบน และจำค่าไว้",
  (await q(
    "return document.querySelector('[data-pgs-align-n=\"8\"]').getAttribute('aria-checked') === 'true' && document.querySelector('[data-pgs-align-name]').innerText === 'กลางบน'",
  )) && (await q("return JSON.parse(localStorage.getItem('pgs-style') ?? '{}').align")) === 8,
);
await c.shot(`${SHOT}/04-SRT-ปรับสีขอบ-1280.png`, ".dlg", 6);
await tipCheck("หน้าตาซับ");
await tipCheck("ตำแหน่งของซับ");
await click("[data-pgs-style-reset]");
await sleep(200);
const st0 = await q("return JSON.parse(localStorage.getItem('pgs-style') ?? '{}')");
check("ปุ่มค่าตั้งต้นของหน้าตาซับ คืนสีขาวขอบดำ ตำแหน่งกลางล่าง", st0.color === "#FFFFFF" && st0.align === 2, JSON.stringify(st0));

/* ---------------------------------------------------------------- SRT กับ Subtitle Edit ตัวเลือกครบ กล่องพื้นหลัง ส่งออก */
await seg("ข้อความในภาพตัวอย่าง", "บรรทัดในไฟล์");
await sleep(200);
await click('[data-pgs-engine="seconv"]');
await sleep(300);
check(
  "SRT กับ Subtitle Edit ไม่มีกล่องเตือนสไตล์ของ ASS",
  !(await q("return !!document.querySelector('[data-pgs-seconv-warn]')")),
);
const ltS = await left();
check(
  "มีตัวเลือกเฉพาะ Subtitle Edit ระยะบรรทัด จัดบรรทัด กล่องพื้นหลัง",
  ["หน้าตาซับ SRT", "เฉพาะ Subtitle Edit", "ระยะบรรทัด", "จัดบรรทัด", "กล่องพื้นหลัง"].every((x) => ltS.includes(x)),
);
await prevDone();
check(
  "ภาพตัวอย่างของ Subtitle Edit ป้ายบอก .srt เป็น PGS .sup ที่ Subtitle Edit ทำ บนพื้นมืด",
  (await caps())[0] === ".srt เป็น PGS .sup ที่ Subtitle Edit ทำ บนพื้นมืด",
  (await caps()).join(" | ") + " " + (await q("return document.querySelector('[data-pgs-prev-err]')?.innerText ?? ''")),
);
check(
  "ยังไม่มีกล่อง ภาพตัวอย่างไม่มีจุดสีเขียว",
  (await countPx("[data-pgs-img-pgs=dark]", "a > 200 && gg > 200 && r < 40 && b < 40")) === 0,
);
check(
  "เลือกกล่องเดียว ขึ้นแถวสีกล่องกับขนาดกล่อง",
  (await seg("กล่องพื้นหลัง", "กล่องเดียว")) &&
    (await waitFor(
      "return !!document.querySelector('[data-pgs-color=box]') && !!document.querySelector('[data-style-num=pgs-box-pad]') && !!document.querySelector('[data-style-num=pgs-box-radius]')",
      2000,
    )),
);
await setColor("box", "#00ff00");
const bo = await c.box("[data-pgs-boxop] .range");
await clickAt(bo.right - 1, bo.top + bo.h / 2);
await sleep(200);
await prevDone();
await sleep(300);
const green = await countPx("[data-pgs-img-pgs=dark]", "a > 200 && gg > 200 && r < 40 && b < 40");
check("กล่องสีเขียวทึบ 100% ภาพที่ Subtitle Edit วาดมีกล่องสีเขียวจริง", green > 2000, `จุดสีเขียว ${green}`);
await rowsOk("ซับ SRT กับ Subtitle Edit และกล่องพื้นหลัง");
await q(
  "const l = document.querySelector('[data-pgs-left]'); document.querySelector('[data-pgs-boxop]').scrollIntoView({ block: 'center' }); return 1;",
);
await sleep(200);
await c.shot(`${SHOT}/09-SRT-SubtitleEdit-กล่องพื้นหลัง.png`, ".dlg", 6);
for (const t of ["ระยะบรรทัด", "จัดบรรทัดในก้อนซับ", "กล่องพื้นหลัง"]) await tipCheck(t);
check(
  "ขนาดที่คาดของ Subtitle Edit คิดเสร็จ จำนวนภาพเท่าจำนวนบรรทัด",
  (await estDone()) && !!parseSize(await q("return document.querySelector('[data-pgs-est]')?.innerText ?? ''")),
  await q("return document.querySelector('[data-pgs-est]')?.innerText ?? ''"),
);
const supE = `${TMP}/SubtitleEdit.sup`;
await q(`window.__pgsTarget = ${JSON.stringify(supE)}; return 1;`);
await click("[data-pgs-browse]");
await sleep(200);
await click("[data-pgs-go]");
let sawSe = false;
const tE = Date.now();
while (Date.now() - tE < 120000) {
  const s = await q(
    "return { done: !!document.querySelector('[data-pgs-done]') || !!document.querySelector('[data-pgs-err]'), st: document.querySelector('[data-pgs-status]')?.innerText ?? '', go: document.querySelector('[data-pgs-go]')?.innerText ?? '' }",
  );
  if (/Subtitle Edit/.test(s.st + s.go)) sawSe = true;
  if (s.done) break;
  await sleep(150);
}
check(
  "ส่งออกด้วย Subtitle Edit เสร็จ",
  await q("return !!document.querySelector('[data-pgs-done]')"),
  await q(
    "return (document.querySelector('[data-pgs-done]') ?? document.querySelector('[data-pgs-err]'))?.innerText?.replace(/\\s+/g, ' ')",
  ),
);
check("ระหว่างทำ ปุ่มกับแถบบอกว่า Subtitle Edit กำลังทำไฟล์", sawSe);
const prE = execFileSync(FP, ["-v", "error", "-show_entries", "stream=codec_name,width,height", "-of", "csv=p=0", supE])
  .toString()
  .trim();
check(
  "ffprobe อ่านไฟล์ของ Subtitle Edit ได้ เป็น PGS 1920 × 1080",
  prE.startsWith("hdmv_pgs_subtitle") && prE.includes("1920,1080"),
  prE,
);
await c.shot(`${SHOT}/10-SubtitleEdit-ส่งออกเสร็จ.png`, ".dlg", 6);
await click("[data-pgs-style-reset]");
await sleep(200);

/* ---------------------------------------------------------------- SUPer */
await click('[data-pgs-engine="super"]');
await sleep(300);
check(
  "เปลี่ยนตัวสร้างแล้ว กล่องผลส่งออกของ Subtitle Edit รอบก่อนหายไป",
  !(await q("return !!document.querySelector('[data-pgs-done]')")),
);
await prevDone();
const sEng = await q("return document.querySelector('[data-pgs-engine=super]')?.getAttribute('aria-checked')");
check("SRT ขนาด 1920 × 1080 เลือก SUPer ได้", sEng === "true");
check(
  "เลือก SUPer แล้วมีตัวเลือกเฉพาะ SUPer ครบ",
  await q(
    `const t = document.querySelector('[data-pgs-left]').innerText; return ['ระดับบีบอัด', 'ตัวลดสี', 'จัดกรอบ', 'กันภาพตกหล่น', 'วาดซ้ำทุก', 'บิตเรตไม่เกิน'].every((x) => t.includes(x)) && !t.includes('กระจายจุดสี') && !t.includes('เฉพาะ Subtitle Edit');`,
  ),
);
check(
  "SUPer ทำภาพตัวอย่างได้ ป้ายภาพบอกว่าเป็นของ SUPer",
  (await prevDone()) &&
    (await q("return !!document.querySelector('[data-pgs-img-pgs=dark]')")) &&
    (await caps())[0].includes("SUPer"),
  await q("return document.querySelector('[data-pgs-prev-err]')?.innerText ?? ''"),
);
await q("const l = document.querySelector('[data-pgs-left]'); l.scrollTop = l.scrollHeight; return 1;");
await sleep(200);
await c.shot(`${SHOT}/05-SUPer-ตัวเลือก.png`, ".dlg", 6);
for (const t of ["ระดับบีบอัดของ SUPer", "ตัวลดสีของ SUPer", "การจัดกรอบของ SUPer", "กันภาพตกหล่น", "วาดซ้ำ", "ตรวจบิตเรต"])
  await tipCheck(t);
const supS = `${TMP}/SUPer.sup`;
await q(`window.__pgsTarget = ${JSON.stringify(supS)}; return 1;`);
await click("[data-pgs-browse]");
await sleep(200);
await click("[data-pgs-go]");
let sawSuper = false;
const t0 = Date.now();
while (Date.now() - t0 < 180000) {
  const s = await q(
    "return { done: !!document.querySelector('[data-pgs-done]') || !!document.querySelector('[data-pgs-err]'), st: document.querySelector('[data-pgs-status]')?.innerText ?? '', go: document.querySelector('[data-pgs-go]')?.innerText ?? '' }",
  );
  if (/SUPer/.test(s.st + s.go)) sawSuper = true;
  if (s.done) break;
  await sleep(200);
}
check(
  "ส่งออกด้วย SUPer เสร็จ",
  await q("return !!document.querySelector('[data-pgs-done]')"),
  await q(
    "return (document.querySelector('[data-pgs-done]') ?? document.querySelector('[data-pgs-err]'))?.innerText?.replace(/\\s+/g, ' ')",
  ),
);
check("ระหว่างทำ ปุ่มกับแถบบอกว่า SUPer กำลังทำไฟล์", sawSuper);
const prS = execFileSync(FP, ["-v", "error", "-show_entries", "stream=codec_name,width,height", "-of", "csv=p=0", supS])
  .toString()
  .trim();
check(
  "ffprobe อ่านไฟล์ของ SUPer ได้ เป็น PGS 1920 × 1080",
  prS.startsWith("hdmv_pgs_subtitle") && prS.includes("1920,1080"),
  prS,
);
check(
  "ไม่มีไฟล์ชั่วคราวค้างในโฟลเดอร์ปลายทาง",
  readdirSync(TMP).every((f) => !f.includes(".partial")),
  readdirSync(TMP).join(" "),
);
await c.shot(`${SHOT}/06-SUPer-ส่งออกเสร็จ.png`, ".dlg", 6);
await click('[data-pgs-engine="shelf"]');
await sleep(200);
await closeDlg();

/* ---------------------------------------------------------------- ซับข้อความแบบอื่น SAMI กับ SBV */
// เดิมเปิด SAMI ไม่ได้ ตัวเพิ่มไฟล์ฝั่ง Rust ให้ mkvmerge อ่านอย่างเดียว ขึ้นว่า mkvmerge อ่านไม่ได้ (merge.rs add_file แก้แล้ว · เทส other_text_formats_open)
const samiOk = await openSub(SAMI, 3);
check(
  "เปิดซับ SAMI (.smi) ได้ ตารางมีครบสี่บรรทัด และป้ายแทร็กบอกชนิด SAMI",
  samiOk &&
    (await q("return document.querySelectorAll('[data-subedit] .se-grid tbody tr').length")) === 4 &&
    /SAMI/.test(await q("return document.querySelector('main')?.innerText ?? ''")),
  String(
    await q(
      "return document.querySelector('[data-sub-err], .drop.bad')?.innerText ?? document.querySelectorAll('[data-subedit] .se-grid tbody tr').length",
    ),
  ),
);
if (samiOk) {
  await sleep(600);
  check(
    "หน้าต่างส่งออกของซับ SAMI ป้ายภาพบอก ต้นฉบับ .smi กับ .smi เป็น PGS",
    (await openDlg()) &&
      (await prevDone()) &&
      (await caps())[0] === "ต้นฉบับ .smi ตอนเล่น" &&
      (await caps())[1] === ".smi เป็น PGS .sup ที่จะได้",
    (await caps()).join(" | "),
  );
  // เดิมหัวตารางเขียน สีใน ASS กับสรุป ตรงกับ ASS ทั้งที่ต้นฉบับเป็น .smi
  check(
    "ตารางสีของซับ SAMI หัวตารางบอก สีใน .smi และสรุปเรียกว่าต้นฉบับ",
    /สีใน \.smi/.test(await q("return document.querySelector('[data-pgs-colors-table] .head')?.innerText ?? ''")) &&
      /ต้นฉบับ/.test(await q("return document.querySelector('[data-pgs-sum]')?.innerText ?? ''")) &&
      !/ASS/.test(await q("return document.querySelector('[data-pgs-sum]')?.innerText ?? ''")),
    await q("return document.querySelector('[data-pgs-colors-table] .head')?.innerText.replace(/\\s+/g, ' ') ?? ''"),
  );
  const supM = `${TMP}/SAMI.sup`;
  await q(`window.__pgsTarget = ${JSON.stringify(supM)}; return 1;`);
  await click("[data-pgs-browse]");
  await sleep(200);
  await click("[data-pgs-go]");
  check(
    "ส่งออกซับ SAMI เป็น PGS เสร็จ ได้ 4 ภาพ",
    (await waitFor("return !!document.querySelector('[data-pgs-done]')", 60000)) &&
      /(^|\s)4 ภาพ ขนาด/.test(await q("return document.querySelector('[data-pgs-done]')?.innerText ?? ''")),
    await q(
      "return (document.querySelector('[data-pgs-done]') ?? document.querySelector('[data-pgs-err]'))?.innerText?.replace(/\\s+/g, ' ')",
    ),
  );
  await c.shot(`${SHOT}/11-SAMI-ส่งออก.png`, ".dlg", 6);
  await closeDlg();
}
const sbvOk = await openSub(SBV, 3);
check(
  "เปิดซับ SBV ของ YouTube ได้ ตารางมีครบสี่บรรทัด",
  sbvOk && (await q("return document.querySelectorAll('[data-subedit] .se-grid tbody tr').length")) === 4,
  String(await q("return document.querySelectorAll('[data-subedit] .se-grid tbody tr').length")),
);
if (sbvOk) {
  await sleep(600);
  check(
    "หน้าต่างส่งออกของซับ SBV เป็นแบบ SRT ป้ายภาพบอก .sbv เป็น PGS",
    (await openDlg()) && (await prevDone()) && (await caps())[0] === ".sbv เป็น PGS .sup บนพื้นมืด",
    (await caps()).join(" | "),
  );
  await closeDlg();
}

/* ---------------------------------------------------------------- จอใหญ่ */
await c.send("Emulation.setDeviceMetricsOverride", {
  width: 1920,
  height: 1032,
  deviceScaleFactor: 1,
  mobile: false,
});
await openSub(MOVIE);
await sleep(1000);
await openDlg();
await prevDone();
await sleep(300);
const big = await q(
  "const d = document.querySelector('.dlg').getBoundingClientRect(); return [Math.round(d.width), Math.round(d.height), innerWidth, innerHeight];",
);
check("หน้าต่าง 1920 × 1032 กว้าง 1100 สูง 760 อยู่กลางจอ", big[0] === 1100 && big[1] === 760, big.join(" "));
await c.shot(`${SHOT}/07-ASS-1920.png`, ".dlg", 6);
await closeDlg();

export {
  img0,
  ob,
  st,
  img1,
  red,
  blue,
  imgT,
  st0,
  ltS,
  bo,
  green,
  supE,
  sawSe,
  tE,
  prE,
  sEng,
  supS,
  sawSuper,
  t0,
  prS,
  samiOk,
  sbvOk,
  big,
};
