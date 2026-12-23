// ฉากแทร็กเสียงกับซับ กฎภาษา และชุดของฉัน (BUGS ข้อ 1069 · รายงานข้อ 18.2.5 18.3.1 18.6.4)
import { MENU } from "./kit.mjs";

const track = (t, stream) =>
  t.enc((stream) => window.__enc.queue.items[0].job.tracks.find((p) => p.stream === stream) ?? null, stream);
const rule = (stream, mode) => {
  const { job } = window.__enc.queue.items[0];
  return (job.tracks.find((p) => p.stream === stream)?.audio ?? job.spec.audio).mode === mode;
};
const PANEL = "[data-codec-panel]";

async function tracks(t) {
  await t.part("แทร็กของเรื่องเดียว", async () => {
    await t.tap("[data-enc-row] [data-enc-title]");
    t.same("เลือกเรื่องเดียว เห็นแทร็กทุกแทร็ก", await t.page.getAttribute("[data-enc-tracks]", "data-kind"), "one");
    const { source } = (await t.items())[0];
    t.same(
      "เสียงกับซับขึ้นครบตามไฟล์",
      [await t.count("[data-enc-audio]"), await t.count("[data-enc-sub]")],
      [source.audio.length, source.subs.length],
    );
    const A = '[data-enc-audio="2"]';
    await t.segment(`${A} [data-enc-amode]`, "เอาออก");
    t.check(
      "เอาเสียงแทร็กที่สองออก",
      await t.until(() => {
        const p = window.__enc.queue.items[0].job.tracks.find((x) => x.stream === 2);
        return p && (!p.keep || p.audio?.mode === "none");
      }),
      await track(t, 2),
    );
    await t.segment(`${A} [data-enc-amode]`, "คัดลอก");
    t.check(
      "กลับมาคัดลอกเสียงแทร็กที่สอง",
      await t.until(() => {
        const p = window.__enc.queue.items[0].job.tracks.find((x) => x.stream === 2);
        return !p || (p.keep && (p.audio?.mode ?? "copy") === "copy");
      }),
      await track(t, 2),
    );
    await t.segment(`${A} [data-enc-amode]`, "แปลง");
    t.check("กดแปลงแล้วเปิดแผงแปลงเสียงเดิม", await t.until((css) => !!document.querySelector(css), PANEL));
    await t.poke("แผงแปลงเสียง", ".dlg");
    await t.shot("แผงแปลงเสียง");
    await t.tap("[data-conv-use]");
    t.check(
      "ใช้ค่าในแผงแล้วแทร็กนี้เป็นแปลง แทร็กอื่นไม่เปลี่ยน",
      (await t.until(`(${rule})(2, "convert")`)) && (await t.enc(`(${rule})(1, "copy")`)),
      [await track(t, 1), await track(t, 2)],
    );
    const spec = (await track(t, 2))?.audio?.spec;
    t.check("ค่าแปลงเสียงที่ถึงคิวมีชนิดเสียง", !!spec?.codec, spec);
    await t.tap(`${A} [data-enc-aset]`);
    t.check("กดชื่อค่าที่แปลง เปิดแผงมาแก้ต่อได้", await t.until((css) => !!document.querySelector(css), PANEL));
    await t.tap("[data-conv-off]");
    t.check("กดไม่แปลงในแผง กลับเป็นคัดลอก", await t.until(`(${rule})(2, "copy")`), await track(t, 2));
  });
  await t.part("ซับของเรื่องเดียว", async () => {
    const S = '[data-enc-sub="4"]',
      button = `${S} :is(button, [role=switch], input)`;
    await t.tap(button);
    t.check(
      "ปิดซับแทร็กที่สอง",
      await t.until(() => window.__enc.queue.items[0].job.tracks.some((p) => p.stream === 4 && !p.keep)),
      await track(t, 4),
    );
    await t.tap(button);
    t.check(
      "เปิดซับคืน",
      await t.until(() => !window.__enc.queue.items[0].job.tracks.some((p) => p.stream === 4 && !p.keep)),
    );
  });
  await t.part("เสียงที่แปลงแล้วใส่กล่องไม่ได้", async () => {
    await t.load([{ file: "main" }]);
    await t.choose("[data-enc-container]", "MOV");
    t.check("FLAC ใน MOV ห้ามเริ่ม บอกให้แปลงหรือเอาออก", await t.reads("[data-enc-problems]", /เสียงที่ 1[\s\S]*FLAC/));
  });
}

