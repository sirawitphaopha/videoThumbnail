// ฉากของ check-scene-join.mjs ส่วนรวมฉากเป็นไฟล์เดียว (ข้อตกลง 2.5 หัวข้อ 2) · คำตอบที่ถูกมาจาก window.__join.joinTruth
import {
  JOIN,
  SC,
  SP,
  choose,
  chosen,
  close,
  dragRow,
  fill,
  follow,
  framesSaid,
  openPanel,
  ordered,
  planned,
  progress,
  rename,
  rows,
  said,
  says,
  tick,
  until,
  visible,
} from "./kit.mjs";
import { HARBOR, ODD } from "./sim-films.mjs";

const inJoin = (css) => `${JOIN} ${css}`;
const go = (t) => t.one(inJoin(SC.go)).click();
const truth = (t, ids) => t.eva((ids) => window.__join.joinTruth(ids), ids);
const exact = async (t, ids) => {
  const list = await t.list();
  return ids.reduce((n, id) => {
    const [a, b] = list.find((s) => s.id === id).frames;
    return n + b - a + 1;
  }, 0);
};

async function direct(t) {
  const few = await t.able("[data-sp-join]");
  t.check("ยังไม่ติ๊กถึงสองฉาก กดรวมไม่ได้และบอกเหตุ", !few.on && few.why.length > 5, few);
  const ids = ["last", "named", "tiny"];
  await openPanel(t, ids);
  t.same("แถวเรียงตามลำดับที่ติ๊ก", await rows(t), ids);
  await planned(t, JOIN);
  t.same("ตรงกันทุกฉาก ตั้งต้นเป็นต่อตรง ๆ", await chosen(t, JOIN), "copy");
  const plan = await truth(t, ids);
  t.same("จำนวนเฟรมรวมของแบบต่อตรง ๆ", await framesSaid(t, inJoin(SC.frames)), plan.frames);
  const early = await said(t, inJoin(SC.early));
  t.check(
    "บอกว่าฉากไหนเริ่มเร็วขึ้นกี่วินาที ฉากที่ตรงไม่บอก",
    /5\.8\d?\s*วินาที/.test(early) && /2\.50?\s*วินาที/.test(early) && !/\b0(\.0+)?\s*วินาที/.test(early),
    early,
  );
  await t.shot("รวม ต่อตรง ๆ");
  await rename(t, "รวมสามฉาก");
  await t.eva(() => (window.__join.hold = 0.4));
  await go(t);
  t.check("ระหว่างรวมมีปุ่มหยุด", await visible(t, inJoin(SC.stop)));
  t.check("บอกความคืบหน้า 40%", await progress(t, JOIN, 40), await said(t, JOIN));
  await t.shot("รวม กำลังทำ");
  await t.eva(() => (window.__join.hold = null));
  t.check("เสร็จแล้วบอก", await visible(t, inJoin(SC.saved)));
  const sent = await t.sent("scene_join");
  t.same("ส่งลำดับกับชื่อที่เห็น", [sent.ids, sent.copy, sent.name], [ids, true, "รวมสามฉาก"]);
  t.same(
    "เฟรมในไฟล์เท่ากับที่บอก",
    await framesSaid(t, inJoin(SC.saved)),
    (await t.eva(() => window.__join.disk()))[0]?.frames,
  );
  await t.shot("รวม เสร็จแล้ว");
  if (!(await follow(t, inJoin(`${SC.saved} button`), "ปุ่มดูไฟล์"))) return;
  t.check(
    "กดแล้วไปชั้นไฟล์ที่แปลง เห็นไฟล์นี้",
    await until(
      t,
      () =>
        document.querySelector("[data-encshelf]")?.checkVisibility() &&
        document.querySelector("[data-encshelf]").innerText.includes("รวมสามฉาก"),
    ),
  );
}

