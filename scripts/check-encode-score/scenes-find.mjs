// ฉากกดลองหา crf ผลทีละรอบ ผลเก่าหลังแก้ค่า สลับเรื่อง หยุด ทำคะแนนไม่ได้ และใช้ crf ที่ได้ (แผน encode ชั้น 4.3)
import { AIM } from "./names.mjs";
import { answerWrong } from "./right.mjs";

const TWO = [{ file: "main" }, { file: "vertical" }];
/** ช่วง crf ของตัวเข้ารหัสที่ใช้ กับความยาวของเรื่อง อ่านจากตัวจำลอง */
const facts = (t, { job }) =>
  t.enc(
    ({ src, encoder }) => ({
      range: window.__enc.table.codecs.find((c) => c.id === encoder).crf,
      to: window.__enc.readSource(src).duration,
    }),
    { src: job.src, encoder: job.spec.video.encoder },
  );
const rightAnswer = async (t, name, run) => {
  const wrong = answerWrong(run.answer, { ...(await facts(t, run)), target: run.job.spec.video.rate.score.value });
  t.check(`${name} คำตอบของ Rust จำลองถูกตามสัญญา`, !wrong.length, wrong);
};

async function tryOne(t) {
  await t.pickItem(0);
  await t.by("score");
  const [item] = await t.items();
  await t.part("ระหว่างหา ผลมาทีละรอบ", async () => {
    await t.enc(() => (window.__enc.findHold = 2));
    const at = await t.mark();
    await t.go();
    const [{ args }] = await t.calls("venc_find_crf", at);
    t.same("ส่งงานของเรื่องนี้ทั้งก้อน", args.job, item.job);
    t.check("มีเลขงานให้หยุดกับฟังความคืบหน้าได้", typeof args.id === "string" && args.id.length > 0, args.id);
    t.check("รอบแรกขึ้นก่อนหาจบ", await t.until((css) => !!document.querySelector(css), AIM.round(1), 4000));
    const now = (await t.finds()).at(-1),
      seen = await t.result();
    t.same("กล่องผลบอกว่ากำลังหา", [now.state, seen.state], ["work", "work"]);
    await t.roundsRight("ค้างที่รอบที่สอง", { kind: "ssimulacra2", rounds: now.rounds });
    t.check("บอกว่ากำลังหารอบที่สอง", await t.reads(AIM.box, /รอบที่ 2/), await t.shown(AIM.box));
    t.check("ยังไม่จบ ไม่มีผลให้ใช้", !seen.use && !seen.crf, seen);
    const [go, stop] = [await t.button(AIM.go), await t.button(AIM.stop)];
    t.check("กดหาซ้ำไม่ได้ มีปุ่มหยุด", !go.กดได้ && stop.กดได้, { go, stop });
    await t.shot("กำลังหารอบที่สอง");
  });
  await t.part("หาจบ", async () => {
    await t.enc(() => (window.__enc.findHold = null));
    t.check("จบแล้วกล่องผลเป็นเสร็จ", await t.state("done"), (await t.result()).state);
    const run = (await t.finds()).at(-1);
    await rightAnswer(t, "x265", run);
    await t.resultRight("หาจบ", run.answer);
    await t.named(
      "กล่องผล",
      AIM.result,
      [run.answer, ...run.answer.rounds.map((r) => ({ kind: run.answer.kind, ...r }))],
      3,
    );
    t.same("หาครั้งเดียว", (await t.finds()).length, 1);
    const [now] = await t.items();
    t.same("เรื่องในคิวได้ผลกับขนาดที่คาดไปด้วย", [now.found, now.estimate], [run.answer, run.answer.estimate]);
    t.same("ยังเป็นวิธีตั้งคะแนน ไม่ถูกเปลี่ยนเป็น crf เอง", now.job.spec.video.rate.mode, "score");
    await t.icons("กล่องคะแนน", AIM.box);
    await t.shot("หาจบ");
  });
}

