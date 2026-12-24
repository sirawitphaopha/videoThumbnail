// ฉากเปลี่ยนเฟรมของหน้าเทียบเฟรม ทุกไฟล์ต้องเป็นเฟรมเดียวกันของต้นฉบับ อ่านจากเลขบนภาพ ไม่ใช่เลขที่หน้าจอเขียน (แผน encode ชั้น 4.1)
import { compare } from "./eye.mjs";
import { C, colorOf, drag, linked, onScreen, opener, pathOf, press, see, shown } from "./page-kit.mjs";

const FPS = 24,
  /** เวลาที่เปิดมา ไม่ซ้ำกับเฟรมที่โปรแกรมเลือก รายการจึงมีสิบสี่เฟรม */
  AT = 500,
  LISTED = 14,
  MATCHED = ["main", "x265", "web", "tv"];
/** เลขเฟรมบนภาพของทุกไฟล์ กดไล่ทีละไฟล์ */
async function burned(t, count) {
  const out = [];
  for (let n = 1; n <= count; n++) {
    await press(t, C.pick(n));
    out.push((await onScreen(t))[0]?.frame ?? null);
  }
  return out;
}
/** รอจนโปรแกรมเลือกเฟรมเสร็จ คืนเวลาของทุกเฟรมตามลำดับที่ควรเป็น คิดเองไม่ได้อ่านจากหน้าจอ */
async function listed(t) {
  await t.until(([css, n]) => document.querySelectorAll(css).length === n, [C.frame(), LISTED]);
  const picks = await t.eva(
    (base) => window.__cmp.commands.cmp_pick({ base, dark: 4, bright: 3, fast: 3, likes: window.__cmp.likes }),
    pathOf("main"),
  );
  return [...picks.map((p) => p.at), AT].sort((a, b) => a - b);
}
const place = (t) => t.text("[data-cmp-place]");
const picks = (t) => t.eva((css) => [...document.querySelectorAll(css)].map((e) => e.dataset.why), C.frame());

/** เปิดมา ถามถูกคำสั่ง เลือกเฟรมครบ แถบล่างบอกว่าเลือกเพราะอะไร */
async function opening(t) {
  await shown(t);
  t.same("เปิดสองไฟล์ที่ส่งมา ตามลำดับ", (await t.sent("cmp_open")).paths, ["main", "x265"].map(pathOf));
  const pick = await t.sent("cmp_pick");
  t.same("ขอมืดสี่ สว่างสาม เร็วสาม ของต้นฉบับ", [pick.base, pick.dark, pick.bright, pick.fast], [pathOf("main"), 4, 3, 3]);
  t.same(
    "ส่งหัวใจของเรื่องไปครบ",
    pick.likes.map((x) => Math.round(x * FPS)),
    [2400, 14688, 29052],
  );
  await listed(t);
  const why = await picks(t),
    count = (w) => why.filter((x) => x === w).length;
  t.same("ป้ายใต้ภาพเล็กครบทุกแบบ", ["dark", "bright", "fast", "like", "own"].map(count), [4, 3, 3, 3, 1]);
  t.same("เปิดมาที่เฟรมที่ส่งมา", (await onScreen(t))[0], { key: colorOf("main"), frame: AT * FPS, diff: null });
  t.check("บอกว่าอยู่เฟรมไหนจากกี่เฟรม", /เฟรม \d+ จาก 14/.test(await place(t)), await place(t));
}

/** กดเฟรมในแถบล่าง ทุกไฟล์เปลี่ยนตาม ซูมกับที่เลื่อนไว้ไม่หาย */
async function jumping(t) {
  await linked(t);
  await shown(t);
  const list = await listed(t);
  await press(t, C.zoom("real"));
  await drag(t, [-60, 45]);
  const base = await see(t);
  for (const n of [2, 9, 13]) {
    await press(t, C.frame(n));
    const want = Math.round(list[n - 1] * FPS);
    t.same(`เฟรมที่ ${n} ทุกไฟล์เป็นเฟรมเดียวกันของต้นฉบับ`, await burned(t, 4), [want, want, want, want]);
    t.check(`เฟรมที่ ${n} แถบบนบอกถูก`, (await place(t)).includes(`เฟรม ${n} จาก`), await place(t));
    await press(t, C.pick(1));
    const { moved, dots } = compare(base, await see(t));
    t.check(`เฟรมที่ ${n} ซูมกับที่เลื่อนไว้อยู่ที่เดิม`, moved < 0.02 && !dots, { moved, dots });
  }
  const said = await t.eva(
    (css) => [...document.querySelectorAll(css)].map((e) => Number(e.dataset.cmpNo)),
    "[data-cmp-no]",
  );
  const [main, x265, web, tv] = said;
  t.check("เลขเฟรมของแต่ละไฟล์เป็นเลขในไฟล์นั้น", main === x265 && web === main - 37 && tv > main * 1.2, said);
}

