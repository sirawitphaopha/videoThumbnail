// เทสขั้น 6 ตรวจไฟล์ ในหน้าต่างโปรแกรมจริง (แผนขั้น 6 ตารางเทส · สเปกข้อ 8)
// ใช้: node scripts/check-stage6.mjs  (โปรแกรมเปิดผ่าน scripts/dev-app.ps1)
//      node scripts/check-stage6.mjs --built  (โปรแกรมที่สร้างจริง scripts/dev-app.ps1 -Built) เช็กเพิ่มว่าหน้าโหลดจากตัวโปรแกรม
//      และไม่มีอะไรโดนกติกาความปลอดภัย (CSP) ตัวจริงกันตลอดการเทส (TECH-REVIEW ข้อ 5) · ภาพเก็บแยกที่ ขั้น6-ตัวจริง
// ผ่านเมื่อ ไฟล์ดีผลเป็นสมบูรณ์ · ไฟล์เสียกลางเรื่องจับได้ นาทีห่างจากจุดจริงไม่เกิน 5 วินาที · ไฟล์ขาดท้ายจับได้
//          แก้ไฟล์ 1 ไบต์แล้วตรวจแบบเร็วขึ้นไฟล์ถูกเปลี่ยน · ปุ่มเปิดเล่นที่นาทีส่งเวลาถูกให้โปรแกรมเล่น · ป้ายสีบนชั้นเปลี่ยนตามผล
// แบ่งเป็นส่วนในโฟลเดอร์ check-stage6/ (BUGS ข้อ 936) part-1
import {
  BUILT,
  DIR,
  LIB,
  OUT,
  c,
  check,
  clickText,
  closeToasts,
  hasLong,
  idle,
  inv,
  join,
  mode,
  q,
  readFileSync,
  results,
  rowText,
  selectOnly,
  shot,
  sleep,
  startCheck,
  waitFor,
  writeFileSync,
} from "./check-stage6/part-1.mjs";

// ---------- 6 กำลังตรวจ · หยุดทั้งชุด ----------
if (hasLong) {
  await selectOnly(["วิดีโอยาว (2024)", "The Last Orchard (2022)"]);
  await mode("full");
  await startCheck();
  await waitFor(
    "return /กำลังตรวจ [1-9]/.test(document.querySelector(\"[data-ckrow='วิดีโอยาว (2024)']\")?.innerText ?? '')",
    20000,
  );
  await sleep(1200);
  const running = await rowText("วิดีโอยาว (2024)");
  const queued = await rowText("The Last Orchard (2022)");
  const lockedMode = await q("return document.querySelector('.mode')?.getAttribute('aria-disabled')");
  await shot("06-กำลังตรวจ.png", ".main");
  check(
    "ระหว่างตรวจ แถวที่ตรวจอยู่บอก กำลังตรวจ เปอร์เซ็นต์ มีแถบความคืบหน้า · เรื่องถัดไปรอคิว · เลือกแบบตรวจไม่ได้ · มีปุ่มหยุดตรวจทั้งชุด",
    /กำลังตรวจ \d+%/.test(running) &&
      queued.includes("รอคิว") &&
      lockedMode === "true" &&
      (await q("return !!document.querySelector(\"[data-ckrow='วิดีโอยาว (2024)'] .bar i\")")),
    `${running} · ${queued}`,
  );
  const before = JSON.parse(readFileSync(LIB, "utf8").replace(/\r\n/g, "\n")).movies.find(
    (m) => m.name === "วิดีโอยาว (2024)",
  );
  await c.evaluate("document.querySelector('[data-ckstop]').click()");
  await idle();
  await sleep(500);
  const stopped = await rowText("วิดีโอยาว (2024)");
  const toastStop = await q(
    "return [...document.querySelectorAll('.toast')].map(t => t.innerText.replace(/\\s+/g, ' ')).join(' | ')",
  );
  await shot("07-หยุดทั้งชุด.png", ".main");
  const afterLib = JSON.parse(readFileSync(LIB, "utf8").replace(/\r\n/g, "\n")).movies.find(
    (m) => m.name === "วิดีโอยาว (2024)",
  );
  check(
    "กดหยุดตรวจทั้งชุด หยุดจริง เรื่องที่ตรวจค้างไม่ถูกเขียนผล ขึ้นแถบบอกว่าตรวจไปกี่เรื่อง",
    stopped.includes("ยังไม่เคยตรวจ") &&
      toastStop.includes("หยุดตรวจแล้ว") &&
      afterLib?.status === before?.status &&
      !afterLib?.check,
    `${stopped} · ${toastStop}`,
  );
  const sumStop = await q("return document.querySelector('[data-cksum]')?.innerText.replace(/\\s+/g, ' ') ?? ''");
  check(
    "สรุปตอนหยุดกลางทาง บอกว่าตรวจไปกี่เรื่อง แยกจากเวลาที่หยุด อ่านไม่ติดกัน",
    /ตรวจไป \d+ จาก 2 เรื่อง แล้วหยุดเมื่อ \d/.test(sumStop),
    sumStop,
  );
  await closeToasts();
}

