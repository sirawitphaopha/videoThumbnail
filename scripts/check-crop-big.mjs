#!/usr/bin/env node
// หน้าต่างครอปปกติใหญ่ตามจอ จอเล็กคงขนาดเดิม (BUGS ข้อ 742 · src/components/crop/cropCalc.ts roomOf)
// วัดว่าไม่ล้น เส้นแบ่งตรงกัน ตัวอย่างใหญ่ขึ้น และลากมุมแล้วกรอบตามเมาส์จริง · ระบบจำลอง ไม่แตะข้อมูลจริง
// node scripts/check-crop-big.mjs (ต้องเปิด Vite พอร์ต 1420)
if (process.platform === "win32") process.env.PLAYWRIGHT_BROWSERS_PATH ??= "0";
const { chromium } = await import("playwright");
let pass = 0,
  fail = 0;
const check = (name, ok, got) => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "✅" : "❌"} ${name}${ok ? "" : `  ได้ ${JSON.stringify(got)}`}`);
};
const b = await chromium.launch();
const measure = (p) =>
  p.evaluate(() => {
    const r = (s) => {
      const q = document.querySelector(s)?.getBoundingClientRect();
      return q ? { l: q.left, t: q.top, w: q.width, h: q.height, b: q.bottom, r: q.right } : null;
    };
    const c = document.querySelector("[data-crop]"),
      d = c.closest(".dlg"),
      right = document.querySelector(".cropright");
    const line = right && getComputedStyle(right, "::before"),
      q = d.getBoundingClientRect();
    return {
      dlg: { w: Math.round(q.width), h: Math.round(q.height), t: q.top, b: innerHeight - q.bottom },
      over: [d.scrollHeight - d.clientHeight, c.scrollHeight - c.clientHeight, c.scrollWidth - c.clientWidth],
      stage: r(".stageroom"),
      box: r(".cropbox"),
      prevs: [...document.querySelectorAll("[data-previews] .pv")].map((e) =>
        Math.round(e.getBoundingClientRect().height),
      ),
      prevBox: r("[data-previews]"),
      handle: r(".cropbox .hd.se"),
      lineB: right && line.content !== "none" ? right.getBoundingClientRect().top + parseFloat(line.height) : null,
      hint: r("[data-crop-line]"),
      orient: r("[data-crop-orient]"),
      tools: [...document.querySelectorAll("[data-crop-tools] button")].map((e) =>
        Math.round(e.getBoundingClientRect().width),
      ),
    };
  });
for (const [w, h] of [
  [1280, 800],
  [1920, 1032],
  [2544, 1383],
]) {
  const p = await b.newPage({ viewport: { width: w, height: h } }),
    errs = [];
  p.on("pageerror", (e) => errs.push(e.message));
  await p.goto("http://localhost:1420/docs/mockups/theme-live-app.html");
  await p.waitForSelector("[data-navbar]");
  await p.waitForTimeout(1200);
  await p.evaluate(() => {
    window.__pickImage = "D:\\x\\โปสเตอร์.jpg";
    [...document.querySelectorAll("[data-navbar] button")]
      .find((y) => y.querySelector(".navtxt")?.textContent.trim() === "ใส่โปสเตอร์")
      .click();
  });
  await p.waitForTimeout(700);
  await p.evaluate(() =>
    [...document.querySelectorAll("[data-pageslot=poster] button")]
      .find((x) => x.offsetWidth && /เลือกรูป/.test(x.innerText))
      .click(),
  );
  await p.waitForSelector("[data-crop] .cropbox");
  await p.waitForTimeout(700);
  const m = await measure(p),
    big = w > 1280;
  check(`จอ ${w} หน้าต่างอยู่ในจอ ไม่มีแถบเลื่อน ไม่ล้น`, m.over.every((v) => v <= 0) && m.dlg.t >= 20 && m.dlg.b >= 20, m);
  if (big)
    check(
      `จอ ${w} ช่องภาพใหญ่ตามจอ สูงกว่าครึ่งของที่ว่างใต้แถวปุ่ม ตัวอย่างใหญ่ขึ้น`,
      m.stage.h > 293 * 1.5 && m.dlg.h > h * 0.88 && Math.max(...m.prevs) > 259,
      { stage: m.stage, dlg: m.dlg, prevs: m.prevs },
    );
  else
    check(
      `จอ ${w} คงขนาดเดิม กว้าง 1000 ช่องภาพ 520 × 293 ตัวอย่าง 170 259 94`,
      m.dlg.w === 1000 && m.stage.w === 520 && m.stage.h === 293 && m.prevs.join() === "170,259,94",
      { dlg: m.dlg, stage: m.stage, prevs: m.prevs },
    );
  check(
    `จอ ${w} ขอบล่างตัวอย่างตรงกับขอบล่างช่องภาพ เส้นนอนสองฝั่งต่อกัน`,
    Math.abs(m.hint.b - m.orient.t) <= 1.5 && m.lineB < m.orient.t && m.prevBox.b <= m.orient.t + 1,
    { hint: m.hint.b, orient: m.orient.t, lineB: m.lineB, prev: m.prevBox.b },
  );
  check(
    `จอ ${w} จุดจับมุมกรอบขนาดเท่าเดิม ปุ่มหมุนไม่ยืดยาวเกิน 240`,
    Math.abs(m.handle.w - 14) < 1.5 && Math.max(...m.tools) <= 240,
    { handle: m.handle.w, tools: m.tools },
  );
  // ลากมุมขวาล่างเข้าหา มุมต้องตามเมาส์ ไม่เร็วหรือช้ากว่า
  const x = m.handle.l + m.handle.w / 2,
    y = m.handle.t + m.handle.h / 2,
    move = Math.round(m.box.h * 0.25);
  await p.mouse.move(x, y);
  await p.mouse.down();
  await p.mouse.move(x - (move * 2) / 3, y - move, { steps: 5 });
  await p.mouse.up();
  await p.waitForTimeout(200);
  const n = await measure(p);
  check(
    `จอ ${w} ลากมุมขึ้น ${move} จุด มุมกรอบตามเมาส์พอดี มุมตรงข้ามอยู่กับที่`,
    Math.abs(m.box.b - n.box.b - move) <= 2 && Math.abs(m.box.l - n.box.l) <= 1 && Math.abs(m.box.t - n.box.t) <= 1,
    { จาก: m.box, เป็น: n.box },
  );
  check(`จอ ${w} ไม่มีข้อผิดพลาดในหน้า`, errs.length === 0, errs);
  await p.close();
}
await b.close();
console.log(`ผ่าน ${pass} ตก ${fail}`);
process.exit(fail ? 1 : 0);
