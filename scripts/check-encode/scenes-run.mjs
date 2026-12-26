// ฉากเดินคิว เริ่ม พัก หยุด เปลี่ยนหน้า ปิดเปิดโปรแกรม จบแล้วหลับหรือปิดเครื่อง (BUGS ข้อ 1069 · รายงานข้อ 18.2.7 18.2.8 18.7.4)
import { PAGE, row } from "./kit.mjs";

const states = (t) => t.enc(() => window.__enc.queue.items.map((i) => i.state));
const hold = (t, at) => t.enc((at) => (window.__enc.hold = at), at);
const working = (n) => window.__enc.queue.items.filter((i) => i.state === "work").length === n;

async function run(t) {
  const ids = (await t.items()).map((i) => i.id);
  await t.part("ค่าของการเดินคิว", async () => {
    const jobs = () => t.enc(() => window.__enc.settings.encode.jobs);
    await t.tap("[data-enc-jobs-more]");
    t.check("เพิ่มจำนวนทำพร้อมกันเป็นสอง", await t.until(() => window.__enc.settings.encode.jobs === 2), await jobs());
    for (let i = 0; i < 8; i++) await t.page.click("[data-enc-jobs-more]", { force: true });
    t.check("ทำพร้อมกันสูงสุด 8 เรื่อง", await t.until(() => window.__enc.settings.encode.jobs === 8), await jobs());
    for (let i = 0; i < 9; i++) await t.page.click("[data-enc-jobs-less]", { force: true });
    t.check("ต่ำสุดหนึ่งเรื่อง", await t.until(() => window.__enc.settings.encode.jobs === 1), await jobs());
    await t.tap("[data-enc-priority]");
    t.check("ปิดให้โปรแกรมอื่นใช้เครื่องก่อน", await t.until(() => window.__enc.settings.encode.priority === "normal"));
    await t.tap("[data-enc-priority]");
    t.check("เปิดให้โปรแกรมอื่นใช้เครื่องก่อน", await t.until(() => window.__enc.settings.encode.priority === "idle"));
  });
  await t.part("กำลังทำ", async () => {
    await hold(t, 40);
    await t.tap("[data-enc-start]");
    t.check("กดเริ่มแล้วทำเรื่องแรกเรื่องเดียว", await t.until(working, 1), await states(t));
    t.check("แถบความคืบหน้าขึ้นที่ 40%", await t.reads(`${row(ids[0])} [data-enc-pct]`, /40/));
    const wide = await t.enc((r) => {
      const bar = document.querySelector(`${r} [data-enc-bar]`);
      return { ส่วน: Math.round(bar.position * 100), กว้าง: Math.round(bar.getBoundingClientRect().width) };
    }, row(ids[0]));
    t.check("ความยาวแถบตรงกับตัวเลข คลาดไม่เกิน 2", Math.abs(wide.ส่วน - 40) <= 2 && wide.กว้าง > 60, wide);
    const line = await t.text(row(ids[0]));
    t.check(
      "บอกเฟรมต่อวินาทีกับเวลาที่เหลือ",
      /6[12](\.8)?/.test(await t.text(`${row(ids[0])} [data-enc-fps]`)) &&
        /\d/.test(await t.text(`${row(ids[0])} [data-enc-eta]`)),
      line,
    );
    t.check("บอกว่ากำลังทำขั้นไหน", /เข้ารหัสภาพ/.test(line), line);
    t.check("ตอนทำอยู่ ปุ่มเริ่มไม่ชวนให้กดซ้ำ", !(await t.count("[data-enc-start]:not([aria-disabled=true]):not([disabled])")));
    t.same("เรื่องที่กำลังทำ ไม่มีปุ่มเอาออก", await t.count(`${row(ids[0])} [data-enc-remove]:not([aria-disabled=true])`), 0);
    await t.shot("กำลังทำ-40");
  });
  await t.part("เปลี่ยนหน้าไปมา", async () => {
    await t.tap('[data-nav="shelf"]');
    await hold(t, null);
    t.check("ไปหน้าอื่น งานเดินต่อจนเรื่องแรกเสร็จ", await t.until(() => window.__enc.queue.items[0].state === "done"));
    await t.tap('[data-nav="encode"]');
    await t.page.waitForSelector(PAGE, { state: "visible" });
    await t.agree("กลับมาหน้า encode");
  });
  await t.part("เรื่องที่พังไม่หยุดคิว", async () => {
    t.check(
      "เรื่องที่สองพัง แล้วไปเรื่องที่สามต่อเอง",
      await t.until(
        () =>
          window.__enc.queue.items[1].state === "fail" && ["work", "done"].includes(window.__enc.queue.items[2].state),
        null,
        8000,
      ),
      await states(t),
    );
    t.check("เหตุผลขึ้นใต้แถวที่พัง", await t.reads(`${row(ids[1])} [data-enc-why]`, /เสียกลางเรื่อง/));
  });
  await t.part("พัก", async () => {
    // ค้างไว้ในจังหวะเดียวกับที่เห็นว่าเริ่ม สั่งทีหลังตอนเครื่องงานเต็ม เรื่องจบไปก่อนแล้วปุ่มพักหาย
    await t.until(() => {
      const on = [2, 3].some((i) => window.__enc.queue.items[i].state === "work");
      if (on) window.__enc.hold = 70;
      return on;
    });
    await hold(t, 70);
    t.check("ปุ่มบอกตรง ๆ ว่าพักหลังจบเรื่องนี้", /พักหลังจบเรื่องนี้/.test(await t.text("[data-enc-pause]")));
    await t.tap("[data-enc-pause]");
    t.check(
      "กดพักแล้วปุ่มเปลี่ยนสถานะ",
      await t.until(
        () => window.__enc.queue.pausing && document.querySelector("[data-enc-pause]")?.hasAttribute("data-on"),
      ),
    );
    t.check(
      "กดแล้วบอกว่ากำลังจะพัก ไม่ใช่หยุดไปแล้ว",
      await t.reads(".enc-foot, [data-enc-count]", /จะพัก|รอพัก/),
      await t.text(".enc-foot"),
    );
    await t.tap("[data-enc-pause]");
    t.check("กดซ้ำแล้วเลิกพัก", await t.until(() => !window.__enc.queue.pausing));
    await t.tap("[data-enc-pause]");
    const before = (await states(t)).filter((s) => s === "wait").length;
    await hold(t, null);
    t.check("พักแล้วจบเรื่องที่ทำอยู่ ไม่หยิบเรื่องถัดไป", await t.until(() => !window.__enc.queue.running));
    t.same("พักแล้วจำนวนเรื่องที่รอเท่าเดิม", (await states(t)).filter((s) => s === "wait").length, before);
    await t.agree("พักแล้ว");
  });
  await t.part("หยุดทีละเรื่องกับทั้งคิว", async () => {
    await hold(t, 50);
    await t.tap("[data-enc-jobs-more]");
    await t.tap("[data-enc-start]");
    t.check("ทำพร้อมกันสองเรื่องตามที่ตั้ง", await t.until(working, 2), await states(t));
    const [one] = (await t.items()).filter((i) => i.state === "work");
    await t.tap(`${row(one.id)} [data-enc-stopone]`);
    t.check(
      "หยุดเรื่องเดียว เรื่องนั้นเป็นหยุด ไม่ใช่พัง",
      await t.until((id) => window.__enc.queue.items.find((i) => i.id === id).state === "stop", one.id),
    );
    t.check(
      "เรื่องอื่นยังทำต่อ",
      await t.until(() => window.__enc.queue.running && window.__enc.queue.items.some((i) => i.state === "work")),
    );
    await t.tap("[data-enc-stop]");
    if (await t.count(".dlg")) await t.page.locator(".dlg .btn-danger, .dlg .btn-main").first().click();
    t.check(
      "หยุดทั้งคิว ไม่มีเรื่องที่ทำอยู่",
      await t.until(() => !window.__enc.queue.running && !window.__enc.queue.items.some((i) => i.state === "work")),
    );
    await t.agree("หยุดทั้งคิวแล้ว");
  });
}

