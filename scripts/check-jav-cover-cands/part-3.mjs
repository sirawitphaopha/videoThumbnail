// part-3 · ส่วนหนึ่งของ check-jav-cover-cands.mjs บรรทัด 656 ถึง 985 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// ไฟล์หลักนำเข้าส่วนต่าง ๆ ตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { REC, check, p } from "./part-1.mjs";
import { swOpen } from "./part-2.mjs";

const swGone = await p.evaluate(() => {
  const e = document.querySelector("[data-ivw-switch]");
  return e ? { o: getComputedStyle(e).opacity, pe: getComputedStyle(e).pointerEvents } : null;
});
check(
  "ปิดรูปใหญ่แล้วปุ่มสลับภาพหายภายใน 0.2 วินาที ตอนเปิดเห็นชัด",
  swOpen === "1" && (!swGone || (swGone.o === "0" && swGone.pe === "none")),
  { swOpen, swGone },
);
await p.waitForTimeout(300);

// จับคู่แล้วกดไม่ได้ จนกว่าจะเปลี่ยนปกหรือครอป · ปุ่มกรองเห็นเฉพาะที่รอจับคู่ (BUGS ข้อ 748 750 761)
const okBtn = () =>
  p.evaluate(() => {
    const b = document.querySelectorAll("[data-jcov] [data-jcov-acts] button")[2];
    return { t: b.textContent.trim(), off: b.getAttribute("aria-disabled") === "true", tip: b.title };
  });
const shown = async (id) => {
  await p.click(`[data-jcov-filter-id=${id}]`);
  await p.waitForTimeout(200);
  return p.evaluate(() => document.querySelectorAll("[data-jcov]").length);
};
check("ยังไม่จับคู่ กรอง รอจับคู่ เห็น 1 กรอง จับคู่แล้ว เห็น 0", (await shown("todo")) === 1 && (await shown("done")) === 0, null);
await shown("all");
await p.locator("[data-jcov] [data-jcov-acts] button").nth(2).click();
await p.waitForTimeout(400);
const b1 = await okBtn(),
  n1 = await p.evaluate(() => window.__updates.length);
check("จับคู่แล้วปุ่มกดไม่ได้ ขึ้น จับคู่แล้ว บอกเหตุผล", b1.off && b1.t === "จับคู่แล้ว" && b1.tip.includes("เปลี่ยนครอป"), b1);
await p.locator("[data-jcov] [data-jcov-acts] button").nth(2).click({ force: true });
await p.waitForTimeout(200);
check("กดซ้ำไม่ส่งคำสั่ง", (await p.evaluate(() => window.__updates.length)) === n1, n1);
check("จับคู่แล้ว กรอง รอจับคู่ เห็น 0 กรอง จับคู่แล้ว เห็น 1", (await shown("todo")) === 0 && (await shown("done")) === 1, null);
await shown("all");
await p.click('[data-jcov-cand="c1"] [data-jcov-cand-use]');
await p.waitForTimeout(400);
const b2 = await okBtn();
check("เปลี่ยนปกแล้วปุ่มยืนยันกดได้อีก", !b2.off && b2.t === "ยืนยันและจับคู่", b2);

// เรื่องเก่าที่ไม่มีรายการปกจากทุกเว็บ รูปเดียวกันไม่ขึ้นแถวเลือก ขนาดต่างกันยังเลือกได้ (BUGS ข้อ 749.1)
const types = async (digital) => {
  await p.evaluate(
    (d) =>
      Object.assign(window.__rec, {
        cands: [],
        chosen: "dvd",
        digital: d,
        dvd: "/src/assets/thanks/cover-4.png",
        between: { dhash: 0, ahash: 0, verdict: "same" },
      }),
    digital,
  );
  await p.click("[data-setnav=adult]");
  await p.waitForTimeout(200);
  await p.click("[data-setnav=adultCovers]");
  await p.waitForTimeout(700);
  return p.evaluate(() => [...document.querySelectorAll("[data-jcov-types] button")].map((x) => x.textContent.trim()));
};
const twin = await types("/src/assets/thanks/cover-4.png"),
  two = await types("/src/assets/thanks/cover-2.png");
