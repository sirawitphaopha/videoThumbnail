// Rust จำลองของหน้าติดแท็ก แท็กรายเรื่อง แผนที่ภาพ และตัวเล่นที่เดินตามความเร็วจริง (BUGS ข้อ 1229) · ต่อบนระบบจำลองของฉาก check-scene/sim.mjs
//   import { openTagging, FILMS } from "./check-tagging/sim.mjs";
//   await openTagging(page, { url });            หน้าติดแท็ก รายชื่อหนัง
//   await openTagging(page, { url, film: "a1" }) เปิดเรื่องนั้นค้างไว้ แผนที่ครบแล้ว
// ภาพทุกภาพเป็นแผ่นสีกับตัวเลขเวลาที่วาดในหน้า ไม่มีหนังจริงและไม่มีรูปคน
// สั่งจากหน้าเว็บทาง window.__scene (calls waits fails ของเดิม) กับ window.__tag
//   tags(id) แท็กในไฟล์ของเรื่องนั้น · put(id, ส่วนที่แก้) แก้จากหน้าอื่น · more() ปล่อยแผ่นถัดไปตอนตั้ง sheets ไว้
//   tileOf(แผ่น, ช่อง) เวลาของช่อง · player { t, paused, speed, volume, film } ตัวเล่น
import { sceneSim } from "../check-scene/sim.mjs";
import { still } from "../lib/still.mjs";
import { pictures } from "./sim-pictures.mjs";

export const DIR = "D:\\ตัวอย่างคลังสี";
const film = (id, name, seconds, more = {}) => ({ id, name, path: `${DIR}\\${name}.mkv`, seconds, fps: 24, ...more });
/** ช่วงที่ติดไว้ในเทส a z เป็นวินาที · acts การกระทำ [ชื่อ, a, z] */
export const labels = (poses, acts = []) =>
  [...poses.map((p) => ["pose", ...p]), ...acts.map((p) => ["act", ...p])].map(([kind, name, a, z, more], i) => ({
    id: `s${i}`,
    kind,
    name,
    from: a,
    to: z,
    frames: [Math.round(a * 24), Math.round(z * 24) - 1],
    liked: false,
    cast: [],
    ...more,
  }));
/** เรื่องตัวอย่าง · cuts เส้นแบ่งซีน spans กี่ช่วงที่ติดไว้แล้ว stars นักแสดง */
export const FILMS = [
  film("a1", "DEMO-001", 7200, { title: "แผ่นสีสองชั่วโมง ยังไม่แบ่งซีน", stars: ["Aoi Sample"] }),
  film("a2", "DEMO-002", 7080, {
    title: "แผ่นสีแบ่งหกซีน",
    cuts: [610, 2404.5, 3980, 5015, 6550],
    spans: 4,
    stars: ["Mei Demo", "Rin Demo", "Yui Demo"],
  }),
  film("a3", "DEMO-003", 9000, { title: "แผ่นสียาวสองชั่วโมงครึ่ง とても長い名前の見本", done: true, spans: 21 }),
  film("a4", "DEMO-004", 5400, { title: "ไฟล์หายไปจากไดรฟ์", missing: true, spans: 3 }),
  film("a5", "DEMO-005", 47, { title: "คลิปสั้นไม่ถึงนาที" }),
  film("a6", "DEMO-006", 6000, { title: "ภาพสัดส่วน 4 ต่อ 3", tile: [160, 120] }),
];

const DEFAULTS = {
  films: FILMS,
  /** เพิ่มเรื่องเปล่าให้คลังใหญ่ */
  crowd: 0,
  /** ทำแผ่นละกี่มิลลิวินาที · sheets ทำแค่กี่แผ่นแล้วรอ more() */
  sheetMs: 0,
  sheets: Infinity,
  /** เหตุผลที่ทำแผนที่ไม่ได้ · mapFails ล้มกี่ครั้งก่อนจะทำได้ */
  mapFail: null,
  mapFails: Infinity,
  /** อ่านไฟล์แท็กไม่ได้เพราะอะไร */
  tagBroken: null,
  /** ช่วงที่ติดไว้แล้วของแต่ละเรื่อง { a1: labels([["Cowgirl", 60, 120]]) } แทนจำนวนใน FILMS */
  marks: {},
  /** ตารางเฟรมมาช้าเท่านี้ */
  tableMs: 0,
  /** คลังไม่มีหนังผู้ใหญ่ */
  bare: false,
};

