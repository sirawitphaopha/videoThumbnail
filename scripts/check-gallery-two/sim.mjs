// ข้อมูลจำลองของคลังภาพสองคลัง หนังปกติกับผู้ใหญ่ ภาพนิ่ง ภาพเคลื่อนไหว ฉาก (แผน encode ชั้น 2.4 · BUGS ข้อ 1113) · ต่อบน Rust จำลองของฉาก check-scene/sim.mjs
//   import { gallerySim, sceneList } from "./check-gallery-two/sim.mjs";
//   await gallerySim(page, {}); await sceneSim(page, { scenes: sceneList() }); await page.goto(APP);
// ทุกภาพมีชื่อเรื่องอยู่ในตัว คลังผู้ใหญ่ทุกเรื่องขึ้นต้นว่า ลับ จึงค้นทั้งหน้าได้ว่ามีของคลังผู้ใหญ่หลุดมาไหม · ภาพวาดเอง ไม่มีภาพจริง
//   regular กับ adult กี่เรื่อง · stills anims กี่ภาพต่อเรื่อง · savedMs อ่านรายการภาพของเรื่องหนึ่งใช้กี่มิลลิวินาที · settingsMs ค่าตั้งมาช้า
//   more เรื่องที่เพิ่มเอง { name, adult, shots เลขเฟรมที่บันทึกไว้, fps } เช่นไฟล์ที่แปลงจากอีกเรื่อง (family.mjs)
// สั่งจากหน้าเว็บทาง window.__gal · want จำนวนที่ต้องเห็นของแต่ละคลัง { still, anim, scene, all }
export const SECRET = "ลับ";
export const ADULT_DIR = "D:\\หนัง\\ผู้ใหญ่";
const DEFAULTS = { regular: 3, adult: 3, stills: 6, anims: 2, savedMs: 5, settingsMs: 0, more: [] };

/** ฉากของทั้งสองคลัง คลังละสี่ฉาก ใช้กับ scenes ของ sceneSim */
export const sceneList = () =>
  [false, true].flatMap((adult) =>
    [0, 1, 2, 3].map((i) => {
      const title = `${adult ? SECRET : "เปิด"} ${1 + (i % 2)}`;
      return {
        key: `${adult ? "a" : "r"}${i}`,
        a: 200 * i + 100,
        b: 200 * i + 220,
        path: `${adult ? ADULT_DIR : "D:\\หนัง"}\\${title}.mkv`,
        adult,
        title,
        name: `${title} ฉาก ${i}`,
        tags: [adult ? `${SECRET}แท็ก` : "ทะเล", ...(i === 0 ? ["แรก"] : [])],
      };
    }),
  );

/** รันในหน้าเว็บก่อน Rust จำลองของฉาก */
function install(S, secret, dir) {
  const sleep = (ms) => new Promise((go) => setTimeout(go, ms));
  const film = (adult, i, name = `${adult ? secret : "เปิด"} ${i + 1}`) => {
    const root = adult ? dir : "D:\\หนัง";
    return { id: `${adult ? "a" : "r"}${i}`, adult, name, root, path: `${root}\\${name}.mkv` };
  };
  const films = [
    ...Array.from({ length: S.regular }, (_, i) => film(false, i)),
    ...Array.from({ length: S.adult }, (_, i) => film(true, i)),
    ...S.more.map(({ name, adult, ...rest }, i) => ({ ...film(adult, 100 + i, name), ...rest })),
  ];
  /** ภาพที่บันทึกของเรื่อง · ครึ่งแรกของภาพนิ่งมีหัวใจด้วย */
  const stillsOf = (f) => f.shots ?? Array.from({ length: S.stills }, (_, i) => 100 + i * 48);
  const saved = (f) => [
    ...stillsOf(f).map((n, i) => ({
      n,
      path: `D:\\ภาพเฟรม\\${f.name}_${i}.png`,
      tag: "",
      exists: true,
      recorded: true,
      at: Date.UTC(2026, 11, 1 + (i % 20)),
    })),
    ...Array.from({ length: f.shots ? 0 : S.anims }, (_, i) => ({
      n: 2000 + i * 96,
      path: `D:\\ภาพเฟรม\\${f.name}_ขยับ${i}.${["gif", "webp", "avif"][i % 3]}`,
      tag: "",
      exists: true,
      recorded: true,
      at: Date.UTC(2026, 11, 21),
      kind: ["gif", "webp", "avif"][i % 3],
      seconds: 3 + i,
      frames: 36 + i * 12,
    })),
  ];
  /** ภาพที่ทำระหว่างเปิดโปรแกรม แยกตามที่อยู่หนัง (madeSim) */
  S.made = {};
  S.movies = films.map((f) => f.path);
  S.want = (adult) => {
    const files = films.filter((f) => f.adult === adult).flatMap(saved),
      scene = window.__scene.list().filter((s) => s.adult === adult).length,
      anim = files.filter((x) => x.kind).length,
      still = files.length - anim;
    return { still, anim, scene, all: still + anim + scene };
  };
  window.__gal = S;
  window.__simMore = {
    ...window.__simMore,
    get_settings: async (args, base) => {
      const got = await base("get_settings", args);
      await sleep(S.settingsMs);
      return { ...got, settings: { ...got.settings, adultFolders: [dir] } };
    },
    get_library: async (args, base) => {
      const got = await base("get_library", args),
        [sample] = got.movies;
      return {
        ...got,
        movies: films.map((f) => ({
          ...sample,
          id: f.id,
          path: f.path,
          root: f.root,
          name: f.name,
          likes: saved(f)
            .slice(0, S.stills / 2)
            .map(({ n, at }) => ({ n, ms: Math.round((n * 1000) / (f.fps ?? 24000 / 1001)), at })),
          framesSaved: [...saved(f), ...(S.made[f.path] ?? [])].map(({ n, path, at, kind }) => ({ n, path, at, kind })),
        })),
      };
    },
    grab_saved: async ({ movie }) => {
      await sleep(S.savedMs);
      return [...films.filter((f) => f.path === movie).flatMap(saved), ...(S.made[movie] ?? [])];
    },
  };
}

/** ทำภาพเคลื่อนไหวเสร็จแล้วจดลงรายการของเรื่อง และบอกหน้าจอว่าเรื่องนั้นเปลี่ยน แบบเดียวกับของจริง */
function keepMade() {
  const { anim_make: make, get_library: library } = window.__simMore;
  window.__simMore.anim_make = async (args, base) => {
    const S = window.__gal,
      got = await make(args, base),
      { path, spec } = args;
    const { file, frames, seconds } = got;
    const one = {
      n: Math.round((spec.from * 24000) / 1001),
      path: file,
      tag: "",
      exists: true,
      recorded: true,
      at: Date.now(),
    };
    S.made[path] = [...(S.made[path] ?? []), { ...one, kind: spec.kind, frames, seconds }];
    const { movies } = await library({}, base);
    window.__emit(
      "movie-updated",
      movies.find((m) => m.path === path),
    );
    return got;
  };
}
/** เรียกหลัง animSim */
export const madeSim = (page) => page.addInitScript({ content: `(${keepMade})();` });

/** เรียกก่อนเปิดหน้า */
export const gallerySim = (page, options = {}) =>
  page.addInitScript({
    content: `(${install})(${JSON.stringify({ ...DEFAULTS, ...options })}, ${JSON.stringify(SECRET)}, ${JSON.stringify(ADULT_DIR)});`,
  });
