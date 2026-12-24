// ฉากของ check-scene-join.mjs ส่วนตัดฉากเป็นไฟล์ (ข้อตกลง 2.5 หัวข้อ 1) · เลขที่ถูกมาจาก window.__join.truth ไม่ใช่จากที่หน้าจอได้รับ
import {
  CUT,
  SC,
  SP,
  choose,
  chosen,
  close,
  earlySaid,
  follow,
  framesSaid,
  hidden,
  openCut,
  planned,
  progress,
  said,
  says,
  until,
  visible,
} from "./kit.mjs";

const go = (t) => t.one(`${CUT} ${SC.go}`).click();
const truth = (t, id) => t.eva((id) => window.__join.truth(id), id);
const hold = (t, at) => t.eva((at) => (window.__join.hold = at), at);

/** ทุกฉาก สองวิธี เลขก่อนกดตรงกับที่จะได้ */
async function numbers(t) {
  for (const s of (await t.list()).filter((s) => s.title.startsWith("ดาวเหนือ"))) {
    const name = s.name.slice(0, 12) || s.id,
      { early, frames } = await truth(t, s.id);
    await openCut(t, s.id);
    await planned(t, CUT);
    await choose(t, CUT, "copy");
    t.same(`${name} ไม่เข้ารหัสใหม่ บอกจำนวนเฟรม`, await framesSaid(t, `${CUT} ${SC.frames}`), frames);
    const told = await earlySaid(t, CUT);
    t.check(`${name} บอกว่าเริ่มเร็วขึ้นกี่วินาที`, early ? told !== null && Math.abs(told - early) < 0.06 : !told, {
      บนจอ: told,
      ต้องเป็น: early,
    });
    if (s.id === "tiny") await t.shot("ตัด ไม่เข้ารหัสใหม่");
    await choose(t, CUT, "encode");
    t.same(`${name} เข้ารหัสใหม่ เฟรมเท่ากับฉาก`, await framesSaid(t, `${CUT} ${SC.frames}`), s.frames[1] - s.frames[0] + 1);
    t.same(`${name} เข้ารหัสใหม่ ไม่ได้เริ่มเร็วขึ้น`, await earlySaid(t, CUT), null);
    if (s.id === "tiny") await t.shot("ตัด เข้ารหัสใหม่");
    await close(t, CUT);
  }
  t.same("เปิดดูอย่างเดียว ยังไม่ได้ตัด", (await t.calls("scene_cut")).length, 0);
}

async function copying(t) {
  const mark = () => t.eva((css) => document.querySelector(css).innerHTML, SP.row("tiny")),
    before = await mark();
  await openCut(t, "tiny");
  await planned(t, CUT);
  await choose(t, CUT, "copy");
  await hold(t, 0.4);
  await go(t);
  t.check("ระหว่างทำมีปุ่มหยุด", await visible(t, `${CUT} ${SC.stop}`));
  t.check("บอกความคืบหน้า 40%", await progress(t, CUT, 40), await said(t, CUT));
  t.check("ระหว่างทำกดตัดซ้ำไม่ได้", !(await t.count(`${CUT} ${SC.go}`)) || !(await t.able(`${CUT} ${SC.go}`)).on);
  await t.shot("ตัด กำลังทำ");
  await hold(t, null);
  t.check("เสร็จแล้วบอก", await visible(t, `${CUT} ${SC.saved}`));
  const { id, copy } = await t.sent("scene_cut");
  t.same("ส่งฉากที่เลือกแบบไม่เข้ารหัสใหม่", [id, copy], ["tiny", true]);
  const [file] = await t.eva(() => window.__join.disk());
  t.same("เฟรมในไฟล์เท่ากับที่บอกหลังตัด", await framesSaid(t, `${CUT} ${SC.saved}`), file.frames);
  t.check("เสร็จแล้วมีทางไปดูไฟล์", (await t.count(`${CUT} ${SC.saved} button`)) > 0);
  t.same("ไม่มีข้อผิดพลาดค้าง", await said(t, `${CUT} ${SC.error}`), "");
  await t.shot("ตัด เสร็จแล้ว");
  await close(t, CUT);
  t.check(
    "แถวของฉากบอกว่ามีไฟล์แล้ว",
    await until(t, ([css, was]) => document.querySelector(css).innerHTML !== was, [SP.row("tiny"), before]),
  );
}

