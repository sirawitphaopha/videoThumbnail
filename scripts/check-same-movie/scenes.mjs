// ฉากของ check-same-movie.mjs แท็บหาหนังซ้ำในหน้าตรวจไฟล์ (BUGS ข้อ 1186)
import { openDup } from "./sim.mjs";

const Q = {
  pair: "[data-dup-pair]",
  start: "[data-dup-start]",
  stop: "[data-dup-stop]",
  count: "[data-dup-count]",
  not: "[data-dup-not]",
  hidden: "[data-dup-hidden]",
};
const pairs = (t, n) => t.until(([q, n]) => document.querySelectorAll(q).length === n, [Q.pair, n]);
const idsOf = (t) => t.eva((q) => [...document.querySelectorAll(q)].map((e) => e.dataset.dupPair), Q.pair);

async function finding(t) {
  t.check("ยังไม่ได้หา บอกว่ามีกี่เรื่อง", (await t.text(Q.count)).includes("ยังไม่ได้หา มี 14 เรื่อง"));
  t.same("ยังไม่ได้หา บอกว่าแท็บนี้ทำอะไร", await t.count("[data-dup-none]"), 1);
  const mid = await t.eva(() =>
    ["[data-dup-none]", "[data-dup-none] b", "[data-dup-none] p"].map((q) => {
      const r = document.querySelector(q).getBoundingClientRect();
      return r.left + r.width / 2;
    }),
  );
  t.check("คำอธิบายอยู่กลางทั้งหัวและข้อความ", Math.max(...mid) - Math.min(...mid) < 2, mid);
  await t.shot(`ยังไม่ได้หา-${t.width}`);
  await t.one(Q.start).click();
  t.same("เริ่มหาในคลังที่เลือก", await t.sent("dup_start"), { adult: false });
  t.check(
    "กำลังหา บอกจำนวนกับเวลาที่เหลือ",
    await t.until((q) => document.querySelector(q)?.innerText.includes("เหลือราว 15 นาที"), Q.count),
    await t.text(Q.count),
  );
  await t.eva(() => window.__dup.step({ done: 9, found: 1 }));
  t.check("เจอคู่แรกขึ้นทันทีระหว่างหา", await pairs(t, 1));
  t.same(
    "แถบคืบหน้าตรงกับจำนวน",
    await t.one("[data-dup-bar] i").evaluate((e) => Math.round(parseFloat(e.style.width))),
    64,
  );
  await t.shot(`กำลังหา-${t.width}`);
  await t.one(Q.stop).click();
  await t.sent("dup_stop");
  t.check("หยุดแล้วปุ่มกลับเป็นหาต่อ", await t.until((q) => document.querySelector(q)?.innerText.includes("หาต่อ"), Q.start));
  await t.eva(() => window.__dup.step({ done: 14, found: 2 }));
  await pairs(t, 2);
  t.same("ครบแล้วไม่มีปุ่มหา สถานะบอกว่าดูครบ", [await t.count(Q.start), (await t.text(Q.count)).trim()], [0, "ดูครบ 14 เรื่อง"]);
  await t.eva(() => window.__dup.step({ total: 15 }));
  t.check("มีหนังใหม่เข้ามา ปุ่มหาต่อกลับมา", await t.until((q) => !!document.querySelector(q), Q.start));
}

