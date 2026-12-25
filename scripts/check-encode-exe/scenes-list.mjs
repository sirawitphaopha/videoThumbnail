// ฉากในหน้าตั้งค่า เพิ่มแล้วผ่าน ไม่ผ่านทุกแบบ ค้างแล้วยกเลิก ค่าตั้งต้น เอาออก (แผน encode ชั้น 3.2 · ข้อตกลง 3.2 หัวข้อ 4)
import { EX, KINDS } from "./kit.mjs";

const PHASES = [/อ่านรุ่น/, /8 บิต/, /10 บิต/];
/** ตัวที่เพิ่มเองของทุกชนิด ตามลำดับที่ Rust ส่ง */
const ours = (list) => list.filter((x) => x.exe.id).map((x) => x.exe);

/** แถวบนจอตรงกับที่ Rust บอกทุกช่อง */
export async function rowRight(t, { exe, state, why }) {
  const row = EX.row(exe.id, exe.codec),
    name = `แถว ${exe.name} ${exe.version}`;
  if (!t.check(`${name} อยู่ในกลุ่มของชนิดตัวเอง`, await t.until((css) => !!document.querySelector(css), row))) return;
  await t.page.locator(row).scrollIntoViewIfNeeded();
  t.same(`${name} สภาพตรงกับ Rust`, await t.page.getAttribute(row, "data-state"), state);
  t.check(`${name} ขึ้นชื่อ`, (await t.textOf(`${row} ${EX.name}`)).includes(exe.name));
  t.check(`${name} ขึ้นรุ่น`, (await t.textOf(`${row} ${EX.version}`)).includes(exe.version));
  t.same(`${name} ที่อยู่เห็นชื่อไฟล์กับไดรฟ์ ชี้แล้วเห็นเต็ม`, await t.path(`${row} ${EX.path}`, exe.path), "");
  if (exe.adds.length) {
    const said = await t.textOf(`${row} ${EX.adds}`);
    t.check(
      `${name} บอกค่าที่มีเพิ่ม`,
      exe.adds.every((a) => said.includes(a)) || said.includes(String(exe.adds.length)),
      said,
    );
  }
  if (why) t.check(`${name} บอกเหตุผล`, (await t.textOf(`${row} ${EX.why}`)).includes(why), why);
}

