// ฟอนต์ชื่อโปรแกรม ตัวเลือกกับปุ่มใต้ชื่อ · แยกจาก check-name-page.mjs (BUGS ข้อ 1053) เนื้อโค้ดยกมาทั้งก้อน
/** ฟอนต์ที่ใช้อยู่บนเมนูซ้าย แถบชื่อ เลขรุ่น และการ์ดชื่อ */
export const famOf = (p) =>
  p.evaluate(() => ({
    nav: getComputedStyle(document.querySelector(".brand .navtxt")).fontFamily,
    ttl: getComputedStyle(document.querySelector(".titlebar .ttl-text")).fontFamily,
    ver: getComputedStyle(document.querySelector(".titlebar .ttl-ver")).fontFamily,
    word: getComputedStyle(document.querySelector(".nm-word")).fontFamily,
  }));

export async function nameFonts(p, check, w, h) {
  // ฟอนต์ชื่อโปรแกรม Fraunces ตั้งต้น สลับ Gloock กับ DM Serif Display ได้ในหัวข้อโทนสี (BUGS ข้อ 301)
  const fam = () => famOf(p);
  const f0 = await fam();
  check(
    `${w}x${h} ชื่อโปรแกรมใช้ Fraunces ตั้งต้น เลขรุ่นใช้ฟอนต์ปกติ`,
    [f0.nav, f0.ttl, f0.word].every((x) => x.includes("Fraunces")) && !f0.ver.includes("Fraunces"),
    JSON.stringify(f0),
  );
  const loaded = await p.evaluate(async () => {
    await document.fonts.load('600 20px "Fraunces Variable"', "Medikammer");
    await document.fonts.load("20px Gloock", "Medikammer");
    await document.fonts.load('20px "DM Serif Display"', "Medikammer");
    return ['"Fraunces Variable"', "Gloock", '"DM Serif Display"'].filter(
      (x) => !document.fonts.check("20px " + x, "Medikammer"),
    );
  });
  check(`${w}x${h} ฟอนต์ชื่อทั้งสามตัวโหลดจากในโปรแกรม`, loaded.length === 0, loaded.join(","));
  await p.evaluate(() => document.querySelector("[data-setnav=fonts]")?.click());
  await p.waitForSelector("[data-namefont-pick=gloock]", { state: "attached" });
  const picks = await p.evaluate(() =>
    [...document.querySelectorAll("[data-namefont-pick]")]
      .map((e) => e.getAttribute("data-namefont-pick") + (e.getAttribute("aria-checked") === "true" ? "*" : ""))
      .join(","),
  );
  check(`${w}x${h} ตัวเลือกฟอนต์ห้าแบบ Fraunces ถูกเลือกไว้`, picks === "fraunces*,gloock,dmserif,roboto,sarabun", picks);
  for (const [id, name] of [
    ["gloock", "Gloock"],
    ["dmserif", "DM Serif Display"],
    ["roboto", "Roboto"],
    ["sarabun", "Sarabun"],
  ]) {
    await p.evaluate((i) => document.querySelector(`[data-namefont-pick=${i}]`)?.click(), id);
    const fx = await fam();
    const saved = await p.evaluate(() => localStorage.getItem("ms.nameFont"));
    check(
      `${w}x${h} เลือก ${name} แล้วชื่อเปลี่ยนทันทีและจำไว้`,
      fx.nav.includes(name) && fx.ttl.includes(name) && saved === id,
      `${fx.nav} จำ ${saved}`,
    );
  }
  // ปุ่มละฟอนต์ใต้ชื่อ กว้างเท่ากัน ตัวอักษรอยู่กึ่งกลางปุ่ม คืนตั้งต้นได้ (BUGS ข้อ 862)
  await p.evaluate(() => document.querySelector("[data-setnav=name]")?.click());
  const fb = await p.evaluate(() => {
    const all = [...document.querySelectorAll("[data-name-fonts] .btn")],
      word = document.querySelector(".nm-word").getBoundingClientRect();
    const mid = [...document.querySelectorAll("[data-name-font] > span")].map((s) => {
      const a = s.getBoundingClientRect(),
        b = s.parentElement.getBoundingClientRect();
      return Math.abs(a.top - b.top - (b.bottom - a.bottom));
    });
    return {
      n: all.length,
      w: [...new Set(all.map((b) => b.offsetWidth))],
      under: all.every((b) => b.getBoundingClientRect().top >= word.bottom),
      cut: all.some((b) => b.scrollWidth > b.clientWidth),
      mid: Math.max(...mid),
    };
  });
  check(
    `${w}x${h} ปุ่มละฟอนต์อยู่ใต้ชื่อ หกปุ่มกว้างเท่ากัน ตัวอักษรกึ่งกลาง`,
    fb.n === 6 && fb.w.length === 1 && fb.under && !fb.cut && fb.mid <= 1,
    JSON.stringify(fb),
  );
  await p.evaluate(() => document.querySelector("[data-name-font=gloock]")?.click());
  const g1 = (await fam()).word;
  await p.evaluate(() => document.querySelector("[data-name-font-reset]")?.click());
  check(
    `${w}x${h} กดปุ่มใต้ชื่อแล้วฟอนต์เปลี่ยน กดคืนแล้วกลับเป็นตั้งต้น`,
    g1.includes("Gloock") && (await fam()).word.includes("Fraunces"),
    g1,
  );
  await p.evaluate(() => document.querySelector("[data-setnav=fonts]")?.click());
  if (w === 1280)
    await (await p.$("[data-namefont]"))?.screenshot({ path: "docs/report-2026-12-07/ฟอนต์ชื่อ-ตัวเลือก.png" });
  await p.evaluate(() => document.querySelector("[data-namefont-pick=fraunces]")?.click());
}