/** รันในหน้าเว็บ กติกาการบันทึกเดียวกับ src-tauri/src/filmtag/body.rs ผิดข้อเดียวไม่บันทึกทั้งชุด · คืนเหตุผล */
function ruling() {
  window.__tagRule = ({ spans, pins }) => {
    const poses = spans.filter((s) => s.kind === "pose").sort((x, y) => x.frames[0] - y.frames[0]),
      clash = poses.find((s, i) => i && s.frames[0] <= poses[i - 1].frames[1]),
      ids = [...spans, ...pins].map((x) => x.id);
    if (clash) return `ช่วงของท่า ${clash.name} ซ้อนกับช่วงอื่น`;
    if (new Set(ids).size < ids.length) return "เลขประจำช่วงซ้ำหรือไม่ถูกต้อง";
    const wrong = spans.some((s) => !s.name || !(s.to > s.from) || s.frames[1] < s.frames[0]);
    return wrong ? "ช่วงไม่ถูกต้อง" : null;
  };
}

/** รันในหน้าเว็บ ตัวเล่นเดินตามความเร็วที่ตั้ง */
function playing(S) {
  const byPath = (path) => S.films.find((f) => f.path === path);
  const P = { film: null, t: 0, paused: true, speed: 1, volume: 100, at: 0, opens: 0 };
  const len = () => byPath(P.film)?.seconds ?? 150,
    now = () => (P.paused ? P.t : Math.min(len(), P.t + ((performance.now() - P.at) / 1000) * P.speed)),
    hold = (next) => Object.assign(P, { t: now(), at: performance.now() }, next);
  window.__simMore = {
    ...window.__simMore,
    mpv_watch_open: ({ req }) => {
      Object.assign(P, { film: req.movie, t: req.t0, paused: !req.play, at: performance.now(), volume: req.volume });
      P.opens++;
      P.speed = 1;
      return { tracks: [], lost: [] };
    },
    mpv_watch_speed: ({ speed }) => {
      hold({ speed });
      return null;
    },
    mpv_watch_pause: ({ paused }) => {
      hold({ paused });
      return null;
    },
    mpv_watch_seek: ({ t }) => {
      Object.assign(P, { t, at: performance.now() });
      return null;
    },
    mpv_watch_step: ({ dir: way }) => {
      hold({ paused: true, t: Math.max(0, now() + way / 24) });
      return null;
    },
    mpv_volume: ({ volume }) => {
      P.volume = volume;
      return null;
    },
    mpv_state: () => ({ t: now(), eof: now() >= len(), paused: P.paused, seeking: false }),
    mpv_stop: () => {
      hold({ paused: true, film: null });
      return P.t;
    },
  };
  window.__tagPlayer = { hold, now: () => ({ ...P, t: now() }) };
}

