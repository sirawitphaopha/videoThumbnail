// ตัวตรวจในโปรแกรมจริงกับหนังจริง เลื่อนเมาส์บนแถบเวลาตอนหนังเล่น ภาพตัวอย่างต้องเต็มใบ ไม่ดำ ไม่แคบ และขึ้นทันมือ (BUGS ข้อ 1260)
// พี่กันสั่ง "ไม่ไปลองหนังจริง มาลองภพาพสีเขียวมมันจะเทสห่าไรได้" คลิปสั้นสีเดียวมีภาพตัวอย่างไม่กี่ใบ โหลดทันเสมอ ไม่เหมือนหนังสองชั่วโมง
// กรอบดำคือแนวที่เป็นสีพื้นของหน้าดูหนังพอดีทั้ง 16 จุดจากบนลงล่าง ฉากมืดในหนังมีเม็ดสี ไม่เท่ากันทุกจุด
// ใช้: node scripts/check-peek-black.mjs [ที่อยู่หนัง] · ไม่บอก ใช้ไฟล์ใหญ่สุดในคลัง · ราว 25 วินาที หนังที่ยังไม่เคยเปิดรอแยกภาพก่อน · มีหนังเปิดอยู่ไม่แตะ
import { spawn } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { connect, sleep } from "./lib/cdp-client.mjs";

const FF = resolve("src-tauri/tools/ffmpeg.exe"),
  FPS = 60,
  SECS = 6,
  ROWS = 16;
const c = await connect(),
  js = (s) => c.evaluate(s);
if (await js("!!window.__watch().movie")) {
  console.log("มีหนังเปิดอยู่ ไม่แตะ");
  process.exit(2);
}
/** หนังจริงไฟล์ใหญ่สุดในคลังที่ไฟล์ยังอยู่ ไม่เอาไฟล์ทดสอบ */
function biggest() {
  const found = [],
    walk = (o) => {
      if (!o || typeof o !== "object") return;
      if (
        typeof o.path === "string" &&
        /\.(mkv|mp4|ts|m2ts|avi)$/i.test(o.path) &&
        !/test-media|\\tmp\\/i.test(o.path)
      ) {
        const s = statSync(o.path, { throwIfNoEntry: false });
        if (s) found.push([s.size, o.path]);
      }
      Object.values(o).forEach(walk);
    };
  walk(JSON.parse(readFileSync(join(process.env.APPDATA, "com.pkh.medikammer/library.json"), "utf8")));
  return found.sort((a, b) => b[0] - a[0])[0]?.[1];
}
const FILM = process.argv.slice(2).find((a) => !a.startsWith("--")) ?? biggest();
if (!FILM || !existsSync(FILM)) {
  console.log(`❌ ไม่มีหนังจริงให้ลอง ${FILM ?? ""}`);
  process.exit(1);
}
let bad = 0;
const check = (name, ok, got) => {
  if (!ok) bad++;
  console.log(`${ok ? "✅" : "❌"} ${name}  ${JSON.stringify(got)}`);
};
const move = (x, y) => c.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
// เปิดหนังจริงของพี่กัน รายการล่าสุดกับตำแหน่งที่ดูค้างต้องกลับเป็นเหมือนเดิม
const KEEP = ["watch-recent", "movieShelf.watchResume"],
  kept = await js(`${JSON.stringify(KEEP)}.map((k)=>localStorage.getItem(k))`);
