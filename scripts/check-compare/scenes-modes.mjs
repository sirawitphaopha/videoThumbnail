// ฉากวางข้างกัน เส้นแบ่ง จุดต่าง และการเกลี่ยพิกเซล ของหน้าเทียบเฟรม วัดจากจุดภาพที่ถ่ายจริง (แผน encode ชั้น 4.1)
import { dense } from "./dense.mjs";
import { compare, look } from "./eye.mjs";
import { MARK } from "./sim-draw.mjs";
import { C, colorOf, drag, linked, onScreen, opener, press, see, shown, spot, wheel } from "./page-kit.mjs";

const FOUR = ["main", "x265", "small", "web"],
  at = 299.2916666666667;

/** ทุกช่องต้องเห็นจุดเดียวกันที่ที่เดียวกันของช่อง */
async function same(t, name, files) {
  const panes = await look(t.page),
    bad = [];
  if (panes.length !== files.length) bad.push(`มี ${panes.length} ช่อง ต้องมี ${files.length}`);
  for (const [i, pane] of panes.entries()) {
    if (!pane.at) {
      bad.push(`ช่อง ${i + 1} ไม่เห็นภาพ`);
      continue;
    }
    if (pane.at.files.join() !== String(colorOf(files[i]))) bad.push(`ช่อง ${i + 1} เป็นภาพของไฟล์ลำดับ ${pane.at.files}`);
    if (!i || !panes[0].at) continue;
    const shift = { x: pane.rect.left - panes[0].rect.left, y: pane.rect.top - panes[0].rect.top },
      { pairs, moved, dots } = compare(panes[0], pane, shift);
    if (!pairs) bad.push(`ช่อง ${i + 1} ไม่มีเป้าให้เทียบ`);
    if (moved > 0.02 || dots) bad.push(`ช่อง ${i + 1} คลาดจากช่องแรก ${moved.toFixed(3)} จุด ไม่เหมือน ${dots} จุด`);
  }
  t.same(name, bad, []);
  return panes;
}

const beside = (files) => async (t) => {
  await linked(t);
  await shown(t);
  await press(t, C.mode("side"));
  await same(t, `${files.length} ไฟล์ พอดีช่อง ตรงกันทุกช่อง`, files);
  await t.shot(`วางข้างกัน ${files.length}`);
  await wheel(t, 4, { dx: 0.1, dy: 0.1 });
  const [near] = await same(t, `${files.length} ไฟล์ ซูมช่องแรกแล้วทุกช่องตาม`, files);
  await drag(t, [46, -31]);
  const [moved] = await same(t, `${files.length} ไฟล์ ลากช่องแรกแล้วทุกช่องตาม`, files);
  t.check(`${files.length} ไฟล์ ลากแล้วเลื่อนจริง`, near.at && moved.at && Math.abs(moved.at.x - near.at.x) > 30);
  // ลากในช่องสุดท้าย ช่องแรกต้องตามด้วย
  const last = await t.page.locator(C.view).last().boundingBox();
  await t.page.mouse.move(last.x + last.width / 2, last.y + last.height / 2);
  await t.page.mouse.down();
  await t.page.mouse.move(last.x + last.width / 2 - 40, last.y + last.height / 2 + 25, { steps: 5 });
  await t.page.mouse.up();
  await t.drawn();
  await same(t, `${files.length} ไฟล์ ลากช่องสุดท้ายแล้วทุกช่องตาม`, files);
  await press(t, C.zoom("real"));
  const panes = await look(t.page);
  t.check(
    `${files.length} ไฟล์ ขนาดจริงเป็นหนึ่งต่อหนึ่งทุกช่อง`,
    panes.every((p) => !p.at || Math.abs(p.at.s - 1) < 0.002) && panes.some((p) => p.at),
    panes.map((p) => p.at?.s),
  );
};

