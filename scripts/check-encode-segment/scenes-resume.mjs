// ฉากหยุดกลางทางแล้วทำต่อ ปิดโปรแกรมแล้วเปิดใหม่ ลบท่อนเอาที่คืน และแก้ค่าแล้วท่อนเดิมใช้ไม่ได้ (แผน encode ชั้น 5.1)
import { LONG, SEG } from "./names.mjs";

const seed = [{ file: "long", estimate: LONG }, { file: "main" }];
/** เลขที่หน้าจอควรขึ้น สิบขึ้นไปทศนิยมตำแหน่งเดียว */
const gb = (bytes) => ((n) => `${n.toFixed(n >= 10 ? 1 : 2)} GB`)(bytes / 2 ** 30);
const keptOf = (t, id) => t.enc((id) => window.__enc.queue.items.find((i) => i.id === id).segments ?? null, id);
const doneIn = async (t, id) => (await t.parts())[id]?.done ?? [];
/** เริ่มแล้วหยุดที่ร้อยละนี้ คืนสิ่งที่ Rust จำลองเก็บไว้ */
const stopAt = async (t, id, at) => {
  await t.hold(at);
  if ((await t.items()).find((i) => i.id === id).state === "wait") await t.start([id]);
  await t.reach(id, at);
  await t.page.click(`[data-enc-row="${id}"] [data-enc-stopone]`);
  await t.settle(id, "stop");
  return keptOf(t, id);
};
/** แถบใต้แถวบอกครบ เสร็จกี่ท่อน ทำต่อจากท่อนไหน เก็บไว้เท่าไหร่ */
const resumeRight = async (t, name, id) => {
  const kept = await keptOf(t, id);
  t.check(`${name} ขึ้นใต้แถว`, await t.has(SEG.resume(id)));
  const text = await t.shown(SEG.resume(id));
  t.check(`${name} บอกว่าเสร็จกี่ท่อน`, text.includes(`เสร็จแล้ว ${kept.done} จาก ${kept.total} ท่อน`), { text, kept });
  t.check(`${name} บอกว่าทำต่อจากท่อนไหน`, text.includes(`ทำต่อจากท่อนที่ ${kept.next}`), { text, kept });
  t.check(`${name} บอกขนาดที่เก็บไว้`, text.includes(`เก็บไฟล์ไว้ ${gb(kept.bytes)}`), { text, kept });
};

async function again(t) {
  const [id] = await t.ids();
  await t.part("ปุ่มหยุดบอกว่าเก็บไว้ให้", async () => {
    await t.hold(30);
    await t.start([id]);
    await t.reach(id, 30);
    const told = (css) => t.enc((css) => document.querySelector(css).title, css);
    t.check("ปุ่มหยุดของแถว", /เก็บไว้ทำต่อ/.test(await told(`[data-enc-row="${id}"] [data-enc-stopone]`)));
    t.check("ปุ่มหยุดทั้งคิว", /ไว้ทำต่อ/.test(await told("[data-enc-stop]")));
  });
  let kept,
    at = 32;
  await t.part("หยุดกลางทาง", async () => {
    // เดินไปจนท่อนหลังเสร็จก่อนท่อนหน้า ไม่งั้นเลขที่ทำต่อกับจำนวนที่เสร็จต่างกันแค่หนึ่ง แยกไม่ออกว่าหน้าจอเดาเองไหม
    const ahead = async () => (await doneIn(t, id)).some((i, n) => i !== n);
    while (at < 60 && !(await ahead())) {
      at += 0.5;
      await t.hold(at);
      await t.reach(id, at);
    }
    kept = await stopAt(t, id, at);
    t.check("ไฟล์เทสทำท่อนหลังเสร็จก่อนท่อนหน้า เลขที่ทำต่อจึงไม่ใช่จำนวนที่เสร็จบวกหนึ่ง", kept.next !== kept.done + 1, kept);
    await resumeRight(t, "หยุดแล้ว", id);
    const row = await t.shown(`[data-enc-row="${id}"]`);
    t.check("ไม่บอกว่าไฟล์ที่ทำค้างถูกลบ", !row.includes("ไฟล์ที่ทำค้างถูกลบ"), row);
    t.check("เตือนในแผงขวาว่าแก้ค่าของภาพแล้วใช้ต่อไม่ได้", (await t.pick(0), await t.has(SEG.keepNote)));
    await t.shot("หยุดแล้ว-1280");
  });
  await t.part("ให้กลับไปรอ", async () => {
    const at = await t.mark();
    await t.page.click(`[data-enc-row="${id}"] [data-enc-retry]`);
    t.same("ใช้คำสั่งเดิมของแถว", (await t.sent("venc_queue_retry", at)).args.ids, [id]);
    t.check("กลับไปรอ", await t.settle(id, "wait"));
    await resumeRight(t, "รออยู่", id);
  });
  await t.part("ทำต่อ", async () => {
    const had = await doneIn(t, id);
    // ค้างไว้ต่ำกว่าที่เคยทำถึง เริ่มใหม่ตั้งแต่ต้นจะไปไม่ถึงท่อนที่เคยเสร็จ ปล่อยเดินไปก่อนแล้วแยกไม่ออก
    await t.hold(18);
    await t.page.click(`[data-enc-row="${id}"] [data-enc-one]`);
    const again = await t.until(
      ([css, had]) => {
        const cells = [...document.querySelectorAll(css)];
        return had.length > 0 && had.every((i) => cells[i]?.dataset.state === "done");
      },
      [SEG.cell(id), had],
      4000,
    );
    t.check("ท่อนที่เสร็จแล้วไม่ทำซ้ำ", again, {
      เคยเสร็จ: had,
      จอ: (await t.bar(id))?.cells.map((c) => c.state).slice(0, 20),
    });
    await t.hold(at + 8);
    await t.reach(id, at + 8);
    t.check("แถบใต้แถวหายไประหว่างทำ", await t.gone(SEG.resume(id)));
    await t.barRight("ทำต่อ", id);
  });
  await t.part("ปิดโปรแกรมกลางทาง", async () => {
    const had = await doneIn(t, id);
    await t.reopen();
    await t.agree("เปิดใหม่");
    t.same("เปิดใหม่แล้วรอ ไม่เริ่มเอง", (await t.items())[0].state, "wait");
    t.same("ท่อนที่เสร็จยังอยู่ครบ", await doneIn(t, id), had);
    await resumeRight(t, "เปิดใหม่", id);
    t.check(
      "แถบคิวค้างไม่บอกว่าเริ่มใหม่ตั้งแต่ต้น",
      await t.says("[data-enc-resume]", "ทำต่อจากท่อนที่เหลือ"),
      await t.shown("[data-enc-resume]"),
    );
    await t.shot("เปิดใหม่-1280");
  });
  await t.part("ทำจนเสร็จ", async () => {
    await t.hold(null);
    await t.start([id]);
    t.check("เสร็จ", await t.settle(id, "done"));
    t.check("ท่อนที่เก็บไว้หายหมด", (await t.gone(SEG.resume(id))) && !(await t.parts())[id]);
    t.same("ทำต่อปกติไม่มีข้อความว่าเริ่มใหม่", await t.shown(`[data-enc-row="${id}"] [data-enc-notes]`), "");
  });
}

