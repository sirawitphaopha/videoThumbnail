// ตัวแทนเครื่องยนต์ของโปรแกรม ไว้พิสูจน์ว่า check-encode-score-live.mjs เขียวกับของถูกและแดงกับของผิด โดยไม่ต้องเปิดโปรแกรม (แผน encode ชั้น 4.3)
// เข้ารหัสกับวัดจริงด้วย ffmpeg ที่แนบ ไล่หาด้วยตัวเดียวกับ Rust จำลอง (check-encode/sim-aim.mjs) · 🔴 SSIMULACRA2 ไม่มีใน ffmpeg ใช้ SSIM คูณร้อยแทน
// ผ่านกับตัวแทนแปลว่าตัวตรวจถูก ไม่ได้แปลว่า Rust ถูก · wrong ทำผิดทีละอย่าง ชื่ออยู่ live-red.mjs
import { existsSync, mkdirSync, rmSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import { encodeTable } from "../check-encode/table.mjs";
import { video } from "../check-lab/live-engine-film.mjs";
import { ffmpeg, lengthOf } from "../check-lab/live-media.mjs";
import { NAME, finder, problem, withCrf } from "./live-engine-find.mjs";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function engine({ OUT, TEMP, wrong = "" }) {
  const table = encodeTable(),
    heard = [],
    items = [],
    running = new Map(),
    alive = new Set(),
    ROOM = join(TEMP, "หา");
  let busy = false;
  mkdirSync(ROOM, { recursive: true });
  const tell = (event, payload) => heard.push(structuredClone({ event, at: Date.now(), ...payload })),
    codecOf = (job) => table.codecs.find((c) => c.id === job.spec.video.encoder),
    isAim = (job) => job.spec.video.rate.mode === "score",
    { find, score } = finder({ TEMP, ROOM, wrong, running, tell, codecOf });

  /** ค่าที่ใช้ด้วยกันไม่ได้ */
  function refuse(job) {
    const { rate } = job.spec.video;
    if (!codecOf(job).rates.includes("crf")) return `${codecOf(job).label} คุมคุณภาพแบบนี้ไม่ได้`;
    if (!(rate.score.value >= 30 && rate.score.value <= 100)) return `คะแนน ${NAME[rate.score.kind]} ตั้งได้ 30 ถึง 100`;
    return null;
  }
  async function encode(item) {
    const { job } = item,
      path = join(OUT, basename(job.src));
    let crf = job.spec.video.rate.crf;
    if (isAim(job)) {
      if (!item.found || wrong === "again") item.found = await find({ id: item.id, job, share: 15 });
      if (item.found.crf === null && wrong !== "silent")
        throw problem("score", "ทำคะแนนที่ตั้งไว้ไม่ได้", item.found.why, "ไฟล์ต้นฉบับไม่ถูกแตะ");
      if (wrong !== "applied") crf = item.found.crf ?? 0;
    }
    await ffmpeg([["-y", "-i", job.src, "-map", "0:V:0"], ...video(withCrf(job.spec, crf).video), path], { alive });
    const { kind, target, got, mean, low1 } = item.found ?? {};
    return {
      path,
      size: statSync(path).size,
      found: isAim(job) ? { kind, target, crf: item.found.crf ?? 0, got, mean, low1 } : null,
    };
  }

  const commands = {
    venc_codecs: () => table,
    venc_find_crf: async ({ id, job }) => {
      const why = refuse(job);
      if (why) throw problem("settings", "ค่าที่ตั้งใช้ด้วยกันไม่ได้", why);
      if (running.has(id)) throw problem("other", "งานนี้กำลังทำอยู่");
      const found = await find({ id, job }),
        item = items.find((i) => i.id === id);
      if (item) item.found = found;
      return found;
    },
    venc_stop: ({ id }) => {
      const run = running.get(id);
      if (!run) return;
      run.stop = true;
      const kill = () => run.keep.alive.forEach((p) => p.kill());
      if (wrong === "leftover") setTimeout(kill, 12_000);
      else kill();
    },
    venc_command: ({ job }) => {
      const { rate, encoder } = job.spec.video,
        more = wrong === "command" && rate.score ? ` -score ${rate.score.value}` : "";
      return `ffmpeg -i "${job.src}" -c:v ${encoder} -crf ${rate.crf} ${more}-an out.mkv`;
    },
    venc_queue: () => ({ items, running: busy }),
    venc_queue_add: ({ files, spec }) =>
      files.map(({ path }) => {
        const id = `งาน${items.length}`,
          job = {
            src: path,
            outDir: "",
            name: "",
            spec: structuredClone(spec),
            tracks: [],
            cut: null,
            crop: null,
            burn: null,
            zones: [],
          };
        items.push({ id, state: "wait", source: {}, bad: null, found: null, problem: null, result: null, job });
        return id;
      }),
    venc_queue_start: ({ ids }) => {
      busy = true;
      void (async () => {
        for (const item of items.filter((i) => ids.includes(i.id)))
          await encode(item)
            .then((result) => Object.assign(item, { state: "done", result }))
            .catch(({ kind = "tool", title, detail = [], message }) =>
              Object.assign(item, { state: "fail", problem: { kind, title: title ?? message, detail } }),
            );
        busy = false;
      })();
    },
    cmp_score: async ({ a, b, kind }) =>
      score.summed(kind, await score.spots(kind, { a, b, from: 0, seconds: lengthOf(b), shift: 0, keep: { alive } })),
    venc_shelf: () => ({
      items: items.filter((i) => i.result).map((i) => ({ id: i.id, src: i.job.src, path: i.result.path })),
      broken: null,
    }),
    venc_shelf_more: ({ id }) => {
      const { job, result } = items.find((i) => i.id === id),
        spec = structuredClone(job.spec),
        { found } = result;
      if (found) spec.video.rate.crf = found.crf;
      return {
        spec,
        found: wrong === "unsaved" ? null : found,
        score: wrong === "mix" && found ? { kind: found.kind, value: found.got } : null,
      };
    },
  };
  return {
    invoke: async (cmd, args = {}) => {
      if (!commands[cmd]) throw new Error(`ตัวแทนไม่มีคำสั่ง ${cmd}`);
      return structuredClone(await commands[cmd](structuredClone(args)));
    },
    heard: async () => structuredClone(heard),
    /** เครื่องที่คอมไพล์อยู่ช้าได้สิบเท่า เกินสิบห้านาทีจึงนับว่าค้าง */
    finish: async (over = async () => !busy) => {
      for (const end = Date.now() + 900_000; Date.now() < end; await sleep(60)) if (await over()) return true;
      return false;
    },
    close: () => {
      for (const p of [...alive, ...[...running.values()].flatMap((r) => [...r.keep.alive])]) p.kill();
      if (existsSync(ROOM)) rmSync(ROOM, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
    },
  };
}