async function wentOld(t) {
  await t.pickItem(0);
  await t.by("score");
  const old = async (name) => {
    t.check(`${name} กล่องบอกว่าผลเดิมใช้ไม่ได้แล้ว`, await t.state("old", 5000), await t.result());
    const seen = await t.result();
    t.check(`${name} บอกเป็นภาษาคน และกดใช้ค่าเก่าไม่ได้`, /ไม่ได้แล้ว|หาใหม่/.test(seen.why) && !seen.use, seen);
  };
  await t.part("แก้ค่าอื่นหลังหาแล้ว", async () => {
    const { answer } = await t.find();
    await t.open(0);
    await t.full(true);
    const f = t.field("x265", "bframes");
    await t.tab(f.tab);
    await t.set(f, { value: "8" });
    // หน้าจอรอให้มือหยุดก่อนส่งค่า (lib/encode/queue.ts HOLD_MS) อ่านคิวทันทีที่หน้าต่างปิดได้ค่าก่อนแก้
    await t.sent("venc_queue_set", await t.apply());
    t.same("ค่าใหม่ลงงานแล้ว", (await t.items())[0].job.spec.video.params.bframes, "8");
    await old("แก้ bframes");
    t.check("ไม่เหลือ crf เก่าให้อ่านว่าเป็นผล", (await t.result()).crf !== `ใช้ crf ${answer.crf}`, answer.crf);
    await t.shot("ผลเก่า");
  });
  await t.part("หาใหม่หลังแก้", async () => {
    const run = await t.find();
    t.same("ส่งค่าใหม่ไปหา", run.job.spec.video.params.bframes, "8");
    await t.resultRight("หาใหม่", run.answer);
  });
  await t.part("เปลี่ยนคะแนนที่ตั้ง", async () => {
    await t.type(70);
    await t.aimed(70);
    await old("เปลี่ยนคะแนน");
    const run = await t.find();
    t.same("หาด้วยคะแนนใหม่", run.answer.target, 70);
    await rightAnswer(t, "คะแนน 70", run);
    await t.resultRight("คะแนน 70", run.answer);
  });
  await t.part("เปลี่ยนแบบวัด", async () => {
    await t.press(AIM.kind("vmaf"));
    await t.aimed(95);
    await old("เปลี่ยนแบบวัด");
    const run = await t.find();
    t.same("หาด้วย VMAF", [run.answer.kind, run.answer.target], ["vmaf", 95]);
    await t.resultRight("VMAF", run.answer);
    await t.named("หาด้วย VMAF", AIM.result, [run.answer], 1);
    await t.shot("หาด้วย VMAF");
  });
}

async function twoItems(t) {
  await t.pickItem(0, 1);
  await t.by("score", 1);
  await t.part("ผลของเรื่องหนึ่งไม่ขึ้นที่อีกเรื่อง", async () => {
    await t.pickItem(0);
    const first = await t.find();
    await t.pickItem(1);
    t.check("เรื่องที่สองยังไม่ได้หา", await t.state("idle", 3000), await t.result());
    const empty = await t.result();
    t.check("ไม่มีผลหรือรอบของเรื่องแรกค้าง", !empty.rounds.length && !empty.crf && !empty.use, empty);
    const second = await t.find();
    t.check("สองเรื่องได้คนละคำตอบ ไฟล์เทสแยกกันได้จริง", first.answer.got !== second.answer.got, first.answer.got);
    await t.resultRight("เรื่องที่สอง", second.answer);
    await t.pickItem(0);
    await t.state("done", 3000);
    await t.resultRight("กลับมาเรื่องแรก", first.answer);
  });
  await t.part("สลับเรื่องระหว่างหา", async () => {
    await t.pickItem(0);
    await t.type(80);
    await t.aimed(80);
    const kept = (await t.items())[1].found;
    await t.enc(() => (window.__enc.findHold = 2));
    await t.go();
    await t.until((css) => !!document.querySelector(css), AIM.round(1), 4000);
    await t.pickItem(1);
    await t.enc(() => (window.__enc.findHold = null));
    await t.until(() => window.__enc.finds.at(-1).state === "done");
    await t.page.waitForTimeout(150);
    await t.resultRight("เรื่องที่สองระหว่างเรื่องแรกหาอยู่", kept);
    await t.pickItem(0);
    await t.state("done", 3000);
    await t.resultRight("ผลของเรื่องแรกมาครบแม้ดูเรื่องอื่นอยู่", (await t.finds()).at(-1).answer);
  });
}