async function looking(t) {
  await pairs(t, 2);
  const order = await idsOf(t),
    ids = await t.eva(() => window.__dup.ids.slice(0, 4));
  t.same("คู่ที่ได้ที่คืนมากขึ้นก่อน", order, [`${ids[2]}|${ids[3]}`, `${ids[0]}|${ids[1]}`]);
  const first = `[data-dup-pair="${order[0]}"]`;
  t.check(
    "บอกว่าไฟล์ไหนละเอียดกว่า ใหญ่กว่าเท่าไหร่",
    (await t.text(`${first} [data-dup-side="${ids[2]}"]`)).match(/ละเอียดกว่า[\s\S]*ใหญ่กว่า 28.0 GB/),
    await t.text(first),
  );
  t.same("อีกไฟล์ไม่มีป้าย", await t.count(`${first} [data-dup-side="${ids[3]}"] em`), 0);
  t.check(
    "ภาพขึ้นทั้งสองฝั่ง",
    await t.until((q) => [...document.querySelectorAll(`${q} img`)].filter((i) => i.naturalWidth).length === 2, first),
  );
  const [left, right] = await t.eva(
    (q) => [...document.querySelectorAll(`${q} .dup-shot`)].map((e) => e.getBoundingClientRect().toJSON()),
    first,
  );
  t.check(
    "ภาพสองฝั่งสูงเท่ากัน อยู่แนวเดียวกัน",
    left.top === right.top && left.height === right.height && left.right < right.left,
    { left, right },
  );
  const lines = await t.eva(
    (q) =>
      [...document.querySelectorAll(`${q} .dup-side`)].map((e) =>
        [...e.querySelectorAll(".dup-facts li, [data-dup-open]")].map((x) => Math.round(x.getBoundingClientRect().top)),
      ),
    first,
  );
  t.same("ข้อมูลสองฝั่งอยู่บรรทัดเดียวกันทุกข้อ", lines[0], lines[1]);
  const frame = await t.eva((q) => {
    const e = document.querySelector(`${q} .dup-shot`).getBoundingClientRect();
    return +(e.width / e.height).toFixed(2);
  }, first);
  t.same("กรอบภาพ 16 ต่อ 9 ไม่มีแถบดำข้าง", frame, 1.78);
  const tabs = await t.eva(() =>
    [document.querySelector(".cktabs .seg"), document.querySelector('[data-dup-tab="dup"]')].map(
      (e) => e.getBoundingClientRect().right,
    ),
  );
  t.check("กรอบแท็บยาวเท่าปุ่ม", tabs[0] - tabs[1] < 4, tabs);
  t.same(
    "ไม่มีปุ่มลบ",
    await t.eva(
      () =>
        [...document.querySelectorAll("[data-dup] button")].filter((b) => /ลบ|ทิ้ง|ถังขยะ/.test(b.innerText + b.title))
          .length,
    ),
    0,
  );
  await t.shot(`คู่-${t.width}${t.tone ? "-มืด" : ""}`);
  await t.one(`${first} [data-dup-open="${ids[3]}"]`).click();
  const { path } = await t.sent("reveal_movie");
  t.same(
    "เปิดโฟลเดอร์ของไฟล์ที่กด",
    path,
    await t.eva(
      async (id) => (await window.__TAURI_INTERNALS__.invoke("get_library")).movies.find((m) => m.id === id).path,
      ids[3],
    ),
  );
  t.same(
    "แถบเลื่อนแนวนอนไม่ขึ้น",
    await t.eva(() => {
      const e = document.querySelector(".dup-list");
      return e.scrollWidth - e.clientWidth;
    }),
    0,
  );
}

async function notSame(t) {
  await pairs(t, 2);
  const [top] = await idsOf(t);
  await t.one(Q.not).click();
  const said = await t.sent("dup_not");
  t.same("จำคู่ที่กด", said, { a: top.split("|")[0], b: top.split("|")[1], apart: true });
  t.check("คู่นั้นหายจากรายการ", await pairs(t, 1));
  t.check("ปุ่มบอกว่าซ่อนไว้กี่คู่", (await t.text(Q.hidden)).includes("1"));
  await t.one(Q.hidden).click();
  t.same("ดูคู่ที่ซ่อนได้", await idsOf(t), [top]);
  await t.shot("คู่ที่ไม่ใช่เรื่องเดียวกัน");
  await t.one(Q.not).click();
  t.same("เลิกบอกได้", (await t.sent("dup_not", 2)).apart, false);
  await t.one(Q.hidden).click();
  t.check("กลับมาครบ", await pairs(t, 2));
}

async function compare(t) {
  await pairs(t, 2);
  const [top] = await idsOf(t);
  await t.one("[data-dup-compare]").click();
  const { paths } = await t.sent("cmp_open").catch(() => ({}));
  t.check("เทียบทีละเฟรมเปิดสองไฟล์ของคู่นั้น", paths?.length === 2, { paths, top });
}

async function troubles(t) {
  await t.until(() => !!document.querySelector("[data-dup-unread]"));
  t.check("บอกจำนวนเรื่องที่ดูภาพไม่ได้", (await t.text("[data-dup-unread] summary")).includes("1 เรื่อง"));
  await t.one("[data-dup-unread] summary").click();
  t.check("กางแล้วบอกเหตุของแต่ละเรื่อง", (await t.text("[data-dup-unread] li")).includes("ไฟล์เสีย"));
  t.check("ภาพถอดไม่ได้บอกในกรอบ ไม่ปล่อยว่าง", await t.until(() => document.querySelectorAll(".dup-noshot").length >= 2));
  await t.shot("ดูภาพไม่ได้");
}

/** ไดรฟ์หลุดตอนอ่าน ดูครบแล้วยังลองใหม่ได้ ไฟล์เสียจริงไม่มีปุ่ม */
async function lostDrive(t) {
  await pairs(t, 2);
  t.same("ปุ่มบอกว่าลองใหม่กี่เรื่อง", (await t.text(Q.start)).trim(), "ลองอ่านอีกครั้ง 1 เรื่อง");
  await t.shot("ลองอ่านอีกครั้ง");
  await t.one(Q.start).click();
  t.same("กดแล้วเริ่มใหม่", await t.sent("dup_start"), { adult: false });
  await t.eva(() =>
    window.__dup.step({ running: false, done: 14, failed: [{ id: "x", why: "ไฟล์เสีย", again: false }] }),
  );
  t.check("เหลือแต่ไฟล์เสีย ไม่มีปุ่ม", await t.until((q) => !document.querySelector(q), Q.start));
}

