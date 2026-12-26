/* สถิติท่าของทุกเรื่อง แดชบอร์ด เมนูท่า ตัวกรองชั้น และหน้านักแสดงใช้ตัวเดียวกัน (BUGS ข้อ 1229 · แผนขั้น 9) · ฟังก์ชันล้วน
   นับเฉพาะที่พี่กันติดหรือกดรับ · นับสองชั้น ท่าเดียวกันที่ติดกันเป็นหนึ่งครั้ง แบบย่อยนับทุกช่วง (ข้อ 1.66) */
import type { SavedScene, TaggedFilm } from "../api";
import { mainPose } from "../scene/adultTags";

/** ห่างกันไม่เกินกี่วินาทียังถือว่าท่าเดิมต่อเนื่อง เปลี่ยนมุมกล้องหรือขยับตัวครู่เดียว (แคลร์ตั้ง) */
export const JOIN_SEC = 60;

/** ท่าหนึ่งครั้ง อาจมีหลายช่วงย่อย */
export type PoseRun = {
  film: TaggedFilm;
  main: string;
  from: number;
  to: number;
  /** วินาทีที่ติดท่าจริง ไม่รวมช่องว่างระหว่างช่วง */
  seconds: number;
  parts: { name: string; from: number; to: number; cast: string[]; liked: boolean }[];
};

type Item = PoseRun["parts"][number] & { main: string };

/** ฉากที่พี่กันจำเองแล้วใส่ท่าไว้ ท่าเดียวกันที่ซ้อนกับช่วงที่ติดแล้วไม่นับซ้ำ */
function itemsOf(film: TaggedFilm, scenes: SavedScene[]): Item[] {
  const items: Item[] = film.spans
    .filter((s) => s.kind === "pose")
    .map((s) => ({ name: s.name, main: mainPose(s.name), from: s.from, to: s.to, cast: s.cast, liked: s.liked }));
  for (const s of scenes)
    for (const name of s.poses) {
      const main = mainPose(name);
      if (items.some((i) => i.main === main && i.from < s.to && s.from < i.to)) continue;
      items.push({ name, main, from: s.from, to: s.to, cast: [], liked: s.liked });
    }
  return items.sort((a, b) => a.from - b.from || a.to - b.to);
}

export function runsOf(film: TaggedFilm, scenes: SavedScene[] = []): PoseRun[] {
  const runs: PoseRun[] = [];
  for (const { main, ...part } of itemsOf(film, scenes)) {
    const last = runs.at(-1),
      seconds = part.to - part.from;
    if (last && last.main === main && part.from - last.to <= JOIN_SEC) {
      last.to = Math.max(last.to, part.to);
      last.seconds += seconds;
      last.parts.push(part);
    } else runs.push({ film, main, from: part.from, to: part.to, seconds, parts: [part] });
  }
  return runs;
}

export type PoseSum = {
  main: string;
  /** กี่ครั้ง กี่วินาที ในกี่เรื่อง */
  times: number;
  seconds: number;
  films: number;
  liked: number;
  /** แบบย่อยกับชนิดแยกทุกแบบ นับทุกช่วง มากก่อน */
  forms: { name: string; times: number }[];
  /** เป็นท่าแรกกับท่าสุดท้ายของกี่เรื่อง เฉพาะเรื่องที่กดติดครบแล้ว */
  opens: number;
  closes: number;
  runs: PoseRun[];
};
export type PoseStats = {
  /** เรื่องที่มีท่าอย่างน้อยหนึ่งช่วง กับเรื่องที่กดติดครบแล้ว */
  tagged: number;
  done: number;
  times: number;
  seconds: number;
  /** ครั้งต่อเรื่อง เฉลี่ยเฉพาะเรื่องที่ติดครบ ยังไม่มีเลยเป็น null */
  perFilm: number | null;
  /** ใช้บ่อยก่อน */
  poses: PoseSum[];
  /** ท่าไหนตามหลังท่าไหน กี่ครั้ง มากก่อน */
  next: { from: string; to: string; times: number }[];
};

const byTimes = <T extends { times: number }>(a: T, b: T) => b.times - a.times;

