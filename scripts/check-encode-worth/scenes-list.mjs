// ฉากเปิดรายการเรื่องที่คุ้ม เวลา เลื่อน 941 แถว จำนวนที่ข้าม สองคลัง กำลังโหลด อ่านไม่ได้ ไม่มีเลย และหน้าตา (แผน encode ชั้น 4.3)
import { DLG, SKIPS, WORTH } from "./names.mjs";
import { answerWrong } from "./right.mjs";

/** ข้อตกลง 4.3 หัวข้อ 2 */
const LIMIT_MS = 1000;

async function opening(t) {
  await t.part("เปิดรายการ 941 เรื่อง", async () => {
    const at = await t.mark();
    // จับเวลาในหน้าเว็บ ตั้งแต่กดจนแถวแรกอยู่บนจอ ไม่รวมเวลาที่ตัวตรวจคุยกับเบราว์เซอร์
    if (!(await t.until((css) => window.__see.all(document, css).length > 0, WORTH.open, 5000)))
      throw new Error(`ไม่มีปุ่มเปิดหน้าต่าง ${WORTH.open}`);
    const ms = await t.enc(async (css) => {
      const start = performance.now();
      window.__see.all(document, css)[0].click();
      while (!window.__worth.seen().length && performance.now() - start < 8000) await window.__worth.frame();
      return performance.now() - start;
    }, WORTH.open);
    t.check(`ขึ้นภายในหนึ่งวินาที ใช้ ${ms.toFixed(0)} มิลลิวินาที`, ms <= LIMIT_MS, ms);
    const answer = await t.answer(),
      wrong = answerWrong(answer, await t.films());
    t.check("คำตอบของ Rust จำลองถูกตามสัญญา", !wrong.length, wrong.slice(0, 5));
    t.check("รายการยาวเท่าคลังจริง", answer.rows.length >= 900, answer.rows.length);
    t.same(
      "เปิดที่คลังทั่วไป",
      (await t.calls("venc_worth", at)).map((c) => c.args),
      [{ adult: false }],
    );
    const now = await t.rowsRight("เปิดมา", answer.rows);
    t.same("เรื่องที่คืนมากสุดอยู่บนสุด", now[0].movie, answer.rows[0].movie);
    await t.shot("เปิดรายการ");
  });
  await t.part("ไม่ติ๊กให้เอง และไม่แตะไฟล์หนัง", async () => {
    const now = await t.seen(),
      button = await t.button(WORTH.add);
    t.check(
      "ไม่มีเรื่องไหนถูกติ๊กไว้ให้",
      now.length > 0 && now.every((r) => !r.ticked && r.able),
      now.filter((r) => r.ticked).length,
    );
    t.check("ยังไม่ติ๊ก ใส่คิวไม่ได้และบอกเหตุผล", !button.กดได้ && /[ก-๙]/.test(button.บอก), button);
    const opened = await t.enc(
      () =>
        window.__enc.calls.filter((c) => ["venc_source", "venc_estimate", "venc_look", "scene_strip"].includes(c.cmd))
          .length,
    );
    t.same("ไม่ได้สั่งอ่านไฟล์หนังสักไฟล์", opened, 0);
  });
  await t.part("บอกจำนวนที่ข้าม", async () => {
    const { skipped } = await t.answer(),
      all = skipped.reduce((n, s) => n + s.count, 0),
      text = await t.shown(WORTH.skipped);
    t.check("บอกจำนวนที่ข้ามรวม", new RegExp(`(^|\\D)${all}(\\D|$)`).test(text), { text, all });
    for (const { why, count } of skipped) {
      const said = await t.shown(WORTH.skip(why));
      t.check(
        `บอกว่าข้ามเพราะอะไรกี่เรื่อง ${why}`,
        SKIPS[why].test(said) && new RegExp(`(^|\\D)${count}(\\D|$)`).test(said),
        said,
      );
    }
    t.same("ไม่มีเหตุที่ Rust ไม่ได้ส่ง", await t.count(WORTH.skip()), skipped.length);
  });
}

