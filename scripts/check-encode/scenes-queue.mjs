// ฉากจัดคิว เลือก ลากสลับ เอาออก ลองใหม่ เปิดไฟล์ ส่งต้นฉบับลงถังขยะ (BUGS ข้อ 1069 · รายงานข้อ 18.2.7 18.2.9)
import { row } from "./kit.mjs";

const target = (t) => t.enc(() => ({ ...document.querySelector("[data-enc-target]").dataset }));
const picked = (t) =>
  t.enc(() =>
    [...document.querySelectorAll("[data-enc-row]")].flatMap((r, i) =>
      r.hasAttribute("data-sel") && r.dataset.sel !== "false" ? [i] : [],
    ),
  );
const order = (t) => t.enc(() => window.__enc.queue.items.map((i) => i.title));

async function select(t) {
  const ids = (await t.items()).map((i) => i.id),
    click = (i, ...modifiers) => t.page.locator(`${row(ids[i])} [data-enc-title]`).click({ modifiers });
  await t.part("เลือกแถว", async () => {
    t.same("ยังไม่เลือก กำลังตั้งให้ทั้งคิว", (await target(t)).kind, "all");
    await click(1);
    t.same("คลิกแล้วเลือกแถวเดียว", await picked(t), [1]);
    t.same("หัวแผงขวาบอกว่าตั้งให้เรื่องเดียว", (await target(t)).kind, "one");
    await click(3, "Control");
    t.same("กด Ctrl คลิก เลือกเพิ่ม", await picked(t), [1, 3]);
    const two = await target(t);
    t.same("หัวแผงขวาบอกว่าตั้งให้สองเรื่อง", [two.kind, two.n], ["many", "2"]);
    await click(1, "Control");
    t.same("กด Ctrl คลิกซ้ำ เลิกเลือก", await picked(t), [3]);
    await click(0);
    await click(2, "Shift");
    t.same("กด Shift คลิก เลือกทั้งช่วง", await picked(t), [0, 1, 2]);
    await t.tap("[data-enc-selnone]");
    await t.tap("[data-enc-selall]");
    t.same("ปุ่มเลือกทุกเรื่อง", (await picked(t)).length, ids.length);
    await t.tap("[data-enc-selnone]");
    t.same("ปุ่มเลิกเลือก", await picked(t), []);
    await click(2);
    await t.tap("[data-enc-target-all]");
    t.same("ปุ่มกลับไปตั้งทั้งคิว", [(await target(t)).kind, await picked(t)], ["all", []]);
  });
  await t.part("ลากสลับลำดับ", async () => {
    const was = await order(t),
      grip = t.page.locator(`${row(ids[0])} [data-enc-grip]`),
      from = await grip.boundingBox(),
      to = await t.page.locator(row(ids[2])).boundingBox();
    await t.page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await t.page.mouse.down();
    await t.page.mouse.move(from.x + 4, from.y + 30, { steps: 4 });
    await t.page.mouse.move(from.x + 4, to.y + to.height - 4, { steps: 8 });
    await t.shot("กำลังลากสลับ");
    await t.page.mouse.up();
    t.check("ลากเรื่องแรกลงไปหลังเรื่องที่สาม", await t.until((id) => window.__enc.queue.items[2]?.id === id, ids[0]), {
      เดิม: was,
      ใหม่: await order(t),
    });
    await t.agree("ลากแล้ว");
    await grip.focus();
    await t.page.keyboard.press("ArrowUp");
    t.check("โฟกัสที่จับแล้วกดลูกศรขึ้น เลื่อนขึ้นหนึ่งแถว", await t.until((id) => window.__enc.queue.items[1]?.id === id, ids[0]));
    await t.page.keyboard.press("ArrowDown");
    t.check("กดลูกศรลง เลื่อนกลับ", await t.until((id) => window.__enc.queue.items[2]?.id === id, ids[0]));
    await t.agree("ใช้ลูกศรแล้ว");
  });
  await t.part("เอาออก", async () => {
    await t.tap(`${row(ids[4])} [data-enc-remove]`);
    t.check("เอาออกทีละเรื่อง", await t.until((id) => !window.__enc.queue.items.some((i) => i.id === id), ids[4]));
    await click(1);
    await click(3, "Control");
    await t.tap("[data-enc-removesel]");
    t.check("เอาที่เลือกออก เหลือสองเรื่อง", await t.until(() => window.__enc.queue.items.length === 2));
    await t.agree("เอาออกแล้ว");
  });
}

