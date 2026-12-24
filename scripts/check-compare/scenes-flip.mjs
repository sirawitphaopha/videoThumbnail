// ฉากสลับภาพของหน้าเทียบเฟรม จุดเดิมต้องไม่ขยับแม้จุดเดียว ทุกแบบทุกซูม ทุกความหนาแน่นของจอ (แผน encode ชั้น 4.1)
import { dense } from "./dense.mjs";
import { compare, exact, fileOf, film, locate, look } from "./eye.mjs";
import { C, colorOf, drag, flips, onScreen, opener, press, see, shown, spot, wheel } from "./page-kit.mjs";

const THREE = ["main", "x265", "small"];

/** ทีละภาพ ทุกซูม */
const one = (ratio) => async (t) => {
  await shown(t);
  const still = async (name) => {
    const { bad, first } = await flips(t, THREE);
    t.same(`${name} สลับสามไฟล์แล้วจุดเดิมไม่ขยับ`, bad, []);
    return first;
  };
  await still("พอดีจอ");
  if (ratio === 1) await t.shot("ทีละภาพ");
  await press(t, C.zoom("real"));
  const real = await still("ขนาดจริง");
  t.check("ขนาดจริง หนึ่งจุดภาพต่อหนึ่งจุดของจอ", Math.abs(real.at.s - 1) < 0.002, real.at.s);
  await press(t, C.pick(1));
  const url = await t.eva((css) => document.querySelector(css).src, C.img),
    sharp = exact(await see(t), await fileOf(t.page, url));
  t.check("ขนาดจริง ตรงกับไฟล์ภาพทุกจุด", sharp.seen > 2 && sharp.same >= sharp.seen - 2, sharp);
  await drag(t, [-137, 61]);
  await still("ขนาดจริงเลื่อนแล้ว");
  await wheel(t, 3, { dx: 0.12, dy: -0.1 });
  await still("ซูมด้วยล้อเมาส์");
  // กลับมากลางภาพก่อน ซูมลึกแล้วต้องเหลือเป้าในช่อง
  await press(t, C.zoom("fit"));
  await press(t, C.zoom("real"));
  for (let i = 0; i < 3; i++) await press(t, C.zoom("in"));
  await still("ซูมลึกสามเท่า");
  if (ratio === 1) await t.shot("ซูมลึก");
  await press(t, C.zoom("fit"));
  await wheel(t, 1, { ctrl: true });
  await still("ซูมนิดเดียวจากพอดีจอ");
};

/** จุดใต้เมาส์อยู่กับที่ตอนซูม กด Ctrl หรือไม่กดก็ได้ */
async function pointer(t) {
  await shown(t);
  for (const ctrl of [true, false]) {
    await press(t, C.zoom("fit"));
    const [x, y] = await spot(t, 0.21, -0.16),
      before = (await see(t)).at,
      under = ({ s, x: ox, y: oy }) => [(x - ox) / s, (y - oy) / s];
    await wheel(t, 4, { ctrl, dx: 0.21, dy: -0.16 });
    const after = (await see(t)).at,
      [a, b] = [under(before), under(after)],
      off = Math.hypot(a[0] - b[0], a[1] - b[1]) * after.s;
    t.check(`${ctrl ? "Ctrl กับ" : ""}ล้อเมาส์ ซูมเข้าจริง`, after.s > before.s * 1.5, [before.s, after.s]);
    t.check(`${ctrl ? "Ctrl กับ" : ""}ล้อเมาส์ จุดที่ชี้อยู่กับที่`, off < 1.5, off);
  }
}

/** กดที่รูปไปไฟล์ถัดไป กดรัวแล้วไม่ซูม ลากแล้วไม่นับว่ากด */
async function clicking(t) {
  await shown(t);
  const order = [];
  for (let i = 0; i < 4; i++) {
    order.push((await see(t)).at.files[0]);
    await t.page.mouse.click(...(await spot(t, 0.07, 0.1)));
    await t.drawn();
    await shown(t);
  }
  t.same("กดที่รูปแล้วไปไฟล์ถัดไปจนวนกลับ", order, [...THREE, "main"].map(colorOf));
  await press(t, C.pick(1));
  // ซูมอยู่ก่อน ดับเบิลคลิกคือกลับพอดีจอ ดูตอนพอดีจออยู่แล้วไม่เห็นว่าพัง
  await press(t, C.zoom("real"));
  const before = await see(t);
  for (let i = 0; i < 3; i++) await t.page.mouse.dblclick(...(await spot(t, 0.07, 0.1)));
  await shown(t);
  const after = await see(t);
  t.same("กดรัวหกครั้ง กลับมาไฟล์แรก", after.at.files, [colorOf("main")]);
  t.check("กดรัวแล้วไม่กลายเป็นซูม", compare(before, after).moved < 0.02 && compare(before, after).dots === 0);
  const far = (await see(t)).at;
  await drag(t, [90, -40]);
  const { at } = await see(t);
  t.same("ลากแล้วไม่เปลี่ยนไฟล์", at.files, [colorOf("main")]);
  t.check("ลากแล้วภาพตามมือ", Math.hypot(at.x - far.x - 90, at.y - far.y + 40) < 1.5, [at.x - far.x, at.y - far.y]);
}