async function passes(t) {
  await t.settings();
  const first = await t.fileOf("x265mod");
  await t.part("ระหว่างลอง", async () => {
    await t.enc((css) => {
      window.__enc.exeHold = true;
      window.__phases = [];
      new MutationObserver(() => {
        const now = window.__see.said(css);
        if (now && now !== window.__phases.at(-1)) window.__phases.push(now);
      }).observe(document.body, { childList: true, subtree: true, characterData: true });
    }, EX.trying);
    const at = await t.press(first.path);
    t.check("บอกว่ากำลังทำขั้นไหน", await t.reads(EX.trying, PHASES[0]), await t.count(EX.trying));
    t.same("ส่งที่อยู่ของไฟล์ที่เลือก", (await t.calls("venc_exe_add", at))[0]?.args, { path: first.path });
    t.check("มีปุ่มยกเลิก", (await t.count(EX.stop)) === 1);
    await t.icons("ตอนกำลังลอง", EX.list);
    await t.shot("กำลังลอง");
    const again = await t.fileOf("aom");
    await t.enc((path) => (window.__pickNext = path), again.path);
    await t.page.click(EX.add, { force: true });
    await t.page.waitForTimeout(200);
    t.same("กดเพิ่มซ้ำระหว่างลองแล้วไม่ส่งซ้อน", (await t.calls("venc_exe_add", at)).length, 1);
    await t.encodePage();
    await t.settings();
    t.check("ไปหน้าอื่นแล้วกลับมา ยังเห็นว่ากำลังลอง", await t.reads(EX.trying, /บิต|รุ่น/));
    await t.enc(() => {
      window.__pickNext = null;
      window.__enc.exeHold = false;
    });
    await t.sent("venc_exe_add", at);
    t.check("ลองเสร็จแล้วแถบกำลังลองหายไป", await t.until((css) => !document.querySelector(css), EX.trying));
    const said = await t.enc(() => window.__phases);
    t.check(
      "ชื่อขั้นเปลี่ยนตามที่ Rust บอก",
      PHASES.every((p) => said.some((x) => p.test(x))),
      said,
    );
    t.same("ผ่านแล้วไม่ขึ้นเหตุผล", await t.count(EX.failed), 0);
    const [exe] = ours(await t.truth());
    await rowRight(t, { exe, state: "ready", why: "" });
  });
  await t.part("เพิ่มครบทุกชนิด", async () => {
    for (const key of ["x264mod", "svtHdr", "aom", "rav1e", "longPath"]) await t.add((await t.fileOf(key)).path);
    const list = await t.truth();
    t.same("Rust รับครบหกตัว", ours(list).length, 6);
    for (const item of list.filter((x) => x.exe.id)) await rowRight(t, item);
    for (const codec of KINDS) {
      const shown = await t.enc(
        (css) => [...document.querySelectorAll(`${css} [data-ex]`)].map((r) => r.dataset.ex),
        EX.kind(codec),
      );
      t.same(
        `${codec} แถวบนจอตรงกับรายชื่อ ตัวที่แนบอยู่บนสุด`,
        shown,
        list.filter((x) => x.exe.codec === codec).map((x) => x.exe.id),
      );
    }
    await t.shot("เพิ่มครบทุกชนิด");
  });
  await t.part("เปิดโฟลเดอร์", async () => {
    const at = await t.mark();
    await t.tap(`${EX.row("rav1e")} ${EX.open}`);
    t.same("เปิดโฟลเดอร์ของตัวนั้น", (await t.sent("reveal_movie", at)).args, { path: (await t.fileOf("rav1e")).path });
  });
  await t.part("สวิตช์ซ้อมก่อนแปลงทั้งเรื่อง", async () => {
    const row = "[data-enc-rehearse]",
      state = () => t.page.getAttribute(row, "data-enc-rehearse"),
      kept = (want) => t.until((want) => window.__enc.settings.encode.rehearse === want, want);
    t.same("ตั้งต้นเปิด", await state(), "on");
    const list = await t.enc(() => JSON.stringify(window.__enc.settings.encode.exes ?? null));
    await t.page.click(`${row} [role="switch"]`);
    t.check("ปิดแล้วบันทึกลงค่าตั้ง", await kept(false), await state());
    t.same("รายชื่อตัวเข้ารหัสไม่ถูกแตะ", await t.enc(() => JSON.stringify(window.__enc.settings.encode.exes ?? null)), list);
    await t.page.click(`${row} [role="switch"]`);
    t.check("เปิดกลับได้", await kept(true), await state());
    await t.page.locator(row).scrollIntoViewIfNeeded();
    await t.shot("ตั้งค่า-ซ้อม");
  });
  await t.part("ค่าตั้งอื่นไม่ทับรายชื่อ", async () => {
    const had = (await t.saved()).exes.map((e) => e.id);
    await t.encodePage();
    const at = await t.mark();
    await t.tap("[data-enc-jobs-more]");
    await t.sent("set_settings", at);
    const now = await t.saved();
    t.same("เปลี่ยนจำนวนที่ทำพร้อมกันได้", now.jobs, 2);
    t.same(
      "ตัวที่เพิ่งเพิ่มยังอยู่ครบหลังเปลี่ยนค่าตั้งอื่น",
      now.exes.map((e) => e.id),
      had,
    );
    await t.reopen();
    await t.settings();
    t.same(
      "ปิดเปิดโปรแกรมแล้วรายชื่อยังอยู่",
      ours(await t.truth()).map((e) => e.id),
      had,
    );
    t.check(
      "แถวขึ้นครบหลังเปิดใหม่",
      await t.until((n) => document.querySelectorAll('[data-ex]:not([data-ex=""])').length === n, had.length),
    );
  });
}

