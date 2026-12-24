// ฉากเปิดหน้าและชุดที่บันทึกของหน้าเทียบเฟรม ไฟล์เดียว ไฟล์ที่แปลงขึ้นให้เอง เพิ่มเอาออก บันทึกแล้วเปิดใหม่ อ่านไม่ได้ (แผน encode ชั้น 4.1)
import { C, colorOf, linked, onScreen, opener, pathOf, press, sees, shown } from "./page-kit.mjs";
import { FILES } from "./sim-files.mjs";
import { still } from "../lib/still.mjs";

const AT = 500;
const labels = (t) =>
  t.eva(() => [...document.querySelectorAll("[data-cmp-file] [data-cmp-pick]")].map((e) => e.title));
const files = (t, n) => t.until((n) => document.querySelectorAll("[data-cmp-file]").length === n, n);
const go = (t, keys, at) => t.eva((req) => window.__cmp.go(req), { files: keys.map((k) => ({ path: pathOf(k) })), at });

/** เปิดด้วยไฟล์เดียว บอกให้เพิ่ม เพิ่มแล้วเทียบได้ เต็มสี่แล้วเพิ่มอีกไม่ได้ เอาออกได้ */
async function alone(t) {
  await shown(t);
  t.check(
    "ไฟล์เดียว บอกให้เพิ่มไฟล์พร้อมปุ่ม",
    (await t.count("[data-cmp-need]")) === 1 && (await t.count("[data-cmp-need] button")) === 1,
  );
  const { on, why } = await t.able(C.mode("side"));
  t.check("ไฟล์เดียว แบบวางข้างกันกดไม่ได้พร้อมเหตุผล", !on && /เพิ่ม/.test(why), why);
  await t.shot("ไฟล์เดียว");
  await t.eva((list) => (window.__pickNext = list), ["x265", "small"].map(pathOf));
  await t.one("[data-cmp-need] button").click();
  t.check("เลือกสองไฟล์แล้วขึ้นครบ", await files(t, 3), await labels(t));
  await shown(t);
  t.same("ป้ายให้เพิ่มไฟล์หายไป", await t.count("[data-cmp-need]"), 0);
  await t.eva((list) => (window.__pickNext = list), ["web", "tv"].map(pathOf));
  await t.one("[data-cmp-add]").click();
  t.check("เพิ่มเกินสี่ ได้แค่สี่", await files(t, 4), await labels(t));
  await linked(t);
  t.same("ครบสี่แล้วไม่มีปุ่มเพิ่ม", await t.count("[data-cmp-add]"), 0);
  await press(t, C.pick(2));
  await t.one(C.in(2, "[data-cmp-remove]")).click();
  await files(t, 3);
  await shown(t);
  t.same("เอาไฟล์ที่ดูอยู่ออก เหลือไฟล์อื่นตามลำดับ", await labels(t), ["main", "small", "web"].map(pathOf));
  t.check("ยังมีภาพให้ดู", (await onScreen(t))[0]?.key !== colorOf("x265"));
  await t.one(C.in(1, "[data-cmp-remove]")).click();
  await files(t, 2);
  await linked(t);
  await shown(t);
  t.check("เอาต้นฉบับออก ไฟล์อื่นเป็นต้นฉบับแทน", (await t.count("[data-cmp-file][data-base]")) === 1);
  const frames = [];
  for (const n of [1, 2]) {
    await press(t, C.pick(n));
    frames.push((await onScreen(t))[0]?.frame);
  }
  t.check("เปลี่ยนต้นฉบับแล้วสองไฟล์ยังเป็นเฟรมเดียวกัน", frames[0] > 0 && frames[0] === frames[1], frames);
}

/** เปิดหนังที่แปลงไว้แล้ว ไฟล์ที่แปลงขึ้นให้เอง ไม่เอาคลิปที่ตัด */
async function madeHere(t) {
  await files(t, 3);
  await shown(t);
  t.same("ไฟล์ที่แปลงจากเรื่องนี้ขึ้นให้เอง ต้นฉบับอยู่หน้าสุด", await labels(t), ["main", "x265", "small"].map(pathOf));
}

