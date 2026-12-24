// ฉากของตัวตรวจคู่มือ encode ครบทุกเล่ม ค้นเจอ กดจากกล่อง ⓘ แล้วตรงหัวข้อ กลับมาแล้วของเดิมอยู่ครบ (BUGS ข้อ 1133)
import { UI, WIN } from "../check-encode-adv/names.mjs";
import { missingIcons } from "../lib/icon-check.mjs";
import { FIELDS, GUIDE, PRESETS, landed, openGuide, openPage, whereIs } from "./kit.mjs";

const NEED = ".wk-shelf, .wk-sec h4, .wk-part > h5, .wk-facts dt, .wk-m, .wk-none",
  ICONS = { root: GUIDE, need: NEED },
  book = (id) => `${GUIDE} [data-wg="${id}"]`,
  names = (t) => t.eva((g) => [...document.querySelectorAll(`${g} [data-wk]`)].map((x) => x.dataset.wk), GUIDE),
  sorted = (list) => [...list].sort();

/** เลื่อนจนสุดหน้าทีละจอ เก็บจุดที่ขาดไอคอนกับคำที่ล้นช่องของทุกแถว */
async function sweep(t) {
  const lost = new Set(),
    wide = new Set();
  for (let at = 0, end = false; !end; at += 560) {
    end = await t.eva(
      ([g, at]) => {
        const s = document.querySelector(g);
        s.scrollTop = at;
        return s.scrollTop + s.clientHeight >= s.scrollHeight - 2;
      },
      [GUIDE, at],
    );
    await t.drawn();
    await t.drawn();
    for (const x of await t.eva(missingIcons, ICONS)) lost.add(x);
    const over = await t.eva(
      (g) =>
        [...document.querySelectorAll(`${g} .wk-i :is(b, dt, dd, span)`)]
          .filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== "inline")
          .map((e) => e.textContent.slice(0, 40)),
      GUIDE,
    );
    for (const x of over) wide.add(x);
  }
  return { lost: [...lost], wide: [...wide] };
}

async function whole(t) {
  const left = await t.eva(
      (g) =>
        [...document.querySelectorAll(`${g} [data-wg]`)].map((b) => ({
          id: b.dataset.wg,
          n: Number(b.querySelector("small")?.textContent),
        })),
      GUIDE,
    ),
    total = left.reduce((n, b) => n + b.n, 0);
  t.same(
    "ทุกตัวเข้ารหัสในไฟล์ข้อมูลมีเล่มของตัวเอง",
    sorted(left.map((b) => b.id).filter((id) => FIELDS[id])),
    sorted(Object.keys(FIELDS)),
  );
  t.same("เล่มแรกที่เห็นคือเรื่องควรรู้", left[0].id, "basics");
  t.check(
    "จำนวนหัวข้อรวมบนหัวหน้าตรงกับทุกเล่มรวมกัน",
    (await t.text(`${GUIDE} .wk > .small`)).includes(total.toLocaleString("en-US")),
    total,
  );
  t.check("บอกตรง ๆ ว่ายังไม่ได้เทียบภาพจริง", (await t.text("[data-wk-care]")).includes("ยังไม่ได้เทียบภาพจริง"));
  for (const { id, n } of left) {
    await t.one(book(id)).click();
    const got = await names(t);
    t.check(`${id} จำนวนข้างชื่อเล่มเท่าที่ขึ้นจริง`, got.length === n && n > 0, { n, got: got.length });
    if (FIELDS[id]) t.same(`${id} ทุกค่าขึ้นครั้งเดียวครบ`, sorted(got), sorted(FIELDS[id].map((f) => f.name)));
    t.same(`${id} ไอคอนครบ`, await t.eva(missingIcons, ICONS), []);
    t.same(
      `${id} เล่มที่เปิดอยู่มีเล่มเดียว`,
      await t.eva((g) => [...document.querySelectorAll(`${g} [data-wg].on`)].map((x) => x.dataset.wg), GUIDE),
      [id],
    );
  }
  await t.one(book("presets")).click();
  t.same("ชุดตั้งต้นขึ้นครบทุกชุด", (await names(t)).length, PRESETS.length);
  await t.shot("ชุดตั้งต้น");
}

