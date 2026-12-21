// part-2 · ส่วนหนึ่งของ check-jav-cover-cands.mjs บรรทัด 328 ถึง 655 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// ไฟล์หลักนำเข้าส่วนต่าง ๆ ตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { check, level, p } from "./part-1.mjs";

check(
  "ขนาดภาพ ขนาดไฟล์ ปุ่ม อยู่ระดับเดียวกันทุกใบ",
  Object.values(level).every((v) => v.length === 3 && new Set(v).size === 1),
  level,
);
// รูปที่ครอปสูง 188 สองรูปกับลูกศรอยู่แถวเดียวกันแม้การ์ดแคบสุด (BUGS ข้อ 756)
const tall = await p.evaluate(() => {
  const c = document.querySelector("[data-jcov]"),
    old = c.style.width;
  c.style.width = "520px";
  const r = [...c.querySelectorAll(".jcov-result .jcov-frame")].map((e) => e.getBoundingClientRect());
  c.style.width = old;
  return r.map((x) => [Math.round(x.top), Math.round(x.height)]);
});
check(
  "รูปที่ครอปสูง 188 อยู่แถวเดียวกันในการ์ดกว้าง 520",
  tall.length === 2 && tall[0][0] === tall[1][0] && tall.every((x) => x[1] >= 180 && x[1] <= 192),
  tall,
);
// สันกล่องขึ้นคู่ปกตั้ง คำใต้รูปตรงกับรูปของตัวเอง ไม่มีสันบอกแค่ปก (BUGS ข้อ 761 764 764.1)
const cap = async (spine) => {
  await p.evaluate((v) => Object.assign(window.__rec, { spine: v, spineDone: true }), spine);
  await p.click("[data-setnav=adult]");
  await p.waitForTimeout(200);
  await p.click("[data-setnav=adultCovers]");
  await p.waitForTimeout(600);
  return p.evaluate(() => ({
    t: document.querySelector("[data-jcov-res=crop]").textContent,
    s: document.querySelectorAll("[data-jcov-spine]").length,
    caps: [...document.querySelectorAll("[data-jcov] .jcov-cap")].map((e) => {
      const i = e.querySelector(".jcov-tall").getBoundingClientRect(),
        t = document.createRange();
      t.selectNodeContents(e.querySelector(".jcov-res"));
      const r = t.getBoundingClientRect();
      return {
        t: e.querySelector(".jcov-res").textContent,
        off: Math.abs((i.left + i.right) / 2 - (r.left + r.right) / 2),
        l: r.left,
        r: r.right,
      };
    }),
    line: document.querySelectorAll(".jcov-spine").length,
  }));
};
const withSpine = await cap({ x: 0.479, w: 0.051, sure: true }),
  noSpine = await cap(null);
