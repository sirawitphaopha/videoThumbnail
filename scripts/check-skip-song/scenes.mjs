// ฉากของ check-skip-song.mjs ปุ่มข้ามเพลงบนภาพหนัง ข้ามให้เอง แก้ช่วง เมนูคลิกขวา และค่าตั้ง (BUGS ข้อ 1185)
import { FILM } from "../check-scene/sim.mjs";
import { both, ED, OP, songSim } from "./sim.mjs";

const Q = {
  op: "[data-skip-intro]",
  ed: "[data-skip-outro]",
  pen: "[data-skip-edit]",
  form: "[data-skip-form]",
  save: "[data-skip-save]",
  toast: "[data-ws-toast]",
};
const FPS = FILM.fps;
const pos = (t) => t.eva(() => window.__watch().posMs);
const frameNow = async (t) => Math.round(((await pos(t)) * FPS) / 1000);

async function calm(t) {
  if (await t.eva(() => window.__watch().playing)) await t.one("[data-wplay]").click();
  await t.until(() => !window.__watch().playing);
}
/** หยุดแล้วเลื่อนไปวินาทีนี้ */
async function seek(t, sec) {
  await calm(t);
  const ms = Math.round(sec * 1000);
  await t.eva(([path, at]) => window.__watchOpen(path, null, at, false, !at), [FILM.path, ms]);
  await t.until((at) => Math.abs(window.__watch().posMs - at) < 45, ms);
  await t.drawn();
}
const play = async (t) => {
  if (!(await t.eva(() => window.__watch().playing))) await t.one("[data-wplay]").click();
};
const gone = (t, css) => t.until((css) => !document.querySelector(css), css);

async function skipping(t) {
  await seek(t, OP[0] - 1);
  t.same("ก่อนถึงเพลง ไม่มีปุ่ม", await t.count(Q.op), 0);
  await seek(t, OP[0]);
  t.check("ถึงเฟรมแรกของเพลง ปุ่มขึ้น", await t.until((q) => !!document.querySelector(q), Q.op));
  t.same("คำบนปุ่ม", (await t.text(Q.op)).trim(), "ข้ามเพลงเปิด");
  const [btn, frame, bar] = [await t.box(Q.op), await t.box("[data-vframe]"), await t.box("[data-wbar]")],
    low = btn.y + btn.height;
  t.check("ปุ่มอยู่ในภาพ ไม่ทับแถบล่าง", low <= bar.y && btn.x + btn.width <= frame.x + frame.width, { btn, frame, bar });
  t.check("ปุ่มอยู่เหนือแนวซับ พ้นหนึ่งในหกล่างของภาพ", low <= frame.y + (frame.height * 5) / 6, { low, frame });
  t.check("ภาพของตัวเล่นเจาะช่องให้ปุ่ม", await t.one(Q.op).evaluate((e) => !!e.closest("[data-overmpv]")));
  await t.shot(`ปุ่มข้าม-${t.width}${t.tone ? "-มืด" : ""}`);
  await t.one(Q.op).click();
  await t.until((ms) => window.__watch().posMs >= ms - 1, OP[1] * 1000);
  t.same("ข้ามแล้วไปเฟรมแรกหลังเพลงพอดี", await frameNow(t), OP[1] * FPS);
  t.check("เลยเพลงแล้วปุ่มหาย", await gone(t, Q.op));
  await seek(t, ED[0] + 1);
  t.same("เพลงปิดมีปุ่มของตัวเอง", (await t.text(Q.ed)).trim(), "ข้ามเพลงปิด");
  await seek(t, ED[1] - 1);
  t.same("ใกล้จบเพลงแล้วไม่ขึ้นปุ่ม", await t.count(Q.ed), 0);
}

async function fullScreen(t) {
  await seek(t, OP[0] + 1);
  await t.page.keyboard.press("f");
  await t.until(() => !!document.querySelector("[data-watch].wfull"));
  // แถบล่างขึ้นตอนเมาส์ลงไปใกล้ขอบล่าง
  await t.page.mouse.move(400, t.height - 80);
  await t.page.mouse.move(400, t.height - 20);
  await t.until(() => !!document.querySelector("[data-watch].wfull.wbar-on"));
  const [btn, bar] = [await t.box(Q.op), await t.box("[data-wbar]")];
  t.check("เต็มจอแล้วแถบล่างขึ้น ปุ่มไม่โดนทับ", btn.y + btn.height <= bar.y, { btn, bar });
  await t.shot("เต็มจอ");
}