/** ซ้ายของเส้นเป็นไฟล์หนึ่ง ขวาเป็นอีกไฟล์ และทุกจุดอยู่ที่เดียวกับตอนดูทีละภาพ */
async function wipe(t) {
  await shown(t);
  const ratio = await t.eva(() => devicePixelRatio);
  for (const zoom of ["fit", "real"]) {
    await press(t, C.mode("one"));
    await press(t, C.pick(1));
    await press(t, C.zoom(zoom));
    const alone = await see(t);
    await press(t, C.mode("wipe"));
    const line = async () => {
      const b = await t.box("[data-cmp-split]");
      return (b.x + b.width / 2) * ratio;
    };
    const read = async (name) => {
      const now = await see(t),
        x = await line(),
        half = MARK.frame * now.at.s,
        wrong = now.at.marks.filter((m) => {
          if (Math.abs(m.x - x) < half + 2) return false;
          return m.file !== colorOf(m.x < x ? "main" : "x265");
        });
      t.check(`${zoom} ${name} ซ้ายเป็นต้นฉบับ ขวาเป็นไฟล์ที่แปลง`, now.at.marks.length > 2 && !wrong.length, wrong.length);
      const { moved, dots, pairs } = compare(alone, now);
      t.check(`${zoom} ${name} ทุกจุดอยู่ที่เดิม`, pairs > 1 && moved < 0.02 && !dots, { moved, dots, pairs });
      return { x, now };
    };
    await read("เส้นกลาง");
    if (zoom === "fit") await t.shot("เส้นแบ่ง");
    for (const to of [0.24, 0.8]) {
      const b = await t.box("[data-cmp-split]"),
        view = await t.box(C.view),
        y = view.y + view.height * 0.55;
      await t.page.mouse.move(b.x + b.width / 2, y);
      await t.page.mouse.down();
      await t.page.mouse.move(view.x + view.width * to, y, { steps: 8 });
      await t.page.mouse.up();
      await t.drawn();
      const { x } = await read(`ลากเส้นไป ${to * 100}%`);
      t.check(`${zoom} เส้นตามมือไป ${to * 100}%`, Math.abs(x / ratio - (view.x + view.width * to)) < 2, [
        x / ratio,
        view.x + view.width * to,
      ]);
    }
    // กลับมากลาง ให้รอบซูมถัดไปเริ่มเหมือนกัน
    const b = await t.box("[data-cmp-split]"),
      [x, y] = await spot(t);
    await t.page.mouse.move(b.x + b.width / 2, y + 60);
    await t.page.mouse.down();
    await t.page.mouse.move(x, y + 60, { steps: 6 });
    await t.page.mouse.up();
  }
}

/** ภาพจุดต่าง ขยายได้ 1 ถึง 32 เท่า วางตรงที่เดิม และบอกว่าไม่ใช่ภาพของไฟล์ */
async function diff(t) {
  await shown(t);
  await press(t, C.pick(2));
  const before = await see(t),
    plain = await t.count(C.note());
  await press(t, "[data-cmp-diff]");
  const [now] = await onScreen(t),
    [view] = await look(t.page);
  t.same("เปิดจุดต่าง ได้ภาพต่างของต้นฉบับกับไฟล์ที่ดู", now?.diff, ["main", "x265"].map(colorOf));
  // สองไฟล์กรอบเป้าคนละสี ภาพต่างจึงเหลือแค่กรอบ กลางเป้าเป็นดำ
  const { img } = view,
    light = (x, y) => {
      const i = (Math.round(y) * img.w + Math.round(x)) * img.n;
      return img.data[i] + img.data[i + 1] + img.data[i + 2];
    },
    ring = ((MARK.white + MARK.frame) / 2) * before.at.s,
    off = before.at.marks.filter(
      ({ x, y }) => light(x, y) > 40 || [-ring, ring].some((d) => light(x + d, y) < 90 || light(x, y + d) < 90),
    );
  t.same("ภาพจุดต่างวางตรงจุดเดิม", off.length, 0);
  t.check("บอกบนภาพว่าไม่ใช่ภาพของไฟล์", (await t.count(C.note())) > plain && /ไม่ใช่ภาพ/.test(await t.text(C.note(2))));
  await t.shot("จุดต่าง");
  const gains = async () => (await t.calls("cmp_diff")).map((c) => c.args.gain),
    slider = t.page.locator("[data-cmp-gain] [role=slider], [data-cmp-gain] input[type=range]").first();
  await slider.focus();
  for (let i = 0; i < 8; i++) await t.page.keyboard.press("ArrowRight");
  await shown(t);
  t.same("เลื่อนขึ้นสุดได้ 32 เท่า", Math.max(...(await gains())), 32);
  for (let i = 0; i < 12; i++) await t.page.keyboard.press("ArrowLeft");
  await shown(t);
  t.same("เลื่อนลงสุดได้ 1 เท่า", Math.min(...(await gains())), 1);
  await press(t, C.pick(1));
  t.same("ต้นฉบับยังเป็นภาพจริง ไม่ใช่ภาพต่าง", (await onScreen(t))[0].diff, null);
  await press(t, C.pick(2));
  await press(t, "[data-cmp-diff]");
  const back = compare(before, await see(t));
  t.check("ปิดจุดต่างแล้วภาพเดิมกลับที่เดิม", back.moved < 0.02 && !back.dots, back);
}

