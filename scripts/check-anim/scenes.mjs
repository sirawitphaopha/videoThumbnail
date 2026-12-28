// ฉากของ check-anim.mjs หน้าต่างทำภาพเคลื่อนไหว GIF WebP AVIF (BUGS ข้อ 1113 · ข้อตกลง 2.3 หัวข้อ 1 กับ 3)
import LIMITS from "../../src/lib/scene/animLimits.json" with { type: "json" };
import { SP, pick } from "../check-scene/page-kit.mjs";
import { FILM, kinds } from "../check-scene/sim.mjs";
import { missingIcons } from "../lib/icon-check.mjs";
import { animSim } from "./sim.mjs";

const AN = {
  box: "[data-anim]",
  kind: (k) => `[data-an-kind="${k}"]`,
  field: (f) => `[data-an-f="${f}"]`,
  view: "[data-an-view]",
  size: "[data-an-size]",
  frames: "[data-an-frames]",
  busy: "[data-an-busy]",
  error: "[data-an-error]",
  save: "[data-an-save]",
  stop: "[data-an-stop]",
  cancel: "[data-an-cancel]",
};
const at = (n) => n / FILM.fps;

/** เปิดหน้าต่างจากฉากในหน้าฉาก แล้วรอภาพแรก */
async function open(t, id = "named") {
  await pick(t, id);
  await t.one("[data-sp-anim]").click();
  await t.page.waitForSelector(AN.box, { state: "visible" });
  await t.sent("anim_try");
  await quiet(t);
}
const quiet = (t) => t.until((css) => ![...document.querySelectorAll(css)].some((e) => e.offsetParent), AN.busy);
const lastTry = async (t) => (await t.calls("anim_try")).at(-1).args.spec;
/** แก้ค่าแล้วรอจนลองใหม่ คืนค่าที่ส่ง */
async function changed(t, act) {
  const before = (await t.calls("anim_try")).length;
  await act();
  await t.sent("anim_try", before + 1);
  await quiet(t);
  return lastTry(t);
}
const input = (t, f) => t.one(`${AN.field(f)} input, input${AN.field(f)}`);
async function type(t, f, value) {
  await input(t, f).fill(String(value));
  await input(t, f).press("Enter");
}

async function first(t) {
  await open(t);
  const spec = await lastTry(t);
  t.same("เปิดมาเป็นช่วงของฉากที่เลือก", [spec.from, spec.to], [at(240), at(720)]);
  t.same(
    "ค่าตั้งต้นของ GIF",
    [spec.kind, spec.width, spec.fps.mode, spec.loop, spec.speed, spec.play],
    ["gif", LIMITS.width.usual, "half", 0, 1, "forward"],
  );
  t.check("เห็นภาพที่ได้จริง", await t.until((css) => !!document.querySelector(`${css} img[src]`), AN.view));
  t.check("บอกขนาดไฟล์เป็นหน่วย", /\d.*(KB|MB)/.test(await t.text(AN.size)), await t.text(AN.size));
  t.check(
    "บอกจำนวนเฟรมกับความยาว",
    /240/.test(await t.text(AN.frames)) && /20/.test(await t.text(AN.box)),
    await t.text(AN.frames),
  );
  await t.shot("เปิดมา");
}

async function kindsKeep(t) {
  await open(t);
  await changed(t, () => type(t, "width", 480));
  const webp = await changed(t, () => t.one(AN.kind("webp")).click());
  t.same("WebP ตั้งต้นเฟรมเรตเท่าหนัง", [webp.kind, webp.fps.mode], ["webp", "same"]);
  const dim = await t.able(AN.field("colors"));
  t.check("จำนวนสีใช้กับ GIF เท่านั้น จางพร้อมเหตุผล", !dim.on && dim.why.length > 10, dim);
  await t.shot("WebP");
  const avif = await changed(t, () => t.one(AN.kind("avif")).click());
  t.same("AVIF", [avif.kind, avif.fps.mode], ["avif", "same"]);
  await t.shot("AVIF");
  const back = await changed(t, () => t.one(AN.kind("gif")).click());
  t.same("กลับมา GIF ค่าที่ตั้งไว้ยังอยู่", [back.kind, back.width], ["gif", 480]);
}

