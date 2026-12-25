// เครื่องเล่นปลายทาง ช่องพิมพ์เพิ่มเอง แถวที่โปรแกรมเติมเอง ช่องทุกชนิด และตัวเข้ารหัสที่ไม่มีค่าละเอียด (BUGS ข้อ 1075)
import { DEVICES, TABLE } from "../check-encode/adv-data.mjs";
import { MENU } from "../check-encode/kit.mjs";
import { options } from "./menu.mjs";
import { DLG, IN, UI, WIN } from "./names.mjs";

const seed = [{ file: "main" }, { file: "hdr10" }];
const OVER = "[data-adv-over]";

const everyKind = {
  name: "ทุกชนิดของช่องด้วยเมาส์กับแป้นจริง",
  weight: 30,
  sim: { seed },
  async run(t) {
    await t.open(0);
    await t.full(true);
    await t.codec("x264");
    const value = async (name) => {
      await t.settled();
      return (await t.lastJob()).spec.video.params[name];
    };
    const box = (name) => `${WIN} ${UI.row(name)} ${IN.box}`;
    await t.part("คำพิเศษตัวเดียวเป็นปุ่ม", async () => {
      await t.tab("rate");
      await t.reach(UI.row("ratetol"));
      await t.page.click(`${box("ratetol")} ${IN.word("inf")}`);
      t.same("กดไม่จำกัด ส่ง inf", await value("ratetol"), "inf");
      await t.page.click(`${box("ratetol")} ${IN.word("inf")}`);
      t.same("กดซ้ำเลิกตั้ง", await value("ratetol"), undefined);
    });
    await t.part("ช่องไฟล์", async () => {
      await t.enc(() => (window.__encPick = ["D:\\ตาราง ของฉัน\\jm.cfg"]));
      await t.reach(UI.row("cqmfile"));
      await t.page.click(`${box("cqmfile")} [data-adv-browse]`);
      t.same("เลือกไฟล์จากเครื่องแล้วลงช่อง", await value("cqmfile"), "D:\\ตาราง ของฉัน\\jm.cfg");
      await t.type(UI.row("cqmfile"), "E:\\b.cfg");
      t.same("พิมพ์ที่อยู่เองก็ได้", await value("cqmfile"), "E:\\b.cfg");
      await t.reset(UI.row("cqmfile"));
    });
    // เลือกหนังลงช่องนี้แล้วหนังถูกเขียนทับ ปุ่มจึงต้องให้ตั้งชื่อใหม่ ไม่ใช่เลือกไฟล์ที่มี (AUDIT encode ข้อ 1)
    await t.part("ช่องที่ตัวเข้ารหัสเขียนไฟล์ออก", async () => {
      await t.tab("misc");
      await t.reach(UI.row("dump-yuv"));
      const browse = `${box("dump-yuv")} [data-adv-browse]`,
        said = await t.page
          .locator(browse)
          .evaluate((e) => `${e.getAttribute("aria-label")} ${e.title} ${e.textContent}`);
      t.check("ปุ่มบอกว่าตั้งชื่อไฟล์ใหม่", said.includes("ตั้งชื่อไฟล์ใหม่"), said);
      await t.enc(() => (window.__encPick = ["D:\\ภาพ ดิบ\\a.yuv"]));
      await t.page.click(browse);
      t.same("ตั้งชื่อแล้วลงช่อง", await value("dump-yuv"), "D:\\ภาพ ดิบ\\a.yuv");
      await t.reset(UI.row("dump-yuv"));
    });
    await t.part("เลือกได้หลายตัว", async () => {
      await t.tab("analysis");
      await t.reach(UI.row("partitions"));
      await t.page.click(`${box("partitions")} ${IN.many("none")}`);
      t.same("none ตัวเดียว", await value("partitions"), "none");
      await t.page.click(`${box("partitions")} ${IN.many("i4x4")}`);
      await t.page.click(`${box("partitions")} ${IN.many("p8x8")}`);
      t.same("เลือกตัวอื่นแล้ว none ออก เรียงตามรายการ", await value("partitions"), "p8x8,i4x4");
    });
    await t.part("ค่าย่อยกับคำพิเศษ", async () => {
      await t.tab("frame");
      await t.set(t.field("x264", "deblock"), { value: "-1:-2" });
      t.same("deblock สองช่อง", await value("deblock"), "-1:-2");
      await t.page.click(`${box("deblock")} ${IN.word("false")}`);
      t.same("ปิดการกรองขอบบล็อก", await value("deblock"), "false");
    });
    await t.part("ข้อความกับสวิตช์", async () => {
      await t.set(t.field("x264", "open-gop"), {});
      t.same("เปิดสวิตช์", await value("open-gop"), "1");
      await t.tab("misc");
      await t.type(UI.row("sar"), "8:9");
      t.same("ข้อความ", await value("sar"), "8:9");
    });
    await t.part("คำพิเศษหลายตัวเป็นดรอปดาวน์", async () => {
      await t.codec("x265");
      await t.tab("frame");
      await t.reach(UI.row("keyint"));
      await t.page.click(`${box("keyint")} [data-adv-words] .dd`);
      await t.page.waitForSelector(MENU);
      await t.option("ไม่จำกัด");
      t.same("เลือกไม่จำกัด ส่ง -1", await value("keyint"), "-1");
    });
    await t.part("กล่องคำอธิบาย", async () => {
      const tip = `${UI.row("bframes")} [data-info]`;
      await t.reach(UI.row("bframes"));
      await t.page.click(tip);
      await t.page.waitForSelector(".infotip");
      const said = await t.text(".infotip"),
        f = t.field("x265", "bframes");
      t.check(
        "ⓘ เล่าความหมายกับคำแนะนำของค่านี้",
        [f.what, f.tip].every((x) => said.includes(x)),
        said,
      );
      await t.poke("กล่องคำอธิบาย", ".infotip");
      await t.shot("กล่องคำอธิบาย");
      await t.page.keyboard.press("Escape");
      t.check("Esc ปิดแค่กล่องคำอธิบาย", (await t.count(".infotip")) === 0 && (await t.count(WIN)) === 1);
    });
    await t.page.click(UI.cmd);
    await t.cancel();
  },
};

