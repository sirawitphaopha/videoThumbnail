// ฉากหน้าตาของหน้าเทียบเฟรม ไม่ล้น ไม่ทับ ไม่โดนตัด อ่านออก ไอคอนครบ ทุกแบบทุกสถานะ (แผน encode ชั้น 4.1 · BUGS ข้อ 1073.1)
// ข้อวัดใช้ชุดเดียวกับหน้า encode (check-encode/measure.mjs measure-fine.mjs)
import { measure } from "./layout.mjs";
import { C, linked, opener, pathOf, press, shown } from "./page-kit.mjs";

const FOUR = ["main", "x265", "small", "web"],
  AT = 500,
  TOP = "[data-cmp-top]";
/** ทุกแบบที่ดู กับจุดต่างเปิดอยู่ */
async function modes(t) {
  await linked(t);
  await shown(t);
  await t.until((css) => document.querySelectorAll(css).length === 14, C.frame());
  const tag = `${t.tone ? "มืด" : "สว่าง"} ${t.width}`;
  await measure(t, "แถบชื่อโปรแกรม", TOP);
  for (const [mode, name] of [
    ["one", "ทีละภาพ"],
    ["side", "วางข้างกัน"],
    ["wipe", "เส้นแบ่ง"],
  ]) {
    await press(t, C.mode(mode));
    if (mode === "wipe") await press(t, "[data-cmp-diff]");
    await measure(t, name);
    await t.shot(`หน้าตา ${tag} ${name}`);
  }
  await t.one("[data-cmp-sets]").click();
  await t.until(() => !!document.querySelector("[data-cmp-menu] [data-cmp-nosets]"));
  t.same("รายการชุดกางแล้วไม่มีอะไรทับ อยู่ในจอทั้งแผง", await t.eva(() => window.__measure.poke("[data-cmp-menu]")), []);
}

/** ปุ่มเปลี่ยนชื่อ เอาออก ตั้งเป็นต้นฉบับ ขึ้นตอนชี้การ์ด ต้องไม่บังชื่อไฟล์จนอ่านไม่ออก และกดถึง */
async function tools(t) {
  await linked(t);
  await shown(t);
  for (const n of [1, 2, 4]) {
    await t.one(C.card(n)).hover();
    await t.drawn();
    const hit = await t.eva(
      ([css, n]) =>
        [...document.querySelectorAll(`${css} button`)]
          .filter((b) => b.checkVisibility({ visibilityProperty: true, opacityProperty: true }))
          .filter((b) => {
            const r = b.getBoundingClientRect(),
              top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
            return !b.contains(top);
          })
          .map((b) => `การ์ด ${n} ${b.ariaLabel ?? b.title}`),
      [C.card(n), n],
    );
    t.same(`ชี้การ์ด ${n} แล้วกดถึงทุกปุ่ม`, hit, []);
    // บังทั้งชิ้นหรือไม่บังเลย เหลือเศษไอคอนโผล่ข้างปุ่มดูเหมือนของเสีย · ชื่อไฟล์จางท้ายได้
    const scraps = await t.eva((css) => {
      const card = document.querySelector(css),
        tools = card.querySelector("[data-cmp-remove]").parentElement.getBoundingClientRect();
      return [...card.querySelectorAll("[data-cmp-pick] svg, [data-cmp-pick] span")]
        .filter((e) => !e.querySelector("svg, span") && !e.matches("[data-elip]") && e.getClientRects().length)
        .filter((e) => {
          const r = e.getBoundingClientRect(),
            deep = Math.min(r.bottom, tools.bottom) - Math.max(r.top, tools.top) > r.height / 2;
          return deep && r.left < tools.left - 1 && r.right > tools.left + 1;
        })
        .map((e) => e.textContent.trim() || "ไอคอน");
    }, C.card(n));
    t.same(`ชี้การ์ด ${n} แล้วไม่มีเศษป้ายโผล่ข้างปุ่ม`, scraps, []);
    if (n === 1) await t.shot("ชี้การ์ดต้นฉบับ", C.card(1));
  }
  await t.shot("ชี้การ์ด", C.card(4));
}