/** เริ่มเฉพาะบางเรื่อง เรื่องอื่นยังรอ */
async function some(t) {
  const ids = (await t.items()).map((i) => i.id);
  await t.part("หยุดระหว่างเตรียมเริ่ม", async () => {
    await t.enc(() => (window.__enc.startMs = 8000));
    await t.tap("[data-enc-start]");
    t.check("กดเริ่มแล้วปุ่มบอกว่ากำลังเตรียม", await t.reads("[data-enc-start]", /กำลังเตรียม/));
    await t.layout("กำลังเตรียมเริ่ม");
    await t.shot("กำลังเตรียมเริ่ม");
    await t.tap("[data-enc-stop]");
    t.check(
      "หยุดระหว่างเตรียมได้ ปุ่มเริ่มกลับมา ไม่มีเรื่องไหนเริ่ม",
      (await t.reads("[data-enc-start]", /เริ่ม 4 เรื่อง/)) && !(await t.enc(() => window.__enc.queue.running)),
      await states(t),
    );
    t.same("หยุดเองแล้วไม่ขึ้นเป็นหน้าต่างข้อผิดพลาด", await t.count(".dlg"), 0);
    await t.enc(() => (window.__enc.startMs = 0));
  });
  await t.part("เริ่มเฉพาะเรื่อง", async () => {
    await t.tap(`${row(ids[2])} [data-enc-one]`);
    t.check("ปุ่มเริ่มเรื่องนี้ ทำเรื่องนั้นจนเสร็จ", await t.until(() => window.__enc.queue.items[2].state === "done"));
    await t.until(() => !window.__enc.queue.running);
    t.same("เรื่องอื่นยังรอ", await states(t), ["wait", "wait", "done", "wait"]);
    for (const i of [1, 3]) await t.page.locator(`${row(ids[i])} [data-enc-title]`).click({ modifiers: ["Control"] });
    await t.tap("[data-enc-startsel]");
    t.check(
      "เริ่มเฉพาะที่เลือก ทำสองเรื่องนั้นจนเสร็จ",
      await t.until(() => [1, 3].every((i) => window.__enc.queue.items[i].state === "done")),
      await states(t),
    );
    t.same("เรื่องที่ไม่ได้เลือกยังรอ", (await states(t))[0], "wait");
    await t.agree("เริ่มเฉพาะที่เลือกแล้ว");
  });
}