/** เลือก ISO แล้วโปรแกรมทำตารางให้ ตัวที่แนบส่งให้ aom ได้ ส่วน SVT-AV1 ต้องสลับไปตัวต้นฉบับ (BUGS ข้อ 1159) */
const grain = {
  name: "ตารางเกรนจากค่า ISO",
  weight: 15,
  sim: { seed, exes: ["svt"] },
  async run(t) {
    await t.open(0);
    await t.full(true);
    const pick = async (codec, name, iso) => {
      const row = `${WIN} ${UI.row(name)}`;
      await t.reach(UI.row(name));
      await t.page.click(`${row} [data-adv-words] .dd`);
      await t.page.waitForSelector(MENU);
      t.same(`${codec} มี ISO ให้เลือกเจ็ดค่า`, (await options(t)).filter((o) => o.text.startsWith("ISO")).length, 7);
      await t.option(`ISO ${iso}`);
      await t.settled();
      t.same(`${codec} ค่าที่เลือกลงงาน`, (await t.lastJob()).spec.video.params[name], `iso:${iso}`);
      t.check(`${codec} ปุ่มขึ้นค่าที่เลือก`, (await t.text(`${row} [data-adv-words]`)).includes(`ISO ${iso}`));
      t.same(`${codec} ช่องไฟล์ว่าง ไม่ขึ้นคำภายใน`, await t.page.inputValue(`${row} ${IN.box} input`), "");
      const line = await t.text(UI.cmd);
      t.check(`${codec} คำสั่งใช้ตารางของค่า ISO นั้น`, line.includes(`partial-grain-iso${iso}.tbl`), line);
    };
    await t.codec("aom");
    await t.tab("main");
    await pick("aom", "film-grain-table", "800");
    await t.shot("ตารางเกรน-aom", DLG);
    await t.codec("svt-av1");
    await t.tab("main");
    const swap = `${WIN} ${UI.row("fgs-table")} [data-adv-switch]`;
    await t.reach(UI.row("fgs-table"));
    t.same("SVT-AV1 ที่แนบใช้ตารางไม่ได้ มีปุ่มสลับตัว", await t.count(swap), 1);
    await t.page.click(swap);
    await t.settled();
    t.check("กดแล้วเป็นตัวต้นฉบับ", !!(await t.lastJob()).spec.video.exe);
    await pick("SVT-AV1", "fgs-table", "3200");
    await t.shot("ตารางเกรน-svt", DLG);
    await t.page.click(`${WIN} [data-adv-exe] .dd`);
    await t.page.waitForSelector(MENU);
    await t.option("ffmpeg");
    await t.settled();
    const { exe, params } = (await t.lastJob()).spec.video;
    t.same("กลับไปตัวที่แนบ ตารางเกรนไม่ไปกับงาน", [exe, params["fgs-table"]], ["", undefined]);
    t.check("แต่ค่าที่เลือกไว้ยังเห็นอยู่", (await t.text(`${WIN} ${UI.row("fgs-table")}`)).includes("3200"));
    await t.cancel();
  },
};