/** รันในหน้าเว็บ เติมคำสั่งให้ระบบจำลองของฉาก */
function install(S, dir) {
  const { COLS, ROWS, PER, movieOf, timesOf, sheetOf } = window.__tagPics,
    P = window.__tagPlayer,
    KEY = "sim-tags",
    clone = (x) => structuredClone(x),
    sleep = (ms) => new Promise((go) => setTimeout(go, ms));
  const byPath = (path) => S.films.find((f) => f.path === path);
  /* ---------- แผนที่ภาพ ---------- */
  const maps = new Map();
  const tellMap = (f) => window.__emit("film-map", f.path);
  async function make(f, m) {
    const total = Math.ceil(timesOf(f).length / PER);
    while (m.n < total && !m.stop) {
      if (m.n >= m.most) return void (m.busy = false);
      await sleep(S.sheetMs);
      if (m.stop) break;
      m.n++;
      m.done = m.n >= total;
      tellMap(f);
    }
    m.busy = false;
  }
  /* ---------- แท็ก ---------- */
  const files = new Map(Object.entries(JSON.parse(localStorage.getItem(KEY) ?? "{}")));
  const span = (f, i, n) => {
    const from = (f.seconds / n) * i + 5,
      to = from + (f.seconds / n) * 0.7;
    return {
      id: `${f.id}-${i}`,
      kind: "pose",
      name: `แบบ ${i % 5}`,
      from,
      to,
      frames: [Math.round(from * f.fps), Math.round(to * f.fps) - 1],
      liked: false,
      cast: [],
    };
  };
  const blank = (f) => ({
    key: f.id,
    movie: f.id,
    adult: true,
    title: f.name,
    file: { path: f.path, size: 4e9, duration: f.seconds },
    spans: S.marks[f.id] ?? Array.from({ length: f.spans ?? 0 }, (_, i) => span(f, i, f.spans)),
    pins: [],
    cuts: f.cuts ?? null,
    done: !!f.done,
    rev: S.marks[f.id] || f.spans || f.done || f.cuts ? 3 : 0,
  });
  const tagsOf = (f) => files.get(f.id) ?? blank(f);
  const write = (f, tags) => {
    files.set(f.id, tags);
    localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(files)));
    window.__emit("filmtags", null);
  };
  window.__simMore = {
    ...window.__simMore,
    get_library: async (a, base) => {
      const lib = await base("get_library", a);
      return S.bare ? lib : { ...lib, movies: [...lib.movies, ...S.films.map((f) => movieOf(f, lib.movies[0], dir))] };
    },
    get_settings: async (a, base) => {
      const got = await base("get_settings", a);
      return { ...got, settings: { ...got.settings, adultFolders: [dir] } };
    },
    // บันทึกค่าตั้งแล้วได้ทั้งชุดกลับมา โฟลเดอร์ของคลังตัวอย่างต้องยังอยู่
    set_settings: async (a, base) => ({
      ...(await base("set_settings", a)),
      adultFolders: [dir],
      ...(S.tone && { tone: S.tone }),
    }),
    jav_meta_list: () =>
      S.films
        .filter((f) => f.title)
        .map((f) => ({
          movieId: f.id,
          code: f.name,
          titleOrig: "",
          titleEn: f.title,
          releaseDate: "2024-01-02",
          studio: "Demo",
          label: "",
          series: "",
          director: "",
          actresses: (f.stars ?? []).map((name) => ({ name, romaji: name, kanji: "", aliases: [] })),
          tags: [],
          coverUrl: "",
          source: "manual",
          updatedAt: "",
        })),
    filmtag_open: ({ path }) => ({ tags: tagsOf(byPath(path)), broken: S.tagBroken }),
    filmtag_save: ({ path, rev, body }) => {
      const f = byPath(path),
        had = tagsOf(f);
      if (rev !== had.rev) throw "stale";
      const bad = window.__tagRule(body);
      if (bad) throw bad;
      const next = { ...had, ...body, rev: rev + 1 };
      write(f, next);
      return next;
    },
    filmtag_all: () => ({
      films: S.films
        .map((f) => ({ ...tagsOf(f), here: !f.missing }))
        .filter((t) => t.spans.length || t.pins.length || t.done || t.cuts),
      lost: null,
    }),
    filmtag_map: async ({ path }) => {
      const f = byPath(path);
      if (S.mapFail && S.mapFails-- > 0) throw S.mapFail;
      const m = maps.get(f.id) ?? { n: 0, done: false, most: S.sheets };
      maps.set(f.id, m);
      m.stop = false;
      if (!m.done && !m.busy) {
        m.busy = true;
        if (S.sheetMs || m.most < Infinity) void make(f, m);
        else {
          m.n = Math.ceil(timesOf(f).length / PER);
          m.done = true;
          m.busy = false;
        }
      }
      const sheets = [];
      for (let n = 0; n < m.n; n++) sheets.push(await sheetOf(f, n));
      return {
        cols: COLS,
        rows: ROWS,
        tile: m.n ? (f.tile ?? [160, 90]) : [0, 0],
        sheets,
        cuts: m.done ? (f.made ?? []) : [],
        done: m.done,
      };
    },
    filmtag_map_stop: ({ path }) => {
      const m = maps.get(byPath(path).id);
      if (m) m.stop = true;
      return null;
    },
    vid_table: async ({ movie, path }) => {
      await sleep(S.tableMs);
      const f = byPath(movie ?? path) ?? { seconds: 150, fps: 24 },
        n = Math.round(f.seconds * f.fps),
        [w, h] = f.tile ? [960, 720] : [1280, 720];
      return {
        key: "tag",
        times: Array.from({ length: n }, (_, i) => Math.round((i * 1000) / f.fps)),
        keys: Array.from({ length: Math.ceil(n / 144) }, (_, i) => i * 144),
        base: 0,
        start: 0,
        w,
        h,
        sar: "1:1",
        dar: f.tile ? "4:3" : "16:9",
        codec: "h264",
        rate: "24/1",
        fps: f.fps,
        duration: f.seconds,
        partial: false,
      };
    },
  };
  window.__tag = {
    S,
    tags: (id) => clone(tagsOf(S.films.find((f) => f.id === id))),
    put: (id, change) => {
      const f = S.films.find((x) => x.id === id),
        had = tagsOf(f);
      write(f, { ...had, ...change, rev: had.rev + 1 });
    },
    more: (n = 1) => {
      for (const [id, m] of maps) {
        m.most += n;
        const f = S.films.find((x) => x.id === id);
        if (m.busy || m.done) continue;
        m.busy = true;
        void make(f, m);
      }
    },
    timesOf: (id) => timesOf(S.films.find((f) => f.id === id)),
    get player() {
      return P.now();
    },
    /** ปล่อยตัวที่หนังเล่นอยู่ให้ถึงเวลานี้ */
    jumpTo: (t) => P.hold({ t }),
  };
}