/** ทุกแถวตั้งแต่ต้นจนจบของเล่มที่หน้าตาต่างกัน */
const long = (id) => async (t) => {
  await t.one(book(id)).click();
  await t.shot(`เล่ม-${id}${t.tone ? "-มืด" : ""}`);
  const { lost, wide } = await sweep(t);
  t.same(`${id} ไอคอนครบทุกแถวจนสุดเล่ม`, lost, []);
  t.same(`${id} ไม่มีคำล้นช่อง`, wide, []);
  t.check(
    `${id} หน้าไม่มีแถบเลื่อนแนวนอน`,
    await t.eva((g) => document.querySelector(g).scrollWidth <= document.querySelector(g).clientWidth, GUIDE),
  );
};

async function finding(t) {
  const box = t.one(`${GUIDE} .setnav input`),
    find = async (q) => {
      await box.fill(q);
      await t.drawn();
      await t.page.waitForTimeout(120);
      return t.eva(
        (g) =>
          [...document.querySelectorAll(`${g} [data-wsec]`)].flatMap((s) =>
            [...s.querySelectorAll("[data-wk]")].map((x) => `${s.dataset.wsec} ${x.dataset.wk}`),
          ),
        GUIDE,
      );
    },
    same = (s) => s.toLowerCase().replaceAll("_", "-"),
    want = (q) =>
      Object.entries(FIELDS).flatMap(([id, list]) =>
        list.filter((f) => same(f.name).includes(q)).map((f) => `${id} ${f.name}`),
      );
  const aq = await find("aq-mode"),
    all = want("aq-mode");
  t.check(
    "ค้นชื่อค่าเจอทุกตัวเข้ารหัสที่มี",
    all.length >= 3 && all.every((x) => aq.includes(x)),
    all.filter((x) => !aq.includes(x)),
  );
  const under = await find("RC_LOOKAHEAD");
  t.check(
    "ขีดล่างกับตัวใหญ่เจอเหมือนขีดกลาง",
    want("rc-lookahead").every((x) => under.includes(x)),
    under,
  );
  t.check("ค้นคำไทยเจอ", (await find("ไล่สี")).length > 0);
  await t.shot("ค้นคำไทย");
  t.same("คำที่ไม่มี ไม่ขึ้นหัวข้อ", await find("zzไม่มีคำนี้"), []);
  t.check("คำที่ไม่มี บอกว่าไม่พบ", (await t.text("[data-wk-none]")).includes("ไม่พบ"));
  t.same("คำที่ไม่มี ไอคอนครบ", await t.eva(missingIcons, ICONS), []);
  await t.shot("ค้นไม่เจอ");
  await t.one(book("x265")).click();
  t.same("กดเล่มแล้วเลิกค้น", await box.inputValue(), "");
  t.same(
    "กดเล่มแล้วเห็นแค่เล่มนั้น",
    await t.eva((g) => [...document.querySelectorAll(`${g} [data-wsec]`)].map((x) => x.dataset.wsec), GUIDE),
    ["x265"],
  );
}

/** กด ⓘ ของช่องนี้ แล้วกดปุ่มไปคู่มือ */
async function follow(t, tip) {
  await t.one(tip).click();
  await t.one("[data-tip-guide]").click();
  await t.page.waitForSelector(GUIDE, { state: "visible" });
  await t.page.waitForTimeout(900);
}
const back = (t) => t.one(".titlebar button:has-text('กลับไป encode')").click();

async function fromPage(t) {
  const tips = await t.eva(
    () =>
      [...document.querySelectorAll("[data-encodepage] [data-info]")].filter((b) => b.getClientRects().length).length,
  );
  t.check("หน้า encode มีกล่อง ⓘ ให้กด", tips >= 5, tips);
  const lost = [];
  for (let i = 0; i < tips; i++) {
    const b = t.page.locator("[data-encodepage] [data-info]:visible").nth(i);
    await b.click();
    // กล่องที่กำลังเลื่อนหน้าให้พอยังมองไม่เห็น นับจากที่มีอยู่จริง
    if (!(await t.page.locator("[data-tip-guide]").count())) lost.push(await b.getAttribute("data-info"));
    await t.page.keyboard.press("Escape");
  }
  t.same("ทุกกล่อง ⓘ ของหน้ามีปุ่มไปคู่มือ", lost, []);
  await t.one('[data-encodepage] [data-info="ทำพร้อมกันกี่เรื่อง"]').click();
  await t.shot("ปุ่มในกล่อง", ".infotip");
  t.same("ปุ่มไปคู่มือมีไอคอน", await t.eva(missingIcons, { root: ".infotip", need: ".tipmore" }), []);
  await t.page.keyboard.press("Escape");
  await follow(t, '[data-encodepage] [data-info="ทำพร้อมกันกี่เรื่อง"]');
  const w = await t.eva(whereIs, [GUIDE, "encode.jobs"]);
  t.check("กดแล้วคู่มือหยุดตรงหัวข้อเดียวกันและสว่างวาบ", landed(w) && w.book === "basics", w);
  t.same("กล่อง ⓘ ปิดไปแล้ว", await t.count(".infotip"), 0);
  await t.shot("มาจากหน้า-encode");
  await back(t);
  t.check(
    "กดกลับแล้วเป็นหน้า encode",
    await t.until(() => !!document.querySelector("[data-encodepage]")?.getClientRects().length),
  );
}

