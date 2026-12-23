// ฉากของ check-scene-page.mjs ส่วนเส้นเวลา ลาก ดูด ซูม เลื่อน (BUGS ข้อ 1112 · ข้อตกลง 2.2 หัวข้อ 2)
import { SP, at, changed, drag, lastSet, middle, pick, seen } from "./page-kit.mjs";
import { kinds } from "./sim.mjs";

export async function dragging(t) {
  await pick(t, "named");
  await t.one(SP.fit("scene")).click();
  await drag(t, SP.edge("in"), 60, { hold: "Alt", stay: true });
  const mid = await seen(t);
  await t.shot("ลากปลาย");
  const before = (await t.calls("scene_set")).length;
  await t.page.mouse.up();
  await t.page.keyboard.up("Alt");
  await t.sent("scene_set", before + 1);
  const { change } = await lastSet(t);
  t.check("ลากปลายเริ่มไปขวา เฟรมเริ่มมากขึ้น ปลายจบเท่าเดิม", change.frames[0] > 240 && change.frames[1] === 719, change);
  t.check("ปลายลงที่ขอบเฟรมพอดี", Math.abs(change.from - at(change.frames[0])) < 0.0011, change);
  t.check("ระหว่างลาก ภาพใหญ่เป็นเฟรมเดียวกับเลขบนจอ", mid.ภาพ === null || Math.abs(mid.ภาพ - mid.เลข) <= 1, mid);
  t.check(
    "หยุดลากแล้วเลขบนจอคือเฟรมที่บันทึก",
    await t.until(
      ([css, n]) => Number(document.querySelector(css).textContent.replace(/[^\d]/g, "")) === n,
      [SP.frame, change.frames[0]],
    ),
    await seen(t),
  );
  t.check(
    "หยุดลากแล้วภาพตรงกับเลขบนจอ",
    await t.until(
      ([stage, n]) => {
        const img = document.querySelector(`${stage} img`);
        return !img || !img.src.includes("data-frame") || window.__scene.frameOf(img.src) === n;
      },
      [SP.stage, change.frames[0]],
    ),
    await seen(t),
  );

  // เลิกทำด้วย Ctrl+Z ทีละขั้น
  await changed(t, () => drag(t, SP.edge("out"), -50, { hold: "Alt" }));
  await changed(t, () => t.page.keyboard.press("Control+z"));
  t.same("Ctrl+Z ครั้งแรกคืนปลายจบ", (await t.list()).find((s) => s.id === "named").frames, [change.frames[0], 719]);
  await changed(t, () => t.page.keyboard.press("Control+z"));
  t.same("Ctrl+Z ครั้งที่สองคืนปลายเริ่ม", (await t.list()).find((s) => s.id === "named").frames, [240, 719]);

  // Esc ระหว่างลากไม่บันทึก
  const calm = (await t.calls("scene_set")).length;
  await drag(t, SP.edge("in"), 40, { hold: "Alt", stay: true });
  await t.page.keyboard.press("Escape");
  await t.page.mouse.up();
  await t.page.keyboard.up("Alt");
  await t.page.waitForTimeout(150);
  t.same("Esc ระหว่างลาก กลับที่เดิม ไม่บันทึก", (await t.calls("scene_set")).length, calm);

  // ลากเลยปลายอีกข้าง เหลืออย่างน้อยหนึ่งเฟรม
  const far = await changed(t, () => drag(t, SP.edge("in"), 2000, { hold: "Alt", steps: 25 }));
  t.check("ลากปลายเริ่มเลยปลายจบ เหลืออย่างน้อยหนึ่งเฟรม", far.change.frames[0] <= far.change.frames[1], far.change);
}

export async function nudging(t) {
  await pick(t, "named");
  await t.one(SP.fit("scene")).click();
  await t.one(SP.edge("in")).click();
  t.same(
    "ลูกศรขวาขยับปลายที่เลือกหนึ่งเฟรม",
    (await changed(t, () => t.page.keyboard.press("ArrowRight"))).change.frames,
    [241, 719],
  );
  t.same(
    "Shift กับลูกศรขยับสิบเฟรม",
    (await changed(t, () => t.page.keyboard.press("Shift+ArrowRight"))).change.frames,
    [251, 719],
  );
}