check("เรื่องเก่า รูปเดียวกันขนาดเท่ากัน ไม่ขึ้นแถวเลือก", twin.length === 0, twin);
check("เรื่องเก่า ขนาดต่างกัน ยังเลือกได้สองแบบ", two.length === 3, two);

// ปุ่มดึงปกใหม่ บนหัวหน้ากับในการ์ด (BUGS ข้อ 759)
await p.evaluate(
  (c) => Object.assign(window.__rec, { cands: c, chosen: "cand:c3", linked: true, confirmed: true, between: null }),
  REC.cands,
);
await p.click("[data-setnav=adult]");
await p.waitForTimeout(200);
await p.click("[data-setnav=adultCovers]");
await p.waitForTimeout(700);
const ref = () =>
  p.evaluate(() => {
    const t = (q) => {
      const e = document.querySelector(q);
      return {
        t: e.querySelector(".tfix > span")?.textContent ?? e.textContent,
        off: e.getAttribute("aria-disabled") === "true",
        w: Math.round(e.getBoundingClientRect().width),
        r: Math.round(e.closest("[data-jcov]")?.getBoundingClientRect().right - e.getBoundingClientRect().right),
      };
    };
    return {
      หัว: document.querySelector("[data-jcov-refetch-all]") ? t("[data-jcov-refetch-all]") : null,
      การ์ด: t("[data-jcov-refetch]"),
      ยืนยัน: document.querySelectorAll("[data-jcov-acts] button")[2].getAttribute("aria-disabled"),
    };
  });
const r0 = await ref();
check("การ์ดมีปุ่ม ดึงปกใหม่ ชิดขวาบน", r0.การ์ด.t === "ดึงปกใหม่" && r0.การ์ด.r <= 12, r0);
// เปิดโหมดเลือกก่อน กดที่การ์ดเลือก แล้วค่อยดึง ปิดแล้วการ์ดกดได้ตามเดิม (BUGS ข้อ 783 783.1)
const bar = () =>
  p.evaluate(() => {
    const b = document.querySelector("[data-jcov-refetch-all]"),
      c = document.querySelector("[data-jcov]");
    return {
      t: b?.querySelector(".tfix > span").textContent,
      off: b?.getAttribute("aria-disabled") === "true",
      w: b && Math.round(b.getBoundingClientRect().width),
      over: !!c.querySelector("[data-jcov-pick]"),
      on: c.querySelector("[data-jcov-pick]")?.getAttribute("aria-pressed"),
      h: Math.round(c.getBoundingClientRect().height),
      upd: window.__updates.length,
    };
  });
const m0 = await bar();
await p.click("[data-jcov-pickmode=off]");
await p.waitForTimeout(150);
const m1 = await bar();
{
  const r = await p.locator("[data-jcov] [data-jcov-cand-use]").last().boundingBox();
  await p.mouse.click(r.x + 10, r.y + 10);
  await p.waitForTimeout(200);
}
const m2 = await bar();
check("ยังไม่เปิดโหมดเลือก ไม่มีปุ่มดึงรวมและการ์ดกดได้ปกติ", m0.t === undefined && !m0.over, m0);
check("เปิดแล้วยังไม่เลือก ปุ่มดึงกดไม่ได้ การ์ดสูงเท่าเดิม", m1.t === "ดึงปกใหม่" && m1.off && m1.over && m1.h === m0.h, [m0.h, m1]);
check(
  "กดตรงปุ่มในการ์ดก็แค่เลือกเรื่อง ปุ่มบอกจำนวนกับเวลา ไม่เปลี่ยนความกว้าง",
  m2.on === "true" && m2.upd === m1.upd && m2.t.startsWith("ดึงปกใหม่ (1) ใช้") && !m2.off && m2.w === m1.w,
  m2,
);
await p.click("[data-jcov-pickall]");
await p.waitForTimeout(120);
const m3 = await bar();
await p.click("[data-jcov-pickall]");
await p.waitForTimeout(120);
const m4 = await bar();
check("เลือกทั้งหมดที่แสดงสลับได้", m3.on === "false" && m4.on === "true", [m3.on, m4.on]);
await p.click("[data-jcov-pickmode=on]");
await p.waitForTimeout(150);
check("เลิกเลือกแล้วกลับเป็นปกติ", !(await bar()).over, null);
const top0 = await p.evaluate(() => document.querySelector("[data-jcov] .jcov-cand-list").getBoundingClientRect().top);
await p.evaluate(() => {
  window.__fetchMs = 1500;
});
await p.click("[data-jcov-refetch]");
await p.waitForTimeout(150);
await p.evaluate(() => {
  window.__fetchMs = undefined;
});
await p.evaluate(() => window.__emit("jav-fetch-step", { code: "ABC-001", source: "JavDB", n: 5, total: 20 }));
await p.waitForTimeout(80);
const r1 = await ref(),
  veil = await p.evaluate(() => ({
    t: document.querySelector("[data-jcov-veil]")?.textContent ?? "",
    top: document.querySelector("[data-jcov] .jcov-cand-list").getBoundingClientRect().top,
  }));