async function edges(t) {
  const [id, plain] = await t.ids();
  await t.part("หยุดก่อนเสร็จท่อนแรก", async () => {
    await stopAt(t, id, 13);
    t.check("ไม่มีอะไรให้ทำต่อ บอกว่าไฟล์ที่ทำค้างถูกลบ", await t.says(`[data-enc-row="${id}"]`, "ไฟล์ที่ทำค้างถูกลบ"));
    t.same("ไม่มีแถบใต้แถว", await t.shown(SEG.resume(id)), "");
  });
  await t.part("ต้นฉบับเปลี่ยน", async () => {
    await t.enc((id) => window.__enc.commands.venc_queue_retry({ ids: [id] }), id);
    await stopAt(t, id, 32);
    await t.enc((id) => {
      window.__enc.segOld(id);
      return window.__enc.commands.venc_queue_retry({ ids: [id] });
    }, id);
    await t.hold(null);
    await t.start([id]);
    await t.settle(id, "done");
    t.check(
      "เสร็จแล้วบอกว่าเริ่มใหม่เพราะอะไร",
      await t.says(`[data-enc-row="${id}"] [data-enc-notes]`, "เพราะไฟล์ต้นฉบับเปลี่ยนไป"),
      await t.shown(`[data-enc-row="${id}"]`),
    );
  });
  await t.part("Rust ไม่บอกเลขท่อนที่จะทำต่อ", async () => {
    await t.load([{ file: "main", state: "stop", segments: { done: 3, total: 12, bytes: 2e9 } }]);
    const [only] = await t.ids();
    t.check(
      "บอกจำนวนที่เหลือ ไม่เดาเลขท่อน",
      await t.says(SEG.resume(only), "ทำต่ออีก 9 ท่อน"),
      await t.shown(SEG.resume(only)),
    );
  });
  await t.part("เรื่องที่ไม่แบ่ง", async () => {
    await t.load([{ file: "main", state: "stop" }, { file: "hdr10" }]);
    const [stopped] = await t.ids();
    t.check("หยุดแล้วเหมือนเดิม", await t.says(`[data-enc-row="${stopped}"]`, "ไฟล์ที่ทำค้างถูกลบ"));
    t.same("ไม่มีแถบใต้แถว", await t.count("[data-seg-resume]"), 0);
  });
  return plain;
}