/** เปิดโปรแกรมใหม่ รู้ลายแล้วแต่ยังเทียบไม่ครบ ต้องไม่บอกว่าไม่เจอ */
async function comparing(t) {
  t.check(
    "บอกว่ากำลังเทียบ",
    await t.until((q) => document.querySelector(q)?.innerText.includes("กำลังเทียบ 14 เรื่อง"), Q.count),
  );
  const head = await t.text("[data-dup-none]");
  t.check("ยังไม่พูดว่าไม่เจอ", head.includes("กำลังเทียบ") && !head.includes("ยังไม่เจอ"), head);
  await t.shot("กำลังเทียบ");
  await t.eva(() => window.__dup.step({ comparing: false, found: 2 }));
  t.check("เทียบเสร็จคู่ขึ้นเอง", await pairs(t, 2));
}

async function waiting(t) {
  t.check(
    "คิวแปลงวิดีโอทำงานอยู่ บอกว่ารอ",
    await t.until((q) => document.querySelector(q)?.innerText.includes("รอคิวแปลงวิดีโอเสร็จก่อน"), Q.count),
  );
}

async function libraries(t) {
  t.same(
    "เปิดที่คลังทั่วไป",
    (await t.calls("dup_state")).every((c) => !c.args.adult),
    true,
  );
  await t.page.locator("[data-dup] .seg button").nth(1).click();
  t.check("สลับคลังแล้วคู่ของอีกคลังไม่ปน", await pairs(t, 0));
  const start = await t.able(Q.start);
  t.check("อีกคลังกำลังหาอยู่ เริ่มไม่ได้และบอกเหตุ", !start.on && start.why.includes("อีกคลัง"), start);
}

async function broken(t) {
  t.check("อ่านรายการไม่ได้ บอกเหตุผล", (await t.text("[data-dup-fail]")).includes("ดิสก์"));
  await t.shot("อ่านไม่ได้");
  await t.eva(() => (window.__scene.fails = {}));
  await t.one("[data-dup-retry]").click();
  t.check("ลองใหม่แล้วขึ้นรายการ", await pairs(t, 2));
}

async function otherTab(t) {
  await t.one('[data-dup-tab="files"]').click();
  t.check("กลับไปแท็บตรวจไฟล์ได้ ตารางยังอยู่", await t.until(() => !!document.querySelector("[data-ckstart]")));
  t.same("แท็บหนังซ้ำหลบไป", await t.count("[data-dup]"), 0);
  await t.shot("แท็บตรวจไฟล์");
}

const full = { done: 14, found: 2 };
const at = (name, run, start, more = {}) => ({
  name,
  open: openDup,
  run,
  icons: { root: "[data-dup]", need: "[data-dup-count], [data-dup-none], .dup-facts li", skip: "" },
  ...more,
  sim: { start, ...more.sim },
});
export const dupScenes = [
  at("หา", finding, {}, { icons: undefined }),
  at("ดูคู่ 1280", looking, full),
  at("ดูคู่ 2560", looking, full, { size: [2560, 1440] }),
  at("ดูคู่ 1024 มืด", looking, full, { size: [1024, 640], tone: "night" }),
  at("ไม่ใช่เรื่องเดียวกัน", notSame, full),
  at("เทียบทีละเฟรม", compare, full, { icons: undefined }),
  at("ดูภาพไม่ได้", troubles, { ...full, noShot: true, failed: [{ id: "x", why: "ไฟล์เสีย", again: false }] }),
  at("ไดรฟ์หลุด", lostDrive, {
    ...full,
    failed: [
      { id: "x", why: "ไฟล์เสีย", again: false },
      { id: "y", why: "อ่านไฟล์ไม่จบ ไดรฟ์อาจหลุดระหว่างอ่าน", again: true },
    ],
  }),
  at("กำลังเทียบ", comparing, { done: 14, comparing: true }, { icons: undefined }),
  at("รอคิวแปลง", waiting, { ...full, done: 5, running: true, waiting: true }),
  at("สองคลัง", libraries, { ...full, running: true }, { sim: { hasAdult: true }, icons: undefined }),
  at("อ่านรายการไม่ได้", broken, full, { sim: { fails: { dup_state: "ดิสก์อ่านไม่ได้" } } }),
  at("อีกแท็บ", otherTab, full, { icons: undefined }),
];
