// ฉากเลือกวิธีตั้งคะแนน ใส่เลข ความหมายข้างเลข ตัวเข้ารหัสที่ใช้วิธีนี้ไม่ได้ และตั้งพร้อมกันหลายเรื่อง (แผน encode ชั้น 4.3)
import { AIM, FIRST, KIND, wordOf } from "./names.mjs";

const MAIN = [{ file: "main" }, { file: "hdr10" }];
const without = ({ mode: _mode, score: _score, ...rest }) => rest;

async function choose(t) {
  await t.pickItem(0);
  const [was, other] = await t.items(),
    { rate } = was.job.spec.video;
  await t.part("เปลี่ยนเป็นตั้งคะแนน", async () => {
    const before = [await t.button(AIM.by("crf")), await t.button(AIM.by("score"))];
    t.check(
      "มีสองวิธีให้เลือก วิธีที่ใช้อยู่กดอยู่ปุ่มเดียว",
      before.every((b) => b.มีปุ่ม && b.กดได้) && before[0].กดอยู่ && !before[1].กดอยู่,
      before,
    );
    t.same("ยังไม่เลือก ไม่มีช่องคะแนน", await t.count(AIM.box), 0);
    const at = await t.mark();
    await t.by("score");
    const { args } = await t.sent("venc_queue_set", at),
      now = await t.rate();
    t.same("แก้เฉพาะเรื่องที่เลือก", args.ids, [was.id]);
    t.same("ตั้งต้นเป็น SSIMULACRA2 85", now.score, { kind: "ssimulacra2", value: 85 });
    t.same("ค่าอื่นของการคุมคุณภาพเท่าเดิม", without(now), without(rate));
    t.same("เรื่องอื่นในคิวไม่ถูกแตะ", (await t.items())[1].job, other.job);
    t.check("ช่องคะแนนขึ้นเลข 85", await t.until((css) => document.querySelector(css)?.value === "85", AIM.value));
    t.same("แถบ crf หายไป ไม่ให้ตั้งสองทางพร้อมกัน", await t.count(AIM.crf), 0);
    t.same("ยังไม่ได้กด ไม่หาเอง", (await t.finds()).length, 0);
  });
  await t.part("ความหมายเปลี่ยนตามเลข", async () => {
    for (const kind of Object.keys(KIND)) {
      if (kind !== "ssimulacra2") await t.press(AIM.kind(kind));
      t.check(`สลับเป็น ${KIND[kind]} แล้วเลขเป็น ${FIRST[kind]}`, await t.aimed(FIRST[kind]), await t.rate());
      t.same(`ส่งแบบวัด ${KIND[kind]}`, (await t.rate()).score.kind, kind);
      const edges = { ssimulacra2: [100, 90, 89.5, 85, 84.5, 70, 69.5, 30], vmaf: [100, 95, 94.5, 90, 80, 79.5] }[kind];
      for (const value of edges) {
        await t.type(value);
        const set = await t.aimed(value),
          want = wordOf(kind, value);
        // คำว่า ดี อยู่ใน ดีมาก ด้วย จึงเทียบทั้งคำ
        const right = await t.reads(AIM.word, new RegExp(`(^|\\s)${want}(\\s|$)`));
        t.check(`${KIND[kind]} ${value} แปลว่า ${want}`, set && right, {
          ในคิว: (await t.rate()).score,
          บนจอ: await t.shown(AIM.word),
        });
      }
    }
  });
  await t.part("เลขเกินช่วง", async () => {
    await t.press(AIM.kind("ssimulacra2"));
    await t.aimed(85);
    for (const [typed, want] of [
      [140, 100],
      [3, 30],
      [84.7, 84.5],
    ]) {
      await t.type(typed);
      t.check(`ใส่ ${typed} ได้ ${want}`, await t.aimed(want), await t.rate());
    }
  });
  await t.part("กลับไปใช้ crf", async () => {
    await t.by("crf");
    t.same("เลข crf เดิมยังอยู่", without(await t.rate()), without(rate));
    t.same("ช่องคะแนนหายไป", await t.count(AIM.box), 0);
    const line = (job) => t.enc((job) => window.__enc.commands.venc_command({ job }), job);
    t.same("คำสั่งเท่าเดิมทุกตัวอักษร", await line((await t.items())[0].job), await line(was.job));
  });
}

