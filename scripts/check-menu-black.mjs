// ตัวตรวจในโปรแกรมจริง เลื่อนเมาส์ผ่านข้อที่มีเมนูย่อยตอนหนังเล่น ต้องไม่เห็นพื้นดำ และเมนูย่อยต้องมาทัน (BUGS ข้อ 1250)
// อัดเฉพาะหน้าต่างโปรแกรมด้วย ffmpeg 60 ภาพต่อวินาที หน้าต่างอื่นทับอยู่ก็ใช้ได้ (ย่อลงแถบงานไม่ได้) แล้วนับพื้นดำทุกภาพ คลิปเป็นสีเขียวล้วน พื้นดำจึงเป็นช่องที่เจาะก่อนเมนูวาดเสมอ
// ใช้: เปิดโปรแกรมทดสอบแบบขึ้นหน้าจอ (scripts/dev-app.ps1 -Front) แล้ว node scripts/check-menu-black.mjs · ราว 15 วินาที · มีหนังเปิดอยู่ไม่แตะ
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { connect, sleep } from "./lib/cdp-client.mjs";

const FF = resolve("src-tauri/tools/ffmpeg.exe"),
  DIR = resolve("test-media/สร้าง/menublack"),
  CLIP = join(DIR, "เขียว.mp4"),
  FPS = 60,
  SECS = 8,
  /** ย่อภาพ 8 เท่า จุดหนึ่งดำได้ต่อเมื่อทั้งบล็อกดำ ตัวหนังสือกับเมาส์จึงไม่นับ */
  CELL = 8;
mkdirSync(DIR, { recursive: true });
const ff = (...a) => execFileSync(FF, ["-v", "error", "-y", ...a], { windowsHide: true, maxBuffer: 1 << 29 });
ff(
  "-f",
  "lavfi",
  "-i",
  "color=c=0x00c040:s=1920x1080:r=30:d=40",
  "-c:v",
  "libx264",
  "-preset",
  "ultrafast",
  "-pix_fmt",
  "yuv420p",
  CLIP,
);

const c = await connect(),
  js = (s) => c.evaluate(s);