/** ขยายแล้วเห็นเป็นจุดจริง เปิดเกลี่ยแล้วเนียน วัดจากลายหมากรุกหนึ่งจุด */
async function smooth(t) {
  await shown(t);
  await press(t, C.zoom("real"));
  while ((await see(t)).at.s < 3) await press(t, C.zoom("in"));
  const gray = async () => {
    const { img, at: a, rect } = await see(t),
      [mark] = a.marks,
      top = mark.y + MARK.check.y * a.s + 2 * a.s;
    let [mid, all] = [0, 0];
    for (let y = Math.round(top); y < Math.min(rect.bottom - 2, top + 8 * a.s); y++)
      for (let x = Math.round(mark.x - 20 * a.s); x < mark.x + 20 * a.s; x++) {
        const v = img.data[(y * img.w + x) * img.n];
        all++;
        if (v > 40 && v < 215) mid++;
      }
    return all ? mid / all : NaN;
  };
  const raw = await gray();
  t.check("ขยายแล้วเห็นเป็นจุดจริง ไม่มีสีเทาระหว่างจุด", raw < 0.02, raw);
  await press(t, "[data-cmp-smooth]");
  const soft = await gray();
  t.check("เปิดเกลี่ยแล้วเนียนจริง", soft > 0.3, soft);
  await press(t, "[data-cmp-smooth]");
  t.check("ปิดเกลี่ยแล้วกลับเป็นจุดจริง", (await gray()) < 0.02);
}

/** เต็มจอแล้วช่องภาพใหญ่ขึ้น สลับไฟล์แล้วยังไม่ขยับ Esc กลับมา */
async function full(t) {
  await shown(t);
  await t.eva(() => (window.__fullDry = () => {}));
  const small = await t.box(C.view);
  await press(t, "[data-cmp-full]");
  await t.page.waitForTimeout(120);
  const big = await t.box(C.view);
  t.check("เต็มจอแล้วช่องภาพใหญ่ขึ้น", big.width * big.height > small.width * small.height * 1.3, [small, big]);
  t.check("เต็มจอแล้วภาพอยู่ชิดขอบจอ ไม่เหลือเมนู", big.x < 2 && big.width > t.width - 4, big);
  const first = await see(t);
  await t.page.mouse.click(...(await spot(t, 0.05, 0.12)));
  await shown(t);
  const second = await see(t),
    { moved, dots } = compare(first, second);
  t.check("เต็มจอ กดที่รูปสลับไฟล์ จุดเดิมไม่ขยับ", second.at.files[0] !== first.at.files[0] && moved < 0.02 && !dots, {
    moved,
    dots,
  });
  await t.shot("เต็มจอ");
  await t.page.keyboard.press("Escape");
  await t.page.waitForTimeout(120);
  const back = await t.box(C.view);
  t.same("Esc แล้วกลับขนาดเดิม", [back.width, back.height], [small.width, small.height]);
}

const three = FOUR.slice(0, 3),
  two = FOUR.slice(0, 2);
export const modeScenes = [
  { name: "วางข้างกันสอง", open: opener(two, { at }), run: beside(two) },
  { name: "วางข้างกันสาม", open: opener(three, { at }), run: beside(three) },
  { name: "วางข้างกันสี่", open: opener(FOUR, { at }), run: beside(FOUR) },
  dense(1.25, { name: "วางข้างกันสี่", open: opener(FOUR, { at }), run: beside(FOUR) }),
  { name: "เส้นแบ่ง", open: opener(two, { at }), run: wipe },
  dense(1.5, { name: "เส้นแบ่ง", open: opener(two, { at }), run: wipe }),
  { name: "จุดต่าง", open: opener(two, { at }), run: diff },
  { name: "เกลี่ยพิกเซล", open: opener(two, { at }), run: smooth },
  { name: "เต็มจอ", open: opener(two, { at }), run: full },
];
