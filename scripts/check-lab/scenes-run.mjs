// ฉากลองค่าจากหัวข้อคุณภาพ ผลขึ้นทีละแถว ล้มบางระดับ เริ่มไม่ได้ หยุดกลางทาง (แผน encode ชั้น 4.2)
import { FIVE, LAB, ROOM } from "./kit.mjs";

const THAI = /[ก-๙]/;
const MAIN = [{ file: "main" }];

async function fromQuality(t) {
  await t.pickItem(0);
  const before = await t.video();
  let run;
  await t.part("เปิดห้อง", async () => {
    await t.enter("rate.crf");
    t.same("เปิดห้องแล้วยังไม่ลองเอง", [await t.runs(), await t.count(LAB.row())], [0, 0]);
    const scenes = await t.enc(
      async (path) => window.__enc.commands.lab_scenes({ path }),
      before && (await t.items())[0].job.src,
    );
    t.same(
      "ฉากที่ขึ้นคือที่โปรแกรมเลือกให้ มืด เร็ว ไล่สี",
      await t.enc((css) => window.__see.all(document, css).map((e) => e.dataset.labScene), LAB.scene()),
      scenes.map((s) => s.why),
    );
    const values = await t.values();
    t.check(
      "ค่าตั้งต้นสองถึงห้าระดับ มีค่าที่ใช้อยู่ด้วย ไม่ซ้ำกัน",
      values.length >= 2 &&
        values.length <= 5 &&
        values.includes(String(before.rate.crf)) &&
        new Set(values).size === values.length,
      { ค่า: values, ใช้อยู่: before.rate.crf },
    );
    const said = `${await t.shown(ROOM)} ${await t.enc((css) => window.__lab.tips(css), ROOM)}`;
    t.check("บอกว่าคะแนนคือความเหมือนต้นฉบับ ไม่ใช่ความสวย", /เหมือนต้นฉบับ/.test(said) && /สวย/.test(said), said.slice(0, 200));
    await t.shot("เปิดห้อง");
  });
  await t.part("สั่งลองห้าระดับ", async () => {
    await t.setValues(FIVE);
    await t.enc(() => (window.__enc.labHold = "20"));
    const at = await t.go(),
      { args } = (await t.calls("lab_run", at))[0],
      [item] = await t.items();
    t.same("ส่งไฟล์กับค่าของเรื่องที่เลือก", [args.path, args.spec], [item.job.src, item.job.spec]);
    t.same("ส่งช่องกับห้าค่าที่ใส่", args.vary, { field: "rate.crf", values: FIVE });
    t.same(
      "ส่งสามฉาก ฉากละไม่เกินสี่วินาที",
      args.scenes.map((s) => s.to - s.from <= 4.001),
      [true, true, true],
    );
    t.check("แบบวัดหลักคือ SSIMULACRA2 และมีเลขงาน", args.scores.includes("ssimulacra2") && !!args.id, args);
    t.same("งานของเรื่องนี้ไปด้วย ขอบที่ตัดกับแทร็กไม่หาย", args.job?.crop ?? null, item.job.crop);
  });
  await t.part("ผลขึ้นทีละแถว", async () => {
    t.check("ค้างที่ระดับที่สาม", await t.rowState("20", "work"));
    const rows = await t.rows();
    t.same(
      "แถวครบห้าระดับตั้งแต่เริ่ม",
      rows.map((r) => r.value),
      FIVE,
    );
    t.same(
      "สภาพของแต่ละแถว",
      rows.map((r) => r.state),
      ["done", "done", "work", "wait", "wait"],
    );
    t.check(
      "แถวที่เสร็จแล้วใช้ได้เลย ไม่ต้องรอครบ",
      rows[0].use && rows[1].use && !rows[2].use && !rows[3].use,
      rows.map((r) => r.use),
    );
    t.check(
      "แถวที่ยังไม่เสร็จไม่มีเลข",
      rows.slice(2).every((r) => !r.size && !Object.values(r.scores).join("")),
      rows.slice(2),
    );
    t.check("บอกว่ากำลังลองค่าไหน", (await t.reads(LAB.step, /20/)) && THAI.test(await t.shown(LAB.step)));
    t.same(
      "ระหว่างทำมีปุ่มหยุด",
      [await t.count(LAB.stop), await t.enc((css) => window.__lab.able(document.querySelector(css)), LAB.go)],
      [1, false],
    );
    await t.layout("ห้องตอนกำลังลอง", ROOM);
    await t.shot("กำลังลอง");
  });
  await t.part("ครบทุกระดับ", async () => {
    await t.enc(() => (window.__enc.labHold = null));
    await t.done();
    run = await t.lastRun();
    await t.rowsRight("ห้าระดับ", run);
    await t.named(
      "ห้าระดับ",
      ROOM,
      run.cells.flatMap((c) => c.scores),
      5,
    );
    t.check("ห้องบอกว่าเสร็จ ลองใหม่ได้", (await t.roomState("done")) && !(await t.count(LAB.stop)));
    t.same("ลองแล้วค่าของเรื่องยังเดิม จนกว่าจะกดใช้", await t.video(), before);
    await t.shot("ครบห้าระดับ");
  });
  await t.part("ลองซ้ำรอบใหม่", async () => {
    await t.enc(() => (window.__enc.labHold = "28"));
    await t.setValues(["26", "28"]);
    await t.go();
    t.check(
      "แถวของรอบเก่าหายไป",
      await t.until(
        () =>
          window.__lab
            .rows()
            .map((r) => r.value)
            .join() === "26,28",
      ),
    );
    // คำตอบของรอบก่อนที่ค้างอยู่มาถึงทีหลัง
    const old = { ...run.cells[0], value: "26", whole: { bytes: 1024, low: 1024, high: 1024 } };
    await t.rowState("26", "done");
    await t.enc(([id, cell]) => window.__emit("lab-cell", { id, cell }), [run.ask.id, old]);
    await t.page.waitForTimeout(120);
    await t.enc(() => (window.__enc.labHold = null));
    await t.done();
    const next = await t.lastRun();
    t.check("เลขงานไม่ซ้ำกับรอบก่อน", next.ask.id !== run.ask.id, next.ask.id);
    await t.rowsRight("คำตอบของรอบก่อนไม่ทับรอบใหม่", next);
  });
}