// ---------- 7 เตือนตรวจซ้ำ ----------
const tlo = join(DIR, "The Last Orchard (2022).mp4");
const tloSha =
  JSON.parse(readFileSync(LIB, "utf8").replace(/\r\n/g, "\n")).movies.find((m) => m.name === "The Last Orchard (2022)")
    ?.sha256 ?? null;
await inv("dev_set_check", {
  path: tlo,
  status: "ok",
  sha256: tloSha,
  checkAt: Math.floor(Date.now() / 1000) - 40 * 86400,
});
await sleep(400);
const due = await rowText("The Last Orchard (2022)");
await shot("08-ถึงเวลาตรวจซ้ำ.png", "[data-ckrow='The Last Orchard (2022)']");
check("ตรวจครั้งล่าสุดเกินจำนวนวันที่ตั้ง (30 วัน) ขึ้นว่าถึงเวลาตรวจซ้ำ", due.includes("ถึงเวลาตรวจซ้ำ"), due);

// ---------- 8 ป้ายสีบนชั้น · การ์ดสถานะสั่งตรวจได้ ----------
await clickText("button.nav", "ชั้นวางหนัง");
await sleep(600);
const badges = await q(
  "return Object.fromEntries([...document.querySelectorAll('.book')].map(b => [b.dataset.movie, [...b.querySelectorAll('.badge')].map(x => x.className).join(' ')]))",
);
const sideCount = await q(
  "return [...document.querySelectorAll('button.nav')].find(n => n.innerText.includes('ตรวจไฟล์'))?.querySelector('.count')?.innerText ?? ''",
);
await shot("09-ป้ายสีบนชั้น.png", ".main");
check(
  "ป้ายสีบนชั้นเปลี่ยนตามผล เสียหายแดง ถูกเปลี่ยนเหลือง สมบูรณ์เขียว · เลขที่เมนูตรวจไฟล์ = เหลือง + แดง",
  /b-bad/.test(badges["เสียกลางเรื่อง (2022)"] ?? "") &&
    /b-bad/.test(badges["ขาดท้าย (2022)"] ?? "") &&
    /b-warn/.test(badges["แก้หนึ่งไบต์ (2023)"] ?? "") &&
    /b-ok/.test(badges["ดาวเหนือ (2023)"] ?? ""),
  `${JSON.stringify(badges)} · เมนู ${sideCount}`,
);
// การ์ดสถานะไฟล์ถูกเปลี่ยน กดตรวจละเอียด ไปหน้าตรวจไฟล์แล้วเริ่มตรวจเรื่องนั้น
await c.book("แก้หนึ่งไบต์ (2023)");
await sleep(300);
const card = await q("return document.querySelector('.detail .stat')?.innerText.replace(/\\s+/g, ' ') ?? ''");
await shot("10-การ์ดสถานะถูกเปลี่ยน.png", ".detail");
await clickText(".detail .btn", "ตรวจละเอียด");
await waitFor("return !!document.querySelector('[data-check]')", 5000);
// รอการตรวจเริ่มก่อน แล้วค่อยรอจบ · เปลี่ยนหน้ามาแล้วการตรวจยังไม่ทันเริ่ม ปุ่มหยุดยังไม่ขึ้น ถ้ารอจบเลยจะอ่านผลกลางทาง (เจอตอนเทสตัวจริง 7 พ.ย. 2569)
await waitFor("return !!document.querySelector('[data-ckstop]')", 5000);
await idle();
await sleep(400);
const fromShelf = await rowText("แก้หนึ่งไบต์ (2023)");
check(
  "การ์ดสถานะบนชั้น ไฟล์ถูกเปลี่ยน กดตรวจละเอียด พาไปหน้าตรวจไฟล์แล้วตรวจเรื่องนั้นเลย",
  card.includes("ไฟล์ถูกเปลี่ยนตั้งแต่ตรวจครั้งก่อน") &&
    /ไฟล์สมบูรณ์|ไฟล์เสียหาย/.test(fromShelf) &&
    !fromShelf.includes("ไฟล์ถูกเปลี่ยน"),
  `${card} → ${fromShelf}`,
);
await closeToasts();
// การ์ดสถานะเสียหาย ดูผลตรวจ เปิดหน้าต่างผลตรวจ
await clickText("button.nav", "ชั้นวางหนัง");
await sleep(500);
await c.book("เสียกลางเรื่อง (2022)");
await sleep(300);
await clickText(".detail .btn", "ดูผลตรวจ");
const opened = await waitFor(
  "return document.querySelector('.dlg')?.innerText.includes('ผลตรวจ เสียกลางเรื่อง') ?? false",
  5000,
);
check("การ์ดสถานะเสียหาย กดดูผลตรวจ เปิดหน้าต่างผลตรวจของเรื่องนั้น", opened);
await c.evaluate("[...document.querySelectorAll('.dlg .btn')].find(b => b.innerText === 'ปิด')?.click()");
await sleep(200);