async function queued(t) {
  const s = (await t.list()).find((x) => x.id === "bare");
  await openCut(t, "bare");
  await choose(t, CUT, "encode");
  await go(t);
  const { copy, job } = await t.sent("scene_cut");
  t.same("ส่งแบบเข้ารหัสใหม่", copy, false);
  t.same("ช่วงที่ตัดคือช่วงของฉากพอดี", job?.cut, [s.from, s.to]);
  t.check("ส่งไฟล์หนังกับค่าที่จะใช้", job?.src === s.file.path && !!job.spec?.video?.encoder, job);
  t.check("บอกว่าไปอยู่ในคิว", await says(t, `${CUT} ${SC.saved}`, /คิว/), await said(t, CUT));
  const item = await t.eva(() => window.__enc.queue.items.at(-1));
  t.same("ในคิวมีช่วงที่ตัดครบ", item?.job.cut, [s.from, s.to]);
  await t.shot("ตัด เข้าคิวแล้ว");
  if (!(await follow(t, `${CUT} ${SC.saved} button`, "ปุ่มไปที่คิว"))) return;
  t.check(
    "กดแล้วไปหน้า encode เห็นเรื่องนี้",
    await until(
      t,
      (id) => !!document.querySelector(`[data-encodepage] [data-enc-row="${id}"]`)?.checkVisibility(),
      item?.id,
    ),
  );
}

async function stopping(t) {
  await openCut(t, "tiny");
  await planned(t, CUT);
  await choose(t, CUT, "copy");
  await hold(t, 0.4);
  await go(t);
  await visible(t, `${CUT} ${SC.stop}`);
  await t.one(`${CUT} ${SC.stop}`).click();
  t.check(
    "กดหยุดแล้วงานหยุดจริง",
    await until(t, () => window.__scene.calls.some((c) => c.cmd === "scene_cut" && c.ok === false)),
  );
  t.check(
    "กลับมากดตัดได้อีก",
    await until(
      t,
      (css) => document.querySelector(css)?.checkVisibility() && document.querySelector(css).ariaDisabled !== "true",
      `${CUT} ${SC.go}`,
    ),
  );
  t.same("หยุดเองไม่ใช่ข้อผิดพลาด", await said(t, `${CUT} ${SC.error}`), "");
  t.same("ไม่บอกว่าเสร็จ", await said(t, `${CUT} ${SC.saved}`), "");
  t.same("ไม่มีไฟล์ค้าง", await t.eva(() => [window.__join.temp, window.__join.disk().length]), [null, 0]);
}

/** ทำไม่สำเร็จ บอกเหตุแล้วลองใหม่ได้ */
async function vanishing(t) {
  await openCut(t, "tiny");
  await planned(t, CUT);
  await choose(t, CUT, "copy");
  await t.eva(() => (window.__join.vanish = 0.5));
  await go(t);
  t.check("หนังหายกลางทาง บอกเหตุ", await says(t, `${CUT} ${SC.error}`, /ไดรฟ์ถูกถอด/), await said(t, CUT));
  t.same("ไม่บอกว่าเสร็จ", await said(t, `${CUT} ${SC.saved}`), "");
  await t.shot("ตัด หนังหายกลางทาง");
  await t.eva(() => (window.__join.vanish = null));
  await go(t);
  t.check("ลองใหม่แล้วเสร็จ", await visible(t, `${CUT} ${SC.saved}`));
  t.same("ข้อผิดพลาดเดิมหายไป", await said(t, `${CUT} ${SC.error}`), "");
}

async function refused(t) {
  await openCut(t, "tiny");
  await planned(t, CUT);
  t.check("ตัดตรง ๆ ไม่ได้ บอกเหตุบนจอ", await says(t, `${CUT} ${SC.why}`, /ไม่มีคีย์เฟรมให้เริ่ม/), await said(t, CUT));
  const { on, why } = await t.able(`${CUT} ${SC.how("copy")}`);
  t.check("ปุ่มไม่เข้ารหัสใหม่กดไม่ได้และบอกเหตุ", !on && why.length > 5, { on, why });
  t.same("เลือกเข้ารหัสใหม่ให้แล้ว", await chosen(t, CUT), "encode");
  await t.shot("ตัด ไม่มีคีย์เฟรม");
}

/** จบตรงเฟรมที่เลือกไม่ได้ ต้องบอกก่อนกดเหมือนตอนเริ่มเร็วขึ้น */
async function lateEnd(t) {
  await openCut(t, "over");
  await planned(t, CUT);
  await choose(t, CUT, "copy");
  const { frames } = await truth(t, "over");
  t.same("เฟรมที่บอกรวมส่วนที่จบช้าลง", await framesSaid(t, `${CUT} ${SC.frames}`), frames);
  t.check("บอกว่าจบช้าลง 2 เฟรม", /ช้า.*\b2 เฟรม/.test(await said(t, `${CUT} ${SC.late}`)), await said(t, CUT));
  await t.shot("ตัด จบช้าลง");
  await choose(t, CUT, "encode");
  t.same("เข้ารหัสใหม่จบตรงเฟรม ไม่บอก", await said(t, `${CUT} ${SC.late}`), "");
}