check(
  "มีสัน คำว่าสันอยู่กึ่งกลางใต้สัน ปกกับขนาดอยู่กึ่งกลางใต้ปก ไม่ทับกัน (BUGS ข้อ 764.1)",
  withSpine.s === 1 &&
    withSpine.line === 1 &&
    withSpine.caps.length === 2 &&
    withSpine.caps[0].t === "สัน" &&
    /^ปก \d+ × \d+$/.test(withSpine.caps[1].t) &&
    withSpine.caps.every((c) => c.off <= 1) &&
    withSpine.caps[1].l - withSpine.caps[0].r >= 2,
  withSpine,
);
check("ไม่มีสัน ใต้รูปเขียนแค่ ปก ตามด้วยขนาด", /^ปก \d+ × \d+$/.test(noSpine.t) && noSpine.s === 0, noSpine);
// กดสันดูเต็มจอ แท็บเรียง ปก สัน แล้วต้นฉบับทุกใบ เปิดมาที่ภาพที่กด (BUGS ข้อ 773)
await cap({ x: 0.479, w: 0.051, sure: true });
check(
  "ใต้ปกกางเขียนว่า ต้นฉบับ ตามด้วยขนาด (BUGS ข้อ 772)",
  /^ต้นฉบับ \d+ × \d+$/.test(await p.evaluate(() => document.querySelector("[data-jcov-res=full]").textContent)),
  null,
);
for (const [at, want] of [
  ["spine", "สัน"],
  ["crop", "ปก"],
]) {
  await p.click(`[data-jcov] [data-jcov-tall-open=${at}]`);
  await p.waitForTimeout(1100);
  const tabs = await p.evaluate(() => ({
    all: [...document.querySelectorAll("[data-ivw-switch] button")].map((b) => b.textContent.trim()),
    on: document.querySelector("[data-ivw-switch] .on")?.textContent.trim(),
  }));
  check(
    `กด${want}แล้วเปิดเต็มจอที่${want} มีแท็บ ปก สัน ต้นฉบับ`,
    tabs.on === want && tabs.all[0] === "ปก" && tabs.all[1] === "สัน" && tabs.all.length === 5,
    tabs,
  );
  await p.keyboard.press("Escape");
  await p.waitForTimeout(500);
}
// รูปจากที่เก็บของ FANZA ขึ้นชื่อ FANZA ก่อนเว็บที่ส่งลิงก์ · รายชื่อเว็บที่ถามครบ ที่ไม่ได้ปกบอกเหตุผล (BUGS ข้อ 771)
await p.evaluate(() => {
  const c = window.__rec.cands[2];
  window.__keep = { sites: c.sites, urls: c.urls };
  Object.assign(c, { sites: ["r18.dev + libredmm"], urls: ["https://pics.dmm.co.jp/digital/video/a/apl.jpg"] });
  window.__rec.asked = [
    { site: "JavBus", cover: false, err: "ไม่พบเรื่องนี้" },
    { site: "r18.dev", cover: true, err: "" },
    { site: "XCITY", cover: false, err: "" },
    { site: "JavLibrary", cover: false, err: "curl: (22) The requested URL returned error: 403" },
  ];
});
await cap(null);
const ask = await p.evaluate(() => ({
  name: document.querySelector('[data-jcov-cand="c3"] [data-jcov-cand-sites]').textContent,
  head: document.querySelector("[data-jcov-asked] > span").textContent,
  list: [...document.querySelectorAll("[data-jcov-asked] > span")]
    .slice(1)
    .map((e) => [e.textContent, e.className, e.title]),
}));
check(
  "ปกจากที่เก็บของ FANZA ขึ้นชื่อ FANZA ก่อน แล้วตามด้วยเว็บที่ส่งลิงก์",
  ask.name === "FANZA รูปเล็ก + r18.dev + libredmm",
  ask.name,
);
check(
  "รายชื่อเว็บที่ถามครบ แยกได้ปก ไม่มี กับเว็บที่ไม่ตอบ",
  ask.head === "ถาม 4 ที่ ได้ปก 1 ไม่ตอบ 1" &&
    JSON.stringify(ask.list) ===
      JSON.stringify([
        ["r18.dev", "ok", "ได้ปกจากที่นี่"],
        ["JavBus", "", "ไม่มีเรื่องนี้"],
        ["XCITY", "", "ไม่มีปกเรื่องนี้"],
        ["JavLibrary", "warn", "เว็บกันโปรแกรมไว้ ยังไม่รู้ว่ามีปกไหม"],
      ]),
  ask,
);
await p.evaluate(() => {
  Object.assign(window.__rec.cands[2], window.__keep);
  delete window.__rec.asked;
});
await cap(null);
// ปุ่มเทียบทั้งหมดชิดขวาเท่ารายการรูป ไม่ขยับตามความยาวข้อความ (BUGS ข้อ 766)
const cmpBtn = await p.evaluate(() => {
  const b = document.querySelector("[data-jcov-cands-compare]").getBoundingClientRect(),
    l = document.querySelector(".jcov-cand-list").getBoundingClientRect();
  return Math.round(l.right - b.right);
});
check("ปุ่มเทียบทั้งหมดชิดขวาตรงกับขอบรายการรูป", Math.abs(cmpBtn) <= 1, cmpBtn);
// ปุ่มดึงใหม่กับเทียบทั้งหมดกว้างเท่ากัน ขอบขวาตรงกัน (BUGS ข้อ 770)
const pair = await p.evaluate(() =>
  ["[data-jcov-refetch]", "[data-jcov-cands-compare]"].map((q) => {
    const r = document.querySelector(`[data-jcov] ${q}`).getBoundingClientRect();
    return [Math.round(r.width), Math.round(r.right)];
  }),
);
check("ปุ่มดึงใหม่กับเทียบทั้งหมดกว้างเท่ากัน ขอบขวาตรงกัน", pair[0][0] === pair[1][0] && pair[0][1] === pair[1][1], pair);
// รูปจากที่เก็บรูปใหญ่ของ FANZA ที่กว้างไม่ถึง 1000 ไม่ขึ้นชื่อว่ารูปใหญ่ (BUGS ข้อ 769)
const named = async (w, h) => {
  await p.evaluate(
    ([w, h]) => {
      const c = window.__rec.cands[2];
      window.__old ??= { sites: c.sites, w: c.w, h: c.h };
      Object.assign(c, { sites: ["FANZA รูปใหญ่"], w, h });
    },
    [w, h],
  );
  await p.click("[data-setnav=adult]");
  await p.waitForTimeout(200);
  await p.click("[data-setnav=adultCovers]");
  await p.waitForTimeout(600);
  return p.evaluate(() => document.querySelector('[data-jcov-cand="c3"] [data-jcov-cand-sites]').textContent);
};
const nameSmall = await named(800, 536),
  nameBig = await named(2184, 1468);
