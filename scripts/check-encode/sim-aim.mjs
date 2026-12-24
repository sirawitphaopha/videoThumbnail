// ตั้งคะแนนให้หา crf ของ Rust จำลอง venc_find_crf ขั้นแรกของเรื่องในคิว เหตุการณ์ crf-round (แผน encode ชั้น 4.3 · รูปคำตอบอยู่ต้นไฟล์ 4.3-ตัวตรวจ.md)
// ต่อบนหน้า encode จำลองด้วย aim: true ใน sim.mjs · ไม่ใส่แล้วไม่มีคำสั่งชั้นนี้ ตัวตรวจอื่นได้ชุดเดิม · ฟังก์ชันที่ขึ้นต้นด้วย simAim รันในหน้าเว็บ ห้ามอ้างของข้างนอก
// สั่งจากหน้าเว็บทาง window.__enc
//   finds ทุกครั้งที่หา [{ id, job, by: "ask" | "queue", state, rounds, answer }] · findMs ต่อหนึ่งรอบ · findHold = 2 ค้างที่รอบนี้จนกว่าจะเป็น null
//   scoreCap = { [ที่อยู่ไฟล์]: 82 } เรื่องนี้ทำได้สูงสุดเท่านี้ · findRefuse = { kind, title, detail } เริ่มไม่ได้ · shelfFound = { [เลขรายการ]: AimedCrf } ในรายละเอียดไฟล์ที่แปลง
import { simScore } from "../check-lab/sim-score.mjs";
import { simWorth, simWorthFilms } from "./sim-worth.mjs";

export const AIM_DEFAULTS = {
  aim: false,
  findMs: 60,
  findHold: null,
  findRefuse: null,
  scoreCap: {},
  shelfFound: {},
  /** หาเรื่องที่คุ้ม (sim-worth.mjs) · worthWaits หน่วงคำตอบทีละครั้ง · worthLibrary หนังของสองคลัง null คือชุดตั้งต้น */
  worthMs: 25,
  worthWaits: [],
  worthHold: false,
  worthFail: null,
  worthLibrary: null,
  addFail: null,
};
/** ห้องลองค่าเปิดอยู่มีตัววัดคะแนนให้แล้ว ใส่ซ้ำได้สองชุดที่ไม่รู้จักกัน */
export const aimParts = ({ aim, lab }) =>
  aim ? [...(lab ? [] : [simScore]), simAimSearch, simAim, simAimRun, simWorthFilms, simWorth] : [];

/** ไล่หา crf แบ่งครึ่งกับเดาจากเส้นตรงของสองจุดล่าสุด วิธีเดียวกับ ab-av1 · ตัวแทนเครื่องยนต์ของตัวตรวจจริงใช้ตัวเดียวกัน */
export function simAimSearch(S) {
  const MOST = 6,
    NEAR = 0.5;
  /** crf ทุกค่าที่ตัวเข้ารหัสรับ ลำดับ 0 คือชัดสุด · บางตัวเลขมากคือชัดกว่า และบางตัวไม่เริ่มที่ 0 */
  S.crfSteps = ({ min, max, step, higherIsBetter }) => ({
    last: Math.round((max - min) / step),
    at: (i) => Math.round((higherIsBetter ? max - i * step : min + i * step) * 1e4) / 1e4,
    of: (crf) => Math.round((higherIsBetter ? max - crf : crf - min) / step),
  });
  /** measure(crf, รอบ) คืน { got, mean, low1 } หรือ null เมื่อสั่งหยุด · คืน { rounds, chosen, best } */
  S.searchCrf = async ({ range, target, measure }) => {
    const steps = S.crfSteps(range),
      rounds = [],
      spots = [];
    let good = -1,
      bad = steps.last + 1,
      next = steps.of(range.default);
    const guess = () => {
      const [a, b] = spots.slice(-2),
        middle = Math.round((good + bad) / 2);
      if (!b || a.got === b.got) return middle;
      const line = Math.round(b.i + ((target + NEAR / 2 - b.got) * (a.i - b.i)) / (a.got - b.got));
      return line > good && line < bad ? line : middle;
    };
    while (rounds.length < MOST) {
      const crf = steps.at(next),
        seen = await measure(crf, rounds.length + 1);
      if (!seen) return null;
      rounds.push({ round: rounds.length + 1, crf, ...seen });
      spots.push({ i: next, got: seen.got });
      if (seen.got >= target) good = Math.max(good, next);
      else bad = Math.min(bad, next);
      const close = seen.got >= target && seen.got - target <= NEAR;
      if (close || bad - good <= 1) break;
      // จะตอบว่าทำไม่ได้ ต้องลองค่าที่ชัดสุดแล้วจริง เก็บรอบสุดท้ายไว้ให้
      next = good < 0 && rounds.length === MOST - 1 ? 0 : Math.min(steps.last, Math.max(0, guess()));
    }
    const chosen = rounds.find((r) => r.crf === steps.at(good)) ?? null;
    return { rounds, chosen, best: chosen ?? rounds.reduce((a, b) => (b.got > a.got ? b : a)) };
  };
  /** ฉากละสองวินาที หกถึงยี่สิบฉากตามความยาว · สั้นเกินไปลองทั้งช่วง */
  S.aimScenes = (from, to) => {
    const long = to - from;
    if (long < 12) return { scenes: [{ from, to }], notes: ["เรื่องสั้นกว่า 12 วินาที จึงลองทั้งเรื่อง"] };
    const count = Math.min(20, Math.max(6, Math.round(long / 360))),
      // ปัดแค่มิลลิวินาที ปัดเป็นวินาทีเต็มแล้วฉากแรกหลุดไปอยู่ก่อนช่วงที่ตัด
      ms = (at) => Math.round(at * 1000) / 1000,
      start = (i) => from + ((i + 0.5) * long) / count - 1;
    return {
      scenes: Array.from({ length: count }, (_, i) => ({ from: ms(start(i)), to: ms(start(i) + 2) })),
      notes: [],
    };
  };
}

