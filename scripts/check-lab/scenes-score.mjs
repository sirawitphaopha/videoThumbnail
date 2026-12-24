// ฉากกดภาพไปหน้าเทียบ กราฟคะแนนทั้งเรื่อง และสั่งวัดจากชั้นไฟล์ที่แปลง (แผน encode ชั้น 4.2)
import { ES } from "../check-encode-shelf/names.mjs";
import { FIVE, KIND, LAB, ROOM, SCORE } from "./kit.mjs";

const PAGE = "[data-comparepage]";

async function toCompare(t) {
  await t.pickItem(0);
  await t.enter("rate.crf");
  const run = await t.whole(FIVE),
    at = await t.mark(),
    cell = run.cells[2],
    [src] = [run.ask.path];
  await t.part("กดภาพไปหน้าเทียบ", async () => {
    await t.tap(LAB.shot("20", 1));
    await t.page.locator(PAGE).waitFor({ state: "visible" });
    const { args } = await t.sent("cmp_open", at),
      labs = run.cells.map((c) => c.shots[1].path);
    t.check(
      "เปิดด้วยต้นฉบับ แล้วตามด้วยไฟล์ลองของฉากที่กด",
      args.paths[0] === src && args.paths.slice(1).every((p) => labs.includes(p)),
      args.paths,
    );
    t.check(
      "มีระดับที่กดอยู่ด้วย ไม่เกินสี่ไฟล์",
      args.paths.includes(cell.shots[1].path) && args.paths.length >= 3 && args.paths.length <= 4,
      args.paths,
    );
    const want = Math.round((run.ask.scenes[1].from + cell.shots[1].pts) * 24);
    for (let n = 1; n <= args.paths.length; n++) {
      const was = await t.enc(() => window.__enc.cmpShots.length);
      await t.tap(`[data-cmp-file="${n}"] [data-cmp-pick]`);
      await t.until((was) => window.__enc.cmpShots.length > was || document.querySelector("[data-cmp-img]"), was);
    }
    const frames = await t.enc(() => window.__enc.cmpShots.map((s) => [s.path, s.frame]));
    t.same(
      "สลับทุกไฟล์ได้เฟรมเดียวกับภาพที่กด",
      [...new Set(frames.filter(([p]) => args.paths.includes(p)).map(([, f]) => f))].includes(want),
      true,
    );
    t.same(
      "ขอภาพครบทุกไฟล์",
      args.paths.filter((p) => !frames.some(([x, f]) => x === p && f === want)),
      [],
    );
    t.check(
      "ไฟล์ลองขึ้นชื่อค่า ไม่ใช่ชื่อไฟล์ชั่วคราว",
      /20/.test(await t.shown(PAGE)) && !/\d-1\.mkv/.test(await t.shown(PAGE)),
      (await t.shown(PAGE)).slice(0, 200),
    );
    await t.shot("กดภาพไปหน้าเทียบ");
  });
  await t.part("กลับมาห้องลอง", async () => {
    t.same("ไปหน้าเทียบไม่นับว่าปิดห้อง", (await t.calls("lab_stop", at)).length, 0);
    await t.tap('[data-nav="encode"]');
    await t.page.locator(ROOM).waitFor({ state: "visible" });
    await t.rowsRight("กลับมาแล้วผลยังอยู่ครบ", run);
  });
}

/** จุดที่แย่สุดบนจอครบ ลำดับกับเลขตรงกับที่ Rust บอก · Butteraugli ตัวแรกคือเลขมากสุด ห้ามเรียงใหม่เอง */
async function worstRight(t, { kind, worst }) {
  const said = await t.eva(
    ([css, n]) => Array.from({ length: n }, (_, i) => window.__lab.said(document.querySelector(css.replace("N", i)))),
    [SCORE.worst("N"), worst.length],
  );
  t.same(`${KIND[kind]} จุดที่แย่สุดขึ้นครบ`, await t.count(SCORE.worst()), worst.length);
  const digits = kind === "butteraugli" ? 2 : 1;
  t.check(
    `${KIND[kind]} จุดที่แย่สุดเรียงตรงกับที่ Rust บอก`,
    worst.every((w, i) => said[i].includes(w.value.toFixed(digits))),
    { บนจอ: said, ต้องเป็น: worst.map((w) => w.value) },
  );
}

