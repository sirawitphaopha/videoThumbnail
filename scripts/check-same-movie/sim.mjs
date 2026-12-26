// Rust จำลองของการหาหนังซ้ำ ต่อบนระบบจำลองของฉาก (check-scene/sim.mjs) · สี่เรื่องแรกของคลังจำลองเป็นสองคู่
// สั่งจากหน้าเว็บ window.__dup { state(adult), step(patch) } · step เปลี่ยนความคืบหน้าแล้วส่งเหตุการณ์ lookalike
import { sceneSim } from "../check-scene/sim.mjs";
import { still } from "../lib/still.mjs";

const GB = 1024 ** 3;
/** ขนาดกับชนิดภาพของสี่เรื่องแรก คู่ที่สองไฟล์เล็กกว่าใหญ่กว่าคู่แรก จึงต้องขึ้นก่อน */
export const FILMS = [
  { size: 8 * GB, video: "1920 × 1080 AVC" },
  { size: 2 * GB, video: "1280 × 720 HEVC" },
  { size: 40 * GB, video: "3840 × 2160 HEVC" },
  { size: 12 * GB, video: "1920 × 1080 AVC" },
];

function install({ films, start, hasAdult }) {
  const apart = new Set();
  const D = {
    now: { regular: { ...start }, adult: { done: 0 } },
    ids: [],
    shots: [],
    step(patch, side = "regular") {
      Object.assign(D.now[side], patch);
      window.__emit("lookalike", null);
    },
  };
  window.__dup = D;
  const pairs = () =>
    [
      [0, 1],
      [2, 3],
    ].map(([a, b], n) => {
      const ids = [D.ids[a], D.ids[b]];
      return { ids, at: [200 + n, 212.5 + n], apart: apart.has(ids.join()) };
    });
  const picture = (path, at) =>
    `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="640" height="360" fill="#46607a"/><circle cx="420" cy="120" r="50" fill="#f3e2b8"/><text x="30" y="330" font-size="40" fill="#fff">${at}</text></svg>`)}`;
  window.__simMore = {
    ...window.__simMore,
    get_library: async (args, base) => {
      const lib = structuredClone(await base("get_library", args));
      films.forEach((f, i) => Object.assign(lib.movies[i], f, { mtime: 5 }));
      D.ids = lib.movies.map((m) => m.id);
      return lib;
    },
    ...(hasAdult && {
      get_settings: async (args, base) => {
        const got = structuredClone(await base("get_settings", args));
        const set = got.settings ?? got;
        set.adultFolders = ["D:\\อีกคลัง"];
        return got;
      },
    }),
    dup_state: ({ adult }) => ({
      total: 14,
      running: false,
      other: !!D.now[adult ? "regular" : "adult"].running,
      waiting: false,
      comparing: false,
      left: null,
      failed: [],
      pairs: adult ? [] : pairs().slice(0, D.now.regular.found ?? 0),
      ...D.now[adult ? "adult" : "regular"],
    }),
    dup_start: () => {
      setTimeout(() => D.step({ running: true, done: 3, left: 900 }), 0);
      return null;
    },
    dup_stop: () => {
      setTimeout(() => D.step({ running: false }), 0);
      return null;
    },
    dup_not: ({ a, b, apart: on }) => {
      apart[on ? "add" : "delete"]([a, b].join());
      return null;
    },
    dup_shot: ({ path, at }) => {
      D.shots.push(path);
      if (D.now.regular.noShot) throw "ไฟล์เสีย";
      return picture(path, at);
    },
    reveal_movie: () => null,
    cmp_open: () => ({ files: [], base: "", notes: [] }),
  };
}

/** เปิดหน้าตรวจไฟล์แล้วกดแท็บหาหนังซ้ำ */
export async function openDup(page, { url, start = {}, hasAdult = false, ...options }) {
  await page.addInitScript({
    content: `(${install})(${JSON.stringify({ films: FILMS, start: { done: 0, ...start }, hasAdult })})`,
  });
  await sceneSim(page, options);
  await page.goto(url);
  await still(page);
  await page.click('[data-nav="check"]');
  await page.click('[data-dup-tab="dup"]');
  await page.waitForSelector("[data-dup]", { state: "visible" });
}
