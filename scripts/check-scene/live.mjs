// เครื่องมือของตัวตรวจระบบฉากในโปรแกรมจริง หนังเทส เลขเฟรมที่เผาในภาพ และการคืนของพี่กัน (BUGS ข้อ 1112)
// 🔴 ฉากอยู่ในหน่วยความจำของโปรแกรม คืนด้วยคำสั่งของโปรแกรมเอง ไม่เขียนทับ scenes.json · สำเนาก่อนเริ่มเก็บไว้ให้หยิบเองได้เมื่อคืนไม่ครบ
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { DATA, dropNote } from "../check-encode-live/guard.mjs";
import { kit } from "../check-encode-live/kit.mjs";
import { guardShelf, putBack, putShelfBack } from "../check-encode-shelf/live-guard.mjs";
import { differ, rescan, snapshot } from "../check-encode-shelf/live-library.mjs";
import { PORT, connect } from "../lib/cdp-client.mjs";
import { readFrames } from "../lib/frame-code.mjs";
import { DIR } from "../lib/settings-guard.mjs";
import { encodeMedia } from "../make-test-media/encode-files.mjs";

export { rescan };
const FFMPEG = join("src-tauri", "tools", "ffmpeg.exe"),
  SCENES = join(DATA, "scenes.json"),
  /** ชื่อขึ้นต้นเดียวกันทุกรอบ ฉากที่ค้างจากรอบที่โดนตัดกลางทางจึงหาเจอ */
  ROOT = "scene-live-";

/** เลขเฟรมที่เผาในภาพ ตั้งแต่วินาที from ถึงก่อน to · อ่านจากไฟล์หนังตรง ๆ ไม่ผ่านโปรแกรม จึงใช้ตัดสินโปรแกรมได้ */
export function burned(file, from, to, temp) {
  const cut = join(temp, "ช่วงที่อ่านเลข.mkv");
  // ลดครึ่งมิลลิวินาที ตารางเวลาในไฟล์ MKV ปัดเป็นมิลลิวินาที · ไม่บีบอัด แถบเลขไม่เบลอ
  const pick = `select='gte(t,${from - 0.0005})*lt(t,${to - 0.0005})'`;
  // prettier-ignore
  const r = spawnSync(FFMPEG, ["-hide_banner", "-loglevel", "error", "-nostdin", "-y", "-i", file, "-map", "0:V:0", "-vf", pick, "-fps_mode", "passthrough", "-c:v", "ffv1", cut], { encoding: "utf8", windowsHide: true });
  if (r.status !== 0) throw new Error(`ตัดช่วงอ่านเลขเฟรมไม่ได้ ${r.stderr.trim()}`);
  const list = readFrames(cut);
  rmSync(cut, { force: true });
  return list;
}