/** ชนเพดานแล้วหยุดที่เพดาน และเขียนเพดานไว้ข้างช่อง */
async function limits(t) {
  await open(t);
  // เปิดมาเต็มเพดานอยู่แล้ว ลดก่อนจึงเห็นว่าขึ้นไปหยุดที่เพดาน
  await changed(t, () => type(t, "colors", 64));
  for (const [f, over, most] of [
    ["fps", 90, LIMITS.kinds.gif.fps],
    ["colors", 999, LIMITS.kinds.gif.colors],
    ["speed", 9, LIMITS.speed.most],
  ]) {
    const spec = await changed(t, () => type(t, f, over)),
      got = f === "fps" ? spec.fps.value : spec[f];
    t.same(`${f} เกินเพดานแล้วหยุดที่เพดาน`, got, most);
    t.check(`${f} เขียนเพดานข้างช่อง`, (await t.text(AN.field(f))).includes(String(most)), await t.text(AN.field(f)));
  }
  await t.shot("ชนเพดาน");
}

/** คำตอบเก่ามาทีหลังห้ามทับ และเลขบนจอต้องเป็นของค่าล่าสุด */
async function late(t) {
  await open(t);
  await t.eva(() => (window.__scene.waits.anim_try = [900, 5]));
  const asked = () => t.eva(() => window.__scene.calls.filter((c) => c.cmd === "anim_try").length),
    before = await asked();
  await type(t, "width", 320);
  t.check(
    "ขอภาพของค่าแรกไปแล้ว",
    await t.until((n) => window.__scene.calls.filter((c) => c.cmd === "anim_try").length > n, before),
  );
  await type(t, "width", 200);
  await t.page.waitForTimeout(1500);
  t.check("คำตอบของค่าเก่าไม่ทำให้ค้างว่ากำลังทำ", await quiet(t));
  t.same("ค่าล่าสุดคือที่พิมพ์หลังสุด", (await lastTry(t)).width, 200);
  const wide = await t.eva(
    (css) => ((e) => e.naturalWidth ?? e.width)(document.querySelector(`${css} :is(img, canvas)`)),
    AN.view,
  );
  t.same("ภาพบนจอเป็นของค่าล่าสุด", wide, 200);
}

async function saving(t) {
  await open(t);
  await t.one(AN.save).click();
  t.check("ระหว่างทำมีปุ่มหยุด", await t.until((css) => !!document.querySelector(css)?.offsetParent, AN.stop));
  t.same("ระหว่างทำไอคอนครบ", await t.page.evaluate(missingIcons, icons), []);
  await t.shot("กำลังทำ");
  t.same("ส่งค่าชุดเดียวกับที่เห็น", (await t.sent("anim_make")).spec, await lastTry(t));
  t.check("ทำเสร็จแล้วบอกที่เก็บ", await t.until(() => document.body.innerText.includes(".gif")));
  await t.shot("เสร็จแล้ว");
}
async function stopping(t) {
  await open(t);
  await t.one(AN.save).click();
  await t.one(AN.stop).click();
  await t.sent("anim_stop");
  const made = () => document.querySelector("[data-an-state]")?.dataset.anState !== "making";
  t.check("หยุดแล้วกลับมากดบันทึกได้", (await t.until(made)) && (await t.able(AN.save)).on);
  t.same("หยุดเองไม่ใช่ข้อผิดพลาด", await t.count(AN.error), 0);
}
async function failing(t) {
  await pick(t, "named");
  await t.one("[data-sp-anim]").click();
  t.check("ทำภาพไม่ได้แล้วบอกเหตุ", await t.until(() => document.body.innerText.includes("เปิดไฟล์หนังไม่ได้")));
  await t.shot("ทำไม่ได้");
}
/** หน้าต่างปรับภาพยืมมาจากหน้า encode พลาดแล้วต้องบอกได้เหมือนอยู่หน้านั้น (BUGS ข้อ 1139) */
async function darkSpot(t) {
  await open(t);
  await t.one('[data-an-door="color"]').click();
  const dark = "[data-pic-jump=dark]";
  await t.until((css) => document.querySelector(css) && !document.querySelector(css).ariaDisabled, dark, 6000);
  await t.one(dark).click();
  t.check("ปรับภาพ หาฉากมืดไม่ได้แล้วบอกเหตุ", await t.until(() => document.body.innerText.includes("หาฉากของเรื่องนี้ไม่สำเร็จ")));
  await t.shot("หาฉากมืดไม่ได้");
  await t.page.keyboard.press("Escape");
}
async function longScene(t) {
  await pick(t, "long");
  await t.one("[data-sp-anim]").click();
  await t.page.waitForSelector(AN.box);
  await t.drawn();
  const save = await t.able(AN.save);
  t.check(
    `ฉากยาวเกิน ${LIMITS.seconds.most} วินาที บอกเพดานและไม่ให้ทำ`,
    !save.on && save.why.includes(String(LIMITS.seconds.most)),
    save,
  );
  await t.shot("ยาวเกิน");
}

