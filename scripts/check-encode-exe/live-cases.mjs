// ลองกับ exe จริงผ่านคำสั่งของโปรแกรม ลำดับของกรณีกับเครื่องมือที่ทุกกรณีใช้ร่วมกัน (แผน encode ชั้น 3.2)
// 🔴 คำตอบที่ถูกมาจากต้นฉบับกับไฟล์ที่ตัวที่แนบทำจากต้นฉบับเดียวกัน อ่านด้วย ffprobe ตรง ๆ ไม่เชื่อที่โปรแกรมบอก
import { existsSync, linkSync } from "node:fs";
import { join } from "node:path";
import { readFrames } from "../lib/frame-code.mjs";
import { encodeMedia } from "../make-test-media/encode-files.mjs";
import { addAll, refuseAll } from "./live-add.mjs";
import { compareAll } from "./live-compare.mjs";
import { FILMS, PRESET, facts } from "./live-media.mjs";
import { broken, extras } from "./live-more.mjs";
import { stopMidway, turned } from "./live-stop.mjs";

export const needed = ["main", ...FILMS].map(encodeMedia);
const THAI = /[ก-๙]/;
/** คุณภาพกลาง ๆ ของแต่ละชนิด ใช้ค่าเดียวกันทั้งตัวต้นฉบับและตัวที่แนบ */
const CRF = { x264: 23, x265: 26, "svt-av1": 35, aom: 35, rav1e: 100 };
/** ย่อภาพให้เสร็จเร็ว เลขเฟรมบนภาพยังอ่านออก · aom กับภาพมีเกรน 1080p สิบวินาทีใช้เกินนาที */
const SHORT = 480;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function tools(k) {
  const { invoke, check, until, TEMP, films } = k;
  const list = () => invoke("venc_exe_list"),
    rowOf = async (id) => (await list()).find((x) => x.exe.id === id),
    itemOf = async (id) => (await invoke("venc_queue")).items.find((i) => i.id === id);
  /** หนังเรื่องเดียวกันใส่คิวซ้ำไม่ได้ จึงทำชื่อใหม่ชี้ไปที่ไฟล์เดิม ไม่กินที่เพิ่ม */
  const film = (key, name) => {
    const at = join(TEMP, `${name}.mkv`);
    linkSync(films[key], at);
    return at;
  };
  const specFor = (codec, exe, params, { rate, extra = "", short = SHORT } = {}) => {
    const spec = structuredClone(PRESET.spec);
    Object.assign(spec.video, {
      encoder: codec,
      exe,
      params,
      extra,
      rate: { ...spec.video.rate, mode: "crf", crf: CRF[codec], ...rate },
    });
    spec.picture.short = short;
    return spec;
  };
  const queue = async (path, spec) => {
    const [id] = await invoke("venc_queue_add", { files: [{ path }], spec, preset: "", presetName: "ตัวตรวจ" });
    return id;
  };
  const read = (ids) => until(async () => (await Promise.all(ids.map(itemOf))).every((i) => i.source || i.bad), 30_000);
  /** แปลงจนจบทุกเรื่อง คืนเรื่องในคิวตามลำดับ */
  const encode = async (ids) => {
    await read(ids);
    await invoke("venc_queue_start", { ids });
    if (!(await k.finish())) throw new Error("คิวค้างเกินสามนาทีโดยไม่มีไฟล์ไหนโตขึ้น");
    return Promise.all(ids.map(itemOf));
  };
  const said = (item) => [item.problem?.title, ...(item.problem?.detail ?? [])].filter(Boolean).join(" ");
  const truth = Object.fromEntries(FILMS.map((key) => [key, { ...facts(films[key]), shown: readFrames(films[key]) }]));
  /** เลขที่เผาในภาพของไฟล์ใหม่เรียงเหมือนต้นฉบับทุกเฟรม · ไฟล์ที่เปิดไม่ออกนับว่าไม่ได้สักเฟรม */
  const framesRight = (name, file, key) => {
    const want = truth[key].shown;
    let got = [],
      why;
    try {
      got = readFrames(file);
    } catch (e) {
      why = e.message.slice(0, 160);
    }
    const at = want.findIndex((n, i) => got[i] !== n);
    return check(`${name} ได้ครบทุกเฟรมเรียงถูก`, same(got, want), {
      ได้: got.length,
      ต้องได้: want.length,
      ผิดตั้งแต่เฟรมที่: at,
      เปิดไม่ออก: why,
    });
  };
  return { ...k, THAI, same, list, rowOf, itemOf, film, specFor, queue, read, encode, said, truth, framesRight };
}

/** k คือ { invoke, check, until, finish, TEMP, OUT, films } ของโปรแกรมจริงหรือของตัวแทน · screen ดูบนจอ มีเฉพาะโปรแกรมจริง */
export async function runCases(k) {
  const w = tools(k),
    ours = async () => (await w.list()).filter((x) => x.exe.id).map((x) => x.exe.id),
    had = await ours();
  const mine = await addAll(w),
    pick = (key) => mine.find((e) => e.key === key);
  await refuseAll(w);
  const jobs = await compareAll(w, mine);
  if (pick("x265mod")) {
    await extras(w, pick("x265mod"), pick("x264"));
    await broken(w, pick("x265mod"));
  }
  if (pick("x265")) {
    await stopMidway(w, pick("x265"));
    await turned(w, pick("x265"));
  }
  await k.screen?.(jobs.filter((j) => j.exe && j.got));
  for (const e of mine.filter((x) => !had.includes(x.exe.id))) await k.invoke("venc_exe_remove", { id: e.exe.id });
  k.check("เอาออกแล้วรายชื่อเหลือเท่าก่อนตรวจ", same(await ours(), had));
  k.check(
    "เอาออกจากรายชื่อไม่ได้ลบไฟล์",
    mine.every((e) => existsSync(e.path)),
  );
}
