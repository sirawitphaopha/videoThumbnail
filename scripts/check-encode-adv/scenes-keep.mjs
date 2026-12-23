// ค่าอยู่ครบไหม สลับตัวเข้ารหัส ยกเลิก Esc กดใช้ เปิดใหม่ ปิดเปิดโปรแกรม บันทึกเป็นชุด แก้ชุด หลายเรื่อง (BUGS ข้อ 1061.5 1075)
import { UI, WIN } from "./names.mjs";

const seed = [{ file: "main" }, { file: "hdr10" }, { file: "vertical" }];
const params = async (t, n = 0) => (await t.items())[n].job.spec.video.params;
const title = (t) => t.text("[data-enc-target]");

export const keepScenes = [
  {
    name: "สลับตัวเข้ารหัส",
    weight: 25,
    sim: { seed },
    async run(t) {
      await t.open(0);
      await t.full(true);
      const first = (await t.lastJob()).spec.video;
      await t.tab("frame");
      await t.type(UI.row("bframes"), "8");
      await t.codec("x264");
      await t.settled();
      const fresh = (await t.lastJob()).spec.video;
      t.same("ไป x264 ไม่มีค่าของ x265 ติดมา", [fresh.encoder, fresh.params], ["x264", {}]);
      t.same("x264 ไม่นับว่าแก้อะไร", await t.enc(() => window.__adv.count("frame")), 0);
      await t.tab("frame");
      await t.type(UI.row("bframes"), "5");
      await t.tab("main");
      await t.type(UI.row("crf"), "19");
      await t.codec("svt-av1");
      await t.tab("main");
      await t.set(t.field("svt-av1", "film-grain"), { value: "10" });
      await t.settled();
      t.same("SVT-AV1 มีแค่ค่าของตัวเอง", (await t.lastJob()).spec.video.params, { "film-grain": "10" });
      await t.codec("x265");
      await t.settled();
      t.same("กลับมา x265 ค่าที่แก้ยังอยู่ครบ", (await t.lastJob()).spec.video, {
        ...first,
        params: { ...first.params, bframes: "8" },
      });
      await t.codec("x264");
      await t.settled();
      const back = (await t.lastJob()).spec.video;
      t.same("กลับมา x264 ค่ายังอยู่ ไม่ปนกัน", [back.params, back.rate.crf], [{ bframes: "5" }, 19]);
      const at = await t.apply();
      await t.sent("venc_queue_set", at);
      const now = (await t.items())[0].job.spec.video;
      t.same("กดใช้แล้วคิวได้ตัวที่เปิดอยู่ตัวเดียว", [now.encoder, now.params], ["x264", { bframes: "5" }]);
      t.same(
        "เรื่องที่ไม่ได้เลือกไม่เปลี่ยน",
        (await t.items()).slice(1).map((i) => i.job.spec.video.encoder),
        ["x265", "x265"],
      );
    },
  },
  {
    name: "ยกเลิกกับ Esc",
    weight: 25,
    sim: { seed },
    async run(t) {
      const before = await t.items();
      await t.open(0);
      await t.page.keyboard.press("Escape");
      await t.closed();
      t.check("ไม่ได้แก้อะไร Esc ปิดเลยไม่ถาม", (await t.count(UI.leave)) === 0);
      await t.open(0);
      await t.full(true);
      await t.tab("frame");
      await t.type(UI.row("bframes"), "8");
      const at = await t.mark();
      await t.page.keyboard.press("Escape");
      await t.page.waitForSelector(UI.leave);
      t.check("แก้ค้างไว้แล้วกด Esc ถามก่อนทิ้ง", (await t.count(WIN)) === 1);
      await t.shot("ถามก่อนทิ้ง");
      await t.poke("หน้าต่างถามก่อนทิ้ง", ".dlg:has([data-enc-dlg='adv-leave'])");
      await t.page.click(UI.leaveStay);
      await t.page.waitForSelector(UI.leave, { state: "detached" });
      t.same("กลับไปแก้ ค่ายังอยู่", (await t.state(UI.row("bframes"))).input, "8");
      await t.page.click(UI.cancel);
      await t.page.waitForSelector(UI.leave);
      await t.page.keyboard.press("Escape");
      await t.page.waitForSelector(UI.leave, { state: "detached" });
      t.check("Esc ปิดทีละชั้น หน้าตั้งค่ายังอยู่", (await t.count(WIN)) === 1);
      await t.page.click(UI.cancel);
      await t.page.click(UI.leaveGo);
      await t.closed();
      t.same("ทิ้งแล้วคิวไม่เปลี่ยน", await t.items(), before);
      t.same("ไม่มีคำสั่งแก้คิวหลุดออกไป", (await t.calls("venc_queue_set", at)).length, 0);
    },
  },
  {
    name: "กดใช้แล้วค่ายังอยู่",
    weight: 30,
    sim: { seed },
    async run(t) {
      await t.open(0);
      await t.full(true);
      await t.tab("frame");
      await t.type(UI.row("bframes"), "8");
      await t.tab("analysis");
      await t.type(UI.row("psy-rdoq"), "2.5");
      await t.settled();
      const sent = (await t.lastJob()).spec;
      await t.sent("venc_queue_set", await t.apply());
      const kept = await params(t);
      t.same("คิวได้ค่าที่ตั้ง", [kept.bframes, kept["psy-rdoq"]], ["8", "2.5"]);
      t.same("ช่องอื่นของงานไม่เปลี่ยน", (await t.items())[0].job.spec, sent);
      await t.open(0);
      await t.tab("frame");
      await t.reach(UI.row("bframes"));
      const again = await t.state(UI.row("bframes"));
      t.check("เปิดใหม่ ค่าที่แก้ยังอยู่และมีจุดสี", again.input === "8" && again.changed && again.dot, again);
      await t.cancel();
      await t.reopen();
      t.same("ปิดเปิดโปรแกรม คิวยังมีค่า", await params(t), kept);
      await t.open(0);
      await t.tab("analysis");
      await t.reach(UI.row("psy-rdoq"));
      t.same("ปิดเปิดโปรแกรม หน้าต่างยังโชว์ค่า", (await t.state(UI.row("psy-rdoq"))).input, "2.5");
      await t.page.click(UI.resetAll);
      await t.settled();
      await t.sent("venc_queue_set", await t.apply());
      t.same("คืนทั้งหมดแล้วใช้ ได้ค่าของชุดเดิม", await params(t), { preset: "slow", "aq-mode": "3" });
      t.same("ชื่อชุดกลับเป็นชุดเดิม ไม่ค้างว่าแก้จาก", (await t.items())[0].preset, "matroska-h265-hq");
    },
  },
  {
    name: "ทั้งคิวกับหลายเรื่อง",
    weight: 20,
    sim: { seed },
    async run(t) {
      await t.open();
      await t.full(true);
      await t.tab("frame");
      await t.type(UI.row("bframes"), "6");
      t.check(
        "ช่วงเวลาตั้งไม่ได้เมื่อไม่ได้เลือกเรื่องเดียว",
        await (async () => {
          await t.tab("rate");
          await t.enc((css) => document.querySelector(css).scrollIntoView({ block: "center" }), UI.zones);
          return t.enc(
            (css) =>
              document.querySelector(css).hasAttribute("data-off") &&
              /[ก-๙]/.test(document.querySelector(css).innerText),
            UI.zones,
          );
        })(),
      );
      await t.sent("venc_queue_set", await t.apply());
      t.same(
        "ไม่ได้เลือกเรื่องไหน ได้ครบทั้งคิว",
        (await t.items()).map((i) => i.job.spec.video.params.bframes),
        ["6", "6", "6"],
      );
      await t.open(1, 2);
      await t.tab("frame");
      await t.type(UI.row("bframes"), "3");
      await t.sent("venc_queue_set", await t.apply());
      t.same(
        "เลือกสองเรื่อง ได้เฉพาะสองเรื่องนั้น",
        (await t.items()).map((i) => i.job.spec.video.params.bframes),
        ["6", "3", "3"],
      );
    },
  },
  {
    name: "บันทึกเป็นชุด",
    weight: 30,
    sim: { seed },
    async run(t) {
      await t.open(0);
      await t.full(true);
      await t.codec("x264");
      await t.tab("frame");
      await t.type(UI.row("ref"), "7");
      await t.set(t.field("x264", "deblock"), { value: "-2:-1" });
      await t.settled();
      const spec = (await t.lastJob()).spec;
      await t.page.click(UI.save);
      await t.page.waitForSelector(UI.saveDlg);
      await t.page.fill(`${UI.saveDlg} input`, "ชุดลองละเอียด");
      await t.shot("บันทึกเป็นชุด");
      const at = await t.mark();
      await t.page.keyboard.press("Enter");
      const saved = await t.sent("venc_my_preset_save", at);
      t.same("ชุดที่บันทึกมีค่าครบทุกตัว", saved.args.spec.video, spec.video);
      await t.page.waitForSelector(UI.saveDlg, { state: "detached" });
      t.check("บันทึกแล้วยังอยู่ในหน้าต่างเดิม", (await t.count(WIN)) === 1);
      t.same("เทียบกับชุดใหม่แล้วไม่มีช่องไหนต่าง", await t.enc(() => window.__adv.count("frame")), 0);
      await t.cancel();
      t.same("ยังไม่กดใช้ คิวไม่เปลี่ยน", (await t.items())[0].job.spec.video.encoder, "x265");
      await t.part("เรียกคืนให้เรื่องอื่น", async () => {
        await t.page.locator("[data-enc-row] [data-enc-title]").nth(1).click();
        await t.choose("[data-enc-preset]", "ชุดลองละเอียด");
        await t.until(() => window.__enc.queue.items[1].job.spec.video.encoder === "x264");
        t.same("เรียกชุดกลับมาได้ค่าครบ", (await t.items())[1].job.spec.video, spec.video);
        await t.page.click(UI.openPreset);
        await t.page.waitForSelector(`${WIN}[data-for="preset"][data-ready]`);
        await t.tab("frame");
        await t.type(UI.row("ref"), "9");
        const from = await t.mark();
        await t.page.click(UI.ok);
        const edit = await t.sent("venc_my_preset_save", from);
        t.check(
          "แก้ชุดแล้วบันทึกทับชุดเดิม ไม่ใช่ชุดใหม่",
          edit.args.id && edit.args.name === "ชุดลองละเอียด" && edit.args.spec.video.params.ref === "9",
          edit.args,
        );
        await t.closed();
        t.check(
          "เรื่องที่ใช้ชุดนี้ได้ค่าใหม่ด้วย",
          await t.until(() => window.__enc.queue.items[1].job.spec.video.params.ref === "9"),
        );
      });
      t.check("หัวแผงขวายังบอกว่าตั้งให้ใคร", /[ก-๙]/.test(await title(t)));
    },
  },
];