/** กรอบไม่ขยับตอนเลขเปลี่ยน ไม่มีของล้น ปิดด้วย Esc */
async function layout(t) {
  await open(t);
  const box = () => t.box(AN.box).then((b) => [b.width, b.height].map(Math.round)),
    before = await box();
  await changed(t, () => type(t, "width", 1280));
  t.same("กรอบหน้าต่างไม่ขยับตอนเลขเปลี่ยน", await box(), before);
  const out = await t.eva((css) => {
    const w = document.querySelector(css),
      f = w.getBoundingClientRect();
    return [...w.querySelectorAll("button, input, img")]
      .filter((e) => e.offsetParent && !e.closest("[data-an-view]"))
      .filter((e) => e.getBoundingClientRect().right > f.right + 0.5 || e.getBoundingClientRect().left < f.left - 0.5)
      .map((e) => e.title || e.textContent.slice(0, 20));
  }, AN.box);
  t.same("ไม่มีปุ่มหรือช่องเลยขอบหน้าต่าง", out, []);
  await t.shot(`หน้าตา-${t.width}${t.tone ? "-มืด" : ""}`);
  await t.page.keyboard.press("Escape");
  t.check(
    "กด Esc แล้วปิด หน้าฉากยังอยู่",
    (await t.until((css) => !document.querySelector(css), AN.box)) && (await t.count(SP.page)) === 1,
  );
}

const all = { scenes: kinds() };
/** ฉากที่กดปิดหน้าต่างแล้วไล่หน้าฉากข้างหลังแทน */
const icons = {
  root: "[data-anim], [data-scenepage]",
  need: "h4, h3, .dd, .opt, [data-an-why]",
  skip: "[data-sp-strip], [data-sp-over], [data-sp-row]",
};

export const animScenes = [
  { name: "เปิดมา", run: first },
  { name: "สลับชนิด", run: kindsKeep },
  { name: "เพดาน", run: limits },
  { name: "คำตอบมาช้า", run: late },
  { name: "บันทึก", run: saving },
  { name: "หยุด", anim: { makeMs: 4000 }, run: stopping },
  { name: "ทำไม่ได้", sim: { ...all, fails: { anim_try: "เปิดไฟล์หนังไม่ได้ ไฟล์อาจถูกย้าย" } }, run: failing },
  { name: "หาฉากมืดไม่ได้", sim: { ...all, fails: { grab_sheet_frames: "อ่านความยาวของหนังไม่ได้" } }, run: darkSpot },
  { name: "ยาวเกิน", run: longScene },
  { name: "หน้าตา 1280", run: layout },
  { name: "หน้าตา 1280 มืด", tone: "night", run: layout },
  { name: "หน้าตา 2560", size: [2560, 1440], run: layout },
  { name: "หน้าตา 2560 มืด", tone: "night", size: [2560, 1440], run: layout },
].map((s) => ({ open: "page", sim: all, icons, install: (page) => animSim(page, s.anim), ...s }));
