// ฉากติ๊กเรื่องที่คุ้มแล้วใส่คิว เรื่องที่เข้าคิวต้องตรงกับที่ติ๊กทุกเรื่อง (แผน encode ชั้น 4.3 · ข้อตกลง 4.3 หัวข้อ 2)
import { WORTH } from "./names.mjs";
import { rangeWrong } from "./right.mjs";

const fileOf = ({ path, movie, title, adult }) => ({ path, movie, title, adult });
/** ผลรวมช่วงที่คืนของหลายเรื่อง */
const sumOf = (rows) => ({
  low: rows.reduce((n, r) => n + r.gain.low, 0),
  high: rows.reduce((n, r) => n + r.gain.high, 0),
});

async function tickAndAdd(t) {
  await t.open();
  const { rows } = await t.answer(),
    // กระจายทั้งรายการ เลื่อนไปมาแล้วแถวเดิมถูกถอดออกแล้ววาดใหม่
    want = [2, 7, 300, 611, rows.length - 1];
  await t.part("ติ๊กกระจายทั้งรายการ", async () => {
    // ไม่ได้ติ๊กตามลำดับ ลำดับที่ส่งต้องเป็นลำดับในรายการ
    for (const n of [300, 2, rows.length - 1, 7, 611, 40]) await t.tick(rows, n);
    await t.tick(rows, 40);
    const ticked = [];
    for (const n of [...want, 40]) ticked.push((await t.reach(rows, n)).ticked);
    t.same("เลื่อนไปมาแล้วที่ติ๊กไว้ยังอยู่ ที่เอาออกแล้วไม่กลับมา", ticked, [true, true, true, true, true, false]);
    const text = await t.shown(WORTH.sum),
      wrong = rangeWrong(text, sumOf(want.map((n) => rows[n])));
    t.check("บอกจำนวนที่เลือกกับช่วงที่จะได้คืนรวม", /(^|\D)5(\D|$)/.test(text) && !wrong.length, { text, wrong });
    await t.reach(rows, 2);
    await t.shot("ติ๊กห้าเรื่อง");
  });
  await t.part("ใส่คิว", async () => {
    const at = await t.mark();
    await t.tap(WORTH.add);
    const { args } = await t.sent("venc_queue_add", at),
      picked = want.map((n) => rows[n]);
    t.same("สั่งใส่คิวครั้งเดียว", (await t.calls("venc_queue_add", at)).length, 1);
    t.same("เรื่องที่ส่งตรงกับที่ติ๊กทุกเรื่อง เรียงตามรายการ", args.files, picked.map(fileOf));
    const preset = await t.enc((id) => {
      const { presets, fullSpec } = window.__enc,
        p = presets.find((x) => x.id === id);
      return p && fullSpec(p.spec);
    }, args.preset);
    t.check("ไปกับชุดที่เลือกอยู่ในหน้า ครบทั้งก้อน", !!args.presetName && !!args.spec?.video?.rate && !!preset, args.preset);
    await t.until((n) => window.__enc.queue.items.length === n, picked.length);
    const items = await t.items();
    t.same(
      "ในคิวมีครบตามที่ติ๊ก ไม่ขาดไม่เกิน",
      items.map((i) => [i.job.src, i.movie, i.title, i.adult, i.state]),
      picked.map((r) => [r.path, r.movie, r.title, false, "wait"]),
    );
    t.same("ไม่เริ่มแปลงเอง", (await t.calls("venc_queue_start", at)).length, 0);
  });
  await t.part("หลังใส่คิว", async () => {
    t.check("หน้าต่างยังเปิดอยู่", (await t.count("[data-worth]")) === 1);
    for (const n of [2, 611]) {
      const row = await t.reach(rows, n);
      t.check(`แถวที่ ${n + 1} บอกว่าอยู่ในคิวแล้ว และติ๊กหาย`, !!row.queued && !row.ticked && !row.able, row);
    }
    t.check("ใส่ซ้ำไม่ได้ ปุ่มกดไม่ได้", !(await t.button(WORTH.add)).กดได้, await t.shown(WORTH.sum));
    await t.shot("หลังใส่คิว");
  });
}

