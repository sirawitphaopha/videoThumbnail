// Rust จำลองของภาพเคลื่อนไหว ครบทุกคำสั่งในข้อตกลง 2.3 (แผน encode ช่วง 2 · BUGS ข้อ 1113) · ต่อบน Rust จำลองของฉาก check-scene/sim.mjs
//   import { animSim } from "./check-anim/sim.mjs";
//   await animSim(page, { }); แล้วเปิดหน้าด้วย openScenePage หรือ openWatch ของ check-scene/sim.mjs ตามปกติ
// สั่งจากหน้าเว็บทาง window.__anim · คำสั่งที่หน้าจอส่งอยู่ใน window.__scene.calls เหมือนคำสั่งของฉาก
//   tryMs makeMs ใช้เวลากี่มิลลิวินาที (anim_make ส่ง anim-progress สิบครั้ง) · full = true ทำแล้วเกินขนาดที่จำกัดทุกแบบ
//   ขนาดไฟล์คิดจากค่าที่ส่ง ค่าเดียวกันได้เท่าเดิม ลดคุณภาพ สี หรือความกว้างแล้วเล็กลง · จำนวนเฟรมกับความยาวคิดแบบเดียวกับของจริง
//   ทำให้ล้มหรือหน่วงทีละครั้งใช้ window.__scene.fails กับ waits ตามเดิม
import { FILM } from "../check-scene/sim.mjs";

/** ผลอ่านไฟล์หนังแบบเดียวกับ venc_source */
const source = (path, fps, frames) => ({
  path,
  name: "ดาวเหนือ",
  size: 1e9,
  duration: frames / fps,
  start: 0,
  container: "matroska",
  // prettier-ignore
  video: { stream: 0, codec: "h264", profile: "High", width: 1280, height: 720, sar: "1:1", rotation: 0, fps, avgFps: fps, vfr: false, pixFmt: "yuv420p", bits: 8, chroma: "420", frames, bitrate: 8e6, fieldOrder: "progressive", primaries: "bt709", transfer: "bt709", matrix: "bt709", range: "tv", hdr: "", mastering: "", maxCll: "", dv: "" },
  audio: [],
  subs: [],
  chapters: 0,
  fonts: 0,
  cover: false,
  videos: 1,
});

/** รันในหน้าเว็บก่อน Rust จำลองของฉาก */
function install(S, film, read) {
  film.source = (path) => read(path, film.fps, film.frames ?? 3600);
  const sleep = (ms) => new Promise((go) => setTimeout(go, ms)),
    turns = new Map(),
    names = new Set();
  /** งานใหม่ของ id เดิมแทนงานเก่า คืนตัวถามว่ายังเป็นงานล่าสุดไหม */
  const take = (id) => {
    const my = (turns.get(id) ?? 0) + 1;
    turns.set(id, my);
    return () => {
      if (turns.get(id) !== my) throw "หยุดแล้ว";
    };
  };
  const rate = ({ kind, fps }) =>
    Math.min(kind === "gif" ? 50 : 120, { half: film.fps / 2, same: film.fps, own: fps.value }[fps.mode]);
  function measure(spec, from = spec.from, to = spec.to) {
    const seconds = (to - from) / spec.speed,
      once = Math.max(1, Math.round(seconds * rate(spec))),
      // ไปแล้วกลับ เฟรมสองปลายไม่ซ้ำ
      frames = spec.play === "bounce" ? Math.max(1, once * 2 - 2) : once,
      height = Math.round((spec.width * 9) / 16),
      weight = { gif: 0.35 * (0.3 + (0.7 * spec.colors) / 256), webp: spec.lossless ? 0.5 : 0.05, avif: 0.02 }[
        spec.kind
      ],
      bytes = Math.round(2000 + spec.width * height * frames * weight * (0.2 + (0.8 * spec.quality) / 100));
    return { frames, seconds: frames / rate(spec), bytes };
  }
  const picture = (spec, m) =>
    window.__scene.picture(Math.round(spec.from * film.fps), spec.width, Math.round((spec.width * 9) / 16)) +
    `#${spec.kind}-${m.frames}`;
  Object.assign(S, { measure, rate });
  window.__anim = S;
  window.__simMore = {
    ...window.__simMore,
    anim_try: async ({ spec, id }) => {
      const still = take(id);
      await sleep(S.tryMs);
      still();
      // ช่วงยาวลองแค่สามวินาทีแรก
      const end = Math.min(spec.to, spec.from + 3),
        part = measure(spec, spec.from, end),
        whole = measure(spec);
      return {
        file: picture(spec, part),
        ...part,
        whole: { bytes: whole.bytes, low: Math.round(whole.bytes * 0.85), high: Math.round(whole.bytes * 1.2) },
      };
    },
    anim_make: async ({ spec, name, id }) => {
      const still = take(id);
      for (let i = 1; i <= 10; i++) {
        await sleep(S.makeMs / 10);
        still();
        window.__emit("anim-progress", { id, done: i / 10 });
      }
      const made = measure(spec),
        notes = [],
        limit = spec.maxKb * 1024;
      if (S.full && limit) throw `ทำให้เล็กกว่า ${spec.maxKb} KB ไม่ได้ เล็กสุดที่ทำได้ ${spec.maxKb * 2} KB`;
      if (limit && made.bytes > limit) {
        notes.push(`ลดคุณภาพจาก ${spec.quality} เหลือ ${Math.max(1, Math.round(spec.quality / 2))}`);
        made.bytes = Math.round(limit * 0.96);
      }
      let file = `D:\\ภาพเฟรม\\${name}.${spec.kind}`;
      for (let n = 2; names.has(file); n++) file = `D:\\ภาพเฟรม\\${name} (${n}).${spec.kind}`;
      names.add(file);
      return { file, ...made, notes };
    },
    anim_stop: ({ id }) => {
      turns.set(id, (turns.get(id) ?? 0) + 1);
      return null;
    },
    // หน้าต่างปรับภาพของหน้า encode ที่ยืมมาใช้ ให้เท่าที่ต้องมีจึงเปิดได้
    venc_source: ({ path }) => film.source(path),
    venc_preview: ({ at }) => {
      const frame = Math.round(at * film.fps),
        p = window.__scene.picture(frame, 1280, 720);
      return { before: p, after: p, width: 640, height: 360, frame };
    },
    grab_sheet_frames: () => ({ duration: 150, frames: [] }),
    venc_check: () => [],
    venc_stop: () => null,
    venc_look: () => ({
      crop: null,
      scan: { kind: "progressive", order: "", share: 0, text: "" },
      black: { start: 0, end: 0 },
    }),
  };
}

/** เรียกก่อนเปิดหน้า */
export const animSim = (page, options = {}) =>
  page.addInitScript({
    content: `(${install})(${JSON.stringify({ tryMs: 120, makeMs: 400, full: false, ...options })}, ${JSON.stringify(FILM)}, ${source});`,
  });