try {
  await js(
    "[...document.querySelectorAll('[data-navbar] button')].find((x)=>x.querySelector('.navtxt')?.textContent.trim()==='ดูหนัง')?.click()",
  );
  await sleep(600);
  await js(`window.__watchOpen(${JSON.stringify(FILM)},null,0,true,true)`);
  await sleep(3000);
  console.log(`หนัง ${FILM}`);
  // หนังที่เพิ่งเปิดครั้งแรก รอระบบแยกภาพตัวอย่างทั้งเรื่องก่อน ระหว่างนั้นแถบบนเส้นเวลาต้องยาวขึ้น (BUGS ข้อ 1265)
  const grown = [];
  for (let i = 0; i < 480; i++) {
    const g = await js(
      "(()=>{const e=document.querySelector('[data-wbar] [data-wtlload]');return e&&{s:e.dataset.wtlload,w:e.getBoundingClientRect().width,o:Number(getComputedStyle(e).opacity)}})()",
    );
    if (g?.s === "done") break;
    if (g) grown.push(g);
    await sleep(250);
  }
  check(
    "แถบแยกภาพตัวอย่างอยู่บนเส้นเวลา ยาวขึ้นจนครบ",
    (await js("document.querySelector('[data-wbar] [data-wtlload]')?.dataset.wtlload")) === "done" &&
      (grown.length < 4 || (grown.at(-1).w > grown[0].w && grown[1].o === 1)),
    grown.length ? { จาก: grown[0].w, ถึง: grown.at(-1).w, วินาที: grown.length / 4 } : "แยกไว้แล้วจากรอบก่อน",
  );
  const line = await js(
    "(()=>{const r=document.querySelector('[data-watch] .wtl-bar').getBoundingClientRect();return {l:r.left,w:r.width,y:r.top+r.height/2}})()",
  );
  const opened = Date.now();
  await move(line.l + line.w * 0.3, line.y);
  for (let i = 0; i < 40 && !(await js("!!document.querySelector('[data-wtlpeek] img')")); i++) await sleep(50);
  const first = Date.now() - opened;
  await sleep(500);
  // แนวกลางของภาพตัวอย่าง เว้นแถวเวลา
  const peek = await js(
    "(()=>{const r=document.querySelector('[data-wtlpeek] img')?.getBoundingClientRect(),d=devicePixelRatio;return r&&{y:Math.round((r.top+r.height*0.4)*d),w:Math.round(r.width*d),d,bg:getComputedStyle(document.querySelector('[data-vframe]')).backgroundColor.match(/\\d+/g).slice(0,3).map(Number)}})()",
  );
  if (!peek) throw new Error("ภาพตัวอย่างไม่ขึ้น");
  // นับเฉพาะในภาพหนัง ขอบดำข้างภาพของหนังเองไม่เกี่ยว
  const film = await js(
      "(()=>{const r=document.querySelector('[data-wbox]').getBoundingClientRect();return {l:r.left,w:r.width}})()",
    ),
    W = Math.floor(((film.w - 8) * peek.d) / 16) * 16,
    X = Math.round((film.l + 4) * peek.d),
    size = W * ROWS * 4;
  /** อัดแถบแนวนอนที่พาดกลางภาพตัวอย่าง */
  const record = (secs) => {
    const parts = [],
      cap = spawn(
        FF,
        // prettier-ignore
        ["-v","error","-f","lavfi","-i",`gfxcapture=window_exe=medikammer.exe:max_framerate=${FPS}:capture_cursor=0,hwdownload,format=bgra,fps=${FPS},crop=${W}:${ROWS}:${X}:${peek.y}`,
         "-t",String(secs),"-f","rawvideo","-"],
        { windowsHide: true, stdio: ["ignore", "pipe", "inherit"] },
      );
    cap.stdout.on("data", (b) => parts.push(b));
    return new Promise((r) => cap.on("close", () => r(Buffer.concat(parts))));
  };
  /** เลื่อนไปกลับช้าบ้างเร็วบ้าง แบบมือคนหาฉาก · ปลายเส้นไม่แตะ ภาพไม่ล้นขอบหนัง */
  const sweep = async (secs) => {
    const until = Date.now() + secs * 1000;
    for (let t = 0; Date.now() < until; t += 1) {
      await move(line.l + line.w * (0.5 + 0.3 * Math.sin(t / 14)), line.y);
      await sleep(12);
    }
  };

  // รอบแรก หนังเล่นอยู่ หากรอบดำ
  let done = record(SECS);
  await sleep(700);
  await js(
    "(()=>{window.__wait=[0,0];const f=()=>{if(!window.__wait)return;window.__wait[0]++;if(document.querySelector('[data-wtlwait]'))window.__wait[1]++;requestAnimationFrame(f)};requestAnimationFrame(f)})()",
  );
  await sweep(SECS - 1.5);
  let raw = await done;
  const [seen, spin] = await js("(()=>{const w=window.__wait;window.__wait=null;return w})()"),
    n = Math.floor(raw.length / size),
    [r, g, b] = peek.bg;
  /** แนวตั้งทั้งแถบเป็นสีพื้นของหน้าพอดี */
  const bare = (f, x) => {
    for (let y = 0; y < ROWS; y++) {
      const i = f * size + (y * W + x) * 4;
      if (raw[i] !== b || raw[i + 1] !== g || raw[i + 2] !== r) return false;
    }
    return true;
  };
  const gaps = Array.from({ length: n }, (_, f) => {
    let k = 0;
    for (let x = 0; x < W; x += 4) if (bare(f, x)) k += 4;
    return k;
  });
  const holes = gaps.filter((k) => k > 24);
  check("อัดหน้าต่างได้ครบ", n > SECS * FPS * 0.8, { ภาพ: n });
  check("ไม่มีกรอบดำ", holes.length === 0, {
    ภาพที่มีกรอบดำ: holes.length,
    จาก: n,
    กรอบดำกว้างสุด: Math.max(...gaps),
  });
  check("ภาพตัวอย่างขึ้นทันมือ ไม่ค้างที่ตัวหมุน", spin <= seen * 0.05 && first < 300, {
    ภาพแรกมาใน: `${first} ms`,
    เฟรมที่เห็นตัวหมุน: spin,
    จาก: seen,
  });

  // รอบสอง หยุดหนังไว้ ส่วนที่ต่างจากภาพหนังตอนไม่ชี้คือภาพตัวอย่างที่ตาเห็น วัดความกว้างทุกเฟรม
  // พี่กัน "เห็นมั้ยว่ากรอบภาพตัวอย่างมันเเคบลง ตอนเลื่อนเร็วๆ ดูภาพจริงถึงเห้น"
  await js("window.__watch().playing&&document.querySelector('[data-watch] .wplay')?.click()");
  await move(5, 5);
  await sleep(900);
  done = record(SECS);
  await sleep(900);
  await sweep(SECS - 1.6);
  raw = await done;
  const m = Math.floor(raw.length / size),
    // ภาพหนังเปล่า เฟรมที่หนึ่งในสี่วินาทีแรก ก่อนเริ่มเลื่อน
    plain = raw.subarray(size * 6, size * 7);
  const changed = (f, x) => {
    for (let y = 0; y < ROWS; y++) {
      const i = (y * W + x) * 4,
        j = f * size + i;
      for (let k = 0; k < 3; k++) if (Math.abs(raw[j + k] - plain[i + k]) > 6) return true;
    }
    return false;
  };
  const widths = [];
  for (let f = 7; f < m; f++) {
    let l = 0,
      e = W - 1;
    while (l < W && !changed(f, l)) l++;
    if (l === W) continue;
    while (!changed(f, e)) e--;
    widths.push(e - l + 1);
  }
  widths.sort((p, q) => p - q);
  // ขอบภาพที่สีบังเอิญเท่าหนังพอดีวัดได้แคบลงนิดเดียว จึงยอมให้คลาดไม่เกินหนึ่งในยี่สิบ
  const thin = widths.filter((k) => k < peek.w * 0.95),
    fat = widths.filter((k) => k > peek.w * 1.02);
  check("เลื่อนเร็วแล้วภาพตัวอย่างกว้างเต็มใบทุกเฟรม ไม่แคบลง", widths.length > 120 && thin.length <= widths.length * 0.01, {
    ควรกว้าง: peek.w,
    แคบสุด: widths[0],
    กลาง: widths[widths.length >> 1],
    เฟรมที่แคบ: thin.length,
    จาก: widths.length,
  });
  check("เห็นภาพตัวอย่างทีละใบ ไม่มีภาพเก่าค้างข้าง ๆ", fat.length <= widths.length * 0.01, {
    กว้างสุด: widths.at(-1),
    เฟรมที่กว้างเกิน: fat.length,
  });
} finally {
  await move(5, 5);
  await js("document.querySelector('[data-wclose]')?.click()").catch(() => {});
  await sleep(600);
  await js(
    `${JSON.stringify(KEEP)}.forEach((k,i)=>{const v=${JSON.stringify(kept)}[i];v===null?localStorage.removeItem(k):localStorage.setItem(k,v)})`,
  );
  c.close();
}
process.exit(bad ? 1 : 0);