const device = {
  name: "เครื่องเล่นปลายทาง",
  weight: 20,
  sim: { seed },
  async run(t) {
    await t.open(0);
    const css = UI.own("device");
    await t.reach(css);
    await t.page.click(`${css} .dd`);
    await t.page.waitForSelector(MENU);
    const list = await options(t);
    t.check(
      `มีเครื่องเล่นครบ ${DEVICES.length} เครื่อง`,
      DEVICES.every((d) => list.some((o) => o.text.startsWith(d.name))),
      list.map((o) => o.text),
    );
    await t.option("Blu-ray");
    t.check("H.265 กับ Blu-ray บอกว่าเล่นไม่ได้", await t.reads(OVER, /H\.265 ไม่ได้/, 3000));
    t.check("เป็นคำเตือน ยังกดใช้ได้", (await t.page.getAttribute(UI.ok, "aria-disabled")) !== "true");
    const under = await t.enc(
      ([over, list]) =>
        document.querySelector(over).getBoundingClientRect().bottom -
        document.querySelector(list).getBoundingClientRect().bottom,
      [OVER, UI.list],
    );
    t.check("เห็นคำเตือนเลยโดยไม่ต้องเลื่อนหา", under <= 1, `อยู่ใต้ขอบล่าง ${Math.round(under)} px`);
    await t.shot("เครื่องเล่นปลายทาง", DLG);
    await t.full(true);
    await t.codec("x264");
    await t.settled();
    t.same("ทำตามคำเตือนเปลี่ยนไป x264 เครื่องที่เลือกยังอยู่", (await t.lastJob()).spec.video.device, "bluray");
    if ((await t.lastJob()).spec.video.device !== "bluray") {
      await t.tab("main");
      await t.put(css, "choice", { value: "Blu-ray" });
    }
    await t.tab("frame");
    await t.type(UI.row("ref"), "9");
    await t.tab("main");
    await t.reach(css);
    const said = await t.reads(OVER, /ไม่เกิน 6 ที่ตั้งไว้ 9/, 3000);
    t.check("เฟรมอ้างอิงเกินที่เครื่องรับ บอกเลขที่รับกับที่ตั้ง", said, await t.enc((o) => window.__see.said(o), OVER));
    await t.settled();
    t.same("รหัสเครื่องลงงาน", (await t.lastJob()).spec.video.device, "bluray");
    await t.page.click(UI.resetAll);
    await t.settled();
    t.check("คืนทั้งหมดแล้วไม่เจาะจงเครื่อง", !(await t.lastJob()).spec.video.device);
    await t.cancel();
  },
};

const extraWords = {
  name: "พิมพ์ค่าเพิ่มเอง",
  weight: 15,
  sim: { seed },
  async run(t) {
    await t.open(0);
    const before = await t.settled();
    await t.page.fill(UI.extra, "-g 240 -metadata title=ลอง");
    t.check("ต่อท้ายคำสั่ง", (await t.settled()).includes("-g 240 -metadata title=ลอง"));
    t.same("ลงช่อง extra ของงาน", (await t.lastJob()).spec.video.extra, "-g 240 -metadata title=ลอง");
    for (const [text, why, say] of [
      ["240", /ขีด/, "ไม่ได้อยู่หลังตัวเลือก"],
      ["-crf 10", /โปรแกรมตั้งให้/, "ตัวเลือกที่โปรแกรมตั้งเอง"],
      ['-metadata "ค้าง', /คำพูด/, "เครื่องหมายคำพูดไม่ปิด"],
      ["-x265-params ctu-info=1", /ห้ามใช้/, "ค่าที่ห้ามใช้"],
    ]) {
      await t.page.fill(UI.extra, text);
      const told = await t.until(
        ([win, why]) => new RegExp(why).test(document.querySelector(win).innerText),
        [WIN, why.source],
        3000,
      );
      t.check(`${say} บอกเหตุผล`, told, await t.text(UI.stuck).catch(() => ""));
      t.check(`${say} กดใช้ไม่ได้`, (await t.page.getAttribute(UI.ok, "aria-disabled")) === "true");
    }
    await t.page.fill(UI.extra, "");
    t.same("ลบแล้วคำสั่งเหมือนเดิม", await t.settled(), before);
    await t.cancel();
  },
};