async function someFail(t) {
  await t.pickItem(0);
  await t.enter("rate.crf");
  await t.kinds(["ssimulacra2", "vmaf"]);
  const WHY = "x265 บอกว่า ใช้ crf นี้กับ preset นี้ไม่ได้",
    NO = "ภาพสองข้างช่วงสีไม่เท่ากัน จึงวัด VMAF ไม่ได้";
  await t.part("ล้มหนึ่งระดับ", async () => {
    await t.enc(([a, b]) => Object.assign(window.__enc, { labFail: { 20: a }, labScoreFail: { vmaf: b } }), [WHY, NO]);
    const run = await t.whole(FIVE),
      rows = await t.rowsRight("ระดับอื่นทำต่อจนครบ", run),
      bad = rows.find((r) => r.value === "20");
    t.same(
      "สภาพของแต่ละแถว",
      rows.map((r) => r.state),
      ["done", "done", "fail", "done", "done"],
    );
    t.check("ระดับที่ล้มบอกเหตุผลในแถว", bad.why.includes(WHY), bad.why);
    t.check("ระดับที่ล้มไม่มีปุ่มใช้ ไม่มีเลข", !bad.use && !bad.size && !Object.values(bad.scores).join(""), bad);
    t.same("ไม่ขึ้นว่าทั้งงานล้ม", [await t.count(LAB.failed), await t.count(".toast.bad")], [0, 0]);
    t.check(
      "แบบที่วัดไม่ได้บอกเหตุผล ไม่ใช่ช่องว่างหรือเลขศูนย์",
      rows.filter((r) => r.state === "done").every((r) => r.scores.vmaf.includes("วัด")),
      rows.map((r) => r.scores.vmaf),
    );
    await t.layout("ห้องที่มีระดับล้ม", ROOM);
    await t.shot("ล้มหนึ่งระดับ");
  });
  await t.part("เริ่มไม่ได้", async () => {
    const problem = { kind: "space", title: "ที่ว่างในไดรฟ์ C ไม่พอ", detail: ["ไฟล์ลองต้องใช้ราว 300 MB"] };
    await t.enc((p) => Object.assign(window.__enc, { labFail: {}, labScoreFail: {}, labRefuse: p }), problem);
    await t.tap(LAB.go);
    const all = `${LAB.failed}, .toast, .dlg`;
    t.check("บอกว่าเริ่มไม่ได้เพราะอะไร", await t.reads(all, /ที่ว่างในไดรฟ์ C ไม่พอ/), await t.shown(all));
    t.check("ห้องยังเปิดอยู่ กดลองใหม่ได้", await t.until((css) => window.__lab.able(document.querySelector(css)), LAB.go));
    await t.shot("เริ่มไม่ได้");
    await t.enc(() => (window.__enc.labRefuse = null));
    await t.rowsRight("ลองใหม่หลังเริ่มไม่ได้", await t.whole(["18", "22"]));
    t.same("ลองใหม่แล้วเหตุผลเก่าหายไป", await t.count(LAB.failed), 0);
  });
}