/** งานที่ตั้งคะแนน ค่าที่ขัดกัน ขนาดที่คาด ผลของเรื่อง และการหาหนึ่งงาน (S.findCrf) */
export function simAim(S) {
  const wait = (ms) => new Promise((go) => setTimeout(go, ms)),
    NAME = { ssimulacra2: "SSIMULACRA2", vmaf: "VMAF" };
  S.finds = [];
  const isAim = (job) => job.spec.video.rate.mode === "score",
    codecOf = (job) => S.table.codecs.find((c) => c.id === job.spec.video.encoder);
  /** งานเดียวกันที่คุมด้วย crf ค่านี้ ส่วนอื่นของตัวจำลองไม่ต้องรู้จักวิธีตั้งคะแนน */
  const asCrf = (job, crf) => {
    if (!isAim(job)) return job;
    const next = structuredClone(job);
    Object.assign(next.spec.video.rate, { mode: "crf", crf: crf ?? job.spec.video.rate.crf });
    return next;
  };

  // ---------- ค่าที่ขัดกัน ขนาดที่คาด และคำสั่ง
  const { problems, guess, resultOf, shelfMoreOf } = S;
  const aimProblems = (job, src) => {
    if (!isAim(job)) return [];
    const { kind, value } = job.spec.video.rate.score ?? {},
      codec = codecOf(job),
      block = (field, text) => [{ field, block: true, text }];
    if (!codec?.rates.includes("crf")) return block("video.rate.mode", `${codec?.label} คุมคุณภาพแบบนี้ไม่ได้`);
    if (!NAME[kind]) return block("video.rate.score", "ตั้งคะแนนได้เฉพาะ SSIMULACRA2 กับ VMAF");
    if (!(value >= 30 && value <= 100)) return block("video.rate.score", `คะแนน ${NAME[kind]} ตั้งได้ 30 ถึง 100`);
    if (kind === "vmaf" && src.video.hdr) return block("video.rate.score", "VMAF ยังวัดหนัง HDR ไม่ได้ ใช้ SSIMULACRA2 แทน");
    return [];
  };
  S.problems = (job, src) => [...aimProblems(job, src), ...problems(asCrf(job), src)];
  S.guess = (job, src) => guess(asCrf(job), src);
  S.resultOf = (item) => {
    if (!isAim(item.job)) return resultOf(item);
    const { kind, target, crf, got, mean, low1 } = item.found;
    return { ...resultOf({ ...item, job: asCrf(item.job, crf) }), found: { kind, target, crf, got, mean, low1 } };
  };
  S.shelfMoreOf = (item) => {
    const more = shelfMoreOf(item),
      found = S.shelfFound[item.id] ?? null;
    if (!found) return { ...more, found };
    const spec = structuredClone(more.spec);
    Object.assign(spec.video.rate, {
      mode: "score",
      crf: found.crf,
      score: { kind: found.kind, value: found.target },
    });
    return { ...more, spec, found };
  };

  // ---------- หา crf
  /** แต่ละเรื่องเข้ารหัสยากไม่เท่ากัน ผลของเรื่องหนึ่งไปขึ้นที่อีกเรื่องจึงเห็นทันที */
  const hardOf = (path) => 0.82 + ([...path].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 101, 7) / 101) * 0.4;
  function meter(job, scenes, notes) {
    const { kind } = job.spec.video.rate.score,
      { fps } = S.readSource(job.src).video,
      steps = S.crfSteps(codecOf(job).crf),
      lost = 100 - (S.scoreCap[job.src] ?? 100),
      times = scenes.flatMap((s) =>
        Array.from({ length: Math.round((s.to - s.from) * fps) }, (_, i) => s.from + i / fps),
      );
    return (crf) => {
      const loss = (steps.of(crf) / steps.last) * 51 * hardOf(job.src),
        { mean, low1 } = S.scoreAt(kind, loss, times, notes),
        less = (v) => Math.round((v - lost) * 1000) / 1000;
      return { got: less(mean), mean: less(mean), low1: less(low1) };
    };
  }
  /** share คือร้อยละของแถบความคืบหน้าที่ขั้นนี้กิน · stopped บอกว่าสั่งหยุดแล้ว · หยุดคืน null */
  async function findCrf({ id, job, by, share, stopped }) {
    const src = S.readSource(job.src),
      { kind, value: target } = job.spec.video.rate.score,
      codec = codecOf(job),
      { scenes, notes } = S.aimScenes(...(job.cut ?? [0, src.duration])),
      measure = meter(job, scenes, notes),
      run = { id, job: structuredClone(job), by, state: "work", rounds: [], answer: null };
    S.finds.push(run);
    const got = await S.searchCrf({
      range: codec.crf,
      target,
      measure: async (crf, round) => {
        const phase = `กำลังหา crf รอบที่ ${round} ลอง crf ${crf}`,
          pct = ((round - 1) / 6) * share;
        window.__emit("venc-progress", { id, step: { phase, pct, eta: (7 - round) * 3, fps: 48.2, bytes: 0 } });
        for (const end = Date.now() + S.findMs; Date.now() < end || S.findHold === round; await wait(8))
          if (stopped()) return null;
        const seen = measure(crf);
        run.rounds.push({ round, crf, ...seen });
        window.__emit("crf-round", { id, rounds: structuredClone(run.rounds) });
        return seen;
      },
    });
    run.state = got ? "done" : "stop";
    if (!got) return null;
    const { chosen, best, rounds } = got,
      name = NAME[kind];
    run.answer = {
      kind,
      target,
      crf: chosen?.crf ?? null,
      got: best.got,
      mean: best.mean,
      low1: best.low1,
      rounds,
      scenes,
      estimate: chosen ? guess(asCrf(job, chosen.crf), src) : null,
      notes,
      why: chosen
        ? ""
        : `${codec.label} ทำ ${name} ของเรื่องนี้ได้สูงสุด ${best.got.toFixed(1)} ที่ crf ${best.crf} ต่ำกว่า ${target} ที่ตั้งไว้`,
    };
    return run.answer;
  }
  Object.assign(S, { isAim, asCrf, aimProblems, findCrf });
}

