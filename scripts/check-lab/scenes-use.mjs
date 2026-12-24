// ฉากกดใช้ค่านี้ เทียบกับงานที่ส่งเข้าคิวจริง ไม่ใช่ตัวเลขบนจอ จากหัวข้อคุณภาพ จากหน้าตั้งค่าละเอียด และสองรุ่นของตัวเข้ารหัส (แผน encode ชั้น 4.2)
import { FIVE, LAB, ROOM } from "./kit.mjs";
import { UI, WIN } from "../check-encode-adv/names.mjs";

const MAIN = [{ file: "main" }, { file: "hdr10" }];
/** งานเดียวกันยกเว้นค่าที่กดใช้ คืนงานที่ต้องได้ */
const withCrf = (spec, crf) => ({ ...spec, video: { ...spec.video, rate: { ...spec.video.rate, mode: "crf", crf } } });

async function toQueue(t) {
  await t.pickItem(0);
  const [was, other] = await t.items();
  await t.enter("rate.crf");
  const run = await t.whole(FIVE),
    cell = run.cells[3];
  await t.part("กดใช้ค่านี้", async () => {
    const at = await t.mark();
    await t.tap(LAB.in("22", "use"));
    const { args } = await t.sent("venc_queue_set", at),
      [now, still] = await t.items();
    t.same("แก้เฉพาะเรื่องที่ลอง", args.ids, [was.id]);
    t.same("งานในคิวเปลี่ยนแค่ค่าที่กดใช้ ช่องอื่นเท่าเดิมทุกช่อง", now.job.spec, withCrf(was.job.spec, 22));
    t.same("เรื่องอื่นในคิวไม่ถูกแตะ", still.job, other.job);
    t.check(
      "ห้องปิด แถบคุณภาพขึ้นค่าใหม่",
      await t.until(
        ([room, css]) => !document.querySelector(room) && document.querySelector(css)?.value === "22",
        [ROOM, "[data-enc-crf-in] input, input[data-enc-crf-in]"],
      ),
    );
    await t.shot("ใช้แล้วกลับหน้าคุณภาพ");
  });
  await t.part("งานที่แปลงจริงใช้ค่านั้น", async () => {
    const { job } = (await t.items())[0],
      line = await t.enc((job) => window.__enc.commands.venc_command({ job }), job),
      estimate = await t.enc((job) => window.__enc.guess(job, window.__enc.readSource(job.src)), job);
    t.check("คำสั่งที่รันมีค่าที่กดใช้", / -crf 22 /.test(line), line);
    t.same(
      "ขนาดที่ห้องบอกตรงกับที่คาดของงานในคิว",
      [estimate.bytes, estimate.low, estimate.high],
      [cell.whole.bytes, cell.whole.low, cell.whole.high],
    );
    await t.enc((id) => window.__enc.commands.venc_queue_start({ ids: [id] }), was.id);
    await t.until((id) => window.__enc.queue.items.find((i) => i.id === id).state === "done", was.id);
    const [made] = await t.items();
    t.same(
      "ผลที่แปลงเสร็จมาจากค่านั้น",
      [made.state, made.job.spec.video.rate.crf, made.result?.size],
      ["done", 22, cell.whole.bytes],
    );
  });
}

/** เปิดห้องจากแถวหนึ่งในหน้าตั้งค่าละเอียด */
const fromRow = async (t, name, field) => {
  await t.enter(field, await t.toRow(name));
};