/** แถบเฟรมล่าง เลื่อนไปถึงเฟรมแรกกับเฟรมสุดท้าย กดถึง และปุ่มเอาออกกดถึงตอนชี้ */
async function strip(t) {
  await shown(t);
  await t.until((css) => document.querySelectorAll(css).length === 14, C.frame());
  for (const n of [14, 1, 9, 6]) {
    // เดินด้วยปุ่มถัดไปหรือกดตรง ๆ ก็ต้องเลื่อนมาให้เห็นเอง
    await t.eva((css) => document.querySelector(css).click(), C.frame(n));
    await shown(t);
    // จิ้มทั่วทั้งชิ้น ปุ่มเลื่อนที่ลอยอยู่ริมแถบทับแค่ครึ่งล่าง ดูจุดเดียวไม่เห็น
    const hidden = await t.eva((css) => {
      const e = document.querySelector(css),
        cell = e.parentElement,
        r = e.getBoundingClientRect();
      return Array.from({ length: 50 }, (_, i) => [
        r.left + (r.width * ((i % 10) + 0.5)) / 10,
        r.top + (r.height * (Math.floor(i / 10) + 0.5)) / 5,
      ]).filter(([x, y]) => !cell.contains(document.elementFromPoint(x, y))).length;
    }, C.frame(n));
    t.same(`เฟรมที่ ${n} ที่ดูอยู่ เลื่อนมาให้เห็นทั้งใบ ไม่มีอะไรทับ`, hidden, 0);
  }
  await t.one(C.frame(6)).hover();
  await t.drawn();
  const hit = await t.eva(() => {
    const b = document.querySelector('[data-cmp-drop="6"]'),
      r = b.getBoundingClientRect();
    return b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
  });
  t.check("ชี้ภาพเล็กแล้วกดปุ่มเอาออกถึง", hit);
}

/** การ์ดที่จับคู่ไม่ได้มีปุ่มเพิ่ม แถวแคบสุดตอนสี่ไฟล์ · ไฟล์หายกลางทางมีป้ายกลางภาพ */
async function trouble(t) {
  await linked(t);
  await shown(t);
  await press(t, C.pick(4));
  await measure(t, "การ์ดที่จับคู่ไม่ได้");
  await t.eva((path) => window.__cmp.gone.push(path), pathOf("x265"));
  await press(t, C.step(1));
  await t.one(C.pick(2)).click();
  await t.until(() => !!document.querySelector("[data-cmp-fault]"));
  await measure(t, "ไฟล์หาย");
  await press(t, C.mode("side"));
  await measure(t, "ไฟล์หาย วางข้างกัน");
  await t.shot(`มีปัญหา ${t.tone ? "มืด" : "สว่าง"}`);
}
async function single(t) {
  await shown(t);
  await measure(t, "ไฟล์เดียว");
}

async function states(t) {
  await t.until(() => !!document.querySelector("[data-cmp-empty]"));
  await measure(t, "หน้าว่าง");
  await t.shot(`หน้าว่าง ${t.tone ? "มืด" : "สว่าง"}`);
  const { on, why } = await t.able("[data-cmp-save]");
  t.check("ยังไม่มีไฟล์ บันทึกไม่ได้พร้อมเหตุผล", !on && /สองไฟล์/.test(why), why);
}

const BIG = [2560, 1440];
const looks = [
  { size: [1280, 800] },
  { size: [1280, 800], tone: "night" },
  { size: BIG },
  { size: BIG, tone: "night" },
];
export const lookScenes = [
  ...looks.map(({ size, tone }) => ({
    name: `หน้าตา ${size[0]}${tone ? " มืด" : ""}`,
    size,
    tone,
    open: opener(FOUR, { at: AT }),
    run: modes,
  })),
  ...[null, "night"].map((tone) => ({
    name: `มีปัญหา${tone ? " มืด" : ""}`,
    tone,
    open: opener(["main", "x265", "web", "stranger"], { at: AT }),
    run: trouble,
  })),
  { name: "หน้าตาไฟล์เดียว", open: opener(["main"], { at: AT }), run: single },
  { name: "แถบเฟรม", open: opener(["main", "x265"], { at: AT }), run: strip },
  { name: "ปุ่มบนการ์ด", open: opener(FOUR, { at: AT }), run: tools },
  ...[null, "night"].map((tone) => ({ name: `หน้าว่าง${tone ? " มืด" : ""}`, tone, open: opener([]), run: states })),
];