async function gliding(t) {
  await t.open();
  const { rows } = await t.answer();
  await t.part("เลื่อนจนสุดรายการ", async () => {
    const fits = await t.enc(() => window.__worth.fits()),
      // หนึ่งจังหวะไม่เกินหนึ่งจอ ทุกแถวจึงต้องผ่านตา
      g = await t.enc((steps) => window.__worth.glide(steps), Math.ceil((rows.length / fits) * 1.4));
    t.check("เลื่อนถึงแถวสุดท้าย", g.end && g.rows.includes(rows.at(-1).movie), { end: g.end });
    const lost = rows.filter((r) => !g.rows.includes(r.movie)).length;
    t.check("ผ่านตาครบทุกเรื่อง ไม่มีเรื่องเกิน", !lost && g.rows.length === rows.length, { หาย: lost, เห็น: g.rows.length });
    t.check(`วาดเฉพาะแถวใกล้จอ มากสุด ${g.most} แถวตอนที่จอเห็น ${fits} แถว`, g.most <= fits * 3 + 12, [g.most, fits]);
    t.check("ไม่มีเฟรมไหนเห็นแถวว่าง", g.holes === 0, `${g.holes} จาก ${g.gaps.length} เฟรม`);
    // เครื่องที่คอมไพล์อยู่หน่วงได้บ้าง ดูค่ากลาง ไม่ใช่เฟรมที่แย่สุดเฟรมเดียว
    const middle = g.gaps.toSorted((a, b) => a - b)[Math.floor(g.gaps.length / 2)];
    t.check(`เลื่อนลื่น เฟรมกลาง ${middle.toFixed(0)} มิลลิวินาที`, middle < 50, middle);
  });
  await t.part("แถวกลางกับแถวท้าย", async () => {
    for (const n of [470, rows.length - 1]) {
      await t.reach(rows, n);
      await t.rowsRight(`แถวที่ ${n + 1}`, rows, 1);
    }
    await t.shot("ท้ายรายการ");
  });
}

async function twoLibraries(t) {
  await t.open();
  const [normal, adult] = [await t.answer(false), await t.answer(true)];
  await t.part("สลับไปคลังผู้ใหญ่", async () => {
    await t.tick(normal.rows, 0);
    const at = await t.mark();
    await t.lib(true);
    await t.until((id) => window.__worth.seen()[0]?.movie === id, adult.rows[0].movie, 5000);
    t.same(
      "ถามเฉพาะคลังผู้ใหญ่",
      (await t.calls("venc_worth", at)).map((c) => c.args),
      [{ adult: true }],
    );
    const now = await t.rowsRight("คลังผู้ใหญ่", adult.rows);
    t.check(
      "ไม่มีเรื่องของคลังทั่วไปปน",
      now.length > 0 && now.every((r) => adult.rows.some((x) => x.movie === r.movie)),
      now.map((r) => r.movie),
    );
    t.check("ที่ติ๊กไว้ในคลังทั่วไปไม่ค้างมาถึงปุ่มใส่คิว", !(await t.button(WORTH.add)).กดได้, await t.shown(WORTH.sum));
    await t.shot("คลังผู้ใหญ่");
  });
  await t.part("ใส่คิวจากคลังผู้ใหญ่", async () => {
    const row = await t.tick(adult.rows, 1),
      at = await t.mark();
    await t.tap(WORTH.add);
    const { args } = await t.sent("venc_queue_add", at);
    t.same("ส่งเฉพาะเรื่องของคลังนี้ และบอกว่าเป็นคลังผู้ใหญ่", args.files, [
      { path: row.path, movie: row.movie, title: row.title, adult: true },
    ]);
  });
  await t.part("คำตอบที่มาช้าไม่ทับคลังที่เลือกใหม่", async () => {
    await t.enc(() => (window.__enc.worthWaits = [700, 20]));
    await t.lib(false);
    await t.lib(true);
    await t.page.waitForTimeout(1000);
    await t.rowsRight("หลังคำตอบช้ามาถึง", adult.rows);
  });
}