let bad = 0;
const ck = (n, ok, info) => {
  if (!ok) bad++;
  console.log(`${ok ? "✅" : "❌"} ${n}  ${JSON.stringify(info)}`);
};
if (await js("!!window.__watch().movie")) {
  console.log("มีหนังเปิดอยู่ ไม่แตะ");
  process.exit(2);
}
const mouse = (type, x, y, o = {}) => c.send("Input.dispatchMouseEvent", { type, x, y, ...o });
const recent = await js("localStorage.getItem('watch-recent')");
try {
  await js(
    "[...document.querySelectorAll('[data-navbar] button')].find((x)=>x.querySelector('.navtxt')?.textContent.trim()==='ดูหนัง')?.click()",
  );
  await sleep(600);
  await js(`window.__watchOpen(${JSON.stringify(CLIP)},null,0,true,true)`);
  await sleep(2500);
  const fr = await c.box("[data-watch] .wframe");
  const [x0, y0] = [fr.left + fr.w * 0.35, fr.top + fr.h * 0.5];
  await mouse("mouseMoved", x0, y0);
  for (const type of ["mousePressed", "mouseReleased"]) await mouse(type, x0, y0, { button: "right", clickCount: 1 });
  await sleep(500);
  // กรอบที่อัด เมนูหลักกับที่ว่างข้างขวาที่เมนูย่อยกาง เป็นจุดจริงของจอ
  const m = await js(
    "(()=>{const r=document.querySelector('[data-watchmenu]').getBoundingClientRect(),f=document.querySelector('[data-watch] .wframe').getBoundingClientRect(),d=devicePixelRatio,p=Math.max(0,(f.height-f.width*9/16)/2)+10,t=Math.max(r.top,f.top+p);return {l:r.left,t,w:r.width,h:Math.min(r.bottom,f.bottom-p)-t,d}})()",
  );
  const items = await js(
    "[...document.querySelectorAll('[data-watchmenu] [aria-expanded]:not([aria-disabled])')].map((e)=>{const r=e.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2,e.dataset.mm]})",
  );
  const even = (n) => Math.floor(n / 16) * 16,
    crop = { w: even((m.w + 260) * m.d), h: even(m.h * m.d), x: Math.round(m.l * m.d), y: Math.round(m.t * m.d) };
  await js(
    `(()=>{window.__gap=[];window.__show=[];let p=performance.now();const t0=p,go=()=>{const n=performance.now();window.__gap.push(n-p);p=n;if(n-t0<${SECS * 1000})requestAnimationFrame(go)};requestAnimationFrame(go);
    document.addEventListener('mouseover',(e)=>{const b=e.target.closest?.('[data-watchmenu] [aria-expanded]:not([aria-disabled])');if(b&&b!==window.__last){window.__last=b;const t=e.timeStamp;requestAnimationFrame(()=>requestAnimationFrame(()=>window.__show.push(performance.now()-t)))}},true)})()`,
  );
  const [W, H] = [crop.w / CELL, crop.h / CELL];
  const shot = process.argv.includes("--shot") ? resolve("test-media/ผลเทส/menu-black.raw") : null;
  const cap = spawn(
    FF,
    // prettier-ignore
    ["-v","error","-f","lavfi","-i",`gfxcapture=window_exe=medikammer.exe:max_framerate=${FPS}:capture_cursor=0,hwdownload,format=bgra,fps=${FPS},crop=${crop.w}:${crop.h}:${crop.x}:${crop.y}`,
     "-t",String(SECS),"-vf",`scale=${W}:${H}:flags=area,format=gray`,"-f","rawvideo","-"],
    { windowsHide: true, stdio: ["ignore", "pipe", "inherit"] },
  );
  const parts = [];
  cap.stdout.on("data", (b) => parts.push(b));
  const done = new Promise((r) => cap.on("close", r));
  await sleep(700);
  const until = Date.now() + (SECS - 3.5) * 1000;
  for (let i = 0; Date.now() < until; i++) {
    const [x, y] = items[(i * 2 + Math.floor(i / items.length)) % items.length];
    await mouse("mouseMoved", x + (i % 5), y);
    await sleep(110);
  }
  // ปิดแล้วเปิดเมนูใหม่ที่เดิม ทั้งก้อนต้องไม่ดำเหมือนกัน
  for (let i = 0; i < 4; i++) {
    await c.key("Escape");
    await sleep(150);
    await mouse("mouseMoved", x0, y0);
    for (const type of ["mousePressed", "mouseReleased"]) await mouse(type, x0, y0, { button: "right", clickCount: 1 });
    await sleep(200);
  }
  await done;
  const raw = Buffer.concat(parts),
    size = W * H,
    n = Math.floor(raw.length / size);
  if (shot) writeFileSync(shot, raw);
  if (shot) console.log(`ภาพดิบ ${W}x${H} ${n} ภาพ ${shot}`);
  let dark = 0,
    worst = 0,
    run = 0,
    long = 0;
  for (let f = 0; f < n; f++) {
    let k = 0;
    for (let i = f * size; i < (f + 1) * size; i++) if (raw[i] < 30) k++;
    worst = Math.max(worst, k);
    if (k > 3) {
      dark++;
      long = Math.max(long, ++run);
    } else run = 0;
  }
  const perf = await js(
    "(()=>{const s=(a)=>[...a].sort((x,y)=>x-y),g=s(window.__gap),w=s(window.__show),q=(a,p)=>Math.round(a[Math.floor(a.length*p)]??0);return {เฟรมจอกลาง:q(g,.5),เฟรมจอช้าสุด:q(g,.999),เมนูย่อยกลาง:q(w,.5),เมนูย่อยช้า:q(w,.95),ครั้ง:w.length}})()",
  );
  ck("อัดจอได้ครบ และกาง เมนูย่อยได้จริง", n > SECS * FPS * 0.8 && perf.ครั้ง > 15, { ภาพ: n, ครั้ง: perf.ครั้ง });
  ck("เลื่อนผ่านเมนูย่อย ปิดและเปิดเมนู ไม่เห็นพื้นดำเลย", dark === 0, {
    ภาพที่มีพื้นดำ: dark,
    จาก: n,
    ติดกันนานสุด: long,
    บล็อกดำมากสุด: worst,
  });
  ck("หน้าจอวาดทันระหว่างหนังเล่น เมนูย่อยมาภายใน 60 มิลลิวินาที", perf.เมนูย่อยช้า <= 60, perf);
} finally {
  await c.key("Escape");
  await sleep(200);
  await js("document.querySelector('[data-wclose]')?.click()").catch(() => {});
  await sleep(600);
  await js(
    recent === null
      ? "localStorage.removeItem('watch-recent')"
      : `localStorage.setItem('watch-recent',${JSON.stringify(recent)})`,
  );
  rmSync(DIR, { recursive: true, force: true });
  c.close();
}
process.exit(bad ? 1 : 0);