/** การหาในคิวกับคำสั่งของหน้าจอ */
export function simAimRun(S) {
  const { isAim, asCrf, aimProblems, findCrf } = S,
    /** ขั้นหา crf กินกี่ในร้อยของงานในคิว */
    SHARE = 15,
    itemOf = (id) => S.queue.items.find((i) => i.id === id),
    sameJob = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  /** ผลไปอยู่กับเรื่องในคิว ถ้าค่าของเรื่องยังเป็นชุดที่หา */
  const keep = (item, job, answer) => {
    if (!item || !sameJob(item.job, job)) return;
    Object.assign(item, { found: answer, estimate: answer.estimate ?? item.estimate });
    S.changed();
  };

  // ---------- ขั้นแรกของเรื่องในคิว (sim-queue.mjs เรียกก่อนเดินทุกจังหวะ)
  const early = new Map();
  async function inQueue(item) {
    const job = structuredClone(item.job),
      answer = await findCrf({ id: item.id, job, by: "queue", share: SHARE, stopped: () => item.state !== "work" });
    early.delete(item.id);
    if (!answer) return;
    if (answer.crf === null) {
      const untouched = `ไฟล์ต้นฉบับ ${S.nameOf(job.src)} ไม่ถูกแตะ`;
      early.set(item.id, { problem: S.fail("score", "ทำคะแนนที่ตั้งไว้ไม่ได้", [answer.why, untouched]) });
    } else S.pct.set(item.id, SHARE);
    keep(item, job, answer);
  }
  /** null เริ่มเข้ารหัสได้ · busy ยังหาไม่จบ · problem ล้มตั้งแต่ขั้นนี้ */
  S.firstStep = (item) => {
    if (!isAim(item.job) || item.bad || (item.found && item.found.crf !== null)) return null;
    const now = early.get(item.id);
    if (now?.problem) early.delete(item.id);
    if (now) return now;
    early.set(item.id, { busy: true });
    void inQueue(item);
    return { busy: true };
  };

  // ---------- คำสั่ง
  /** งานหาที่กำลังทำ หยุดได้ด้วยเลขงาน */
  const finding = new Map();
  const { venc_check, venc_command, venc_command_parts, venc_queue_add, venc_queue_set, venc_queue_start, venc_stop } =
    S.commands;
  const own = {
    venc_find_crf: async ({ id, job }) => {
      if (S.findRefuse) throw S.findRefuse;
      if (!id) throw S.fail("other", "หา crf ไม่ได้", ["ไม่มีเลขงาน"]);
      if (finding.has(id)) throw S.fail("other", "งานนี้กำลังทำอยู่");
      if (!isAim(job)) throw S.fail("settings", "ยังไม่ได้เลือกวิธีตั้งคะแนน");
      const blocks = S.problems(job, S.readSource(job.src)).filter((p) => p.block);
      if (blocks.length)
        throw S.fail(
          "settings",
          "ค่าที่ตั้งใช้ด้วยกันไม่ได้",
          blocks.map((p) => p.text),
        );
      finding.set(id, false);
      try {
        const answer = await findCrf({ id, job, by: "ask", share: 100, stopped: () => finding.get(id) });
        if (!answer) throw S.fail("cancelled", "หยุดแล้ว", ["ไฟล์ต้นฉบับไม่ถูกแตะ"]);
        keep(itemOf(id), job, answer);
        return answer;
      } finally {
        finding.delete(id);
      }
    },
    venc_stop: (a) => {
      if (finding.has(a.id)) finding.set(a.id, true);
      return venc_stop(a);
    },
    // ตัวไล่ค่าละเอียดฝั่ง node ไม่รู้จักวิธีนี้ ถามด้วยงานแบบ crf แล้วเติมข้อของชั้นนี้เอง
    venc_check: async ({ job }) => [
      ...aimProblems(job, S.readSource(job.src)),
      ...(await venc_check({ job: asCrf(job) })),
    ],
    venc_command: ({ job }) => venc_command({ job: asCrf(job) }),
    venc_command_parts: ({ job }) => venc_command_parts({ job: asCrf(job) }),
    venc_queue_start: async (a) => {
      for (const i of S.queue.items) if (isAim(i.job) && i.source) await venc_check({ job: asCrf(i.job) });
      return venc_queue_start(a);
    },
    venc_queue_set: async (a) => {
      await venc_queue_set(a);
      if (!["spec", "tracks", "crop", "burn", "zones"].some((k) => a[k] !== undefined)) return;
      for (const item of a.ids.map(itemOf)) if (item) item.found = null;
      S.changed();
    },
    venc_queue_add: async (a) => {
      if (S.addFail) throw S.addFail;
      return venc_queue_add(a);
    },
  };
  for (const [name, run] of Object.entries(own))
    S.commands[name] = async (a = {}) => {
      if (S.fails[name]) throw S.fails[name];
      return run(a);
    };
}