async function graph(t) {
  t.same("เปิดหน้าเทียบแล้วไม่วัดเอง", [(await t.scored()).length, await t.count(SCORE.graph())], [0, 0]);
  const { ask, answer } = await t.measure();
  t.check("ส่งต้นฉบับกับไฟล์ที่เทียบถูกตัว", ask.a.endsWith("ดาวเหนือ (2023).mkv") && ask.b.endsWith("x265.mkv"), ask);
  t.check("ส่งแบบวัดหลัก เลขงาน และระยะที่จับคู่ไว้", ask.kind === "ssimulacra2" && !!ask.id && ask.offset === 0, ask);
  await t.one(SCORE.graph("ssimulacra2")).waitFor();
  t.check(
    "กราฟบอกชื่อแบบวัดกับค่าเฉลี่ย",
    await t.reads(SCORE.graph("ssimulacra2"), new RegExp(`SSIMULACRA2.*${answer.mean.toFixed(1)}`)),
    await t.shown(SCORE.graph()),
  );
  const line = await t.eva((css) => {
    const e = [...document.querySelectorAll(`${css} :is(path, polyline, canvas)`)].map(
      (x) => x.getBoundingClientRect().width,
    );
    return Math.max(0, ...e);
  }, SCORE.graph());
  t.check("มีเส้นกราฟกว้างเกินครึ่งช่อง", line > 250, line);
  await worstRight(t, answer);
  await t.named("กราฟคะแนน", PAGE, [answer], 2);
  await t.shot("กราฟคะแนน");
  for (const n of [0, answer.worst.length - 1]) {
    await t.one(SCORE.worst(n)).click();
    const want = Math.round(answer.worst[n].at * 24);
    t.check(
      `กดจุดที่แย่สุดลำดับ ${n} แล้วไปเฟรมนั้น`,
      await t.until(
        (want) =>
          [...document.querySelectorAll("[data-cmp-img]")].some((e) => window.__cmp.about(e.src)?.frame === want),
        want,
        4000,
      ),
      { เห็นเฟรม: await t.frame(), ต้องเป็น: want },
    );
  }
  await t.shot("กดจุดที่แย่สุด");
  await t.one(SCORE.kind("butteraugli")).click();
  const flipped = (await t.measure()).answer;
  await t.one(SCORE.graph("butteraugli")).waitFor();
  await worstRight(t, flipped);
  const graphs = await t.eva(
    (css) => [...document.querySelectorAll(css)].map((e) => [e.dataset.scoreGraph, window.__lab.said(e)]),
    SCORE.graph(),
  );
  t.check(
    "คนละแบบวัดไม่อยู่ในกราฟเดียวกัน",
    graphs.every(([k, text]) => Object.keys(KIND).every((x) => (x === k) === text.includes(KIND[x]))),
    graphs,
  );
  t.check("บอกว่าเลขน้อยดีกว่า", await t.reads(PAGE, /น้อยดีกว่า|ยิ่งน้อยยิ่งดี/));
  await t.named("กราฟ Butteraugli", PAGE, [flipped], 2);
  await t.icons("หน้าเทียบที่มีกราฟ", PAGE);
  await t.shot("กราฟ Butteraugli");
}

async function shifted(t) {
  await t.until(() => !document.querySelector("[data-cmp-matching]"), null, 5000);
  const { ask, answer } = await t.measure();
  t.check("ไฟล์ที่หัวเรื่องสั้นไป ส่งระยะที่จับคู่ได้", Math.abs((ask.offset ?? 0) - 37 / 24) < 0.02, ask.offset);
  t.check("วัดเฟรมเดียวกัน คะแนนจึงไม่ตกฮวบ", answer.mean > 70, answer.mean);
}

