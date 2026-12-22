// part-2 · ส่วนหนึ่งของ check-actress-alias.mjs บรรทัด 261 ถึง 553 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// มี หน้านักแสดงที่ชอบ
// ไฟล์หลักนำเข้าส่วนต่าง ๆ ตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { check, p } from "./part-1.mjs";

// ---------------------------------------------------------------- หน้านักแสดงที่ชอบ
await p.evaluate(() => {
  const b = [...document.querySelectorAll("[data-navbar] button")].find(
    (x) => x.querySelector(".navtxt")?.textContent.trim() === "นักแสดง",
  );
  if (!b) throw new Error("ไม่เจอเมนูนักแสดงที่ชอบ");
  b.click();
});
await p.waitForSelector("[data-jav-actresses]", { timeout: 8000 }).catch(() => {});
const cards = await p.evaluate(() =>
  [...document.querySelectorAll("[data-jav-actresses-fav] .javact-card")].map((c) => ({
    name: c.querySelector(".javact-name")?.textContent,
    info: c.querySelector(".javact-info .small")?.textContent,
  })),
);
check(
  "หน้านักแสดงที่ชอบ กดหัวใจไว้สองชื่อของคนเดียวกัน เหลือการ์ดเดียวชื่อ Kurimiya Futaba",
  cards.length === 1 && cards[0].name === "Kurimiya Futaba",
  cards,
);
const counts = await p.evaluate(() => ({
  head: document.querySelector("[data-shelfttl]")?.textContent ?? "",
  badge:
    [...document.querySelectorAll("[data-navbar] button")].find(
      (x) => x.querySelector(".navtxt")?.textContent.trim() === "นักแสดง",
    )?.textContent ?? "",
}));
check(
  "หัวหน้า นักแสดง (ที่ชอบ 1) กับป้ายตัวเลขเมนูซ้ายนับคนเดียว ไม่ใช่สองชื่อ (หัวหน้าเปลี่ยนตามข้อ 584.51)",
  counts.head.includes("นักแสดง (ที่ชอบ 1)") && /\D1$/.test(counts.badge.trim()),
  counts,
);
check(
  "การ์ดนับหนังทั้งสองชื่อ 2 เรื่อง สองค่าย",
  cards.length === 1 &&
    (cards[0].info ?? "").startsWith("2 เรื่อง") &&
    cards[0].info.includes("Natural High") &&
    cards[0].info.includes("Old Studio"),
  cards,
);
// นักแสดงอื่นในคลังที่ยังไม่กดหัวใจ ขึ้นกลุ่มของตัวเองพร้อมหัวใจเปล่า (BUGS ข้อ 583.6)
const others = await p.evaluate(() =>
  [...document.querySelectorAll("[data-jav-actresses-others] .javact-card")].map((c) => ({
    name: c.querySelector(".javact-name")?.textContent,
    heart: c.querySelector("[data-jav-act-heart]")?.getAttribute("data-jav-act-heart"),
  })),
);
check(
  "นักแสดงอื่นในคลังขึ้นกลุ่มแยก ไม่ซ้ำกับที่ชอบ หัวใจเปล่า",
  others.length >= 1 && others.every((o) => o.heart === "off" && o.name !== "Kurimiya Futaba"),
  others,
);

// ค้นด้วยชื่อเก่าก็เจอการ์ด
const search = async (q) => {
  await p.fill("input[aria-label='ค้นหานักแสดง']", q);
  await p.waitForTimeout(250);
  return p.evaluate(() => document.querySelectorAll("[data-jav-actresses-fav] .javact-card").length);
};
const byOld = await search("shitara");
check("ค้นด้วยชื่ออื่นที่เว็บบอก (shitara) ก็เจอการ์ด", byOld === 1, byOld);
// ค้นแบบมองเสียง (BUGS ข้อ 522) ตัวสะกดคุนเร สลับนามสกุลกับชื่อ และพิมพ์ผิดนิดหน่อยก็เจอ
const byKun = await search("Kurimiya Hutaba");
check("ค้นด้วยตัวสะกดคุนเร (Kurimiya Hutaba) เจอการ์ด Kurimiya Futaba", byKun === 1, byKun);
const bySwap = await search("Futaba Kurimiya");
check("ค้นสลับชื่อกับนามสกุล (Futaba Kurimiya) เจอการ์ด", bySwap === 1, bySwap);
const byTypo = await search("Kurimyia");
check("ค้นพิมพ์ผิดนิดหน่อย (Kurimyia) เจอการ์ด", byTypo === 1, byTypo);
const byNone = await search("Tanaka");
check("ค้นชื่อที่ไม่มี (Tanaka) ไม่เจอการ์ด", byNone === 0, byNone);
await search("");