async function fails(t) {
  await t.settings();
  const had = await t.truth(),
    missing = "D:\\ลองตัวเข้ารหัส\\หายไปแล้ว\\x265.exe";
  for (const key of ["notEncoder", "vvenc", "noDll", "only8", "short", "missing"])
    await t.part(`ไม่ผ่าน ${key}`, async () => {
      const file = key === "missing" ? null : await t.fileOf(key);
      const at = await t.add(file?.path ?? missing),
        want = file?.fail.why ?? "หาไฟล์ x265.exe ไม่เจอ";
      t.same(`${key} ส่งไปลองครั้งเดียว`, (await t.calls("venc_exe_add", at)).length, 1);
      t.check(`${key} เหตุผลบนจอตรงกับที่ Rust บอกทุกคำ`, await t.reads(EX.failed, want, 1500), {
        ต้องได้: want,
        ได้: await t.shown(EX.failed),
      });
      t.same(`${key} มีเหตุผลของครั้งล่าสุดอันเดียว`, await t.count(EX.failed), 1);
      t.same(
        `${key} รายชื่อไม่เพิ่ม`,
        await t.enc(() => document.querySelectorAll('[data-ex]:not([data-ex=""])').length),
        0,
      );
    });
  await t.part("เหตุผลค้างจนกว่าจะปิด", async () => {
    await t.layout("ตอนไม่ผ่าน", EX.list);
    await t.shot("ไม่ผ่าน");
    await t.page.waitForTimeout(5200);
    t.same("ผ่านไปห้าวินาทีเหตุผลยังอยู่", await t.count(EX.failed), 1);
    await t.tap(EX.failedClose);
    t.check("กดปิดแล้วหาย", await t.until((css) => !document.querySelector(css), EX.failed));
  });
  await t.part("เพิ่มตัวที่ดีหลังไม่ผ่าน", async () => {
    await t.add((await t.fileOf("notEncoder")).path);
    await t.add((await t.fileOf("x265")).path);
    t.check("เหตุผลเก่าหายเมื่อเพิ่มใหม่ผ่าน", await t.until((css) => !document.querySelector(css), EX.failed));
    t.same("รายชื่อเพิ่มหนึ่งตัว", (await t.truth()).length, had.length + 1);
  });
  await t.part("ยกเลิกกล่องเลือกไฟล์", async () => {
    const at = await t.press(null);
    await t.sent("plugin:dialog|open", at);
    await t.page.waitForTimeout(150);
    t.same("ไม่เลือกไฟล์แล้วไม่ลองอะไร", [(await t.calls("venc_exe_add", at)).length, await t.count(EX.trying)], [0, 0]);
  });
}

async function hangs(t) {
  await t.settings();
  await t.part("ไม่ตอบแล้วยกเลิก", async () => {
    const at = await t.press((await t.fileOf("hang")).path);
    t.check("บอกว่ากำลังอ่านรุ่น", await t.reads(EX.trying, PHASES[0]));
    await t.page.waitForTimeout(400);
    t.same("ตัวที่ไม่ตอบ หน้าจอยังรออยู่ ไม่ขึ้นว่าผ่านหรือไม่ผ่าน", [await t.count(EX.trying), await t.count(EX.failed)], [1, 0]);
    await t.tap(EX.stop);
    const { args } = (await t.calls("venc_stop", at)).at(-1) ?? {};
    t.same("ปุ่มยกเลิกสั่งหยุดงานลอง", args, { id: "exe" });
    t.check("แถบกำลังลองหายไป", await t.until((css) => !document.querySelector(css), EX.trying, 2000));
    t.same(
      "Rust หยุดจริง",
      (await t.calls("venc_exe_add", at)).map((c) => c.ok),
      [false],
    );
    t.same("ยกเลิกเองไม่ขึ้นว่าไม่ผ่าน", await t.count(EX.failed), 0);
    t.same("รายชื่อไม่เพิ่ม", ours(await t.truth()).length, 0);
  });
  await t.part("เพิ่มตัวใหม่ต่อได้ทันที", async () => {
    await t.add((await t.fileOf("rav1e")).path);
    t.same(
      "เพิ่มตัวใหม่ได้หลังยกเลิก",
      ours(await t.truth()).map((e) => e.id),
      ["rav1e"],
    );
  });
}