async function drop(t) {
  const [id, other] = await t.ids();
  const open = async () => {
    await t.page.click(SEG.drop(id));
    await t.page.waitForSelector(SEG.ask);
  };
  await t.part("ถามก่อนลบ", async () => {
    const at = await t.mark();
    await open();
    t.check("บอกจำนวนท่อนกับที่ที่จะได้คืน", await t.says(SEG.ask, "ลบ 3 ท่อนที่เสร็จแล้ว ได้ที่คืน 1.86 GB"), await t.shown(SEG.ask));
    await t.layout("หน้าต่างลบท่อน", SEG.ask);
    await t.icons("หน้าต่างลบท่อน", SEG.ask);
    await t.shot("ลบท่อน-1280");
    await t.page.locator(`${SEG.ask} .btn-ghost`).click();
    await t.gone(SEG.ask);
    await open();
    await t.page.keyboard.press("Escape");
    await t.gone(SEG.ask);
    t.check("ยกเลิกแล้วท่อนยังอยู่", !(await t.calls("venc_segments_drop", at)).length && (await t.has(SEG.resume(id))));
  });
  await t.part("ลบไม่สำเร็จ", async () => {
    await t.enc(() => (window.__enc.dropFail = { kind: "other", title: "ลบท่อนไม่ได้", detail: ["ไดรฟ์ถอดออกอยู่"] }));
    await open();
    await t.page.click(SEG.dropGo);
    t.check("บอกเหตุที่ลบไม่ได้", await t.until(() => document.body.innerText.includes("ไดรฟ์ถอดออกอยู่")));
    t.check("ท่อนยังขึ้นอยู่", await t.has(SEG.resume(id)));
    await t.enc(() => (window.__enc.dropFail = null));
  });
  await t.part("ลบจริง", async () => {
    const at = await t.mark();
    await open();
    await t.page.click(SEG.dropGo);
    t.same("ลบเฉพาะเรื่องนั้น", (await t.sent("venc_segments_drop", at)).args, { id });
    t.check("แถบใต้แถวหาย เรื่องยังอยู่ในคิว", (await t.gone(SEG.resume(id))) && (await t.items()).some((i) => i.id === id));
    t.check("บอกที่ที่ได้คืน", await t.until(() => /ได้ที่คืน 1\.86 GB/.test(document.body.innerText)));
    t.check("อีกเรื่องยังเก็บไว้", await t.has(SEG.resume(other)));
    t.same("บนดิสก์เหลือของอีกเรื่อง", Object.keys(await t.parts()), [other]);
  });
  await t.part("แก้ค่าของภาพ", async () => {
    await t.pick(1);
    const crf = t.page.locator("input[data-enc-crf-in], [data-enc-crf-in] input").first(),
      had = await crf.inputValue(),
      set = async (v) => {
        await crf.fill(v);
        await t.page.keyboard.press("Enter");
      };
    await set("24");
    t.check(
      "บอกว่าทำต่อไม่ได้เพราะแก้ค่า และยังเก็บท่อนเก่าไว้",
      (await t.says(SEG.resume(other), "ทำต่อไม่ได้ เพราะแก้ค่าของภาพหลังทำค้างไว้")) &&
        (await t.says(SEG.resume(other), "ยังเก็บไว้จนไฟล์ใหม่ผ่าน")),
      await t.shown(SEG.resume(other)),
    );
    t.check("ท่อนยังอยู่บนดิสก์", !!(await t.parts())[other]);
    await t.layout("แถวที่ทำต่อไม่ได้", SEG.resume(other));
    await t.shot("แก้ค่า-ทำต่อไม่ได้");
    await set(had);
    t.check("แก้ค่ากลับแล้วทำต่อได้อีก", await t.says(SEG.resume(other), "ทำต่อจากท่อนที่ 3"), await t.shown(SEG.resume(other)));
  });
  await t.part("เอาออกจากคิว", async () => {
    await t.load([{ file: "main", state: "stop", segments: { done: 3, total: 12, bytes: 2e9, next: 4 } }]);
    const [last] = await t.ids(),
      css = `[data-enc-row="${last}"] [data-enc-remove]`;
    t.check("ปุ่มบอกว่าท่อนถูกลบด้วย", /ท่อนที่เก็บไว้ถูกลบ/.test(await t.enc((css) => document.querySelector(css).title, css)));
    await t.page.click(css);
    await t.until(() => !window.__enc.queue.items.length);
    t.same("ไม่เหลือท่อนบนดิสก์", await t.parts(), {});
  });
}

export const resumeScenes = [
  { name: "หยุดแล้วทำต่อ", weight: 45, sim: { steps: 60, seed }, run: again },
  { name: "ทำต่อไม่ได้", weight: 30, sim: { steps: 60, seed }, run: edges },
  {
    name: "ลบท่อน",
    weight: 35,
    sim: {
      seed: ["main", "hdr10"].map((file) => ({
        file,
        state: "stop",
        segments: { done: 3, total: 12, bytes: 2e9, next: 3 },
      })),
    },
    run: drop,
  },
];