// ตัวยุบเสียงกับชุดตัวอย่างกลาง src/lib/phoneticCases.json ชุดเดียวกับเทส Rust (BUGS ข้อ 522)
const ph = await p.evaluate(async () => {
  const m = await import("/src/lib/phonetic.ts");
  const cases = await (await fetch("/src/lib/phoneticCases.json")).json();
  const bad = [];
  for (const [a, b, same] of cases.strict)
    if ((m.soundKey(a) === m.soundKey(b)) !== same)
      bad.push(`strict ${a} ${b} ได้ ${m.soundKey(a)} กับ ${m.soundKey(b)}`);
  for (const [a, b, same] of cases.search)
    if ((m.soundKey(a, true) === m.soundKey(b, true)) !== same)
      bad.push(`search ${a} ${b} ได้ ${m.soundKey(a, true)} กับ ${m.soundKey(b, true)}`);
  for (const [q, n, ok] of cases.swap)
    if ((m.soundMatch(q, n) === 2) !== ok) bad.push(`swap ${q} ${n} ได้ ${m.soundMatch(q, n)}`);
  for (const [q, n, ok] of cases.fuzzy)
    if ((ok ? m.soundMatch(q, n) === 1 : m.soundMatch(q, n) === 0) === false)
      bad.push(`fuzzy ${q} ${n} ได้ ${m.soundMatch(q, n)}`);
  const strictKeepsDouble = m.soundKey("Hattori") !== m.soundKey("Hatori");
  return {
    n: cases.strict.length + cases.search.length + cases.swap.length + cases.fuzzy.length,
    bad,
    strictKeepsDouble,
  };
});
check(`ตัวยุบเสียงผ่านชุดตัวอย่างกลางครบ ${ph.n} คู่`, ph.bad.length === 0, ph.bad);
check("โหมดเข้ม (ตัวรวมคนเดียวกัน) ไม่ยุบพยัญชนะซ้ำ Hattori กับ Hatori ไม่เท่ากัน", ph.strictKeepsDouble, ph);

if (process.env.SHOTS)
  await p.screenshot({
    path: `${process.env.SHOTS}/395-การ์ดเดียวสองชื่อ.png`,
    clip: { x: 0, y: 0, width: 760, height: 560 },
  });

// แผงข้อมูลนักแสดง
await p.evaluate(() => document.querySelector("[data-jav-actresses-fav] .javact-card")?.click());
await p.waitForSelector("[data-jav-actress-detail]", { timeout: 5000 }).catch(() => {});
const det = await p.evaluate(() => {
  const d = document.querySelector("[data-jav-actress-detail]");
  return {
    rows: [...(d?.querySelectorAll(".javact-mcode") ?? [])].map((e) => e.textContent),
    chips: [...(d?.querySelectorAll(".javact-alias-chip") ?? [])].map((e) => ({
      t: e.firstChild?.textContent,
      manual: e.hasAttribute("data-alias-manual"),
      src: e.querySelector(".javact-alias-src")?.textContent ?? null,
    })),
    head: d?.querySelector(".javact-alias-h")?.textContent,
    gridCodes: [...document.querySelectorAll(".shelfwrap .book, .shelfwrap [data-movie-id]")].length,
    crops: document.querySelectorAll(".dialog, [role=dialog]").length,
  };
});
check(
  "แผงขวาลิสต์หนังสองชื่อ NHDTC-272 กับ OLD-001 ไม่มี NEW-002",
  JSON.stringify([...det.rows].sort()) === JSON.stringify(["NHDTC-272", "OLD-001"]),
  det.rows,
);
check(
  "แผงขวาหัวข้อชื่ออื่น (2) ชิปสองชื่อติดป้าย จากเว็บ",
  det.head?.includes("(2)") && det.chips.length === 2 && det.chips.every((c) => !c.manual && c.src === "จากเว็บ"),
  det,
);
check("หน้าต่างครอปรูปไม่เปิดซ้อนเอง (เดิมวางซ้ำทุกการ์ด)", det.crops === 0, det.crops);

if (process.env.SHOTS) {
  const d = await p.$("[data-jav-actress-detail]");
  await d?.screenshot({ path: `${process.env.SHOTS}/395-แผงนักแสดงชื่ออื่น.png` });
}

