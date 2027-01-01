// Rust จำลองของฉากที่จำไว้ ครบทุกคำสั่งในข้อตกลง 2.1 กับ 2.2 (แผน encode ช่วง 2) · ใช้คู่กับ docs/mockups/theme-live-app.html
//   import { openScenePage, openWatch } from "./check-scene/sim.mjs";
//   const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
//   await openWatch(page, { scenes: kinds() }); หน้าดูหนังเปิดเรื่องแรกค้างไว้ที่วินาที 0
//   await openScenePage(page, { scenes: kinds() }); หน้าฉาก
// สั่งจากหน้าเว็บทาง window.__scene
//   list() ฉากทั้งหมด · calls คำสั่งที่หน้าจอส่ง [{ cmd, args, ok }] · load([...]) วางใหม่ทั้งก้อน · many(300) ฉากเยอะในเรื่องเดียว
//   waits = { scene_add: [800, 50] } หน่วงทีละครั้ง · fails = { scene_set: "เหตุผล" } ทำให้ล้ม · broken = "เหตุผล" อ่าน scenes.json ไม่ได้
//   coverMs หน้าปกทำเสร็จหลังจำกี่มิลลิวินาที · gone = true หนังหาไม่เจอ · silent = true หนังไม่มีเสียง · half = true คลื่นเสียงมาครึ่งช่วงก่อน · noStrip = true แถบภาพยังไม่มาสักภาพ · frameOf(ที่อยู่ภาพ) เลขเฟรมที่เผาในภาพ
//   โหลดหน้าใหม่คือปิดแล้วเปิดโปรแกรม ฉากยังอยู่
import { still } from "../lib/still.mjs";

export const APP = "http://localhost:1420/docs/mockups/theme-live-app.html";
/** หนังของระบบจำลอง 150 วินาที 24 เฟรมต่อวินาที */
export const FILM = { path: "D:\\หนัง\\ดาวเหนือ (2023).mkv", fps: 24, seconds: 150 };

/** ฉากครบทุกแบบที่หน้าจอต้องรับได้ · a b เป็นเลขเฟรม [a, b) */
export const kinds = () => [
  { key: "named", a: 240, b: 720, name: "เปิดเรื่อง", tags: ["ทะเล", "กลางคืน"], liked: true, note: "ภาพดาวสะท้อนน้ำ" },
  { key: "bare", a: 900, b: 1100 },
  { key: "over", a: 1000, b: 1300, name: "ซ้อนกับฉากก่อน" },
  { key: "tiny", a: 1500, b: 1501, name: "เฟรมเดียว" },
  { key: "long", a: 1600, b: 3400, name: "ชื่อยาวมากจนต้องตัดให้พอดีกับที่ว่างของรายชื่อฉากทางขวา とても長い名前", tags: ["ยาว"] },
  { key: "last", a: 3500, b: 3600, name: "ท้ายเรื่อง" },
];

const DEFAULTS = {
  scenes: [],
  coverMs: 60,
  waits: {},
  fails: {},
  broken: null,
  gone: false,
  silent: false,
  /** คลื่นเสียงครั้งแรกมาแค่ครึ่งช่วง */
  half: false,
  noStrip: false,
  adult: false,
  /** "night" โหมดมืด */
  tone: null,
};

