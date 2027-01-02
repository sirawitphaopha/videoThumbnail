// ตัวตรวจหน้าดูหนังในโปรแกรมจริงครบทุกตัว ทำงานเมื่อแก้หน้าดูหนังหรือช่องในภาพหนัง (BUGS ข้อ 1261)
// พี่กันสั่ง "มึงรันหน้าจอจริงเท่านั้น" · เมนู ภาพตัวอย่าง แถบล่างตอนเต็มจอ ใช้ช่องในภาพหนังชุดเดียวกัน แก้ตัวเดียวต้องตรวจทุกตัว
// ใช้: เปิดโปรแกรมทดสอบ (scripts/dev-app.ps1 -Front) แล้ว node scripts/check-watch-real.mjs · ราวหนึ่งนาที
// มีหนังเปิดอยู่ จำที่ไว้ ปิดชั่วคราว แล้วเปิดคืนที่เดิม · ผ่านครบจึงจดว่าตรวจแล้ว ตัวบังคับจะปล่อยผ่าน
import { spawnSync } from "node:child_process";
import { connect, sleep } from "./lib/cdp-client.mjs";
import { stampReal } from "./lib/real-stamp.mjs";

const PARTS = [
  "check-peek-black.mjs",
  "check-menu-black.mjs",
  "check-watch-fit.mjs",
  "check-watch-keys.mjs",
  "check-watch-seek.mjs",
  "check-watch-lost-sub.mjs",
];
const from = Date.now(),
  c = await connect(),
  js = (s) => c.evaluate(s);
const was = JSON.parse(
  await js("JSON.stringify((w=>({movie:w.movie,id:w.id,play:w.playing,ms:w.posMs}))(window.__watch()))"),
);
/** ปิดหนังที่เปิดอยู่ให้สนิท ตัวตรวจถัดไปเริ่มจากหน้าว่างเสมอ · บอกว่าต้องปิดให้ไหม */
const shut = async () => {
  const left = await js("window.__watch().movie");
  for (let i = 0; i < 20 && (await js("!!window.__watch().movie")); i++) {
    await js("document.querySelector('[data-wclose]')?.click()");
    await sleep(250);
  }
  return left;
};
if (was.movie) await shut();
// โค้ดเพิ่งเปลี่ยนสด บางส่วนยังเป็นตัวเก่า โหลดหน้าใหม่ให้เป็นโค้ดล่าสุดแน่ ๆ
await c.send("Page.reload", { ignoreCache: true });
for (let i = 0; i < 50; i++) {
  await sleep(300);
  if (
    await js("typeof window.__watchOpen==='function'&&!!document.querySelector('[data-navbar] button')").catch(
      () => false,
    )
  )
    break;
}
await sleep(1500);
const failed = [];
for (const p of PARTS) {
  console.log(`\n== ${p}`);
  const run = () => spawnSync(process.execPath, [`scripts/${p}`], { stdio: "inherit", windowsHide: true }).status === 0;
  // เมาส์จริงของคนหน้าคอมแทรกเข้ามาทำให้ตกได้ ลองซ้ำหนึ่งครั้งก่อนบอกว่าไม่ผ่าน
  if (!run() && (await shut(), console.log(`-- ${p} ลองซ้ำ`), !run())) failed.push(p);
  const left = await shut();
  if (left) console.log(`-- ${p} ไม่ได้ปิดหนัง ${left}`);
}
if (was.movie) {
  await js(
    "[...document.querySelectorAll('[data-navbar] button')].find((x)=>x.querySelector('.navtxt')?.textContent.trim()==='ดูหนัง')?.click()",
  );
  await sleep(400);
  await js(
    `window.__watchOpen(${JSON.stringify(was.movie)},${JSON.stringify(was.id)},${Math.round(was.ms)},${was.play},false)`,
  );
}
c.close();
if (!failed.length) stampReal("watch", from);
console.log(failed.length ? `\nไม่ผ่าน ${failed.join(" ")}` : `\nผ่านครบ ${PARTS.length} ตัวในโปรแกรมจริง`);
process.exit(failed.length ? 1 : 0);