// ผูกชื่อด้วยมือ Hanasaki Rin
await p.fill("[data-jav-alias] input", "Hanasaki Rin");
await p.evaluate(() =>
  [...document.querySelectorAll("[data-jav-alias] button")].find((b) => b.textContent.trim() === "เพิ่มชื่ออื่น")?.click(),
);
await p.waitForTimeout(500);
const after = await p.evaluate(() => {
  const d = document.querySelector("[data-jav-actress-detail]");
  return {
    patch: window.__setCalls.at(-1),
    rows: [...(d?.querySelectorAll(".javact-mcode") ?? [])].map((e) => e.textContent).sort(),
    chips: [...(d?.querySelectorAll(".javact-alias-chip") ?? [])].map((e) => ({
      t: e.firstChild?.textContent,
      manual: e.hasAttribute("data-alias-manual"),
      x: !!e.querySelector(".javact-alias-x"),
    })),
    input: d?.querySelector("[data-jav-alias] input")?.value,
  };
});
check(
  "กดเพิ่มชื่ออื่น บันทึกค่าตั้ง javActressAliases ชื่อหลัก Kurimiya Futaba",
  JSON.stringify(after.patch) === JSON.stringify({ javActressAliases: { "Kurimiya Futaba": ["Hanasaki Rin"] } }),
  after.patch,
);
check(
  "ผูกแล้วแผงขวาได้หนังสามเรื่อง ช่องพิมพ์ว่าง",
  JSON.stringify(after.rows) === JSON.stringify(["NEW-002", "NHDTC-272", "OLD-001"]) && after.input === "",
  after,
);
check(
  "ชื่อที่ตั้งเองมีปุ่มกากบาท ชื่อจากเว็บไม่มี",
  after.chips.some((c) => c.t === "Hanasaki Rin" && c.manual && c.x) &&
    after.chips.filter((c) => !c.manual).every((c) => !c.x),
  after.chips,
);

// เอาออก
await p.evaluate(() => document.querySelector("[data-jav-alias] [data-alias-manual] .javact-alias-x")?.click());
await p.waitForTimeout(500);
const removed = await p.evaluate(() => ({
  patch: window.__setCalls.at(-1),
  rows: [...document.querySelectorAll("[data-jav-actress-detail] .javact-mcode")].map((e) => e.textContent).sort(),
}));
check(
  "กดกากบาท เอาชื่อที่ตั้งเองออก ค่าตั้งว่าง หนังกลับเหลือสองเรื่อง",
  JSON.stringify(removed.patch) === JSON.stringify({ javActressAliases: {} }) && removed.rows.length === 2,
  removed,
);

// ปุ่มเพิ่มตอนช่องว่าง จางและบอกเหตุผล
const empty = await p.evaluate(() => {
  const bt = [...document.querySelectorAll("[data-jav-alias] button")].find((b) => b.textContent.trim() === "เพิ่มชื่ออื่น");
  return { dis: bt?.getAttribute("aria-disabled"), title: bt?.title, cls: bt?.className };
});
check(
  "ช่องว่าง ปุ่มเพิ่มชื่ออื่นจางพร้อมบอกเหตุผล (ข้อ 584.69 จางแทนสีเหลือง)",
  empty.dis === "true" && empty.title === "พิมพ์ชื่ออื่นก่อน" && empty.cls.includes("javact-alias-off"),
  empty,
);

// แถวช่องพิมพ์กับปุ่มสูงเท่ากัน ไม่ล้นแผง
const geo = await p.evaluate(() => {
  const d = document.querySelector("[data-jav-actress-detail]").getBoundingClientRect();
  // วัดกรอบที่ตาเห็น ช่องพิมพ์เป็น ThaiInput ช่องพิมพ์จริงอยู่ข้างในกรอบ (BUGS ข้อ 495.1)
  const i = (
      document.querySelector("[data-jav-alias] .javact-alias-add .inp") ??
      document.querySelector("[data-jav-alias] input")
    ).getBoundingClientRect(),
    bt = [...document.querySelectorAll("[data-jav-alias] button")]
      .find((b) => b.textContent.trim() === "เพิ่มชื่ออื่น")
      .getBoundingClientRect();
  return {
    ih: Math.round(i.height),
    bh: Math.round(bt.height),
    right: Math.round(bt.right),
    dright: Math.round(d.right),
    top: Math.round(i.top - bt.top),
  };
});
check(
  "ช่องพิมพ์กับปุ่มสูงเท่ากันแถวเดียวกัน ไม่ล้นขอบแผงขวา",
  geo.ih === geo.bh && Math.abs(geo.top) <= 1 && geo.right <= geo.dright,
  geo,
);

