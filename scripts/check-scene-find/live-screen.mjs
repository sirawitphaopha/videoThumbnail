// ค้นแล้วกดไปตรงประโยค ตั้งเป็นฉาก และเล่นตามแท็ก จากหน้าจอของโปรแกรมจริง (แผน encode ชั้น 2.6)
// คำตอบอ่านจากเลขเฟรมที่เผาในไฟล์หนัง กับภาพที่ตัวเล่นวาดอยู่ ไม่เชื่อเลขที่โปรแกรมบอก
import { existsSync } from "node:fs";
import { join } from "node:path";
import { sleep } from "../check-encode-live/guard.mjs";
import { burned } from "../check-scene/live.mjs";
import { readFrames } from "../lib/frame-code.mjs";
import { LIVE_FILMS, WORD, linesOf } from "./live-media.mjs";

const FRAME = 1 / 24,
  TAG = "เทสเล่นตามแท็ก";

export async function screenCases({ c, t, invoke, check, until, films, watch, all, SHOTS, TEMP }) {
  const shows = (css, ms = 15_000) => until(() => t.has(css), ms, 60),
    press = async (css) => {
      if (!(await shows(css))) throw new Error(`ไม่เห็น ${css} บนจอ`);
      await c.click(css);
    },
    open = async (kind, root) => {
      await t.page("scene");
      if (!(await t.has(root))) await press(`[data-sf-open="${kind}"]`);
      if (!(await shows(root))) throw new Error(`เปิดแผง ${kind} แล้วไม่ขึ้น`);
    };
  let shots = 0;
  /** เลขที่เผาในภาพที่ตัวเล่นวาดอยู่ */
  const drawn = async () => {
    const file = join(TEMP, `ภาพจากตัวเล่น-${shots++}.png`);
    await invoke("mpv_dev_shot", { path: file });
    return (await until(async () => existsSync(file), 3000, 15)) ? (readFrames(file)[0] ?? null) : undefined;
  };
  /** เลขของทุกเฟรมที่เห็นระหว่างประโยค ตั้งแต่เฟรมที่ค้างอยู่ตอนประโยคเริ่ม */
  const during = (path, { from, to }) => burned(path, from - FRAME + 0.001, to, TEMP);

  async function searching(key) {
    const film = LIVE_FILMS[key],
      path = films[key];
    await watch(path);
    await open("lines", "[data-sf-lines]");
    await press('[data-sf-scope="movie"]');
    await press("[data-sf-q]");
    // ช่องเดิมมีคำของเรื่องก่อนค้างอยู่ ค้นคำเดิมไม่ต้องพิมพ์ใหม่
    if (!(await c.evaluate(`document.querySelector("[data-sf-q]").value`))) await c.type(WORD);
    const { hits } = await invoke("scene_lines_find", { q: WORD, scope: path, adult: false, limit: 200 }),
      rows = `document.querySelectorAll("[data-sf-hit]").length`;
    check(
      `${film.title} แถวบนจอครบ`,
      await until(async () => (await c.evaluate(rows)) === hits.length, 15_000, 60),
      hits.length,
    );
    await c.shot(join(SHOTS, `ค้น ${film.title}.png`));
    for (const [i, h] of hits.entries()) {
      const frames = during(path, h),
        name = `${film.title} ประโยคที่ ${i + 1}`;
      await press(`[data-sf-hit="${i}"] [data-sf-go]`);
      let real;
      const there = await until(
        async () => !(await invoke("mpv_state")).seeking && (real = await drawn()) === frames[0],
        8000,
        60,
      );
      check(`${name} กดแล้วภาพในตัวเล่นคือเฟรมที่ประโยคเริ่ม`, there, { ภาพ: real, ต้องเป็น: frames[0] });
      const had = (await all()).map((s) => s.id);
      await press(`[data-sf-hit="${i}"] [data-sf-keep]`);
      const made = async () => (await all()).find((s) => !had.includes(s.id));
      if (!check(`${name} ตั้งเป็นฉากแล้วได้ฉากใหม่`, await until(async () => !!(await made()), 8000, 60))) continue;
      const { id, from, to } = await made();
      check(`${name} ฉากมีเฟรมของประโยคครบ ไม่เกิน`, burned(path, from, to, TEMP).join() === frames.join(), [from, to]);
      await invoke("scene_set", { id, change: { tags: [TAG] } });
    }
  }

  /** เรื่องที่ค้นไม่ได้บอกเหตุคนละแบบ ไม่ใช่ไม่พบ */
  async function blind(key, kind) {
    await watch(films[key]);
    await open("lines", "[data-sf-lines]");
    check(`${LIVE_FILMS[key].title} บนจอบอกว่าค้นไม่ได้เพราะอะไร`, await shows(`[data-sf-state="${kind}"]`));
    await c.shot(join(SHOTS, `ค้นไม่ได้ ${kind}.png`));
  }

  /** ภาพที่นิ่งแล้ว · สั่งเปิดเรื่องใหม่ ภาพของเรื่องก่อนยังอยู่บนจออีกครู่หนึ่ง */
  async function settled() {
    let last = null;
    await until(
      async () => {
        const now = (await invoke("mpv_state")).seeking ? null : await drawn(),
          same = now !== null && now === last;
        last = now;
        return same;
      },
      10_000,
      400,
    );
    return last;
  }

  /** เล่นทุกฉากที่เพิ่งตั้ง ถ่ายภาพจากตัวเล่นติดกันจนจบ */
  async function playing() {
    await watch(films.whole);
    await open("tags", "[data-sf-tags]");
    const scenes = (await all()).filter((s) => s.tags.includes(TAG)),
      before = await settled(),
      spans = new Map(scenes.map((s) => [s.id, burned(s.file.path, s.from, s.to, TEMP)]));
    await press(`[data-sf-play="${TAG}"]`);
    const seen = [];
    for (let end = Date.now() + 90_000; Date.now() < end;) {
      const id = await c.evaluate(`document.querySelector("[data-sf-at]")?.dataset.sfAt ?? null`);
      if (!id && seen.length) break;
      if (id) seen.push({ id, number: await drawn() });
      if (seen.length === 3) await c.shot(join(SHOTS, "เล่นตามแท็ก.png"));
      await sleep(20);
    }
    const order = seen.map((x) => x.id).filter((id, i, l) => id !== l[i - 1]);
    check("เล่นครบทุกฉากของแท็ก ไม่ซ้ำ", [...order].sort().join() === [...spans.keys()].sort().join(), order.length);
    // เครื่องแน่นแล้วถ่ายได้น้อย ฉากละภาพก็พอบอกว่าภาพขึ้นจริง
    check(
      "ถ่ายได้ทุกฉาก",
      [...spans.keys()].every((id) => seen.some((x) => x.id === id)),
      seen.length,
    );
    check(
      "ไม่มีภาพดำหรือภาพขาดตลอดการเล่น",
      seen.every((x) => Number.isInteger(x.number)),
      seen.filter((x) => !Number.isInteger(x.number)),
    );
    // ถ่ายภาพช้ากว่าอ่านแถบนิดหนึ่ง ภาพตรงรอยต่อเป็นของฉากก่อนหรือฉากถัดไปได้
    const near = (i) => [seen[i - 1], seen[i], seen[i + 1]].filter(Boolean).map((x) => spans.get(x.id)),
      // ภาพแรกสุดยังเป็นที่เดิมก่อนกดเล่นได้
      stray = seen.filter(
        (x, i) => !(i < 2 && x.number === before) && !near(i).some((f) => x.number >= f[0] && x.number <= f.at(-1) + 2),
      );
    check("ภาพที่เล่นอยู่ในฉากทุกภาพ", !stray.length, stray.slice(0, 6));
    check("เล่นจบแล้วกลับเรื่องเดิมภาพเดิม", await until(async () => (await drawn()) === before, 15_000, 100), before);
  }

  for (const key of Object.keys(LIVE_FILMS).filter((k) => !LIVE_FILMS[k].adult && linesOf(LIVE_FILMS[k]).length))
    await searching(key);
  await blind("picture", "image");
  await blind("silent", "none");
  await playing();
}