check(
  "กำลังดึง ปุ่มในการ์ดรอ ความกว้างปุ่มไม่เปลี่ยน",
  r1.การ์ด.t === "กำลังดึง…" && r1.ยืนยัน === "true" && r1.หัว.t === "กำลังดึง เรื่องที่ 1 จาก 1" && r1.การ์ด.w === r0.การ์ด.w,
  r1,
);
check(
  "บนการ์ดบอกเว็บ ลำดับเว็บ เวลา การ์ดไม่ขยับ (BUGS ข้อ 762)",
  veil.t.includes("กำลังถาม JavDB เว็บที่ 5 จาก 20") && /ผ่านไป \d+ วินาที/.test(veil.t) && veil.top === top0,
  veil,
);
// เว็บชื่อสั้นชื่อยาวสลับกัน รหัสกับแถบอยู่ที่เดิม (BUGS ข้อ 784)
const spot = async (source, n) => {
  await p.evaluate(
    ([source, n]) => window.__emit("jav-fetch-step", { code: "ABC-001", source, n, total: 8 }),
    [source, n],
  );
  await p.waitForTimeout(60);
  return p.evaluate(() =>
    ["b", ".cfetch-bar", ".cfetch-step"].map((q) => {
      const r = document.querySelector(".cfetch-row .cfetch-info " + q).getBoundingClientRect();
      return [Math.round(r.top), Math.round(r.height)];
    }),
  );
};
const sp1 = await spot("FC2", 1),
  sp2 = await spot("FANZA รูปใหญ่ DLgetchu", 7);
check("เปลี่ยนเว็บชื่อสั้นเป็นชื่อยาว รหัส แถบ ข้อความอยู่ที่เดิม", JSON.stringify(sp1) === JSON.stringify(sp2), [sp1, sp2]);
await p.evaluate(() => window.__emit("jav-fetch-step", { code: "ABC-001", source: "JavDB", n: 5, total: 20 }));
await p.waitForTimeout(60);
const win = await p.evaluate(() => ({
  t: document.querySelector(".cfetch")?.textContent ?? "",
  h: document.querySelector("[role=dialog]")?.getBoundingClientRect().height,
}));
check(
  "ดึงเรื่องเดียวเปิดหน้าต่างเดียวกับดึงรวมตั้งแต่เริ่ม บอกเว็บกับเวลา (BUGS ข้อ 762.3)",
  win.t.includes("กำลังดึงเรื่องที่ 1 จาก 1") && win.t.includes("กำลังถาม JavDBเว็บที่ 5 จาก 20"),
  win,
);
// ถามเว็บเป็นโครงว่าง ไม่มีปกเดิม · ได้รูปแล้วขึ้นการ์ดจริงกับกรอบกวาด · แถวสูงเท่าเดิมทุกขั้น (BUGS ข้อ 768)
const stage = () =>
  p.evaluate(() => {
    const r = document.querySelector(".cfetch-row");
    return {
      โครง: r.querySelectorAll(".cfetch-ghost").length,
      การ์ด: r.querySelectorAll("[data-jcov-cand]").length,
      กวาด: !!r.querySelector("[data-cfetch-scan]"),
      รูป: r.querySelectorAll("img").length,
      t: r.textContent,
      h: Math.round(r.getBoundingClientRect().height),
    };
  });
