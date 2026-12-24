// ฉากของไฟล์ในหน้าเทียบเฟรม จับคู่ เลื่อนเอง ขนาดไม่เท่า HDR ไฟล์หาย เปลี่ยนต้นฉบับ (แผน encode ชั้น 4.1)
import { compare, exact, fileOf } from "./eye.mjs";
import { C, colorOf, linked, onScreen, opener, pathOf, press, said, see, sees, shown } from "./page-kit.mjs";

const AT = 500,
  FRAME = AT * 24;
const sures = (t) => t.eva(() => [...document.querySelectorAll("[data-cmp-file]")].map((e) => e.dataset.sure));
const notes = (t) => said(t, C.note());
const frameOf = async (t, n) => {
  await press(t, C.pick(n));
  return (await onScreen(t))[0]?.frame ?? null;
};

/** ไฟล์ของเจ้าอื่นหาให้เอง ระหว่างหาบอกว่ากำลังหา หาไม่เจอบอกเหตุผลแล้วกดหาใหม่ได้ */
async function matching(t) {
  t.check(
    "ระหว่างหาเฟรมที่ตรงกัน บอกว่ากำลังหา",
    await t.until(() => !!document.querySelector("[data-cmp-matching]"), null, 2500),
  );
  await linked(t);
  await shown(t);
  const asked = (await t.calls("cmp_match")).map((c) => c.args.path);
  t.same("หาเฉพาะไฟล์ที่ยังไม่รู้ระยะ ไฟล์ละครั้ง", asked.sort(), ["web", "tv", "stranger"].map(pathOf).sort());
  t.same("ป้ายที่มาของการจับคู่", (await sures(t)).slice(1), ["matched", "matched", "none"]);
  t.same("สองไฟล์ที่หาเจอ เป็นเฟรมเดียวกับต้นฉบับ", [await frameOf(t, 2), await frameOf(t, 3)], [FRAME, FRAME]);
  await press(t, C.pick(4));
  t.check("ไฟล์ที่หาไม่เจอ บอกบนภาพว่าอาจไม่ตรง", /ไม่ตรง/.test(await notes(t)), await notes(t));
  const why = await t.one(C.in(4, "[data-cmp-match]")).getAttribute("title");
  t.check("ชี้แล้วเห็นเหตุผลที่หาไม่เจอ", /ระยะไม่ตรงกัน/.test(why), why);
  await t.shot("จับคู่ไม่ได้");
  await t.one(C.in(4, "[data-cmp-match]")).click();
  t.check("กดหาอีกครั้งแล้วส่งคำสั่งใหม่", (await t.sent("cmp_match", 4)).path === pathOf("stranger"));
}

/** เลื่อนเองทีละเฟรม ไฟล์อื่นไม่ขยับ กดจำแล้วเปิดใหม่ยังจำอยู่ */
async function shifting(t) {
  await linked(t);
  await shown(t);
  await press(t, C.in(2, C.shift(1)));
  t.same("เลื่อนไปข้างหน้าหนึ่งเฟรม", await frameOf(t, 2), FRAME + 1);
  for (let i = 0; i < 3; i++) await press(t, C.in(2, C.shift(-1)));
  t.same("เลื่อนกลับสามเฟรม", await frameOf(t, 2), FRAME - 2);
  t.same("ต้นฉบับกับไฟล์อื่นอยู่ที่เดิม", [await frameOf(t, 1), await frameOf(t, 3)], [FRAME, FRAME]);
  t.same("ป้ายเป็นเลื่อนเอง", (await sures(t))[1], "manual");
  t.same("เลื่อนแล้วยังไม่ได้จำ ปุ่มจำชวนให้กด", (await t.able(C.in(2, "[data-cmp-keep]"))).on, true);
  await t.one(C.in(2, "[data-cmp-keep]")).click();
  const { base, path, offset } = await t.sent("cmp_keep");
  t.same("จำคู่ของต้นฉบับกับไฟล์นี้", [base, path], ["main", "web"].map(pathOf));
  // ไฟล์แสดงเฟรมก่อนหน้าสองเฟรม เวลาในไฟล์น้อยลง ระยะที่บวกจึงมากขึ้น
  t.check("ระยะที่จำตรงกับที่เลื่อน", Math.abs(offset - (37 + 2) / 24) < 1e-6, offset);
  t.check(
    "จำแล้วปุ่มบอกว่าจำแล้ว",
    await t.until((css) => document.querySelector(css)?.dataset.cmpKeep === "kept", C.in(2, "[data-cmp-keep]")),
  );
  await t.eva((req) => window.__cmp.go(req), { files: ["main", "web"].map((k) => ({ path: pathOf(k) })), at: AT });
  await t.until(() => document.querySelectorAll("[data-cmp-file]").length === 2);
  await shown(t);
  t.same("เปิดคู่เดิมอีกครั้ง ใช้ระยะที่จำไว้", [await frameOf(t, 2), (await sures(t))[1]], [FRAME - 2, "manual"]);
}

