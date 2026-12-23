// หน้าต่างปรับภาพในโปรแกรมจริง หาขอบ ตัดขอบ คืนฟิล์ม แล้วเทียบไฟล์ที่ได้ทีละจุดภาพ (BUGS ข้อ 1074 · แผน encode ชั้น 1.3 หัวข้อผ่านเมื่อ)
// ใช้: node scripts/check-encode-picture-live.mjs จากแท็บ Terminal · เปิดโปรแกรมโหมดพัฒนาก่อน (scripts/dev-app.ps1) ราวหนึ่งนาทีครึ่ง
// สามไฟล์ ขอบดำกับฟิล์มแปลงเต็มเรื่อง 24 เฟรมแปลงแบบไม่เสียคุณภาพไว้เทียบกับภาพหลังบนจอ
// ข้อมูลจริงของพี่กันจำไว้ทุกไบต์แล้วคืนให้ ใช้ตัวกันของ check-encode-live (guard.mjs) · ไม่กดถังขยะ ไม่กดหลับหรือปิดเครื่อง
import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { bytes, dropNote, guard, putBack } from "./check-encode-live/guard.mjs";
import { hash, kit, row } from "./check-encode-live/kit.mjs";
import { closestFrame, diskPath, sitsExactly } from "./check-encode-picture/live-kit.mjs";
import { ENC, PIC, WIN } from "./check-encode-picture/names.mjs";
import { PORT, connect } from "./lib/cdp-client.mjs";
import { checkRun, describeRun, readFrames } from "./lib/frame-code.mjs";
import { ENCODE_MEDIA, encodeMedia } from "./make-test-media/encode-files.mjs";
import { readBorders } from "./make-test-media/encode-proof.mjs";
import { probe } from "./make-test-media/encode-tools.mjs";

const PRESETS = JSON.parse(readFileSync("src/lib/encode/data/presets.json", "utf8")),
  FAST = "general-h264-very-fast";
const SHOTS = "test-media/ผลเทส/encode-คืนนี้/ภาพ-1.3";
const TEMP = resolve(`test-media/ผลเทส/encode-live-${process.pid}`),
  OUT = join(TEMP, "ไฟล์ที่แปลง");
const { border } = ENCODE_MEDIA.edges;
/** ตัวกรองที่ภาพแต่ละเฟรมขึ้นกับเฟรมตัวเองอย่างเดียว เทียบทุกจุดได้ · ตัวกรองที่ดูเฟรมข้างเคียงมีเทสฝั่ง Rust */
const LOOK = {
  rotate: 90,
  flip: "h",
  sharpen: { kind: "cas", level: 3 },
  pad: { top: 20, bottom: 0, left: 8, right: 0 },
};

let pass = 0,
  fail = 0;