/** ลากปลายเริ่มของ over ไปใกล้ปลายของ bare · ไม่กด Alt ต้องดูดเข้าพอดี กด Alt ต้องไม่ดูด */
export async function snapping(t) {
  await pick(t, "over");
  await t.one(SP.fit("scene")).click();
  await t.drawn();
  const [a, b] = [await t.box(SP.edge("in")), await t.box(SP.edge("out"))],
    perFrame = (middle(b) - middle(a)) / 300,
    by = 100 * perFrame + 5;
  t.check("ฉากนี้แล้วเห็นปลายทั้งสองข้าง", perFrame > 0.5, perFrame);
  await drag(t, SP.edge("in"), by, { stay: true });
  t.check(
    "ใกล้ปลายฉากข้างเคียงแล้วบอกว่าดูดอยู่",
    await t.until((css) => document.querySelector(css)?.dataset.snap !== undefined, SP.edge("in")),
  );
  await t.shot("ดูดเข้าปลายฉากข้างเคียง");
  const kept = await changed(t, () => t.page.mouse.up());
  t.same("ปล่อยแล้วปลายอยู่ที่ปลายฉากข้างเคียงพอดี", kept.change.frames, [1100, 1299]);
  await changed(t, () => t.page.keyboard.press("Control+z"));
  await t.one(SP.fit("scene")).click();
  await t.drawn();
  const free = await changed(t, () => drag(t, SP.edge("in"), by, { hold: "Alt" }));
  t.check("กด Alt แล้วไม่ดูด อยู่ตรงที่ลาก", free.change.frames[0] > 1100 && free.change.frames[0] < 1110, free.change);
}

/** เลขเฟรมบนจอ รอจนเป็นเลขนี้ */
const arrives = (t, n) =>
  t.until(([css, n]) => Number(document.querySelector(css).textContent.replace(/[^\d]/g, "")) === n, [SP.frame, n]);

/** ตั้งจุดเริ่มกับจบในหน้านี้แล้วจำเป็นฉากใหม่ · ภาพอยู่นอกฉากที่เลือก ฉากเดิมต้องไม่ถูกแก้ */
export async function another(t) {
  await pick(t, "last");
  const same = await t.able("[data-sp-keep]");
  t.check("ช่วงนี้จำไว้แล้ว ปุ่มจำเป็นฉากใหม่กดไม่ได้และบอกเหตุ", !same.on && same.why.length > 5, same);
  for (let i = 0; i < 20; i++) await t.one("[data-sp-prev]").click();
  t.check("ถอยยี่สิบเฟรม เลขบนจอลดลงยี่สิบ", await arrives(t, 3480), await seen(t));
  await t.one("[data-sp-in]").click();
  for (let i = 0; i < 6; i++) await t.one("[data-sp-next]").click();
  await arrives(t, 3486);
  await t.one("[data-sp-out]").click();
  t.same("ฉากที่เลือกไว้เดิมไม่ถูกแก้", (await t.list()).find((s) => s.id === "last").frames, [3500, 3599]);
  await t.shot("ช่วงใหม่ก่อนจำ");
  await t.one("[data-sp-keep]").click();
  const { frames, from, to } = await t.sent("scene_add");
  t.same("จำเป็นฉากใหม่ตามจุดที่ตั้ง", frames, [3480, 3486]);
  t.check("เวลาจบคือเวลาเริ่มของเฟรมถัดจากเฟรมสุดท้าย", Math.abs(to - from - at(7)) < 0.0015, { from, to });
  t.check("ฉากใหม่ขึ้นในรายชื่อ", await t.until((n) => document.querySelectorAll("[data-sp-row]").length === n, 7));
}

export async function zooming(t) {
  const width = () => t.box(SP.window).then((b) => b.width),
    strip = await t.box(SP.strip);
  await t.one(SP.fit("all")).click();
  await t.drawn();
  const all = await width();
  await t.page.mouse.move(strip.x + strip.width * 0.3, strip.y + strip.height / 2);
  await t.page.mouse.wheel(0, -600);
  await t.drawn();
  t.check("ล้อเมาส์ขึ้นแล้วซูมเข้า กรอบบนเส้นทั้งเรื่องแคบลง", (await width()) < all, [all, await width()]);
  await t.one(SP.fit("frame")).click();
  await t.drawn();
  await t.shot("ซูมทีละเฟรม");
  t.check("ทีละเฟรม กรอบแคบสุดแต่ยังเห็น", (await width()) >= 2, await width());
  await t.one(SP.fit("all")).click();
  await t.drawn();
  t.check("กดทั้งเรื่องแล้วกลับมากว้างเท่าเดิม", Math.abs((await width()) - all) < 1.5, [all, await width()]);
}

