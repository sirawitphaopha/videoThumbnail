// part-2 · ส่วนหนึ่งของ check-framegrab.mjs บรรทัด 323 ถึง 525 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// มี หน้าเฟรม ถามช่วง ตาราง ภาพขยาย
// ไฟล์หลักนำเข้าส่วนต่าง ๆ ตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { MOVIE, check, nav, noHScroll, overlaps, page, shot, sleep, toasts } from "./part-1.mjs";

// ---------------------------------------------------------------- หน้าเฟรม ถามช่วง ตาราง ภาพขยาย
{
  const p = await page();
  await nav(p, "ดูหนัง");
  await sleep(300);
  await p.evaluate((m) => window.__watchOpen(m, null, 30_000), MOVIE);
  await sleep(1300);
  await p.click("[data-wgrab]");
  await sleep(1500);
  check("28.28.5 ไม่ได้เปิดโหมดเลือกช่วงแล้วกดแตกเฟรม ขึ้นหน้าต่างเลือกเวลา", !!(await p.$("[data-rangedlg]")));
  const go = await p.$eval("[data-rangego]", (e) => e.textContent);
  check("หน้าต่างตั้งช่วงรอบเวลาที่ดูอยู่ให้ก่อน 120 ภาพ", /120/.test(go), go);
  await shot(p, "05-เฟรม-หน้าต่างเลือกเวลา");
  await p.fill("[data-range-a]", "0:10");
  await p.fill("[data-range-b]", "0:25");
  await p.press("[data-range-b]", "Enter");
  await sleep(300);
  await p.fill("[data-range-a]", "0:40");
  await p.fill("[data-range-b]", "0:58");
  await p.click("[data-rangego]");
  await sleep(300);
  check(
    "ตรวจทาน 14 พิมพ์เกิน 10 วินาทีแล้วกดแตกเฟรมเลย หน้าต่างยังไม่ปิด บอกว่าตัดก่อน",
    !!(await p.$("[data-rangedlg]")) && !!(await p.$("[data-range-bad]")),
  );
  await p.fill("[data-range-a]", "0:10");
  await p.fill("[data-range-b]", "0:25");
  await p.press("[data-range-b]", "Enter");
  await sleep(300);
  check(
    "28.11 พิมพ์ช่วง 15 วินาที บอกว่าตัดเหลือ 10 วินาที",
    !!(await p.$("[data-range-bad]")) && /240/.test(await p.$eval("[data-rangego]", (e) => e.textContent)),
    await p.$eval("[data-rangego]", (e) => e.textContent),
  );
  await p.fill("[data-range-a]", "0:30");
  await p.fill("[data-range-b]", "0:35");
  await p.press("[data-range-b]", "Enter");
  await sleep(200);
  await p.click("[data-rangego]");
  await p.waitForFunction(() => !window.__grab().thumbBusy, null, { timeout: 20000 }).catch(() => {});
  await sleep(300);
  check("28.13 แตกแล้วได้ตารางภาพเล็ก 120 ภาพ", (await p.$$eval("[data-gcell] img", (e) => e.length)) === 120);
  check("28.16 ภาพเล็กไม่มีซับ (ไม่มีชั้นซับในตาราง)", !(await p.$("[data-ggrid] [data-gvsub]")));
  await shot(p, "06-เฟรม-ตาราง");
  await p.evaluate(() => window.__setGrab({ div: 4 }));
  await sleep(200);
  check("28.12 หาร 4 เหลือ 30 ภาพ", (await p.$$eval("[data-gcell]", (e) => e.length)) === 30);
  await p.evaluate(() => window.__setGrab({ div: 1, size: "s" }));
  await sleep(200);
  const wS = await p.$eval("[data-gcell]", (e) => e.getBoundingClientRect().width);
  await p.evaluate(() => window.__setGrab({ size: "l" }));
  await sleep(200);
  const wL = await p.$eval("[data-gcell]", (e) => e.getBoundingClientRect().width);
  check("28.13 เลือกขนาดภาพเล็กได้ เล็กแคบกว่าใหญ่", wS < wL, `${wS} ${wL}`);
  await p.evaluate(() => window.__setGrab({ size: "m" }));
  await sleep(200);
  // เลือกหลายภาพ
  const c = await p.$$("[data-gcell]");
  await c[2].click({ modifiers: ["Control"] });
  await c[5].click({ modifiers: ["Control"] });
  await sleep(100);
  check(
    "28.14 Ctrl คลิกเลือกสองภาพ ไม่เปิดภาพขยาย",
    (await p.evaluate(() => window.__grab().sel.length)) === 2 && !(await p.$("[data-gview]")),
  );
  await c[9].click({ modifiers: ["Shift"] });
  await sleep(100);
  check(
    "28.14 Shift คลิกเลือกต่อเนื่องจากภาพล่าสุด",
    (await p.evaluate(() => window.__grab().sel.length)) === 6,
    String(await p.evaluate(() => window.__grab().sel)),
  );
  await c[5].click({ button: "right" });
  await sleep(300);
  const copyWhy = await p.evaluate(
    () =>
      [...document.querySelectorAll("[data-gmenu='grabMulti'] *")].find(
        (x) => x.textContent.trim() === "คัดลอกภาพ" && x.getAttribute("aria-disabled") === "true",
      )?.title ?? "",
  );
  check(
    "28.24.6 เลือกหลายภาพแล้วคัดลอกไม่ได้ บอกเหตุผล บันทึกได้",
    /ทีละภาพ/.test(copyWhy) ||
      (await p.evaluate(
        () =>
          !!document.querySelector("[data-gmenu='grabMulti']") &&
          /คัดลอกได้ทีละภาพ/.test(document.querySelector("[data-gmenu='grabMulti']").innerHTML),
      )),
    copyWhy,
  );
  await shot(p, "07-เฟรม-เลือกหลายภาพ");
  await p.keyboard.press("Escape");
  await sleep(200);
  await p.evaluate(() => window.__setGrab({ sel: [] }));
  // เริ่มลากจากช่องว่างระหว่างภาพแรกกับภาพที่สอง
  const [c1, c2] = await p.$$eval("[data-gcell]", (e) => e.slice(0, 2).map((x) => x.getBoundingClientRect().toJSON()));
  await p.mouse.move((c1.right + c2.left) / 2, c1.top + 20);
  await p.mouse.down();
  await p.mouse.move(c2.right + 40, c1.bottom + 200, { steps: 6 });
  await p.mouse.up();
  await sleep(100);
  check(
    "28.14 ลากคลุมเลือกหลายภาพ",
    (await p.evaluate(() => window.__grab().sel.length)) >= 4,
    String(await p.evaluate(() => window.__grab().sel.length)),
  );
  await p.evaluate(() => window.__setGrab({ sel: [] }));
  // ภาพขยาย
  await p.evaluate(() => {
    window.__grabFullMs = 900;
  });
  const n0 = await p.$eval("[data-gcell]:nth-child(5)", (e) => Number(e.dataset.gcell));
  await p.click("[data-gcell]:nth-child(5)");
  await sleep(250);
  check(
    "28.27.7 ระหว่างรอภาพเต็มขยายภาพเล็กขึ้นก่อนพร้อมวงบอกเวลา",
    (await p.$eval("[data-gvimg]", (e) => e.dataset.gvimg)) === "thumb" && !!(await p.$("[data-gvring]")),
  );
  await shot(p, "08-เฟรม-รอภาพเต็ม");
  await sleep(1200);
  check(
    "28.27.6 ภาพเต็มมาแล้วเปลี่ยนเป็นภาพเต็ม วงหายไป",
    (await p.$eval("[data-gvimg]", (e) => e.dataset.gvimg)) === "full" && !(await p.$("[data-gvring]")),
  );
  await p.evaluate(() => {
    window.__grabFullMs = 60;
    window.__setGrab({ div: 2 });
  });
  await p.keyboard.press("ArrowRight");
  await sleep(200);
  check(
    "28.24.4 ตารางหาร 2 อยู่ ลูกศรขวาในภาพขยายยังเดินทีละเฟรมจริง",
    (await p.$eval("[data-gview]", (e) => Number(e.dataset.gview))) === n0 + 1,
  );
  await p.keyboard.press("ArrowLeft");
  await sleep(200);
  check("ลูกศรซ้ายถอยหนึ่งเฟรม", (await p.$eval("[data-gview]", (e) => Number(e.dataset.gview))) === n0);
  check("28.15 ปุ่มบันทึกบอกชนิดไฟล์ PNG", /PNG/.test(await p.$eval("[data-gvsave]", (e) => e.textContent)));
  check(
    "แถบบนของภาพขยายไม่มีชิ้นทับกัน",
    (await overlaps(p, "[data-gview] .gvtop > *")).length === 0,
    (await overlaps(p, "[data-gview] .gvtop > *")).join(", "),
  );
  await shot(p, "09-เฟรม-ภาพขยาย");
  await p.evaluate(() => {
    window.__grabDry = true;
  });
  await p.click("[data-gvsave]");
  await sleep(400);
  const t1 = (await toasts(p)).join("|");
  await p.click("[data-gvsave]");
  await sleep(400);
  const t2 = (await toasts(p)).join("|");
  check(
    "28.28.3 บันทึกครั้งแรกบอกบันทึกแล้ว ครั้งที่สองบอกว่าบันทึกไว้แล้ว ไม่บันทึกซ้ำ",
    /บันทึกเฟรมแล้ว/.test(t1) && /บันทึกไว้แล้ว/.test(t2),
    `${t1} ‖ ${t2}`,
  );
  await p.click("[data-gvcopy]");
  await sleep(300);
  check(
    "28.19 คัดลอกภาพบอกขนาด",
    /คัดลอกภาพแล้ว/.test((await toasts(p)).join("|")) &&
      (await p.evaluate(() => window.__lastGrabCopy?.status)) === "copied",
  );
  check("28.19 ปุ่มส่งไปเป็นปกอยู่ในแถบภาพขยาย", !!(await p.$("[data-gvcover]")));
  await p.keyboard.press("Escape");
  await sleep(200);
  check("Esc กลับตาราง", !(await p.$("[data-gview]")));
  check(
    "หน้าเฟรมไม่ล้นแนวนอน และแถบบนไม่ทับกัน",
    (await noHScroll(p)) && (await overlaps(p, "[data-gtop] .gtop-row > *")).length === 0,
    (await overlaps(p, "[data-gtop] .gtop-row > *")).join(", "),
  );
  // แท็บฉาก
  await p.evaluate(() => window.__setGrab({ tab: "scenes" }));
  await sleep(600);
  const keys = await p.$$eval("[data-gscene]", (e) => e.length);
  check(
    "28.25.4 แท็บฉากทั้งเรื่องใช้ keyframe ในหนังก่อน (หนังจำลอง 150 วินาที keyframe ทุก 96 เฟรม 38 ฉาก)",
    keys === 38,
    String(keys),
  );
  await shot(p, "10-เฟรม-ฉาก");
  await p.click("[data-gscenes-find]");
  await sleep(900);
  check(
    "28.27.1 กดหาแบบละเอียดแล้วรันตรงนั้น ได้จุดเปลี่ยนฉากใหม่",
    (await p.$$eval("[data-gscene]", (e) => e.length)) === 21 &&
      /ละเอียด/.test(await p.$eval("[data-gscenes-sum]", (e) => e.textContent)),
  );
  await p.click("[data-gscene='370']");
  await sleep(500);
  check(
    "28.25.3 กดฉากแล้วขึ้นหน้าต่างเลือกเวลาของทั้งฉาก",
    !!(await p.$("[data-rangedlg]")) && /170/.test(await p.$eval("[data-rangego]", (e) => e.textContent)),
    await p.$eval("[data-rangego]", (e) => e.textContent).catch(() => ""),
  );
  await p.keyboard.press("Escape");
  await sleep(200);
  await p.close();
}