async function finished(t) {
  const ids = (await t.items()).map((i) => i.id),
    [done, big, fail, bad, stop, hurt] = ids.map(row);
  await t.part("แถวที่เสร็จ", async () => {
    const { result } = (await t.items())[0],
      percent = Math.round((1 - result.size / result.srcSize) * 100),
      saved = await t.text(`${done} [data-enc-saved]`);
    t.check("บอกว่าเล็กลงกี่เปอร์เซ็นต์ตรงกับขนาดจริง", saved.includes(String(percent)), { บนจอ: saved, คิดได้: percent });
    const grew = await t.text(`${big} [data-enc-saved]`);
    t.check("ไฟล์ที่ใหญ่กว่าเดิม บอกตรง ๆ ว่าใหญ่ขึ้น", /ใหญ่/.test(grew), grew);
    for (const [button, what] of [
      ["open", "เปิดไฟล์"],
      ["folder", "เปิดโฟลเดอร์"],
    ]) {
      const at = await t.mark();
      await t.tap(`${done} [data-enc-${button}]`);
      const ok = await t.until(
        ([at, path]) =>
          window.__enc.calls.slice(at).some((c) => JSON.stringify(c.args).includes(JSON.stringify(path).slice(1, -1))),
        [at, result.path],
      );
      t.check(`ปุ่ม${what} ส่งที่อยู่ของไฟล์ใหม่`, ok, await t.enc((at) => window.__enc.calls.slice(at).map((c) => c.cmd), at));
    }
  });
  await t.part("แถวที่ต้นฉบับมีจุดเสีย", async () => {
    const pill = await t.text(`${hurt} .encpill`);
    t.check("ป้ายไม่บอกว่าเสร็จเฉย ๆ", /เสร็จ/.test(pill) && /จุดเสีย/.test(pill), pill);
    const lines = await t.page.$$eval(`${hurt} [data-enc-notes] div div`, (xs) => xs.map((x) => x.innerText.trim()));
    t.check("หมายเหตุสองเรื่องคนละบรรทัด", lines.length === 2 && /1,427 เฟรม/.test(lines[1]), lines);
    t.same("ไม่มีปุ่มส่งต้นฉบับลงถังขยะ", await t.page.locator(`${hurt} [data-enc-trash]`).count(), 0);
    t.same("แถวที่ไม่มีจุดเสียยังมีปุ่มถังขยะ", await t.page.locator(`${done} [data-enc-trash]`).count(), 1);
  });
  await t.part("เลือกเรื่องที่เสร็จแล้ว", async () => {
    await t.page.locator(`${done} [data-enc-title]`).click();
    t.check("แผงขวาเป็นของเรื่องที่เสร็จแล้ว", await t.reads("[data-enc-target]", /1นาที/));
    t.same("เสร็จแล้วไม่ขึ้นหัวข้อควรรู้ก่อนเริ่ม", await t.count("[data-enc-problems]"), 0);
    await t.page.locator(`${fail} [data-enc-title]`).click();
    t.check("เรื่องที่ยังเริ่มใหม่ได้ หัวข้อนี้ยังขึ้น", await t.until(() => !!document.querySelector("[data-enc-problems]")));
  });
  await t.part("แถวที่ไม่สำเร็จ", async () => {
    const why = await t.text(`${fail} [data-enc-why]`);
    t.check("พังแล้วบอกเหตุผลใต้แถว", /เสียกลางเรื่อง/.test(why) && /37 จาก 60/.test(why), why);
    t.check("อ่านไฟล์ไม่ได้ บอกเหตุผลใต้แถว", /หัวไฟล์เสีย/.test(await t.text(`${bad} [data-enc-why]`)));
    const at = await t.mark();
    await t.tap(`${bad} [data-enc-retry]`);
    t.check("อ่านไฟล์ไม่ได้ สั่งอ่านใหม่ได้", !!(await t.sent("venc_queue_retry", at)));
    await t.tap(`${fail} [data-enc-retry]`);
    t.check(
      "ลองใหม่แล้วกลับไปรอ",
      await t.until((id) => window.__enc.queue.items.find((i) => i.id === id).state === "wait", ids[2]),
    );
    await t.tap(`${stop} [data-enc-retry], ${stop} [data-enc-one]`);
    t.check(
      "เรื่องที่หยุดไว้ สั่งทำใหม่ได้",
      await t.until((id) => window.__enc.queue.items.find((i) => i.id === id).state !== "stop", ids[4]),
    );
    await t.agree("ลองใหม่แล้ว");
  });
  // ซับหายไปหนึ่งแทร็ก ต้นฉบับต้องยังทิ้งไม่ได้ (BUGS ข้อ 1212)
  await t.part("ใบตรวจบอกว่าของไม่ครบ", async () => {
    const prove = (verdict) =>
      t.enc(
        ([id, verdict]) => {
          const { queue } = window.__enc,
            item = queue.items.find((i) => i.id === id);
          item.result.proof = [{ item: "subs", track: 2, lang: "tha", title: "", old: 900, new: 0, verdict }];
          window.__emit("venc-queue", structuredClone(queue));
        },
        [ids[0], verdict],
      );
    const button = `${done} [data-enc-trash]`;
    await prove("lost");
    t.check("ปุ่มถังขยะกดไม่ได้", await t.until((css) => document.querySelector(css)?.ariaDisabled === "true", button));
    const why = await t.page.getAttribute(button, "title");
    t.check("ปุ่มบอกว่าอะไรไม่ครบ", /ซับ 2/.test(why) && /เก็บต้นฉบับ/.test(why), why);
    await t.page.locator(button).click({ force: true });
    t.same("กดแล้วไม่มีหน้าต่างถาม", await t.count('[data-enc-dlg="trash"]'), 0);
    await prove("exact");
    t.check("ครบแล้วกดได้", await t.until((css) => !document.querySelector(css)?.ariaDisabled, button));
  });
  await t.part("ส่งต้นฉบับลงถังขยะ", async () => {
    const DLG = '[data-enc-dlg="trash"]';
    await t.enc(() => (window.__enc.hold = 0));
    await t.tap(`${done} [data-enc-trash]`);
    await t.page.waitForSelector(DLG);
    const ask = await t.text(".dlg");
    t.check("หน้าต่างยืนยันบอกชื่อไฟล์กับขนาด", /เทส-1นาที-24fps/.test(ask) && /\d+(\.\d+)?\s*(MB|GB)/.test(ask), ask);
    await t.layout("หน้าต่างยืนยันถังขยะ", ".dlg");
    await t.shot("หน้าต่าง-ถังขยะ");
    await t.page.keyboard.press("Escape");
    t.same("กด Esc แล้วยังไม่ส่ง", await t.enc(() => window.__enc.trash.length), 0);
    await t.enc(() => (window.__enc.trashFail = "ไดรฟ์นี้ไม่มีถังขยะ"));
    await t.tap(`${done} [data-enc-trash]`);
    await t.tap("[data-enc-trash-go]");
    t.check("ส่งไม่ได้ บอกเหตุผลบนจอ", await t.reads("body", /ไดรฟ์นี้ไม่มีถังขยะ/));
    await t.enc(() => (window.__enc.trashFail = null));
    await t.page.keyboard.press("Escape");
    await t.until(() => !document.querySelector(".dlg"));
    await t.tap(`${done} [data-enc-trash]`);
    await t.tap("[data-enc-trash-go]");
    t.check(
      "ยืนยันแล้วส่งต้นฉบับของเรื่องนั้นไฟล์เดียว",
      await t.until(() => window.__enc.trash.length === 1 && window.__enc.trash[0].endsWith("เทส-1นาที-24fps.mkv")),
    );
    t.check(
      "แถวขึ้นว่าส่งลงถังขยะแล้ว และไม่มีปุ่มให้กดซ้ำ",
      await t.until(
        (r) => !!document.querySelector(`${r} [data-enc-trashed]`) && !document.querySelector(`${r} [data-enc-trash]`),
        done,
      ),
    );
    t.same("เรื่องที่ยังไม่เสร็จไม่มีปุ่มถังขยะ", await t.count(`${fail} [data-enc-trash], ${bad} [data-enc-trash]`), 0);
  });
  await t.part("เอาเรื่องที่เสร็จออก", async () => {
    await t.tap("[data-enc-clear]");
    t.check(
      "เอาเฉพาะเรื่องที่เสร็จออก เรื่องอื่นยังอยู่",
      await t.until(
        () => window.__enc.queue.items.length === 3 && !window.__enc.queue.items.some((i) => i.state === "done"),
      ),
    );
    await t.agree("เอาที่เสร็จออกแล้ว");
  });
}

const HUGE = {
  video: {
    rate: { mode: "bitrate", crf: 20, kbps: 90_000, passes: 1, sizeMb: 0, maxKbps: 0, bufKbps: 0 },
    encoder: "x264",
    bits: 8,
    chroma: "420",
    params: {},
    extra: "",
    hdr: "keep",
    keysAtChapters: false,
    color: { primaries: "", transfer: "", matrix: "", range: "" },
  },
};
export const queueScenes = [
  {
    name: "เลือกและจัดคิว",
    run: select,
    sim: { seed: ["main", "hdr10", "vertical", "english", "long"].map((file) => ({ file })) },
  },
  {
    name: "เรื่องที่จบแล้ว",
    run: finished,
    sim: {
      seed: [
        { file: "main", state: "done" },
        { file: "vertical", state: "done", spec: HUGE },
        { file: "broken", state: "fail" },
        { file: "unreadable" },
        { file: "hdr10", state: "stop" },
        { file: "hurt", state: "done" },
      ],
    },
  },
];