/** หลายเรื่องหรือทั้งคิว ตั้งเป็นกฎ */
async function langs(t) {
  const kept = () =>
    window.__enc.queue.items.map((i) =>
      i.job.tracks
        .filter((p) => p.keep)
        .map((p) => p.stream)
        .join(" "),
    );
  await t.part("กฎภาษาทั้งคิว", async () => {
    t.same("ตั้งทั้งคิว ส่วนแทร็กเป็นกฎ", await t.page.getAttribute("[data-enc-tracks]", "data-kind"), "rule");
    const shown = await t.enc(() =>
      [...document.querySelectorAll("[data-enc-alang]")]
        .map((e) => e.dataset.encAlang)
        .filter(Boolean)
        .sort(),
    );
    t.same("ภาษาเสียงให้เลือกครบตามไฟล์ในคิว", shown, ["eng", "jpn", "tha"]);
    // กดทุกป้ายสองครั้ง ได้ค่าเดิม แล้วค่อยเลือกจริง
    for (const kind of ["alang", "slang"])
      for (const e of await t.page.locator(`[data-enc-${kind}]`).all()) await e.dblclick();
    await t.tap('[data-enc-alang=""]');
    t.same("กดทุกภาษา ป้ายอื่นดับหมด", await t.count("[data-enc-alang][data-on]"), 1);
    await t.tap('[data-enc-alang="tha"]');
    await t.tap('[data-enc-slang=""]');
    await t.tap('[data-enc-slang="jpn"]');
    const at = await t.mark();
    await t.tap("[data-enc-langs]");
    const { args } = await t.sent("venc_queue_langs", at);
    t.same("ส่งกฎภาษาให้ทุกเรื่อง", [args.ids.length, args.audio, args.subs], [3, ["tha"], ["jpn"]]);
    t.same("แต่ละเรื่องเหลือเสียงไทยกับซับญี่ปุ่น เรื่องที่ไม่มีเสียงไทยเก็บเสียงแรกไว้", await t.enc(kept), ["2 4", "3 6", "1"]);
    t.check("บอกชื่อเรื่องที่ไม่มีเสียงภาษาที่เลือก", await t.reads("[data-enc-langs-out]", /เทส-อังกฤษล้วน/));
    await t.layout("กฎภาษา");
    await t.shot("กฎภาษา");
  });
  await t.part("กฎเสียงทั้งคิว", async () => {
    for (const mode of ["none", "copy", "convert"]) {
      await t.segment("[data-enc-arule]", { none: "เอาออก", copy: "คัดลอก", convert: "แปลง" }[mode]);
      if (mode === "convert") await t.tap("[data-conv-use]");
      t.check(
        `เสียงทุกแทร็กของทุกเรื่องเป็น ${mode}`,
        await t.until((mode) => window.__enc.queue.items.every((i) => i.job.spec.audio.mode === mode), mode),
      );
    }
    await t.layout("กฎเสียงแปลง");
    await t.shot("กฎเสียงแปลง");
    await t.tap("[data-enc-aruleset]");
    t.check("กดชื่อค่าของกฎเสียง เปิดแผงมาแก้ต่อได้", await t.until((css) => !!document.querySelector(css), PANEL));
    await t.page.keyboard.press("Escape");
  });
}