check(
  "กว้าง 800 ขึ้นว่า FANZA รูปเล็ก กว้าง 2184 ขึ้นว่า FANZA รูปใหญ่",
  nameSmall === "FANZA รูปเล็ก" && nameBig === "FANZA รูปใหญ่",
  [nameSmall, nameBig],
);
await p.evaluate(() => Object.assign(window.__rec.cands[2], window.__old));
await p.click("[data-setnav=adult]");
await p.waitForTimeout(200);
await p.click("[data-setnav=adultCovers]");
await p.waitForTimeout(600);
// ปุ่มหมายเหตุบอกความหมายเครื่องหมายหน้าชื่อเว็บ (BUGS ข้อ 780)
await p.click("[data-jcov-top] [data-jcov-legend] button");
await p.waitForTimeout(300);
const leg = await p.evaluate(() =>
  [...document.querySelectorAll(".infotip .tmark")].map((b) => [
    b.textContent.trim(),
    !!b.querySelector("svg"),
    getComputedStyle(b).color,
  ]),
);
check(
  "แถบบนมีปุ่มหมายเหตุ ครบสามเครื่องหมาย มีรูปจริงกับสีของตัวเอง (BUGS ข้อ 792)",
  leg.map((x) => x[0]).join() === "ได้ปก,ไม่มีปก,ไม่ตอบ" &&
    leg.every((x) => x[1]) &&
    new Set(leg.map((x) => x[2])).size === 3,
  leg,
);
await p.keyboard.press("Escape");
await p.waitForTimeout(200);
// หัวหน้า แท็บ ปุ่มกรอง ช่องค้นหา ตรึงบนสุดตอนเลื่อน ทึบเต็มความกว้าง (BUGS ข้อ 751)
await p.setViewportSize({ width: 1280, height: 420 });
await p.waitForTimeout(250);
const pin = await p.evaluate(async () => {
  const t = document.querySelector("[data-jcov-top]"),
    b = t.closest(".pagewrap");
  b.scrollTop = 250;
  await new Promise((r) => setTimeout(r, 200));
  const r = t.getBoundingClientRect(),
    o = b.getBoundingClientRect(),
    hit = document.elementFromPoint(r.left + 4, r.bottom - 4);
  const out = {
    เลื่อน: b.scrollTop,
    ห่างบน: Math.round(r.top - o.top),
    ทึบ: getComputedStyle(t).backgroundColor,
    อยู่หน้าสุด: t.contains(hit),
    ค้นหา: !!t.querySelector("input"),
    กรอง: !!t.querySelector("[data-jcov-filter]"),
  };
  b.scrollTop = 0;
  return out;
});
check(
  "เลื่อนลงแล้วหัวหน้าตรวจทานปกยังอยู่บนสุด ไม่มีปกทับ",
  pin.เลื่อน > 100 && pin.ห่างบน === 0 && pin.ทึบ === "rgb(255, 255, 255)" && pin.อยู่หน้าสุด && pin.ค้นหา && pin.กรอง,
  pin,
);
await p.setViewportSize({ width: 2544, height: 1300 });
await p.waitForTimeout(250);
// เส้นแบ่งคั่นรูปที่ครอปกับปกจากทุกเว็บ ไม่ชนขอบการ์ดสองข้าง (BUGS ข้อ 752 752.1)
const line = await p.evaluate(() => {
  const e = document.querySelector("[data-jcov] .jcov-result"),
    c = e.closest("[data-jcov]");
  const r = e.getBoundingClientRect(),
    o = c.getBoundingClientRect();
  return {
    หนา: getComputedStyle(e).borderBottomWidth,
    ซ้าย: Math.round(r.left - o.left),
    ขวา: Math.round(o.right - r.right),
  };
});
check(
  "มีเส้นแบ่งใต้รูปที่ครอป เว้นจากขอบการ์ดเท่ากันสองข้าง",
  parseFloat(line.หนา) > 0 && line.ซ้าย >= 10 && line.ซ้าย === line.ขวา,
  line,
);
// การ์ดตัวเลือกเท่ากันทุกใบ สามใบเต็มความกว้าง ปุ่มอยู่ล่างสุดระดับเดียวกัน (BUGS ข้อ 746.2)
const eq = await p.evaluate(() => {
  const l = document.querySelector(".jcov-cand-list").getBoundingClientRect(),
    c = [...document.querySelectorAll("[data-jcov] [data-jcov-cand]")].map((x) => {
      const r = x.getBoundingClientRect(),
        b = x.querySelector("[data-jcov-cand-use]").getBoundingClientRect();
      return { w: Math.round(r.width), h: Math.round(r.height), r: r.right, b: Math.round(b.bottom) };
    });
  return { c, gap: Math.round(l.right - c.at(-1).r) };
});
check(
  "การ์ดตัวเลือกสามใบกว้างสูงเท่ากัน เต็มแถว ปุ่มล่างสุดระดับเดียวกัน",
  eq.c.length === 3 && ["w", "h", "b"].every((k) => new Set(eq.c.map((x) => x[k])).size === 1) && eq.gap <= 1,
  eq,
);
await p.setViewportSize({ width: 1280, height: 800 });
const mainSrc = await p.evaluate(() => document.querySelector("[data-jcov] .jcov-frame img")?.getAttribute("src"));
check("ภาพใหญ่ของการ์ดเป็นไฟล์ของตัวเลือกที่ใช้อยู่", mainSrc === "/src/assets/thanks/cover-1.png", mainSrc);