/** ปิดโปรแกรมกลางคิวแล้วเปิดใหม่ */
async function reopen(t) {
  await t.part("ปิดแล้วเปิดใหม่", async () => {
    await t.tap("[data-enc-start]");
    await t.until(working, 1);
    await t.reopen();
    t.same("เปิดใหม่ คิวยังอยู่ครบ เรื่องที่ค้างกลับเป็นรอ", await states(t), ["wait", "wait"]);
    t.check(
      "ไม่เริ่มเอง และขึ้นแถบให้กดทำต่อ",
      (await t.until(() => !!document.querySelector("[data-enc-resume]"))) &&
        !(await t.enc(() => window.__enc.queue.running)),
    );
    await t.agree("เปิดใหม่");
    await t.layout("แถบทำต่อ");
    await t.shot("เปิดใหม่-แถบทำต่อ");
    await t.tap("[data-enc-resume-x]");
    t.check("ปิดแถบได้", await t.until(() => !document.querySelector("[data-enc-resume]")));
    await t.reopen();
    await hold(t, null);
    await t.tap("[data-enc-resume-go]");
    t.check(
      "กดทำต่อแล้วแถบหายและคิวเดิน",
      await t.until(
        () =>
          !document.querySelector("[data-enc-resume]") &&
          (window.__enc.queue.running || window.__enc.queue.items[0].state === "done"),
      ),
    );
    t.check(
      "ทำต่อจนเสร็จทั้งสองเรื่อง",
      await t.until(() => window.__enc.queue.items.every((i) => i.state === "done"), null, 9000),
      await states(t),
    );
  });
}