/** เรื่องเปล่าเติมคลังให้ใหญ่ */
const crowded = (n) =>
  Array.from({ length: n }, (_, i) => ({
    ...film(`c${i}`, `TILE-${String(i + 1).padStart(3, "0")}`, 5400 + ((i * 97) % 3600)),
    title: i % 3 ? `แผ่นสีเรื่องที่ ${i + 1}` : "",
    done: i % 11 === 0,
    spans: i % 11 === 0 ? 20 : i % 7 === 0 ? 5 : 0,
  }));

/** ใส่ Rust จำลองลงในหน้า เรียกก่อน page.goto */
export async function taggingSim(
  page,
  { films, crowd, sheetMs, sheets, mapFail, mapFails, tagBroken, tableMs, bare, marks, ...scene } = {},
) {
  await sceneSim(page, { adult: true, ...scene });
  const mine = { films, crowd, sheetMs, sheets, mapFail, mapFails, tagBroken, tableMs, bare, marks, tone: scene.tone },
    given = Object.fromEntries(Object.entries(mine).filter(([, v]) => v !== undefined)),
    S = { ...DEFAULTS, ...given };
  S.films = [...S.films, ...crowded(S.crowd)];
  // JSON ส่ง Infinity ไม่ได้
  const text = JSON.stringify(S, (_, v) => (v === Infinity ? "ไม่จำกัด" : v)).replaceAll('"ไม่จำกัด"', "Infinity");
  await page.addInitScript({
    content: `(${pictures})(); (${ruling})(); { const S = ${text}; (${playing})(S); (${install})(S, ${JSON.stringify(DIR)}); }`,
  });
}

/** เปิดโปรแกรมจำลองแล้วกดเข้าหน้าติดแท็ก · film เปิดเรื่องนั้นต่อ รอจนมีแผนที่ */
export async function openTagging(page, { url, film: id, ...options } = {}) {
  await taggingSim(page, options);
  await page.goto(url);
  await still(page);
  await page.click('[data-nav="tagging"]');
  await page.waitForSelector("[data-tagpage]", { state: "visible" });
  if (!id) return;
  await page.click(`[data-tg-film="${id}"]`);
  await page.waitForSelector("[data-tg-top]", { state: "visible" });
}