/** ยังไม่รู้ว่าจะได้อะไร ห้ามให้กด · คำตอบของฉากก่อนมาทีหลังห้ามทับ */
async function waiting(t) {
  await openCut(t, "tiny");
  const { on, why } = await t.able(`${CUT} ${SC.go}`);
  t.check("ยังไม่รู้ผล กดตัดไม่ได้และบอกเหตุ", !on && why.length > 5, { on, why });
  t.same("ยังไม่รู้ผล ไม่ขึ้นเลขลอย ๆ", await framesSaid(t, `${CUT} ${SC.frames}`), null);
  await t.shot("ตัด กำลังดูไฟล์");
  await close(t, CUT);
  await t.eva(() => (window.__join.wait = { scene_cut_plan: "tiny" }));
  await openCut(t, "named");
  await planned(t, CUT);
  await t.eva(() => (window.__join.wait = {}));
  await until(t, () => window.__scene.calls.filter((c) => c.cmd === "scene_cut_plan").every((c) => c.ok !== null));
  await t.drawn();
  await choose(t, CUT, "copy");
  t.same(
    "คำตอบของฉากก่อนไม่ทับฉากที่เปิดอยู่",
    [await framesSaid(t, `${CUT} ${SC.frames}`), await earlySaid(t, CUT)],
    [480, null],
  );
}

async function planFails(t) {
  await openCut(t, "tiny");
  t.check("ดูไฟล์ไม่ได้ บอกเหตุ", await says(t, CUT, /ตารางเฟรมไม่ได้/), await said(t, CUT));
  await t.shot("ตัด ดูไฟล์ไม่ได้");
}

/** ลบฉากที่ตัดเป็นไฟล์แล้ว ถามก่อน ไฟล์อยู่ต่อเว้นแต่ติ๊กเอง (ร.14.17.5) */
async function removing(t) {
  const cut = (id) =>
      t.eva(
        (id) => window.__TAURI_INTERNALS__.invoke("scene_cut", { id, copy: true, job: null }).then((f) => f.path),
        id,
      ),
    [kept, thrown] = [await cut("tiny"), await cut("over")],
    ask = async (id) => {
      await t.one(SP.row(id)).click();
      await until(t, (id) => document.querySelector("[data-scenepage]").dataset.spSel === id, id);
      await t.one("[data-sp-remove]").click();
      if (!(await visible(t, "[data-sp-remove-go]"))) throw new Error("ลบฉากที่มีไฟล์แล้วไม่ถาม");
    };
  await ask("tiny");
  const box = t.one("[data-sc-trash]"),
    ticked = () => box.evaluate((e) => (e.matches("input") ? e.checked : e.ariaChecked === "true"));
  t.same("ช่องส่งไฟล์ลงถังขยะปิดไว้ก่อน", await ticked(), false);
  await t.shot("ลบฉากที่มีไฟล์");
  await t.one("[data-sp-remove-go]").click();
  t.check("ไม่ติ๊ก ไม่ส่งไฟล์ลงถังขยะ", !(await t.sent("scene_remove")).trash);
  await hidden(t, "[data-sp-remove-go]");
  await ask("over");
  await box.click();
  t.same("ติ๊กแล้วเปิด", await ticked(), true);
  await t.one("[data-sp-remove-go]").click();
  await t.sent("scene_remove", 2);
  t.same(
    "ไฟล์ของฉากที่ติ๊กลงถังขยะ อีกไฟล์ยังอยู่",
    await t.eva(() => [window.__join.trash, window.__join.disk().map((f) => f.path)]),
    [[thrown], [kept]],
  );
}

const wait = (what) => ({ sim: { wait: { [what]: true } } });
export const cutScenes = [
  { name: "ตัด เลขก่อนกด", run: numbers },
  { name: "ตัด ไม่เข้ารหัสใหม่", run: copying },
  { name: "ตัด เข้ารหัสใหม่", run: queued },
  { name: "ตัด หยุด", run: stopping },
  { name: "ตัด หนังหาย", run: vanishing },
  { name: "ตัด ไม่มีคีย์เฟรม", sim: { noCopy: ["tiny"] }, run: refused },
  { name: "ตัด จบช้าลง", sim: { late: { over: 2 } }, run: lateEnd },
  { name: "ตัด ยังไม่รู้ผล", ...wait("scene_cut_plan"), run: waiting },
  { name: "ตัด ดูไฟล์ไม่ได้", sim: { fails: { scene_cut_plan: "อ่านตารางเฟรมไม่ได้ ไฟล์อาจเสีย" } }, run: planFails },
  { name: "ลบฉากที่มีไฟล์", run: removing },
];