const check = (name, ok, info) => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "✓" : "✗"} ${name}${ok || info === undefined ? "" : `  · ${JSON.stringify(info)}`}`);
};
const start = Date.now(),
  took = () => `${((Date.now() - start) / 1000).toFixed(0)} วินาที`;

for (const key of ["edges", "film", "short"])
  if (!existsSync(encodeMedia(key))) {
    console.log(`✗ ไม่มีไฟล์เทส ${encodeMedia(key)} · สร้างด้วย node scripts/make-test-media.mjs --only=encode`);
    process.exit(1);
  }

const c = await connect(),
  t = kit(c);
const { note, why } = await guard(c.evaluate, TEMP, PORT);
if (!note) {
  console.log(`✗ ยังไม่เริ่ม ${why}`);
  process.exit(1);
}
const ours = () => t.ours(TEMP);
const item = async (id) => (await ours()).find((i) => i.id === id);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** ใส่สามไฟล์ เลือกชุดที่เร็วสุด คืนเลขเรื่องตามลำดับ */
async function addFiles() {
  mkdirSync(OUT, { recursive: true });
  const files = ["ขอบดำ.mkv", "ฟิล์ม.mkv", "สั้น.mkv"].map((n) => join(TEMP, n));
  ["edges", "film", "short"].forEach((key, i) => copyFileSync(encodeMedia(key), files[i]));
  await t.invoke("set_settings", { patch: { encode: { dir: OUT, jobs: 3, priority: "normal" } } });
  await c.evaluate("location.reload()").catch(() => {});
  await t.until(() => t.has("[data-navlist] .nav").catch(() => false), 15000);
  await t.page("encode");
  // ตัวฟังการลากไฟล์ของหน้าติดหลังหน้าขึ้นครู่หนึ่ง วางเร็วไปไม่มีใครรับ · วางซ้ำได้ คิวไม่รับไฟล์ที่รออยู่แล้ว
  const taken = async () => (await ours()).length === 3;
  for (let i = 0; i < 4 && !(await taken()); i++) {
    await t.drop(files);
    await t.until(taken, 1500, 100);
  }
  check("ใส่สามไฟล์ อ่านข้อมูลครบ", await t.until(async () => (await ours()).filter((i) => i.source).length === 3, 20000));
  const from = Date.now(),
    looked = await t.until(async () => (await ours()).every((i) => i.look), 60000);
  check(
    `หาขอบกับภาพสลับเส้นครบสามไฟล์ ใช้ ${((Date.now() - from) / 1000).toFixed(0)} วินาที`,
    looked,
    (await ours()).map((i) => !!i.look),
  );
  const ids = (await ours()).map((i) => i.id);
  await t.only(ids);
  await t.preset(PRESETS, FAST, 3);
  await t.until(async () => (await ours()).every((i) => i.preset === FAST), 4000);
  return { files, ids };
}

/** ไฟล์ขอบดำ ป้ายบอกตัวเลขตรง กดใช้แล้วค่าถึงคิว */
async function useCrop(id) {
  const { look } = await item(id),
    { top, bottom, left, right, sure } = look.crop ?? {};
  check("หาขอบได้ตรงทุกจุดภาพ บน 138 ล่าง 134 ซ้าย 6 ขวา 10", same({ top, bottom, left, right }, border), look.crop);
  check("ทุกช่วงขอบเท่ากัน บอกว่าแน่ใจ", sure === true, look.crop);
  check("ไม่เข้าใจผิดว่าเป็นภาพสลับเส้น", look.scan.kind === "progressive", look.scan);
  await t.only([id]);
  await t.until(() => t.has(ENC.fix("crop")), 5000);
  const said = await t.text(ENC.found("crop"));
  check(
    "ป้ายบนจอบอกตัวเลขครบสี่ด้าน",
    Object.values(border).every((n) => new RegExp(`(^|\\D)${n}(\\D|$)`).test(said)),
    said,
  );
  await c.click(ENC.fix("crop"));
  if (await t.has(WIN)) await c.click(PIC.apply);
  check(
    "กดใช้แล้วขอบถึงคิว",
    await t.until(async () => same((await item(id)).job.crop, border), 4000),
    (await item(id)).job.crop,
  );
  await c.shot(`${SHOTS}/จริง-ป้ายขอบดำ.png`);
}

async function useFilm(id) {
  const { look } = await item(id);
  check("ไฟล์ฟิล์มบอกว่าเป็นฟิล์ม ครึ่งบนมาก่อน", look.scan.kind === "telecine" && look.scan.order === "tff", look.scan);
  await t.only([id]);
  await t.until(() => t.has(ENC.fix("scan")), 4000);
  await c.click(ENC.fix("scan"));
  if (await t.has(WIN)) await c.click(PIC.apply);
  const scan = async () => (await item(id)).job.spec.picture.filters.scan;
  check("กดใช้แล้วเป็นคืนฟิล์ม", await t.until(async () => (await scan()).startsWith("ivtc"), 4000), await scan());
}

/** ไฟล์สั้นแบบไม่เสียคุณภาพ เก็บภาพหลังที่เห็นบนจอไว้เทียบ */
async function openWindow(id) {
  const { job } = await item(id),
    spec = structuredClone(job.spec);
  spec.container = "mkv";
  spec.video = {
    ...spec.video,
    encoder: "x264",
    bits: 8,
    chroma: "420",
    params: { preset: "ultrafast" },
    rate: { ...spec.video.rate, mode: "lossless" },
  };
  Object.assign(spec.picture.filters, LOOK);
  await t.invoke("venc_queue_set", { ids: [id], spec });
  await t.only([id]);
  const was = await item(id);
  await c.click(ENC.open);
  await t.until(() => t.has(WIN), 5000);
  const ready = () =>
    c.evaluate(
      `(() => { const i = document.querySelector(${JSON.stringify(PIC.after)}); return !!i?.complete && i.naturalWidth > 0 && !document.querySelector(${JSON.stringify(PIC.busy)}); })()`,
    );
  check("เปิดหน้าต่างปรับภาพ ภาพหลังขึ้น", await t.until(ready, 15000), await t.text(PIC.error));
  const [src, w, h] = await c.evaluate(
      `(() => { const i = document.querySelector(${JSON.stringify(PIC.after)}); return [i.currentSrc || i.src, i.naturalWidth, i.naturalHeight]; })()`,
    ),
    shown = (await t.text(PIC.frame)).replaceAll(",", ""),
    copy = join(TEMP, "ภาพหลังบนจอ.png");
  copyFileSync(diskPath(src), copy);
  await c.shot(`${SHOTS}/จริง-หน้าต่างปรับภาพ.png`);
  await c.click(PIC.cancel);
  check(
    "ปิดหน้าต่างแล้วค่าในคิวเหมือนเดิม",
    (await t.until(async () => !(await t.has(WIN)), 3000)) && same((await item(id)).job, was.job),
  );
  return { copy, w, h, shown };
}

async function encodeAll(ids) {
  await t.only(ids);
  await c.click("[data-enc-startsel]");
  // เริ่มไม่ได้โปรแกรมบอกเหตุผลบนจอ ไม่ต้องรอสี่นาทีให้หมดเวลา
  const began = await t.until(async () => (await ours()).some((i) => i.state !== "wait"), 60000);
  check("กดเริ่มแล้วเริ่มแปลง", began, await t.text(".toasts"));
  if (!began) return [];
  const done = await t.until(
    async () => (await ours()).every((i) => ["done", "fail", "stop"].includes(i.state)),
    240000,
    400,
  );
  const all = await ours();
  check(
    `แปลงครบสามไฟล์ ${took()}`,
    done && all.every((i) => i.state === "done"),
    all.map((i) => i.problem ?? i.state),
  );
  return all.map((i) => i.result?.path);
}

function cropped(source, made) {
  const { width: w, height: h } = probe(made, "-show_entries", "stream=width,height").streams[0];
  check("ไฟล์ใหม่ขนาด 1904 × 808", w === 1904 && h === 808, [w, h]);
  const left = readBorders(made);
  check(
    "ภาพในไฟล์ไม่มีขอบดำเหลือสักด้าน",
    Object.values(left).every((n) => n === 0),
    left,
  );
  const place = sitsExactly(source, made, { ...border, w: 1904, h: 808, frame: 800 });
  check("ไม่กินภาพ ทุกจุดอยู่ตำแหน่งเดิม เลื่อนไปจุดเดียวต่างชัด", place.ok, place);
  const frames = checkRun(readFrames(made, { crop: { w: 1904, h: 1080, x: 0, y: 0 } }));
  check("ตัดขอบแล้วเฟรมครบ 1,440", frames.ok, describeRun(frames));
}

function filmBack(made) {
  const frames = checkRun(readFrames(made)),
    { r_frame_rate: rate } = probe(made, "-show_entries", "stream=r_frame_rate").streams[0];
  check("คืนฟิล์มแล้วได้เลขเฟรมเดิมครบ 1,440 ไม่ซ้ำ ไม่สลับ", frames.ok, describeRun(frames));
  check("เฟรมเรตเป็น 24000/1001", rate === "24000/1001", rate);
}

/** ภาพบนจอต้องตรงกับเฟรมเดียวในไฟล์ และเป็นเฟรมที่จอบอก */
function sameAsScreen({ copy, shown, ...size }, made) {
  const { max, mean, others, frame, count, flags } = closestFrame(copy, made, size),
    detail = { ต่างมากสุด: max, เฉลี่ย: mean, เฟรมอื่นใกล้สุด: others, วิธีแปลงสี: flags };
  check("ไฟล์ 24 เฟรมแปลงแล้วยังมี 24 เฟรม", count === 24, count);
  // ปัดเศษตอนแปลงเป็น RGB คนละรอบต่างได้หนึ่งระดับ เฟรมอื่นต่างกว่านี้หลายเท่า
  check(`ภาพหลังบนจอตรงกับเฟรมที่ ${frame} ของไฟล์ที่ได้ทุกจุดภาพ`, max <= 1 && others > mean * 3, detail);
  check("เฟรมนั้นตรงกับเลขที่จอบอก", new RegExp(`(^|\\D)${frame}(\\D|$)`).test(shown), { จอบอก: shown, เฟรม: frame });
}

try {
  const { files, ids } = await addFiles();
  const before = await Promise.all(files.map(hash));
  await useCrop(ids[0]);
  await useFilm(ids[1]);
  const screen = await openWindow(ids[2]);
  const made = await encodeAll(ids);
  if (made[0]) {
    cropped(files[0], made[0]);
    const used = await t.text(`${row(ids[0])} ${ENC.used}`);
    check("แถวในคิวบอกว่าตัดขอบไว้", /ขอบ/.test(used), used);
  }
  if (made[1]) filmBack(made[1]);
  if (made[2]) sameAsScreen(screen, made[2]);
  await c.shot(`${SHOTS}/จริง-เสร็จแล้ว.png`);
  check("ไฟล์ต้นทางไบต์เท่าเดิมทุกไฟล์", same(await Promise.all(files.map(hash)), before));
} catch (e) {
  check("ทำจนจบ", false, e.message);
  await c.shot(`${SHOTS}/จริง-ล้ม.png`).catch(() => {});
} finally {
  await putBack(c.evaluate, note);
  const now = bytes(),
    differs = Object.keys(now).filter((f) => now[f] !== note.files[f]);
  check("คืนคิว ประวัติ และชุดของพี่กันครบทุกไบต์", !differs.length, differs);
  const { settings } = await t.invoke("get_settings");
  check("คืนค่าตั้ง encode เท่าเดิม", same(settings.encode, note.settings), settings.encode);
  check("ลบโฟลเดอร์ชั่วคราวแล้ว", !existsSync(TEMP));
  dropNote(PORT);
  c.close();
}
console.log(`\nผ่าน ${pass} ไม่ผ่าน ${fail} · ${took()} · ภาพ ${SHOTS}`);
process.exit(fail ? 1 : 0);
