// ฉากในหน้าต่างตั้งค่าละเอียด ไม่เคยเพิ่ม สลับตัวไปกลับ ค่าที่ใช้ไม่ได้บอกเหตุผล ปุ่มสลับ (แผน encode ชั้น 3.2 · ข้อตกลง 3.2 หัวข้อ 3)
import { commandParts, lineOf } from "../check-encode/adv-command.mjs";
import { EX, UI, WIN } from "./kit.mjs";
import { rowRight } from "./scenes-list.mjs";

const THAI = /[ก-๙]/;
const video = async (t) => (await t.lastJob()).spec.video;
const exeOf = async (t, id) => (await t.truth()).find((x) => x.exe.id === id).exe;
/** ออกจากหน้าต่าง ถามว่าทิ้งไหมก็ทิ้ง */
const leave = async (t) => {
  if (!(await t.count(WIN))) return;
  await t.cancel();
};

async function never(t) {
  await t.part("หน้าต่างเหมือนเดิม", async () => {
    await t.open(0);
    t.same("ไม่มีช่องเลือกตัว", await t.count(EX.pick), 0);
    const line = await t.settled();
    t.check("คำสั่งยังเป็น ffmpeg ตัวเดียว ไม่มีท่อ", line.startsWith("ffmpeg ") && !line.includes(" | "), line);
    t.same("งานที่ส่งใช้ตัวที่แนบ", (await video(t)).exe ?? "", "");
  });
  await t.part("ชนิดที่ไม่มีตัวต้นฉบับให้เพิ่ม", async () => {
    await t.full(true);
    for (const [codec, name] of [
      ["vvenc", "MCTFLevelTilt"],
      ["hevc_nvenc", "temporal-layers"],
    ]) {
      await t.codec(codec);
      const css = await t.goto(name);
      t.check(`${codec} ${name} ยังบอกเหตุผล`, THAI.test(await t.shown(`${css} [data-adv-why]`)));
      t.same(`${codec} ${name} ไม่มีปุ่มสลับ เพราะไม่มีตัวให้สลับ`, await t.count(EX.swap(name)), 0);
    }
  });
  await t.part("ไม่มีในเครื่องพาไปหน้าตั้งค่า", async () => {
    await t.codec("x265");
    const css = await t.goto("qpfile");
    t.same("ปุ่มรู้ว่าในเครื่องไม่มีตัวที่ใช้ได้", await t.page.getAttribute(EX.swap("qpfile"), "data-adv-switch"), "");
    t.check(
      "แถวกดไม่ได้และบอกเหตุผล",
      THAI.test(await t.shown(`${css} [data-adv-why]`)) && !(await t.count(`${css} input`)),
    );
    await t.tap(EX.swap("qpfile"));
    if (await t.until((css) => !!document.querySelector(css), UI.leaveGo, 400)) await t.tap(UI.leaveGo);
    t.check(
      "กดแล้วไปถึงหัวข้อตัวเข้ารหัสในหน้าตั้งค่า",
      await t.until((css) => window.__see.inView(document.querySelector(css) ?? document.head), EX.add),
      await t.count(EX.list),
    );
  });
  await t.part("ตัวที่แนบในหน้าตั้งค่า", async () => {
    await t.settings();
    for (const item of (await t.truth()).filter((x) => x.state === "bundled")) await rowRight(t, item);
    t.same("ตัวที่แนบเอาออกไม่ได้", await t.count(`[data-ex=""] ${EX.remove}`), 0);
    await t.shot("ยังไม่เคยเพิ่ม");
  });
}

/** คำสั่งบนจอเท่ากับที่ Rust จำลองต่อจากงานที่หน้าจอส่ง */
async function lineRight(t, name, id) {
  const line = await t.settled(),
    job = await t.lastJob(),
    source = await t.enc((path) => window.__enc.readSource(path), job.src),
    want = commandParts(job, source, id ? await exeOf(t, id) : null)
      .map(lineOf)
      .join("\n");
  t.check(`${name} คำสั่งบนจอตรงกับงานที่ส่ง`, line === want, { จอ: line, ต้องเป็น: want });
  return line;
}

