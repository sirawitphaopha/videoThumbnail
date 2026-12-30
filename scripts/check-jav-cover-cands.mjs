// ปกจากทุกเว็บให้กดเลือก ดูเต็ม เทียบทั้งหมด และหน้าตั้งค่าเลือกเว็บที่เอาปก (BUGS ข้อ 476 · เขียน 12 ธ.ค. 2569)
// ระบบจำลองหน้าโปรแกรมบนเว็บ (docs/mockups/theme-live-app.html) ไม่ขึ้นจอ ใช้ได้บนเครื่องคลาวด์
// รูปตัวอย่างใช้ไอคอนในหน้าขอบคุณ (src/assets/thanks) ไม่ใช้ปกหนังจริง (BUGS ข้อ 426 ห้ามเก็บปกหนังผู้ใหญ่ในเครื่องห้องยา)
// node scripts/check-jav-cover-cands.mjs · ใช้เซิร์ฟเวอร์ 1420 ที่เปิดอยู่ ไม่มีก็เปิด vite เองแล้วปิดตอนจบ
// แบ่งเป็นส่วนในโฟลเดอร์ check-jav-cover-cands/ (BUGS ข้อ 936) part-1 · part-2 · part-3
import { REC, b, blurred, check, errs, p, results, vite } from "./check-jav-cover-cands/part-1.mjs";
import "./check-jav-cover-cands/part-3.mjs";

// หน้าตั้งค่า เลือกเว็บที่เอาปก
await p.click("[data-setnav=adult]");
await p.waitForTimeout(600);
const st = await p.evaluate(() => ({
  collect: document.querySelector('[data-jav-cover-collect] [role="switch"]')?.getAttribute("aria-checked"),
  sites: [...document.querySelectorAll("[data-jav-cover-site]")].map((x) => x.getAttribute("data-jav-cover-site")),
  pressed: [...document.querySelectorAll("[data-jav-cover-site]")].every(
    (x) => x.getAttribute("aria-pressed") === "true",
  ),
}));
check("สวิตช์ ดึงปกจากทุกเว็บให้เลือกเอง ตั้งต้นเปิด", st.collect === "true", st.collect);
check(
  "ปุ่มเว็บที่เอาปกครบ 21 เว็บ รวม Heydouga XCITY av-channel av-wiki เปิดอยู่ทั้งหมด",
  st.sites.length === 21 &&
    st.sites.includes("Heydouga") &&
    st.sites.includes("av-wiki") &&
    st.sites.includes("XCITY") &&
    st.sites.includes("av-channel") &&
    st.pressed,
  st,
);
await p.click('[data-jav-cover-site="JavDB"]');
await p.waitForTimeout(300);
const off = await p.evaluate(() => ({
  patch: window.__setCalls.at(-1),
  pressed: document.querySelector('[data-jav-cover-site="JavDB"]')?.getAttribute("aria-pressed"),
}));
check(
  "กดปิด JavDB ส่ง javCoverSkip ที่มี JavDB ปุ่มเปลี่ยนเป็นปิด",
  JSON.stringify(off.patch) === JSON.stringify({ javCoverSkip: ["JavDB"] }) && off.pressed === "false",
  off,
);
await p.click('[data-jav-cover-site="JavDB"]');
await p.waitForTimeout(300);
const on = await p.evaluate(() => window.__setCalls.at(-1));
check("กดอีกครั้งเปิดกลับ javCoverSkip ว่าง", JSON.stringify(on) === JSON.stringify({ javCoverSkip: [] }), on);
const lines = await p.evaluate(() =>
  [...document.querySelectorAll("[data-jav-cover-collect] .small, [data-jav-cover-sites] .small")].map((x) => {
    const r = document.createRange();
    r.selectNodeContents(x);
    return new Set([...r.getClientRects()].map((q) => Math.round(q.top))).size;
  }),
);
check("คำอธิบายสองแถวใหม่บรรทัดเดียวที่จอ 1280", lines.length === 2 && lines.every((n) => n === 1), lines);