/** เริ่มตัวตรวจ จำของจริงทุกอย่าง · name ใช้ตั้งชื่อโฟลเดอร์ชั่วคราวกับภาพ */
export async function openLive(name, shots) {
  let pass = 0,
    fail = 0;
  const from = Date.now(),
    TEMP = resolve(`test-media/ผลเทส/${ROOT}${name}-${process.pid}`);
  const check = (label, ok, info) => {
    if (ok) pass++;
    else fail++;
    console.log(`${ok ? "✓" : "✗"} ${label}${ok || info === undefined ? "" : `  · ${JSON.stringify(info)}`}`);
    return !!ok;
  };
  const c = await connect(),
    t = kit(c),
    { invoke, until } = t;
  const { note, shelf, why } = await guardShelf(c.evaluate, TEMP, PORT);
  if (!note) {
    console.log(`✗ ยังไม่เริ่ม ${why}`);
    process.exit(1);
  }
  mkdirSync(shots, { recursive: true });
  mkdirSync(TEMP, { recursive: true });
  const all = async () => (await invoke("scene_list", { movie: null, path: null })).items,
    ofTest = (s) => s.file.path.includes(ROOT);
  if (existsSync(SCENES)) copyFileSync(SCENES, join(DIR, `scenes-ก่อนตรวจ-${PORT}.json`));
  const clear = async () => {
    const ids = (await all()).filter(ofTest).map((s) => s.id);
    if (ids.length) await invoke("scene_remove", { ids });
  };
  await clear();
  await rescan(invoke);
  const mine = await all(),
    library = await snapshot(invoke),
    prefs = await c.evaluate(`JSON.stringify([localStorage["movieShelf.watchPrefs"], localStorage["watch-recent"]])`);

  /** วางหนังเทสลงโฟลเดอร์แล้วเพิ่มโฟลเดอร์นั้นขึ้นชั้น คืนที่อยู่ไฟล์ */
  const shelve = async (dirs) => {
    await invoke("set_settings", { patch: { folders: [...shelf.folders, ...dirs] } });
    await rescan(invoke);
  };
  const film = (key, dir, title) => {
    const at = join(TEMP, dir, `${title}.mkv`);
    mkdirSync(join(TEMP, dir), { recursive: true });
    copyFileSync(encodeMedia(key), at);
    return at;
  };
  const movieAt = async (path) => (await invoke("get_library")).movies.find((m) => m.path === path);
  const scenesOf = async (path) =>
    (await invoke("scene_list", { movie: (await movieAt(path))?.id ?? null, path })).items;
  /** เปิดหนังในหน้าดูหนังแล้วรอตารางเฟรม · เครื่องคอมไพล์อยู่แล้วช้าได้หลายเท่า */
  const watch = async (path) => {
    const movie = (await movieAt(path))?.id ?? null;
    await t.page("watch");
    await c.evaluate(`window.__watchOpen(${JSON.stringify(path)}, ${JSON.stringify(movie)}, 0)`);
    const ready = `(({ movie, load }) => load === "ok" && movie === ${JSON.stringify(path)})(window.__watch())`;
    if (!(await until(() => c.evaluate(ready), 90_000))) throw new Error(`เปิดหนังไม่ได้ ${path}`);
    return movie;
  };
  /** เลื่อนไปเฟรมนี้ตามตารางของโปรแกรม รอจนตัวเล่นไปถึงและเลขเฟรมบนจอตรง */
  const seek = async (path, movie, frame) => {
    const ms = await c.evaluate(`window.__watch().table.times[${frame}]`);
    // เวลาศูนย์แปลว่าดูต่อจากที่ค้าง ต้องบอกว่าตั้งแต่ต้น
    await c.evaluate(`window.__watchOpen(${JSON.stringify(path)}, ${JSON.stringify(movie)}, ${ms}, false, ${!ms})`);
    const there = `Math.abs(window.__watch().posMs - ${ms}) < 2`;
    const arrived = await until(
      async () => !(await invoke("mpv_state")).seeking && (await c.evaluate(there)),
      8000,
      60,
    );
    if (!arrived) throw new Error(`เลื่อนไปเฟรม ${frame} ไม่ได้ อยู่ที่ ${await c.evaluate("window.__watch().posMs")}`);
  };

  /** ให้ฉากเทสอยู่ในโปรแกรมต่อหลังตัวตรวจจบ ใช้ตอนลองปิดเปิดโปรแกรม */
  let keep = false;
  const keepScenes = () => (keep = true);

  /** คืนทุกอย่างแล้วสรุปผล */
  async function finish() {
    await c.evaluate(`window.__watchOpen && document.querySelector('[data-nav="shelf"]')?.click()`);
    if (!keep) await clear();
    await putBack(c.evaluate, note);
    await putShelfBack(c.evaluate, shelf, PORT);
    // โปรแกรมจำภาพที่บันทึกของเรื่องที่หายจากชั้นไว้คืนให้ ของเรื่องเทสต้องไม่ค้างในคลังจริง (BUGS ข้อ 1136)
    await invoke("dev_forget_parked", { under: TEMP });
    await c.evaluate(`((keep) => {
      for (const [i, k] of ["movieShelf.watchPrefs", "watch-recent"].entries())
        keep[i] == null ? localStorage.removeItem(k) : localStorage.setItem(k, keep[i]);
    })(${prefs})`);
    const left = differ(library, await snapshot(invoke));
    check("คืนคลังของพี่กันเท่าเดิมทุกช่อง", !left.length, left.slice(0, 6));
    check(
      "ฉากของพี่กันเท่าเดิมทุกช่อง",
      JSON.stringify((await all()).filter((s) => !keep || !ofTest(s))) === JSON.stringify(mine),
    );
    rmSync(TEMP, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
    check("ลบโฟลเดอร์ชั่วคราวแล้ว", !existsSync(TEMP));
    dropNote(PORT);
    c.close();
    console.log(`\nผ่าน ${pass} ไม่ผ่าน ${fail} · ${((Date.now() - from) / 1000).toFixed(0)} วินาที · ภาพ ${shots}`);
    process.exit(fail ? 1 : 0);
  }
  /** scenes.json บนดิสก์ตอนนี้ */
  const onDisk = () => JSON.parse(readFileSync(SCENES, "utf8"));
  return {
    c,
    t,
    invoke,
    until,
    check,
    TEMP,
    shelve,
    film,
    movieAt,
    scenesOf,
    watch,
    seek,
    all,
    onDisk,
    finish,
    keepScenes,
    ofTest,
  };
}