async function giveUp(t) {
  await t.eva(() => (window.__cmp.scoreHold = true));
  await t.one(SCORE.go).click();
  await t.one(SCORE.stop).waitFor();
  t.check("ระหว่างวัดกดวัดซ้ำไม่ได้", !(await t.button(SCORE.go)).กดได้, await t.button(SCORE.go));
  await t.shot("กำลังวัดทั้งไฟล์");
  await t.one(SCORE.stop).click();
  const [asked] = await t.calls("cmp_score"),
    stop = await t.sent("lab_stop");
  t.same("สั่งหยุดงานที่วัดอยู่", stop.id, asked.args.id);
  t.check("หยุดแล้วกดวัดใหม่ได้", await t.until((css) => window.__lab.able(window.__see.all(document, css)[0]), SCORE.go));
  t.same("หยุดเองไม่ใช่ข้อผิดพลาด ไม่มีกราฟค้าง", [await t.count(".toast.bad"), await t.count(SCORE.graph())], [0, 0]);
  const WHY = "ไฟล์นี้เป็น HDR ยังวัด SSIMULACRA2 ไม่ได้";
  await t.eva((why) => Object.assign(window.__cmp, { scoreHold: false, scoreFail: why }), WHY);
  await t.one(SCORE.go).click();
  t.check("วัดไม่ได้ บอกเหตุผล", await t.reads(`${PAGE}, .toast`, /ยังวัด SSIMULACRA2 ไม่ได้/), await t.shown(PAGE));
  await t.shot("วัดไม่ได้");
}

async function fromShelf(t) {
  const inside = (css) => `${ES.detail} ${css}`,
    items = await t.list(),
    /** ยังไม่เคยวัด ไฟล์กับต้นฉบับอยู่ครบ */
    plain = await t.enc(
      (ids) => ids.find((id) => !window.__enc.shelfInside.get(id).score),
      items.filter((x) => x.here && x.srcHere && !x.cut).map((x) => x.id),
    ),
    item = await t.item(plain);
  await t.part("สั่งวัดจากชั้นไฟล์ที่แปลง", async () => {
    await t.open(plain);
    t.same("ยังไม่เคยวัด ไม่มีเลขคะแนน", /SSIMULACRA2 \d/.test(await t.shown(ES.detail)), false);
    const at = await t.mark();
    await t.tap(inside(SCORE.go));
    const { args } = await t.sent("cmp_score", at);
    t.same("ส่งต้นฉบับกับไฟล์ที่แปลงของรายการนี้", [args.a, args.b, args.kind], [item.src, item.path, "ssimulacra2"]);
    const [{ answer }] = await t.enc(() => window.__enc.scored);
    t.check(
      "คะแนนขึ้นในรายละเอียดพร้อมชื่อแบบวัด",
      await t.reads(ES.detail, new RegExp(`SSIMULACRA2.*${answer.mean.toFixed(1)}`)),
      (await t.shown(ES.detail)).slice(0, 300),
    );
    await t.named("รายละเอียดไฟล์ที่แปลง", ES.detail, [answer], 1);
    await t.shot("วัดจากชั้นไฟล์ที่แปลง", ES.detail);
  });
  await t.part("ไฟล์ไม่อยู่แล้ว", async () => {
    const gone = items.find((x) => !x.here);
    await t.open(gone.id);
    const button = await t.button(inside(SCORE.go));
    t.check("ไฟล์ที่แปลงหาย วัดไม่ได้และบอกเหตุผล", !button.กดได้ && (!button.มีปุ่ม || /[ก-๙]/.test(button.บอก)), button);
  });
}

export const scoreScenes = [
  { name: "กดภาพไปหน้าเทียบ", weight: 50, sim: { seed: [{ file: "main" }] }, run: toCompare },
  { name: "กราฟคะแนน", on: "compare", weight: 45, files: ["main", "x265"], at: 48, run: graph },
  { name: "กราฟของไฟล์ที่เลื่อน", on: "compare", weight: 20, files: ["main", "web"], at: 48, run: shifted },
  { name: "หยุดวัดกับวัดไม่ได้", on: "compare", weight: 20, files: ["main", "x265"], at: 48, run: giveUp },
  { name: "วัดจากชั้นไฟล์ที่แปลง", on: "shelf", weight: 30, run: fromShelf },
];