/** ลาก แป้นพิมพ์ เลิกทำ · เลขบนจอต้องตามลำดับใหม่ */
async function moving(t) {
  const ids = ["named", "bare", "last"];
  await openPanel(t, ids);
  await planned(t, JOIN);
  await dragRow(t, "last", "named", { before: () => t.shot("รวม กำลังลาก") });
  t.check("ลากแถวท้ายขึ้นบนสุด", await ordered(t, ["last", "named", "bare"]), await rows(t));
  await dragRow(t, "last", "named", { below: true });
  t.check("ลากลงไปหลังแถวที่สอง", await ordered(t, ["named", "last", "bare"]), await rows(t));
  await t.one(SC.grip("bare")).focus();
  await t.page.keyboard.press("ArrowUp");
  t.check("โฟกัสที่จับแล้วกดลูกศรขึ้น", await ordered(t, ["named", "bare", "last"]), await rows(t));
  t.check(
    "โฟกัสตามแถวไป กดซ้ำได้",
    await until(t, () => document.activeElement?.closest("[data-sc-join-row]")?.dataset.scJoinRow === "bare"),
  );
  await t.page.keyboard.press("ArrowUp");
  t.check("กดลูกศรขึ้นอีกครั้ง", await ordered(t, ["bare", "named", "last"]), await rows(t));
  await t.page.keyboard.press("Control+z");
  t.check("Ctrl+Z คืนลำดับก่อนหน้า", await ordered(t, ["named", "bare", "last"]), await rows(t));
  await t.page.keyboard.press("Control+z");
  t.check("Ctrl+Z อีกครั้ง คืนอีกขั้น", await ordered(t, ["named", "last", "bare"]), await rows(t));
  await rename(t, "เรียงใหม่");
  await go(t);
  t.same("ส่งลำดับที่เห็น", (await t.sent("scene_join")).ids, ["named", "last", "bare"]);
}

/** ลากชิดขอบแล้วรายการเลื่อนเอง */
async function many(t) {
  const ids = Array.from({ length: 24 }, (_, i) => `m${i}`);
  await openPanel(t, ids);
  t.same("ครบยี่สิบสี่แถว", (await rows(t)).length, 24);
  const seen = await t.eva(
    ([row, go]) => {
      const last = document.querySelector(row).getBoundingClientRect(),
        end = document.querySelector(go).getBoundingClientRect();
      return { แถวท้ายพ้นขอบ: last.bottom > end.top, ปุ่มรวมอยู่ในจอ: end.bottom <= innerHeight && end.top >= 0 };
    },
    [SC.row("m23"), inJoin(SC.go)],
  );
  t.same("แถวเยอะ รายการเลื่อนในตัวเอง ปุ่มรวมยังอยู่ในจอ", seen, { แถวท้ายพ้นขอบ: true, ปุ่มรวมอยู่ในจอ: true });
  const grip = await t.box(SC.grip("m0")),
    x = grip.x + grip.width / 2;
  const floor = await t.eva((css) => {
    let box = document.querySelector(css).parentElement;
    while (box && !/auto|scroll/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
    return box?.getBoundingClientRect().bottom ?? innerHeight;
  }, SC.row("m0"));
  await t.page.mouse.move(x, grip.y + grip.height / 2);
  await t.page.mouse.down();
  await t.page.mouse.move(x, floor - 6, { steps: 10 });
  const reached = await until(
    t,
    ([css, floor]) => document.querySelector(css).getBoundingClientRect().bottom <= floor + 2,
    [SC.row("m23"), floor],
  );
  await t.shot("รวม ลากชิดขอบ");
  await t.page.mouse.up();
  t.check("ลากค้างที่ขอบล่าง รายการเลื่อนถึงแถวท้าย", reached);
  t.check("ปล่อยแล้วแถวแรกไปอยู่ท้าย ๆ", (await rows(t)).indexOf("m0") >= 22, await rows(t));
}

/** ครบทุกเหตุผลที่ต่อตรง ๆ ไม่ได้ ทีละข้อ */
async function reasons(t) {
  const ids = ["named", "over"];
  for (const [key, odd] of Object.entries(ODD)) {
    await t.eva((odd) => (window.__join.odd = { over: odd }), odd);
    await openPanel(t, ids);
    const [{ text }] = (await truth(t, ids)).why;
    t.check(`${key} บอกเหตุ`, await says(t, inJoin(SC.why), new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))), {
      ต้องมี: text,
      บนจอ: await said(t, inJoin(SC.why)),
    });
    t.check(`${key} บอกว่าฉากไหน`, (await said(t, inJoin(SC.why))).includes("ซ้อนกับฉากก่อน"));
    const { on, why } = await t.able(inJoin(SC.how("copy")));
    t.check(`${key} ต่อตรง ๆ กดไม่ได้และบอกเหตุ`, !on && why.length > 5 && (await chosen(t, JOIN)) === "encode", {
      on,
      why,
    });
    if (key === "size") await t.shot("รวม ต่อตรงไม่ได้");
    await close(t, JOIN);
  }
}