/** ค่ากลางเล่ม ท้ายเล่ม และต้นเล่ม ของตัวเข้ารหัสที่ชุดใช้อยู่ */
async function fromAdvanced(t) {
  await t.one(UI.open).click();
  await t.page.waitForSelector(`${WIN}[data-ready]`);
  await t.one(UI.full).click();
  const list = FIELDS.x265,
    pick = [list.find((f) => f.name === "aq-mode"), list.filter((f) => f.tab === "misc").at(-1), list[0]];
  for (const f of pick) {
    await t.one(UI.tab(f.tab)).click();
    const row = t.page.locator(UI.row(f.name));
    await row.evaluate((e) => e.scrollIntoView({ block: "center" }));
    await t.drawn();
    await t.page.waitForTimeout(150);
    await follow(t, `${UI.row(f.name)} [data-info]`);
    const w = await t.eva(whereIs, [GUIDE, f.name]);
    t.check(`ⓘ ของ ${f.name} ไปหยุดตรงหัวข้อนั้น`, landed(w) && w.book === "x265", w);
    if (f.name === "aq-mode") await t.shot("มาจาก-aq-mode");
    // หน้าต่างที่ซ่อนอยู่ต้องไม่ปิดตาม Esc ที่กดในคู่มือ
    await t.page.keyboard.press("Escape");
    await back(t);
    t.check(
      `กลับจาก ${f.name} แล้วหน้าต่างตั้งค่าละเอียดยังเปิดอยู่ที่แท็บเดิม`,
      (await t.count(UI.row(f.name))) === 1 && (await t.count(WIN)) === 1,
    );
  }
  await t.one(UI.tab("main")).click();
  const own = t.page.locator("[data-adv-own] [data-info]:visible").first();
  await own.click();
  await t.one("[data-tip-guide]").click();
  await t.page.waitForTimeout(700);
  const seen = await t.eva((g) => document.querySelector(`${g} [data-flash]`)?.dataset.wk ?? null, GUIDE);
  t.check("ช่องที่โปรแกรมเติมเองไปหัวข้อในเรื่องควรรู้", !!seen?.startsWith("encode."), seen);
}

/** หน้าอื่นไม่มีคู่มือ กล่อง ⓘ ต้องไม่มีปุ่มนี้ */
async function elsewhere(t) {
  await t.one('[data-nav="settings"]').click();
  await t.one("[data-info]").click();
  t.same("กล่อง ⓘ ของหน้าอื่นไม่มีปุ่มไปคู่มือ encode", await t.count("[data-tip-guide]"), 0);
}

const WIDE = [2560, 1440];
export const guideScenes = [
  { name: "ครบทุกเล่ม", open: openGuide, icons: ICONS, run: whole },
  { name: "ทุกแถว x265", open: openGuide, icons: ICONS, run: long("x265") },
  { name: "ทุกแถว เรื่องควรรู้", open: openGuide, icons: ICONS, run: long("basics") },
  { name: "ทุกแถว ตัวกรองภาพ", open: openGuide, icons: ICONS, run: long("filters") },
  { name: "ทุกแถว เครื่องเล่น", open: openGuide, icons: ICONS, run: long("devices") },
  { name: "ทุกแถว โปรแกรมการ์ดจอ", open: openGuide, icons: ICONS, run: long("cards") },
  { name: "จอ 2K", open: openGuide, size: WIDE, icons: ICONS, run: long("svt-av1") },
  { name: "โทนมืด", open: openGuide, tone: "night", icons: ICONS, run: long("basics") },
  { name: "ค้นหา", open: openGuide, icons: ICONS, run: finding },
  { name: "มาจากหน้า encode", open: openPage, run: fromPage },
  { name: "มาจากหน้าตั้งค่าละเอียด", open: openPage, run: fromAdvanced },
  { name: "หน้าอื่น", open: openPage, run: elsewhere },
];
