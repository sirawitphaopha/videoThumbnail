// ห้องลองค่ากับคะแนนผ่านคำสั่งของโปรแกรม ลอง crf ห้าระดับแล้วแปลงทั้งไฟล์จริงเทียบขนาด (แผน encode ชั้น 4.2 · ข้อตกลง 4.2 หัวข้อ 3)
// 🔴 คำตอบที่ถูกมาจากไฟล์หนังกับ ffmpeg ที่แนบ (live-media.mjs) ไม่เชื่อที่โปรแกรมบอก · รูปคำตอบอยู่ต้นไฟล์ 4.2-ตัวตรวจ.md
import { existsSync, linkSync, statSync } from "node:fs";
import { join } from "node:path";
import { readFrames } from "../lib/frame-code.mjs";
import { FPS, PRESET, lengthOf, looks, low1Of, meanOf, rankOf, vmafOf } from "./live-media.mjs";
import { cropped, failed, highRange, stopped } from "./live-edge.mjs";
import { wholeScore } from "./live-whole.mjs";

export const LEVELS = ["18", "23", "28", "33", "38"];
const GB = (n) => `${(n / 2 ** 20).toFixed(1)} MB`;
/** ลดลงหรือเพิ่มขึ้นทุกขั้น */
export const falling = (list) => list.slice(1).every((v, i) => v < list[i]);

/** สามฉากที่โปรแกรมเลือก เทียบกับภาพจริงทั้งเรื่อง */
async function pickScenes(w) {
  const { check, film } = w,
    scenes = await w.scenes(),
    long = lengthOf(film);
  check("ได้สามฉาก มืด เร็ว ไล่สี", scenes.map((s) => s.why).join() === "dark,fast,flat", scenes);
  check(
    "ฉากอยู่ในเรื่อง ยาวไม่เกินสี่วินาที ไม่ซ้อนกัน",
    scenes.every((s) => s.from >= 0 && s.to <= long + 0.05 && s.to > s.from && s.to - s.from < 4.05) &&
      scenes.toSorted((a, b) => a.from - b.from).every((s, i, all) => !i || s.from >= all[i - 1].to - 0.01),
    scenes,
  );
  const off = (t) => Math.abs(t * FPS - Math.round(t * FPS)) / FPS;
  check(
    "ฉากเริ่มกับจบตรงขอบเฟรม",
    scenes.every((s) => off(s.from) < 0.002 && off(s.to) < 0.002),
    scenes,
  );
  const frames = await looks(film),
    [dark, fast, flat] = scenes,
    rank = (key, s) => (s ? rankOf(frames, key, s) : 1);
  check("ฉากมืดมืดจริง อยู่ในหนึ่งในสี่ที่มืดสุดของเรื่อง", rank("light", dark) <= 0.25, rank("light", dark));
  check("ฉากเร็วเคลื่อนไหวจริง อยู่ในหนึ่งในสี่ที่ขยับมากสุด", rank("move", fast) >= 0.7, rank("move", fast));
  check("ฉากไล่สีเรียบกว่าครึ่งหนึ่งของเรื่อง", rank("detail", flat) <= 0.5, rank("detail", flat));
}