async function states(t) {
  await t.part("กำลังอ่านคลัง", async () => {
    await t.enc(() => (window.__enc.worthHold = true));
    await t.press();
    t.check("หน้าต่างขึ้นทันที บอกว่ากำลังอ่าน", await t.state("load", 2000));
    t.check("ยังใส่คิวไม่ได้", !(await t.button(WORTH.add)).กดได้);
    t.same("ไม่บอกว่าไม่มีเรื่องที่คุ้มทั้งที่ยังอ่านไม่จบ", await t.count(WORTH.none), 0);
    await t.shot("กำลังอ่านคลัง");
    await t.enc(() => (window.__enc.worthHold = false));
    t.check("อ่านจบแล้วรายการขึ้น", await t.state("done", 5000));
  });
  await t.part("Esc ปิดหน้าต่าง", async () => {
    await t.tick((await t.answer()).rows, 2);
    await t.page.keyboard.press("Escape");
    t.check("ปิดแล้ว", await t.until((css) => !document.querySelector(css), "[data-worth]", 3000));
    await t.open();
    const again = await t.seen();
    t.check("เปิดใหม่ไม่มีของที่ติ๊กค้าง", again.length > 0 && again.every((r) => !r.ticked));
    await t.tap(WORTH.close);
    t.check("ปุ่มปิดใช้ได้", await t.until((css) => !document.querySelector(css), "[data-worth]", 3000));
  });
  await t.part("อ่านคลังไม่ได้", async () => {
    await t.enc(() => (window.__enc.worthFail = "ไฟล์ library.json เสีย"));
    await t.press();
    t.check("บอกว่าอ่านไม่ได้เพราะอะไร", await t.reads(WORTH.fail, /library\.json เสีย/), await t.shown("[data-worth]"));
    t.same("ไม่ขึ้นว่าไม่มีเรื่องที่คุ้ม", await t.count(WORTH.none), 0);
    await t.shot("อ่านคลังไม่ได้");
    await t.enc(() => (window.__enc.worthFail = null));
    await t.tap(WORTH.close);
  });
  await t.part("ไม่มีเรื่องที่คุ้มเลย", async () => {
    await t.enc(() => {
      const S = window.__enc,
        modern = S.worthFilms(false).filter((m) => m.video?.endsWith("H.265") && m.status === "ok");
      S.worthLibrary = { normal: modern, adult: [] };
    });
    await t.open();
    t.check("บอกว่าไม่มีเรื่องที่คุ้ม", await t.reads(WORTH.none, /ไม่มี/), await t.shown("[data-worth]"));
    const [{ count }] = (await t.answer()).skipped;
    t.check("ยังบอกว่าข้ามไปกี่เรื่อง", (await t.shown(WORTH.skipped)).includes(String(count)), await t.shown(WORTH.skipped));
    await t.shot("ไม่มีเรื่องที่คุ้ม");
  });
}

const look = ({ w, h, tone }) => ({
  name: `หน้าตา ${w} ${tone ? "มืด" : "สว่าง"}`,
  weight: 30,
  sim: { tone: tone ?? null, seed: [] },
  async run(t) {
    const label = `${w}-${tone ? "มืด" : "สว่าง"}`;
    await t.page.setViewportSize({ width: w, height: h });
    await t.open();
    const { rows } = await t.answer();
    await t.part("ติ๊กไว้สองเรื่อง", async () => {
      // หนึ่งเรื่องอยู่ในคิวแล้ว หนึ่งเรื่องชื่อยาว ชุดนี้จึงมีครบทุกแบบในจอเดียว
      await t.enc(
        ({ path }) =>
          window.__enc.commands.venc_queue_add({ files: [{ path }], spec: window.__enc.presets[0].spec, preset: "" }),
        rows[3],
      );
      await t.tick(rows, 0);
      await t.tick(rows, 1);
      await t.until((css) => window.__see.all(document, css).length > 0, WORTH.in(rows[3].movie, "queued"), 4000);
      await t.layout(`รายการ ${label}`);
      await t.poke(`รายการ ${label}`, DLG);
      await t.icons(`รายการ ${label}`, "[data-worth]", "[data-worth-gain], [data-worth-queued], [data-worth-skipped]");
      await t.shot(`รายการ-${label}`);
    });
    await t.part("เรื่องชื่อยาว", async () => {
      // เรื่องท้ายรายการ จอเดียวจึงมีทั้งชื่อยาวกับขนาดที่เป็น MB
      const n = rows.findLastIndex((r) => r.title.length > 70);
      await t.reach(rows, n);
      await t.layout(`ชื่อยาว ${label}`);
      await t.shot(`ชื่อยาว-${label}`);
    });
  },
});

export const listScenes = [
  { name: "เปิดรายการ", weight: 30, sim: { seed: [] }, run: opening },
  { name: "เลื่อนรายการ", weight: 60, sim: { seed: [] }, run: gliding },
  { name: "สองคลัง", weight: 40, sim: { seed: [] }, run: twoLibraries },
  { name: "สภาพของหน้าต่าง", weight: 40, sim: { seed: [] }, run: states },
  look({ w: 1280, h: 800 }),
  look({ w: 1280, h: 800, tone: "night" }),
  look({ w: 2560, h: 1440 }),
];
