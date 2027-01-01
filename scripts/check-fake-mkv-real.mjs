// หนังที่ชื่อลงท้าย .mkv แต่ข้างในเป็น MP4 ต้องใส่ปกได้ในโปรแกรมจริง และหน้าตั้งค่าของคลังผู้ใหญ่ที่แก้พร้อมกันต้องไม่ล้น (BUGS ข้อ 1526)
// ใช้: เปิด scripts/dev-app.ps1 ก่อน แล้ว node scripts/check-fake-mkv-real.mjs [โฟลเดอร์เก็บภาพ]
// หนังทดสอบทำเองในโฟลเดอร์ชั่วคราว ไม่เพิ่มเข้าคลัง ไม่แตะหนังจริง ไม่ออกเน็ต ตารางเลขค่ายดูอย่างเดียว ไม่กดลบ
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { connect, sleep } from "./lib/cdp-client.mjs";
import { realClip } from "./lib/real-film.mjs";

const DIR = resolve("D:/dev/tmp/เทสชื่อไม่ตรงข้างใน"),
  shots = process.argv[2];
const ff = (...a) =>
  execFileSync(resolve("src-tauri/tools/ffmpeg.exe"), ["-v", "error", "-y", ...a], { windowsHide: true });
rmSync(DIR, { recursive: true, force: true });
mkdirSync(DIR, { recursive: true });
const clip = join(DIR, "ต้นทาง.mkv"),
  film = join(DIR, "ข้างในเป็น MP4.mkv"),
  picture = join(DIR, "รูป.jpg");
realClip(clip, { secs: 4, fps: 24, gop: 48 });
ff("-i", clip, "-map", "0:v", "-c", "copy", "-f", "mp4", film);
ff("-f", "lavfi", "-i", "color=teal:s=600x900", "-frames:v", "1", picture);

const c = await connect();
const inv = (cmd, args = {}) =>
  c.evaluate(
    `window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(args)}).catch((e) => ({ error: JSON.stringify(e) }))`,
  );
let pass = 0,
  fail = 0;
const check = (name, ok, info) => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "✅" : "❌"} ${name}${ok ? "" : `  ${JSON.stringify(info)}`}`);
};
const until = async (js, ms = 8000) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(150)) {
    const got = await c.evaluate(js).catch(() => null);
    if (got) return got;
  }
  return null;
};
const snap = async (name) => {
  if (!shots) return;
  const { data } = await c.send("Page.captureScreenshot", { format: "png" });
  writeFileSync(join(shots, `${name}.png`), Buffer.from(data, "base64"));
};

try {
  const info = await inv("poster_inspect", { path: film });
  check("รู้ว่าข้างในไม่ใช่ MKV จึงต้องห่อใหม่ ไม่แนบรูปตรง ๆ", info.takesCover === false, info);
  const geo = { rotate: 0, flip: false, mode: "crop", x: 0, y: 0, w: 1, h: 1, pad: "#ffffff" };
  await inv("poster_open", { path: picture });
  await inv("poster_render", { req: { geo, format: "jpg", quality: 90, choose: true } });
  const req = {
    path: film,
    output: "mkv",
    checkSource: false,
    checkOutput: true,
    original: "keep",
    drop: [],
    name: "ใส่ปกแล้ว",
  };
  const made = await inv("poster_apply", { req });
  check("ใส่ปกสำเร็จ", !made.error, made);
  const now = await inv("poster_inspect", { path: join(DIR, "ใส่ปกแล้ว.mkv") });
  check("ไฟล์ใหม่เป็น MKV จริง", now.takesCover === true, now);
  await inv("poster_clear", { target: null });

  await c.click('button.nav[aria-label="ตั้งค่า"]');
  await until('!!document.querySelector("[data-setnav]")');
  const wide = () =>
    c.evaluate(
      '(() => { const s = document.querySelector("[data-settingsscroll]"); return s.scrollWidth - s.clientWidth; })()',
    );
  await c.click('[data-setnav="adult"]');
  await sleep(500);
  check("หน้าคลังหนังผู้ใหญ่ไม่ล้นออกข้าง", (await wide()) <= 0);
  const gone = await c.evaluate('!document.body.innerText.includes("ดึงเว็บถัดไปมาเติมช่องที่ยังว่าง")');
  check("ไม่มีสวิตช์ที่ไม่มีผล", gone);
  await c.click('[data-setnav="adultCovers"]');
  await until('[...document.querySelectorAll("button")].some((x) => x.textContent.startsWith("ตารางเลขค่าย"))');
  await c.evaluate(
    '[...document.querySelectorAll("button")].find((x) => x.textContent.startsWith("ตารางเลขค่าย")).click()',
  );
  const table = await until(
    '(() => { const rows = [...document.querySelectorAll("[data-jprefix] tbody tr")]; return rows.length ? rows.map((r) => [r.cells[2].textContent, !!r.querySelector("[data-jprefix-forget]")]) : null; })()',
  );
  check("เจอตารางเลขค่าย", !!table);
  const own = (table ?? []).filter(([from]) => !from.startsWith("มากับโปรแกรม"));
  const wrong = (table ?? []).filter(([from, del]) => from.startsWith("มากับโปรแกรม") === del);
  check(`ลบได้เฉพาะเลขที่เรียนเอง ${own.length} จาก ${table?.length} ค่าย`, wrong.length === 0, wrong);
  check("ตารางเลขค่ายไม่ล้นออกข้าง", (await wide()) <= 0);
  await snap("ตารางเลขค่าย");
} finally {
  rmSync(DIR, { recursive: true, force: true });
  c.close?.();
}
console.log(`ผ่าน ${pass} ตก ${fail}`);
process.exit(fail ? 1 : 0);
