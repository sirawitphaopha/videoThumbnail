// หา crf จากคะแนนของเครื่องยนต์ตัวแทน เข้ารหัสทุกฉากแล้ววัดจริงทีละรอบ (live-engine.mjs) · ไล่หาด้วยตัวเดียวกับ Rust จำลอง (check-encode/sim-aim.mjs)
import { join } from "node:path";
import { simAimSearch } from "../check-encode/sim-aim.mjs";
import { filmer, video } from "../check-lab/live-engine-film.mjs";
import { scorer } from "../check-lab/live-engine-score.mjs";
import { ffmpeg, lengthOf } from "../check-lab/live-media.mjs";

export const NAME = { ssimulacra2: "SSIMULACRA2", vmaf: "VMAF" },
  problem = (kind, title, ...detail) =>
    Object.assign(new Error([kind, title, ...detail].join(" ")), { kind, title, detail }),
  withCrf = (spec, crf) => ({ ...spec, video: { ...spec.video, rate: { ...spec.video.rate, mode: "crf", crf } } });

/** running งานที่ทำอยู่ { stop, keep } ตามเลขงาน · tell ส่งเหตุการณ์ · ROOM ที่เก็บไฟล์ลอง */
export function finder({ TEMP, ROOM, wrong, running, tell, codecOf }) {
  const S = {},
    score = scorer({ TEMP, wrong: "" }),
    { wholeOf } = filmer(wrong);
  simAimSearch(S);

  /** ลอง crf หนึ่งค่ากับทุกฉาก */
  async function tryCrf({ job, scenes, crf, keep }) {
    const spots = [],
      { kind } = job.spec.video.rate.score;
    for (const [i, s] of scenes.entries()) {
      const out = join(ROOM, `${process.pid}-${i}.mkv`);
      await ffmpeg(
        [
          ["-y", "-ss", s.from, "-t", s.to - s.from, "-i", job.src, "-map", "0:V:0"],
          ...video(withCrf(job.spec, crf).video),
          out,
        ],
        keep,
      );
      const part = { a: job.src, b: out, from: s.from, seconds: s.to - s.from, shift: s.from, keep };
      spots.push(...(await score.spots(kind, part)));
    }
    const { mean, low1 } = score.summed(kind, spots);
    return { got: mean, mean, low1 };
  }
  async function find({ id, job, share = 100 }) {
    const keep = { alive: new Set() },
      run = { stop: false, keep },
      long = lengthOf(job.src),
      { kind, value: target } = job.spec.video.rate.score,
      codec = codecOf(job),
      { scenes, notes } = S.aimScenes(...(job.cut && wrong !== "scene" ? job.cut : [0, long])),
      rounds = [];
    running.set(id, run);
    try {
      const got = await S.searchCrf({
        range: codec.crf,
        target,
        measure: async (crf, round) => {
          if (run.stop) return null;
          const phase = `กำลังหา crf รอบที่ ${round} ลอง crf ${crf}`;
          tell("venc-progress", {
            id,
            step: { phase, pct: ((round - 1) / 6) * share, eta: null, fps: null, bytes: 0 },
          });
          const seen = await tryCrf({ job, scenes, crf, keep }).catch((e) => {
            if (run.stop) return null;
            throw e;
          });
          if (!seen) return null;
          rounds.push({ round, crf, ...seen });
          if (wrong !== "batch") tell("crf-round", { id, rounds });
          return seen;
        },
      });
      if (!got) throw problem("cancelled", "หยุดแล้ว", "ไฟล์ต้นฉบับไม่ถูกแตะ");
      if (wrong === "batch") for (const n of rounds.keys()) tell("crf-round", { id, rounds: rounds.slice(0, n + 1) });
      return await answerOf({ job, codec, kind, target, scenes, notes, keep, ...got });
    } finally {
      running.delete(id);
    }
  }
  async function answerOf({ job, codec, kind, target, scenes, notes, keep, rounds, chosen, best }) {
    const pick = (wrong === "low" && chosen && rounds.find((r) => r.got < target)) || best,
      crf = chosen ? pick.crf + (wrong === "guess" ? codec.crf.step : 0) : null,
      whole = chosen && (await wholeOf(job.src, withCrf(job.spec, crf), null, ROOM, keep)),
      text = `${codec.label} ทำ ${NAME[kind]} ของเรื่องนี้ได้สูงสุด ${best.got.toFixed(1)} ที่ crf ${best.crf} ต่ำกว่า ${target} ที่ตั้งไว้`;
    return {
      kind,
      target,
      crf,
      got: pick.got,
      mean: pick.mean,
      low1: pick.low1,
      rounds: wrong === "early" && !chosen ? rounds.slice(0, 1) : rounds,
      scenes,
      estimate: whole && { ...whole, fps: 30, seconds: lengthOf(job.src) },
      notes,
      why: chosen ? "" : text,
    };
  }

  return { find, score };
}