/** คีย์ลัด เลข 1 ถึง 4 กับลูกศร · ต้องมีในทะเบียน src/lib/keymap.ts */
async function keys(t) {
  await shown(t);
  await t.page.mouse.move(...(await spot(t)));
  const by = async (n) => {
    await t.page.keyboard.press(String(n + 1));
    await t.drawn();
    await shown(t);
  };
  const { bad } = await flips(t, THREE, { by });
  t.same("กดเลข 1 ถึง 3 สลับไฟล์ จุดเดิมไม่ขยับ", bad, []);
}

/** ทุกภาพที่จอวาดระหว่างสลับ ไม่มีช่องว่าง ไม่มีภาพที่ขยับ */
async function blink(t) {
  await shown(t);
  // ไปครบทุกไฟล์ก่อนหนึ่งรอบแล้วกลับมา
  for (const n of [2, 3, 1]) await press(t, C.pick(n));
  const [{ rect, over }] = await look(t.page),
    base = await see(t),
    read = (list) => list.map((img) => ({ img, at: locate(img, rect, over) }));
  for (const n of [2, 3]) {
    const seen = read(await film(t.page, () => t.one(C.pick(n)).click()));
    t.check(`สลับไปไฟล์ ${n} ไม่มีภาพว่างแม้ภาพเดียว`, seen.length > 0 && seen.every((x) => x.at), seen.length);
    const drift = seen.filter((x) => x.at && compare(base, x).moved > 0.02);
    t.same(`สลับไปไฟล์ ${n} ทุกภาพอยู่ที่เดิม`, drift.length, 0);
  }
  // เฟรมใหม่ที่ยังทำภาพไม่เสร็จ ของเดิมต้องค้างไว้พร้อมป้าย
  await t.eva(() => (window.__cmp.frameMs = 500));
  const before = (await onScreen(t))[0].frame;
  let told = false;
  const wait = read(
    await film(
      t.page,
      async () => {
        await t.one(C.frame(4)).click();
        told = await t.until((css) => !!document.querySelector(css), C.busy, 400);
      },
      1100,
    ),
  );
  await shown(t);
  const after = (await onScreen(t))[0].frame,
    frames = new Set(wait.map((x) => x.at?.frame ?? null));
  t.check("ระหว่างรอภาพใหม่ มีป้ายกำลังโหลด", told);
  t.check(
    "ระหว่างรอภาพใหม่ ของเดิมค้างไว้ ไม่มีช่องว่าง",
    before !== after && [...frames].every((n) => n === before || n === after),
    [...frames, before, after],
  );
}

/** ไฟล์ที่ตัดขอบดำออกเตี้ยกว่า จุดเดียวกันต้องอยู่ที่เดียวกัน */
const uneven = (ratio) => async (t) => {
  await shown(t);
  const FILES = ["main", "crop"];
  const fit = await flips(t, FILES, { loose: 0.75 });
  t.same("ภาพสูงไม่เท่า พอดีจอ จุดเดิมไม่เลื่อนเกินครึ่งจุด", fit.bad, []);
  await press(t, C.zoom("real"));
  const real = await flips(t, FILES);
  t.same("ภาพสูงไม่เท่า ขนาดจริง จุดเดิมไม่ขยับเลย", real.bad, []);
  if (ratio === 1) {
    await press(t, C.zoom("fit"));
    await press(t, C.pick(2));
    await t.shot("ตัดขอบดำ");
  }
};

/** เฟรมกลางเรื่องที่ภาพเคลื่อนไหวเร็ว */
const at = 299.2916666666667;
const each = (name, files, run) => {
  const scene = (ratio) => ({ name, open: opener(files, { at }), run: run(ratio) });
  return [{ ...scene(1), name: `${name} 1` }, ...[1.25, 1.5].map((ratio) => dense(ratio, scene(ratio)))];
};
export const flipScenes = [
  ...each("สลับทีละภาพ", THREE, one),
  ...each("ภาพสูงไม่เท่า", ["main", "crop"], uneven),
  { name: "ซูมรอบจุดที่ชี้", open: opener(["main", "x265"], { at }), run: pointer },
  { name: "กดที่รูป", open: opener(THREE, { at }), run: clicking },
  { name: "กดเลข", open: opener(THREE, { at }), run: keys },
  { name: "ไม่กะพริบ", open: opener(THREE, { at }), run: blink },
];
