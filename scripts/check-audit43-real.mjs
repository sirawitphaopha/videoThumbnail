// ตัวตรวจ AUDIT ข้อ 43 ในโปรแกรมจริง เปลี่ยนแบบปกบนการ์ดของรูปใหญ่แล้วกดเริ่มทันที ต้องได้แบบใหม่ลงไฟล์ ไม่ใช่แบบเก่า
// ใช้: เปิด scripts/dev-app.ps1 ก่อน แล้ว node scripts/check-audit43-real.mjs
// ลอกหนังทดสอบไป D:\dev\tmp\ชั้นเทสแบบปก ทำรูปตั้ง 4000 × 5200 (ไม่ใช่ 2 : 3) ด้วย ffmpeg จับคู่เป็นปกตั้งข้างไฟล์หนัง
// แล้วกดรวมเข้าไฟล์จากแผงขวาของชั้นวาง หน้าใส่โปสเตอร์ขึ้นการ์ดเลือกแบบปก กดเติมขอบแล้วกดปุ่มเริ่มด้วยเมาส์ทันที
// ปกที่แนบต้องมีขอบสีพื้นบนล่าง (เติมขอบ) ไม่ใช่รูปเต็มกรอบ (ตัดพอดี) · คืนค่าตั้งเดิม เอาปกจับคู่ออก แล้วลบโฟลเดอร์ตอนจบ
import { mkdirSync, rmSync, copyFileSync, existsSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { connect, sleep } from "./lib/cdp-client.mjs";

const T = "D:/movie-shelf/src-tauri/tools",
  DIR = "D:\\dev\\tmp\\ชั้นเทสแบบปก",
  STEM = "แบบปก (2025)",
  MOV = `${DIR}\\${STEM}.mkv`,
  IMG = `${DIR}\\รูป\\ปกใหญ่.png`;
rmSync(DIR, { recursive: true, force: true });
mkdirSync(`${DIR}\\รูป`, { recursive: true });
copyFileSync("D:\\dev\\tmp\\ชั้นเทสเฟรมพิเศษ\\DVD จอกว้าง (2025).mkv", MOV);
// รูปใหญ่สีเขียวมีจุดรบกวน ไฟล์ใหญ่ ทำรูปแบบใหม่ใช้เวลา
execFileSync(`${T}/ffmpeg.exe`, [
  "-hide_banner",
  "-loglevel",
  "error",
  "-y",
  "-f",
  "lavfi",
  "-i",
  "color=c=0x20c040:s=4000x5200:d=1",
  "-vf",
  "noise=alls=30:allf=t",
  "-frames:v",
  "1",
  "-threads",
  "3",
  IMG,
]);
const c = await connect();
const ev = (f, ...a) => c.evaluate(`(${f})(${a.map((x) => JSON.stringify(x)).join(",")})`);
const inv = (cmd, a = {}) =>
  c.evaluate(
    `window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(a)}).then((r) => r, (e) => ({ error: String(e) }))`,
  );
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
const startState = () =>
  ev(() => {
    const b = document.querySelector("[data-start]");
    return b ? { dis: b.getAttribute("aria-disabled"), title: b.title } : null;
  });
// สีจุดภาพของปกที่แนบ (x y เป็นสัดส่วนของกว้างสูง)
const coverPx = (file, fx, fy) => {
  const j = JSON.parse(execFileSync(`${T}/mkvmerge.exe`, ["-J", file]).toString("utf8"));
  const a =
    (j.attachments ?? []).find((x) => x.file_name === "cover.jpg") ??
    (j.attachments ?? []).find((x) => x.content_type?.startsWith("image/"));
  if (!a) return null;
  const out = `${DIR}\\ปกที่แนบ.jpg`;
  execFileSync(`${T}/mkvextract.exe`, [file, "attachments", `${a.id}:${out}`], { stdio: "ignore" });
  const px = execFileSync(`${T}/ffmpeg.exe`, [
    "-hide_banner",
    "-loglevel",
    "error",
    "-i",
    out,
    "-vf",
    `crop=8:8:iw*${fx}:ih*${fy},scale=1:1`,
    "-f",
    "rawvideo",
    "-pix_fmt",
    "rgb24",
    "-",
  ]);
  return [...px.subarray(0, 3)];
};
const before = (await inv("get_settings")).settings;
let id = null;
try {
  await inv("set_settings", {
    patch: { folders: [DIR], linkStores: ["beside"], posterFormat: "jpg", jpgQuality: 90, originalAfter: "keep" },
  });
  await inv("scan_library");
  let m = null;
  for (let i = 0; i < 100 && !m; i++) {
    const r = await inv("get_library");
    m = !r.scanning ? r.movies.find((x) => x.path === MOV) : null;
    if (!m) await sleep(300);
  }
  id = m?.id;
  await inv("link_open_row", { id });
  await inv("link_pair", { id, paths: [IMG], via: "explorer" });
  const cf = await inv("link_confirm", { which: id });
  check(
    "จับคู่รูปตั้งใหญ่เป็นปกตั้งข้างไฟล์หนัง",
    !!id && cf.done === 1,
    JSON.stringify({ done: cf.done, notes: cf.notes, e: cf.error }),
  );
  await c.evaluate("location.reload(); true");
  await sleep(2500);
  await waitFor(() => !!document.querySelector("[data-navbar]"), 30000);
  await ev(() =>
    [...document.querySelectorAll("[data-navbar] button")]
      .find((x) => x.querySelector(".navtxt")?.textContent.trim() === "ชั้นวางหนัง")
      ?.click(),
  );
  await waitFor((i) => !!document.querySelector(`[data-mid="${i}"]`), 15000, id);
  await ev((i) => document.querySelector(`[data-mid="${i}"]`)?.click(), id);
  await waitFor(() => !!document.querySelector("[data-link-merge]"), 10000);
  await ev(() => document.querySelector("[data-link-merge]")?.click());
  const card = await waitFor(
    () => !!document.querySelector("[data-not23]") && !!document.querySelector(".vfile"),
    30000,
  );
  await waitFor(() => {
    const b = document.querySelector("[data-start]");
    return !!b && b.getAttribute("aria-disabled") !== "true";
  }, 30000);
  const modes = await ev(() =>
    [...document.querySelectorAll("[data-not23] button")].map(
      (b) => b.innerText.trim() + (b.getAttribute("aria-pressed") === "true" || b.classList.contains("on") ? " ●" : ""),
    ),
  );
  check("หน้าใส่โปสเตอร์ขึ้นการ์ดเลือกแบบปกของรูปที่ไม่ใช่ 2 : 3", card, JSON.stringify(modes));
  const pre = {
    start: await startState(),
    card: await ev(() => ({
      err: document.querySelector('[data-card="poster"] .drop')?.innerText.split(/\r?\n/)[0] ?? null,
      pp: !!document.querySelector("[data-pp]"),
    })),
  };
  check(
    "174.14 รูปจากปกจับคู่ขึ้นการ์ดครบ ไม่ขึ้นข้อความยังไม่ได้เลือกรูปโปสเตอร์ ปุ่มเริ่มกดได้",
    pre.card.pp && !pre.card.err && pre.start?.dis !== "true",
    JSON.stringify(pre),
  );
  if (process.env.PROBE)
    console.log(
      "   ลองทำรูปตรงจากฝั่ง Rust",
      JSON.stringify(
        await inv("poster_render", {
          req: {
            geo: { rotate: 0, flip: false, mode: "pad", x: 0, y: 0, w: 1, h: 1, pad: "#f6dbe5", tilt: 0, aspect: "" },
            format: "jpg",
            quality: 90,
            choose: false,
            sizes: false,
            target: null,
          },
        }),
      ).slice(0, 200),
    );
  // กดเติมขอบ แล้วกดปุ่มเริ่มด้วยเมาส์ทันที
  await ev(() =>
    [...document.querySelectorAll("[data-not23] button")].find((b) => b.innerText.includes("เติมขอบ"))?.click(),
  );
  const mid = await startState();
  await c.click("[data-start]");
  await sleep(300);
  const started = await ev(() => !!document.querySelector('[data-run="working"],[data-run="done"]'));
  console.log("   หลังกดเติมขอบ ปุ่มเริ่ม", JSON.stringify(mid), "· กดแล้วงานเริ่มทันทีไหม", started);
  check(
    "AUDIT 43 ระหว่างทำรูปแบบใหม่ ปุ่มเริ่มกดไม่ได้พร้อมเหตุผล รอทำรูปให้เสร็จก่อน",
    mid?.dis === "true" && mid.title === "รอทำรูปให้เสร็จก่อน" && !started,
    JSON.stringify({ mid, started }),
  );
  if (!started) {
    await waitFor(() => {
      const b = document.querySelector("[data-start]");
      return !!b && b.getAttribute("aria-disabled") !== "true";
    }, 60000);
    await ev(() => document.querySelector("[data-start]")?.click());
  }
  await waitFor(() => !!document.querySelector('[data-run="done"],[data-run="failed"]'), 180000);
  const run = await ev(() => document.querySelector("[data-run]")?.dataset.run);
  if (run !== "done")
    console.log(
      "   ปุ่มเริ่มตอนนี้",
      JSON.stringify(await startState()),
      await ev(() => document.querySelector("main")?.innerText.replace(/\s+/g, " ").slice(0, 900)),
    );
  const out = existsSync(MOV)
    ? MOV
    : readdirSync(DIR)
        .filter((f) => /\.mkv$/i.test(f))
        .map((f) => `${DIR}\\${f}`)[0];
  const top = run === "done" && out ? coverPx(out, 0.5, 0.005) : null,
    center = run === "done" && out ? coverPx(out, 0.5, 0.5) : null;
  console.log("   ผลงาน", run, "· สีขอบบนของปก", JSON.stringify(top), "· สีกลางปก", JSON.stringify(center));
  const green = (p) => !!p && p[1] > 120 && p[0] < 120 && p[2] < 120;
  check(
    "AUDIT 43 ปกที่แนบเป็นแบบเติมขอบ ขอบบนเป็นสีพื้น กลางเป็นรูป ไม่ใช่แบบตัดพอดีที่รูปเต็มกรอบ",
    run === "done" && !!top && !green(top) && green(center),
    JSON.stringify({ top, center }),
  );
} finally {
  if (id) await inv("link_unsave", { id }).catch(() => {});
  await inv("set_settings", {
    patch: {
      folders: before.folders,
      linkStores: before.linkStores,
      posterFormat: before.posterFormat,
      jpgQuality: before.jpgQuality,
      originalAfter: before.originalAfter,
    },
  });
  await inv("scan_library");
  for (let i = 0; i < 100; i++) {
    const r = await inv("get_library");
    if (!r.scanning && !r.movies.some((x) => x.path.startsWith(DIR))) break;
    await sleep(300);
  }
  await inv("dev_clear_parked").catch(() => {});
  await c.evaluate("location.reload(); true");
  await sleep(2000);
  rmSync(DIR, { recursive: true, force: true });
}
console.log(`ผ่าน ${pass} จาก ${pass + fail} ข้อ`);
c.close();
process.exit(fail ? 1 : 0);