async function defaults(t) {
  const files = await t.enc(() => ({ main: window.__enc.files.main.path, hdr: window.__enc.files.hdr10.path }));
  await t.settings();
  await t.part("ตั้งเป็นค่าตั้งต้น", async () => {
    const at = await t.mark();
    await t.tap(`${EX.row("x265mod")} ${EX.default}`);
    await t.sent("set_settings", at);
    t.same("จดลงค่าตั้ง", (await t.saved()).exeDefault.x265, "x265mod");
    t.check(
      "แถวบอกว่าเป็นค่าตั้งต้น",
      await t.until((css) => document.querySelector(css)?.hasAttribute("data-default"), EX.row("x265mod")),
    );
    const marked = await t.enc((css) => document.querySelectorAll(`${css} [data-default]`).length, EX.kind("x265"));
    t.same("ค่าตั้งต้นของชนิดหนึ่งมีตัวเดียว", marked, 1);
    await t.shot("ค่าตั้งต้น");
  });
  await t.part("ใส่ไฟล์ใหม่ได้ค่าตั้งต้น", async () => {
    await t.encodePage();
    await t.enc((path) => (window.__pickNext = [path]), files.hdr);
    const at = await t.mark();
    await t.tap("[data-enc-add]");
    const { args } = await t.sent("venc_queue_add", at);
    t.same("ไฟล์ใหม่ใช้ตัวที่ตั้งไว้", args.spec.video.exe, "x265mod");
    const items = await t.items();
    t.same("เรื่องที่อยู่ในคิวก่อนแล้วไม่เปลี่ยนตาม", items[0].job.spec.video.exe, "");
    const said = await t.textOf("[data-enc-preset] .dd");
    t.check("ได้ตัวตามค่าตั้งต้นไม่นับว่าแก้ชุด", !/แก้จาก/.test(said) && !/แก้จาก/.test(args.presetName), [said, args.presetName]);
  });
  await t.part("เอาออก", async () => {
    await t.settings();
    const at = await t.mark();
    await t.tap(`${EX.row("x265mod")} ${EX.remove}`);
    if (await t.until((css) => !!document.querySelector(css), EX.removeGo, 250)) await t.tap(EX.removeGo);
    t.same("สั่งเอาออกตัวที่กด", (await t.sent("venc_exe_remove", at)).args, { id: "x265mod" });
    t.check("แถวหายไป", await t.until((css) => !document.querySelector(css), EX.row("x265mod")));
    t.same("ค่าตั้งต้นกลับเป็นตัวที่แนบ", (await t.saved()).exeDefault, {});
    await t.encodePage();
    const items = await t.items();
    t.same("เรื่องในคิวที่เลือกไว้ไม่ถูกสลับตัวเงียบ ๆ", items.at(-1).job.spec.video.exe, "x265mod");
    await t.page.locator("[data-enc-row] [data-enc-title]").last().click();
    t.check("คิวบอกว่าตัวที่เลือกไม่อยู่แล้ว", await t.reads("[data-enc-problems]", /ไม่อยู่ในรายชื่อ/));
  });
}

export const listScenes = [
  { name: "เพิ่มแล้วผ่าน", weight: 60, sim: { exes: [], seed: [{ file: "main" }] }, run: passes },
  { name: "ไม่ผ่านทุกแบบ", weight: 70, sim: { exes: [] }, run: fails },
  { name: "ไม่ตอบแล้วยกเลิก", weight: 20, sim: { exes: [] }, run: hangs },
  { name: "ค่าตั้งต้นกับเอาออก", weight: 40, sim: { exes: ["x265mod", "svtHdr"], seed: [{ file: "main" }] }, run: defaults },
];