/** scenes ฉากที่จำเองของทุกเรื่อง ไม่ส่งคือไม่นับ */
export function poseStats(films: TaggedFilm[], scenes: SavedScene[] = []): PoseStats {
  const { all, mine } = scenesByFilm(films, scenes),
    sums = new Map<string, PoseSum>(),
    next = new Map<string, { from: string; to: string; times: number }>();
  let tagged = 0,
    done = 0,
    doneTimes = 0;
  const sum = (main: string) => {
    const s = sums.get(main) ?? {
      main,
      times: 0,
      seconds: 0,
      films: 0,
      liked: 0,
      forms: [],
      opens: 0,
      closes: 0,
      runs: [],
    };
    sums.set(main, s);
    return s;
  };
  for (const film of all) {
    const runs = runsOf(film, mine.get(film.key));
    if (film.done) {
      done++;
      doneTimes += runs.length;
    }
    if (!runs.length) continue;
    tagged++;
    for (const main of new Set(runs.map((r) => r.main))) sum(main).films++;
    if (film.done) {
      sum(runs[0]!.main).opens++;
      sum(runs.at(-1)!.main).closes++;
    }
    runs.forEach((run, i) => {
      const s = sum(run.main),
        after = runs[i + 1];
      s.times++;
      s.seconds += run.seconds;
      s.runs.push(run);
      for (const part of run.parts) {
        if (part.liked) s.liked++;
        const form = s.forms.find((f) => f.name === part.name);
        if (form) form.times++;
        else s.forms.push({ name: part.name, times: 1 });
      }
      if (!after || after.main === run.main) return;
      const key = `${run.main}|${after.main}`,
        pair = next.get(key) ?? { from: run.main, to: after.main, times: 0 };
      pair.times++;
      next.set(key, pair);
    });
  }
  const poses = [...sums.values()].sort(byTimes);
  for (const p of poses) p.forms.sort(byTimes);
  return {
    tagged,
    done,
    times: poses.reduce((n, p) => n + p.times, 0),
    seconds: poses.reduce((n, p) => n + p.seconds, 0),
    perFilm: done ? doneTimes / done : null,
    poses,
    next: [...next.values()].sort(byTimes),
  };
}

/** เรื่องที่จำฉากไว้แต่ยังไม่เคยติดในหน้าติดแท็ก */
const bareFilm = ({ movie, title, file, here }: SavedScene): TaggedFilm => ({
  key: `scene:${movie ?? file.path.toLowerCase()}`,
  movie,
  adult: true,
  title,
  file,
  spans: [],
  pins: [],
  cuts: null,
  done: false,
  rev: 0,
  here,
});
/** ทุกเรื่องที่มีท่า กับฉากของแต่ละเรื่อง ต่อด้วยเลขเรื่องก่อน ไม่มีเลขใช้ที่อยู่ไฟล์ */
export function scenesByFilm(films: TaggedFilm[], scenes: SavedScene[]) {
  const all = [...films],
    where = new Map<string, string>();
  for (const f of films) {
    if (f.movie) where.set(f.movie, f.key);
    where.set(f.file.path.toLowerCase(), f.key);
  }
  const mine = new Map<string, SavedScene[]>();
  for (const s of scenes) {
    if (!s.adult || !s.poses.length) continue;
    const path = s.file.path.toLowerCase();
    let key = (s.movie && where.get(s.movie)) || where.get(path);
    if (!key) {
      const film = bareFilm(s);
      all.push(film);
      key = film.key;
      where.set(s.movie ?? path, key);
    }
    mine.set(key, [...(mine.get(key) ?? []), s]);
  }
  return { all, mine };
}

export type ActressPoses = { name: string; times: number; poses: { main: string; times: number }[] };
/** ท่าของนักแสดงแต่ละคน คีย์จาก same (aliasKey ของ actressAlias.ts ชื่อเก่ากับชื่อใหม่เป็นคนเดียว)
    ช่วงที่ไม่ได้เลือกชื่อ ใช้ชื่อของเรื่องได้เฉพาะเรื่องที่เล่นคนเดียว (ข้อ 1.33) */
export function posesByActress(
  stats: PoseStats,
  castOf: (film: TaggedFilm) => string[],
  same: (name: string) => string,
): Map<string, ActressPoses> {
  const out = new Map<string, ActressPoses>();
  for (const p of stats.poses)
    for (const run of p.runs) {
      const whole = castOf(run.film),
        named = run.parts.flatMap((x) => x.cast),
        who = new Map((named.length ? named : whole.length === 1 ? whole : []).map((n) => [same(n), n]));
      for (const [key, name] of who) {
        const one = out.get(key) ?? { name, times: 0, poses: [] },
          pose = one.poses.find((x) => x.main === p.main);
        one.times++;
        if (pose) pose.times++;
        else one.poses.push({ main: p.main, times: 1 });
        out.set(key, one);
      }
    }
  for (const one of out.values()) one.poses.sort(byTimes);
  return out;
}
