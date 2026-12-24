// ฉากตั้งคะแนนแล้วแปลงในคิว หา crf เป็นขั้นแรก ไม่หาซ้ำ ทำไม่ได้แล้วเรื่องอื่นไปต่อ และผลในชั้นไฟล์ที่แปลง (แผน encode ชั้น 4.3)
import { ES } from "../check-encode-shelf/names.mjs";
import { AIM } from "./names.mjs";
import { gotWrong } from "./right.mjs";

const row = (id) => `[data-enc-row="${id}"]`;
const aim = (value) => ({ video: { rate: { mode: "score", crf: 20, score: { kind: "ssimulacra2", value } } } });
/** วางวิธีตั้งคะแนนให้เรื่องในคิวตรงถึง Rust การกดบนจอมีฉากของมันเองแล้ว */
const setAim = (t, id, value) =>
  t.enc(
    async ([id, video]) => {
      const { spec } = window.__enc.queue.items.find((i) => i.id === id).job,
        rate = { ...spec.video.rate, ...video.rate };
      await window.__enc.commands.venc_queue_set({ ids: [id], spec: { ...spec, video: { ...spec.video, rate } } });
    },
    [id, aim(value).video],
  );
/** crf กับคะแนนของเรื่องที่เสร็จ */
const aimedRight = async (t, name, css, found) => {
  await t.until((css) => window.__see.all(document, css).length > 0, css, 5000);
  const text = await t.shown(css),
    wrong = gotWrong(text, found.kind, found.got);
  t.check(`${name} บอก crf ที่ใช้กับคะแนนที่ได้`, !wrong.length && text.includes(String(found.crf)), { wrong, text, found });
};

async function firstStep(t) {
  const [a, b] = (await t.items()).map((i) => i.id);
  await setAim(t, a, 85);
  await setAim(t, b, 80);
  await t.pickItem(1);
  const before = await t.find();
  await t.part("หา crf เป็นขั้นแรกของเรื่อง", async () => {
    await t.enc(() => (window.__enc.findHold = 3));
    await t.start();
    t.check("เรื่องแรกเริ่มหา", await t.until(() => window.__enc.finds.at(-1)?.by === "queue"), await t.finds());
    t.check("แถวบอกว่ากำลังหา crf รอบที่เท่าไหร่", await t.reads(row(a), /หา crf รอบที่ 3/), await t.shown(row(a)));
    const last = (await t.finds()).at(-1).rounds.at(-1),
      text = await t.shown(row(a));
    t.check("แถวบอกคะแนนของรอบล่าสุดพร้อมชื่อแบบวัด", !gotWrong(text, "ssimulacra2", last.got).length, { text, last });
    t.check("ความคืบหน้าของทั้งงานเพิ่งเริ่ม", /(^|\s)([0-9]|1[0-5])%/.test(text), text);
    await t.shot("คิวกำลังหา crf");
  });
  await t.part("แปลงต่อจนเสร็จ", async () => {
    await t.enc(() => (window.__enc.findHold = null));
    t.check(
      "เสร็จทั้งสองเรื่อง",
      (await t.settle(a, "done")) && (await t.settle(b, "done")),
      (await t.items()).map((i) => i.state),
    );
    const [one, two] = await t.items(),
      runs = await t.finds(),
      queued = runs.find((r) => r.by === "queue");
    t.same(
      "เรื่องที่หาไว้แล้วไม่หาซ้ำ",
      runs.map((r) => [r.id, r.by]),
      [
        [before.id, "ask"],
        [a, "queue"],
      ],
    );
    t.same("เรื่องแรกใช้ crf ที่หาได้", one.result.found.crf, queued.answer.crf);
    t.same("เรื่องที่สองใช้ crf ที่หาไว้", two.result.found.crf, before.answer.crf);
    await aimedRight(t, "แถวเรื่องแรก", AIM.done(a), one.result.found);
    await aimedRight(t, "แถวเรื่องที่สอง", AIM.done(b), two.result.found);
    await t.named("แถวในคิว", "[data-encodepage]", [one.result.found, two.result.found], 2);
    await t.shot("คิวเสร็จ บอก crf กับคะแนน");
  });
}