/** สองฉาก ฉากละสองเหตุผล ต้องเห็นครบสี่ */
async function every(t) {
  await t.eva(
    ([a, b]) => (window.__join.odd = { over: a, last: b }),
    [
      { ...ODD.fps, ...ODD.bits },
      { ...ODD.codec, ...ODD.audio },
    ],
  );
  const ids = ["named", "over", "last"];
  await openPanel(t, ids);
  const { why } = await truth(t, ids);
  t.same("เตรียมมาสี่เหตุผล", why.length, 4);
  await says(t, inJoin(SC.why), /ฉากแรก/);
  const told = await said(t, inJoin(SC.why));
  t.same(
    "เห็นครบทุกเหตุผล",
    why.filter((w) => !told.includes(w.text)),
    [],
  );
  t.check("บอกชื่อทั้งสองฉาก", told.includes("ซ้อนกับฉากก่อน") && told.includes("ท้ายเรื่อง"), told);
  await t.shot("รวม หลายเหตุผล");
}

/** ฉากจากสองเรื่อง ขนาดไม่เท่ากัน เข้ารหัสใหม่ตามฉากแรก */
async function twoFilms(t) {
  await tick(t, ["named", "last"]);
  await t.one("[data-sp-other]").click();
  await t.page.locator(`[data-sp-movie=${JSON.stringify(HARBOR.path)}]:visible`).click();
  if (!(await visible(t, SP.row("pier")))) throw new Error("เปิดเรื่องที่สองแล้วรายชื่อฉากไม่ขึ้น");
  await openPanel(t, ["pier"]);
  const ids = ["named", "last", "pier"];
  t.same("ฉากของเรื่องแรกยังอยู่ในแผง", await rows(t), ids);
  const panel = await said(t, JOIN);
  t.check("แถวบอกชื่อเรื่องทั้งสองเรื่อง", panel.includes("ดาวเหนือ (2023)") && panel.includes("Harbor Lights (2021)"), panel);
  await says(t, inJoin(SC.why), /3840 × 2160/);
  t.same("ต้องเข้ารหัสใหม่", await chosen(t, JOIN), "encode");
  t.same("จำนวนเฟรมของแบบเข้ารหัสใหม่", await framesSaid(t, inJoin(SC.frames)), await exact(t, ids));
  t.check("บอกขนาดที่จะได้ ตั้งต้นตามฉากแรก", (await said(t, JOIN)).includes("1920 × 1080"));
  await t.shot("รวม สองเรื่อง");
  await rename(t, "รวมสองเรื่อง");
  await go(t);
  const sent = await t.sent("scene_join");
  t.same("ส่งครบทั้งสองเรื่อง", [sent.ids, sent.copy, sent.name], [ids, false, "รวมสองเรื่อง"]);
  t.check("ส่งค่าที่จะใช้เข้ารหัส", !!sent.job?.spec?.video?.encoder, sent.job);
  t.check("บอกว่าไปอยู่ในคิว", await says(t, inJoin(SC.saved), /คิว/));
}