/** บันทึก แก้ต่อ บันทึกทับ ปิดเปิดโปรแกรมแล้วเปิดชุดเดิมได้ทุกค่า เปลี่ยนชื่อ ลบ */
async function keeping(t) {
  await linked(t);
  await shown(t);
  await t.until((css) => document.querySelectorAll(css).length === 14, C.frame());
  await press(t, C.in(2, C.shift(1)));
  await t.one("[data-cmp-save]").click();
  const { set } = await t.sent("cmp_set_save");
  t.same("บันทึกไฟล์กับต้นฉบับ", [set.files.map((f) => f.path), set.base], [["main", "web"].map(pathOf), pathOf("main")]);
  t.same("บันทึกเฟรมครบ", set.frames.length, 14);
  t.check(
    "บันทึกระยะที่เลื่อนเอง",
    set.files[1].sure === "manual" && Math.abs(set.files[1].offset - 36 / 24) < 1e-6,
    set.files[1],
  );
  t.check("ปุ่มบอกว่าบันทึกแล้ว", await t.until(() => document.querySelector("[data-cmp-save]")?.dataset.cmpSave === "done"));
  await press(t, C.in(2, C.shift(1)));
  t.check(
    "แก้ต่อแล้วปุ่มกลับมาให้บันทึก",
    await t.until(() => document.querySelector("[data-cmp-save]")?.dataset.cmpSave === ""),
  );
  await t.one("[data-cmp-save]").click();
  await t.sent("cmp_set_save", 2);
  t.same("บันทึกอีกครั้งเป็นการทับชุดเดิม", await t.eva(() => window.__cmp.sets().length), 1);
  // ปิดแล้วเปิดโปรแกรม
  await t.page.reload();
  await still(t.page);
  await go(t, []);
  t.check(
    "หน้าว่างมีชุดที่บันทึกไว้ให้เปิด",
    await t.until(() => !!document.querySelector("[data-cmp-empty] [data-cmp-setopen]")),
  );
  await t.shot("หน้าว่าง");
  await t.one("[data-cmp-setopen]").click();
  await files(t, 2);
  await shown(t);
  await press(t, C.pick(2));
  const [now] = await onScreen(t),
    [base] = (await press(t, C.pick(1)), await onScreen(t));
  t.same("เปิดชุดเดิม ระยะที่เลื่อนเองยังอยู่", now.frame - base.frame, 2);
  t.same("เปิดชุดเดิม เฟรมครบ", await t.eva((css) => document.querySelectorAll(css).length, C.frame()), 14);
  t.same("ไม่หาเฟรมใหม่ ไม่เลือกเฟรมใหม่", (await t.calls("cmp_match")).length + (await t.calls("cmp_pick")).length, 0);
  await t.one("[data-cmp-sets]").click();
  await t.one("[data-cmp-setname]").click();
  await t.page.keyboard.press("Control+A");
  await t.page.keyboard.type("เทียบสองเจ้า");
  await t.page.keyboard.press("Enter");
  t.check("เปลี่ยนชื่อชุด", await t.until(() => window.__cmp.sets()[0]?.name === "เทียบสองเจ้า"));
  t.check("รายการขึ้นชื่อใหม่", await sees(t, "[data-cmp-menu]", /เทียบสองเจ้า/));
  await t.shot("รายการชุด");
  await t.one("[data-cmp-setdrop]").click();
  t.same("กดลบแล้วถามก่อน ยังไม่ลบ", await t.eva(() => window.__cmp.sets().length), 1);
  await t.one("[data-cmp-setgone]").click();
  t.check("ยืนยันแล้วจึงลบ", await t.until(() => window.__cmp.sets().length === 0));
  t.check("ไฟล์ที่เทียบอยู่ยังดูต่อได้", (await onScreen(t)).length === 1);
}

/** อ่านชุดที่บันทึกไม่ได้ ต่างจากไม่มีชุด และบันทึกไม่ทับ */
async function broken(t) {
  await shown(t);
  await t.one("[data-cmp-sets]").click();
  t.check(
    "อ่านไม่ได้ บอกเหตุผล ไม่บอกว่ายังไม่มีชุด",
    (await sees(t, "[data-cmp-broken]", /ไฟล์เสีย/)) && !(await t.count("[data-cmp-nosets]")),
  );
  await t.page.keyboard.press("Escape");
  await t.one("[data-cmp-save]").click();
  t.check("บันทึกไม่ได้ บอกเหตุผลบนจอ", await sees(t, "body", /ไม่เขียนทับ/));
  await t.eva(() => (window.__cmp.broken = null));
  await t.one("[data-cmp-sets]").click();
  t.check("ไม่มีชุด บอกว่ายังไม่มี", await t.until(() => !!document.querySelector("[data-cmp-nosets]")));
}