// ---------- AUDIT ข้อ 30 หน้าจอค้างกำลังตรวจทั้งที่ฝั่ง Rust ไม่ได้ตรวจ กดหยุดแล้วต้องปลดเอง ไม่ค้าง "กำลังหยุด…" ----------
// ส่งข่าวเริ่มตรวจปลอมให้หน้าจอขึ้นกำลังตรวจแบบเดียวกับตอนข่าวตรวจเสร็จหลุด แล้วกดหยุด
if (!BUILT) {
  await idle();
  const anyId = await q("return document.querySelector('[data-ckrow]')?.dataset.ckrow ?? ''");
  await inv("plugin:event|emit", { event: "check-started", payload: { ids: ["ไม่มีจริง"], mode: "quick" } });
  await waitFor("return !!document.querySelector('[data-ckstop]')", 5000);
  const stuck = await q("return !!document.querySelector('[data-ckstop]')");
  await c.evaluate("document.querySelector('[data-ckstop]').click()");
  const t30 = Date.now();
  let freed = false;
  while (Date.now() - t30 < 4000) {
    if (await q("return !document.querySelector('[data-ckstop]') && !!document.querySelector('[data-ckstart]')")) {
      freed = true;
      break;
    }
    await sleep(150);
  }
  check(
    "AUDIT 30 หน้าจอค้างกำลังตรวจทั้งที่ไม่ได้ตรวจ กดหยุดแล้วปลดเองภายใน 4 วินาที ปุ่มเริ่มตรวจกลับมา",
    stuck && freed,
    `ค้างก่อนกด ${stuck} ปลดแล้ว ${freed} (${Date.now() - t30} ms) แถว ${anyId}`,
  );
  // ชุดที่จบเร็วมากกดซ้ำหลายรอบ หน้าจอต้องไม่ค้างกำลังตรวจ
  let hang = 0;
  for (let i = 0; i < 5; i++) {
    await selectOnly(["ดาวเหนือ (2023)"]);
    await mode("quick");
    await c.evaluate("document.querySelector('[data-ckstart]').click()");
    const t = Date.now();
    let ok = false;
    while (Date.now() - t < 15000) {
      if (await q("return !document.querySelector('[data-ckstop]')")) {
        ok = true;
        break;
      }
      await sleep(100);
    }
    if (!ok) {
      hang++;
      await c.evaluate("document.querySelector('[data-ckstop]')?.click()");
      await idle();
    }
    await closeToasts();
  }
  check("AUDIT 30 ตรวจเรื่องเดียวที่จบเร็วซ้ำ 5 รอบ หน้าจอไม่ค้างกำลังตรวจ", hang === 0, `ค้าง ${hang} รอบ`);
}

if (BUILT) {
  const csp = await q("return window.__csp ?? null");
  check(
    "ตัวโปรแกรมที่สร้างจริง ไม่มีอะไรโดนกติกาความปลอดภัยกันตลอดการเทส ทั้งการตรวจ แถบความคืบหน้า และปุ่มเปิดเล่น",
    Array.isArray(csp) && csp.length === 0,
    JSON.stringify(csp),
  );
}
const pass = results.filter((r) => r.pass).length;
console.log(`\nผ่าน ${pass} จาก ${results.length}`);
writeFileSync(`${OUT}/ผลเทส.json`, JSON.stringify(results, null, 1));
await c.close?.();
process.exit(pass === results.length ? 0 : 1);
