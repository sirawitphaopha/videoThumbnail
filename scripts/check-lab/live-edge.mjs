// กรณีขอบของห้องลองค่าในโปรแกรมจริง หยุดกลางทาง ระดับที่ล้ม ค่าที่ไม่ยอมเริ่ม ไฟล์ที่ตัดขอบดำ และ HDR (แผน encode ชั้น 4.2)
import { existsSync } from "node:fs";
import { basename } from "node:path";
import { pids, pidsOf } from "./live-media.mjs";

const THAI = /[ก-๙]/;

/** ช่องแรกเร็วมาก ช่องที่สองช้ามาก หยุดระหว่างช่องที่สองแล้ว ffmpeg ต้องจบเพราะโดนหยุด ไม่ใช่เพราะเข้ารหัสฉากเสร็จพอดี */
const SPEEDS = ["ultrafast", "placebo", "veryslow", "slower", "slow"],
  STOP_MS = 4000;

/** หยุดหลังช่องแรกเสร็จ ผลที่ได้แล้วยังอยู่ ไม่เหลือโปรเซส */
export async function stopped(w) {
  const { check, invoke, until } = w,
    seen = (await w.heard()).length,
    news = async () => (await w.heard()).slice(seen),
    has = (value, state) => async () => (await news()).some((h) => h.cell.value === value && h.cell.state === state),
    work = w.run([], { vary: { field: "params.preset", values: SPEEDS } }).then(
      () => null,
      (e) => e,
    );
  check("ช่องแรกเสร็จก่อนสั่งหยุด", await until(has("ultrafast", "done"), 180_000));
  await until(has("placebo", "work"), 20_000);
  let ours = [];
  check(
    "ช่องที่สองกำลังเข้ารหัสอยู่ตอนสั่งหยุด",
    await until(async () => (ours = pidsOf(basename(w.TEMP))).length > 0, 20_000, 50),
  );
  const { id } = (await news())[0],
    from = Date.now();
  await invoke("lab_stop", { id });
  const left = () => pids().filter((p) => ours.includes(p)),
    gone = await until(async () => !left().length, STOP_MS, 50);
  check("หยุดแล้ว ffmpeg จบทันที ไม่รอเข้ารหัสฉากให้เสร็จ", gone, { ยังรันอยู่: left(), ผ่านไป: Date.now() - from });
  const end = await w.patient("หยุดห้องลอง", work);
  check("หยุดแล้วบอกว่าหยุด ไม่ใช่พัง", /cancelled/.test(end?.message ?? ""), end?.message);
  const list = await news(),
    states = Object.fromEntries(list.map((h) => [h.cell.value, h.cell.state]));
  check(
    "ช่องที่กำลังทำเป็นหยุด ช่องหลังจากนั้นไม่ได้เริ่ม",
    states.ultrafast === "done" && states.placebo === "stop" && Object.keys(states).length === 2,
    states,
  );
  const { shots } = list.findLast((h) => h.cell.value === "ultrafast").cell;
  check(
    "ภาพกับไฟล์ลองของช่องที่เสร็จยังเปิดได้",
    shots.length > 0 && shots.every((s) => existsSync(s.file) && existsSync(s.path)),
    shots.map((s) => s.file),
  );
  await invoke("lab_stop", { id, clear: true });
}

/** ระดับเดียวล้ม ระดับอื่นทำต่อ · ค่าที่ไม่ยอมเริ่มบอกเหตุผล */
export async function failed(w) {
  const { check } = w,
    { cells, ask } = await w.run(["23", "99", "30"], { scores: [] }),
    [a, bad, b] = cells;
  check(
    "ระดับที่ล้มบอกเหตุผลเป็นภาษาไทย ไม่มีเลข",
    bad.state === "fail" && THAI.test(bad.why) && !bad.whole && !bad.shots.length,
    bad,
  );
  check(
    "ระดับอื่นทำต่อจนเสร็จ",
    a.state === "done" && b.state === "done",
    cells.map((c) => c.state),
  );
  check("ไม่ขอคะแนนก็ลองได้", !a.scores.length && a.shots.length > 0);
  await w.invoke("lab_stop", { id: ask.id, clear: true });
  for (const [name, values] of [
    ["เกินห้าค่า", ["18", "19", "20", "21", "22", "23"]],
    ["ค่าซ้ำกัน", ["20", "20"]],
    ["ไม่ใส่ค่า", []],
  ]) {
    const why = await w.refused(w.run(values));
    check(`${name} ไม่ยอมเริ่มและบอกเหตุผล`, THAI.test(why), why || "เริ่มได้");
  }
}

/** ไฟล์ใหม่ตัดขอบดำออก วัดเฉพาะส่วนที่มีภาพทั้งคู่ */
export async function cropped(w) {
  const { check, media } = w,
    { path, crop } = media.edges,
    scenes = await w.invoke("lab_scenes", { path }),
    job = { src: path, outDir: "", name: "", spec: w.specFor(20), tracks: [], cut: null, crop, burn: null, zones: [] },
    { cells, ask } = await w.run(["20", "34"], { path, scenes, job }),
    [good, bad] = cells.map((c) => c.scores.map((s) => s.mean));
  check(
    "ตัดขอบดำแล้วยังวัดได้ทุกแบบ",
    cells.every((c) => c.state === "done" && c.scores.every((s) => s.mean !== null)),
    cells.map((c) => [c.why, ...c.scores.map((s) => s.why)]),
  );
  check("คะแนนไม่ตกเพราะขอบที่หายไป", good[0] > 60 && good[1] > 75, { ssimulacra2: good[0], vmaf: good[1] });
  check(
    "crf สูงกว่ายังได้คะแนนต่ำกว่า",
    good.every((v, i) => v > bad[i]),
    [good, bad],
  );
  const { width, height } = cells[0].shots[0];
  check("ไฟล์ลองตัดขอบจริง", width === media.edges.width && height === media.edges.height, [width, height]);
  await w.invoke("lab_stop", { id: ask.id, clear: true });
}

/** วัดได้ต้องเรียงถูก วัดไม่ได้ต้องบอก ห้ามให้เลขที่ไม่มีความหมาย */
export async function highRange(w) {
  const { check, media } = w,
    { path } = media.hdr10,
    scenes = (await w.invoke("lab_scenes", { path })).slice(0, 1),
    spec = w.specFor(20);
  Object.assign(spec.video, { encoder: "x265", bits: 10, params: { preset: "superfast" } });
  spec.container = "mkv";
  const { cells, ask } = await w.run(["18", "36"], { path, scenes, spec });
  check(
    "ลองกับหนัง HDR ได้",
    cells.every((c) => c.state === "done"),
    cells.map((c) => [c.state, c.why]),
  );
  for (const [n, kind] of ask.scores.entries()) {
    const [a, b] = cells.map((c) => c.scores[n]);
    check(
      `HDR ${kind} ได้คะแนนที่เรียงถูก หรือบอกว่าวัดไม่ได้เพราะอะไร`,
      a.mean === null ? THAI.test(a.why) : a.mean > b.mean && a.mean > 60 && a.mean <= 100,
      [a, b].map((s) => [s.mean, s.why]),
    );
  }
  await w.invoke("lab_stop", { id: ask.id, clear: true });
}
