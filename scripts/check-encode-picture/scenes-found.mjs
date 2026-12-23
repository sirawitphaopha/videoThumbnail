// ฉากโปรแกรมหาให้แล้วบอก กดใช้ เปิดปิดหน้าต่าง ยกเลิก หลายเรื่องพร้อมกัน (BUGS ข้อ 1074 · ข้อตกลง 1.3 หัวข้อ 2 3)
import { MENU, WIN } from "./kit.mjs";
import { ENC, PIC, dig, jobPath } from "./names.mjs";

const EDGES = { top: 138, bottom: 134, left: 6, right: 10 };
const cropOf = (n) => (t) => t.enc((n) => window.__enc.queue.items[n].job.crop, n);
const pickRow = async (t, n) => {
  await t.page.locator("[data-enc-row] [data-enc-title]").nth(n).click();
  await t.page.waitForSelector('[data-enc-target][data-kind="one"]');
};

async function found(t) {
  await t.part("เจอขอบดำ", async () => {
    await pickRow(t, 0);
    t.check("ไฟล์ขอบดำขึ้นป้ายบอกว่าเจอขอบ", await t.until((css) => !!document.querySelector(css), ENC.found("crop")));
    const said = await t.text(ENC.found("crop"));
    t.check(
      "ป้ายบอกตัวเลขครบทั้งสี่ด้าน",
      [138, 134, 6, 10].every((n) => new RegExp(`(^|\\D)${n}(\\D|$)`).test(said)),
      said,
    );
    t.same("เจอแล้วยังไม่ตัดให้เอง", await cropOf(0)(t), null);
    await t.shot("ป้าย-ขอบดำ");
    const at = await t.mark();
    await t.tap(ENC.fix("crop"));
    if (await t.count(WIN)) await t.apply();
    const { args } = await t.sent("venc_queue_set", at);
    t.same("กดใช้แล้วส่งขอบตรงกับที่หาได้", args.crop, EDGES);
    t.check("แถวในคิวบอกว่าปรับภาพไว้", /ขอบ/.test(await t.text(`[data-enc-row] ${ENC.used}`)));
    t.same(
      "ใช้แล้วป้ายเล็กในแถวว่าเจอขอบหายไป",
      await t.enc((css) => document.querySelector("[data-enc-row]").querySelectorAll(css).length, ENC.hint("crop")),
      0,
    );
    const from = await t.mark();
    await t.tap(ENC.unfix("crop"));
    t.same("กดเลิกใช้แล้วไม่ตัดขอบ", (await t.sent("venc_queue_set", from)).args.crop, null);
    t.check("เลิกใช้แล้วปุ่มกดใช้กลับมา", await t.until((css) => !!document.querySelector(css), ENC.fix("crop")));
  });
  await t.part("ภาพสลับเส้น", async () => {
    for (const [n, name, scans] of [
      [1, "สลับเส้น", ["deint"]],
      [2, "ฟิล์ม", ["ivtc", "ivtcAnime"]],
      [3, "ปนกัน", ["deint", "ivtc", "ivtcAnime"]],
    ]) {
      await pickRow(t, n);
      const text = await t.enc((n) => window.__enc.queue.items[n].look.scan.text, n);
      t.check(`ไฟล์${name} ขึ้นป้ายตามที่ Rust บอก`, await t.reads(ENC.found("scan"), new RegExp(text.slice(0, 12))), text);
      const at = await t.mark();
      await t.tap(ENC.fix("scan"));
      if (await t.count(WIN)) await t.apply();
      const { args } = await t.sent("venc_queue_set", at),
        scan = dig(args, "spec.picture.filters.scan");
      t.check(`ไฟล์${name} กดใช้แล้วได้วิธีที่ถูก`, scans.includes(scan), scan);
    }
  });
  await t.part("ไม่มีอะไรต้องแก้", async () => {
    await pickRow(t, 4);
    await t.until(() => document.querySelector("[data-enc-target]").dataset.kind === "one");
    t.same("หนังปกติไม่ขึ้นป้ายขอบดำกับสลับเส้น", [await t.count(ENC.found("crop")), await t.count(ENC.found("scan"))], [0, 0]);
    await pickRow(t, 5);
    t.check("หนัง HDR ขึ้นป้ายบอก", await t.until((css) => !!document.querySelector(css), ENC.found("hdr")));
    for (const [press, want] of [
      [ENC.fix("hdr"), "sdr"],
      [ENC.unfix("hdr"), "keep"],
    ]) {
      const at = await t.mark();
      await t.tap(press);
      t.same(`ป้าย HDR กดแล้วสีของไฟล์ใหม่เป็น ${want}`, (await t.sent("venc_queue_set", at)).args.spec.video.hdr, want);
    }
  });
}

