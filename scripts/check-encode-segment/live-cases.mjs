// กรณีของการแบ่งท่อนในโปรแกรมจริง (แผน encode ชั้น 5.1 · ข้อตกลง 5.1 หัวข้อ 3 กับ 4)
// 🔴 คำตอบที่ถูกคือไฟล์ที่ทำรวดเดียวกับเลขที่เผาในภาพ (live-media.mjs) และไฟล์ที่มีจริงบนดิสก์ ไม่เชื่อที่โปรแกรมบอก
import { existsSync, linkSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { PRESET } from "../check-lab/live-media.mjs";
import { pairWrong } from "./live-media.mjs";

const THAI = /[ก-๙]/;

/** ท่อนที่อยู่บนดิสก์ตอนนี้ [{ dir, files: { ชื่อ: "ขนาด เวลาที่เขียน" }, bytes }] โฟลเดอร์ไหนมี segments.json คือของแบ่งท่อน */
export const keptOnDisk = (root) =>
  readdirSync(root, { recursive: true })
    .filter((f) => f.endsWith("segments.json"))
    .map((f) => {
      const dir = dirname(join(root, f)),
        files = readdirSync(dir)
          .filter((n) => n !== "segments.json" && statSync(join(dir, n)).isFile())
          .map((n) => [n, statSync(join(dir, n))]);
      return {
        dir,
        files: Object.fromEntries(files.map(([n, s]) => [n, `${s.size} ${s.mtimeMs}`])),
        bytes: files.reduce((sum, [, s]) => sum + s.size, 0),
      };
    });

/** k คือ { invoke, check, until, finish, heard, film, count, TEMP, OUT, look } · heard(id) สรุปความคืบหน้าของเรื่องนั้น */
export function tools(k) {
  const { invoke, check, until } = k;
  /** slow ช้าพอให้หยุดกลางท่อนที่สองทัน */
  const specOf = (preset) => {
    const spec = structuredClone(PRESET.spec);
    spec.container = "mkv";
    spec.audio.mode = "copy";
    spec.video.params = { preset };
    return spec;
  };
  const item = async (id) => (await invoke("venc_queue")).items.find((i) => i.id === id);
  /** ใส่คิวแล้วรออ่านไฟล์จบ · หนังเดียวกันใส่ซ้ำไม่ได้ ทำชื่อใหม่ชี้ไปไฟล์เดิม ไม่กินที่เพิ่ม */
  const add = async (name, segments, preset) => {
    const path = join(k.TEMP, `${name}.mkv`);
    if (!existsSync(path)) linkSync(k.film, path);
    const [id] = await invoke("venc_queue_add", {
      files: [{ path }],
      spec: specOf(preset),
      preset: "",
      presetName: "ตัวตรวจ",
    });
    await invoke("venc_queue_set", { ids: [id], segments });
    if (!(await until(async () => !!(await item(id))?.source, 30_000))) throw new Error(`${name} อ่านไฟล์ไม่จบ`);
    return id;
  };
  const run = async (id) => {
    await invoke("venc_queue_start", { ids: [id] });
    if (!(await k.finish())) throw new Error("คิวค้างเกินสามนาทีโดยไม่คืบหน้า");
    return item(id);
  };
  /** เริ่มแล้วรอจนมีท่อนที่เสร็จ และอีกท่อนทำไปแล้วเกินสองในสิบ คืนท่อนตอนนั้น */
  const middle = async (id) => {
    // ของรอบก่อนยังจดอยู่ ไม่ลืมก่อนแล้วนึกว่าถึงกลางท่อนตั้งแต่ยังไม่เริ่ม
    await k.forget(id);
    await invoke("venc_queue_start", { ids: [id] });
    const ready = await until(
      async () => {
        const rows = (await k.heard(id)).last?.rows ?? [];
        return rows.some((r) => r.state === "done") && rows.some((r) => r.state === "run" && r.at > r.frames * 0.2);
      },
      600_000,
      100,
    );
    if (!ready) throw new Error("รอจนกลางท่อนที่สองไม่ได้ เรื่องอาจจบก่อน หรือไม่ได้แบ่ง");
    return (await k.heard(id)).last.rows;
  };
  const stop = async (id) => {
    await invoke("venc_queue_stop", { id });
    if (!(await until(async () => (await item(id)).state === "stop", 30_000))) throw new Error("สั่งหยุดแล้วไม่หยุด");
    return item(id);
  };
  /** เรื่องที่หยุดค้าง สิ่งที่โปรแกรมบอกตรงกับที่มีบนดิสก์ */
  const keptRight = async (name, id, atLeast) => {
    const { segments } = await item(id),
      disk = keptOnDisk(k.OUT);
    check(`${name} ท่อนที่เสร็จยังอยู่บนดิสก์ในโฟลเดอร์ที่มี segments.json`, disk.length === 1, disk);
    check(
      `${name} โปรแกรมบอกจำนวนท่อนที่เก็บไว้`,
      segments?.done >= atLeast &&
        segments.done < segments.total &&
        Object.keys(disk[0]?.files ?? {}).length >= segments.done,
      { segments, อย่างน้อย: atLeast, บนดิสก์: Object.keys(disk[0]?.files ?? {}) },
    );
    check(
      `${name} ขนาดที่บอกไม่เกินที่มีจริง และไม่เป็นศูนย์`,
      segments?.bytes > 0 && segments.bytes <= (disk[0]?.bytes ?? 0) * 1.01 + 4096,
      [segments?.bytes, disk[0]?.bytes],
    );
    return { segments, disk: disk[0] };
  };
  /** ทำต่อจนจบแล้วเทียบกับไฟล์ที่ทำรวดเดียว */
  const resume = async (name, id, had, once) => {
    await k.forget(id);
    if ((await item(id)).state !== "wait") await invoke("venc_queue_retry", { ids: [id] });
    const done = await run(id),
      { first } = await k.heard(id);
    check(
      `${name} เริ่มจากท่อนที่ยังไม่เสร็จ ไม่ทำท่อนเดิมซ้ำ`,
      first?.rows.filter((r) => r.state === "done").length >= had.done && first.rows.length === had.total,
      { ท่อนแรกที่เห็น: first?.rows.map((r) => r.state), เก็บไว้: had },
    );
    whole(name, done, once);
    return done;
  };
  /** ไฟล์ที่แบ่งท่อนครบทุกเฟรม ท่อนหายหมด */
  const whole = (name, done, once) => {
    if (!check(`${name} แปลงเสร็จ`, done.state === "done", done.problem ?? done.state)) return;
    const wrong = pairWrong(done.result.path, once, k.count);
    check(`${name} เฟรมครบเรียงถูก เวลาและแทร็กเท่าทำรวดเดียว`, !wrong.length, wrong);
    check(`${name} ไม่เหลือท่อนบนดิสก์`, !keptOnDisk(k.OUT).length, keptOnDisk(k.OUT));
    const size = (f) => statSync(f).size;
    console.log(`  ขนาดเทียบทำรวดเดียว ${((size(done.result.path) / size(once) - 1) * 100).toFixed(2)}%`);
  };
  return { ...k, specOf, item, add, run, middle, stop, keptRight, resume, whole };
}

/** ตอบได้ว่าเรื่องไหนแบ่งได้ เพราะอะไรถึงไม่ได้ */
async function plans(w) {
  const { check, invoke } = w,
    id = await w.add("ถาม", "on", "veryfast"),
    { job } = await w.item(id),
    ask = (more, video = {}) =>
      invoke("venc_segments", {
        job: { ...job, ...more, spec: { ...job.spec, video: { ...job.spec.video, ...video } } },
      });
  check("งานในคิวจำวิธีแบ่งท่อนไว้ที่เรื่อง ไม่ใช่ในชุด", job.segments === "on" && !("segments" in job.spec), job.segments);
  const on = await ask({}),
    off = await ask({ segments: "off" }),
    auto = await ask({ segments: "auto" });
  check("สั่งเปิด บอกว่าจะแบ่งและทำพร้อมกันกี่ท่อน", on.can && on.on && on.together >= 1, on);
  check("สั่งปิด ไม่แบ่ง", off.can && !off.on, off);
  check("อัตโนมัติกับเรื่องสั้น ไม่แบ่งและบอกเหตุ", auto.can && !auto.on && THAI.test(auto.why), auto);
  for (const [name, video] of [
    ["การ์ดจอ", { encoder: "hevc_nvenc", params: {} }],
    ["จำกัดขนาดไฟล์", { rate: { ...job.spec.video.rate, mode: "size", sizeMb: 50 } }],
    ["บิตเรตสองรอบ", { rate: { ...job.spec.video.rate, mode: "bitrate", kbps: 2000, passes: 2 } }],
  ]) {
    const no = await ask({}, video);
    check(`${name} แบ่งไม่ได้และบอกเหตุ`, !no.can && !no.on && THAI.test(no.why), no);
  }
  await invoke("venc_queue_remove", { ids: [id] });
}

/** หยุดกลางท่อนที่สองแล้วทำต่อ เทียบกับทำรวดเดียว */
async function stopAndGo(w) {
  const { check } = w,
    once = await w.once();
  const id = await w.add("แบ่งท่อน", "on", "slow"),
    rows = await w.middle(id),
    done = rows.filter((r) => r.state === "done").length;
  check(
    "จำนวนเฟรมของทุกท่อนรวมกันเท่าทั้งเรื่อง",
    rows.reduce((n, r) => n + r.frames, 0) === w.count,
    rows.map((r) => r.frames),
  );
  await w.look("กำลังทำ", id);
  await w.stop(id);
  const { segments } = await w.keptRight("หยุดกลางท่อน", id, done);
  await w.look("หยุดแล้ว", id);
  await w.resume("ทำต่อ", id, segments, once);
}

/** ลบท่อน แก้ค่าของภาพ และเอาออกจากคิว ไม่เหลือไฟล์ค้าง */
async function cleanUp(w) {
  const { check, invoke } = w,
    id = await w.add("ลบท่อน", "on", "medium"),
    none = () => !keptOnDisk(w.OUT).length;
  await w.middle(id);
  await w.stop(id);
  await w.keptRight("ก่อนลบ", id, 1);
  await invoke("venc_segments_drop", { id });
  const left = await w.item(id);
  check("สั่งลบแล้วท่อนหายจากดิสก์ เรื่องยังอยู่ในคิว", none() && !!left && !left.segments, [keptOnDisk(w.OUT), left?.segments]);

  await invoke("venc_queue_retry", { ids: [id] });
  await w.middle(id);
  await w.stop(id);
  await invoke("venc_queue_set", { ids: [id], segments: "on" });
  check("ตั้งวิธีแบ่งซ้ำค่าเดิม ท่อนยังอยู่", !!(await w.item(id)).segments && !none(), (await w.item(id)).segments);
  // แก้ค่าแล้วท่อนเก่าอยู่ครบทุกไบต์ แก้กลับแล้วทำต่อได้ เริ่มใหม่ด้วยค่าใหม่แล้วชุดเก่ายังอยู่ข้าง ๆ จนไฟล์ใหม่ผ่าน (AUDIT encode ข้อ 106)
  const { spec } = (await w.item(id)).job,
    before = keptOnDisk(w.OUT)[0]?.files,
    other = structuredClone(spec);
  other.video.rate.crf += 3;
  const set = async (s) => {
    await invoke("venc_queue_set", { ids: [id], spec: s });
    return (await w.item(id)).segments;
  };
  const stale = await set(other);
  check(
    "แก้ค่าของภาพแล้วบอกว่าทำต่อไม่ได้ ท่อนเดิมอยู่ครบ",
    /แก้ค่าของภาพ/.test(stale?.stale) && isDeepStrictEqual(keptOnDisk(w.OUT)[0]?.files, before),
    [stale, keptOnDisk(w.OUT)],
  );
  await w.look("ทำต่อไม่ได้", id);
  const back = await set(spec);
  check("แก้กลับแล้วทำต่อได้", !!back && !back.stale, back);
  await set(other);
  await invoke("venc_queue_retry", { ids: [id] });
  await w.middle(id);
  await w.stop(id);
  const again = (await w.item(id)).segments;
  check(
    "เริ่มใหม่ด้วยค่าใหม่ ชุดเก่ายังอยู่ข้าง ๆ",
    again?.old > 0 && keptOnDisk(w.OUT).some(({ files }) => isDeepStrictEqual(files, before)),
    [again, keptOnDisk(w.OUT)],
  );
  await invoke("venc_queue_remove", { ids: [id] });
  check("เอาออกจากคิวแล้วท่อนถูกลบ", await w.until(async () => none(), 5000), keptOnDisk(w.OUT));
}

export const CASES = { ถามก่อน: plans, หยุดแล้วทำต่อ: stopAndGo, ลบท่อน: cleanUp };
