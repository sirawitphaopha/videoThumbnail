// ฉากของเรื่องในคิวที่เลือก exe ไว้ ไฟล์หาย รุ่นเปลี่ยน ลองใหม่ และผลที่เสร็จบอกตัวกับรุ่น (แผน encode ชั้น 3.2)
import { EX } from "./kit.mjs";
import { rowRight } from "./scenes-list.mjs";

/** งานที่เลือก exe ไว้ เติมจากค่าของชุดตั้งต้น */
const choose = (t, picks) =>
  t.enc((picks) => {
    const { queue, changed, fullSpec } = window.__enc;
    for (const [n, encoder, exe] of picks) {
      const { job } = queue.items[n];
      job.spec = fullSpec({ ...job.spec, video: { ...job.spec.video, encoder, exe, params: {} } });
    }
    changed();
  }, picks);
const itemOf = async (t, id) => (await t.truth()).find((x) => x.exe.id === id);
const select = (t, n) => t.page.locator("[data-enc-row] [data-enc-title]").nth(n).click();
const startOff = (t) => t.count("[data-enc-start][aria-disabled=true], [data-enc-start][disabled]");

/** เรื่องที่เลือกตัวนี้บอกเหตุก่อนกดเริ่ม และเริ่มไม่ได้จริง */
async function stuck(t, name, n, why, id) {
  await t.encodePage();
  await t.page.keyboard.press("Escape");
  await select(t, n);
  t.check(`${name} คิวบอกเหตุก่อนกดเริ่ม`, await t.reads("[data-enc-problems]", why), {
    ต้องได้: why,
    ได้: await t.shown("[data-enc-problems]"),
  });
  t.same(`${name} ปุ่มเริ่มกดไม่ได้`, await startOff(t), 1);
  await t.page.click("[data-enc-start]", { force: true });
  await t.page.waitForTimeout(150);
  const { running, items } = await t.enc(() => window.__enc.queue);
  t.same(
    `${name} กดแล้วไม่เริ่ม และยังเป็นตัวที่เลือกไว้`,
    [running, items[n].state, items[n].job.spec.video.exe],
    [false, "wait", id],
  );
}

async function turned(t) {
  await choose(t, [
    [0, "x265", "x265mod"],
    [1, "svt-av1", "svtHdr"],
  ]);
  await t.part("ใช้ได้อยู่", async () => {
    await t.page.waitForTimeout(500);
    t.same("ไฟล์ยังอยู่ครบ เริ่มได้", await startOff(t), 0);
  });
  await t.part("ไฟล์หายตอนเปิดคิวค้างไว้", async () => {
    await t.enc(() => window.__enc.exeGone("x265mod"));
    const { why } = await itemOf(t, "x265mod");
    await t.tap("[data-enc-start]");
    t.check("กดเริ่มแล้วบอกเหตุผลของตัวที่หาย", await t.reads(".dlg", why), why);
    t.same("คิวไม่เดิน", (await t.enc(() => window.__enc.queue)).running, false);
    await t.page.locator(".dlg button").last().click();
  });
  await t.part("ไฟล์หาย", async () => {
    const item = await itemOf(t, "x265mod");
    // คิวถามซ้ำเมื่อเปิดหน้าใหม่ ปิดเปิดโปรแกรมคือจังหวะที่คนเจอจริง
    await t.reopen();
    await stuck(t, "ไฟล์หาย", 0, item.why, "x265mod");
    await t.shot("คิวตอนไฟล์หาย");
    await t.settings();
    await rowRight(t, item);
    t.same("ตัวที่หายยังอยู่ในรายชื่อ", (await t.saved()).exes.length, 2);
    await t.icons("แถวที่ไฟล์หาย", EX.list);
    await t.shot("ไฟล์หายในหน้าตั้งค่า");
  });
  await t.part("ย้ายไฟล์แล้วเพิ่มจากที่ใหม่", async () => {
    const moved = await t.fileOf("longPath");
    await t.add(moved.path);
    const { exe, state } = await itemOf(t, "x265mod");
    t.same("ยังเป็นเลขเดิม แต่ที่อยู่ใหม่", [exe.path, state], [moved.path, "ready"]);
    await rowRight(t, { exe, state, why: "" });
  });
  await t.part("รุ่นเปลี่ยน", async () => {
    await t.enc(() => window.__enc.exeSwap("svtHdr"));
    const item = await itemOf(t, "svtHdr");
    await t.reopen();
    await stuck(t, "รุ่นเปลี่ยน", 1, item.why, "svtHdr");
    await t.settings();
    await rowRight(t, item);
    const at = await t.mark();
    await t.tap(`${EX.row("svtHdr")} ${EX.retry}`);
    t.same("ลองอีกครั้งใช้ที่อยู่เดิม", (await t.sent("venc_exe_add", at)).args, { path: item.exe.path });
    await t.until((css) => !document.querySelector(css), EX.trying);
    const now = await itemOf(t, "svtHdr");
    t.same(
      "ลองผ่านแล้วใช้ได้ เลขเดิม รุ่นใหม่",
      [now.state, now.exe.id, now.exe.version !== item.exe.version],
      ["ready", "svtHdr", true],
    );
    await rowRight(t, now);
    await t.reopen();
    t.check(
      "คิวเริ่มได้แล้ว",
      await t.until(() => !document.querySelector("[data-enc-start][aria-disabled=true], [data-enc-start][disabled]")),
    );
  });
}

async function results(t) {
  await choose(t, [[0, "x265", "x265mod"]]);
  const { exe } = await itemOf(t, "x265mod");
  await t.part("ผลบอกตัวและรุ่น", async () => {
    await t.tap("[data-enc-start]");
    t.check(
      "ทำเสร็จทั้งสองเรื่อง",
      await t.until(() => window.__enc.queue.items.every((i) => i.state === "done"), null, 9000),
    );
    const says = async (n) => {
      if (!(await t.count(EX.made))) await select(t, n);
      return t.textOf(EX.made);
    };
    await select(t, 0);
    const first = await says(0);
    t.check("เรื่องที่ใช้ตัวต้นฉบับ บอกชื่อกับรุ่น", first.includes(exe.name) && first.includes(exe.version), first);
    await t.shot("ผลที่เสร็จ");
    await select(t, 1);
    await t.until(([css, name]) => !window.__see.said(css).includes(name), [EX.made, exe.name], 1500);
    const second = await says(1);
    t.check("เรื่องที่ใช้ตัวที่แนบ ไม่อ้างว่าเป็นตัวต้นฉบับ", second.length > 2 && !second.includes(exe.name), second);
  });
}

export const queueScenes = [
  {
    name: "ไฟล์หายกับรุ่นเปลี่ยน",
    weight: 60,
    sim: { exes: ["x265mod", "svtHdr"], seed: [{ file: "main" }, { file: "main", path: "D:\\หนังเทส\\เรื่องที่สอง.mkv" }] },
    run: turned,
  },
  {
    name: "ผลบอกตัวและรุ่น",
    weight: 30,
    sim: { exes: ["x265mod"], steps: 6, seed: [{ file: "main" }, { file: "vertical" }] },
    run: results,
  },
];