async function fromAdvanced(t) {
  const [was] = await t.items();
  await t.open(0);
  await t.full(true);
  await t.part("ปุ่มท้ายแถว", async () => {
    await t.toRow("aq-mode");
    t.same("ค่าที่ปรับได้มีปุ่มลองค่า", await t.count(LAB.open("params.aq-mode", UI.row("aq-mode"))), 1);
    const blocked = t.field("x265", "qpfile");
    t.same("ค่าที่ใช้ไม่ได้ไม่มีปุ่มลองค่า", [blocked.use, await t.count(`${UI.row("qpfile")} [data-lab-open]`)], ["no", 0]);
  });
  await t.part("ลองค่าที่เป็นตัวเลข", async () => {
    await t.type(await t.toRow("bframes"), "8");
    await t.settled();
    await fromRow(t, "aq-mode", "params.aq-mode");
    await t.setValues(["1", "9"]);
    const button = await t.enc((css) => {
      const e = document.querySelector(css);
      return { กดได้: window.__lab.able(e), บอก: window.__lab.told(e) };
    }, LAB.go);
    t.check(
      "ค่าเกินช่วงที่ตัวเข้ารหัสรับ สั่งลองไม่ได้ และบอกว่ารับแค่ไหน",
      !(await t.values()).includes("9") || (!button.กดได้ && /0 ถึง 4/.test(button.บอก)),
      { ...button, ค่า: await t.values() },
    );
    await t.setValues(["1", "2", "3"]);
    await t.go();
    const { ask } = await t.lastRun();
    t.same("ส่งช่องกับค่าที่ใส่", ask.vary, { field: "params.aq-mode", values: ["1", "2", "3"] });
    t.same("ค่าที่ตั้งไว้แต่ยังไม่กดใช้ไปกับการลองด้วย", ask.spec.video.params.bframes, "8");
    await t.done();
    await t.rowsRight("ลอง aq-mode", await t.lastRun());
    await t.shot("ลองจากหน้าตั้งค่าละเอียด");
  });
  await t.part("ใช้แล้วกลับมาที่แถวเดิม", async () => {
    // ชุดตั้งต้นใช้ 3 อยู่แล้ว ต้องกดค่าอื่น ไม่งั้นไม่เปลี่ยนก็ผ่าน
    t.check("ค่าที่จะกดใช้ต่างจากที่ใช้อยู่", was.job.spec.video.params["aq-mode"] !== "1", was.job.spec.video.params);
    await t.tap(LAB.in("1", "use"));
    t.check(
      "ห้องปิด หน้าต่างตั้งค่ายังเปิดอยู่",
      await t.until(([room, win]) => !document.querySelector(room) && !!document.querySelector(win), [ROOM, WIN]),
    );
    const line = await t.settled(),
      { params } = (await t.lastJob()).spec.video;
    t.check("คำสั่งจริงเปลี่ยนตาม", /aq-mode=1\b/.test(line), line);
    t.same("ค่าอื่นที่ตั้งไว้ยังอยู่", [params["aq-mode"], params.bframes], ["1", "8"]);
    t.same("คิวยังไม่เปลี่ยนจนกว่าจะกดใช้ทั้งหน้าต่าง", (await t.items())[0].job.spec, was.job.spec);
  });
  await t.part("ลองค่าที่เป็นตัวเลือก", async () => {
    await fromRow(t, "me", "params.me");
    const allowed = t.field("x265", "me").choices.map((c) => c.value),
      offered = await t.enc(
        (css) => [...document.querySelectorAll(css)].map((e) => e.dataset.labValue),
        `${LAB.values} [data-lab-value]`,
      );
    t.same("ให้เลือกครบทุกค่าที่ตัวเข้ารหัสรับ ไม่มีค่าอื่น", offered.toSorted(), allowed.toSorted());
    const want = allowed.slice(0, 5);
    await t.setValues(want);
    if (allowed.length > 5) {
      const sixth = `${LAB.values} [data-lab-value="${allowed[5]}"]`;
      t.check("ครบห้าค่าแล้วเลือกเพิ่มไม่ได้", !(await t.enc((css) => window.__lab.able(document.querySelector(css)), sixth)));
    }
    await t.whole();
    t.same("ลองครบห้าค่าที่เลือก", (await t.lastRun()).ask.vary.values.toSorted(), want.toSorted());
    await t.shot("ลองค่าที่เป็นตัวเลือก");
    await t.tap(LAB.close);
  });
  await t.part("ลอง crf จากแถวของมัน", async () => {
    await fromRow(t, "crf", "rate.crf");
    await t.whole(["17", "21"]);
    await t.tap(LAB.in("17", "use"));
    await t.until((css) => !document.querySelector(css), ROOM);
    t.check("คำสั่งจริงเป็น crf 17", / -crf 17 /.test(await t.settled()));
  });
  await t.part("กดใช้ทั้งหน้าต่างแล้วลงคิว", async () => {
    const at = await t.apply();
    await t.sent("venc_queue_set", at);
    const { video } = (await t.items())[0].job.spec;
    t.same(
      "คิวได้ค่าจากห้องลองทั้งสองค่า",
      [video.params["aq-mode"], video.params.bframes, video.rate.mode, video.rate.crf],
      ["1", "8", "crf", 17],
    );
  });
}

async function twoBuilds(t) {
  await t.open(0);
  const [exe] = await t.enc(() => window.__enc.settings.encode.exes);
  await t.part("เทียบสองรุ่นของตัวเข้ารหัส", async () => {
    await t.enter("exe", "[data-encadv]");
    await t.go();
    const { ask } = await t.lastRun();
    t.same("ส่งสองรุ่น", ask.vary, { exe: ["", exe.id] });
    await t.done();
    const rows = await t.rowsRight("สองรุ่น", await t.lastRun());
    t.check(
      "แถวบอกชื่อกับรุ่น ไม่ใช่รหัส",
      rows[0].text.includes("9.1") && rows[1].text.includes(exe.version),
      rows.map((r) => r.text),
    );
    await t.shot("สองรุ่นของตัวเข้ารหัส");
    await t.tap(LAB.in(exe.id, "use"));
    await t.until((css) => !document.querySelector(css), ROOM);
    await t.settled();
    t.same("ใช้แล้วงานได้ตัวนั้น", (await t.lastJob()).spec.video.exe, exe.id);
  });
}

export const useScenes = [
  { name: "ใช้ค่านี้ลงคิวจริง", weight: 80, sim: { seed: MAIN }, run: toQueue },
  { name: "ใช้ค่านี้จากหน้าตั้งค่าละเอียด", weight: 95, sim: { seed: MAIN }, run: fromAdvanced },
  { name: "สองรุ่นของตัวเข้ารหัส", weight: 45, sim: { seed: MAIN, exes: ["x265mod"] }, run: twoBuilds },
];