/** เสียงรอยต่อ ปิดเป็นค่าตั้งต้น ปรับทีละรอยหรือทุกรอย ใช้ได้เฉพาะแบบเข้ารหัสใหม่ (ร.14.16.4) */
async function fading(t) {
  await openPanel(t, ["named", "bare", "last"]);
  await planned(t, JOIN);
  const usable = await t.eva(
    (css) =>
      [...document.querySelectorAll(css)].some(
        (e) => e.checkVisibility() && !e.disabled && !e.closest("[inert], [aria-disabled=true]"),
      ),
    inJoin(`${SC.fade("all")} input`),
  );
  t.check("ต่อตรง ๆ ปรับเสียงรอยต่อไม่ได้", !usable);
  await choose(t, JOIN, "encode");
  await rename(t, "เสียงรอยต่อ");
  const joins = async (nth) => {
    await go(t);
    const { joins } = await t.sent("scene_join", nth);
    await visible(t, inJoin(SC.saved));
    return joins;
  };
  const first = await joins(1);
  t.same(
    "ปิดเป็นค่าตั้งต้น สองรอย",
    first?.map((j) => j.fade),
    [0, 0],
  );
  await fill(t, inJoin(SC.fade(0)), 0.5);
  t.same(
    "ปรับรอยแรกรอยเดียว",
    (await joins(2)).map((j) => j.fade),
    [0.5, 0],
  );
  await fill(t, inJoin(SC.fade("all")), 1.2);
  const all = await joins(3);
  t.same(
    "ตั้งทีเดียวทุกรอย",
    all.map((j) => j.fade),
    [1.2, 1.2],
  );
  t.check(
    "ส่งรูปโค้งของทุกรอย",
    all.every((j) => typeof j.curve === "string" && j.curve),
    all,
  );
  t.same(
    "ช่องของรอยแรกตามไปด้วย",
    Number(await t.one(inJoin(`${SC.fade(0)} input, input${SC.fade(0)}`)).inputValue()),
    1.2,
  );
  await t.shot("รวม เสียงรอยต่อ");
}

async function stopping(t) {
  await openPanel(t, ["named", "last"]);
  await planned(t, JOIN);
  await rename(t, "หยุดกลางทาง");
  await t.eva(() => (window.__join.hold = 0.4));
  await go(t);
  await visible(t, inJoin(SC.stop));
  await t.one(inJoin(SC.stop)).click();
  t.check(
    "กดหยุดแล้วงานหยุดจริง",
    await until(t, () => window.__scene.calls.some((c) => c.cmd === "scene_join" && c.ok === false)),
  );
  await until(t, (css) => document.querySelector(css)?.checkVisibility(), inJoin(SC.go));
  t.same(
    "หยุดเองไม่ใช่ข้อผิดพลาด และไม่บอกว่าเสร็จ",
    [await said(t, inJoin(SC.error)), await said(t, inJoin(SC.saved))],
    ["", ""],
  );
  t.same("ไม่มีไฟล์ค้าง", await t.eva(() => [window.__join.temp, window.__join.disk().length]), [null, 0]);
  t.same("ลำดับกับชื่อที่ตั้งไว้ยังอยู่", await rows(t), ["named", "last"]);
  await t.eva(() => Object.assign(window.__join, { hold: null, vanish: 0.5 }));
  await go(t);
  t.check("หนังหายกลางทาง บอกเหตุ", await says(t, inJoin(SC.error), /ไดรฟ์ถูกถอด/), await said(t, JOIN));
  await t.shot("รวม หนังหายกลางทาง");
}

/** ไม่ตั้งชื่อไฟล์แล้วกดรวม ต้องรู้ว่าขาดอะไร */
async function nameless(t) {
  await openPanel(t, ["named", "last"]);
  await planned(t, JOIN);
  await rename(t, "");
  await t.drawn();
  const { on, why } = await t.able(inJoin(SC.go));
  t.check("ไม่มีชื่อไฟล์ กดรวมไม่ได้และบอกเหตุ", !on && /ชื่อ/.test(why), { on, why });
}

export const joinScenes = [
  { name: "รวม ต่อตรง ๆ", run: direct },
  { name: "รวม สลับลำดับ", run: moving },
  { name: "รวม แถวเยอะ", many: 24, run: many },
  { name: "รวม ทุกเหตุผล", run: reasons },
  { name: "รวม หลายเหตุผล", run: every },
  { name: "รวม สองเรื่อง", run: twoFilms },
  { name: "รวม เสียงรอยต่อ", run: fading },
  { name: "รวม หยุด", run: stopping },
  { name: "รวม ไม่มีชื่อ", run: nameless },
];