await p.click('[data-jcov-cand="c3"] [data-jcov-cand-use]');
await p.waitForTimeout(400);
const after = await p.evaluate(() => ({
  upd: window.__updates.at(-1),
  on: document.querySelector('[data-jcov-cand="c3"]')?.classList.contains("on"),
  head: document.querySelector("[data-jcov-cands] .jcov-two-t")?.textContent,
  src: document.querySelector("[data-jcov] .jcov-frame img")?.getAttribute("src"),
}));
check(
  "กด ใช้ปกนี้ ส่ง chosen cand:c3 การ์ดเปลี่ยนเป็นตัวนั้น ภาพใหญ่เปลี่ยนตาม บอกว่าเลือกเองไว้แล้ว",
  after.upd?.chosen === "cand:c3" &&
    after.on &&
    after.src === "/src/assets/thanks/cover-3.png" &&
    after.head === "ปกจากทุกเว็บ 3 แบบ เลือกเองไว้แล้ว",
  after,
);

await p.click("[data-jcov-cands-compare]");
await p.waitForSelector("[data-icmp]", { timeout: 4000 }).catch(() => {});
const cmp = await p.evaluate(() => ({
  count: document.querySelector("[data-icmp] .icmp-side")?.getAttribute("data-icmp-count"),
  panes: document.querySelectorAll("[data-icmp] [data-icmp-pane]").length,
  all: document.querySelector('[data-icmp-mode="all"]')?.getAttribute("aria-pressed"),
  caps: [...document.querySelectorAll("[data-icmp] .icmp-cap b")].map((x) => x.textContent),
}));
check(
  "กด เทียบทั้งหมด เปิดหน้าต่างเทียบแบบทั้งหมด วางสามรูปข้างกัน",
  cmp.count === "3" && cmp.panes === 3 && cmp.all === "true",
  cmp,
);
check(
  "ป้ายแต่ละช่องบอกเว็บ ขนาดภาพ ขนาดไฟล์ นามสกุล",
  cmp.caps[1]?.startsWith("JavDB + JavBus") &&
    cmp.caps[1]?.includes("800 × 538") &&
    cmp.caps[1]?.includes("128 KB JPG"),
  cmp.caps,
);
const capFull = await p.evaluate(() =>
  [...document.querySelectorAll("[data-icmp] .icmp-cap")].map((x) => x.textContent),
);
check(
  "ป้ายในหน้าต่างเทียบไม่ต่อขนาดภาพซ้ำ",
  capFull.length === 3 && capFull.every((t) => (t.match(/×/g) ?? []).length === 1),
  capFull,
);
await p.click('[data-icmp-mode="side"]');
await p.waitForTimeout(200);
const side = await p.evaluate(() => document.querySelectorAll("[data-icmp] [data-icmp-pane]").length);
check("สลับเป็นวางข้างกัน เหลือสองรูปแบบเดิม", side === 2, side);
await p.keyboard.press("Escape");
await p.waitForTimeout(300);

