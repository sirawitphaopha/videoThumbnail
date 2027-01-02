// หน้าเทียบในโปรแกรมจริง ภาพที่ค้างหลายวินาทีต้องได้ภาพที่ค้างอยู่เหมือนเครื่องเล่น (BUGS ข้อ 1530 · รายงานตรวจรอบ 3 ข้อ 58)
// เดิมกดดูกลางช่วงค้างแล้วได้ภาพถัดไป หรือขึ้นว่าอยู่นอกไฟล์ · ต้นฉบับมีครบทุกเฟรม อีกไฟล์ตัดเฟรมออกให้ภาพค้าง 6 วินาทีกับ 40 วินาที
// ใช้: เปิด scripts/dev-app.ps1 ก่อน แล้วรันจากแท็บ Terminal node scripts/check-compare-held-live.mjs · ใช้ท่อนหนังจริง (lib/real-film.mjs)
// 🔴 ภาพที่ถ่ายมาจากหนังจริง อยู่ใน test-media เท่านั้น ห้ามขึ้น git ห้ามใส่ในรายงาน · ของพี่กันจำไว้แล้วคืนให้ (check-scene/live.mjs)
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { enterCompare } from "./check-compare/enter.mjs";
import { screenKit } from "./check-compare/live-screen.mjs";
import { openLive } from "./check-scene/live.mjs";
import { realClip } from "./lib/real-film.mjs";

const FPS = 24,
  SHORT = 6 * FPS,
  LONG = 40 * FPS,
  W = 32,
  H = 18,
  SHOTS = "test-media/ผลเทส/หน้าเทียบ-ภาพค้าง",
  FFMPEG = resolve("src-tauri/tools/ffmpeg.exe");
const ffmpeg = (...args) =>
  execFileSync(FFMPEG, ["-v", "error", "-y", "-nostdin", ...args], { windowsHide: true, maxBuffer: 2 ** 28 });
/** ภาพย่อสีเทาของทุกเฟรมในไฟล์ · crop ตัดเฉพาะกรอบภาพจากภาพถ่ายหน้าจอ */
function small(file, crop = "") {
  const look = `${crop}scale=${W}:${H}:flags=area,format=gray`,
    all = ffmpeg("-i", file, "-fps_mode", "passthrough", "-vf", look, "-f", "rawvideo", "-");
  return Array.from({ length: all.length / (W * H) }, (_, n) => all.subarray(n * W * H, (n + 1) * W * H));
}
const far = (a, b) => a.reduce((sum, v, i) => sum + Math.abs(v - b[i]), 0) / a.length;

/** สำเนาภาพหน้าจอที่ทาทับภาพหนังทุกภาพ เหลือแต่ปุ่มกับข้อความ ใส่ในรายงานได้ */
async function covered(c, file, out) {
  const boxes =
    await c.evaluate(`[...document.querySelectorAll("[data-comparepage] img, [data-comparepage] canvas, [data-comparepage] video")].map((x) => {
    const r = x.getBoundingClientRect(), k = devicePixelRatio;
    return [r.left, r.top, r.width, r.height].map((v) => Math.round(v * k));
  })`);
  const paint = boxes.filter(([, , w, h]) => w > 0 && h > 0).map((b) => `drawbox=${b.join(":")}:color=gray:t=fill`);
  ffmpeg("-i", file, "-vf", paint.join(",") || "null", out);
}

const L = await openLive("compare-held", SHOTS),
  { c, t, invoke, check, TEMP } = L;