const sA = await stage();
await p.evaluate(() =>
  window.__emit("jav-cover-cands", {
    code: "ABC-001",
    cands: window.__rec.cands,
    chosen: "cand:c1",
    digital: null,
    dvd: null,
  }),
);
await p.waitForTimeout(80);
const sB = await stage();
check("ถามเว็บ ขึ้นโครงการ์ดว่างสามใบ ไม่มีปกเดิม", sA.โครง === 3 && sA.การ์ด === 0 && sA.รูป === 0, sA);
check(
  "ได้รูปแล้วขึ้นการ์ดจริงครบ กรอบกวาดบอกว่ากำลังครอปปก",
  sB.โครง === 0 && sB.การ์ด === 3 && sB.กวาด && sB.t.includes("กำลังครอปปก"),
  sB,
);
await p.waitForSelector("[data-cfetch-state=ok]", { timeout: 5000 }).catch(() => {});
await p.waitForTimeout(250);
const got = await p.evaluate(() => ({
  force: window.__fetched.at(-1)?.force,
  on: document.querySelector('[data-jcov-cand="big"]')?.classList.contains("on"),
  linked: window.__rec.linked,
  confirmed: window.__rec.confirmed,
  saved: window.__saved,
  pop: document.querySelector(".cfetch-row")?.textContent ?? "",
}));
check(
  "ดึงเสร็จใช้รูปใหญ่ จับคู่ใหม่ให้ ไม่บันทึกข้อมูลเรื่อง",
  got.force === true && got.on && got.linked && got.confirmed && got.saved === 0,
  got,
);
const sC = await stage();
check("สามขั้นแถวสูงเท่ากัน ไม่ขยับ", Math.max(sA.h, sB.h, sC.h) - Math.min(sA.h, sB.h, sC.h) <= 2, [sA.h, sB.h, sC.h]);
const tk = await p.evaluate(() => ({
  t: document.querySelector("[data-cfetch-took]")?.textContent,
  web: window.__web,
  all: document.querySelector(".cfetch-top")?.textContent,
}));
const cut = await p.evaluate(() => {
  const r = document.querySelector(".cfetch-row"),
    x = (e) => {
      const b = e.getBoundingClientRect();
      return [Math.round(b.left), Math.round(b.right)];
    };
  return {
    f: x(r.querySelector("[data-cfetch-cut=full]")),
    a: [...r.querySelectorAll(".jcov-arrow")].map(x),
    c: x(r.querySelector("[data-cfetch-cut=crop]")),
    info: Math.round(r.querySelector(".cfetch-info").getBoundingClientRect().width),
  };
});
check(
  "ต้นฉบับ ลูกศร แล้วสันกับปก เรียงไม่ทับกัน ช่องชื่อไม่เกิน 196 (BUGS ข้อ 779)",
  cut.a.length === 2 &&
    cut.a[0][1] <= cut.f[0] &&
    cut.f[1] <= cut.a[1][0] &&
    cut.a[1][1] <= cut.c[0] &&
    cut.info <= 196,
  cut,
);
check(
  "ดึงเสร็จเขียนเวลาที่ใช้ของเรื่อง กับเวลารวมของรอบ (BUGS ข้อ 778)",
  tk.web >= 350 && tk.t === `ใช้เวลา ${((tk.web + 1500) / 1000).toFixed(1)} วินาที` && /ใช้เวลา \d+:\d\d นาที/.test(tk.all),
  tk,
);
check(
  "ได้ปกแล้วขึ้นหน้าต่างให้ดู บอกขนาดก่อนหลัง",
  got.pop.includes("กว้าง 800 เป็น 2184 จุด") && got.pop.includes("จับคู่แล้ว"),
  got.pop,
);
// หน้าต่างผลขึ้นการ์ดปกครบทุกใบเท่าในการ์ดตรวจทาน กดใช้ใบอื่นแล้วการ์ดข้างหลังเปลี่ยนตาม (BUGS ข้อ 762.2)
const cards = await p.evaluate(() =>
  [...document.querySelectorAll(".cfetch-row [data-jcov-cand]")].map((x) => x.dataset.jcovCand),
);
check("หน้าต่างผลขึ้นการ์ดปกจากทุกเว็บครบทุกใบ", cards.length === 4 && cards.includes("big") && cards.includes("c2"), cards);
await p.click('.cfetch-row [data-jcov-cand="c3"] [data-jcov-cand-use]');
await p.waitForTimeout(300);
const swap = await p.evaluate(() => ({
  pop: document.querySelector('.cfetch-row [data-jcov-cand="c3"]')?.classList.contains("on"),
  back: document.querySelector('[data-jcov-review] [data-jcov-cand="c3"]')?.classList.contains("on"),
  state: document.querySelector(".cfetch-row [data-jcov-state]")?.textContent,
}));
check("กดใช้ใบอื่นในหน้าต่าง การ์ดข้างหลังเปลี่ยนตาม ขึ้นรอจับคู่", swap.pop && swap.back && swap.state === "รอจับคู่", swap);
await p.click("[data-cfetch-close]");
await p.waitForTimeout(300);

