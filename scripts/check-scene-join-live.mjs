// ตัดและรวมฉากในโปรแกรมจริง ไฟล์ที่ได้ต้องตรงกับที่บอกก่อนกดทุกเฟรม เสียงกับภาพคลาดไม่เกินหนึ่งเฟรมทุกจุดรวมหลังรอยต่อ (แผน encode ชั้น 2.5)
// ใช้: node scripts/check-scene-join-live.mjs จากแท็บ Terminal · เปิดโปรแกรมโหมดพัฒนาก่อน (scripts/dev-app.ps1) · สร้างไฟล์เทสด้วย node scripts/make-test-media.mjs --only=join
//   --screen เฉพาะส่วนที่กดบนจอกับเล่นต่อกัน ราวหนึ่งนาที ไม่ใส่คือทั้งหมดราวห้านาที
// คำตอบอ่านจากไฟล์ที่ได้ เลขเฟรมที่เผาในภาพกับเสียงที่บอกเวลา ไม่เชื่อเลขที่โปรแกรมบอก (check-scene-join/live-truth.mjs)
// ของพี่กันจำไว้แล้วคืนให้ (check-scene/live.mjs) · ไฟล์เทสเป็นสำเนาในโฟลเดอร์ชั่วคราว ไฟล์ที่ตัดกับรวมลงโฟลเดอร์ชั่วคราวเดียวกัน
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { invoker } from "./check-encode-live/guard.mjs";
import { hash } from "./check-encode-live/kit.mjs";
import { takeOurs } from "./check-encode-shelf/live-guard.mjs";
import { openLive } from "./check-scene/live.mjs";
import { fileCases, remember } from "./check-scene-join/live-files.mjs";
import { screenCases } from "./check-scene-join/live-screen.mjs";
import { connect } from "./lib/cdp-client.mjs";
import { encodeMedia } from "./make-test-media/encode-files.mjs";
import { JOIN_MEDIA, joinMedia } from "./make-test-media/join-files.mjs";

const SHOTS = "test-media/ผลเทส/encode-คืนนี้/ภาพ-2.5-จริง",
  stop = (why) => {
    console.log(`✗ ยังไม่เริ่ม ${why}`);
    process.exit(1);
  };

for (const file of [encodeMedia("main"), ...Object.keys(JOIN_MEDIA).map(joinMedia)])
  if (!existsSync(file)) stop(`ไม่มีไฟล์เทส ${file} · สร้างด้วย node scripts/make-test-media.mjs --only=join`);
{
  // โปรแกรมที่เปิดอยู่เป็นรุ่นก่อนชั้นนี้ หยุดก่อนแตะอะไร
  const c = await connect({ guard: false }),
    why = await invoker(c.evaluate)("scene_lists").then(
      () => null,
      (e) => e.message,
    );
  c.close();
  if (why) stop(`โปรแกรมที่เปิดอยู่ยังไม่มีคำสั่งตัดและรวมฉาก ${why.slice(0, 160)}`);
}

const L = await openLive("join", SHOTS),
  { invoke, check, TEMP } = L,
  MOVIES = join(TEMP, "หนัง"),
  CLIPS = join(TEMP, "คลิป"),
  OUT = join(TEMP, "ไฟล์ที่แปลง"),
  { settings } = await invoke("get_settings"),
  // รอบก่อนโดนตัดกลางทาง โฟลเดอร์คลิปยังชี้ไปที่ชั่วคราวของรอบนั้น
  anim = settings.anim?.dir?.includes("scene-live-") ? { dir: "" } : (settings.anim ?? { dir: "" }),
  theirs = (await invoke("scene_lists")).map((l) => l.id);

try {
  for (const dir of [MOVIES, CLIPS, OUT]) mkdirSync(dir, { recursive: true });
  await invoke("set_settings", {
    patch: { anim: { dir: CLIPS }, encode: { ...settings.encode, dir: OUT, jobs: 2, priority: "normal" } },
  });
  const films = Object.fromEntries(
    [...Object.keys(JOIN_MEDIA).map((key) => [key, joinMedia(key)]), ["main", encodeMedia("main")]].map(
      ([key, from]) => {
        const at = join(MOVIES, `ไฟล์เทสตัดฉาก ${key}.mkv`);
        copyFileSync(from, at);
        return [key, at];
      },
    ),
  );
  await L.shelve([MOVIES]);
  const before = await Promise.all(Object.values(films).map(hash));
  const screenOnly = process.argv.includes("--screen"),
    kit = { ...L, films, CLIPS, OUT, SHOTS };
  kit.scenes = await remember(kit, screenOnly ? "long" : undefined);
  if (!screenOnly) await fileCases(kit);
  await screenCases(kit);
  const after = await Promise.all(Object.values(films).map((f) => (existsSync(f) ? hash(f) : null)));
  check(
    "ไฟล์หนังต้นทางไบต์เท่าเดิมทุกไฟล์",
    after.every((h, i) => h === before[i]),
    Object.keys(films).filter((_, i) => after[i] !== before[i]),
  );
} catch (e) {
  check("ทำจนจบ", false, e.message);
} finally {
  await invoke("scene_stop", {}).catch(() => {});
  for (const { id } of await invoke("scene_lists")) if (!theirs.includes(id)) await invoke("scene_list_remove", { id });
  await invoke("set_settings", { patch: { anim } });
  await takeOurs(L.c.evaluate, TEMP);
  check("รายการเสมือนของพี่กันเท่าเดิม", (await invoke("scene_lists")).map((l) => l.id).join() === theirs.join());
  await L.finish();
}
