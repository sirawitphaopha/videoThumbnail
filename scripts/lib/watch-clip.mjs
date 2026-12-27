// เปิดคลิปทดสอบในหน้าดูหนังของโปรแกรมจริง ให้ตัวตรวจไม่พึ่งหนังในรายการเปิดล่าสุดของเครื่อง (BUGS ข้อ 840.2)
// เดิมไม่มีรายการล่าสุด ตัวตรวจเทสหน้าว่าง บางข้อขึ้นผ่านทั้งที่ไม่ได้เปิดหนังเลย
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { sleep } from "./cdp-client.mjs";

const DIR = resolve("test-media/สร้าง/watchfull");
export const CLIP = join(DIR, "เล่นวน.mp4");

/** เปิดคลิป 60 วินาทีแล้วรอจน mpv ขึ้นภาพ · คืนฟังก์ชันปิดหนังกับคืนรายการล่าสุด · มีหนังเปิดอยู่ก่อนแล้วไม่แตะ หยุดตัวตรวจด้วยรหัส 2 */
export async function openClip(c) {
  const js = (s) => c.evaluate(s);
  if (await js("!!window.__watch().movie")) {
    console.log("มีหนังเปิดอยู่ในหน้าดูหนัง ไม่แตะ");
    process.exit(2);
  }
  mkdirSync(DIR, { recursive: true });
  const args =
    "-v error -y -f lavfi -i testsrc2=s=1280x720:r=30:d=60 -c:v libx264 -preset ultrafast -pix_fmt yuv420p".split(" ");
  execFileSync(resolve("src-tauri/tools/ffmpeg.exe"), [...args, CLIP], { windowsHide: true });
  const recent = await js("localStorage.getItem('watch-recent')");
  await js(
    "[...document.querySelectorAll('[data-navbar] button')].find((x) => x.querySelector('.navtxt')?.textContent.trim() === 'ดูหนัง')?.click()",
  );
  await sleep(800);
  await js(`window.__watchOpen(${JSON.stringify(CLIP)}, null, 0, true, true)`);
  const seen = () => js("window.__TAURI_INTERNALS__.invoke('mpv_dev_props', { names: ['@visible'] })");
  for (let i = 0; i < 60 && (await seen())[0] !== "true"; i++) await sleep(250);
  return async (cx = c) => {
    await cx.evaluate(
      `document.querySelector('[data-wclose]')?.click(); ${recent === null ? "localStorage.removeItem('watch-recent')" : `localStorage.setItem('watch-recent', ${JSON.stringify(recent)})`}; true`,
    );
    // รอปิดจริง ตัวตรวจถัดไปในชุดเดียวกันเปิดคลิปต่อทันที
    for (let i = 0; i < 20 && (await cx.evaluate("!!window.__watch().movie")); i++) await sleep(150);
  };
}
