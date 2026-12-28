// ตัวตรวจในโปรแกรมจริง สั่งไปเวลาไหนตัวเล่นต้องไปถึงเวลานั้น ทั้งไฟล์ที่มีและไม่มีสารบัญเวลา (BUGS ข้อ 1349)
// ไฟล์ .ts .m2ts .mpg ไม่มีสารบัญ ตัวเล่นเคยเลยไปคีย์เฟรมถัดไป เส้นเวลาเด้งไปที่อื่น
// ใช้: เปิดโปรแกรมทดสอบ (scripts/dev-app.ps1 -Front) แล้ว node scripts/check-watch-seek.mjs · มีหนังเปิดอยู่ไม่แตะ
import { existsSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { connect, sleep } from "./lib/cdp-client.mjs";

const DIR = resolve("test-media/สร้าง/หนัง"),
  KINDS = [".ts", ".m2ts", ".mpg", ".mkv", ".mp4"],
  names = existsSync(DIR) ? readdirSync(DIR) : [],
  films = KINDS.map((k) => names.find((n) => n.endsWith(k))).filter(Boolean);
const c = await connect(),
  js = (s) => c.evaluate(s);
if (await js("!!window.__watch().movie")) {
  console.log("มีหนังเปิดอยู่ ไม่แตะ");
  process.exit(2);
}
let bad = 0;
const check = (name, ok, got) => {
  if (!ok) bad++;
  console.log(`${ok ? "✅" : "❌"} ${name}  ${JSON.stringify(got)}`);
};
const call = (name, args = {}) => js(`window.__TAURI_INTERNALS__.invoke("${name}",${JSON.stringify(args)})`);
/** รอจนตัวเล่นเลื่อนเสร็จ คืนเวลาที่อยู่ */
const settled = async () => {
  for (let i = 0; i < 60; i++) {
    await sleep(60);
    const s = await call("mpv_state");
    if (i > 2 && !s.seeking && s.t !== null) return s.t;
  }
  return NaN;
};
check("มีหนังทดสอบทุกชนิด", films.length === KINDS.length, films.length);
try {
  await js(
    "[...document.querySelectorAll('[data-navbar] button')].find((x)=>x.querySelector('.navtxt')?.textContent.trim()==='ดูหนัง')?.click()",
  );
  for (const name of films) {
    const movie = join(DIR, name);
    await js(`window.__watchOpen(${JSON.stringify(movie)},null,0,false,true)`);
    for (let i = 0; i < 60 && !(await js("!!window.__watch().table")); i++) await sleep(200);
    await sleep(800);
    const step = 1 / (await js("window.__watch().table.fps")),
      off = [];
    // ไปหน้า ถอยหลัง และกลางคีย์เฟรม
    for (const t of [3.3, 9.7, 6.1, 15.4, 1.2, 12.9, 12.4]) {
      await call("mpv_watch_seek", { t, exact: true });
      off.push(+((await settled()) - t).toFixed(3));
    }
    const kind = name.slice(name.lastIndexOf("."));
    check(
      `${kind} ไปตรงเวลาทุกครั้ง`,
      off.every((x) => Math.abs(x) <= step * 1.5),
      off,
    );
    const was = await settled();
    await call("mpv_watch_step", { dir: -1 });
    const back = was - (await settled());
    check(`${kind} ถอยหนึ่งเฟรม`, Math.abs(back - step) < step * 0.6, +back.toFixed(3));
  }
} finally {
  await js("document.querySelector('[data-wclose]')?.click()");
}
c.close();
console.log(bad ? `\nไม่ผ่าน ${bad} ข้อ` : "\nผ่านครบ");
process.exit(bad ? 1 : 0);