async function searching(t) {
  await seek(t, OP[0] + 5);
  t.same("ยังหาไม่เสร็จ ไม่มีปุ่ม", await t.count(Q.op), 0);
  await t.eva(([path, songs]) => window.__song.found(path, songs), ["D:\\เรื่องอื่น.mkv", both()]);
  await t.page.waitForTimeout(200);
  t.same("ข่าวของเรื่องอื่นไม่ถามใหม่", (await t.calls("intro_get")).length, 1);
  await t.eva(([path, songs]) => window.__song.found(path, songs), [FILM.path, both()]);
  t.check("หาเสร็จระหว่างดู ปุ่มขึ้นเลย", await t.until((q) => !!document.querySelector(q), Q.op));
}

async function byItself(t) {
  await seek(t, OP[0] - 1.5);
  await play(t);
  const jumped = await t.until((ms) => window.__watch().posMs >= ms - 1, OP[1] * 1000, 6000);
  t.check("เล่นมาถึงต้นเพลงแล้วข้ามให้เอง", jumped, await pos(t));
  const said = await t.text(Q.toast);
  t.check("บอกว่าข้ามแล้ว", said.includes("ข้ามเพลงเปิดแล้ว"), said);
  await t.shot("ข้ามให้เอง");
  await t.one("[data-ws-undo]").click();
  await t.until((ms) => window.__watch().posMs < ms, 60_000);
  await t.page.waitForTimeout(1200);
  const at = await pos(t);
  t.check("เลิกทำแล้วกลับไปต้นเพลง ฟังต่อได้ ไม่ข้ามซ้ำ", at >= OP[0] * 1000 - 50 && at < 40_000, at);
  // ออกจากเพลงก่อน ไม่งั้นที่ไม่ข้ามเป็นเพราะเพิ่งกดเลิกทำ
  await seek(t, 5);
  await seek(t, 60);
  await play(t);
  await t.page.waitForTimeout(800);
  t.check("เลื่อนไปกลางเพลงเอง ไม่ข้ามให้", (await pos(t)) < 70_000, await pos(t));
}

async function editing(t) {
  await seek(t, OP[0] + 10);
  await t.one(Q.pen).click();
  const time = async (side) => (await t.text(`[data-skip-time="${side}"]`)).trim();
  t.same("แถบแก้เริ่มจากช่วงเดิม", [await time("from"), await time("to")], ["จุดเริ่ม 0:20.000", "จุดจบ 1:50.000"]);
  t.same("แก้อยู่ ปุ่มข้ามหลบ", await t.count(Q.op), 0);
  await seek(t, 25);
  await t.one('[data-skip-set="from"]').click();
  await seek(t, 15);
  await t.one('[data-skip-set="to"]').click();
  const bad = await t.able(Q.save);
  t.check("จบก่อนเริ่ม บันทึกไม่ได้และบอกเหตุ", !bad.on && bad.why.includes("จุดจบ"), bad);
  await seek(t, 100);
  await t.one('[data-skip-set="to"]').click();
  await t.shot(`แถบแก้-${t.width}`);
  await t.one('[data-skip-time="from"]').click();
  await t.until(() => Math.abs(window.__watch().posMs - 25_000) < 45);
  t.same("กดเวลาแล้วไปดูเฟรมนั้น", await frameNow(t), 25 * FPS);
  await t.one(Q.save).click();
  t.same("ส่งช่วงใหม่เป็นวินาทีในไฟล์", await t.sent("intro_set"), { path: FILM.path, which: "op", span: [25, 100] });
  t.check("บันทึกแล้วแถบแก้ปิด บอกผล", (await gone(t, Q.form)) && (await t.text(Q.toast)).includes("บันทึก"));
  await seek(t, 22);
  t.same("ใช้ช่วงใหม่ทันที ก่อนต้นเพลงใหม่ไม่มีปุ่ม", await t.count(Q.op), 0);
  await seek(t, 26);
  await t.one(Q.pen).click();
  await t.one("[data-skip-none]").click();
  t.same("บอกว่าไม่มีเพลง ส่งว่าไม่มีช่วง", (await t.sent("intro_set", 2)).span, null);
  await gone(t, Q.form);
  t.same("ไม่มีเพลงแล้วไม่มีปุ่ม", await t.count(Q.op), 0);
}