const ownRows = {
  name: "ช่องที่โปรแกรมเติมเอง",
  weight: 25,
  sim: { seed },
  async run(t) {
    await t.open(0);
    await t.part("วิธีคุมคุณภาพ", async () => {
      const mode = async (label) => {
        await t.put(UI.own("rate.mode"), "choice", { value: label });
        await t.settled();
        return (await t.lastJob()).spec.video.rate;
      };
      await t.put(UI.own("rate.mode"), "choice", { value: "บิตเรตเฉลี่ย" });
      const row = UI.row("bitrate");
      t.check(
        "เลือกบิตเรตแล้วยังไม่ใส่เลข กดใช้ไม่ได้พร้อมเหตุผล",
        await t.until(
          ([ok, css]) =>
            document.querySelector(ok).getAttribute("aria-disabled") === "true" &&
            /บิตเรต/.test(window.__adv.state(css).why),
          [UI.ok, row],
          2000,
        ),
        await t.state(row),
      );
      await t.type(row, "5000");
      await t.settled();
      const { rate } = (await t.lastJob()).spec.video;
      t.same("ใส่เลขแล้วลงงาน", [rate.mode, rate.kbps], ["bitrate", 5000]);
      t.check("คำสั่งสองรอบขึ้นครบสองบรรทัด", (await t.count(UI.run)) === 2, await t.count(UI.run));
      t.check("crf จางเพราะไม่ได้ใช้ตอนนี้", (await t.state(UI.row("crf"))).off === "idle");
      t.same("กลับเป็นล็อกคุณภาพ", (await mode("ล็อกคุณภาพ")).mode, "crf");
      t.same("จำกัดขนาดไฟล์", (await mode("จำกัดขนาดไฟล์")).mode, "size");
      await t.type(UI.own("rate.sizeMb"), "300");
      await t.settled();
      t.same("ขนาดไฟล์ลงงาน", (await t.lastJob()).spec.video.rate.sizeMb, 300);
    });
    await t.part("เพดานบิตเรต", async () => {
      await t.page.click(UI.resetAll);
      await t.full(true);
      await t.tab("rate");
      await t.type(UI.row("vbv-bufsize"), "9500");
      const line = await t.settled();
      t.check(
        "ตั้งบัฟเฟอร์ตัวเดียวไม่มีผลกับคำสั่ง ต้องบอกข้างช่อง",
        line.includes("-bufsize 9500k") || /เพดาน|vbv-maxrate/.test((await t.state(UI.row("vbv-bufsize"))).why),
        await t.state(UI.row("vbv-bufsize")),
      );
      await t.type(UI.row("vbv-maxrate"), "9000");
      t.check("ตั้งคู่กันแล้วขึ้นทั้งคู่", /-maxrate 9000k -bufsize 9500k/.test(await t.settled()));
    });
    await t.part("เฟรมหลักตรงต้นบท", async () => {
      await t.tab("frame");
      await t.put(UI.own("keysAtChapters"), "switch", {});
      await t.settled();
      t.same("ลงงาน", (await t.lastJob()).spec.video.keysAtChapters, true);
    });
    await t.cancel();
  },
};

const plainEncoders = {
  name: "ตัวที่ไม่มีค่าละเอียด",
  weight: 25,
  sim: { seed },
  async run(t) {
    await t.open(0);
    await t.full(true);
    for (const id of ["vp9", "ffv1", "prores", "mpeg2"])
      await t.part(id, async () => {
        await t.codec(id);
        const line = await t.settled();
        t.check(
          `${id} คำสั่งใช้ตัวเข้ารหัสนี้`,
          line.includes(`-c:v ${TABLE.codecs.find((c) => c.id === id).lib}`),
          line.slice(150, 400),
        );
        t.same(
          `${id} มีแค่แท็บ Main`,
          await t.enc(() => [...document.querySelectorAll("[data-adv-tab]")].map((x) => x.dataset.advTab)),
          ["main"],
        );
        const wrong = (await t.enc((css) => window.__measure.layout(css), DLG)).filter(([, list]) => list.length);
        t.check(`${id} หน้าไม่แตก`, !wrong.length, wrong);
        await t.shot(`${id}-Main-1280`, DLG);
      });
    await t.cancel();
  },
};

export const ownScenes = [everyKind, grain, device, extraWords, ownRows, plainEncoders];