/** ลองห้าระดับ ผลมาทีละช่อง ภาพถูกเฟรม คะแนนเรียงตามค่า */
async function fiveLevels(w) {
  const { check, film, TEMP } = w,
    { ask, cells, heard } = await w.five();
  check(
    "ครบห้าช่อง เรียงตามที่สั่ง ทุกช่องเสร็จ",
    cells.map((c) => `${c.value} ${c.state}`).join() === LEVELS.map((v) => `${v} done`).join(),
    cells.map((c) => [c.value, c.state, c.why]),
  );
  const order = heard.map((h) => `${h.cell.value} ${h.cell.state}`),
    ends = LEVELS.map((v) => order.indexOf(`${v} done`)),
    starts = LEVELS.map((v) => order.indexOf(`${v} work`));
  check(
    "ผลมาทีละช่องระหว่างทำ ช่องก่อนหน้าเสร็จแล้วจึงเริ่มช่องถัดไป",
    ends.every((e, i) => starts[i] >= 0 && e > starts[i] && (!i || starts[i] > ends[i - 1])) &&
      heard[ends.at(-1)].at - heard[ends[0]].at > 200,
    order,
  );
  const last = LEVELS.map((v) => heard.findLast((h) => h.cell.value === v)?.cell);
  check("ก้อนสุดท้ายของแต่ละช่องตรงกับคำตอบตอนจบ", JSON.stringify(last) === JSON.stringify(cells));
  check(
    "crf มากขึ้น ขนาดที่ลองกับที่คาดเล็กลงทุกขั้น",
    falling(cells.map((c) => c.bytes)) && falling(cells.map((c) => c.whole.bytes)),
    cells.map((c) => [GB(c.bytes), GB(c.whole.bytes)]),
  );
  check(
    "ช่วงที่คาดครอบค่ากลาง และบอกเวลากับความเร็ว",
    cells.every((c) => c.whole.low <= c.whole.bytes && c.whole.bytes <= c.whole.high && c.seconds > 0 && c.fps > 0),
  );
  for (const [n, kind] of ask.scores.entries()) {
    const list = cells.map((c) => c.scores[n]);
    check(
      `${kind} อยู่ในช่องของตัวเอง crf มากขึ้นคะแนนต่ำลงทุกขั้น`,
      list.every((s) => s?.kind === kind && !s.why) && falling(list.map((s) => s.mean)),
      list.map((s) => s && [s.kind, s.mean, s.why]),
    );
    check(
      `${kind} เฉลี่ย ร้อยละหนึ่ง และต่ำสุด เรียงกันถูก จุดแย่สุดอยู่ในฉากที่ลอง`,
      list.every(
        (s) =>
          s.mean <= 100 &&
          s.low1 <= s.mean &&
          s.min <= s.low1 + 0.001 &&
          s.worst[0].value === s.min &&
          s.worst.every((x) => ask.scenes.some((a) => x.at >= a.from - 0.01 && x.at < a.to)),
      ),
      list,
    );
  }
  const { from } = ask.scenes[0],
    wrong = [];
  for (const c of cells)
    for (const [i, shot] of c.shots.entries()) {
      const [seen] = existsSync(shot.file) ? readFrames(shot.file) : ["ไม่มีไฟล์"],
        want = Math.round((ask.scenes[i].from + shot.pts) * FPS);
      if (seen !== want) wrong.push([c.value, i, seen, want]);
    }
  check(
    "ภาพทุกช่องเป็นเฟรมเดียวกันของฉากนั้น อ่านจากเลขที่เผาในภาพ",
    !wrong.length && cells.every((c) => c.shots.length === ask.scenes.length),
    wrong,
  );

  // วัดเองด้วย ffmpeg จากไฟล์ลองที่โปรแกรมทำ ช่องกลางช่องเดียวพอ
  const cell = cells[2],
    mine = [];
  for (const [i, s] of ask.scenes.entries())
    mine.push(...(await vmafOf(film, cell.shots[i].path, { from: s.from, seconds: s.to - s.from, temp: TEMP })));
  const got = cell.scores.find((s) => s.kind === "vmaf");
  check(
    "VMAF ตรงกับที่ ffmpeg วัดเอง ทั้งค่าเฉลี่ยและร้อยละหนึ่งที่แย่สุด",
    Math.abs(got.mean - meanOf(mine)) < 0.6 && Math.abs(got.low1 - low1Of(mine)) < 1.5,
    { โปรแกรม: [got.mean, got.low1], วัดเอง: [meanOf(mine), low1Of(mine)], เริ่มที่: from },
  );
  check("จำนวนเฟรมที่วัดไม่เกินที่มีในฉาก", got.frames > 0 && got.frames <= mine.length, [got.frames, mine.length]);
}

/** 🔴 แปลงทั้งไฟล์ด้วยค่าทั้งห้าในคิวจริง ขนาดที่ได้ต้องอยู่ในช่วงที่ห้องลองบอก */
async function wholeSizes(w) {
  const { check } = w,
    { cells } = await w.five(),
    made = await w.wholes();
  for (const [i, item] of made.entries()) {
    const { whole, value } = cells[i],
      real = item.result && existsSync(item.result.path) ? statSync(item.result.path).size : 0;
    check(`crf ${value} ขนาดจริงของทั้งไฟล์อยู่ในช่วงที่คาด`, real >= whole.low && real <= whole.high, {
      จริง: GB(real),
      คาด: GB(whole.bytes),
      ช่วง: [GB(whole.low), GB(whole.high)],
      สภาพ: item.state,
      เพราะ: item.problem,
    });
    console.log(
      `  crf ${value} จริง ${GB(real)} คาด ${GB(whole.bytes)} คลาด ${((whole.bytes / real - 1) * 100).toFixed(1)}%`,
    );
  }
}

