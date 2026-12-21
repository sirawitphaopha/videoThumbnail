// part-5 · ส่วนหนึ่งของ check-link.mjs บรรทัด 1241 ถึง 1558 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// มี ข้อ 6 ปุ่มเพิ่มรูป
// ไฟล์หลักนำเข้าส่วนต่าง ๆ ตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { BOOK, closeToasts, lib, mvOf, pickBook, segClick, tabN, toShelf } from "./part-3.mjs";
import {
  DIR,
  IMG,
  MOV,
  basename,
  c,
  check,
  clickIn,
  dropOnRow,
  existsSync,
  hashes,
  imgHash0,
  inv,
  join,
  movieHash0,
  moviePoster,
  nav,
  q,
  readFileSync,
  renameSync,
  rowSel,
  sha,
  shot,
  sleep,
  stateNow,
  statusOf,
  waitFor,
} from "./part-1.mjs";
import { pickMode, runMigrate, tidalFile } from "./part-4.mjs";
import { harbor, harborSha, rowNow } from "./part-2.mjs";

// 🔴 ขั้นนี้กดย้ายปกทุกเรื่องในคลัง ในคลังมีปกจริงของพี่กันอยู่ ปกจริงจะโดนย้ายไปด้วย จึงข้าม (BUGS ข้อ 818.7)
if ((await lib()).some((m) => !m.path.startsWith(DIR) && m.linked?.length))
  console.log("ℹ️ ข้ามขั้นย้ายที่เก็บปก ในคลังมีปกจริง");