/** จบคิวแล้วให้เครื่องหลับหรือปิด · นาฬิกาปลอมของ Playwright เลื่อน 60 วินาทีได้ทันที */
async function power(t) {
  const again = async (kind) => {
    await t.load([{ file: "vertical" }]);
    await t.enc(
      (kind) =>
        Object.assign(window.__enc, {
          powered: null,
          hold: null,
          queue: Object.assign(window.__enc.queue, { after: kind }),
        }),
      kind,
    );
    await t.enc(() => window.__enc.changed());
    await t.tap("[data-enc-start]");
    await t.page.waitForSelector('[data-enc-dlg="power"]', { timeout: 8000 });
  };
  const powered = () => t.enc(() => window.__enc.powered);
  await t.part("เลือกว่าเสร็จแล้วทำอะไร", async () => {
    await t.choose("[data-enc-after]", /หลับ/);
    t.check("เลือกให้เครื่องหลับ", await t.until(() => window.__enc.queue.after === "sleep"));
    await t.choose("[data-enc-after]", /ปิดเครื่อง/);
    await t.page.waitForSelector('[data-enc-dlg="shutdown"]');
    t.check("เลือกปิดเครื่อง ถามยืนยันก่อน ยังไม่ตั้ง", (await t.enc(() => window.__enc.queue.after)) === "sleep");
    await t.layout("หน้าต่างยืนยันปิดเครื่อง", ".dlg");
    await t.shot("หน้าต่าง-ปิดเครื่อง");
    await t.tap("[data-enc-shutdown-go]");
    t.check("ยืนยันแล้วตั้งให้ปิดเครื่อง", await t.until(() => window.__enc.queue.after === "shutdown"));
  });
  await t.part("นับถอยหลังแล้วยกเลิก", async () => {
    await again("sleep");
    const left = Number(/\d+/.exec(await t.text("[data-enc-left]"))[0]);
    t.check("จบคิวแล้วนับถอยหลังจาก 60 วินาที", left >= 57 && left <= 60, left);
    await t.layout("หน้าต่างนับถอยหลัง", ".dlg");
    await t.shot("หน้าต่าง-นับถอยหลัง");
    await t.poke("หน้าต่างนับถอยหลัง", ".dlg");
    await t.tap("[data-enc-power-x]");
    await t.page.clock.fastForward(70_000);
    t.same("ยกเลิกแล้วเลย 70 วินาทีเครื่องไม่หลับ", await powered(), null);
  });
  await t.part("กดทำเลย", async () => {
    await again("sleep");
    await t.tap("[data-enc-power-now]");
    t.check("กดทำเลย สั่งหลับทันที", await t.until(() => window.__enc.powered === "sleep"), await powered());
  });
  await t.part("นับจนครบ", async () => {
    await again("shutdown");
    await t.page.clock.runFor(50_000);
    t.same("ครบ 50 วินาทียังไม่สั่ง", await powered(), null);
    await t.page.clock.runFor(12_000);
    t.check(
      "ครบ 60 วินาทีสั่งปิดเครื่องหนึ่งครั้ง",
      (await powered()) === "shutdown" &&
        (await t.calls("venc_power")).filter((c) => c.args.kind === "shutdown").length === 1,
      await powered(),
    );
  });
}

/** คิว AI ของหน้าติดแท็กเริ่มก่อน คิวนี้รอ และบอกว่ารออะไร (BUGS ข้อ 1231) */
async function afterAi(t) {
  const tell = (state, running) =>
    t.enc(
      ([state, running]) => {
        window.__emit("film-hint-queue", { jobs: [{ id: "ai", state }], running: true, waits: null });
        window.__emit("venc-queue", { ...structuredClone(window.__enc.queue), running });
      },
      [state, running],
    );
  await t.part("รอ AI", async () => {
    await tell("work", true);
    t.check("กดเริ่มแล้วบอกว่ารอ AI", await t.reads("[data-enc-ai]", /รอคิว AI ก่อน/));
    await t.layout("แถบล่างตอนรอ AI", ".enc-total");
    await t.shot("รอ-AI");
    await tell("done", true);
    t.check("AI เสร็จแล้วข้อความหายไป", await t.until(() => !document.querySelector("[data-enc-ai]")));
    await tell("work", false);
    t.check("ยังไม่กดเริ่ม ไม่บอกว่ารอ", await t.until(() => !document.querySelector("[data-enc-ai]")));
  });
}

export const runScenes = [
  { name: "รอคิว AI", run: afterAi, sim: { seed: [{ file: "main" }] } },
  {
    name: "เดินคิว",
    run,
    sim: {
      seed: ["vertical", "broken", "hdr10", "main", "english", "main"].map((file, i) => ({
        file,
        ...(i === 5 ? { cut: [1, 5] } : {}),
      })),
    },
  },
  {
    name: "เริ่มเฉพาะเรื่อง",
    run: some,
    sim: { seed: ["main", "hdr10", "vertical", "english"].map((file) => ({ file })), steps: 8 },
  },
  { name: "ปิดเปิดใหม่", run: reopen, sim: { seed: [{ file: "main" }, { file: "vertical" }], hold: 30 } },
  { name: "หลับหรือปิดเครื่อง", run: power, sim: { seed: [{ file: "vertical" }], steps: 8 }, clock: true },
];