/** ปิดห้องแล้วไม่เหลือไฟล์ */
async function cleared(w) {
  // ห้องใหม่ลบของห้องก่อน จึงต้องเปิดห้องของกรณีนี้เอง
  const { ask, cells } = await w.run(["30", "40"], { scores: [] }),
    files = cells.flatMap((c) => c.shots.flatMap((s) => [s.path, s.file]));
  w.check(
    "ก่อนปิดไฟล์ลองกับภาพยังเปิดได้ครบ",
    files.every((f) => existsSync(f)),
    files.filter((f) => !existsSync(f)),
  );
  await w.invoke("lab_stop", { id: ask.id, clear: true });
  const left = () => files.filter((f) => existsSync(f));
  w.check("ปิดแล้วไฟล์ลองกับภาพหายครบ", await w.until(async () => !left().length, 15_000), left());
}

const GROUPS = {
  ฉาก: pickScenes,
  ห้าระดับ: fiveLevels,
  ขนาดทั้งไฟล์: wholeSizes,
  คะแนนทั้งไฟล์: wholeScore,
  หยุด: stopped,
  ระดับล้ม: failed,
  ตัดขอบดำ: cropped,
  HDR: highRange,
  ล้างไฟล์: cleared,
};

/** ของที่ทุกกรณีใช้ร่วมกัน · ห้าระดับกับการแปลงทั้งไฟล์ทำครั้งเดียวแล้วจำไว้ */
function tools(k) {
  const { invoke, film, TEMP } = k,
    once = (make) => {
      let made = null;
      return () => (made ??= make());
    };
  let serial = 0;
  const specFor = (crf) => {
    const spec = structuredClone(PRESET.spec);
    spec.video.rate = { ...spec.video.rate, mode: "crf", crf: Number(crf) };
    return spec;
  };
  const scenes = once(() => invoke("lab_scenes", { path: film }));
  /** สั่งลอง คืนสิ่งที่ส่ง คำตอบ กับเหตุการณ์ที่ได้ยินระหว่างทำ · more แก้ค่าที่ส่ง */
  const run = async (values, more = {}) => {
    const ask = {
        id: `ตรวจ-${process.pid}-${++serial}`,
        path: film,
        spec: specFor(23),
        vary: { field: "rate.crf", values },
        scenes: more.scenes ?? (await scenes()),
        scores: ["ssimulacra2", "vmaf"],
        job: null,
        ...more,
      },
      cells = await k.patient("ห้องลองค่า", invoke("lab_run", ask));
    return { ask, cells, heard: (await k.heard()).filter((h) => h.id === ask.id) };
  };
  const refused = (work) =>
    work.then(
      () => "",
      (e) => e.message,
    );
  /** แปลงทั้งไฟล์ห้าค่า หนังเรื่องเดียวกันใส่คิวซ้ำไม่ได้ จึงทำชื่อใหม่ชี้ไปที่ไฟล์เดิม ไม่กินที่เพิ่ม */
  const wholes = once(async () => {
    const ids = [];
    for (const crf of LEVELS) {
      const path = join(TEMP, `ห้องลอง crf ${crf}.mkv`);
      linkSync(film, path);
      ids.push(
        ...(await invoke("venc_queue_add", {
          files: [{ path }],
          spec: specFor(crf),
          preset: "",
          presetName: "ตัวตรวจ",
        })),
      );
    }
    const items = async () => {
      const all = (await invoke("venc_queue")).items;
      return ids.map((id) => all.find((i) => i.id === id));
    };
    await k.until(async () => (await items()).every((i) => i.source || i.bad), 30_000);
    await invoke("venc_queue_start", { ids });
    if (!(await k.finish())) throw new Error("คิวค้างเกินสามนาทีโดยไม่มีไฟล์ไหนโตขึ้น");
    return items();
  });
  return { ...k, specFor, scenes, run, refused, wholes, five: once(() => run(LEVELS)) };
}

/** k คือ { invoke, check, until, finish, patient, heard, film, media, TEMP, OUT } ของโปรแกรมจริงหรือของตัวแทน · only ชื่อกรณี */
export async function runCases(k, only) {
  const w = tools(k);
  for (const [name, run] of Object.entries(GROUPS).filter(([n]) => !only || n === only)) {
    console.log(`\n── ${name}`);
    await run(w).catch((e) => k.check(`${name} ทำจนจบ`, false, e.message.slice(0, 400)));
  }
  return w;
}