/** ขนาดไม่เท่า กับ HDR ภาพถูกปรับแล้วต้องบอกบนภาพ ขนาดจริงของไฟล์ยังเห็น */
async function sizes(t) {
  await linked(t);
  await shown(t);
  const cases = [
    [1, null, "1920 × 1080"],
    [2, /ขยาย.*1280 × 720.*1920 × 1080/, "1280 × 720"],
    [3, /ย่อ.*3840 × 2160.*HDR10/, "3840 × 2160"],
    [4, /ป้าย.*HDR.*ธรรมดา/, "1920 × 1080"],
  ];
  for (const [n, want, real] of cases) {
    await press(t, C.pick(n));
    const said = await notes(t);
    t.check(`ไฟล์ ${n} ${want ? "บอกว่าทำอะไรกับภาพ" : "ไม่ได้ปรับภาพ ไม่มีป้าย"}`, want ? want.test(said) : !said, said);
    t.check(
      `ไฟล์ ${n} บอกขนาดจริงของไฟล์`,
      (await t.text("[data-cmp-cap]")).includes(real),
      await t.text("[data-cmp-cap]"),
    );
    await t.shot(`ขนาดไม่เท่า ${n}`);
  }
  // เปลี่ยนต้นฉบับเป็นไฟล์ 4K ทุกภาพต้องเท่าไฟล์นั้น 100% ยังเป็นหนึ่งต่อหนึ่ง
  await t.one(C.in(3, "[data-cmp-base]")).click();
  await linked(t);
  await shown(t);
  await press(t, C.zoom("real"));
  const flips = [];
  for (const n of [1, 2, 3]) {
    await press(t, C.pick(n));
    flips.push(await see(t));
  }
  t.check(
    "ต้นฉบับ 4K ขนาดจริงเป็นหนึ่งต่อหนึ่ง",
    flips.every((x) => Math.abs(x.at.s - 2) < 0.004),
    flips.map((x) => x.at.s),
  );
  const url = await t.eva((css) => document.querySelector(css).src, C.img),
    sharp = exact(flips[2], await fileOf(t.page, url));
  t.check("ต้นฉบับ 4K ตรงกับไฟล์ภาพทุกจุด", sharp.seen > 1 && sharp.same === sharp.seen, sharp);
  const moves = flips.slice(1).map((x) => compare(flips[0], x));
  t.check(
    "ต้นฉบับ 4K สลับแล้วจุดเดิมไม่ขยับ",
    moves.every((m) => m.pairs && m.moved < 0.02 && !m.dots),
    moves,
  );
  await press(t, C.pick(1));
  t.check("ไฟล์เดิมที่เล็กกว่าต้นฉบับใหม่ บอกว่าขยาย", /ขยาย.*3840 × 2160/.test(await notes(t)), await notes(t));
}