/** ลากกรอบบนเส้นทั้งเรื่อง กับ Shift ล้อเมาส์ เลื่อนช่วงที่เห็น ไม่เปลี่ยนความกว้าง */
export async function panning(t) {
  await pick(t, "named");
  await t.one(SP.fit("scene")).click();
  await t.drawn();
  const before = await t.box(SP.window);
  await drag(t, SP.window, 120);
  const after = await t.box(SP.window);
  t.check("ลากกรอบแล้วเลื่อนตามเมาส์", Math.abs(after.x - before.x - 120) < 3, [before, after]);
  t.check("ลากกรอบแล้วไม่ซูม", Math.abs(after.width - before.width) < 1, [before.width, after.width]);
  const strip = await t.box(SP.strip);
  await t.page.mouse.move(middle(strip), strip.y + strip.height / 2);
  await t.page.keyboard.down("Shift");
  await t.page.mouse.wheel(0, 400);
  await t.page.keyboard.up("Shift");
  await t.drawn();
  const wheeled = await t.box(SP.window);
  t.check("Shift กับล้อเมาส์เลื่อนไปทางขวา ไม่ซูม", wheeled.x > after.x && Math.abs(wheeled.width - after.width) < 1, [
    after,
    wheeled,
  ]);
}

/** เวลาต่อเฟรมตอนหมุนล้อซูมเข้าแล้วออก มิลลิวินาที ตัวที่เก้าในสิบ */
/** เวลาที่หน้าจอใช้คิดและวาดต่อหนึ่งจังหวะล้อเมาส์ หน่วยมิลลิวินาที
 * นับเวลาซีพียูของหน้า ไม่ใช่ระยะห่างของเฟรม เครื่องว่างหรือทำงานหนักได้เลขเดียวกัน */
async function zoomCost(t) {
  const cdp = await t.page.context().newCDPSession(t.page);
  await cdp.send("Performance.setTimeDomain", { timeDomain: "threadTicks" });
  await cdp.send("Performance.enable");
  const spent = async () =>
    (await cdp.send("Performance.getMetrics")).metrics.find((m) => m.name === "TaskDuration").value;
  const start = await spent();
  const turns = await wheel(t);
  const cost = ((await spent()) - start) * 1000;
  await cdp.detach();
  return cost / turns;
}
const wheel = (t) =>
  t.eva(async (css) => {
    const e = document.querySelector(css),
      r = e.getBoundingClientRect(),
      turns = 90;
    for (let i = 0; i < turns; i++) {
      e.dispatchEvent(
        new WheelEvent("wheel", {
          bubbles: true,
          cancelable: true,
          deltaY: i < 45 ? -60 : 60,
          clientX: r.x + r.width / 2,
          clientY: r.y + r.height / 2,
        }),
      );
      await new Promise(requestAnimationFrame);
    }
    return turns;
  }, SP.strip);

export async function crowd(t) {
  const rows = await t.until(() => {
    const n = document.querySelectorAll("[data-sp-row]").length;
    return n > 0 && n < 120;
  });
  t.check("ห้าร้อยฉาก วาดเฉพาะแถวใกล้จอ", rows, await t.eva(() => document.querySelectorAll("[data-sp-row]").length));
  // แต่ละแถวเป็นชั้นของตัวเองแล้วตัวเฝ้าภาพของตัวเล่นไล่ทุกแถว ช้าเป็นบางเครื่อง วัดเวลาอย่างเดียวจับไม่ได้ทุกครั้ง
  const far = await t.eva(() => getComputedStyle(document.querySelector("[data-far]")).contain);
  t.same("แถวไกลจอไม่เป็นชั้นของตัวเอง", far, "none");
  const strip = await t.box(SP.strip);
  await t.page.mouse.move(strip.x + strip.width / 2, strip.y + strip.height / 2);
  // หน้าที่เพิ่งเปิดยังโหลดภาพเล็กกับโค้ดอยู่ รอบแรกไม่นับ · เทียบกับหกฉากในหน้าเดียวกัน เครื่องที่ทำงานหนักช้าทั้งสองแบบ
  await zoomCost(t);
  const first = await zoomCost(t);
  await t.eva((few) => window.__scene.load(few), kinds());
  await t.until(() => document.querySelectorAll("[data-sp-block]").length === 6);
  const few = await zoomCost(t);
  await t.eva(() => window.__scene.many(500));
  await t.until(() => document.querySelectorAll("[data-sp-block]").length > 100);
  const many = Math.min(first, await zoomCost(t));
  t.check("ห้าร้อยฉากแล้วซูมไม่ช้ากว่าหกฉาก", many <= few * 1.6, { many, few, first });
}