async function alreadyQueued(t) {
  const { rows } = await t.answer(),
    [first, second] = rows;
  await t.enc((path) => window.__enc.load([{ path }]), first.path);
  await t.open();
  await t.part("เรื่องที่อยู่ในคิวแล้ว", async () => {
    const [row, next] = await t.seen();
    t.check("บอกว่าอยู่ในคิวแล้ว ติ๊กไม่ได้ และบอกเหตุผล", !!row.queued && !row.able && /คิว/.test(row.hint + row.queued), row);
    t.check("เรื่องอื่นติ๊กได้", !next.queued && next.able, next);
    await t.pressRow(first.movie);
    await t.page.waitForTimeout(150);
    t.same("กดแล้วไม่ติ๊ก", (await t.read(first.movie)).ticked, false);
  });
  await t.part("ใส่เรื่องอื่น", async () => {
    await t.tick(rows, 1);
    const at = await t.mark();
    await t.tap(WORTH.add);
    const { args } = await t.sent("venc_queue_add", at);
    t.same("ไม่ส่งเรื่องที่อยู่ในคิวแล้วซ้ำ", args.files, [fileOf(second)]);
  });
}

async function keyboard(t) {
  await t.open();
  const { rows } = await t.answer();
  await t.part("ติ๊กด้วยแป้นพิมพ์", async () => {
    await t.page.locator(WORTH.in(rows[1].movie, "tick")).focus();
    await t.page.keyboard.press("Space");
    t.check(
      "กดเว้นวรรคแล้วติ๊ก",
      await t.until((css) => window.__worth.read(document.querySelector(css)).ticked, WORTH.row(rows[1].movie), 3000),
    );
    await t.page.keyboard.press("Space");
    t.check(
      "กดอีกครั้งเอาออก",
      await t.until((css) => !window.__worth.read(document.querySelector(css)).ticked, WORTH.row(rows[1].movie), 3000),
    );
  });
}

async function cannotAdd(t) {
  await t.open();
  const { rows } = await t.answer();
  await t.part("ใส่คิวไม่ได้", async () => {
    await t.enc(
      () =>
        (window.__enc.addFail = {
          kind: "broken",
          title: "อ่านไฟล์คิวไม่ได้ จึงยังแก้คิวไม่ได้",
          detail: ["encode-queue.json เสีย"],
        }),
    );
    await t.tick(rows, 0);
    await t.tick(rows, 3);
    await t.tap(WORTH.add);
    t.check("บอกว่าใส่ไม่ได้เพราะอะไร", await t.reads("[data-worth], .toast", /อ่านไฟล์คิวไม่ได้/), await t.shown(".toast"));
    const kept = [];
    for (const n of [0, 3]) kept.push((await t.reach(rows, n)).ticked);
    t.same("ที่ติ๊กไว้ยังอยู่ ไม่ต้องเลือกใหม่", kept, [true, true]);
    await t.shot("ใส่คิวไม่ได้");
  });
  await t.part("ลองใหม่", async () => {
    await t.enc(() => (window.__enc.addFail = null));
    t.check("ปุ่มกลับมากดได้", await t.until((css) => window.__lab.able(document.querySelector(css)), WORTH.add, 4000));
    await t.tap(WORTH.add);
    t.check("เข้าคิวครบสองเรื่อง", await t.until(() => window.__enc.queue.items.length === 2), (await t.items()).length);
  });
}

export const addScenes = [
  { name: "ติ๊กแล้วใส่คิว", weight: 60, sim: { seed: [] }, run: tickAndAdd },
  { name: "อยู่ในคิวแล้ว", weight: 25, sim: { seed: [] }, run: alreadyQueued },
  { name: "แป้นพิมพ์", weight: 10, sim: { seed: [] }, run: keyboard },
  { name: "ใส่คิวไม่ได้", weight: 20, sim: { seed: [] }, run: cannotAdd },
];