// ปุ่มทุกปุ่มในแผงข้อมูลนักแสดงมีไอคอน (BUGS ข้อ 584.48 พี่กัน "อันไหนควรมี icon ควรใส่")
const noIcon = await p.evaluate(() =>
  [...document.querySelectorAll("[data-jav-actress-detail] button")]
    // ป้ายค่ายกดกรองได้ เป็นป้ายไม่ใช่ปุ่ม (BUGS ข้อ 922)
    .filter((b) => b.offsetParent && !b.matches(".javchip") && !b.querySelector("svg"))
    .map((b) => b.textContent.trim() || b.getAttribute("aria-label")),
);
check("584.48 ปุ่มทุกปุ่มในแผงข้อมูลนักแสดงมีไอคอน", noIcon.length === 0, noIcon);

// แผงรายละเอียดหนัง ชิปนักแสดงต่อชื่อเก่าในวงเล็บ กดซ้ำเลิกกรอง ปุ่มล้างตัวกรอง (BUGS ข้อ 584.36 584.37 584.46)
await p.evaluate(() => {
  const x = [...document.querySelectorAll("[data-navbar] button")].find(
    (y) => y.querySelector(".navtxt")?.textContent.trim() === "คลังหนังผู้ใหญ่",
  );
  x?.click();
});
await p.waitForTimeout(800);
await p.evaluate(() =>
  [...document.querySelectorAll(".book")].find((b) => b.textContent.includes("NHDTC-272"))?.click(),
);
await p.waitForTimeout(800);
const chips = await p.evaluate(() =>
  [...document.querySelectorAll("[data-jav-chip-act]")].map((b) => ({
    t: b.textContent,
    al: b.querySelector("[data-jav-chip-alias]")?.textContent ?? "",
    title: b.title,
  })),
);
const kf = chips.find((c) => c.t.startsWith("Kurimiya Futaba"));
check(
  "584.46 ชิป Kurimiya Futaba ต่อชื่อเก่าในวงเล็บ ชี้แล้วเห็นชื่ออื่นทุกชื่อ",
  kf?.al === "(Mochino Yogi +1)" && kf.title.includes("ชื่ออื่น Mochino Yogi, Shitara Yuuhi"),
  chips,
);
check("584.46 นักแสดงที่ไม่มีชื่ออื่นไม่มีวงเล็บ", chips.find((c) => c.t.startsWith("Mizuki Mei"))?.al === "", chips);
const tog = await p.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  const q = () =>
    [...document.querySelectorAll("[data-jav-chip-act]")].find((b) => b.textContent.startsWith("Mizuki Mei"));
  const clr = () => document.querySelector("[data-jav-clear-filter]");
  const out = { c0: clr()?.getAttribute("aria-disabled") };
  q().click();
  await w(400);
  out.p1 = q()?.getAttribute("aria-pressed");
  out.c1 = clr()?.getAttribute("aria-disabled");
  q().click();
  await w(400);
  out.p2 = q()?.getAttribute("aria-pressed");
  q().click();
  await w(400);
  clr().click();
  await w(400);
  out.p3 = q()?.getAttribute("aria-pressed");
  out.c3 = clr()?.getAttribute("aria-disabled");
  return out;
});
check("584.36 กดชิปนักแสดงกรอง กดซ้ำเลิกกรอง", tog.p1 === "true" && tog.p2 === "false", tog);
check(
  "584.37 ปุ่มล้างตัวกรองจางตอนไม่ได้กรอง กดได้ตอนกรอง กดแล้วล้าง",
  tog.c0 === "true" && tog.c1 === null && tog.p3 === "false" && tog.c3 === "true",
  tog,
);

// หน้านักแสดง เลขบนปุ่มดึงรูปนับทุกคนที่ยังไม่มีรูป ปุ่มกลับสูงพอดีแถบบน ชี้ปกเล็กในแผงแล้วปกเต็มลอยขึ้น (BUGS ข้อ 584.79 584.84 584.83)
await p.evaluate(() => {
  const x = [...document.querySelectorAll("[data-navbar] button")].find(
    (y) => y.querySelector(".navtxt")?.textContent.trim() === "นักแสดง",
  );
  x?.click();
});
await p.waitForTimeout(800);

export {
  cards,
  counts,
  others,
  search,
  byOld,
  byKun,
  bySwap,
  byTypo,
  byNone,
  ph,
  det,
  after,
  removed,
  empty,
  geo,
  noIcon,
  chips,
  kf,
  tog,
};