/** รันในหน้าเว็บก่อนสคริปต์อื่น · รับเฉพาะคำสั่งของฉาก ที่เหลือส่งต่อระบบจำลองเดิม */
function install(S, film) {
  const KEY = "sim-scenes",
    saved = localStorage.getItem(KEY),
    clone = (x) => structuredClone(x),
    sleep = (ms) => new Promise((go) => setTimeout(go, ms));
  let items = [],
    next = 1;
  const picture = (frame, w = 320, h = 180) =>
    `data:image/svg+xml,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" data-frame="${frame}" width="${w}" height="${h}" viewBox="0 0 320 180"><rect width="320" height="180" fill="hsl(${(Math.floor(frame / 96) * 47) % 360} 45% 32%)"/><circle cx="${40 + (frame % 96) * 2.5}" cy="60" r="22" fill="#fff" opacity=".6"/><text x="14" y="160" font-size="34" font-family="Tahoma" fill="#fff">${frame}</text></svg>`,
    )}`;
  const store = () => localStorage.setItem(KEY, JSON.stringify(items)),
    tell = () => {
      store();
      window.__emit("scenes", null);
    };
  const at = (frame) => frame / film.fps;
  const make = ({ key, a, b, path = film.path, ...rest }) => ({
    id: key ?? `s${next++}`,
    made: Date.UTC(2026, 11, 20) + next * 60_000,
    movie: null,
    adult: S.adult,
    title: "ดาวเหนือ (2023)",
    file: { path, size: 8_400_000_000, duration: film.seconds },
    here: true,
    from: at(a),
    to: at(b),
    frames: [a, b - 1],
    name: "",
    note: "",
    tags: [],
    poses: [],
    liked: false,
    cover: { at: at((a + b) >> 1), path: picture((a + b) >> 1), auto: true },
    ...rest,
  });
  const cover = (s) => {
    s.cover = null;
    setTimeout(() => {
      if (!items.includes(s)) return;
      const mid = (s.frames[0] + s.frames[1] + 1) >> 1;
      s.cover = { at: at(mid), path: picture(mid), auto: true };
      tell();
    }, S.coverMs);
  };
  const find = (id) => {
    const s = items.find((x) => x.id === id);
    if (!s) throw "หาฉากนี้ไม่เจอ อาจถูกลบไปแล้ว";
    return s;
  };
  const right = (from, to) => {
    if (![from, to].every(Number.isFinite)) throw "เวลาของฉากไม่ถูกต้อง";
    if (from < 0 || to > film.seconds + 0.001) throw "ฉากอยู่นอกช่วงของเรื่อง";
    if (to <= from) throw "จุดจบต้องอยู่หลังจุดเริ่ม";
  };
  /** นับว่าใช้ไปกี่ฉาก มากไปน้อย แล้วต่อด้วยรายการตั้งต้น */
  const tally = (field, adult, base) => {
    const used = new Map(base.map((name) => [name, 0]));
    for (const s of items.filter((x) => x.adult === adult))
      for (const t of s[field]) used.set(t, (used.get(t) ?? 0) + 1);
    return [...used].map(([name, n]) => ({ name, used: n })).sort((a, b) => b.used - a.used);
  };
  let heard = false;
  const waveDone = (path) => {
    if (!S.half || heard) return true;
    setTimeout(() => {
      heard = true;
      window.__emit("scene-wave", path);
    }, 500);
    return false;
  };
  const commands = {
    scene_list: ({ movie, path }) => {
      if (S.broken) return { items: [], broken: S.broken };
      const mine = items.filter((s) => (!movie && !path) || (movie && s.movie === movie) || s.file.path === path);
      return {
        items: mine
          .map((s) => ({ ...s, here: !S.gone }))
          .sort((a, b) => (movie || path ? a.from - b.from : b.made - a.made)),
        broken: null,
      };
    },
    scene_add: ({ path, movie, from, to, frames }) => {
      right(from, to);
      const same = items.find((s) => s.file.path === path && s.frames.join() === frames.join());
      if (same) return same;
      const s = { ...make({ a: frames[0], b: frames[1] + 1, path }), movie, from, to, made: Date.now() };
      items.push(s);
      cover(s);
      tell();
      return s;
    },
    scene_set: ({ id, change }) => {
      const s = find(id),
        { coverAt, ...rest } = change;
      right(rest.from ?? s.from, rest.to ?? s.to);
      Object.assign(s, rest);
      if (rest.tags) s.tags = [...new Set(rest.tags.map((t) => t.trim()).filter(Boolean))];
      const outside = s.cover && (s.cover.at < s.from || s.cover.at >= s.to);
      if (coverAt === null || (rest.from ?? rest.to) !== undefined) {
        if (coverAt === null || !s.cover || s.cover.auto || outside) cover(s);
      }
      if (coverAt !== undefined && coverAt !== null)
        s.cover = { at: coverAt, path: picture(Math.round(coverAt * film.fps)), auto: false };
      tell();
      return s;
    },
    scene_remove: ({ ids }) => {
      const gone = items.filter((s) => ids.includes(s.id));
      items = items.filter((s) => !ids.includes(s.id));
      tell();
      return { items: gone, binned: 0 };
    },
    scene_restore: ({ items: back }) => {
      items.push(...back.filter((s) => !items.some((x) => x.id === s.id)));
      tell();
      return null;
    },
    scene_tags: ({ adult }) => ({ tags: tally("tags", adult, []), poses: tally("poses", adult, []) }),
    // half อ่านเสียงได้ครึ่งเรื่องก่อน แล้วส่งเหตุการณ์ scene-wave เมื่อครบ
    scene_wave: ({ path, from, to, points }) => ({
      done: waveDone(path),
      peaks: S.silent
        ? []
        : Array.from({ length: points }, (_, i) => {
            const t = from + ((to - from) * i) / points;
            if (S.half && !heard && i > points / 2) return 0;
            return Math.min(1, 0.1 + 0.6 * Math.abs(Math.sin(t * 2.1)) * Math.abs(Math.sin(t * 0.37)));
          }),
    }),
    scene_strip: ({ times, height = 54 }) =>
      S.noStrip
        ? new Promise(() => {})
        : times.map((t) => picture(Math.round(t * film.fps), Math.round((height * 16) / 9), height)),
  };
  Object.assign(S, {
    calls: [],
    film,
    picture,
    list: () => clone(items),
    frameOf: (src) => Number(/data-frame="(\d+)"/.exec(decodeURIComponent(src))?.[1] ?? NaN),
    load: (list) => {
      items = list.map(make);
      tell();
    },
    many: (n) =>
      S.load(
        Array.from({ length: n }, (_, i) => {
          const a = Math.floor((i * (film.seconds * film.fps - 40)) / n);
          return { key: `m${i}`, a, b: a + 12 + (i % 30), name: `ฉากที่ ${i + 1}`, tags: [`แท็ก ${i % 7}`] };
        }),
      ),
  });
  items = saved ? JSON.parse(saved) : S.scenes.map(make);
  next = items.length + 1;
  window.__scene = S;
  window.__allPages = true;
  let real;
  Object.defineProperty(window, "__TAURI_INTERNALS__", {
    configurable: true,
    get: () => real,
    set(bridge) {
      real = bridge;
      const base = bridge.invoke;
      const toned = async (cmd, args) => {
        const answer = await base(cmd, args);
        return S.tone && answer?.settings ? { ...answer, settings: { ...answer.settings, tone: S.tone } } : answer;
      };
      bridge.invoke = async (cmd, args = {}) => {
        // คำสั่งของระบบอื่นที่ต่อบนฉาก เช่น ภาพเคลื่อนไหว (check-anim/sim.mjs)
        const run = commands[cmd] ?? window.__simMore?.[cmd];
        if (!run) return toned(cmd, args);
        const call = { cmd, args: clone(args), ok: null };
        S.calls.push(call);
        await sleep(S.waits[cmd]?.shift() ?? 5);
        try {
          if (S.fails[cmd]) throw S.fails[cmd];
          // ตัวที่สองคือระบบจำลองเดิม ใช้ต่อเติมคำตอบเดิม เช่น คลังหนัง
          const answer = clone(await run(clone(args), toned));
          call.ok = true;
          return answer;
        } catch (e) {
          call.ok = false;
          throw e;
        }
      };
    },
  });
}

/** ใส่ Rust จำลองลงในหน้า เรียกก่อน page.goto */
export const sceneSim = (page, options = {}) =>
  page.addInitScript({
    content: `(${install})(${JSON.stringify({ ...DEFAULTS, ...options })}, ${JSON.stringify(FILM)});`,
  });

/** เปิดโปรแกรมจำลองแล้วเปิดหนังในหน้าดูหนัง */
export async function openWatch(page, { url = APP, ...options } = {}) {
  await sceneSim(page, options);
  await page.addInitScript((path) => localStorage.setItem("watch-recent", JSON.stringify([path])), FILM.path);
  await page.goto(url);
  await still(page);
  await page.click('[data-nav="watch"]');
  await page.click("[data-wrecent]");
  await page.waitForSelector("[data-wbar]", { state: "visible" });
}

/** เปิดโปรแกรมจำลองแล้วกดเข้าหน้าฉาก */
export async function openScenePage(page, { url = APP, ...options } = {}) {
  await sceneSim(page, options);
  await page.goto(url);
  await still(page);
  await page.click('[data-nav="scene"]');
  await page.waitForSelector("[data-scenepage]", { state: "visible" });
}