async function noScenes(t) {
  await t.pickItem(0);
  await t.part("หาฉากไม่ได้", async () => {
    await t.enc(() => (window.__enc.labScenesFail = "ถอดภาพของไฟล์นี้ไม่ได้"));
    await t.tap(LAB.open("rate.crf", LAB.quality));
    t.check("บอกเหตุผล ไม่ค้างที่โครงจาง", await t.reads(ROOM, /ถอดภาพของไฟล์นี้ไม่ได้/), await t.shown(ROOM));
    const button = await t.enc((css) => {
      const e = document.querySelector(css);
      return { กดได้: window.__lab.able(e), บอก: window.__lab.told(e) };
    }, LAB.go);
    const [line, link] = await t.enc((css) => {
      const press = document.querySelector(css);
      return [press.previousElementSibling, press].map(window.__lab.baseline);
    }, `${ROOM} .stat.bad button`);
    t.check("ปุ่มหาอีกครั้งอยู่เส้นฐานเดียวกับข้อความข้างหน้า", Math.abs(line - link) <= 1, { line, link });
    t.check("เริ่มไม่ได้ และปุ่มบอกว่าเพราะอะไร", !button.กดได้ && /ฉาก/.test(button.บอก), button);
    await t.shot("หาฉากไม่ได้");
  });
}

async function stopMidway(t) {
  await t.pickItem(0);
  await t.enter("rate.crf");
  await t.part("หยุดกลางทาง", async () => {
    await t.setValues(FIVE);
    await t.enc(() => (window.__enc.labHold = "20"));
    const at = await t.go();
    await t.rowState("20", "work");
    await t.tap(LAB.stop);
    const { args } = await t.sent("lab_stop", at),
      { ask } = await t.lastRun();
    t.same("สั่งหยุดงานที่ทำอยู่ ไม่ลบผล", [args.id, !!args.clear], [ask.id, false]);
    await t.done();
    const run = await t.lastRun(),
      rows = await t.rowsRight("ผลที่ได้แล้วยังอยู่", run);
    t.same(
      "สองแถวแรกยังใช้ได้",
      rows.slice(0, 2).map((r) => r.use),
      [true, true],
    );
    t.check(
      "ไม่มีแถวไหนค้างว่ากำลังทำหรือรอ",
      rows.every((r) => !["work", "wait"].includes(r.state)),
      rows.map((r) => r.state),
    );
    t.same("หยุดเองไม่ใช่ข้อผิดพลาด", [await t.count(LAB.failed), await t.count(".toast.bad")], [0, 0]);
    t.check("ไฟล์ลองของแถวที่เสร็จยังไม่ถูกลบ", (await t.enc(() => window.__enc.labFiles.size)) === 6);
    await t.layout("ห้องหลังหยุด", ROOM);
    await t.shot("หยุดกลางทาง");
  });
  await t.part("ใช้ผลที่ได้หลังหยุด", async () => {
    await t.enc(() => (window.__enc.labHold = null));
    const at = await t.mark();
    await t.tap(LAB.in("16", "use"));
    await t.sent("venc_queue_set", at);
    t.same("กดใช้จากแถวที่เสร็จก่อนหยุดได้", (await t.video()).rate.crf, 16);
  });
}

export const runScenes = [
  { name: "ลองจากหัวข้อคุณภาพ", weight: 90, sim: { seed: MAIN }, run: fromQuality },
  { name: "ล้มบางระดับ", weight: 70, sim: { seed: MAIN }, run: someFail },
  { name: "หาฉากไม่ได้", weight: 20, sim: { seed: MAIN }, run: noScenes },
  { name: "หยุดกลางทาง", weight: 50, sim: { seed: MAIN }, run: stopMidway },
];
