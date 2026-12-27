#!/usr/bin/env node
// หน้าต่างตั้งค่าปกแบบใช้ตัวครอปของหน้าครอปละเอียด (BUGS ข้อ 741 · src/pages/settings/CoverSetup.tsx)
// ลากขอบบนภาพ เก็บกรอบให้เอง ยืนยันและจับคู่ รูปที่หมุนไว้ไม่หายหมุน เลือกปกใบอื่น ลูกศรไม่ทำงานตอนมีหน้าต่างทับ · ระบบจำลอง ไม่แตะข้อมูลจริง
// node scripts/check-cover-setup.mjs (ต้องเปิด Vite พอร์ต 1420)
// แบ่งเป็นส่วนในโฟลเดอร์ check-cover-setup/ (BUGS ข้อ 936) part-1
import { REC, b, check, fail, open, pass, val } from "./check-cover-setup/part-1.mjs";

// ---- ⑦ ตัวช่วยหาสัน กดแล้ววางกรอบตามที่เครตหาได้ บอกเองว่าไม่มีสันแล้วได้กรอบแบบอื่น แผงไม่ขยับ (BUGS ข้อ 787.2)
{
  const { p, errs } = await open(1600, 1000, { ...REC, x: 0.3, w: 0.5 });
  await p.waitForSelector("[data-pxc-help-kind]");
  const say = () =>
    p.evaluate(() => ({
      t:
        document.querySelector("[data-pxc-help]").innerText +
        " " +
        document.querySelector("[data-pxc-help-kind]").title,
      h: document.querySelector("[data-pxc-help]").getBoundingClientRect().height,
      path: window.__help?.path,
    }));
  const one = await say();
  check(
    "ตัวช่วยบอกว่ามีสัน มั่นใจกี่เปอร์เซ็นต์ ขอบอยู่จุดไหน",
    one.t.includes("ปกมีสัน มั่นใจ 99%") &&
      one.t.includes(`สันจุด ${Math.round(0.475 * 2184)} ถึง ${Math.round(0.526 * 2184)}`),
    one,
  );
  await p.click('[data-pxc-help-put="ครอปอัตโนมัติ"]');
  await p.waitForTimeout(1000);
  check(
    "กดครอปอัตโนมัติ ขอบซ้ายไปที่ท้ายสัน กดซ้ำได้ (BUGS ข้อ 879.3)",
    (await val(p)) === Math.round(0.526 * 2184) &&
      (await p.getAttribute('[data-pxc-help-put="ครอปอัตโนมัติ"]', "aria-disabled")) !== "true",
    await val(p),
  );
  await p.click("[data-pxc-help-own]");
  await p.waitForSelector('[data-pxc-help-put="ตามหน้า"]');
  const two = await say();
  check(
    "กดกำหนดเอง มีสามแบบ ตามสัน ตามหน้า ชิดขอบขวา แผงสูงเท่าเดิม (BUGS ข้อ 879.6)",
    ["ตามสัน", "ตามหน้า", "ชิดขอบขวา"].every((t) => two.t.includes(t)) && Math.abs(two.h - one.h) <= 1,
    [one.h, two],
  );
  await p.click('[data-pxc-help-put="ตามหน้า"]');
  await p.waitForTimeout(1000);
  check("กดตามหน้า กรอบไปที่หน้านักแสดง", (await val(p)) === Math.round(0.2 * 2184), await val(p));
  check(
    "ทุกช่องในแผงขวาเนื้อไม่ล้น เส้นคั่นไม่ทับปุ่ม (BUGS ข้อ 811)",
    await p.evaluate(() =>
      [...document.querySelectorAll("[data-cset] .pxc-side > .pxc-card")].every(
        (c) => c.scrollHeight <= c.clientHeight + 1,
      ),
    ),
  );
  check("ตัวช่วยไม่มีข้อผิดพลาด", errs.length === 0, errs);
  await p.close();
}
{
  const { p } = await open(1600, 1000, {
    ...REC,
    geo: { rotate: 90, flip: false, mode: "free", x: 0.1, y: 0.2, w: 0.5, h: 0.6, pad: "#f6dbe5", tilt: 0, aspect: "" },
    x: 0.1,
    w: 0.5,
  });
  check("รูปที่หมุนไว้ไม่มีตัวช่วย ตำแหน่งไม่ตรงกับไฟล์", (await p.locator("[data-pxc-help]").count()) === 0);
  await p.close();
}
// ---- ⑧ ปกเยอะอยู่แถวเดียว เลื่อนด้วยปุ่มกับล้อเมาส์ พอดีจอไม่มีปุ่ม รายชื่อเว็บไม่เว้นบรรทัดเปล่า มีเส้นแบ่ง (BUGS ข้อ 812 ถึง 812.2)
{
  const { p } = await open(1280, 800);
  const at = () =>
    p.evaluate(() => {
      const l = document.querySelector("[data-cset] .jcov-cand-list");
      return {
        x: l.scrollLeft,
        rows: new Set([...l.children].map((c) => Math.round(c.getBoundingClientRect().top))).size,
        go: [...document.querySelectorAll(".sidescroll-go")]
          .map((b) => (b.classList.contains("left") ? "ซ้าย" : "ขวา"))
          .join(),
        asked: document.querySelector("[data-cset] .jcov-asked").getBoundingClientRect().height,
        line: getComputedStyle(document.querySelector("[data-cset] .jcov-cands")).borderTopWidth,
      };
    });
  const start = await at();
  check("ปกเจ็ดใบอยู่แถวเดียว มีแค่ปุ่มขวา", start.rows === 1 && start.go === "ขวา", start);
  check("รายชื่อเว็บสูงบรรทัดเดียว มีเส้นแบ่งเหนือปก", start.asked <= 24 && start.line === "1px", start);
  await p.hover("[data-cset] .jcov-cand");
  await p.mouse.wheel(0, 300);
  await p.waitForTimeout(400);
  check("หมุนล้อเมาส์แล้วเลื่อนไปทางขวา", (await at()).x > 200, await at());
  await p.click(".sidescroll-go.right");
  await p.waitForTimeout(700);
  check("กดปุ่มขวาจนสุด เหลือแค่ปุ่มซ้าย", (await at()).go === "ซ้าย", await at());
  await p.close();
  const big = await open(2544, 1383);
  check("จอใหญ่ปกพอดี ไม่มีปุ่มเลื่อน", (await big.p.locator(".sidescroll-go").count()) === 0);
  await big.p.close();
}
// ---- ⑨ ปุ่มลัดที่กดแล้วไม่เปลี่ยนจางและกดไม่ได้ ขยับขอบแล้วกลับมากดได้ · ปุ่มหมายเหตุมีไอคอนครบสามปุ่ม (BUGS ข้อ 813 813.1)
{
  const { p } = await open(1600, 1000, { ...REC, x: 0.3, w: 0.7 });
  const st = () =>
    p.evaluate(() =>
      Object.fromEntries(
        [...document.querySelectorAll("[data-pxc-snap]")].map((b) => [
          b.dataset.pxcSnap,
          b.getAttribute("aria-disabled") === "true",
        ]),
      ),
    );
  const a0 = await st();
  check("กรอบสูงเต็มชิดขวาอยู่แล้ว สองปุ่มจาง สัดส่วนปกกดได้", a0["ชิดขวา"] && a0["เต็มสูง"] && !a0["สัดส่วนปก"], a0);
  await p.click('[data-pxc-snap="สัดส่วนปก"]');
  await p.waitForTimeout(200);
  check("กดสัดส่วนปกแล้วปุ่มนั้นจาง", (await st())["สัดส่วนปก"], await st());
  await p.click('[data-cset] [data-pxc-edge="right"]');
  await p.click('[data-cset] [data-pxc-nudge="-10"]');
  await p.waitForTimeout(200);
  check("ขยับขอบขวาเข้ามา ปุ่มชิดขวากดได้", !(await st())["ชิดขวา"], await st());
  // ตัวช่วยหาสันใช้หัวแบบเดียวกัน เอากล่องของขอบกรอบ
  await p
    .locator("[data-cset] .pxc-help-head:not([role=status])")
    .locator(".infobtn, button[aria-label]")
    .first()
    .click()
    .catch(() => {});
  await p.waitForTimeout(300);
  const marks = await p.evaluate(() =>
    [...document.querySelectorAll(".infotip .tmark")].map((b) => [b.textContent.trim(), !!b.querySelector("svg")]),
  );
  check(
    "ปุ่มหมายเหตุสอนครบสามปุ่ม มีไอคอน",
    JSON.stringify(marks) ===
      JSON.stringify([
        ["ชิดขวา", true],
        ["เต็มสูง", true],
        ["สัดส่วนปก", true],
      ]),
    marks,
  );
  await p.close();
}
// ---- ⑩ ดึงซ้ำเรื่องที่ไม่ได้เลือก เลือกให้ทันที ขึ้นแถบกับโครงจาง แถวสูงเท่าเดิม ปุ่มไม่จาง (BUGS ข้อ 816 817)
{
  const { p } = await open(1600, 1000);
  await p.keyboard.press("Escape");
  await p.waitForTimeout(400);
  const row = () =>
    p.evaluate(() => {
      const t = document.querySelector(".jbatch-tbl tbody tr");
      return {
        h: Math.round(t.getBoundingClientRect().height),
        skip: t.classList.contains("skip"),
        btn: Number(getComputedStyle(t).opacity),
        name: Number(getComputedStyle(t.children[1]).opacity),
        skel: t.querySelectorAll(".skel").length,
        bar: t.querySelector(".cfetch-bar i")?.style.width,
        cover: !!t.querySelector(".jwait-cover") && !t.querySelector(".hoverbig"),
        set: t.querySelector("[data-jav-cover-set]").getAttribute("aria-disabled") === "true",
        on: t.querySelector("[data-jav-pick]").getAttribute("aria-checked"),
      };
    });
  if ((await row()).on === "true") await p.click("[data-jav-pick]");
  const off = await row();
  check("ไม่ได้เลือก ชื่อจาง ปุ่มยังชัด", off.skip && off.name < 1 && off.btn === 1, off);
  await p.evaluate(() => {
    const AF = Object.getPrototypeOf(async function () {}).constructor;
    window.__fxOver.jav_fetch_one = new AF("a", "return new Promise(() => {});");
  });
  await p.evaluate(() =>
    [...document.querySelectorAll(".jbatch-tbl tbody tr button")].find((b) => b.textContent.includes("ดึงซ้ำ")).click(),
  );
  await p.waitForTimeout(200);
  await p.evaluate(() => window.__emit("jav-fetch-step", { code: "ABC-101", source: "JavLibrary", n: 4, total: 8 }));
  await p.waitForTimeout(450);
  const busy = await row();
  check(
    "กดดึงซ้ำแล้วเลือกให้ แถวไม่จาง แถบเดินสามจากแปด มีโครงจางทั้งข้อมูลและปก ตั้งค่าปกกดไม่ได้ สูงเท่าเดิม",
    busy.on === "true" &&
      !busy.skip &&
      busy.bar === "37.5%" &&
      busy.skel >= 8 &&
      busy.cover &&
      busy.set &&
      Math.abs(busy.h - off.h) <= 2,
    [off, busy],
  );
  await p.close();
}
await b.close();
console.log(`ผ่าน ${pass} ตก ${fail}`);
process.exit(fail ? 1 : 0);