/** บันทึกชุดเอง ส่งออก นำเข้า ลบ */
async function mine(t) {
  const group = async () => {
    await t.openMenu("[data-enc-preset]");
    const first = await t.page.locator(`${MENU} .ddgroup`).first().innerText(),
      names = await t.page.locator(`${MENU} [role="option"]`).allInnerTexts();
    await t.page.keyboard.press("Escape");
    return { first, names };
  };
  const save = async (name) => {
    await t.tap("[data-enc-save]");
    await t.page.waitForSelector('[data-enc-dlg="save"]');
    const box = t.page.locator("[data-enc-save-name] input, input[data-enc-save-name]").first();
    await box.fill(name);
    await t.tap("[data-enc-save-go]");
    await t.until(() => !document.querySelector(".dlg"));
  };
  const crf = async (v) => {
    await t.page.locator("[data-enc-crf-in]").fill(String(v));
    await t.page.keyboard.press("Enter");
    await t.until((v) => window.__enc.queue.items[0].job.spec.video.rate.crf === v, v);
  };
  await t.part("บันทึกชุดของฉัน", async () => {
    await crf(17);
    await t.tap("[data-enc-save]");
    await t.page.waitForSelector('[data-enc-dlg="save"]');
    await t.layout("หน้าต่างตั้งชื่อชุด", ".dlg");
    await t.shot("หน้าต่าง-บันทึกชุด");
    await t.page.keyboard.press("Escape");
    t.same("กด Esc แล้วไม่บันทึก", (await t.calls("venc_my_preset_save")).length, 0);
    await save("หนังญี่ปุ่นเก็บเกรน");
    const { args } = await t.sent("venc_my_preset_save", 0);
    t.same("ค่าที่บันทึกคือค่าที่แก้บนจอ", [args.name, args.spec.video.rate.crf], ["หนังญี่ปุ่นเก็บเกรน", 17]);
    const { first, names } = await group();
    t.same("กลุ่มของฉันอยู่บนสุดของรายการ", first, "ของฉัน");
    t.check("ชุดที่บันทึกขึ้นในรายการ", names[0].includes("หนังญี่ปุ่นเก็บเกรน"), names.slice(0, 3));
    await crf(16);
    await save("หนังญี่ปุ่นเก็บเกรน");
    t.check(
      "ชื่อซ้ำต่อท้าย (2)",
      (await group()).names.some((n) => n.includes("(2)")),
    );
  });
  await t.part("ส่งออกนำเข้า", async () => {
    await t.choose("[data-enc-preset]", "(2)");
    await t.enc(() => (window.__pickNext = "D:\\ชุดของฉัน.json"));
    await t.tap("[data-enc-export]");
    t.check(
      "ส่งออกชุดที่เลือกไปที่อยู่ที่เลือก",
      await t.until(
        () => window.__enc.exported?.path === "D:\\ชุดของฉัน.json" && /\(2\)/.test(window.__enc.exported.preset?.name),
      ),
      await t.enc(() => window.__enc.exported),
    );
    await t.enc(() => (window.__pickNext = "D:\\ชุดของเพื่อน.json"));
    await t.tap("[data-enc-import]");
    await t.sent("venc_my_preset_import", 0);
    t.check(
      "นำเข้าแล้วขึ้นในรายการ",
      (await group()).names.some((n) => n.includes("ชุดของเพื่อน")),
    );
    const before = (await group()).names.length;
    await t.enc(() => (window.__pickNext = "D:\\ไฟล์เสีย.json"));
    await t.tap("[data-enc-import]");
    t.check("ไฟล์นำเข้าเสีย บอกเหตุผล", await t.reads("body", /ไม่ใช่ชุดค่า/));
    t.same("นำเข้าไม่สำเร็จ ชุดเดิมยังครบ", (await group()).names.length, before);
  });
  await t.part("ลบชุดของฉัน", async () => {
    await t.choose("[data-enc-preset]", "(2)");
    await t.tap("[data-enc-del]");
    await t.page.waitForSelector('[data-enc-dlg="del"]');
    t.check("ถามก่อนลบ บอกชื่อชุด", /\(2\)/.test(await t.text(".dlg")));
    await t.layout("หน้าต่างลบชุด", ".dlg");
    await t.shot("หน้าต่าง-ลบชุด");
    await t.page.locator(".dlg").getByRole("button", { name: "เก็บไว้" }).click();
    t.same("กดเก็บไว้แล้วไม่ลบ", (await t.calls("venc_my_preset_delete")).length, 0);
    await t.tap("[data-enc-del]");
    await t.tap("[data-enc-del-go]");
    await t.sent("venc_my_preset_delete", 0);
    const { names } = await group();
    t.check(
      "ลบแล้วหายจากรายการเฉพาะชุดนั้น",
      !names.some((n) => n.includes("(2)")) && names[0].includes("หนังญี่ปุ่นเก็บเกรน"),
      names.slice(0, 3),
    );
    await t.reopen();
    await t.until(() => !!document.querySelector("[data-enc-row]"));
    t.check("ปิดเปิดโปรแกรมแล้วชุดของฉันยังอยู่", (await group()).names[0].includes("หนังญี่ปุ่นเก็บเกรน"));
  });
}

export const trackScenes = [
  { name: "แทร็กของเรื่องเดียว", run: tracks, sim: { seed: [{ file: "main" }] } },
  { name: "กฎภาษา", run: langs, sim: { seed: [{ file: "main" }, { file: "long" }, { file: "english" }] } },
  { name: "ชุดของฉัน", run: mine, sim: { seed: [{ file: "main" }] } },
];