async function unsure(t) {
  await t.part("ขอบไม่เท่ากัน", async () => {
    await pickRow(t, 0);
    t.check(
      "บางช่วงขอบไม่เท่ากัน บอกบนป้าย",
      await t.reads(ENC.found("crop"), /บางช่วง|ไม่เท่ากัน/),
      await t.text(ENC.found("crop")),
    );
    await t.open();
    await t.tab("crop");
    t.check("ในหน้าต่างบอกซ้ำว่าบางช่วงไม่เท่ากัน", await t.reads(PIC.unsure, /ไม่เท่ากัน/));
    await t.cancel();
  });
  await t.part("กำลังหา", async () => {
    await t.enc(() => (window.__enc.lookMs = 1e8));
    await t.load([{ file: "edges", look: null }]);
    await pickRow(t, 0);
    t.same("ยังหาไม่เสร็จ บอกว่ากำลังหา ไม่ขึ้นปุ่มกดใช้", [await t.count(ENC.looking), await t.count(ENC.fix("crop"))], [1, 0]);
    await t.open();
    await t.tab("crop");
    await t.enc(() => (window.__enc.lookMs = 1500));
    await t.tap(PIC.look);
    await t.reads(PIC.look, /หยุด/);
    const from = await t.mark();
    await t.tap(PIC.look);
    t.check("กดหยุดระหว่างหา ส่งคำสั่งหยุด", !!(await t.sent("venc_stop", from)));
    t.check("หยุดแล้วไม่ขึ้นเป็นข้อผิดพลาด กดหาใหม่ได้", await t.reads(PIC.look, /หาตอนนี้/));
    await t.enc(() => (window.__enc.lookMs = 60));
    await t.tap(PIC.look);
    t.check("กดหาตอนนี้ ได้ขอบมาให้กดใช้", await t.until((css) => !!document.querySelector(css), PIC.use("crop")));
    await t.cancel();
    await t.enc(() => {
      window.__enc.queue.items[0].look = window.__enc.lookOf(window.__enc.files.edges.path);
      window.__enc.changed();
    });
    t.check("หาเสร็จแล้วป้ายขึ้นเอง", await t.until((css) => !!document.querySelector(css), ENC.fix("crop")));
  });
}