async function oneFails(t) {
  const [a, b] = (await t.items()).map((i) => i.id);
  await setAim(t, a, 95);
  await t.part("เรื่องที่ทำคะแนนไม่ได้", async () => {
    await t.enc(() => (window.__enc.scoreCap = { [window.__enc.files.main.path]: 82 }));
    await t.start();
    t.check("เรื่องนั้นไม่สำเร็จ", await t.settle(a, "fail"), (await t.items())[0].state);
    const { found, problem } = (await t.items())[0],
      text = await t.shown(row(a));
    t.check(
      "แถวบอกคะแนนสูงสุดที่ทำได้ พร้อมชื่อแบบวัด",
      await t.reads(row(a), new RegExp(`SSIMULACRA2.*${found.got.toFixed(1).replace(".", "\\.")}`)),
      { text, problem },
    );
    t.check("เรื่องถัดไปทำต่อจนเสร็จ", await t.settle(b, "done"), (await t.items())[1].state);
    t.same(
      "เรื่องที่ไม่ได้ตั้งคะแนนไม่มีการหา crf",
      (await t.finds()).map((r) => r.id),
      [a],
    );
    t.same("เรื่องที่ไม่ได้ตั้งคะแนนไม่มีป้าย crf กับคะแนน", await t.count(AIM.done(b)), 0);
    await t.shot("ทำคะแนนไม่ได้ในคิว");
  });
}

async function stopQueue(t) {
  const [a] = (await t.items()).map((i) => i.id);
  await setAim(t, a, 85);
  await t.part("หยุดคิวระหว่างหา", async () => {
    await t.enc(() => (window.__enc.findHold = 2));
    await t.start([a]);
    await t.until(() => window.__enc.finds.at(-1)?.rounds.length === 1);
    await t.enc((id) => window.__enc.commands.venc_queue_stop({ id }), a);
    t.check("เรื่องหยุดทันที", await t.settle(a, "stop"), (await t.items())[0].state);
    t.check("การหาหยุดด้วย", await t.until(() => window.__enc.finds.at(-1).state === "stop", null, 4000));
    const text = await t.shown(row(a));
    t.check("แถวไม่ค้างว่ากำลังหา", !/กำลังหา/.test(text), text);
  });
  await t.part("ทำใหม่ได้", async () => {
    await t.enc(() => (window.__enc.findHold = null));
    await t.enc(async (id) => {
      await window.__enc.commands.venc_queue_retry({ ids: [id] });
      await window.__enc.commands.venc_queue_start({ ids: [id] });
    }, a);
    t.check("ทำใหม่แล้วเสร็จ", await t.settle(a, "done"), (await t.items())[0].state);
  });
}

async function onShelf(t) {
  const items = (await t.list()).filter((x) => x.here && !x.cut),
    [first, second] = items,
    found = { kind: "ssimulacra2", target: 85, crf: 22.4, got: 85.31, mean: 85.31, low1: 79.84 };
  await t.enc((found) => (window.__enc.shelfFound = found), { [first.id]: found });
  await t.part("รายละเอียดไฟล์ที่แปลง", async () => {
    await t.open(first.id);
    await aimedRight(t, "รายละเอียด", AIM.made, found);
    await t.named("รายละเอียด", ES.detail, [found], 1);
    await t.icons("รายละเอียด", ES.detail, AIM.made);
    await t.shot("รายละเอียดไฟล์ที่แปลง", ES.detail);
    await t.open(second.id);
    t.same("ไฟล์ที่ไม่ได้ตั้งคะแนนไม่มีบรรทัดนี้", await t.count(AIM.made), 0);
  });
}

export const queueScenes = [
  { name: "หาในคิว", weight: 50, sim: { seed: [{ file: "main" }, { file: "vertical" }] }, run: firstStep },
  { name: "ทำไม่ได้ในคิว", weight: 35, sim: { seed: [{ file: "main" }, { file: "vertical" }] }, run: oneFails },
  { name: "หยุดคิวระหว่างหา", weight: 25, sim: { seed: [{ file: "main" }] }, run: stopQueue },
  { name: "ผลในชั้นไฟล์ที่แปลง", on: "shelf", weight: 25, run: onShelf },
];
