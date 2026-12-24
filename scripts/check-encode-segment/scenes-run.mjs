// ฉากระหว่างทำ แถบหลายช่องตรงกับที่ Rust ส่ง ช่องที่ทำอยู่ขยับ หกสิบท่อนยังเห็นเป็นช่อง และแถวที่ไม่แบ่งเหมือนเดิม (แผน encode ชั้น 5.1)
import { LONG, SEG } from "./names.mjs";

const status = (id) => `[data-enc-row="${id}"] [data-enc-status]`;
/** ช่องแคบสุดกับช่องว่างแคบสุดบนจอ */
const tight = ({ cells }) => ({
  ช่อง: Math.min(...cells.map((c) => c.right - c.left)),
  ว่าง: Math.min(...cells.slice(1).map((c, i) => c.left - cells[i].right)),
});
const separate = (bar) => {
  const { ช่อง: cell, ว่าง: gap } = tight(bar);
  return !bar.fold && cell >= 4 && gap >= 1.5;
};

async function bar(t) {
  const [id, other] = await t.ids();
  const at = async (share) => {
    await t.hold(share);
    await t.reach(id, share);
  };
  await t.hold(8);
  await t.start([id]);
  await t.part("ขั้นเสียงก่อนเข้ารหัสภาพ", async () => {
    await t.reach(id, 8);
    t.check("ยังบอกชื่อขั้น", await t.says(status(id), "กำลังแปลงเสียง"), await t.shown(status(id)));
  });
  await t.part("กำลังทำ", async () => {
    await at(34);
    await t.barRight("ที่ 34%", id);
    const seen = await t.bar(id),
      rows = await t.enc((id) => window.__enc.segRows(id), id),
      running = seen.cells.filter((c) => c.state === "run"),
      done = rows.filter((r) => r.state === "done").length;
    t.same("ทำพร้อมกันสามท่อน ขึ้นว่ากำลังทำสามช่อง", running.length, 3);
    t.check("ไฟล์เทสมีท่อนที่เสร็จแล้วจริง", done > 0, done);
    t.check(
      "บอกจำนวนที่เสร็จจากทั้งหมด",
      await t.says(SEG.count(id), `เสร็จ ${done} จาก ${rows.length} ท่อน`),
      await t.shown(SEG.count(id)),
    );
    t.check(
      "ชี้ช่องแล้วบอกว่าท่อนไหนทำไปเท่าไหร่",
      running.every((c) => /^ท่อนที่ \d+ กำลังทำ \d+%$/.test(c.title)),
      running.map((c) => c.title),
    );
    t.check("แยกเป็นช่อง ช่องไม่ติดกัน", separate(seen), tight(seen));
    await t.shot("กำลังทำ-1280", status(id));
    // ขยับนิดเดียว ท่อนที่จบไปแล้วเต็มช่องอยู่ดีแม้หน้าจอไม่เคยขยับ จึงดูเฉพาะท่อนที่ยังทำอยู่
    await at(34.4);
    await t.barRight("ที่ 34.4%", id);
    const later = (await t.bar(id)).cells,
      still = running.filter((c) => later[c.n - 1].state === "run");
    t.check(
      "ช่องที่กำลังทำขยับ",
      still.length > 0 && still.every((c) => later[c.n - 1].part > c.part + 0.01),
      running.map((c) => [c.n, c.part, later[c.n - 1].part]),
    );
  });
  await t.part("ท่อนที่ไม่สำเร็จ", async () => {
    await t.enc((id) => (window.__enc.segBad = { [id]: 2 }), id);
    await at(37);
    t.check(
      "ช่องที่สองเป็นไม่สำเร็จ",
      await t.until((css) => document.querySelectorAll(css)[1]?.dataset.state === "bad", SEG.cell(id)),
    );
    t.check("บอกจำนวนที่ไม่สำเร็จ", await t.says(SEG.bad(id), "ไม่สำเร็จ 1 ท่อน"), await t.shown(status(id)));
    await t.enc(() => (window.__enc.segBad = {}));
  });
  await t.part("เข้ารหัสครบทุกท่อนแล้ว", async () => {
    await at(91);
    t.check("กลับไปบอกชื่อขั้น", await t.says(status(id), "กำลังรวมไฟล์"), await t.shown(status(id)));
    t.check(
      "ทุกช่องเต็ม",
      (await t.bar(id)).cells.every((c) => c.state === "done" && c.part > 0.99),
    );
  });
  await t.part("เสร็จ", async () => {
    await t.hold(null);
    t.check("แปลงเสร็จ", await t.settle(id, "done"));
    t.check("แถบกับท่อนหายไปจากแถว", (await t.gone(SEG.bar(id))) && (await t.gone(SEG.resume(id))));
    t.same("ไม่เหลือท่อนบนดิสก์", await t.parts(), {});
  });
  await t.part("เรื่องที่ไม่แบ่ง", async () => {
    await t.hold(34);
    await t.start([other]);
    await t.reach(other, 34);
    const row = `[data-enc-row="${other}"]`;
    t.check("แถวที่ไม่แบ่งเป็นแถบเดียวแบบเดิม", await t.has(`${row} progress.encbar[data-enc-bar]`));
    t.same(
      "แถวที่ไม่แบ่งไม่มีช่องและไม่พูดถึงท่อน",
      [await t.count(`${row} [data-seg], ${row} [data-seg-row]`), /ท่อน/.test(await t.shown(row))],
      [0, false],
    );
    t.check("ยังบอกชื่อขั้นเหมือนเดิม", await t.says(`${row} [data-enc-phase]`, "กำลังเข้ารหัสภาพ"));
    t.same(
      "ปุ่มหยุดของเรื่องที่ไม่แบ่งบอกว่าไฟล์ถูกลบ",
      await t.enc((css) => /จะถูกลบ/.test(document.querySelector(css).title), `${row} [data-enc-stopone]`),
      true,
    );
  });
}

