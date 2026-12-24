// Dolby Vision กับ HDR10+ ในโปรแกรมจริง แปลงไฟล์ตัวอย่างแล้วอ่านข้อมูลกลับทุกเฟรมด้วย ffprobe (แผน encode ชั้น 5.2 · BUGS ข้อ 1169)
// ใช้: node scripts/check-encode-dynamic-live.mjs จากแท็บ Terminal · เปิดโปรแกรมโหมดพัฒนาก่อน (scripts/dev-app.ps1) · --only=แปลง | --only=กราฟ
// ไฟล์เทสสร้างด้วย node scripts/make-test-media.mjs --only=dynamic · 🔴 เป็นไฟล์ที่สร้างเอง ไม่ใช่ไฟล์จากแผ่นหรือสตรีมมิงจริง
// ของพี่กันจำไว้ทุกไบต์แล้วคืนให้ แม้ตัวตรวจล้มกลางทาง (check-encode-live/guard.mjs)
import { existsSync, linkSync, mkdirSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { DYN, LIGHT } from "./check-encode-dynamic/names.mjs";
import { profileOf, seenLight } from "./check-encode-dynamic/read-light.mjs";
import { kit, row } from "./check-encode-live/kit.mjs";
import { PRESET } from "./check-lab/live-media.mjs";
import { DV_FROM, DYNAMIC_MEDIA, FPS, FRAMES, PLUS_FROM, dynamicMedia } from "./make-test-media/dynamic-files.mjs";

const only = process.argv.find((a) => a.startsWith("--only="))?.slice(7),
  SHOTS = "test-media/ผลเทส/encode-คืนนี้/ภาพ-5.2-จริง",
  TEMP = resolve(`test-media/ผลเทส/encode-dynamic-live-${process.pid}`),
  OUT = join(TEMP, "ไฟล์ที่แปลง"),
  start = Date.now();
let pass = 0,
  fail = 0;
const check = (name, ok, info) => {
  if (ok) pass++;
  else fail++;
  console.log(
    `${ok ? "✓" : "✗"} ${name}${ok || info === undefined ? "" : `  · ${JSON.stringify(info)?.slice(0, 600)}`}`,
  );
  return !!ok;
};
const quit = (why) => {
  console.log(`✗ ยังไม่เริ่ม ${why}`);
  process.exit(1);
};
for (const key of Object.keys(DYNAMIC_MEDIA))
  if (!existsSync(dynamicMedia(key))) quit("ไม่มีไฟล์เทส สร้างด้วย node scripts/make-test-media.mjs --only=dynamic");

const { dropNote, guard, invoker, putBack } = await import("./check-encode-live/guard.mjs"),
  { PORT, connect } = await import("./lib/cdp-client.mjs");
const c = await connect();
{
  const old = await invoker(c.evaluate)("venc_dynamic", {}).catch((e) => e.message);
  if (/not found/i.test(String(old))) quit("โปรแกรมที่เปิดอยู่ยังไม่มีชั้น 5.2");
}
const { note, why } = await guard(c.evaluate, TEMP, PORT);
if (!note) quit(why);

const t = kit(c),
  rising = (from, first = 0, n = FRAMES) => Array.from({ length: n }, (_, i) => from + first + i).join(),
  none = (n = FRAMES) => Array(n).fill(null).join(),
  copyOf = (name) => join(TEMP, `${name}.mkv`);
/** แปลงแบบไหนต้องได้อะไร · dv โปรไฟล์ในหัวไฟล์ใหม่ · fate คือป้ายในแถว */
const JOBS = [
  { file: "disc", encoder: "x265", box: "mkv", dv: "8.1", plus: true, fate: { dv: "convert81", plus: "keep" } },
  { file: "dolby8", encoder: "svt-av1", box: "mkv", dv: "10.1", plus: false, fate: { dv: "keep" } },
  { file: "dolby5", encoder: "x265", box: "mp4", dv: "5.0", plus: false, fate: { dv: "keep" } },
  { file: "plus", encoder: "svt-av1", box: "mp4", dv: "", plus: true, fate: { plus: "keep" } },
  {
    file: "disc",
    encoder: "x265",
    box: "mkv",
    hdr: "hdr10",
    dv: "",
    plus: false,
    fate: { dv: "drop", plus: "drop" },
    name: "เหลือ HDR10",
  },
  {
    file: "disc",
    encoder: "x265",
    box: "mkv",
    cut: [2, 5],
    dv: "8.1",
    plus: true,
    fate: { dv: "convert81", plus: "keep" },
    name: "ตัดช่วง",
  },
];
const nameOf = (j) => `${j.name ?? j.file} ${j.encoder} ${j.box}`;

async function convert() {
  await t.page("encode");
  const item = async (id) => (await t.queue()).items.find((i) => i.id === id);
  for (const j of JOBS) {
    linkSync(dynamicMedia(j.file), copyOf(nameOf(j)));
    const spec = structuredClone(PRESET.spec);
    spec.container = j.box;
    Object.assign(spec.video, {
      encoder: j.encoder,
      bits: 10,
      hdr: j.hdr ?? "keep",
      params: { preset: j.encoder === "x265" ? "ultrafast" : "10" },
    });
    [j.id] = await t.invoke("venc_queue_add", {
      files: [{ path: copyOf(nameOf(j)), cut: j.cut }],
      spec,
      preset: "",
      presetName: "ตัวตรวจ",
    });
    if (!(await t.until(async () => !!(await item(j.id))?.source, 30_000))) throw new Error(`${nameOf(j)} อ่านไฟล์ไม่จบ`);
  }
  const { dv, el, plus } = (await item(JOBS[0].id)).source.video;
  check("อ่านแผ่นออกว่าเป็นโปรไฟล์ 7 มีชั้นเสริมและ HDR10+", dv.startsWith("7") && el === "fel" && plus, { dv, el, plus });
  for (const j of JOBS) {
    const got = async () =>
        c.evaluate(
          `Object.fromEntries([...document.querySelectorAll(${JSON.stringify(`${row(j.id)} :is(${DYN.anyHint})`)})].map((e) => [e.dataset.encHint, e.dataset.encDv ?? e.dataset.encPlus]))`,
        ),
      want = JSON.stringify(j.fate);
    check(`${nameOf(j)} ป้ายในแถว`, await t.until(async () => JSON.stringify(await got()) === want, 6000), await got());
  }
  await t.only([JOBS[0].id]);
  await t.until(() => t.has(DYN.line("convert81")), 5000);
  await c.shot(`${SHOTS}/คิวก่อนเริ่ม.png`);
  await t.invoke("venc_queue_start", { ids: JOBS.map((j) => j.id) });
  check("คิวจบ", await t.finish(TEMP));
  const items = new Map((await t.ours(TEMP)).map((i) => [i.id, i]));
  for (const j of JOBS) {
    const item = items.get(j.id);
    if (!check(`${nameOf(j)} แปลงสำเร็จ`, item.state === "done", item.problem)) continue;
    const path = item.result.path,
      n = j.cut ? (j.cut[1] - j.cut[0]) * FPS : FRAMES,
      first = j.cut ? j.cut[0] * FPS : 0,
      seen = seenLight(path),
      head = profileOf(path);
    check(
      `${nameOf(j)} Dolby Vision ครบทุกเฟรม ไม่สลับ`,
      seen.dv.join() === (j.dv ? rising(DV_FROM, first, n) : none(n)),
      { เฟรม: seen.frames, ค่า: seen.dv.slice(0, 6) },
    );
    check(
      `${nameOf(j)} HDR10+ ครบทุกเฟรม ไม่สลับ`,
      seen.plus.join() === (j.plus ? rising(PLUS_FROM, first, n) : none(n)),
      { เฟรม: seen.frames, ค่า: seen.plus.slice(0, 6) },
    );
    check(`${nameOf(j)} หัวไฟล์บอกโปรไฟล์ถูก ไม่มีชั้นเสริม`, head.dv === j.dv && !head.layer, head);
  }
  await c.shot(`${SHOTS}/คิวเสร็จ.png`);
}

/** หน้า MediaInfo กับ MediaInfo ตัวจริง ไฟล์ตัวอย่าง */
async function graph() {
  await t.page("mediainfo");
  const open = async (key) => {
    const back = `[...document.querySelectorAll("[data-info-page] button")].find((b) => b.innerText.includes("เลือกไฟล์อื่น"))?.click()`;
    await c.evaluate(back);
    await t.until(async () => {
      await t.drop([dynamicMedia(key)]);
      const name = JSON.stringify(DYNAMIC_MEDIA[key].name.replace(/\.mkv$/, ""));
      return t.until(
        () => c.evaluate(`document.querySelector("[data-info-page] .mih")?.innerText.includes(${name}) ?? false`),
        2500,
        100,
      );
    }, 15_000);
  };
  await open("disc");
  if (!check("MediaInfo อ่านเจอข้อมูลรายฉาก การ์ดขึ้น", await t.until(() => t.has(LIGHT.go), 15_000))) return;
  await c.evaluate(`document.querySelector(${JSON.stringify(LIGHT.card)}).scrollIntoView({ block: "center" })`);
  await c.click(LIGHT.go);
  check("อ่านทั้งไฟล์แล้วกราฟขึ้น", await t.until(() => t.has(LIGHT.graph), 60_000), await t.text(LIGHT.card));
  const sum = await t.text(LIGHT.sum);
  check("บอกความสว่างสุดเป็น nits", /[\d,]+ nits/.test(sum), sum);
  check("มีให้ดูทั้งสองแบบ", (await t.has(LIGHT.kind("dv"))) && (await t.has(LIGHT.kind("plus"))));
  await c.shot(`${SHOTS}/กราฟ Dolby Vision.png`);
  await c.click(LIGHT.kind("plus"));
  check("สลับไป HDR10+ เลขเปลี่ยน", await t.until(async () => (await t.text(LIGHT.sum)) !== sum, 3000));
  await c.shot(`${SHOTS}/กราฟ HDR10+.png`);
}

const PARTS = { แปลง: convert, กราฟ: graph },
  { encode: theirs } = (await t.invoke("get_settings")).settings;
try {
  mkdirSync(SHOTS, { recursive: true });
  mkdirSync(OUT, { recursive: true });
  await t.invoke("set_settings", { patch: { encode: { ...theirs, dir: OUT, jobs: 1, priority: "normal" } } });
  for (const [name, run] of Object.entries(PARTS).filter(([n]) => !only || n === only))
    await run().catch(async (e) => {
      check(`${name} ทำไม่จบ`, false, e.message.slice(0, 400));
      await c.shot(`${SHOTS}/ตก-${name}.png`).catch(() => {});
      await t.invoke("venc_queue_stop", {}).catch(() => {});
      await t.finish(TEMP).catch(() => {});
    });
} catch (e) {
  check("ทำไม่จบ", false, e.message);
} finally {
  await putBack(c.evaluate, note);
  const { settings } = await t.invoke("get_settings");
  check("คืนค่าตั้ง encode ของพี่กันเท่าเดิม", JSON.stringify(settings.encode) === JSON.stringify(theirs), settings.encode);
  rmSync(TEMP, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  dropNote(PORT);
  c.close();
}
console.log(`\nผ่าน ${pass} ไม่ผ่าน ${fail} · ${Math.round((Date.now() - start) / 1000)} วินาที`);
process.exit(fail ? 1 : 0);