try {
  mkdirSync(TEMP, { recursive: true });
  const whole = join(TEMP, "ภาพค้าง ต้นฉบับ.mkv"),
    held = join(TEMP, "ภาพค้าง ตัดเฟรมซ้ำ.mkv");
  realClip(whole, { secs: 70, fps: FPS });
  const pics = small(whole);
  /** ช่วงค้างที่ภาพแรกกับภาพถัดไปต่างกันที่สุด ภาพผิดแล้วจะได้แยกออก */
  const hold = (from, to, long) => {
    const spots = Array.from({ length: Math.floor((to - from) / 6) }, (_, i) => from + i * 6);
    return spots.reduce((best, n) => (far(pics[n], pics[n + long]) > far(pics[best], pics[best + long]) ? n : best));
  };
  const a = hold(48, 240, SHORT),
    b = a + SHORT,
    d = hold(b + 48, pics.length - LONG - 48, LONG),
    e = d + LONG;
  check("ภาพก่อนกับหลังช่วงค้างต่างกันพอให้แยกออก", far(pics[a], pics[b]) > 12 && far(pics[d], pics[e]) > 12, [
    far(pics[a], pics[b]),
    far(pics[d], pics[e]),
  ]);
  const cut = `select='not(between(n,${a + 1},${b - 1})+between(n,${d + 1},${e - 1}))'`;
  ffmpeg(
    ..."-i".split(" "),
    whole,
    "-vf",
    cut,
    ..."-fps_mode passthrough -c:v libx264 -preset ultrafast -crf 16 -an".split(" "),
    held,
  );

  const { files, base } = await invoke("cmp_open", { paths: [whole, held] }),
    set = { id: "", name: "", made: 0, base, files, frames: [] };
  /** ภาพนี้คือเฟรมที่ต้องได้ ไม่ใช่ภาพอีกฝั่งของช่วงค้าง */
  const isFrame = (pic, want, other) => far(pic, pics[want]) < 6 && far(pic, pics[want]) * 2 < far(pic, pics[other]);
  const cases = [
    ["ก่อนช่วงค้าง", a - 5, a - 5, b],
    ["ต้นช่วงค้าง 6 วินาที", a + 12, a, b],
    ["ท้ายช่วงค้าง 6 วินาที ใกล้ภาพถัดไปกว่า", b - 12, a, b],
    ["ภาพถัดไปหลังค้าง 6 วินาที", b, b, a],
    ["กลางช่วงค้าง 40 วินาที ห่างทั้งสองข้าง 20 วินาที", d + LONG / 2, d, e],
    ["ท้ายช่วงค้าง 40 วินาที", e - 12, d, e],
    ["ภาพถัดไปหลังค้าง 40 วินาที", e, e, d],
  ];
  for (const [name, at, want, other] of cases) {
    const from = Date.now(),
      got = await invoke("cmp_frame", { set, at: at / FPS, path: held }).catch((err) => ({ err: err.message })),
      pic = got.file && small(got.file)[0];
    check(
      `${name} ได้ภาพที่อยู่บนจอ ณ เวลานั้น`,
      !!pic && isFrame(pic, want, other),
      got.err ?? {
        ห่างจากภาพที่ถูก: pic && far(pic, pics[want]),
        ห่างจากอีกฝั่ง: pic && far(pic, pics[other]),
      },
    );
    check(`${name} ไม่เกินห้าวินาที`, Date.now() - from < 5000, Date.now() - from);
  }

  const s = screenKit({ c, t, TEMP });
  for (const [name, at, want, other] of [cases[2], cases[4]]) {
    await c.evaluate(
      `(${enterCompare})(${JSON.stringify({ files: [{ path: whole }, { path: held }], at: at / FPS })})`,
    );
    check(`บนจอ ${name} หน้าเทียบขึ้นภาพ`, await t.finish(TEMP, s.ready));
    for (const [n, label, frame, not] of [
      [1, "ต้นฉบับ", at, null],
      [2, "ไฟล์ที่ภาพค้าง", want, other],
    ]) {
      await s.file(n);
      const file = join(SHOTS, `${label} ${name}.png`),
        box = await c.evaluate(`(() => {
          const img = [...document.querySelectorAll("[data-cmp-view] [data-cmp-img]")].find((x) => x.checkVisibility({ visibilityProperty: true, opacityProperty: true })),
            r = img.getBoundingClientRect(), k = devicePixelRatio;
          return { path: img.dataset.cmpImg, x: Math.round(r.left * k), y: Math.round(r.top * k), w: Math.round(r.width * k), h: Math.round(r.height * k) };
        })()`);
      await c.shot(file);
      await covered(c, file, join(SHOTS, `ปิดภาพหนัง ${label} ${name}.png`));
      const pic = small(file, `crop=${box.w}:${box.h}:${box.x}:${box.y},`)[0];
      check(`บนจอ ${name} ${label} เป็นไฟล์ที่กด`, box.path === (n === 1 ? whole : held), box.path);
      check(`บนจอ ${name} ${label} ภาพถูก`, far(pic, pics[frame]) < 8 && (not === null || isFrame(pic, frame, not)), {
        ห่างจากภาพที่ถูก: far(pic, pics[frame]),
        ห่างจากอีกฝั่ง: not !== null && far(pic, pics[not]),
      });
    }
    const said = await c.evaluate(`document.querySelector("[data-comparepage]").innerText.includes("อยู่นอกช่วงของไฟล์")`);
    check(`บนจอ ${name} ไม่ขึ้นว่าอยู่นอกไฟล์`, !said);
  }
  await t.page("shelf");
} catch (err) {
  check("ทำจนจบ", false, err.stack);
} finally {
  await L.finish();
}
