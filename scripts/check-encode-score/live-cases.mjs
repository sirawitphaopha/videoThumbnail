// ตั้งคะแนนให้หา crf ผ่านคำสั่งของโปรแกรม หาเอง ในคิว วัดทั้งไฟล์ ทำไม่ได้ ช่วงที่ตัด และหยุด (แผน encode ชั้น 4.3 · ข้อตกลง 4.3 หัวข้อ 1)
// 🔴 คำตอบที่ถูกมาจากไฟล์ที่ได้กับ ffmpeg ที่แนบ (check-lab/live-media.mjs) ไม่เชื่อที่โปรแกรมบอก · รูปคำตอบอยู่ต้นไฟล์ 4.3-ตัวตรวจ.md
import { closeSync, existsSync, linkSync, openSync, readSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import { PRESET, lengthOf, low1Of, meanOf, pids, pidsOf, vmafOf } from "../check-lab/live-media.mjs";
import { answerWrong } from "./right.mjs";

/** ตั้ง 85 แล้ววัดทั้งไฟล์ได้ไม่ต่ำกว่า 84 (ข้อตกลง 4.3) · ฉากที่ลองเป็นตัวอย่างของทั้งเรื่อง คลาดได้หนึ่งคะแนน */
const LOOSE = 1,
  /** สูงกว่าที่ตั้งเกินเท่านี้คือไฟล์ใหญ่โดยไม่ได้อะไร */
  HIGH = 4,
  STOP_MS = 4000,
  MB = (n) => `${(n / 2 ** 20).toFixed(2)} MB`,
  same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/** เลขที่โปรแกรมเอาไปเทียบกับที่ตั้งเป็นค่าไหน ร้อยละหนึ่งที่แย่สุดหรือค่าเฉลี่ย วัดทั้งไฟล์ต้องเทียบด้วยค่าเดียวกัน */
const judgedBy = ({ got, low1 }) => (got === low1 ? ["low1", low1Of] : ["mean", meanOf]);

/** crf ที่ตัวเข้ารหัสฝังไว้ในไฟล์เอง อยู่ในเฟรมแรก · ไม่มีได้ null */
function embeddedCrf(file) {
  const head = Buffer.alloc(4 * 2 ** 20),
    f = openSync(file, "r");
  readSync(f, head, 0, head.length, 0);
  closeSync(f);
  const found = head.toString("latin1").match(/\bcrf=(\d+(?:\.\d+)?)/);
  return found ? Number(found[1]) : null;
}

/** กดหาเอง ผลทีละรอบ คำตอบตามสัญญา */
async function findOne(w) {
  const { check, film } = w,
    job = w.jobOf(film, { kind: "ssimulacra2", value: 85 }),
    { answer, rounds, steps } = await w.find(job),
    wrong = answerWrong(answer, { range: await w.range("x264"), target: 85, to: lengthOf(film) });
  check("คำตอบถูกตามสัญญา", !wrong.length, wrong);
  check(
    "ผลมาทีละรอบ รอบก่อนหน้ายังอยู่ครบ ก้อนสุดท้ายตรงกับคำตอบ",
    rounds.length === answer.rounds.length &&
      rounds.every((r, i) => same(r.rounds, answer.rounds.slice(0, i + 1))) &&
      (rounds.length < 2 || rounds.at(-1).at - rounds[0].at > 200),
    rounds.map((r) => [r.at, r.rounds.length]),
  );
  check(
    "ความคืบหน้าบอกรอบที่กำลังหา และไม่เดินถอยหลัง",
    answer.rounds.every((r) => steps.some((s) => s.step.phase.includes(`รอบที่ ${r.round}`))) &&
      steps.every((s, i) => s.step.pct >= 0 && s.step.pct <= 100 && (!i || s.step.pct >= steps[i - 1].step.pct)),
    steps.map((s) => [s.step.phase, s.step.pct]).slice(0, 12),
  );
  console.log(
    `  ${answer.rounds.map((r) => `crf ${r.crf} ได้ ${r.got}`).join(" · ")} · เฉลี่ย ${answer.mean} ร้อยละหนึ่ง ${answer.low1}`,
  );
}

/** สี่เรื่องในคิวเดียว หาไว้ก่อน หาในคิว ทำไม่ได้ และไม่ได้ตั้งคะแนน */
async function inQueue(w) {
  const { check } = w,
    { before, items, heard } = await w.queue(),
    [ready, fresh, , plain] = items,
    asked = (item) => heard.filter((h) => h.event === "crf-round" && h.id === item.id);
  check("หาไว้ก่อนแล้ว ผลอยู่กับเรื่องในคิว", same(before.item.found, before.answer), before.item.found?.crf);
  check("หาไว้แล้วไม่หาซ้ำตอนแปลง ใช้ crf นั้น", !asked(ready).length && ready.result?.found?.crf === before.answer.crf, {
    หาอีก: asked(ready).length,
    ใช้: ready.result?.found?.crf,
    ที่หาไว้: before.answer.crf,
  });
  const last = asked(fresh).at(-1)?.rounds ?? [];
  check("เรื่องที่ยังไม่ได้หา หาเป็นขั้นแรก แล้วแปลงต่อเอง", last.length > 0 && fresh.state === "done", [
    last.length,
    fresh.state,
    fresh.problem,
  ]);
  check(
    "crf ที่ใช้เป็นค่าที่ลองแล้วจริง และถึงคะแนนที่ตั้ง",
    last.some((r) => r.crf === fresh.result?.found?.crf) && fresh.result.found.got >= fresh.result.found.target,
    fresh.result?.found,
  );
  check(
    "ทำไม่ได้หนึ่งเรื่อง เรื่องอื่นเสร็จครบ",
    [ready, fresh, plain].every((i) => i.state === "done"),
    items.map((i) => i.state),
  );
  check("เรื่องที่ไม่ได้ตั้งคะแนน ไม่มีการหา ไม่มีผลติดมา", !asked(plain).length && !plain.result?.found, plain.result?.found);
  for (const item of [ready, fresh]) {
    const { crf } = item.result.found,
      real = embeddedCrf(item.result.path);
    check(`ไฟล์ที่ได้เข้ารหัสด้วย crf ${crf} จริง`, Math.abs(real - crf) < 0.051, { ในไฟล์: real, ที่บอก: crf });
  }
  const list = (await w.invoke("venc_shelf", { adult: false })).items;
  for (const item of [ready, fresh]) {
    const row = list.find((x) => x.path === item.result.path),
      more = row && (await w.invoke("venc_shelf_more", { id: row.id }));
    check("จดลงชั้นไฟล์ที่แปลง crf กับคะแนนตรงกับผลในคิว", !!more && same(more.found, item.result.found), more?.found);
    check(
      "ค่าที่จดยังเป็นวิธีตั้งคะแนน พร้อม crf ที่ใช้จริง",
      more?.spec.video.rate.mode === "score" && more.spec.video.rate.crf === item.result.found.crf,
      more?.spec.video.rate,
    );
    check("คะแนนจากฉากที่ลองไม่ไปอยู่ช่องคะแนนทั้งไฟล์", more?.score === null, more?.score);
  }
}

/** 🔴 ตั้ง 85 แล้ววัดทั้งไฟล์ได้ไม่ต่ำกว่า 84 · อีกเรื่องตั้ง VMAF แล้ววัดเองด้วย ffmpeg ไม่ผ่านโปรแกรม */
async function whole(w) {
  const { check, film, invoke, TEMP } = w,
    { items } = await w.queue(),
    [ready, fresh] = items,
    long = lengthOf(film);
  {
    const { found, path } = ready.result,
      [by] = judgedBy(found),
      seen = await w.patient(
        "วัดทั้งไฟล์",
        invoke("cmp_score", { a: film, b: path, kind: "ssimulacra2", id: `วัด-${process.pid}`, offset: 0 }),
      );
    check(`ตั้ง SSIMULACRA2 85 วัดทั้งไฟล์ได้ไม่ต่ำกว่า ${85 - LOOSE}`, seen[by] >= 85 - LOOSE, {
      เทียบด้วย: by,
      ทั้งไฟล์: [seen.mean, seen.low1],
      ฉากที่ลอง: [found.mean, found.low1],
    });
    check(`SSIMULACRA2 ไม่เลือกไฟล์ใหญ่เกินจำเป็น ทั้งไฟล์ไม่เกิน ${85 + HIGH}`, seen[by] <= 85 + HIGH, seen[by]);
    console.log(
      `  SSIMULACRA2 ฉากที่ลอง เฉลี่ย ${found.mean} ร้อยละหนึ่ง ${found.low1} · ทั้งไฟล์ เฉลี่ย ${seen.mean} ร้อยละหนึ่ง ${seen.low1}`,
    );
  }
  {
    const { found, path } = fresh.result,
      [by, of] = judgedBy(found),
      mine = of(await vmafOf(film, path, { seconds: long, temp: TEMP }));
    check(`ตั้ง VMAF ${found.target} วัดเองด้วย ffmpeg ได้ไม่ต่ำกว่า ${found.target - LOOSE}`, mine >= found.target - LOOSE, {
      เทียบด้วย: by,
      วัดเอง: mine,
      โปรแกรมบอก: found.got,
    });
    check(`VMAF ไม่เลือกไฟล์ใหญ่เกินจำเป็น ทั้งไฟล์ไม่เกิน ${found.target + HIGH}`, mine <= found.target + HIGH, mine);
    console.log(`  VMAF ฉากที่ลอง ${found.got} · ทั้งไฟล์วัดเอง ${mine.toFixed(2)} เทียบด้วย ${by}`);
  }
}

/** ขนาดที่บอกก่อนแปลงกับของจริง */
async function sizes(w) {
  const { items, before } = await w.queue(),
    [ready, fresh] = items;
  for (const [name, item, guess] of [
    ["หาไว้ก่อน", ready, before.answer.estimate],
    ["หาในคิว", fresh, fresh.found?.estimate],
  ]) {
    const real = existsSync(item.result.path) ? statSync(item.result.path).size : 0;
    w.check(`${name} ขนาดจริงอยู่ในช่วงที่คาด`, real >= guess?.low && real <= guess?.high, {
      จริง: MB(real),
      ช่วง: guess && [MB(guess.low), MB(guess.high)],
    });
    if (guess)
      console.log(
        `  ${name} จริง ${MB(real)} คาด ${MB(guess.bytes)} คลาด ${((guess.bytes / real - 1) * 100).toFixed(1)}%`,
      );
  }
}

/** ตั้ง 100 กับ x265 ที่ไม่ใช่ lossless ทำไม่ได้แน่ ต้องบอก ไม่ใช่เริ่มเงียบ ๆ */
async function cannot(w) {
  const { check, film } = w,
    { items } = await w.queue(),
    never = items[2],
    { found, problem } = never;
  check("เรื่องนั้นไม่สำเร็จ และไม่มีไฟล์ใหม่", never.state === "fail" && !never.result, [never.state, never.result?.path]);
  const wrong = found
    ? answerWrong(found, { range: await w.range("x265"), target: 100, to: lengthOf(film) })
    : ["ไม่มีผลการหา"];
  check("บอกว่าทำไม่ได้หลังลองค่าที่ชัดสุดแล้ว พร้อมคะแนนสูงสุดที่ได้", !wrong.length, wrong);
  const text = [problem?.title, ...(problem?.detail ?? [])].join(" ");
  check(
    "เหตุผลในคิวบอกคะแนนสูงสุดพร้อมชื่อแบบวัด",
    problem?.kind === "score" && /SSIMULACRA2/.test(text) && text.includes(found?.got.toFixed(1)),
    problem,
  );
}

/** ตัดช่วงไว้ ลองเฉพาะในช่วง · ช่วงที่สั้นกว่า 12 วินาทีลองทั้งช่วง */
async function insideCut(w) {
  const { check, film } = w,
    long = lengthOf(film),
    range = await w.range("x264");
  for (const cut of [
    [long * 0.35, long * 0.35 + 13],
    [2, 8],
  ]) {
    const { answer } = await w.find(w.jobOf(film, { kind: "vmaf", value: 90 }, { cut })),
      wrong = answerWrong(answer, { range, target: 90, from: cut[0], to: cut[1] });
    check(`ตัดเหลือ ${(cut[1] - cut[0]).toFixed(0)} วินาที ลองเฉพาะในช่วงนั้น`, !wrong.length, wrong);
  }
}

/** หยุดระหว่างเข้ารหัสที่ช้ามาก ffmpeg ต้องจบเพราะโดนหยุด ไม่ใช่เพราะฉากเสร็จพอดี */
async function stopped(w) {
  const { check, invoke, until, film } = w,
    job = w.jobOf(film, { kind: "ssimulacra2", value: 85 }),
    id = w.nextId();
  job.spec.video.params = { ...job.spec.video.params, preset: "placebo" };
  const work = invoke("venc_find_crf", { id, job }).then(
    () => null,
    (e) => e,
  );
  let ours = [];
  check("กำลังเข้ารหัสอยู่ตอนสั่งหยุด", await until(async () => (ours = pidsOf(basename(w.TEMP))).length > 0, 30_000, 50));
  const from = Date.now();
  await invoke("venc_stop", { id });
  const left = () => pids().filter((p) => ours.includes(p)),
    gone = await until(async () => !left().length, STOP_MS, 50);
  check("หยุดแล้ว ffmpeg จบทันที", gone, { ยังรันอยู่: left(), ผ่านไป: Date.now() - from });
  const end = await w.patient("หยุดการหา", work);
  check("หยุดแล้วบอกว่าหยุด ไม่ใช่พัง", /cancelled/.test(end?.message ?? ""), end?.message);
  const again = await w.find(w.jobOf(film, { kind: "vmaf", value: 80 }), id).catch((e) => e);
  check("เลขงานเดิมหาใหม่ได้หลังหยุด", again.answer?.crf > 0, again.message);
}

/** งานที่คุมด้วย crf ได้คำสั่งเดิม มีช่อง score ติดมาหรือไม่ก็เท่ากัน */
async function otherWays(w) {
  const { check, invoke, film } = w,
    job = w.jobOf(film, null),
    kept = structuredClone(job);
  kept.spec.video.rate.score = { kind: "ssimulacra2", value: 85 };
  const [a, b] = [await invoke("venc_command", { job }), await invoke("venc_command", { job: kept })];
  check("เคยตั้งคะแนนแล้วกลับมาใช้ crf ได้คำสั่งเดิมทุกตัวอักษร", a === b && / -crf 23 /.test(a), [a, b]);
  for (const [name, video] of [
    ["ProRes ตั้งคะแนนไม่ได้", { encoder: "prores", params: {} }],
    ["คะแนนเกิน 100", { rate: { ...job.spec.video.rate, mode: "score", score: { kind: "ssimulacra2", value: 140 } } }],
  ]) {
    const bad = w.jobOf(film, { kind: "ssimulacra2", value: 85 });
    Object.assign(bad.spec.video, video);
    if (video.encoder) bad.spec.container = "mov";
    const why = await w.refused(invoke("venc_find_crf", { id: w.nextId(), job: bad }));
    check(`${name} ไม่ยอมเริ่มและบอกเหตุผล`, /[ก-๙]/.test(why), why || "เริ่มได้");
  }
}

const GROUPS = {
  "หา crf": findOne,
  ในคิว: inQueue,
  วัดทั้งไฟล์: whole,
  ขนาดที่คาด: sizes,
  ทำไม่ได้: cannot,
  ช่วงที่ตัด: insideCut,
  หยุด: stopped,
  วิธีอื่น: otherWays,
};

/** ของที่ทุกกรณีใช้ร่วมกัน · คิวสี่เรื่องทำครั้งเดียวแล้วจำไว้ */
function tools(k) {
  const { invoke, film, TEMP } = k;
  let serial = 0,
    table = null,
    queued = null;
  const nextId = () => `หา-${process.pid}-${++serial}`;
  /** aim ว่างคือคุมด้วย crf 23 */
  const jobOf = (src, aim, more = {}) => {
    const spec = structuredClone(PRESET.spec);
    Object.assign(spec.video.rate, { crf: 23 }, aim ? { mode: "score", score: aim } : { mode: "crf" });
    return { src, outDir: "", name: "", spec, tracks: [], cut: null, crop: null, burn: null, zones: [], ...more };
  };
  const range = async (codec) => {
    table ??= await invoke("venc_codecs");
    return table.codecs.find((c) => c.id === codec).crf;
  };
  /** หาจนจบ คืนคำตอบกับเหตุการณ์ของงานนี้ */
  const find = async (job, id = nextId()) => {
    const was = (await k.heard()).length,
      answer = await k.patient("หา crf", invoke("venc_find_crf", { id, job })),
      mine = (await k.heard()).slice(was).filter((h) => h.id === id);
    return {
      answer,
      rounds: mine.filter((h) => h.event === "crf-round"),
      steps: mine.filter((h) => h.event === "venc-progress"),
    };
  };
  const refused = (work) =>
    work.then(
      () => "",
      (e) => e.message,
    );
  const item = async (id) => (await invoke("venc_queue")).items.find((i) => i.id === id);
  async function makeQueue() {
    const ids = [],
      never = jobOf(film, { kind: "ssimulacra2", value: 100 }).spec;
    Object.assign(never.video, { encoder: "x265", params: { preset: "ultrafast" } });
    for (const [name, spec] of [
      ["หาไว้ก่อน", jobOf(film, { kind: "ssimulacra2", value: 85 }).spec],
      ["หาในคิว", jobOf(film, { kind: "vmaf", value: 93 }).spec],
      ["ทำไม่ได้", never],
      ["ไม่ได้ตั้งคะแนน", jobOf(film, null).spec],
    ]) {
      // หนังเรื่องเดียวกันใส่คิวซ้ำไม่ได้ ทำชื่อใหม่ชี้ไปที่ไฟล์เดิม ไม่กินที่เพิ่ม
      const path = join(TEMP, `ตั้งคะแนน ${name}.mkv`);
      linkSync(film, path);
      ids.push(...(await invoke("venc_queue_add", { files: [{ path }], spec, preset: "", presetName: "ตัวตรวจ" })));
    }
    const all = () => Promise.all(ids.map(item));
    await k.until(async () => (await all()).every((i) => i.source || i.bad), 30_000);
    const { answer } = await find((await item(ids[0])).job, ids[0]),
      before = { answer, item: await item(ids[0]) },
      was = (await k.heard()).length;
    await invoke("venc_queue_start", { ids });
    if (!(await k.finish())) throw new Error("คิวค้างเกินสามนาทีโดยไม่คืบหน้า");
    return { before, items: await all(), heard: (await k.heard()).slice(was) };
  }
  return { ...k, nextId, jobOf, range, find, refused, queue: () => (queued ??= makeQueue()) };
}

/** k คือ { invoke, check, until, finish, patient, heard, film, TEMP } ของโปรแกรมจริงหรือของตัวแทน · only ชื่อกรณี */
export async function runCases(k, only) {
  const w = tools(k);
  for (const [name, run] of Object.entries(GROUPS).filter(([n]) => !only || n === only)) {
    console.log(`\n── ${name}`);
    await run(w).catch((e) => k.check(`${name} ทำจนจบ`, false, e.message.slice(0, 400)));
  }
  return w;
}
