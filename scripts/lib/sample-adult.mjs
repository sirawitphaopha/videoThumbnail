// หนังตัวอย่างที่สร้างเองสำหรับตัวตรวจในโปรแกรมจริง หนังผู้ใหญ่สองเรื่องกับหนังปกติหนึ่งเรื่อง พร้อมปกและนักแสดงสมมติ (BUGS ข้อ 856 · รายงานตรวจทานข้อ 20)
// เดิมตัวตรวจหาหนังเรื่องหนึ่งในคลังจริงของพี่กัน เครื่องอื่นหรือวันที่เรื่องนั้นไม่อยู่แล้วรันไม่ได้
// ใช้: const s = await sampleAdult(c); try { … s.movies.first … } finally { await s.restore(); }   คืนรายชื่อโฟลเดอร์ ปก ข้อมูล และลบไฟล์ให้เอง
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { sleep } from "./cdp-client.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");
const DIR = join(ROOT, "test-media", "สร้าง", "ตัวอย่างคลังผู้ใหญ่");
const FFMPEG = join(ROOT, "src-tauri", "tools", "ffmpeg.exe");
const ff = (...a) => execFileSync(FFMPEG, ["-v", "error", "-y", ...a], { stdio: "ignore", windowsHide: true });
/** ชื่อไฟล์หนังกับชื่อรูปปกของเรื่องแรก ตัวตรวจใช้เทียบข้อความบนจอ */
export const SAMPLE = { name: "DEMO 005", cover: "DEMO-005.jpg", other: "DEMO-006.jpg" };

export async function sampleAdult(c) {
  const ADULT = join(DIR, "ผู้ใหญ่"),
    PLAIN = join(DIR, "ปกติ"),
    PICS = join(DIR, "รูป");
  rmSync(DIR, { recursive: true, force: true });
  for (const d of [ADULT, PLAIN, PICS]) mkdirSync(d, { recursive: true });
  const film = join(ADULT, `${SAMPLE.name}.mkv`),
    film2 = join(ADULT, "DEMO 006.mkv"),
    plain = join(PLAIN, "ตัวอย่างหนังปกติ (2024).mkv");
  for (const f of [film, film2, plain])
    ff(
      "-f",
      "lavfi",
      "-i",
      "testsrc2=s=640x360:r=30:d=30",
      "-f",
      "lavfi",
      "-i",
      "sine=r=48000:d=30",
      "-c:v",
      "libx264",
      "-preset",
      "ultrafast",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      f,
    );
  const cover = join(PICS, SAMPLE.cover),
    other = join(PICS, SAMPLE.other);
  ff("-f", "lavfi", "-i", "testsrc2=s=1600x1076", "-frames:v", "1", cover);
  ff("-f", "lavfi", "-i", "mandelbrot=s=1600x1076", "-frames:v", "1", other);

  const inv = (cmd, a = {}) =>
    c.evaluate(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(a)})`);
  const scan = async () => {
    await inv("scan_library").catch(() => {});
    for (let i = 0; i < 200; i++) {
      await sleep(150);
      if (!(await inv("get_library")).scanning) return;
    }
  };
  const { folders, adultFolders, coverOrient } = (await inv("get_settings")).settings;
  let ids = [];
  const restore = async () => {
    for (const id of ids) {
      await inv("link_remove", { id }).catch(() => {});
      await inv("link_row_update", { id, patch: { skip: true } }).catch(() => {});
      await inv("jav_meta_remove", { movieId: id }).catch(() => {});
    }
    await inv("set_settings", { patch: { folders, adultFolders, coverOrient } });
    await c.evaluate("location.reload()").catch(() => {});
    await sleep(2500);
    await scan();
    rmSync(DIR, { recursive: true, force: true, maxRetries: 8, retryDelay: 300 });
  };
  try {
    await inv("set_settings", {
      patch: {
        folders: [...folders, ADULT, PLAIN],
        adultFolders: [...(adultFolders ?? []), ADULT],
        coverOrient: "tall",
      },
    });
    await scan();
    const all = (await inv("get_library")).movies,
      find = (p) => all.find((m) => m.path === p)?.id;
    const movies = { first: find(film), second: find(film2), plain: find(plain) };
    ids = Object.values(movies).filter(Boolean);
    if (ids.length < 3) throw new Error("หนังตัวอย่างไม่ขึ้นชั้น");
    const act = (name) => ({ name, romaji: name, kanji: "", aliases: [] });
    for (const [id, code, name] of [
      [movies.first, "DEMO-005", "Tester Alpha"],
      [movies.second, "DEMO-006", "Tester Beta"],
    ])
      await inv("jav_meta_save", {
        meta: {
          movieId: id,
          code,
          titleOrig: "",
          titleEn: code,
          releaseDate: "2024-01-02",
          studio: "Demo",
          label: "",
          series: "",
          director: "",
          actresses: [act(name)],
          tags: ["ตัวอย่าง"],
          coverUrl: "",
          source: "manual",
          updatedAt: "",
        },
      });
    for (const [id, pic] of [
      [movies.first, cover],
      [movies.second, other],
    ]) {
      await inv("link_pair", { id, paths: [pic], via: "board" });
      await inv("link_confirm", { which: id });
    }
    await c.evaluate("location.reload()").catch(() => {});
    await sleep(3000);
    /** ค้นในหน้าที่เปิดอยู่จนเหลือเรื่องตัวอย่าง คลังใหญ่วาดเฉพาะแถวใกล้จอ ไม่ค้นแล้วการ์ดไม่อยู่ในหน้า (BUGS ข้อ 715) */
    const show = async (text) => {
      await c.evaluate(
        `(() => { const e = [...document.querySelectorAll('.titlebar .search input')].find((x) => x.getClientRects().length); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(e, ${JSON.stringify(text)}); e.dispatchEvent(new Event("input", { bubbles: true })); })()`,
      );
      await sleep(700);
    };
    return { movies, cover, other, restore, show };
  } catch (e) {
    await restore();
    throw e;
  }
}
