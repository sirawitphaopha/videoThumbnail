// ตัดและรวมผ่านคำสั่งของโปรแกรมจริง ครบทุกชนิดภาพกับทุกแบบช่วงที่เคยผิด (แผน encode ชั้น 2.5 · ข้อตกลง 2.5 หัวข้อ 0 กับ 4)
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { probe } from "../check-encode-live/kit.mjs";
import { readSound } from "../lib/sound-clock.mjs";
import { FPS, JOIN_MEDIA } from "../make-test-media/join-files.mjs";
import { copyOf, exactOf, judge } from "./live-truth.mjs";

const PRESETS = JSON.parse(readFileSync("src/lib/encode/data/presets.json", "utf8")),
  /** ชุดที่เร็วสุด เทสเรื่องเฟรมกับเสียง ไม่ใช่ความสวย */
  SPEC = PRESETS.find((p) => p.id === "general-h264-very-fast").spec;

/** เลขเฟรมในไฟล์ [แรก, สุดท้าย] · ใน long คีย์เฟรมอยู่ที่ 0 100 101 240 480 */
const SPANS = {
  long: {
    ตรงคีย์เฟรม: [240, 299],
    กลางกลุ่ม: [300, 419],
    คีย์เฟรมตัวหลังของคู่ที่ชิดกัน: [101, 160],
    คีย์เฟรมตัวหน้าของคู่ที่ชิดกัน: [100, 130],
    ถัดจากคู่ที่ชิดกัน: [102, 150],
    ต้นเรื่อง: [0, 47],
    ท้ายเรื่อง: [700, 719],
    เฟรมเดียว: [500, 500],
  },
  second: { อีกไฟล์ที่ต่อกันได้: [48, 167] },
  hevc: { "x265 ตรงคีย์เฟรม": [96, 143], "x265 กลางกลุ่ม": [110, 150] },
  av1: { "AV1 ตรงคีย์เฟรม": [96, 143], "AV1 กลางกลุ่ม": [110, 150] },
  mute: { "ไม่มีเสียง ไม่มีเฟรม B": [96, 143], "ไม่มีเสียง กลางกลุ่ม": [110, 150] },
};

/** จำฉากทุกช่วงของเรื่องที่ขอ ไม่บอกคือทุกเรื่อง เวลามาจากตารางเฟรมของโปรแกรมเอง คืน { ชื่อช่วง: { id, key, span } } */
export async function remember({ watch, invoke, c, films }, only) {
  const all = {},
    wanted = Object.entries({ ...SPANS, main: { ครบทุกแทร็ก: [300, 437] } });
  for (const [key, spans] of wanted.filter(([key]) => !only || only === key)) {
    const path = films[key],
      movie = await watch(path);
    for (const [name, [a, b]] of Object.entries(spans)) {
      const [from, to] = await c.evaluate(
        `(({ table: x }) => [${a}, ${b + 1}].map((n) => ((x.times[n] ?? x.duration * 1000) + x.base) / 1000 - x.start))(window.__watch())`,
      );
      const { id } = await invoke("scene_add", { path, movie, from, to, frames: [a, b] });
      await invoke("scene_set", { id, change: { name } });
      all[name] = { id, key, span: [a, b] };
    }
  }
  return all;
}
const seconds = (x) => Math.round(x * 1000) / 1000;