else {
  await pickMode("link");
  check(
    "เปลี่ยนแบบ ขึ้นปุ่มย้ายของเดิม บอกจำนวนเรื่อง",
    await q(
      "return !!document.querySelector('[data-link-migrate-go]') && /\\d+ เรื่อง/.test(document.querySelector('[data-link-migrate]').textContent)",
    ),
  );
  const emberFile = join(MOV, "Ember (2022)-poster.jpg"),
    emberSha = sha(emberFile);
  await runMigrate();
  const inLink = (await lib()).filter((m) => m.linked?.length);
  check(
    "ย้ายเป็นจับคู่อย่างเดียว ทุกเรื่องเปลี่ยนแบบ สำเนาที่โปรแกรมทำหายจากโฟลเดอร์",
    inLink.every((m) => m.linked.every((x) => x.store === "link" && !x.file)) && !existsSync(tidalFile),
    `${inLink.length} เรื่อง`,
  );
  check("ย้ายแล้ว ไฟล์ที่โปรแกรมไม่ได้ทำไม่โดน", sha(emberFile) === emberSha && sha(harbor) === harborSha);

  // ย้ายรูปต้นฉบับหนี · ชั้นวางบอกหารูปไม่เจอ ปกยังเห็นจากภาพเล็ก
  const harborImg = join(IMG, "harbor_lights_2021.png"),
    harborHid = harborImg + ".ซ่อน";
  renameSync(harborImg, harborHid);
  await toShelf();
  await pickBook("Harbor.Lights");
  check(
    "แบบจับคู่อย่างเดียว รูปต้นฉบับหาย แผงขวาบอกหารูปไม่เจอ ครอปใหม่กดไม่ได้ รวมเข้าไฟล์กดไม่ได้",
    await waitFor(
      "return !!document.querySelector('[data-link-lost]') && document.querySelector('[data-link-recrop]').getAttribute('aria-disabled') === 'true' && document.querySelector('[data-link-merge]').getAttribute('aria-disabled') === 'true'",
      4000,
    ),
  );
  await sleep(200);
  await shot("15-หารูปไม่เจอ.png", "[data-detail]", 1100);
  renameSync(harborHid, harborImg);

  // ย้ายกลับข้างไฟล์หนัง · Harbor มีไฟล์ชื่อนี้ของคนอื่นอยู่ ต้องไม่เขียนทับ
  await closeToasts();
  await nav("ตั้งค่า");
  await waitFor("return !!document.querySelector('[data-setcard=\"link\"]')");
  await pickMode("beside");
  await runMigrate();
  const backNow = await lib();
  check(
    "ย้ายกลับข้างไฟล์หนัง ได้ไฟล์ -poster คืน",
    existsSync(tidalFile) && backNow.find((m) => m.name.startsWith("Tidal")).linked[0].store === "beside",
  );
  check(
    "ย้ายกลับ เจอไฟล์ชื่อซ้ำของคนอื่น ไม่เขียนทับ เรื่องนั้นคงแบบเดิม แจ้งเตือน",
    sha(harbor) === harborSha &&
      backNow.find((m) => m.name.startsWith("Harbor")).linked[0].store === "link" &&
      (await q(
        "return [...document.querySelectorAll('.toast')].some((t) => t.textContent.includes('ไม่สำเร็จ 1 เรื่อง'))",
      )),
  );

  // AUDIT 12 พ.ย. 2569 ข้อ 1 · ติ๊กข้างไฟล์หนังพร้อมสำเนาในโปรแกรม แล้วเหลือในโปรแกรมอย่างเดียว ไฟล์ปกต้องไม่ลงถังขยะ
  // Tidal ซ่อนรูปต้นฉบับก่อนย้าย ได้ทางคัดลอกไบต์จากไฟล์ข้างหนัง · เรื่องอื่นรูปต้นฉบับอยู่ ได้ทางทำรูปใหม่จากต้นฉบับ
  const pickModes = async (vs) => {
    await inv("set_settings", { patch: { linkStores: vs } });
    await c.evaluate("location.reload()");
    await sleep(1500);
    await waitFor("return [...document.querySelectorAll('.nav')].some((b) => b.textContent.includes('ตั้งค่า'))");
    await nav("ตั้งค่า");
    await waitFor("return !!document.querySelector('[data-setcard=\"link\"]')");
    await sleep(400);
  };
  const deadFiles = (list) =>
    list.flatMap((m) =>
      (m.linked ?? []).flatMap((x) =>
        [x.file, x.appCopy]
          .filter(Boolean)
          .filter((f) => !existsSync(f))
          .map((f) => `${m.name} ${basename(f)}`),
      ),
    );
  await closeToasts();
  await pickModes(["beside", "app"]);
  await runMigrate();
  const withCopy = (await lib()).filter((m) => m.linked?.some((x) => x.store === "beside"));
  check(
    "ติ๊กเพิ่มในโปรแกรม ปกข้างไฟล์หนังได้สำเนาที่สองครบ",
    withCopy.length > 0 &&
      withCopy.every((m) =>
        m.linked.filter((x) => x.store === "beside").every((x) => x.appCopy && existsSync(x.appCopy)),
      ),
    `${withCopy.length} เรื่อง`,
  );
  const tidalSrc = (await lib()).find((m) => m.name.startsWith("Tidal")).linked[0].source,
    tidalHid = tidalSrc + ".ซ่อน";
  check("รูปต้นฉบับของ Tidal อยู่ก่อนซ่อน", existsSync(tidalSrc), tidalSrc);
  renameSync(tidalSrc, tidalHid);
  await closeToasts();
  await pickModes(["app"]);
  await runMigrate();
  const inApp = (await lib()).filter((m) => m.linked?.length);
  const dead = deadFiles(inApp);
  check(
    "เอาติ๊กข้างไฟล์หนังออก ย้ายไปในโปรแกรมอย่างเดียว ทุกปกชี้ไฟล์ที่อยู่จริง ทั้งเรื่องที่รูปต้นฉบับอยู่และหาย",
    dead.length === 0 &&
      inApp.every((m) => m.linked.every((x) => x.store === "app" && !x.appCopy)) &&
      !existsSync(tidalFile),
    dead.length ? dead.join(", ") : `${inApp.length} เรื่อง`,
  );
  renameSync(tidalHid, tidalSrc);
  await closeToasts();
  await pickModes(["beside"]);
  await runMigrate();
  const deadBack = deadFiles(await lib());
  check("ย้ายกลับข้างไฟล์หนังอีกรอบ ทุกปกชี้ไฟล์ที่อยู่จริง", deadBack.length === 0 && existsSync(tidalFile), deadBack.join(", "));

  // บันทึกการใช้งาน (พี่กันเสนอ 12 พ.ย. 2569) · งานย้ายที่เก็บสามรอบข้างบนต้องอยู่ในบันทึก พร้อมบรรทัดสรุป และไฟล์ที่ลงถังขยะ
  const logInfo = await inv("actlog_info");
  const logDay = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}-${String(new Date().getDate()).padStart(2, "0")}`;
  const logText = existsSync(join(logInfo.dir, `${logDay}.log`))
    ? readFileSync(join(logInfo.dir, `${logDay}.log`), "utf8").replace(/\r\n/g, "\n")
    : "";
  const logTail = logText.trim().split("\n").slice(-1000);
  check(
    "บันทึกการใช้งานจดงานย้ายที่เก็บ บรรทัดสรุป และไฟล์ที่ลงถังขยะ",
    logTail.some((l) => l.endsWith("  ย้ายที่เก็บรูปจับคู่  to: app")) &&
      logTail.some((l) => l.includes("ย้ายที่เก็บรูปจับคู่ เสร็จ  ไปแบบในโปรแกรม")) &&
      logTail.some((l) => l.includes("  ลงถังขยะ  ")) &&
      logInfo.monthLines >= logTail.length,
    `เดือนนี้ ${logInfo.monthLines} รายการ`,
  );
}
// เรื่องที่มีทั้งปกในไฟล์และปกจับคู่ เลือกได้ทีละเรื่อง
await toShelf();
await pickBook("มีปกแล้ว");
await c.evaluate("document.querySelector('[data-shelflink]').click()");
await waitFor(`return !!${rowSel("มีปกแล้ว (2017)")}`, 15000);
await dropOnRow("มีปกแล้ว (2017)", [join(IMG, "มีปกแล้ว (2017).jpg")]);
await waitFor(
  `return ${rowSel("มีปกแล้ว (2017)")}?.querySelector('[data-link-confirm]') && ${rowSel("มีปกแล้ว (2017)")}?.dataset.linkStatus === 'manual'`,
);
await clickIn("มีปกแล้ว (2017)", "[data-link-confirm]");
await waitFor(`return ${rowSel("มีปกแล้ว (2017)")}?.dataset.linkStatus === 'saved'`);
await toShelf();
await pickBook("มีปกแล้ว");
const srcBoth = () => q(`return ${BOOK("มีปกแล้ว")}.querySelector('img').src`);
const linkedSrc = await srcBoth();
check(
  "สองปก ค่าตั้งต้นแสดงปกจับคู่ มีป้ายโซ่ มีปุ่มเลือก",
  await q(`return !!${BOOK("มีปกแล้ว")}.querySelector('[data-linkb]') && !!document.querySelector('[data-link-pick]')`),
);
await shot("16-สองปก-เลือกได้.png", "[data-detail]", 1100);
const beforeFile = await tabN("file");
await segClick("[data-link-pick]", "ปกในไฟล์");
await waitFor(`return !${BOOK("มีปกแล้ว")}.querySelector('[data-linkb]')`);
check(
  "เลือกปกในไฟล์ รูปเปลี่ยน ป้ายโซ่หาย ยอดหมวดย้ายตาม",
  (await srcBoth()) !== linkedSrc &&
    (await tabN("file")) === beforeFile + 1 &&
    (await q(
      "const b = [...document.querySelectorAll('[data-link-pick] button')].find((x) => x.textContent.includes('ปกในไฟล์')); return !!b && b.classList.contains('on') && b.getAttribute('aria-pressed') === 'true'",
    )),
);
await segClick("[data-link-pick]", "ปกจับคู่");
await waitFor(`return !!${BOOK("มีปกแล้ว")}.querySelector('[data-linkb]')`);
check(
  "เลือกกลับปกจับคู่ รูปกลับมา จำค่าในคลัง",
  (await srcBoth()) === linkedSrc && ((await mvOf("มีปกแล้ว")).coverPick ?? "") === "",
);

// รวมเข้าไฟล์ · พาไปหน้าใส่โปสเตอร์พร้อมไฟล์หนัง รูป และค่าครอป ไม่ต้องครอปซ้ำ
await pickBook("Night.Bus");
await c.evaluate("document.querySelector('[data-link-merge]').click()");
await waitFor(
  "return !!document.querySelector('[data-poster-page]') && document.querySelector('[data-card=\"movie\"]').textContent.includes('Night.Bus') && document.querySelector('[data-card=\"poster\"]').textContent.includes('poster_tt7654321') && !!document.querySelector('[data-start]') && document.querySelector('[data-start]').getAttribute('aria-disabled') !== 'true'",
  15000,
);
check(
  "รวมเข้าไฟล์ ใส่ไฟล์หนังกับรูปให้ ไม่ขึ้นหน้าครอป ปุ่มเริ่มกดได้",
  await q(
    "return !document.querySelector('[data-crop]') && !!document.querySelector('[data-card=\"movie\"]') && document.querySelector('[data-start]').getAttribute('aria-disabled') !== 'true'",
  ),
);
await shot("17-รวมเข้าไฟล์.png", "[data-poster-page]", 1000);
await c.evaluate("document.querySelector('[data-start]').click()");
for (let i = 0; i < 300; i++) {
  const n = await mvOf("Night.Bus");
  if (n.thumb && (await inv("running_jobs")) === 0) break;
  await sleep(200);
}
const nb = await mvOf("Night.Bus");
check("รวมเข้าไฟล์เสร็จ มีปกในไฟล์ ปกจับคู่ยังอยู่ เลือกได้", !!nb.thumb && nb.hasCover && nb.linked.length === 1);

// รวมเข้าไฟล์จากปกนอน · ค่าครอป 16:9 ใช้ต่อ ได้ปกแนวนอนในไฟล์
await toShelf();
await segClick(".shelfhead", "ปกนอน");
await pickBook("Silent.Orbit");
await c.evaluate("document.querySelector('[data-link-merge]').click()");
await waitFor(
  "return !!document.querySelector('[data-poster-page]') && document.querySelector('[data-card=\"movie\"]').textContent.includes('Silent.Orbit') && document.querySelector('[data-card=\"poster\"]').textContent.includes('silent-orbit') && document.querySelector('[data-start]').getAttribute('aria-disabled') !== 'true'",
  15000,
);
check(
  "รวมเข้าไฟล์จากปกนอน ใช้รูปปกนอน ปุ่มเริ่มกดได้ ไม่ขึ้นหน้าครอป",
  await q(
    "return !document.querySelector('[data-crop]') && document.querySelector('[data-card=\"poster\"]').textContent.includes('silent-orbit')",
  ),
);
// AUDIT 12 พ.ย. 2569 ข้อ 8 ปกนอนครอปไว้แล้ว ไม่ขึ้นการ์ดเลือกแบบปก (ตัดพอดี เติมขอบ ตามรูปเดิม) · เดิมขึ้น กดแล้วรูปบีบหรือกลายเป็นปกตั้ง
const so8 = await q(
  "const i = document.querySelector('[data-card=\"poster\"] img'); return { card: !!document.querySelector('[data-not23]'), w: i?.naturalWidth ?? 0, h: i?.naturalHeight ?? 0 }",
);
check(
  "AUDIT ข้อ 8 รวมปกนอนเข้าไฟล์ ไม่ขึ้นการ์ดเลือกแบบปกที่ทำให้รูปเพี้ยน รูปที่จะได้เป็นแนวนอน",
  !so8.card && so8.w > so8.h,
  JSON.stringify(so8),
);
await shot("../../report-2026-11-15/AUDIT-กลุ่ม2/8-รวมปกนอนไม่มีการ์ดเลือกแบบ.png", '[data-card="poster"]', 1000).catch(
  () => {},
);
await c.evaluate("document.querySelector('[data-start]').click()");
for (let i = 0; i < 300; i++) {
  const n = await mvOf("Silent.Orbit");
  if (n.thumb && (await inv("running_jobs")) === 0) break;
  await sleep(200);
}
const so = await mvOf("Silent.Orbit");
check("รวมจากปกนอนเสร็จ ปกในไฟล์เป็นแนวนอน", !!so.thumb && (so.coverAspect ?? 0) >= 1, so.coverAspect);
await toShelf();
await segClick(".shelfhead", "ปกตั้ง");

// แถบทำต่อ · เปิดโปรแกรมมาแล้วมีคู่ค้าง
await c.evaluate("location.reload()");
await waitFor("return !!document.querySelector('.side .nav')");
await waitFor("return !!document.querySelector('[data-link-resume]')", 8000);
const waitN = (await stateNow()).waiting;
check(
  "เปิดใหม่มีคู่ค้าง ชั้นวางขึ้นแถบทำต่อ บอกจำนวนถูก",
  (await q("return document.querySelector('[data-link-resume]').textContent")).includes(`ทำต่อ ${waitN} คู่ที่ค้างไว้`),
  waitN,
);
await shot("18-แถบทำต่อ.png", "[data-link-resume]", 900);
await c.evaluate("document.querySelector('[data-link-resume-later]').click()");
await sleep(150);
check("กดไว้ทีหลัง แถบหาย", await q("return !document.querySelector('[data-link-resume]')"));
await c.evaluate("location.reload()");
await waitFor("return !!document.querySelector('[data-link-resume-go]')", 8000);
await c.evaluate("document.querySelector('[data-link-resume-go]').click()");
await waitFor("return !!document.querySelector('[data-link-table]')");
check("กดทำต่อ พาไปตารางตรวจผล คู่ที่รอยังอยู่", (await statusOf("Paper Kites (2012)")) === "manual");
await nav("ชั้นวางหนัง");
await waitFor("return !!document.querySelector('[data-shelf-filter]')");
check("เข้าตารางแล้ว แถบทำต่อไม่ขึ้นซ้ำ", await q("return !document.querySelector('[data-link-resume]')"));

// กันปิด · กดปุ่มปิดจริงของแถบชื่อ ฝั่ง Rust กันไว้ · __closeDry ไม่ให้ปิดจริงตอนตอบ
await c.click(".titlebar .ctl button.close");
check(
  "กดปิดตอนมีคู่รอ ขึ้นหน้าต่างถาม โปรแกรมไม่ปิด",
  await waitFor("return !!document.querySelector('[data-closepairs]')", 4000),
);
check(
  "หน้าต่างถามบอกจำนวนรอกับติ๊ก ปิดแล้วไม่หาย มี 3 ปุ่ม",
  await q(
    `const d = document.querySelector('[data-closepairs]').closest('.dlg'), t = d.textContent; return t.includes('ยังไม่ได้ยืนยัน ${waitN} คู่') && t.includes('ปิดโดยไม่ยืนยันก็ไม่หาย') && t.includes('ทำต่อ ${waitN} คู่ที่ค้างไว้') && !!d.querySelector('[data-closepairs-skip]') && !!d.querySelector('[data-closepairs-back]') && !!d.querySelector('[data-closepairs-ok]')`,
  ),
);
await shot("19-กันปิด.png", ".dlg", 900);
await c.evaluate("document.querySelector('[data-closepairs-back]').click()");
await waitFor("return !!document.querySelector('[data-link-table]')");
check("กดกลับไปดูก่อน พาไปตารางตรวจผล", await q("return !document.querySelector('[data-closepairs]')"));
await c.evaluate("window.__closeDry = true");
await c.click(".titlebar .ctl button.close");
await waitFor("return !!document.querySelector('[data-closepairs-skip]')", 4000);
await c.evaluate("document.querySelector('[data-closepairs-skip]').click()");
await sleep(150);
check(
  "กดปิดโดยไม่ยืนยัน สั่งปิด คู่ที่รอไม่หาย",
  (await c.evaluate("window.__closedDry === true")) && (await stateNow()).waiting === waitN,
);
await c.evaluate("window.__closedDry = false");
await c.click(".titlebar .ctl button.close");
await waitFor("return !!document.querySelector('[data-closepairs-ok]')", 4000);
await c.evaluate("document.querySelector('[data-closepairs-ok]').click()");
check(
  "กดยืนยันที่ติ๊กแล้วปิด ยืนยันครบ แล้วสั่งปิด",
  (await waitFor("return window.__closedDry === true", 30000)) &&
    (await rowNow("Paper Kites (2012)")).status === "saved" &&
    existsSync(moviePoster("Paper.Kites.2012")),
);
await c.evaluate("window.__closeDry = false");

const after = Object.keys(movieHash0).filter(
  (p) => !p.includes("Night.Bus") && !p.includes("Silent.Orbit") && sha(p) !== movieHash0[p],
);
check("จบขั้น 6 ไฟล์หนังทุกเรื่องเท่าเดิม ยกเว้นสองเรื่องที่กดรวมเข้าไฟล์เอง", after.length === 0, after.join(" "));
check("จบขั้น 6 รูปต้นฉบับทุกรูปเท่าเดิม", JSON.stringify(hashes(IMG)) === JSON.stringify(imgHash0));

/* ---------- ขั้น 8 แก้ตามผู้ช่วยตรวจ ---------- */
const scanNow = async () => {
  await inv("scan_library");
  await sleep(300);
  for (let i = 0; i < 150; i++) {
    if (!(await inv("get_library")).scanning) break;
    await sleep(200);
  }
  await sleep(200);
};
// ข้อ 6 ปุ่มเพิ่มรูป
await nav("ชั้นวางหนัง");
await waitFor("return !!document.querySelector('[data-shelf-filter]')");
await nav("จับคู่ปก");
await waitFor("return !!document.querySelector('[data-link-table]')");
await c.evaluate("document.querySelector('[data-link-addmore]').click()");
await sleep(500);
check(
  "กดเพิ่มรูป ไปหน้าแรกจริง ไม่เด้งกลับตาราง เลือกขอบเขตได้",
  await q("return !document.querySelector('[data-link-table]') && !!document.querySelector('[data-link-open]')"),
);
await c.evaluate("document.querySelector('[data-link-open]').click()");
await waitFor("return !!document.querySelector('[data-link-table]')");

export { srcBoth, linkedSrc, beforeFile, nb, so8, so, waitN, after, scanNow };