async function saveFails(t) {
  await seek(t, OP[0] + 10);
  await t.one(Q.pen).click();
  await t.one(Q.save).click();
  await t.until((q) => !!document.querySelector(`${q}.bad, ${q}[data-ws-toast="bad"]`), Q.toast);
  const said = await t.text(Q.toast);
  t.check("บันทึกไม่ได้บอกเหตุผล", said.includes("ไม่สำเร็จ") && said.includes("ดิสก์เต็ม"), said);
  t.same("ช่วงที่แก้ยังอยู่ให้กดใหม่", await t.count(Q.form), 1);
  const [form, note] = [await t.box(Q.form), await t.box(Q.toast)];
  t.check("ข้อความบอกผลอยู่ในแถวปุ่มใต้ภาพ ไม่ทับแถบแก้", note.y >= form.y + form.height, { form, note });
  await t.shot("บันทึกไม่ได้");
  await t.one("[data-skip-cancel]").click();
  t.check("เลิกแก้แล้วปุ่มข้ามกลับมา", await t.until((q) => !!document.querySelector(q), Q.op));
}

/** เปิดเมนูคลิกขวาแล้วกางข้อเพลง */
async function openMenu(t) {
  await t.one("[data-vframe]").click({ button: "right", position: { x: 300, y: 200 } });
  await t.one('[data-mm="songs"]').hover();
  await t.until(() => !!document.querySelector('[data-mm="songEd"]'));
}
async function menu(t) {
  await seek(t, 60);
  await openMenu(t);
  t.check("เมนูบอกว่าเพลงเปิดอยู่ตรงไหน", (await t.text('[data-mm="songOp"]')).includes("0:20 ถึง 1:50"));
  t.check("เมนูบอกว่าไม่มีเพลงปิด", (await t.text('[data-mm="songEd"]')).includes("ไม่มี"));
  t.same(
    "เมนูพอดีหน้าต่าง ไม่ต้องเลื่อน",
    await t.eva(() => {
      const m = [...document.querySelectorAll("[data-watchmenu]")].find((e) => e.getClientRects().length);
      return Math.max(0, m.scrollHeight - m.clientHeight);
    }),
    0,
  );
  await t.shot("เมนู");
  await t.one('[data-mm="songEd"]').click();
  t.same("ยังไม่มีเพลง แถบแก้ว่าง", (await t.text('[data-skip-time="from"]')).trim(), "จุดเริ่ม ยังไม่ได้ตั้ง");
  const save = await t.able(Q.save);
  t.check("ยังไม่ตั้งจุด บันทึกไม่ได้และบอกเหตุ", !save.on && save.why.includes("จุดเริ่ม"), save);
  await t.one("[data-skip-cancel]").click();
  await openMenu(t);
  await t.one('[data-mm="songAgain"]').click();
  await t.sent("intro_again");
  await t.until(() => !document.querySelector("[data-skip-intro]"));
  t.same("สั่งหาใหม่แล้วปุ่มหายจนกว่าจะเจอ", await t.count(Q.op), 0);
}

async function off(t) {
  await seek(t, OP[0] + 5);
  t.same("ปิดไว้ ไม่ถาม Rust ไม่มีปุ่ม", [(await t.calls("intro_get")).length, await t.count(Q.op)], [0, 0]);
}

const none = { op: null, ed: null, state: "working", why: "" },
  onlyOp = { ...both(), ed: { span: null, by: "sound" } };
const at = (name, run, songs, more = {}) => ({
  name,
  open: "watch",
  run,
  install: songSim(songs, more.mode),
  icons: { root: ".wsc-notes", skip: ".wsg-time" },
  ...more,
});
export const skipScenes = [
  at("ข้ามเพลง 1280", skipping, both()),
  at("ข้ามเพลง 2560", skipping, both(), { size: [2560, 1440] }),
  at("ข้ามเพลง 1024 มืด", skipping, both(), { size: [1024, 640], tone: "night" }),
  at("เต็มจอ", fullScreen, both()),
  at("หาเสร็จระหว่างดู", searching, none),
  at("ข้ามให้เอง", byItself, both(), { mode: "auto" }),
  at("แก้ช่วง", editing, both()),
  at("แก้ช่วง 1024", editing, both(), { size: [1024, 640] }),
  at("บันทึกไม่ได้", saveFails, both(), { sim: { fails: { intro_set: "ดิสก์เต็ม" } } }),
  at("เมนูคลิกขวา", menu, onlyOp),
  at("ปิดการหา", off, both(), { mode: "off" }),
];