const FIXED = ["production-prores-422", "preservation-ffv1", "preservation-h265-lossless"];
async function cannotAim(t) {
  /** หัวข้อคุณภาพเปลี่ยนตามเรื่องที่เลือก รอให้ถึงเรื่องนี้ก่อน */
  const at = async (n) => {
    await t.pickItem(n);
    const rate = await t.rate(n);
    await t.until((mode) => document.querySelector("[data-enc-quality]")?.dataset.mode === mode, rate.mode, 3000);
    return rate;
  };
  for (const [n, name] of ["ProRes", "FFV1"].entries())
    await t.part(name, async () => {
      const was = await at(n),
        button = await t.button(AIM.by("score"));
      t.check(`${name} ยังเห็นปุ่มตั้งคะแนน`, button.มีปุ่ม, button);
      t.check(
        `${name} กดไม่ได้และบอกเหตุผล`,
        !button.กดได้ && /crf|คุณภาพ/.test(button.บอก) && /[ก-๙]/.test(button.บอก),
        button,
      );
      await t.page.locator(AIM.by("score")).first().click({ force: true });
      await t.page.waitForTimeout(150);
      t.same(`${name} กดแล้วค่าไม่เปลี่ยน`, await t.rate(n), was);
      await t.shot(`ตั้งคะแนนไม่ได้-${name}`);
    });
  await t.part("x265 แบบ lossless", async () => {
    await at(2);
    await t.by("score", 2);
    t.same("ตัวเข้ารหัสมี crf เปลี่ยนมาตั้งคะแนนได้", (await t.rate(2)).score, { kind: "ssimulacra2", value: 85 });
  });
}

async function many(t) {
  await t.part("ตั้งพร้อมกันสองเรื่อง", async () => {
    await t.pickItem(0, 1);
    await t.by("score", 1);
    const modes = async () => (await t.items()).map((i) => i.job.spec.video.rate.mode);
    await t.until(() => window.__enc.queue.items[0].job.spec.video.rate.mode === "score", null, 2000);
    t.same("สองเรื่องที่เลือกเปลี่ยนวิธีพร้อมกัน", await modes(), ["score", "score", "crf"]);
    await t.type(90);
    await t.aimed(90, 1);
    const all = (await t.items()).map((i) => [i.job.spec.video.rate.mode, i.job.spec.video.rate.score?.value ?? null]);
    t.same("สองเรื่องที่เลือกได้คะแนนเดียวกัน เรื่องที่สามไม่ถูกแตะ", all, [
      ["score", 90],
      ["score", 90],
      ["crf", null],
    ]);
    const button = await t.button(AIM.go);
    t.check("ลองหาได้ทีละเรื่อง ปุ่มกดไม่ได้และบอกเหตุผล", button.มีปุ่ม && !button.กดได้ && /เรื่อง/.test(button.บอก), button);
    await t.page.locator(AIM.go).first().click({ force: true });
    await t.page.waitForTimeout(150);
    t.same("กดแล้วไม่ได้สั่ง Rust", (await t.finds()).length, 0);
  });
}

async function nothing(t) {
  await t.part("ยังไม่มีเรื่องในคิว", async () => {
    await t.press(AIM.by("score"));
    t.check("ตั้งคะแนนไว้ก่อนเพิ่มไฟล์ได้", await t.until((css) => !!document.querySelector(css), AIM.box, 4000));
    const button = await t.button(AIM.go);
    t.check("ลองหากดไม่ได้และบอกให้เพิ่มไฟล์", button.มีปุ่ม && !button.กดได้ && /ไฟล์|เรื่อง/.test(button.บอก), button);
  });
}

export const setScenes = [
  { name: "เลือกวิธีตั้งคะแนน", weight: 60, sim: { seed: MAIN }, run: choose },
  {
    name: "ตัวที่ตั้งคะแนนไม่ได้",
    weight: 15,
    sim: { seed: FIXED.map((preset) => ({ file: "main", preset })) },
    run: cannotAim,
  },
  { name: "ตั้งหลายเรื่อง", weight: 20, sim: { seed: [...MAIN, { file: "vertical" }] }, run: many },
  { name: "ยังไม่มีเรื่อง", weight: 8, sim: { seed: [] }, run: nothing },
];
