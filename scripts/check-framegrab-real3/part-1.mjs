// part-1 · ส่วนหนึ่งของ check-framegrab-real3.mjs บรรทัด 1 ถึง 212 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// ไฟล์หลักนำเข้าส่วนต่าง ๆ ตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { existsSync, statSync, rmSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { connect, sleep } from "../lib/cdp-client.mjs";

const DIR = "D:/dev/tmp/ชั้นเทสเฟรมพิเศษ";
const CACHE = "D:/dev/tmp/ชั้นเทสแคช";
const FF = "D:/movie-shelf/src-tauri/tools/ffmpeg.exe",
  FP = "D:/movie-shelf/src-tauri/tools/ffprobe.exe";
const win = (p) => p.split("/").join("\\");
const want = process.argv.slice(2);
const on = (k) => !want.length || want.includes(k);
if (!existsSync(`${DIR}/หนังยาว (2025).mkv`)) {
  console.log("ยังไม่มีหนังทดสอบใน " + DIR + " สร้างก่อนด้วยสคริปต์ make-special");
  process.exit(2);
}

const c = await connect();
const ev = (f, ...a) => c.evaluate(`(${f})(${a.map((x) => JSON.stringify(x)).join(",")})`);
const inv = (cmd, args = {}) =>
  c.evaluate(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(args)})`);
let pass = 0,
  fail = 0;
const check = (name, ok, info = "") => {
  if (ok) {
    pass++;
    console.log("✅ " + name + (info ? "  ·  " + info : ""));
  } else {
    fail++;
    console.log("❌ " + name + (info ? "  →  " + info : ""));
  }
};
const waitFor = async (f, ms = 20000, ...a) => {
  const t = Date.now();
  while (Date.now() - t < ms) {
    if (await ev(f, ...a).catch(() => false)) return true;
    await sleep(150);
  }
  return false;
};
const nav = (t) =>
  ev(
    (t) =>
      [...document.querySelectorAll("[data-navbar] button")]
        .find((x) => x.querySelector(".navtxt")?.textContent.trim() === t)
        ?.click(),
    t,
  );
const scan = async (ok) => {
  await inv("scan_library");
  for (let i = 0; i < 150; i++) {
    const r = await inv("get_library");
    if (!r.scanning && ok(r.movies)) return r.movies;
    await sleep(400);
  }
  return (await inv("get_library")).movies;
};
const setIn = (sel, v) =>
  ev(
    (sel, v) => {
      const el = document.querySelector(sel);
      const s = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
      s.call(el, v);
      el.dispatchEvent(new Event("input", { bubbles: true }));
      return el.value;
    },
    sel,
    v,
  );
const assetPath = (u) =>
  decodeURIComponent(
    String(u)
      .replace(/^https?:\/\/asset\.localhost\//, "")
      .replace(/^asset:\/\/localhost\//, ""),
  );
// กรองดาวอยู่ในเมนูเรียงกับกรองของแถบบน (data-shelfsort)
const starFilter = async (label) => {
  await ev(() => document.querySelector(".topbar [data-shelfsort]")?.click());
  await waitFor(() => !!document.querySelector("[data-shelfsortmenu] [data-mm=star]"), 5000);
  await sleep(200);
  await c.hover("[data-shelfsortmenu] [data-mm=star]");
  await waitFor(() => !!document.querySelector('[data-mm^="star:"]'), 5000);
  await ev(
    (l) => [...document.querySelectorAll('[data-mm^="star:"]')].find((b) => b.innerText.trim().startsWith(l))?.click(),
    label,
  );
};
const mb = (n) => (n / 1048576).toFixed(2) + " MB";
// ความสดของสีเฉลี่ยของไฟล์ภาพ ให้ ffmpeg ย่อเป็น RGB ดิบแล้วคิดเอง
const satOfFile = (p) => {
  const b = execFileSync(FF, [
    "-v",
    "error",
    "-i",
    p,
    "-vf",
    "scale=160:-2",
    "-frames:v",
    "1",
    "-f",
    "rawvideo",
    "-pix_fmt",
    "rgb24",
    "-",
  ]);
  let s = 0,
    k = 0;
  for (let i = 0; i + 2 < b.length; i += 3) {
    const mx = Math.max(b[i], b[i + 1], b[i + 2]),
      mn = Math.min(b[i], b[i + 1], b[i + 2]);
    if (mx > 20) {
      s += (mx - mn) / mx;
      k++;
    }
  }
  return k ? s / k : 0;
};
const satOfThumb = (n) =>
  ev(
    (n) =>
      new Promise((ok) => {
        const u = window.__grab().thumbs[n];
        if (!u) return ok(-1);
        const im = new Image();
        im.onload = () => {
          const cv = document.createElement("canvas");
          cv.width = im.width;
          cv.height = im.height;
          const x = cv.getContext("2d");
          x.drawImage(im, 0, 0);
          const d = x.getImageData(0, 0, cv.width, cv.height).data;
          let s = 0,
            k = 0;
          for (let i = 0; i < d.length; i += 16) {
            const mx = Math.max(d[i], d[i + 1], d[i + 2]),
              mn = Math.min(d[i], d[i + 1], d[i + 2]);
            if (mx > 20) {
              s += (mx - mn) / mx;
              k++;
            }
          }
          ok(k ? s / k : 0);
        };
        im.onerror = () => ok(-2);
        im.src = u;
      }),
    n,
  );

const openGrab = async (path, id = null, a = "0:01", b = "0:02") => {
  await nav("ดูหนัง");
  await sleep(400);
  await ev((m, id) => window.__watchOpen(m, id, 1000), path, id);
  const ready = await waitFor(
    (m) => {
      const w = window.__watch();
      const b = document.querySelector("[data-wplay]");
      return w.movie === m && !!b && b.getAttribute("aria-disabled") !== "true";
    },
    120000,
    path,
  );
  if (!ready)
    return {
      keys: [],
      err: JSON.stringify(
        await ev(() => {
          const w = window.__watch();
          return { load: w.load, err: w.err, mpv: w.mpvErr };
        }),
      ),
    };
  await c.click("[data-wgrab]");
  await waitFor(() => !!document.querySelector("[data-rangedlg] [data-range-a]"), 15000);
  await setIn("[data-range-a]", a);
  await setIn("[data-range-b]", b);
  await sleep(300);
  await c.click("[data-rangego]");
  await sleep(400);
  await waitFor(() => {
    const g = window.__grab();
    return g.space?.ok === false || (!g.thumbBusy && Object.keys(g.thumbs).length > 0);
  }, 60000);
  // ไดรฟ์ของแคชเหลือไม่ถึงที่ต้องใช้รวมสำรอง 2 GB โปรแกรมไม่แตกเฟรมและบอกเหตุผลบนหน้า ไม่ใช่บั๊ก (BUGS ข้อ 1194)
  const full = await ev(() => {
    const s = window.__grab().space;
    return s?.ok === false
      ? `ไดรฟ์ ${s.drive} ว่าง ${(s.free / 2 ** 30).toFixed(2)} GB ต้องใช้ ${(s.need / 2 ** 30).toFixed(2)} GB`
      : "";
  });
  if (full) return { keys: [], err: `ที่ว่างไม่พอ เคลียร์ไดรฟ์แล้วรันใหม่ · ${full}` };
  return {
    keys: await ev(() =>
      Object.keys(window.__grab().thumbs)
        .map(Number)
        .sort((a, b) => a - b),
    ),
    err: await ev(() => window.__grab().thumbErr),
  };
};
const view = async (n) => {
  await ev((n) => window.__setGrab({ view: n }), n);
  return waitFor(() => {
    const i = document.querySelector("img[data-gvimg]");
    return i?.dataset.gvimg === "full" && i.complete && i.naturalWidth > 0;
  }, 60000);
};
const fullImg = () =>
  ev(() => {
    const i = document.querySelector("img[data-gvimg]");
    const box = i?.getBoundingClientRect();
    return i
      ? { w: i.naturalWidth, h: i.naturalHeight, src: i.currentSrc || i.src, bw: box.width, bh: box.height }
      : null;
  });

const before = (await inv("get_settings")).settings;
const fiBefore = before.frameImg ?? null;
// ภาพที่รอบก่อนบันทึกไว้ทำให้รอบนี้ได้คำตอบว่ามีไฟล์แล้ว ไม่ได้บันทึกจริง
rmSync(`${DIR}/หนัง HLG (2025) frames`, { recursive: true, force: true });

export {
  existsSync,
  statSync,
  rmSync,
  readdirSync,
  execFileSync,
  connect,
  sleep,
  DIR,
  CACHE,
  FF,
  FP,
  win,
  want,
  on,
  c,
  ev,
  inv,
  pass,
  fail,
  check,
  waitFor,
  nav,
  scan,
  setIn,
  assetPath,
  starFilter,
  mb,
  satOfFile,
  satOfThumb,
  openGrab,
  view,
  fullImg,
  before,
  fiBefore,
};