async function stopIt(t) {
  await t.pickItem(0);
  await t.by("score");
  await t.part("หยุดกลางทาง", async () => {
    await t.enc(() => (window.__enc.findHold = 3));
    const run = await t.go();
    await t.until((css) => !!document.querySelector(css), AIM.round(2), 4000);
    const at = await t.mark();
    await t.press(AIM.stop);
    const { args } = await t.sent("venc_stop", at);
    t.same("สั่งหยุดงานที่กำลังหา", args.id, run.id);
    t.check("กล่องบอกว่าหยุดแล้ว", await t.state("stop", 5000), await t.result());
    t.same("Rust หยุดจริง", (await t.finds()).at(-1).state, "stop");
    const seen = await t.result();
    t.check("หยุดแล้วไม่มีผลให้ใช้", !seen.use && !seen.crf, seen);
    t.same("หยุดเองไม่ใช่ข้อผิดพลาด", [await t.count(".toast.bad"), (await t.items())[0].found ?? null], [0, null]);
    await t.shot("หยุดหา");
  });
  await t.part("หาใหม่หลังหยุด", async () => {
    await t.enc(() => (window.__enc.findHold = null));
    await t.resultRight("หาใหม่", (await t.find()).answer);
  });
  await t.part("เริ่มไม่ได้", async () => {
    await t.enc(
      () =>
        (window.__enc.findRefuse = {
          kind: "space",
          title: "ที่ว่างในไดรฟ์ C ไม่พอ",
          detail: ["ต้องใช้ราว 2 GB มีว่าง 0.4 GB"],
        }),
    );
    await t.press(AIM.go);
    t.check("บอกว่าเริ่มไม่ได้เพราะอะไร", await t.reads(`${AIM.box}, .toast`, /ที่ว่างในไดรฟ์ C ไม่พอ/), await t.shown(AIM.box));
    const seen = await t.result();
    t.check("ไม่ค้างว่ากำลังหา และไม่มีผลเก่าให้ใช้", seen.state === "fail" && !seen.use, seen);
    await t.enc(() => (window.__enc.findRefuse = null));
    t.check("กดหาใหม่ได้", (await t.button(AIM.go)).กดได้);
  });
}

async function tooHigh(t) {
  await t.pickItem(0);
  await t.by("score");
  await t.part("ทำคะแนนที่ตั้งไม่ได้", async () => {
    await t.enc(() => (window.__enc.scoreCap = { [window.__enc.files.main.path]: 82 }));
    const run = await t.find(),
      seen = await t.result();
    await rightAnswer(t, "ทำไม่ได้", run);
    t.same("Rust ตอบว่าทำไม่ได้", run.answer.crf, null);
    t.check(
      "บอกคะแนนสูงสุดที่ทำได้ พร้อมชื่อแบบวัด",
      seen.state === "cannot" && seen.why.includes(run.answer.got.toFixed(1)) && /SSIMULACRA2/.test(seen.why),
      seen,
    );
    t.check("ไม่มี crf ให้กดใช้", !seen.use && !seen.crf, seen);
    await t.roundsRight("ทำไม่ได้", run.answer);
    await t.icons("ทำไม่ได้", AIM.box);
    await t.shot("ทำคะแนนไม่ได้");
  });
  await t.part("ลดคะแนนแล้วทำได้", async () => {
    await t.type(75);
    await t.aimed(75);
    await t.resultRight("ลดเหลือ 75", (await t.find()).answer);
  });
}

async function useIt(t) {
  await t.pickItem(0);
  const [was, other] = await t.items();
  await t.by("score");
  await t.part("ใช้ crf ที่หาได้", async () => {
    const { answer } = await t.find(),
      at = await t.mark();
    await t.press(AIM.use);
    const { args } = await t.sent("venc_queue_set", at),
      [now, still] = await t.items(),
      { mode, crf } = now.job.spec.video.rate;
    t.same("แก้เฉพาะเรื่องนี้", args.ids, [was.id]);
    t.same("เปลี่ยนเป็นคุมด้วย crf ค่าที่หาได้", [mode, crf], ["crf", answer.crf]);
    t.same("ค่าอื่นของงานเท่าเดิม", { ...now.job.spec.video, rate: null }, { ...was.job.spec.video, rate: null });
    t.same("เรื่องอื่นไม่ถูกแตะ", still.job, other.job);
    t.check(
      "แถบ crf ขึ้นค่าใหม่",
      await t.until(([css, v]) => document.querySelector(css)?.value === v, [AIM.crf, String(answer.crf)], 4000),
    );
    const line = await t.enc((job) => window.__enc.commands.venc_command({ job }), now.job);
    t.check("คำสั่งที่รันใช้ค่านั้น", new RegExp(` -crf ${String(answer.crf).replace(".", "\\.")} `).test(line), line);
  });
}

export const findScenes = [
  { name: "ลองหาหนึ่งเรื่อง", weight: 45, sim: { seed: [{ file: "main" }] }, run: tryOne },
  { name: "ผลเก่าหลังแก้ค่า", weight: 60, sim: { seed: [{ file: "main" }] }, run: wentOld },
  { name: "สลับเรื่อง", weight: 50, sim: { seed: TWO }, run: twoItems },
  { name: "หยุดหา", weight: 40, sim: { seed: [{ file: "main" }] }, run: stopIt },
  { name: "คะแนนสูงเกิน", weight: 30, sim: { seed: [{ file: "main" }] }, run: tooHigh },
  { name: "ใช้ crf ที่ได้", weight: 25, sim: { seed: TWO }, run: useIt },
];