// เก็บทุกเฟรมตั้งแต่กด ปุ่มสลับภาพต้องยังไม่ขึ้นตอนภาพยังไม่เต็มจอ (BUGS ข้อ 747.1)
const early = await p.evaluate(async () => {
  document.querySelector('[data-jcov-cand="c2"] .jcov-cand-img').click();
  const t0 = performance.now(),
    out = [];
  while (performance.now() - t0 < 350) {
    await new Promise((r) => requestAnimationFrame(r));
    const e = document.querySelector("[data-ivw-switch]");
    if (e) out.push(Number(getComputedStyle(e).opacity));
  }
  return { เฟรม: out.length, มากสุด: Math.max(0, ...out) };
});
check("เปิดรูปใหญ่ ปุ่มสลับภาพยังไม่ขึ้นใน 0.35 วินาทีแรก ภาพยังไม่เต็มจอ", early.เฟรม > 3 && early.มากสุด === 0, early);
await p.waitForTimeout(700);
const viewer = await p.evaluate(
  () =>
    [...document.querySelectorAll(".ivw-btn")].length > 0 &&
    document.body.textContent.includes("JavDB + JavBus  800 × 538"),
);
check("กดรูปตัวเลือกเปิดตัวดูรูปเต็ม ป้ายบอกเว็บกับขนาด", viewer, viewer);
// ปุ่มสลับภาพลอยเหนือตัวดูรูป หายพร้อมภาพ ไม่ค้างจนตัวดูรูปถูกถอดออก (BUGS ข้อ 747)
const swOpen = await p.evaluate(() => getComputedStyle(document.querySelector("[data-ivw-switch]")).opacity);
await p.keyboard.press("Escape");
await p.waitForTimeout(200);

export {
  tall,
  cap,
  withSpine,
  noSpine,
  ask,
  cmpBtn,
  pair,
  named,
  nameSmall,
  nameBig,
  leg,
  pin,
  line,
  eq,
  mainSrc,
  after,
  cmp,
  capFull,
  side,
  early,
  viewer,
  swOpen,
};
