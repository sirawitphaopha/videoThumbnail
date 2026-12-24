// หาฉากจากบทพูดกับเล่นตามแท็กในโปรแกรมจริง กดประโยคแล้วภาพในตัวเล่นต้องเป็นเฟรมที่ประโยคเริ่ม แก้ไฟล์ซับแล้วดัชนีตามทัน (แผน encode ชั้น 2.6)
// ใช้: node scripts/check-scene-find-live.mjs จากแท็บ Terminal · เปิดโปรแกรมโหมดพัฒนาก่อน (scripts/dev-app.ps1) · ไฟล์เทสต้นทางสร้างด้วย node scripts/make-test-media.mjs
// หนังเทสสร้างใหม่ทุกรอบในโฟลเดอร์ชั่วคราว ซับเขียนเอง (check-scene-find/live-media.mjs) · ของพี่กันจำไว้แล้วคืนให้ (check-scene/live.mjs) อ่านคลังจริงแค่จับเวลา ไม่พิมพ์ชื่อเรื่อง
import { existsSync } from "node:fs";
import { join } from "node:path";
import { invoker } from "./check-encode-live/guard.mjs";
import { hash } from "./check-encode-live/kit.mjs";
import { openLive } from "./check-scene/live.mjs";
import { finder, indexCases } from "./check-scene-find/live-index.mjs";
import { LIVE_FILMS, PICTURE_SUB, makeFilm } from "./check-scene-find/live-media.mjs";
import { screenCases } from "./check-scene-find/live-screen.mjs";
import { connect } from "./lib/cdp-client.mjs";
import { encodeMedia } from "./make-test-media/encode-files.mjs";

const SHOTS = "test-media/ผลเทส/encode-คืนนี้/ภาพ-2.6-จริง";

/** ยังเริ่มไม่ได้เพราะอะไร ถามก่อนแตะอะไรทั้งนั้น */
async function notReady() {
  for (const file of [PICTURE_SUB, ...new Set(Object.values(LIVE_FILMS).map((f) => encodeMedia(f.base)))])
    if (!existsSync(file)) return `ไม่มีไฟล์เทส ${file} · สร้างด้วย node scripts/make-test-media.mjs`;
  const c = await connect({ guard: false }),
    why = await invoker(c.evaluate)("scene_lines_state").then(
      () => null,
      (e) => `โปรแกรมที่เปิดอยู่ยังไม่มีคำสั่งค้นบทพูด ${e.message.split("\n")[0]}`,
    );
  c.close();
  return why;
}

async function main() {
  const L = await openLive("find", SHOTS),
    { invoke, check, TEMP } = L,
    lists = async () => (await invoke("scene_lists")).map((l) => l.id),
    theirs = await lists();
  try {
    const films = Object.fromEntries(
        Object.entries(LIVE_FILMS).map(([key, f]) => [key, makeFilm(f, join(TEMP, f.adult ? "อีกคลัง" : "หนัง"))]),
      ),
      paths = Object.values(films),
      before = await Promise.all(paths.map(hash)),
      { settings } = await invoke("get_settings");
    await invoke("set_settings", {
      patch: { adultFolders: [...(settings.adultFolders ?? []), join(TEMP, "อีกคลัง")] },
    });
    // อ่านชั้นใหม่ในนี้ ได้ทั้งสองโฟลเดอร์
    await L.shelve([join(TEMP, "หนัง")]);
    const kit = { ...L, ...finder(L), films, SHOTS };
    await indexCases(kit);
    await screenCases(kit);
    const after = await Promise.all(paths.map(hash));
    check("ไฟล์หนังไบต์เท่าเดิมทุกไฟล์", after.join() === before.join());
  } catch (e) {
    check("ทำจนจบ", false, e.message);
  } finally {
    for (const id of await lists()) if (!theirs.includes(id)) await invoke("scene_list_remove", { id });
    check("รายการเสมือนของพี่กันเท่าเดิม", (await lists()).join() === theirs.join());
    await L.finish();
  }
}

const why = await notReady();
if (why) {
  console.log(`✗ ยังไม่เริ่ม ${why}`);
  // ปล่อยให้ทางต่อโปรแกรมปิดเอง สั่งออกทันทีแล้ว Node บน Windows ล้มพร้อมข้อความ Assertion failed
  process.exitCode = 1;
} else await main();