async function swaps(t) {
  const [mod, plain] = [await exeOf(t, "x265mod"), await exeOf(t, "x265")];
  await t.open(0);
  await t.full(true);
  await t.part("เลือกตัวจากช่อง", async () => {
    const list = await t.choices();
    t.same("ตัวเลือกครบ ตัวที่แนบอยู่บนสุด", [list.length, /ffmpeg/.test(list[0])], [3, true]);
    t.check(
      "ทุกตัวเลือกบอกรุ่น",
      [mod, plain].every((e) => list.some((x) => x.includes(e.name) && x.includes(e.version))),
      list,
    );
    await t.poke("รายการตัวเข้ารหัส", ".menu[role=listbox]");
    await t.shot("ช่องเลือกตัว");
    await t.page.keyboard.press("Escape");
    await t.pickExe(mod);
    t.same("งานได้ตัวที่เลือก", (await video(t)).exe, "x265mod");
    const line = await lineRight(t, "ตัวแก้เพิ่ม", "x265mod");
    t.check("คำสั่งเป็นท่อไปที่ exe นี้", line.includes(` | ${mod.path} `), line);
    t.check("ชิ้นที่เป็น exe กดได้", (await t.count('[data-adv-chip="exe"]')) > 0);
  });
  await t.part("ตั้งค่าที่มีเฉพาะตัวนี้", async () => {
    for (const [name, value] of [
      ["aq-bias-strength", "0.8"],
      ["qpfile", "D:\\qp.txt"],
      ["bframes", "8"],
    ])
      await t.type(await t.goto(name), value);
    const line = await lineRight(t, "ตั้งสามค่า", "x265mod"),
      { params } = await video(t);
    t.same("สามค่าลงงาน", [params["aq-bias-strength"], params.qpfile, params.bframes], ["0.8", "D:\\qp.txt", "8"]);
    t.check(
      "สามค่าอยู่ในคำสั่ง",
      /--aq-bias-strength 0\.8/.test(line) && /--qpfile /.test(line) && /--bframes 8/.test(line),
      line,
    );
  });
  /** ค่าที่ตัวใหม่ไม่มี จาง บอกเหตุผล มีปุ่มกลับ และไม่ไปกับงาน */
  const gone = async (who, id, name, to) => {
    const css = await t.goto(name),
      state = await t.state(css),
      { params } = await video(t),
      line = await lineRight(t, `${who} ${name}`, id);
    t.check(
      `${who} ${name} กดไม่ได้และบอกเหตุผล`,
      THAI.test(await t.shown(`${css} [data-adv-why]`)) &&
        !(await t.count(`${css} [data-adv-in] input:not([disabled])`)),
      state,
    );
    t.check(`${who} ${name} ไม่ลงงาน`, !(name in params), params);
    t.check(`${who} ${name} ไม่อยู่ในคำสั่ง`, !line.includes(name), line);
    const target = await t.page.getAttribute(EX.swap(name), "data-adv-switch");
    t.check(`${who} ${name} มีปุ่มสลับไปตัวที่ใช้ได้`, to.includes(target), { ปุ่มพาไป: target, ใช้ได้: to });
  };
  await t.part("สลับเป็นตัวที่แนบ", async () => {
    await t.pickExe({ name: "ffmpeg", version: "" });
    await gone("ตัวที่แนบ", "", "aq-bias-strength", ["x265mod"]);
    await gone("ตัวที่แนบ", "", "qpfile", ["x265mod", "x265"]);
    t.same("ค่าที่ตัวที่แนบใช้ได้ยังอยู่", (await video(t)).params.bframes, "8");
    await t.shot("ค่าที่ใช้ไม่ได้");
  });
  await t.part("สลับเป็นตัวต้นฉบับ", async () => {
    await t.pickExe(plain);
    await gone("ต้นฉบับ", "x265", "aq-bias-strength", ["x265mod"]);
    t.same("ค่าที่ต้นฉบับมีกลับมาใช้ได้", (await video(t)).params.qpfile, "D:\\qp.txt");
  });
  await t.part("กดปุ่มสลับในแถว", async () => {
    await t.goto("aq-bias-strength");
    await t.tap(EX.swap("aq-bias-strength"));
    await lineRight(t, "กดปุ่มสลับ", "x265mod");
    const now = await video(t);
    t.same("ได้ตัวที่ใช้ค่านี้ได้", now.exe, "x265mod");
    t.same(
      "ค่าที่ตั้งไว้กลับมาครบ",
      [now.params["aq-bias-strength"], now.params.qpfile, now.params.bframes],
      ["0.8", "D:\\qp.txt", "8"],
    );
  });
  await t.part("กดใช้แล้วเปิดใหม่", async () => {
    const at = await t.apply();
    await t.sent("venc_queue_set", at);
    const [item] = await t.items();
    t.same("คิวได้ตัวที่เลือก", [item.job.spec.video.exe, item.job.spec.video.params.qpfile], ["x265mod", "D:\\qp.txt"]);
    await t.open(0);
    t.check("เปิดใหม่ยังเป็นตัวเดิม", (await t.textOf(`${EX.pick} .dd`)).includes(mod.name));
    await leave(t);
  });
  await t.part("เปลี่ยนชนิดภาพ", async () => {
    await t.open(0);
    await t.codec("svt-av1");
    await t.settled();
    t.same("ชนิดใหม่ไม่ได้ exe ของชนิดเก่า", (await video(t)).exe, "");
    t.same("ชนิดที่มีตัวเดียวไม่ขึ้นช่อง", await t.count(EX.pick), 0);
    await t.codec("x265");
    await t.settled();
    t.same("กลับมาชนิดเดิมได้ตัวเดิม", (await video(t)).exe, "x265mod");
    await leave(t);
  });
}

export const advScenes = [
  { name: "ไม่เคยเพิ่ม", weight: 45, sim: { exes: [], seed: [{ file: "main" }] }, run: never },
  { name: "สลับตัวในหน้าต่าง", weight: 70, sim: { exes: ["x265mod", "x265"], seed: [{ file: "main" }] }, run: swaps },
];