/** เดินทีละเฟรมพร้อมกันทุกไฟล์ ไฟล์เฟรมเรตอื่นต้องไม่คลาด กดรัวแล้วนับครบ */
async function stepping(t) {
  await linked(t);
  await shown(t);
  const [from] = await burned(t, 1);
  for (let i = 0; i < 3; i++) await press(t, C.step(1));
  t.same("เดินหน้าสามเฟรม ทุกไฟล์ตามครบ", await burned(t, 4), Array(4).fill(from + 3));
  await press(t, C.step(-1));
  t.same("ถอยหนึ่งเฟรม ทุกไฟล์ตามครบ", await burned(t, 4), Array(4).fill(from + 2));
  for (let i = 0; i < 8; i++) await t.one(C.step(1)).click({ delay: 0 });
  await shown(t);
  t.same("กดรัวแปดครั้ง ได้แปดเฟรมพอดี", await burned(t, 4), Array(4).fill(from + 10));
  t.check("ออกจากรายการแล้วบอกว่าอยู่นอกรายการ", /นอกรายการ/.test(await place(t)), await place(t));
  await press(t, "[data-cmp-addhere]");
  t.check("เพิ่มเฟรมที่ดูอยู่ลงรายการ", (await picks(t)).filter((x) => x === "own").length === 2);
}

/** เพิ่มเฟรมจากเวลา เอาออกได้ เวลาที่อ่านไม่ออกกดไม่ได้พร้อมเหตุผล */
async function adding(t) {
  await shown(t);
  await listed(t);
  await t.one("[data-cmp-time]").fill("12:30.5");
  await press(t, "[data-cmp-addtime]");
  t.same("ใส่เวลา 12:30.5 แล้วไปเฟรมนั้น", (await onScreen(t))[0].frame, 750.5 * FPS);
  t.same("รายการเพิ่มหนึ่งเฟรม", await t.eva((css) => document.querySelectorAll(css).length, C.frame()), LISTED + 1);
  await t.one("[data-cmp-time]").fill("สิบนาที");
  const { on, why } = await t.able("[data-cmp-addtime]");
  t.check("เวลาที่อ่านไม่ออก กดไม่ได้และบอกว่าใส่แบบไหน", !on && /นาที/.test(why), why);
  const drop = t.page.locator("[data-cmp-drop]").nth(2);
  await drop.scrollIntoViewIfNeeded();
  await drop.locator("xpath=..").hover();
  await drop.click();
  t.same("เอาออกหนึ่งเฟรม", await t.eva((css) => document.querySelectorAll(css).length, C.frame()), LISTED);
}

/** คำตอบเก่ามาทีหลังห้ามทับของใหม่ */
async function late(t) {
  await shown(t);
  const list = await listed(t);
  await t.eva(
    (slow) => {
      window.__cmp.late = true;
      window.__cmp.slow = slow;
    },
    list.slice(0, 2).map((at, i) => ({ at, ms: 1600 - i * 500 })),
  );
  await t.one(C.frame(1)).click();
  await t.page.waitForTimeout(220);
  await t.one(C.frame(2)).click();
  await t.page.waitForTimeout(220);
  await t.one(C.frame(3)).click();
  await shown(t);
  const want = Math.round(list[2] * FPS),
    first = (await onScreen(t))[0].frame;
  await t.until(() => window.__cmp.shots.every((s) => s.state !== "wait"), null, 4000);
  await t.page.waitForTimeout(150);
  const states = await t.eva(() => window.__cmp.shots.map((s) => s.state));
  t.check("คำขอเก่าตอบกลับมาทีหลังจริง", states.filter((s) => s === "ok").length >= 6, states);
  t.same("เฟรมที่กดล่าสุดยังอยู่บนจอ", [first, (await onScreen(t))[0].frame, (await see(t)).at.frame], [want, want, want]);
  t.check("แถบบนยังบอกเฟรมที่กดล่าสุด", (await place(t)).includes("เฟรม 3 จาก"), await place(t));
}

/** กดเฟรมอื่นแล้วกดกลับก่อนภาพแรกเสร็จ คำขอถูกยกเลิกไปแล้วต้องขอใหม่ */
async function backAgain(t) {
  await shown(t);
  await listed(t);
  await t.eva(() => (window.__cmp.frameMs = 1200));
  for (const n of [5, 6, 5]) {
    await t.one(C.frame(n)).click();
    await t.page.waitForTimeout(190);
  }
  await shown(t);
  const cancelled = await t.eva(() => window.__cmp.shots.filter((s) => s.state === "cancelled").length);
  t.check("มีคำขอที่ถูกยกเลิกจริง", cancelled > 0, cancelled);
  t.check("กดกลับมาแล้วได้เฟรมนั้น", (await place(t)).includes("เฟรม 5 จาก"), await place(t));
  t.same("ไม่มีไฟล์ไหนขึ้นว่าผิดพลาด", await t.count("[data-cmp-fault]"), 0);
}

export const frameScenes = [
  { name: "เปิดมา", open: opener(["main", "x265"], { at: AT }), run: opening },
  { name: "กดเฟรม", open: opener(MATCHED, { at: AT }), run: jumping },
  { name: "เดินทีละเฟรม", open: opener(MATCHED, { at: AT }), run: stepping },
  { name: "เพิ่มเฟรม", open: opener(["main", "x265"], { at: AT }), run: adding },
  { name: "คำตอบเก่ามาทีหลัง", open: opener(["main", "x265"], { at: AT }), run: late },
  { name: "กดกลับก่อนเสร็จ", open: opener(["main", "x265"], { at: AT }), run: backAgain },
];
