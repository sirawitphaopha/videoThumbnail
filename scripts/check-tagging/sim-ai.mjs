// AI จำลองของหน้าติดแท็ก คำแนะนำ โมเดล และคิว (BUGS ข้อ 1231) · ต่อบน sim.mjs สัญญาเดียวกับ src/lib/api/filmHint.ts
//   open: openAi, sim: { film: "a1", ai: { hints: HINTS } }
// สั่งจากหน้าเว็บทาง window.__ai · hints(id) ที่เก็บไว้ · put(id, ชุด) AI ดูเสร็จ · step(ส่วนที่แก้) งานหน้าคิวเดินไป · calls คำสั่งที่ถูกเรียก
import { DIR, openTagging } from "./sim.mjs";

const span = (id, name, from, to, sure, more = {}) => ({
  id,
  kind: "pose",
  name,
  from,
  to,
  sure,
  unsure: false,
  ...more,
});
export const HINTS = {
  set: { look: 5, hear: "two", sounds: true },
  made: 1,
  spans: [
    span("h1", "Missionary", 1700, 1790, 0.9, { unsure: true }),
    span("h2", "Cowgirl", 1795, 1815, 0.88),
    span("h3", "Doggy Style", 1818, 1829, 0.5),
    span("h4", "Lotus", 3000, 3300, 0.81),
    span("h5", "Blowjob", 1800, 1812, 0.6, { kind: "act" }),
  ],
  marks: [
    { id: "m1", kind: "in", at: 1794, text: "入れるよ", heard: 2 },
    { id: "m2", kind: "climax", at: 1822, text: "イク", heard: 1 },
  ],
  sounds: [
    {
      name: "เสียงจูบ",
      spans: [
        [1500, 1510],
        [1700, 1705],
      ],
    },
  ],
  bare: null,
  gone: [],
};
const GB = 1024 ** 3,
  model = (id, size, state = "have") => ({ id, size, state, share: 0, home: "https://example.test", license: "MIT" });
export const MODELS = [
  model("joytag", 0.35 * GB, "attached"),
  model("whisper", 0.65 * GB),
  model("whisper-cpu", 0.05 * GB, "none"),
  model("anime", 1.5 * GB),
  model("kotoba", 1.5 * GB),
  model("sounds", 0.33 * GB),
];
const DEFAULTS = {
  hints: null,
  broken: null,
  models: MODELS,
  nvidia: true,
  jobs: [],
  running: false,
  waits: null,
  fail: {},
};

/** รันในหน้าเว็บ */
function install(S, dir) {
  const calls = [],
    kept = {},
    idOf = (path) => path.slice(dir.length + 1).replace(/^DEMO-00(\d).*/, "a$1");
  if (S.hints) kept.a1 = { key: "a1", ...S.hints };
  let queue = { jobs: S.jobs, running: S.running, waits: S.waits };
  const tell = (next) => {
    queue = { ...queue, ...next };
    window.__emit("film-hint-queue", queue);
    return queue;
  };
  const models = () => ({ models: S.models, nvidia: S.nvidia }),
    patch = (ids, change) => {
      S.models = S.models.map((m) => (ids.includes(m.id) ? { ...m, ...change } : m));
      window.__emit("film-hint-models", models());
    };
  const answers = {
    filmhint_open: ({ path }) => ({ hints: kept[idOf(path)] ?? null, broken: S.broken }),
    filmhint_settle: ({ path, ids, back }) => {
      const h = kept[idOf(path)];
      h.gone = back ? h.gone.filter((x) => !ids.includes(x)) : [...h.gone, ...ids];
      return null;
    },
    filmhint_guess: ({ paths, set }) => paths.length * ((set.look ? 3600 / set.look : 0) + (set.hear ? 600 : 0)),
    filmhint_queue: () => queue,
    filmhint_add: ({ films, set }) =>
      tell({
        jobs: [
          ...queue.jobs,
          ...films
            .filter((f) => !queue.jobs.some((j) => j.path === f.path && j.state !== "done" && j.state !== "failed"))
            .map((f) => ({
              ...f,
              id: `j-${idOf(f.path)}`,
              title: f.path.slice(dir.length + 1).replace(".mkv", ""),
              set,
              state: "wait",
              step: null,
              share: 0,
              left: null,
              why: null,
            })),
        ],
      }),
    filmhint_drop: ({ ids }) => tell({ jobs: queue.jobs.filter((j) => !ids.includes(j.id)) }),
    filmhint_run: ({ on }) => tell({ running: on }),
    filmhint_models: models,
    filmhint_get: ({ ids }) => patch(ids, { state: "getting", share: 0.25 }),
    filmhint_get_stop: () =>
      patch(
        S.models.filter((m) => m.state === "getting").map((m) => m.id),
        { state: "none" },
      ),
    filmhint_forget: ({ id }) => patch([id], { state: "none", share: 0 }),
  };
  window.__simMore = {
    ...window.__simMore,
    ...Object.fromEntries(
      Object.entries(answers).map(([name, run]) => [
        name,
        async (args) => {
          calls.push([name, args]);
          if (S.fail[name]) throw S.fail[name];
          return structuredClone(run(args) ?? null);
        },
      ]),
    ),
  };
  window.__ai = {
    calls,
    hints: (id) => structuredClone(kept[id] ?? null),
    put(id, hints) {
      kept[id] = { key: id, ...hints };
      window.__emit("film-hints", `${dir}\\DEMO-00${id.slice(1)}.mkv`);
    },
    step: (change, more = {}) => tell({ ...more, jobs: queue.jobs.map((j, i) => (i === 0 ? { ...j, ...change } : j)) }),
    ready: (ids) => patch(ids, { state: "have", share: 0 }),
  };
}

export async function openAi(page, { ai = {}, ...options }) {
  await page.addInitScript({
    content: `(${install})(${JSON.stringify({ ...DEFAULTS, ...ai })}, ${JSON.stringify(DIR)})`,
  });
  await openTagging(page, options);
}
