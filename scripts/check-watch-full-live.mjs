// ลองหน้าดูหนังในโปรแกรมจริงกับ mpv จริง เล่นเอง เต็มจอ แถบทับบนภาพ ปิดหนังแล้วเมนูกลับมา (BUGS ข้อ 695.1 701 702)
// เปิดโปรแกรมก่อน แล้วรัน node scripts/check-watch-full-live.mjs · สร้างคลิปทดสอบเอง จอเข้าเต็มจอราว 5 วินาที · มีหนังเปิดอยู่ไม่แตะ
import { execFileSync } from "child_process";
import { mkdirSync, rmSync } from "fs";
import { join, resolve } from "path";
import { connect, sleep } from "./lib/cdp-client.mjs";
const DIR = resolve("test-media/สร้าง/watchfull"),
  CLIP = join(DIR, "ทดสอบ.mp4");
mkdirSync(DIR, { recursive: true });
execFileSync(resolve("src-tauri/tools/ffmpeg.exe"), [
  "-v",
  "error",
  "-y",
  "-f",
  "lavfi",
  "-i",
  "testsrc2=s=1280x720:r=30:d=30",
  "-c:v",
  "libx264",
  "-preset",
  "ultrafast",
  "-pix_fmt",
  "yuv420p",
  CLIP,
]);
const c = await connect(),
  js = (s) => c.evaluate(s);
const ws = c.send ? (m, p) => c.send(m, p) : null;
if (!ws) {
  console.log("ตัวต่อไม่มี send", Object.keys(c));
  process.exit(1);
}
const mouse = (type, x, y, o = {}) => ws("Input.dispatchMouseEvent", { type, x, y, ...o });
const click = async (x, y, n = 1, button = "left") => {
  for (let i = 1; i <= n; i++) {
    await mouse("mousePressed", x, y, { button, buttons: button === "left" ? 1 : 2, clickCount: i });
    await mouse("mouseReleased", x, y, { button, clickCount: i });
  }
};
const props = (...n) => js(`window.__TAURI_INTERNALS__.invoke('mpv_dev_props',{names:${JSON.stringify(n)}})`);
const st = async () =>
  JSON.parse(
    await js(
      "JSON.stringify((()=>{const r=(s)=>document.querySelector(s)?.getBoundingClientRect(),f=r('[data-vframe]'),b=r('[data-wbar]'),w=window.__watch();return {W:innerWidth,H:innerHeight,d:devicePixelRatio,full:document.documentElement.hasAttribute('data-full'),f:f&&[f.width,f.height],bar:b?.height??0,top:b?.top??0,playing:w.playing,movie:!!w.movie}})())",
    ),
  );
const rec = await js("localStorage.getItem('watch-recent')");
let bad = 0;
const ck = (n, ok, g) => {
  if (!ok) bad++;
  console.log(ok ? "✅" : "❌", n, g === undefined ? "" : JSON.stringify(g));
};
if ((await st()).movie) {
  console.log("พี่กันเปิดหนังอยู่ ไม่แตะ");
  process.exit(2);
}
await js(
  "[...document.querySelectorAll('[data-navbar] button')].find((x)=>x.querySelector('.navtxt')?.textContent.trim()==='ดูหนัง')?.click()",
);
await sleep(800);
try {
  await js(`window.__watchOpen(${JSON.stringify(CLIP)},null,0,true,true)`);
  await sleep(2500);
  ck("หนังเล่นเอง", (await st()).playing);
  const n0 = await st();
  await click(n0.W / 2, 300, 2);
  await sleep(1800);
  const a = await st();
  ck(
    "ดับเบิลคลิกแล้วเต็มจอ ภาพเต็มจอ แถบซ่อน หนังยังเล่น",
    a.full && a.f[1] === a.H && a.H > n0.f[1] && a.bar === 0 && a.playing,
    a,
  );
  await mouse("mouseMoved", a.W / 2, a.H / 2);
  await mouse("mouseMoved", a.W / 2, a.H - 5);
  await sleep(400);
  const b = await st(),
    q = (x, y) => `@in:${Math.round(x * a.d)},${Math.round(y * a.d)}`;
  const hole = await props(q(a.W / 2, b.top + b.bar / 2), q(a.W / 2, b.top - 30));
  ck("แถบทับบนภาพ ภาพไม่ย่อ", b.bar > 40 && b.f[1] === a.f[1], { แถบ: b.bar, ภาพ: b.f });
  ck("ตัวเล่นจริงเว้นช่องตรงแถบ เหนือแถบยังเป็นภาพ", hole[0] === "false" && hole[1] === "true", hole);
  await mouse("mouseMoved", a.W / 2, b.top - 60);
  await sleep(120);
  const o = await st(),
    h2 = await props(q(a.W / 2, b.top + b.bar / 2));
  ck("เอาเมาส์ออก แถบหายทันที ภาพกลับมาเต็ม", o.bar === 0 && h2[0] === "true", { แถบ: o.bar, ภาพตรงแถบ: h2[0] });
  await click(a.W / 2, a.H / 2, 1, "right");
  await sleep(500);
  ck(
    "เจอข้อปิดหนังในเมนูคลิกขวา",
    await js(
      "(()=>{const e=[...document.querySelectorAll('[role=menu] button,[role=menuitem],.mm button')].find((x)=>x.textContent.includes('ปิดหนัง'));e?.click();return !!e})()",
    ),
  );
  await sleep(1800);
  const z = await st(),
    side = await js(
      "(()=>{const r=document.querySelector('.side')?.getBoundingClientRect(),t=document.querySelector('.titlebar')?.getBoundingClientRect();return !!r&&r.width>40&&r.height>300&&!!t&&t.height>0})()",
    );
  ck("ปิดหนังตอนเต็มจอ กลับหน้าปกติมีแถบเมนู", !z.full && !z.movie && side && z.H <= n0.H + 2, { เต็มจอ: z.full, เมนู: side });
} finally {
  if ((await st()).full) await c.key("Escape");
  await js("document.querySelector('[data-wclose]')?.click()");
  await js(`localStorage.setItem('watch-recent',${JSON.stringify(rec ?? "[]")})`);
  await sleep(500);
  rmSync(DIR, { recursive: true, force: true });
}
console.log(bad ? `ตก ${bad}` : "ผ่านหมด");
process.exit(bad ? 1 : 0);
