// ตัวแทนเครื่องยนต์ของโปรแกรม ไว้พิสูจน์ว่า check-encode-exe-live.mjs เขียวกับของถูกและแดงกับของผิด โดยไม่ต้องเปิดโปรแกรม (แผน encode ชั้น 3.2)
// ทำงานจริงด้วย ffmpeg exe และ mkvmerge ตามกับดักในข้อตกลง 3.2 หัวข้อ 0 · 🔴 ผ่านกับตัวแทนแปลว่าตัวตรวจถูก ไม่ได้แปลว่า Rust ถูก
// wrong ทำผิดทีละอย่าง ชื่ออยู่ live-red.mjs
import { existsSync, mkdirSync, rmSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import { fieldsOf } from "../check-encode/adv-data.mjs";
import { encoders, killAll, problem } from "./live-pipe.mjs";
import { recognize } from "./live-probe.mjs";

const BUNDLED = {
  id: "",
  codec: "x265",
  path: "src-tauri\\tools\\ffmpeg.exe",
  name: "ffmpeg",
  version: "9.1",
  mod: false,
  adds: [],
  bytes: 0,
  modified: 0,
  tried: "",
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function engine({ OUT, wrong = "" }) {
  const exes = [],
    items = [],
    stopping = new Set(),
    { withExe, bundled } = encoders({ wrong, stopped: (id) => stopping.has(id) });
  let serial = 0,
    busy = false;

  const stateOf = (exe) => {
    if (!existsSync(exe.path)) return { state: "gone", why: `หาไฟล์ของ ${exe.name} ไม่เจอ` };
    const { size, mtimeMs } = statSync(exe.path);
    const moved = size !== exe.bytes || Math.abs(mtimeMs - exe.modified) > 5;
    return moved ? { state: "changed", why: `ไฟล์ของ ${exe.name} เปลี่ยนไป ต้องลองใหม่` } : { state: "ready", why: "" };
  };
  const exeOf = (job) => exes.find((e) => e.id === job.spec.video.exe);
  function check(job) {
    const exe = exeOf(job),
      { encoder, params } = job.spec.video,
      found = [];
    if (exe && stateOf(exe).why) found.push({ field: "video.exe", block: true, text: stateOf(exe).why });
    for (const name of Object.keys(params)) {
      const field = fieldsOf(encoder).get(name);
      if (exe ? !field && !exe.adds.includes(name) : field?.use !== "yes")
        found.push({ field: `params.${name}`, block: true, text: `${name} ใช้ไม่ได้กับตัวนี้` });
    }
    return found;
  }
  async function one(item) {
    let exe = exeOf(item.job);
    if (wrong === "silent" && exe && stateOf(exe).why) [exe, item.job.spec.video.exe] = [null, ""];
    const out = join(OUT, `${basename(item.job.src)}`),
      dir = join(OUT, `ชั่วคราว 日本-${item.id}`);
    mkdirSync(dir, { recursive: true });
    try {
      const made = exe ? await withExe(item, exe, out, dir) : await bundled(item, out, dir);
      if (made) Object.assign(item, { state: "done", result: { path: out, ...made } });
      else item.state = "stop";
    } catch (e) {
      Object.assign(item, { state: "fail", problem: { title: e.title ?? e.message, detail: e.detail ?? [] } });
    }
    for (let i = 0; i < 40 && existsSync(dir); i++) {
      try {
        rmSync(dir, { recursive: true, force: true });
      } catch {
        await sleep(300);
      }
    }
  }

  const commands = {
    venc_exe_list: () => [
      { exe: BUNDLED, state: "bundled", why: "" },
      ...exes.map((exe) => ({ exe, ...stateOf(exe) })),
    ],
    venc_exe_add: ({ path }) => {
      const { why, ...found } = recognize(path, wrong);
      if (why) return { exe: null, why };
      const exe = { id: `${found.codec}-${++serial}`, ...found };
      exes.push(exe);
      return { exe, why: "" };
    },
    venc_exe_remove: ({ id }) =>
      void exes.splice(
        exes.findIndex((e) => e.id === id),
        1,
      ),
    venc_queue: () => ({ items, running: busy }),
    venc_queue_add: ({ files, spec }) =>
      files.map(({ path }) => {
        const id = `งาน${items.length}`;
        items.push({ id, state: "wait", source: {}, job: { src: path, spec: structuredClone(spec) } });
        return id;
      }),
    venc_check: ({ job }) => check(job),
    venc_queue_stop: ({ id }) => void stopping.add(id),
    venc_queue_start: ({ ids }) => {
      const list = items.filter((i) => ids.includes(i.id) && i.state === "wait"),
        stuck = list.flatMap((i) => check(i.job));
      if (stuck.length && wrong !== "silent") throw problem("ค่าที่ตั้งใช้ด้วยกันไม่ได้", ...stuck.map((p) => p.text));
      busy = true;
      void (async () => {
        const hand = async () => {
          while (list.length) {
            const item = list.shift();
            item.state = "work";
            await one(item);
          }
        };
        await Promise.all([hand(), hand(), hand()]);
        busy = false;
      })();
    },
  };
  return {
    invoke: async (cmd, args = {}) => {
      if (!commands[cmd]) throw new Error(`ตัวแทนไม่มีคำสั่ง ${cmd}`);
      return structuredClone(await commands[cmd](args));
    },
    /** เครื่องที่คอมไพล์อยู่ช้าได้สิบเท่า เกินสิบห้านาทีจึงนับว่าค้าง */
    finish: async () => {
      for (const end = Date.now() + 900_000; busy && Date.now() < end;) await sleep(100);
      return !busy;
    },
    close: killAll,
  };
}
