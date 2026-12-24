// คำสั่งของหน้าตั้งค่าละเอียดใน Rust จำลอง venc_command_parts venc_command venc_parse venc_embedded venc_gpu และ venc_check ข้อใหม่ (BUGS ข้อ 1075 · ข้อตกลง 1.4)
// ข้อมูลช่องทั้งชุดราวเจ็ดแสนตัวอักษร จึงคิดฝั่ง node (adv-*.mjs) หน้าเว็บถามผ่าน window.__encAdv · simAdv รันในหน้าเว็บหลังส่วนอื่น ห้ามอ้างของข้างนอก
import { readFileSync } from "node:fs";
import { advProblems } from "./adv-check.mjs";
import { commandParts, lineOf } from "./adv-command.mjs";
import { TABLE } from "./adv-data.mjs";
import { parseText, readEmbedded } from "./adv-parse.mjs";

const REAL = JSON.parse(readFileSync("docs/research/encode/data/defaults.json", "utf8"));
/** ไฟล์เทสที่มีค่าฝังอยู่ ข้อความจากตัวเข้ารหัสจริง แก้เฉพาะเลขที่บอก */
export const EMBEDDED = {
  main: {
    encoder: "x264",
    version: "core 165 r3223",
    text: REAL.x264["slow/animation"].replace("crf=23.0", "crf=17.5").replace("aq=1:0.60", "aq=3:0.80"),
  },
  hdr10: {
    encoder: "x265",
    version: "4.1",
    text: REAL.x265.slow.replace("crf=28.0", "crf=16.0").replace(" sao ", " no-sao "),
  },
};

const HOST = {
  parts: (job, source, exe) => ({ runs: commandParts(job, source, exe) }),
  line: (job, source, exe) => commandParts(job, source, exe).map(lineOf).join("\n"),
  parse: (text, spec) => parseText(text, spec),
  embedded: (file, spec) => {
    if (EMBEDDED[file]) return readEmbedded(EMBEDDED[file], spec);
    throw "ไฟล์นี้ไม่มีค่าของตัวเข้ารหัสฝังไว้ มีเฉพาะไฟล์ที่ทำจาก x264 หรือ x265 และไม่ได้ถูกลบออก";
  },
  check: advProblems,
};
/** เปิดทางให้หน้าเว็บถามฝั่ง node เรียกก่อน page.goto ครั้งเดียวต่อหน้า */
export const advHost = (page) =>
  page.exposeFunction("__encAdv", (what, args) => {
    try {
      return { ok: HOST[what](...args) };
    } catch (e) {
      if (e instanceof Error) console.error(e);
      return { error: String(e) };
    }
  });

/** การ์ดจอของเครื่องบ้าน GTX 1650 กับการ์ดในตัว Ryzen 5 4600H · ไม่มี Intel */
export const GPUS = TABLE.codecs
  .filter((c) => c.hardware)
  .map(({ id, hardware }) => {
    const card = { NVIDIA: "NVIDIA GeForce GTX 1650", AMD: "AMD Radeon(TM) Graphics" }[hardware] ?? hardware,
      why =
        hardware === "Intel"
          ? "ไม่เจอการ์ดจอ Intel ที่ใช้เข้ารหัสได้ในเครื่องนี้"
          : id.startsWith("av1")
            ? `การ์ดจอ ${hardware} ในเครื่องนี้เข้ารหัส AV1 ไม่ได้ ใช้ตัวซีพียูแทน`
            : "";
    return { id, ok: !why, card, why };
  });

export function simAdv(S) {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const ask = async (what, ...args) => {
    const { ok, error } = await window.__encAdv(what, args);
    if (error) throw error;
    return ok;
  };
  const baseSpec = () => S.fullSpec(S.presets.find((p) => p.id === S.seedPreset).spec);

  /** ตัวเข้ารหัสต้นฉบับที่งานเลือก null คือตัวที่แนบ (sim-exe.mjs) */
  const exeOf = (job) => S.exeOf?.(job) ?? null;
  const keyOf = (job) => JSON.stringify([job, exeOf(job)]);
  /** ผลไล่ค่าละเอียดของแต่ละงาน ตัวไล่ค่าเดิมตอบทันที จึงถามฝั่ง node เก็บไว้ก่อนทุกครั้งที่จะใช้ */
  const known = new Map();
  const learn = async (job) => {
    const key = keyOf(job);
    if (known.has(key)) return;
    const src = S.readSource(job.src);
    known.set(key, await ask("check", job, src, S.outSize(job.spec, src, job.crop), exeOf(job)));
  };
  const plain = S.problems;
  S.problems = (job, src) =>
    [...plain(job, src), ...(known.get(keyOf(job)) ?? [])].sort((a, b) => Number(b.block) - Number(a.block));

  let cards = null;
  const { venc_check: check, venc_queue_start: start } = S.commands;
  const own = {
    venc_command_parts: async ({ job }) => {
      await wait(S.partsWaits.shift() ?? S.partsMs);
      return ask("parts", job, S.readSource(job.src), exeOf(job));
    },
    venc_command: ({ job }) => ask("line", job, S.readSource(job.src), exeOf(job)),
    venc_parse: ({ text, spec }) => ask("parse", text, S.fullSpec(spec)),
    venc_embedded: async ({ path }) => {
      await wait(S.readMs);
      return ask("embedded", Object.keys(S.files).find((k) => S.files[k].path === path) ?? "", baseSpec());
    },
    venc_gpu: async ({ again }) => {
      if (!cards || again) {
        S.gpuTries++;
        await wait(S.gpuMs);
        cards = structuredClone(S.gpus);
      }
      return cards;
    },
    venc_check: async (a) => {
      await learn(a.job);
      return check(a);
    },
    venc_queue_start: async (a) => {
      await Promise.all(S.queue.items.filter((i) => i.source && i.state === "wait").map((i) => learn(i.job)));
      return start(a);
    },
  };
  for (const [name, run] of Object.entries(own))
    S.commands[name] = async (a = {}) => {
      if (S.fails[name]) throw S.fails[name];
      return run(a);
    };
}