/** ชนิดเฟรมไม่เหมือนกันต้องเตือน เหมือนกันแล้วไม่เตือน */
async function fairness(t) {
  await shown(t);
  t.check("เฟรมคนละชนิด บอกว่าเทียบกันไม่ยุติธรรม", /ไม่ยุติธรรม/.test(await t.text("[data-cmp-fair]")));
  t.same("บอกว่าเป็นชนิดไหน", await t.one("[data-cmp-fair]").getAttribute("data-cmp-fair"), "IB");
  await t.shot("เฟรมคนละชนิด", C.view);
  await t.eva(() => (window.__cmp.types = Object.fromEntries(window.__cmp.files.map((f) => [f.path, "P"]))));
  await press(t, C.step(1));
  t.same("ชนิดเดียวกันแล้วไม่เตือน", await t.count("[data-cmp-fair]"), 0);
}

/** ไฟล์หายกลางทาง บอกเฉพาะไฟล์นั้น ไฟล์อื่นดูต่อได้ กลับมาแล้วกดลองใหม่ได้ */
async function missing(t) {
  await shown(t);
  await t.eva((path) => window.__cmp.gone.push(path), pathOf("x265"));
  await t.until((css) => document.querySelectorAll(css).length > 5, C.frame());
  await press(t, C.frame(3));
  t.same(
    "ไฟล์อื่นยังได้ภาพเฟรมใหม่",
    (await onScreen(t)).map((x) => x.key),
    [colorOf("main")],
  );
  await t.one(C.pick(2)).click();
  t.check("กดไปไฟล์ที่หาย เห็นเหตุผล", await sees(t, "[data-cmp-fault]", /หาไฟล์ไม่เจอ/));
  t.same("ไม่เอาภาพของไฟล์อื่นมาแทน", (await onScreen(t)).length, 0);
  await t.shot("ไฟล์หาย");
  await press(t, C.pick(3));
  t.same("กดไปไฟล์อื่นได้ต่อ", (await onScreen(t))[0]?.key, colorOf("small"));
  await t.eva(() => (window.__cmp.gone = []));
  await t.one(C.pick(2)).click();
  await t.one("[data-cmp-again]").click();
  await shown(t);
  t.same("ไฟล์กลับมาแล้วกดลองใหม่ ได้ภาพ", (await onScreen(t))[0]?.key, colorOf("x265"));
}

/** คลิปที่ตัดมามีแค่ช่วงเดียว นอกช่วงบอกว่าไม่มีเฟรมนี้ ในช่วงตรงกัน */
async function clip(t) {
  await shown(t);
  await t.one(C.pick(2)).click();
  t.check("เฟรมนอกช่วงของคลิป บอกว่าอยู่นอกช่วง", await sees(t, "[data-cmp-fault]", /นอกช่วง/));
  await t.one("[data-cmp-time]").fill("10:12");
  await press(t, "[data-cmp-addtime]");
  t.same("เฟรมในช่วง ตรงกับต้นฉบับโดยไม่ต้องหา", [await frameOf(t, 1), await frameOf(t, 2)], [612 * 24, 612 * 24]);
  t.same("ไม่ได้สั่งหาเฟรม", (await t.calls("cmp_match")).length, 0);
}

export const fileScenes = [
  { name: "จับคู่", open: opener(["main", "web", "tv", "stranger"], { at: AT, matchMs: 500 }), run: matching },
  { name: "เลื่อนเอง", open: opener(["main", "web", "tv"], { at: AT }), run: shifting },
  { name: "ขนาดกับ HDR", open: opener(["main", "small", "hdr", "fakehdr"], { at: AT }), run: sizes },
  {
    name: "ชนิดเฟรม",
    open: opener(["main", "x265"], { at: AT, types: { [pathOf("main")]: "I", [pathOf("x265")]: "B" } }),
    run: fairness,
  },
  { name: "ไฟล์หาย", open: opener(["main", "x265", "small"], { at: AT }), run: missing },
  { name: "คลิปที่ตัด", open: opener(["main", "cut"], { at: 48 }), run: clip },
];