export async function fileCases(kit) {
  const { t, invoke, check, films, CLIPS, OUT, TEMP, scenes } = kit,
    /** ไฟล์ที่โปรแกรมบอกว่าทำเสร็จ ในโฟลเดอร์ต้องมีเท่านี้พอดี */
    made = new Set(),
    refused = (work) =>
      work.then(
        () => "",
        (e) => e.message,
      ),
    truthOf = ({ key, span }) => copyOf(JOIN_MEDIA[key], films[key], span);
  /** ไฟล์ถูกทุกด้าน แยกข้อให้รู้ว่าผิดที่ภาพ จังหวะ หรือเสียง */
  function right(name, file, parts, tracks, more) {
    if (!check(`${name} ได้ไฟล์`, !!file && existsSync(file), file)) return null;
    made.add(file);
    const got = judge(file, parts, { tracks, ...more });
    check(`${name} เฟรมครบตรงทุกเลข`, !got.picture.length, got.picture);
    check(`${name} ภาพห่างเท่ากันทุกเฟรม ไม่มีช่องโหว่`, !got.pace.length, got.pace.slice(0, 4));
    if (tracks) check(`${name} เสียงกับภาพคลาดไม่เกินหนึ่งเฟรม มากสุด ${got.worst}`, !got.sound.length, got.sound.slice(0, 4));
    return got;
  }

  // ---------- ตัดแบบไม่เข้ารหัสใหม่
  for (const [name, s] of Object.entries(scenes)) {
    if (s.key === "main") continue;
    const want = truthOf(s),
      [plan] = await invoke("scene_cut_plan", { ids: [s.id] });
    check(
      `${name} บอกก่อนตัดถูก`,
      plan.ok &&
        plan.frames === want.frames &&
        Math.abs(plan.early - want.early) < 0.002 &&
        Math.abs(plan.end - plan.start - want.frames / FPS) < 0.002,
      { บอก: plan, ต้องเป็น: { frames: want.frames, early: seconds(want.early), late: want.late } },
    );
    const file = await invoke("scene_cut", { id: s.id, copy: true, job: null });
    right(name, file.path, [want], JOIN_MEDIA[s.key].audio.length);
    const kept = (await kit.all()).find((x) => x.id === s.id).files;
    check(
      `${name} จดเฟรมต้นทางจริงไว้กับฉาก`,
      kept?.length === 1 &&
        kept[0].path === file.path &&
        kept[0].copy &&
        kept[0].frames.join() === [want.key, want.key + want.frames - 1].join(),
      kept,
    );
  }
  {
    const { id } = scenes["ครบทุกแทร็ก"],
      { path } = await invoke("scene_cut", { id, copy: true, job: null }),
      [was, now] = [films.main, path].map(probe);
    made.add(path);
    check(
      "เสียงกับซับไปครบทุกแทร็ก",
      [was, now].map((p) => [p.audio, p.subs].join()).every((x, _, l) => x === l[0]),
      [now.audio, now.subs],
    );
    check("ปกกับบทไปด้วย", now.cover && now.chapters > 0, [now.cover, now.chapters]);
  }

  // ---------- เข้ารหัสใหม่ ผ่านคิวจริง
  const jobOf = (key, cut, name) => ({ src: films[key], outDir: "", name, spec: SPEC, tracks: [], cut });
  /** เรื่องที่เพิ่งเข้าคิว ทำจนจบ คืนที่อยู่ไฟล์ */
  async function throughQueue(name, send) {
    const had = new Set((await t.ours(TEMP)).map((i) => i.id));
    await send();
    const item = (await t.ours(TEMP)).find((i) => !had.has(i.id));
    if (!check(`${name} เข้าคิว`, !!item)) return null;
    await t.until(async () => !!(await t.ours(TEMP)).find((i) => i.id === item.id)?.source, 30_000);
    await invoke("venc_queue_start", { ids: [item.id] });
    check(`${name} แปลงจบ`, await t.finish(TEMP));
    const end = (await t.ours(TEMP)).find((i) => i.id === item.id);
    if (end?.state !== "done") check(`${name} แปลงสำเร็จ`, false, end?.problem);
    return end?.result?.path;
  }
  for (const name of ["กลางกลุ่ม", "x265 กลางกลุ่ม"]) {
    const { id, key, span } = scenes[name],
      { from, to } = (await kit.all()).find((x) => x.id === id),
      file = await throughQueue(`${name} เข้ารหัสใหม่`, () =>
        invoke("scene_cut", { id, copy: false, job: jobOf(key, [from, to], `ฉากเข้ารหัสใหม่ ${key}`) }),
      );
    right(`${name} เข้ารหัสใหม่`, file, [exactOf(JOIN_MEDIA[key], span)], JOIN_MEDIA[key].audio.length);
  }

  // ---------- รวมแบบต่อตรง ๆ
  const off = (n) => Array.from({ length: n - 1 }, () => ({ fade: 0, curve: "tri" })),
    pick = (names) => names.map((n) => scenes[n]);
  for (const [name, names] of Object.entries({
    สามฉากจากสองไฟล์: ["ตรงคีย์เฟรม", "กลางกลุ่ม", "อีกไฟล์ที่ต่อกันได้"],
    ฉากซ้ำลำดับย้อนเวลา: ["กลางกลุ่ม", "ต้นเรื่อง", "กลางกลุ่ม"],
    ไม่มีเสียงสองฉาก: ["ไม่มีเสียง ไม่มีเฟรม B", "ไม่มีเสียง กลางกลุ่ม"],
  })) {
    const list = pick(names),
      ids = list.map((s) => s.id),
      parts = list.map(truthOf),
      frames = parts.reduce((n, p) => n + p.frames, 0),
      plan = await invoke("scene_join_plan", { ids });
    check(`${name} บอกก่อนรวมถูก`, plan.ok && plan.frames === frames && !plan.why.length, { บอก: plan, เฟรม: frames });
    if (!plan.ok) continue;
    const got = await invoke("scene_join", { ids, copy: true, job: null, joins: off(ids.length), name });
    right(`รวม ${name}`, got.path, parts, JOIN_MEDIA[list[0].key].audio.length);
    const shelf = (await invoke("venc_shelf", { adult: false })).items;
    check(
      `รวม ${name} ขึ้นชั้นไฟล์ที่แปลง`,
      shelf.some((x) => x.path === got.path),
    );
  }

  {
    // คีย์เฟรมแบบ open-gop กลางไฟล์ ต่อแล้วเฟรมสลับตรงรอยต่อ บอกว่าต่อไม่ได้ก็ถูก ต่อแล้วต้องถูกทุกเฟรม
    const list = pick(["x265 ตรงคีย์เฟรม", "x265 กลางกลุ่ม"]),
      ids = list.map((s) => s.id),
      name = "x265 open-gop สองฉาก",
      plan = await invoke("scene_join_plan", { ids });
    if (plan.ok) {
      const { path } = await invoke("scene_join", { ids, copy: true, job: null, joins: off(2), name });
      right(`รวม ${name}`, path, list.map(truthOf), 1);
    } else
      check(
        `รวม ${name} ต่อไม่ได้ บอกเหตุที่ฉากหลัง`,
        plan.why.some((w) => w.id === ids[1] && w.text.length > 10),
        plan.why,
      );
  }

  // ---------- ต่อตรง ๆ ไม่ได้ ต้องบอกครบ ไม่แปลงให้เงียบ ๆ
  {
    const ids = pick(["กลางกลุ่ม", "ไม่มีเสียง กลางกลุ่ม"]).map((s) => s.id),
      plan = await invoke("scene_join_plan", { ids }),
      told = plan.why.map((w) => w.text).join(" ");
    check("ขนาดกับเสียงไม่ตรง บอกครบสองเรื่อง", !plan.ok && /1280/.test(told) && /เสียง/.test(told), plan);
    check("เหตุผลชี้ฉากที่ไม่ตรง", plan.why.length > 0 && plan.why.every((w) => w.id === ids[1]), plan.why);
    const was = readdirSync(OUT).length,
      why = await refused(invoke("scene_join", { ids, copy: true, job: null, joins: off(2), name: "ต้องไม่เกิด" }));
    check("สั่งต่อตรง ๆ ทั้งที่ไม่ได้ ไม่ยอมทำและไม่มีไฟล์", why.length > 5 && readdirSync(OUT).length === was, why);
  }

  // ---------- รวมแบบเข้ารหัสใหม่ ขนาดไม่เท่ากัน ไม่มีเสียงตรงกลาง
  for (const fade of [0, 0.4]) {
    const list = pick(["กลางกลุ่ม", "ไม่มีเสียง กลางกลุ่ม", "อีกไฟล์ที่ต่อกันได้"]),
      ids = list.map((s) => s.id),
      parts = list.map((s) => exactOf(JOIN_MEDIA[s.key], s.span)),
      name = `สองขนาด เบาดัง ${fade} วินาที`,
      file = await throughQueue(name, () =>
        invoke("scene_join", {
          ids,
          copy: false,
          job: jobOf(list[0].key, null, name),
          joins: off(3).map((j) => ({ ...j, fade })),
          name,
        }),
      ),
      got = right(name, file, parts, 1, { fade });
    if (!got) continue;
    const { width, height } = await sizeOf(file);
    check(`${name} ขนาดตามฉากแรก`, width === 1920 && height === 1080, [width, height]);
    const { loud } = readSound(file),
      // ฉากแรกจบตรงนี้ เสียงเต็มอยู่ที่ 0.28
      last = loud(got.seams[0] - 0.02, 0.02),
      usual = loud(got.seams[0] / 2);
    check(
      fade ? `${name} เสียงเบาลงก่อนถึงรอยต่อ` : `${name} ปิดไว้ เสียงดังเท่าเดิมจนถึงรอยต่อ`,
      fade ? last < usual * 0.35 : last > usual * 0.8,
      { ท้ายฉาก: last.toFixed(3), ปกติ: usual.toFixed(3) },
    );
  }

  // ---------- ของที่ทำไม่จบ
  {
    const { id } = scenes["ท้ายเรื่อง"],
      work = refused(invoke("scene_cut", { id: scenes["ครบทุกแทร็ก"].id, copy: true, job: null }));
    await invoke("scene_stop", {});
    const why = await work;
    check("สั่งหยุดแล้วหยุดหรือเสร็จไปก่อน ไม่ค้าง", why === "" || /หยุด/.test(why), why);
    if (!why) for (const f of (await kit.all()).find((s) => s.id === scenes["ครบทุกแทร็ก"].id).files) made.add(f.path);
    const again = await invoke("scene_cut", { id, copy: true, job: null });
    check("หยุดแล้วตัดฉากอื่นต่อได้ ชื่อซ้ำไม่ทับไฟล์เดิม", !made.has(again.path) && existsSync(again.path), again.path);
    made.add(again.path);
  }
  // โฟลเดอร์ละเรื่องเป็นของที่ต้องมี ว่างเมื่อไหร่จึงนับว่าค้าง
  const left = [CLIPS, OUT]
    .flatMap((dir) => readdirSync(dir, { recursive: true }).map((f) => join(dir, f)))
    .filter((f) => (statSync(f).isDirectory() ? !readdirSync(f).length : !made.has(f)));
  check("ไม่มีไฟล์ค้างนอกจากที่บอกว่าเสร็จ", !left.length, left);
  return scenes;
}

const sizeOf = async (file) =>
  (await import("../make-test-media/encode-tools.mjs")).probe(file, "-show_entries", "stream=width,height").streams[0];