/** จำนวนท่อนต่างกันบนจอต่างกัน แยกช่องได้ต้องแยก แยกไม่ได้ต้องรวมพร้อมตัวเลข */
async function narrow(t) {
  const show = async (count) => {
    await t.enc(
      ([count, est]) => {
        const S = window.__enc;
        S.hold = 47;
        S.segCount = { [S.files.long.path]: count };
        S.load([{ file: "long", state: "work", estimate: est }]);
      },
      [count, LONG],
    );
    const [id] = await t.ids();
    await t.has(SEG.bar(id));
    await t.reach(id, 47);
    return id;
  };
  const size = async (width, height) => {
    await t.page.setViewportSize({ width, height });
    await t.enc(() => new Promise((go) => requestAnimationFrame(() => requestAnimationFrame(go))));
  };
  for (const [width, height] of [
    [1280, 800],
    [2560, 1440],
  ])
    await t.part(`หกสิบท่อนที่ ${width}`, async () => {
      await size(width, height);
      const id = await show(60);
      await t.barRight(`หกสิบท่อนที่ ${width}`, id);
      const seen = await t.bar(id);
      t.check(`หกสิบท่อนที่ ${width} เห็นครบทุกช่อง`, seen.cells.length === 60 && separate(seen), {
        ...tight(seen),
        พับ: seen.fold,
      });
      await t.layout(`หกสิบท่อนที่ ${width}`, "[data-encodepage]");
      await t.shot(`หกสิบท่อน-${width}`, status(id));
    });
  await t.part("ท่อนมากเกินกว่าจะแยก", async () => {
    await size(1280, 800);
    const id = await show(140),
      folded = () => t.until((css) => document.querySelector(css)?.hasAttribute("data-fold"), SEG.bar(id), 3000);
    t.check("รวมเป็นแถบเดียว", await folded(), await t.bar(id));
    const seen = await t.bar(id),
      done = (await t.enc((id) => window.__enc.segRows(id), id)).filter((r) => r.state === "done").length;
    t.check("แถบเดียวยาวเท่าร้อยละของเรื่อง", Math.abs(seen.whole - 0.47) < 0.02, seen.whole);
    t.check("ตัวเลขยังบอกจำนวนท่อน", await t.says(SEG.count(id), `เสร็จ ${done} จาก 140 ท่อน`), await t.shown(status(id)));
    await t.shot("รวมเป็นแถบเดียว", status(id));
    await size(2560, 1440);
    t.check(
      "ขยายจอแล้วกลับมาเป็นช่อง",
      await t.until((css) => document.querySelectorAll(css).length === 140, SEG.cell(id), 3000),
      { กว้าง: (await t.bar(id)).width },
    );
    await size(1280, 800);
    t.check("ย่อจอแล้วรวมอีกครั้ง", await folded());
  });
}

export const runScenes = [
  {
    name: "แถบของท่อน",
    weight: 45,
    sim: { steps: 60, seed: [{ file: "long", estimate: LONG }, { file: "main" }] },
    run: bar,
  },
  { name: "หกสิบท่อน", weight: 40, sim: { steps: 60, seed: [] }, run: narrow },
];