// ระบบไม่มั่นใจ ดึงแล้วไม่จับคู่ให้เอง ขึ้นรอจับคู่ (BUGS ข้อ 761)
await p.evaluate(
  (c) =>
    Object.assign(window.__rec, { cands: c, chosen: "cand:c3", linked: false, confirmed: false, confident: false }),
  REC.cands,
);
await p.click("[data-jcov-refetch]");
await p.waitForSelector("[data-cfetch-state=ok]", { timeout: 4000 }).catch(() => {});
const hold = await p.evaluate(() => ({
  linked: window.__rec.linked,
  pop: document.querySelector(".cfetch-row")?.textContent ?? "",
}));
check(
  "ไม่มั่นใจ ดึงแล้วไม่จับคู่ให้ ป้ายขึ้น รอจับคู่",
  hold.linked === false && hold.pop.includes("รอจับคู่") && hold.pop.includes("ไม่มั่นใจ"),
  hold,
);
await p.click("[data-cfetch-close]").catch(() => {});
await p.waitForTimeout(300);
await p.evaluate(() => Object.assign(window.__rec, { confident: true }));

// ปกดาวน์โหลดกับปกดีวีดีเป็นไฟล์เดียวกัน รายการเหลือปกเดียว เปิดรูปใหญ่ไม่มีปุ่มสลับ (BUGS ข้อ 749.2)
await p.evaluate((c) => Object.assign(window.__rec, { cands: [c], chosen: "dvd" }), REC.cands[0]);
await p.click("[data-setnav=adult]");
await p.waitForTimeout(200);
await p.click("[data-setnav=adultCovers]");
await p.waitForTimeout(700);
await p.click("[data-jcov] .jcov-frame");
await p.waitForTimeout(900);
const solo = await p.evaluate(() => ({
  เปิด: document.querySelectorAll(".ivw-btn").length > 0,
  ปุ่มสลับ: [...document.querySelectorAll("[data-ivw-switch] button")].map((x) => x.textContent),
}));
// ตัวดูรูปมีปกที่ครอปแล้วกับต้นฉบับเสมอ (BUGS ข้อ 773) ต้นฉบับใบเดียวกันต้องไม่ซ้ำ
check(
  "ปกเดียว เปิดรูปใหญ่มีปกที่ครอปกับต้นฉบับใบเดียว ไม่ซ้ำ",
  solo.เปิด && solo.ปุ่มสลับ.length === 2 && solo.ปุ่มสลับ[0] === "ปก" && solo.ปุ่มสลับ[1].startsWith("XCITY"),
  solo,
);
await p.keyboard.press("Escape");
await p.waitForTimeout(500);

export {
  swGone,
  okBtn,
  shown,
  b1,
  n1,
  b2,
  types,
  twin,
  two,
  ref,
  r0,
  bar,
  m0,
  m1,
  m2,
  m3,
  m4,
  top0,
  r1,
  veil,
  spot,
  sp1,
  sp2,
  win,
  stage,
  sA,
  sB,
  got,
  sC,
  tk,
  cut,
  cards,
  swap,
  hold,
  solo,
};
