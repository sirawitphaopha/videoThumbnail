// ตัวแทนเครื่องยนต์ของโปรแกรม ไว้พิสูจน์ว่า check-lab-live.mjs เขียวกับของถูกและแดงกับของผิด โดยไม่ต้องเปิดโปรแกรม (แผน encode ชั้น 4.2)
// เข้ารหัสกับวัดจริงด้วย ffmpeg ที่แนบ · 🔴 SSIMULACRA2 ไม่มีใน ffmpeg ใช้ SSIM คูณร้อยแทน · ผ่านกับตัวแทนแปลว่าตัวตรวจถูก ไม่ได้แปลว่า Rust ถูก
// wrong ทำผิดทีละอย่าง ชื่ออยู่ live-red.mjs
import { existsSync, mkdirSync, rmSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import { scorer } from "./live-engine-score.mjs";
import { cut, filmer, video } from "./live-engine-film.mjs";
import { FPS, ffmpeg, lengthOf } from "./live-media.mjs";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
  problem = (kind, title, ...detail) => Object.assign(new Error([kind, title, ...detail].join(" ")), { kind });

export function engine({ OUT, TEMP, wrong = "" }) {
  const alive = new Set(),
    heard = [],
    running = new Map(),
    items = [],
    shelf = new Map(),
    ROOMS = join(TEMP, "ห้องลอง"),
    score = scorer({ TEMP, wrong }),
    { scenesOf, wholeOf } = filmer(wrong);
  let busy = false;

  async function level(run, value) {
    const { ask, dir } = run,
      { path, scenes, scores, job } = ask,
      spec = structuredClone(ask.spec),
      crop = job?.crop ?? null,
      n = ask.vary.values.indexOf(value),
      cell = { value, state: "work", bytes: 0, whole: null, seconds: 0, fps: 0, scores: [], shots: [], why: "" },
      tell = (change) => {
        Object.assign(cell, change);
        run.cells[n] = structuredClone(cell);
        if (wrong !== "batch") heard.push({ id: ask.id, at: Date.now(), cell: structuredClone(cell) });
      };
    tell({});
    if (ask.vary.field === "params.preset") spec.video.params.preset = value;
    else spec.video.rate.crf = Number(value);
    try {
      if (spec.video.rate.crf > 51) throw new Error("crf ใส่ได้ 0 ถึง 51");
      const from = Date.now();
      for (const [i, s] of scenes.entries()) {
        const out = join(dir, `${n}-${i}.mkv`),
          file = join(dir, `${n}-${i}.png`),
          pts = Math.floor(((s.to - s.from) * FPS) / 2) / FPS;
        await ffmpeg(
          [
            ["-y", "-ss", s.from, "-t", s.to - s.from, "-i", path, "-map", "0:V:0"],
            cut(crop),
            ...video(spec.video),
            out,
          ],
          run.keep,
        );
        const shown = wrong === "frame" ? pts + 1 / FPS : pts;
        await ffmpeg([["-y", "-ss", Math.max(0, shown - 0.001), "-i", out, "-frames:v", 1, file]], run.keep);
        const { width, height } = score.sizeOf(out);
        cell.bytes += statSync(out).size;
        cell.shots.push({
          path: out,
          file,
          frame: Math.round(pts * FPS),
          pts,
          type: "",
          width,
          height,
          shown: { width, height },
          notes: [],
        });
      }
      const frames = scenes.reduce((sum, s) => sum + (s.to - s.from) * FPS, 0),
        fps = frames / ((Date.now() - from) / 1000);
      tell({ whole: await wholeOf(path, spec, crop, dir, run.keep), fps, seconds: (lengthOf(path) * FPS) / fps });
      for (const kind of scores) {
        const spots = [];
        for (const [i, s] of scenes.entries())
          spots.push(
            ...(await score.spots(kind, {
              a: path,
              b: cell.shots[i].path,
              from: s.from,
              seconds: s.to - s.from,
              crop,
              shift: s.from,
              keep: run.keep,
            })),
          );
        cell.scores.push(score.summed(kind, spots));
      }
      tell({ state: "done" });
    } catch (e) {
      tell(
        run.stop
          ? { state: "stop", why: "" }
          : { state: "fail", why: wrong === "quiet" ? "" : e.message, whole: null, shots: [], scores: [] },
      );
      if (wrong === "abort" && !run.stop) run.stop = true;
    }
  }

  function wipe(id) {
    if (wrong !== "keep") rmSync(join(ROOMS, id), { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  }
  const commands = {
    lab_scenes: ({ path }) => scenesOf(path),
    lab_run: async (ask) => {
      const { values } = ask.vary;
      if (!values.length || values.length > 5) throw problem("other", "ลองได้ครั้งละ 1 ถึง 5 ค่า");
      if (new Set(values).size < values.length) throw problem("other", "มีค่าที่ซ้ำกัน");
      const dir = join(ROOMS, ask.id),
        run = {
          ask,
          dir,
          stop: false,
          cells: values.map((value) => ({ value, state: "wait" })),
          keep: { alive: new Set() },
        };
      mkdirSync(dir, { recursive: true });
      running.set(ask.id, run);
      for (const value of values) if (!run.stop) await level(run, value);
      running.delete(ask.id);
      if (wrong === "batch") for (const cell of run.cells) heard.push({ id: ask.id, at: Date.now(), cell });
      if (run.stop && wrong !== "abort") throw problem("cancelled", "หยุดแล้ว");
      return run.cells;
    },
    lab_stop: ({ id, clear }) => {
      const run = running.get(id);
      if (run) {
        run.stop = true;
        if (wrong !== "leftover") for (const p of run.keep.alive) p.kill();
        else setTimeout(() => run.keep.alive.forEach((p) => p.kill()), 25_000);
      }
      if (clear) wipe(id);
    },
    cmp_score: async ({ a, b, kind, offset = 0 }) => {
      const shift = wrong === "shift" ? 0 : offset,
        seconds = Math.min(lengthOf(a) - shift, lengthOf(b)),
        spots = await score.spots(kind, { a, b, from: shift, seconds, shift, keep: { alive } }),
        got = score.summed(kind, spots),
        made = items.find((i) => i.result?.path === b && i.job.src === a);
      if (made && wrong !== "unsaved") shelf.set(made.id, { kind, value: got.mean });
      return { ...got, points: score.points(spots) };
    },
    venc_queue: () => ({ items, running: busy }),
    venc_queue_add: ({ files, spec }) =>
      files.map(({ path }) => {
        const id = `งาน${items.length}`;
        items.push({ id, state: "wait", source: {}, job: { src: path, spec: structuredClone(spec) } });
        return id;
      }),
    venc_queue_start: ({ ids }) => {
      busy = true;
      void (async () => {
        for (const item of items.filter((i) => ids.includes(i.id))) {
          const path = join(OUT, basename(item.job.src));
          await ffmpeg([["-y", "-i", item.job.src, "-map", "0:V:0"], ...video(item.job.spec.video), path], { alive })
            .then(() => Object.assign(item, { state: "done", result: { path, size: statSync(path).size } }))
            .catch((e) => Object.assign(item, { state: "fail", problem: { title: e.message, detail: [] } }));
        }
        busy = false;
      })();
    },
    venc_shelf: () => ({
      items: items.filter((i) => i.result).map((i) => ({ id: i.id, src: i.job.src, path: i.result.path })),
      broken: null,
    }),
    venc_shelf_more: ({ id }) => ({ score: shelf.get(id) ?? null }),
  };
  return {
    invoke: async (cmd, args = {}) => {
      if (!commands[cmd]) throw new Error(`ตัวแทนไม่มีคำสั่ง ${cmd}`);
      return structuredClone(await commands[cmd](args));
    },
    heard: async () => structuredClone(heard),
    /** เครื่องที่คอมไพล์อยู่ช้าได้สิบเท่า เกินสิบห้านาทีจึงนับว่าค้าง */
    finish: async (over = async () => !busy) => {
      for (const end = Date.now() + 900_000; Date.now() < end; await sleep(60)) if (await over()) return true;
      return false;
    },
    close: () => {
      for (const p of [...alive, ...[...running.values()].flatMap((r) => [...r.keep.alive])]) p.kill();
      if (existsSync(ROOMS)) rmSync(ROOMS, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
    },
  };
}