check("ไม่มีข้อผิดพลาดในหน้า", errs.length === 0, errs);
if (process.env.SHOTS) {
  await p.click("[data-setnav=adultCovers]");
  await p.waitForTimeout(500);
  await blurred(p, () =>
    p
      .locator("[data-jcov]")
      .first()
      .screenshot({ path: `${process.env.SHOTS}/cands-card.png` }),
  );
  await p.click("[data-jcov-cands-compare]");
  await p.waitForTimeout(600);
  await blurred(p, () => p.screenshot({ path: `${process.env.SHOTS}/cands-compare.png` }));
  await p.keyboard.press("Escape");
  await p.click("[data-setnav=adult]");
  await p.waitForTimeout(500);
  await p.locator("[data-jav-cover-sites]").scrollIntoViewIfNeeded();
  await blurred(p, () =>
    p.locator("[data-jav-fields]").screenshot({ path: `${process.env.SHOTS}/cands-settings.png` }),
  );
}
// ---- ดึงใหม่แล้วจับคู่ต่อให้เองเฉพาะปกมีสัน · ยืนยันโดยไม่ครอปขึ้นว่าใช้ทั้งรูป (BUGS ข้อ 793)
{
  const got = await p.evaluate(async () => {
    const { pairAgain } = await import("/src/pages/settings/coverState.ts"),
      { methodOf } = await import("/src/pages/settings/coverParts.tsx");
    const r = (o) => ({
        ...structuredClone(window.__rec),
        existing: null,
        nowPrinting: false,
        confirmed: false,
        confident: false,
        linked: false,
        x: 0,
        w: 1,
        ...o,
      }),
      old = r({ linked: true });
    return {
      photo: pairAgain(old, r({ method: "notCover" })),
      flat: pairAgain(old, r({ method: "noSpine" })),
      spine: pairAgain(r({ linked: true, x: 0.526 }), r({ method: "spine", x: 0.527 })),
      by: pairAgain(old, r({ method: "notCover", confirmed: true })),
      say: methodOf(r({ method: "notCover", confirmed: true })).text,
    };
  });
  check(
    "รูปปกติกับปกไม่มีสัน ดึงใหม่แล้วไม่จับคู่ให้เอง มีสันหรือคนยืนยันแล้วจับคู่ต่อ",
    !got.photo && !got.flat && got.spine && got.by && got.say === "ใช้ทั้งรูป",
    got,
  );
}
// ---- กรองตามจำนวนปก กดได้หลายเลข เลขที่ไม่มีเรื่องกดไม่ได้ (BUGS ข้อ 809)
{
  await p.click("[data-setnav=adultCovers]");
  await p.waitForSelector("[data-jcov-count-id]");
  await p.waitForTimeout(400);
  const n = await p.evaluate(() => window.__rec.cands.length),
    other = n === 1 ? 2 : 1;
  const chip = (i) =>
    p.evaluate((x) => {
      const b = document.querySelector(`[data-jcov-count-id="${x}"]`);
      return { t: b?.textContent, on: b?.getAttribute("aria-pressed"), off: b?.getAttribute("aria-disabled") };
    }, i);
  const has = await chip(n),
    none = await chip(other);
  check(
    "เลขจำนวนปกบอกว่ามีกี่เรื่อง เลขที่ไม่มีเรื่องกดไม่ได้ มีครบ 0 ถึง 5",
    has.t === `${n} (1)` && none.off === "true" && (await p.locator("[data-jcov-count-id]").count()) >= 6,
    [has, none],
  );
  await p.click(`[data-jcov-count-id="${n}"]`);
  await p.waitForTimeout(200);
  check(
    "กดแล้วเหลือเฉพาะเรื่องที่มีเท่านั้น กดซ้ำกลับมาทุกเรื่อง",
    (await chip(n)).on === "true" && (await p.locator(".jcov-grid [data-jcov]").count()) === 1,
  );
  await p.click(`[data-jcov-count-id="${n}"]`);
  check("กดซ้ำแล้วเลขดับ", (await chip(n)).on === "false");
}
// ---- เรื่องที่คนจับคู่เองไว้แล้วดึงใหม่ กดจับคู่ต้องถามก่อนทับ (BUGS ข้อ 794)
{
  await p.evaluate(() => {
    const AF = Object.getPrototypeOf(async function () {}).constructor;
    window.__fxOver.jav_cover_on_shelf = new AF("a", "return '/src/assets/thanks/cover-2.png';");
    Object.assign(window.__rec, {
      askOver: true,
      kept: false,
      linked: false,
      confirmed: true,
      confident: true,
      method: "spine",
    });
    window.__updates.length = 0;
  });
  await p.click("[data-setnav=adult]");
  await p.click("[data-setnav=adultCovers]");
  await p.waitForTimeout(600);
  const go = () => p.locator("[data-jcov-acts] button", { hasText: "ยืนยันและจับคู่" }).first().click();
  await go();
  await p.waitForSelector("[data-cover-over-go]");
  check(
    "กดจับคู่แล้วถามก่อน วางปกเดิมกับปกใหม่ข้างกัน ยังไม่บันทึกอะไร",
    (await p.locator("[data-cover-over]").count()) === 2 && (await p.evaluate(() => window.__updates.length)) === 0,
  );
  await p.keyboard.press("Escape");
  await p.waitForTimeout(300);
  check("ยกเลิกแล้วไม่จับคู่ ไม่บันทึก", await p.evaluate(() => window.__updates.length === 0 && !window.__rec.linked));
  await go();
  await p.click("[data-cover-over-keep]");
  await p.waitForTimeout(300);
  const kept = await p.evaluate(() => ({ u: window.__updates.at(-1), linked: window.__rec.linked }));
  check("เก็บภาพเดิม บอกฝั่งเครื่องว่าเก็บ ไม่จับคู่", kept.u?.keepOld === true && !kept.linked, kept);
  await go();
  await p.click("[data-cover-over-go]");
  await p.waitForTimeout(400);
  check("ทับด้วยปกใหม่ จับคู่ทันที", await p.evaluate(() => window.__rec.linked));
  await p.evaluate(() => {
    window.__rec.askOver = false;
  });
}
// ---- ปกมีสัน ปกไม่มีสัน ขึ้นป้ายทุกใบ · ไม่มีใบไหนมีสัน ไม่ครอป กดยืนยันไม่ได้จนกว่าจะครอปเอง (BUGS ข้อ 785.1 787.1)
{
  await p.evaluate((c) => Object.assign(window.__rec, { cands: c, chosen: "cand:c1" }), REC.cands);
  await p.click("[data-setnav=adult]");
  await p.click("[data-setnav=adultCovers]");
  await p.waitForTimeout(600);
  const kinds = await p.evaluate(() =>
    [...document.querySelectorAll("[data-jcov-cand-kind]")].map((e) => e.textContent.trim()),
  );
  check("ทุกใบมีป้ายว่ามีสันไหม", kinds.filter((k) => k === "ปกมีสัน").length >= 2 && kinds.includes("ปกไม่มีสัน"), kinds);
  await p.evaluate(() => {
    Object.assign(window.__rec, {
      method: "noSpine",
      x: 0,
      w: 1,
      confident: false,
      confirmed: false,
      linked: false,
      spine: null,
    });
  });
  await p.click("[data-setnav=adult]");
  await p.click("[data-setnav=adultCovers]");
  await p.waitForSelector("[data-jcov-nocrop]", { timeout: 8000 }).catch(() => {});
  const bare = await p.evaluate(() => {
    const c = document.querySelector("[data-jcov]"),
      y = [...c.querySelectorAll("[data-jcov-acts] button")].find((x) => x.textContent.includes("ครอปรูปก่อนจับคู่")),
      png = [...c.querySelectorAll("[data-jcov-acts] button")].find((x) => x.textContent.includes("PNG"));
    return {
      fake: /ยืนยันและจับคู่/.test(c.innerText),
      png: png?.getAttribute("aria-disabled"),
      box: !!c.querySelector("[data-jcov-nocrop]"),
      off: y?.getAttribute("aria-disabled"),
      main: y?.classList.contains("jcov-need"),
      tip: y?.title,
    };
  });
  check(
    "ยังไม่มีปก สองปุ่มครอปเป็นสีเข้ม (BUGS ข้อ 803.2)",
    await p.evaluate(() =>
      ["ครอปละเอียด", "ครอป/แปลงรูป"].every((t) =>
        [...document.querySelectorAll("[data-jcov-acts] button")]
          .find((b) => b.textContent.trim() === t)
          ?.classList.contains("btn-main"),
      ),
    ),
  );
  check(
    "ปกไม่มีสัน ขึ้นช่องยังไม่ครอป ปุ่มยืนยันเปลี่ยนเป็นครอปรูปก่อนจับคู่ กดไม่ได้ สีต่างจากปุ่มเหลือง",
    bare.box && !bare.fake && bare.png === "true" && bare.off === "true" && bare.main && /ไม่มีสัน/.test(bare.tip ?? ""),
    bare,
  );
  // ดึงปกของเรื่องที่ไม่มีสัน ช่องปกตั้งมีสองปุ่มครอปเอง กดแล้วหน้าครอปซ้อนขึ้นบนสุด (BUGS ข้อ 790)
  await p.evaluate(() => {
    const AF = Object.getPrototypeOf(async function () {}).constructor;
    window.__fxOver.jav_cover_prepare = new AF("a", "return structuredClone(window.__rec);");
  });
  await p.click("[data-jcov-refetch]");
  await p.waitForSelector(".cfetch-row [data-jcov-nocrop] button", { timeout: 8000 }).catch(() => {});
  const by = await p.evaluate(() =>
    [...document.querySelectorAll(".cfetch-row [data-jcov-nocrop] button")].map((x) => [
      x.textContent.trim(),
      !!x.querySelector("svg"),
    ]),
  );
  check(
    "ช่องไม่มีสันในหน้าต่างดึงปก มีปุ่มครอปละเอียดกับครอป/แปลงรูป มีไอคอน",
    JSON.stringify(by) ===
      JSON.stringify([
        ["ครอปละเอียด", true],
        ["ครอป/แปลงรูป", true],
      ]),
    by,
  );
  await p.locator(".cfetch-row [data-jcov-nocrop] button", { hasText: "ครอปละเอียด" }).click();
  await p.waitForTimeout(500);
  check("กดครอปละเอียดแล้วหน้าครอปซ้อนขึ้นมา Esc ปิดแค่หน้าครอป", (await p.locator(".dlg").count()) === 2);
  await p.keyboard.press("Escape");
  await p.waitForTimeout(300);
  await p.evaluate(() => document.querySelector("[data-cfetch-close]")?.click());
}
await b.close();
if (vite) vite.kill();
const bad = results.filter((x) => !x).length;
console.log(`\nผ่าน ${results.length - bad} ตก ${bad}`);
process.exit(bad ? 1 : 0);
