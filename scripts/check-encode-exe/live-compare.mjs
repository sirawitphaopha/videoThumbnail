// แปลงหนังสามเรื่องด้วยทุก exe แล้วเทียบกับที่ตัวที่แนบทำจากต้นฉบับเดียวกัน เฟรม ป้ายสี ข้อมูลจอ เวลาทุกเฟรม เวลาเฟรมแรก (แผน encode ชั้น 3.2)
import { basename } from "node:path";
import { FILMS, facts } from "./live-media.mjs";

/** MKV จดเวลาเป็นมิลลิวินาที ปัดสองรอบคลาดได้ไม่เกินสอง */
const ROUND = 0.0021;
/** ห่างกันมากสุดกี่วินาที จำนวนไม่เท่าคือเทียบไม่ได้ */
const drift = (a, b) => (a.length === b.length ? Math.max(...a.map((t, i) => Math.abs(t - b[i]))) : Infinity);

function compare(w, j, ref) {
  const { got, name, item, exe } = j,
    src = w.truth[j.key],
    { same } = w,
    check = (what, ok, info) => w.check(`${name} ${what}`, ok, info);
  check("เป็นภาพชนิดเดียวกับที่ตัวที่แนบทำ", same([got.codec, got.bits], [ref.codec, ref.bits]), [got.codec, got.bits]);
  check("ป้ายสีครบสี่ช่องตรงกับต้นฉบับ", same(got.color, src.color), { ได้: got.color, ต้นฉบับ: src.color });
  check("ป้ายสีไม่ด้อยกว่าที่ตัวที่แนบทำ", same(got.color, ref.color), { ได้: got.color, ตัวที่แนบ: ref.color });
  if (src.master)
    check("ข้อมูลจอ HDR10 กับ MaxCLL ตรงกับต้นฉบับ", same([got.master, got.light], [src.master, src.light]), {
      ได้: [got.master, got.light],
      ต้นฉบับ: [src.master, src.light],
    });
  const [fromSrc, fromRef] = [src, ref].map((x) => drift(got.beats, x.beats));
  check("เวลาของทุกเฟรมตรงกับต้นฉบับ", fromSrc <= ROUND, fromSrc);
  check("เวลาของทุกเฟรมตรงกับที่ตัวที่แนบทำ", fromRef <= ROUND, fromRef);
  // น้อยกว่าครึ่งเฟรมของ 24 เฟรมต่อวินาที
  check("ภาพเริ่มห่างจากเสียงเท่าต้นฉบับ", Math.abs(got.lead - src.lead) < 0.0205, [got.lead, src.lead]);
  check("เสียง ซับ และแทร็กอื่นครบเท่าที่ตัวที่แนบทำ", same(got.tracks, ref.tracks), { ได้: got.tracks, ตัวที่แนบ: ref.tracks });
  const { encoder, commands } = item.result,
    piped = commands.some((x) => x.includes(basename(exe.path)) && x.includes(" | "));
  check("ผลบอกชื่อกับรุ่นที่ใช้จริง", encoder.includes(exe.exe.name) && encoder.includes(exe.exe.version), encoder);
  check("คำสั่งที่จดไว้เป็นของ exe นี้", piped, commands[0]);
}

/** คืนทุกงานพร้อมสิ่งที่อ่านได้จากไฟล์ใหม่ในช่อง got · exe ว่างคืองานของตัวที่แนบ */
export async function compareAll(w, mine) {
  const jobs = [];
  for (const key of FILMS) {
    for (const codec of new Set(mine.map((e) => e.codec))) {
      const { speed } = mine.find((e) => e.codec === codec);
      jobs.push({ key, codec, exe: null, name: `ตัวที่แนบ ${codec} ${key}`, spec: w.specFor(codec, "", speed) });
    }
    for (const e of mine)
      jobs.push({ key, codec: e.codec, exe: e, name: `${e.key} ${key}`, spec: w.specFor(e.codec, e.exe.id, e.speed) });
  }
  for (const j of jobs) j.id = await w.queue(w.film(j.key, j.name), j.spec);
  const from = Date.now(),
    items = await w.encode(jobs.map((j) => j.id));
  console.log(`  แปลง ${jobs.length} ไฟล์ ใช้ ${((Date.now() - from) / 1000).toFixed(0)} วินาที`);
  for (const [i, j] of jobs.entries()) {
    j.item = items[i];
    if (!w.check(`${j.name} เสร็จ`, j.item.state === "done", w.said(j.item))) continue;
    const { path } = j.item.result;
    if (w.framesRight(j.name, path, j.key)) j.got = facts(path);
  }
  for (const j of jobs.filter((x) => x.exe && x.got)) {
    const ref = jobs.find((x) => !x.exe && x.codec === j.codec && x.key === j.key)?.got;
    if (w.check(`${j.name} มีไฟล์ของตัวที่แนบไว้เทียบ`, ref)) compare(w, j, ref);
  }
  return jobs;
}