async function openClose(t) {
  await t.part("ยกเลิกแล้วค่าไม่เปลี่ยน", async () => {
    const was = await t.jobs();
    for (const [how, leave] of [
      ["ปุ่มยกเลิก", () => t.cancel()],
      ["Esc", () => t.page.keyboard.press("Escape")],
    ]) {
      await t.open(0);
      await t.tab("crop");
      await t.put("crop.top", 40);
      await t.put("rotate", 180);
      const at = await t.mark();
      await leave();
      t.check(`${how} แล้วหน้าต่างปิด`, await t.until((css) => !document.querySelector(css), WIN));
      t.same(`${how} แล้วไม่ส่งค่าไปที่คิว`, (await t.calls("venc_queue_set", at)).length, 0);
      t.same(`${how} แล้วงานในคิวเหมือนเดิมทุกช่อง`, await t.jobs(), was);
    }
  });
  await t.part("ใช้แล้วค่าถึงคิว", async () => {
    await t.open(0);
    await t.put("crop.top", 40);
    await t.put("noise.kind", "nlmeans");
    const shown = await t.lastJob(),
      at = await t.apply(),
      { args } = await t.sent("venc_queue_set", at);
    t.same("ขอบที่ส่งไปคิวตรงกับภาพที่ดูอยู่", args.crop, shown.crop);
    await t.until(() => window.__enc.queue.items[0].job.crop?.top === 40);
    const job = (await t.jobs())[0];
    t.same("ตัวกรองในคิวตรงกับภาพที่ดูอยู่ทุกช่อง", job.spec.picture, shown.spec.picture);
    t.same("เรื่องอื่นในคิวไม่เปลี่ยนตาม", (await t.jobs())[1].crop, null);
    await t.open(0);
    const again = await t.lastJob();
    t.same("เปิดใหม่ได้ค่าที่ตั้งไว้ครบ", [again.crop, again.spec.picture], [shown.crop, shown.spec.picture]);
    await t.locate("crop.top");
    t.same("ช่องขอบบนขึ้นเลขเดิม", (await t.control("crop.top")).value, "40");
    t.check("ปุ่มคืนค่าทั้งหน้าต่าง คืนครบ", (await t.tap(PIC.reset), await t.landed("noise.kind", "")) === "");
    await t.drawn();
    const back = await t.lastJob(),
      zero = (c) => !c || Object.values(c).every((n) => n === 0);
    t.same("คืนแล้วตัวกรองปิดทุกตัว", back.spec.picture.filters, await t.enc(() => window.__enc.filtersOff));
    t.check("คืนแล้วไม่ตัดขอบ", zero(back.crop), back.crop);
    await t.apply();
  });
}

async function many(t) {
  await t.part("เลือกหลายเรื่อง", async () => {
    await t.open(0, 1);
    await t.shot("หลายเรื่อง");
    for (const [id, what] of [
      ["crop", "crop.top"],
      ["text", "burn"],
    ]) {
      await t.tab(id);
      const c = await t.control(what);
      t.check(`หลายเรื่อง ${id === "crop" ? "ขอบ" : "ซับ"}ตั้งไม่ได้`, !c || c.off, c);
      t.check(
        `หลายเรื่อง บอกว่าทำไม${id === "crop" ? "ขอบ" : "ซับ"}ตั้งไม่ได้`,
        await t.reads(WIN, /เรื่องเดียว|ทีละเรื่อง|แต่ละเรื่อง/),
      );
    }
    await t.openMenu(PIC.movie);
    await t.page.locator(`${MENU} [role="option"]`).nth(1).click();
    const second = await t.enc(() => window.__enc.queue.items[1].job.src);
    await t.until((src) => window.__enc.shots.at(-1).job.src === src, second);
    t.same("เลือกดูตัวอย่างจากเรื่องที่สอง ภาพเป็นของเรื่องนั้น", (await t.lastJob()).src, second);
    await t.put("noise.kind", "hqdn3d");
    const at = await t.apply(),
      { args } = await t.sent("venc_queue_set", at);
    t.same("ส่งให้ครบทั้งสองเรื่อง", args.ids.length, 2);
    t.check("ไม่ส่งขอบกับซับไปกับหลายเรื่อง", args.crop === undefined && args.burn === undefined, args);
    t.check(
      "สองเรื่องได้ตัวกรองเดียวกัน",
      await t.until(
        (p) =>
          window.__enc.queue.items.slice(0, 2).every((i) => p.split(".").reduce((x, k) => x?.[k], i.job) === "hqdn3d"),
        jobPath("noise.kind"),
      ),
    );
  });
}

export const foundScenes = [
  {
    name: "หาให้แล้วบอก",
    run: found,
    sim: { seed: ["edges", "interlaced", "film", "mixed", "main", "hdr10"].map((file) => ({ file })) },
  },
  { name: "ขอบไม่แน่ใจ", run: unsure, sim: { seed: [{ file: "unsure" }] } },
  { name: "เปิดปิดหน้าต่าง", run: openClose, sim: { seed: [{ file: "edges" }, { file: "main" }] } },
  { name: "หลายเรื่อง", run: many, sim: { seed: [{ file: "edges" }, { file: "main" }, { file: "film" }] } },
];