/** กำลังเปิดไฟล์มีโครงจาง ไฟล์ที่เปิดไม่ได้บอกชื่อกับเหตุผล ไฟล์ที่เหลือเทียบต่อได้ */
async function slow(t) {
  t.check(
    "ระหว่างเปิด เห็นโครงจาง ไม่ใช่หน้าว่าง",
    (await t.count("[data-cmp-wait]")) === 1 && !(await t.count("[data-cmp-empty]")),
  );
  await t.shot("กำลังเปิด");
  await files(t, 2);
  await shown(t);
  t.check("ไฟล์ที่เปิดไม่ได้ บอกชื่อกับเหตุผล", await sees(t, "body", /ไฟล์เสีย\.mkv.*อ่านส่วนหัวไม่ได้/s));
  // เปิดคู่ใหม่ระหว่างที่คู่เก่ายังเปิดไม่เสร็จ คำตอบเก่าต้องไม่ทับ
  await t.eva(() => (window.__cmp.openMs = 900));
  await go(t, ["main", "small"], AT);
  await t.page.waitForTimeout(250);
  await t.eva(() => (window.__cmp.openMs = 30));
  await go(t, ["main", "crop"], AT);
  await t.page.waitForTimeout(1100);
  await shown(t);
  t.same("เปิดคู่ใหม่ทับระหว่างรอ ได้คู่ใหม่", await labels(t), ["main", "crop"].map(pathOf));
}

/** เลือกเฟรมให้ไม่สำเร็จ ยังดูเฟรมที่เปิดมาได้ และกดลองใหม่ได้ */
async function unpicked(t) {
  await shown(t);
  t.check("เลือกเฟรมไม่สำเร็จ บอกเหตุผล", await sees(t, "[data-cmp-nopick]", /ถอดภาพไม่ได้/));
  t.same("ยังเห็นภาพของเฟรมที่เปิดมา", (await onScreen(t))[0]?.frame, AT * 24);
  await t.eva(() => (window.__scene.fails = {}));
  await t.one("[data-cmp-pickagain]").click();
  t.check("กดลองใหม่แล้วได้เฟรมครบ", await t.until((css) => document.querySelectorAll(css).length === 14, C.frame()));
}
/** ชื่อที่แสดงแก้ได้ ชื่อไฟล์จริงไม่เปลี่ยน */
async function renaming(t) {
  await shown(t);
  await t.one(C.in(2, "[data-cmp-rename]")).click();
  await t.page.keyboard.press("Control+A");
  await t.page.keyboard.type("ของเจ้าแรก");
  await t.page.keyboard.press("Enter");
  t.check("ชื่อใหม่ขึ้นบนการ์ด", await sees(t, C.card(2), /ของเจ้าแรก/));
  t.same("ที่อยู่ไฟล์ยังเป็นของเดิม", (await labels(t))[1], FILES.x265.path);
}

export const setScenes = [
  { name: "ไฟล์เดียว", open: opener(["main"], { at: AT }), run: alone },
  { name: "ไฟล์ที่แปลงขึ้นเอง", open: opener(["main"], { at: AT, converted: ["x265", "small", "cut"] }), run: madeHere },
  { name: "บันทึกชุด", open: opener(["main", "web"], { at: AT }), run: keeping },
  { name: "ชุดอ่านไม่ได้", open: opener(["main", "x265"], { at: AT, broken: "ไฟล์เสียกลางทาง" }), run: broken },
  { name: "เปิดช้า", open: opener(["main", "broken", "x265"], { at: AT, openMs: 1500 }), run: slow },
  {
    name: "เลือกเฟรมไม่ได้",
    open: opener(["main", "x265"], { at: AT, fails: { cmp_pick: "ถอดภาพไม่ได้" } }),
    run: unpicked,
  },
  { name: "เปลี่ยนชื่อที่แสดง", open: opener(["main", "x265"], { at: AT }), run: renaming },
];
