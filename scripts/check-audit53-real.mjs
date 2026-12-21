// ตัวตรวจ AUDIT ข้อ 53 ในโปรแกรมจริง ปกจับคู่ที่ปรับเอียงไว้ กดรวมเข้าไฟล์แล้วเปิดหน้าครอป มีแถบปรับเอียงบอกค่าเดิม ปรับแล้วรูปที่ได้เอียงตามค่าใหม่
// ใช้: เปิด scripts/dev-app.ps1 ก่อน แล้ว node scripts/check-audit53-real.mjs
// ลอกหนังทดสอบไป D:\dev\tmp\ชั้นเทสเอียง ทำรูป 2 : 3 ลายทดสอบด้วย ffmpeg จับคู่เป็นปกตั้งเอียง +3° แล้วกดรวมเข้าไฟล์จากแผงขวาของชั้นวาง
// หน้าครอปกด + สี่ครั้งเป็น +5° กดใช้ กดเริ่ม แล้วเทียบปกที่แนบกับรูปที่ทำจากค่าเอียงใหม่และค่าเอียงเดิม (ย่อเหลือ 60 × 90 แล้ววัดความต่างเฉลี่ย)
// คืนค่าตั้งเดิม เอาปกจับคู่ออก โหลดหน้าใหม่ แล้วลบโฟลเดอร์ตอนจบ
import { mkdirSync, rmSync, copyFileSync, existsSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { connect, sleep } from "./lib/cdp-client.mjs";

const T = "D:/movie-shelf/src-tauri/tools",
  DIR = "D:\\dev\\tmp\\ชั้นเทสเอียง",
  STEM = "เอียง (2025)",
  MOV = `${DIR}\\${STEM}.mkv`,
  IMG = `${DIR}\\รูป\\ปกลาย.jpg`;
rmSync(DIR, { recursive: true, force: true });
mkdirSync(`${DIR}\\รูป`, { recursive: true });
copyFileSync("D:\\dev\\tmp\\ชั้นเทสเฟรมพิเศษ\\DVD จอกว้าง (2025).mkv", MOV);
execFileSync(`${T}/ffmpeg.exe`, [
  "-hide_banner",
  "-loglevel",
  "error",
  "-y",
  "-f",
  "lavfi",
  "-i",
  "testsrc2=s=1200x1800:d=1",
  "-frames:v",
  "1",
  "-q:v",
  "2",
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
const small = (f) =>
  execFileSync(`${T}/ffmpeg.exe`, [
    "-hide_banner",
    "-loglevel",
    "error",
    "-i",
    f,
    "-vf",
    "scale=60:90:flags=area",
    "-f",
    "rawvideo",
    "-pix_fmt",
    "rgb24",
    "-",
  ]);
const mad = (a, b) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]);
  return +(s / a.length).toFixed(2);
};
const GEO = { rotate: 0, flip: false, mode: "crop", x: 0, y: 0, w: 1, h: 1, pad: "#f6dbe5", tilt: 3, aspect: "" };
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
  const sc = await inv("link_set_crop", { id, orient: "tall", geo: GEO });
  const cf = await inv("link_confirm", { which: id });
  const lk = (await inv("get_library")).movies.find((x) => x.id === id)?.linked?.[0];
  check(
    "จับคู่รูปลายเป็นปกตั้งเอียง +3°",
    !!id && !sc?.error && cf.done === 1 && lk?.geo?.tilt === 3,
    JSON.stringify({ e: sc?.error, done: cf.done, tilt: lk?.geo?.tilt }),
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
  await waitFor(() => !!document.querySelector("[data-pp]") && !!document.querySelector(".vfile"), 30000);
  // เปิดหน้าครอป
  await ev(() =>
    [...document.querySelectorAll('[data-card="poster"] button')]
      .find((b) => b.innerText.includes("ครอป/แปลงรูป"))
      ?.click(),
  );
  await waitFor(() => !!document.querySelector("[data-use]"), 20000);
  await sleep(600);
  const t0 = await ev(() => ({
    bar: !!document.querySelector("[data-tilt]"),
    val: document.querySelector("[data-tilt-val]")?.textContent ?? null,
  }));
  check("AUDIT 53 หน้าครอปของหน้าใส่โปสเตอร์มีแถบปรับเอียง บอกค่าเดิม +3°", t0.bar && t0.val === "+3°", JSON.stringify(t0));
  for (let i = 0; i < 4; i++) {
    await ev(() => document.querySelector("[data-tilt-plus]")?.click());
    await sleep(250);
  }
  const t1 = await ev(() => document.querySelector("[data-tilt-val]")?.textContent ?? null);
  await sleep(800);
  await ev(() => document.querySelector("[data-use]")?.click());
  await waitFor(() => !document.querySelector("[data-use]"), 15000);
  await waitFor(() => {
    const b = document.querySelector("[data-start]");
    return !!b && b.getAttribute("aria-disabled") !== "true";
  }, 60000);
  await ev(() => document.querySelector("[data-start]")?.click());
  await waitFor(() => !!document.querySelector('[data-run="done"],[data-run="failed"]'), 180000);
  const run = await ev(() => document.querySelector("[data-run]")?.dataset.run);
  const geo = await c.evaluate(`import("/src/lib/posterJob.ts").then((m) => m.getPosterJob().choice?.geo ?? null)`);
  check(
    "AUDIT 53 ปรับเป็น +5° แล้วงานใส่โปสเตอร์ใช้ค่าเอียงใหม่",
    t1 === "+5°" && run === "done" && geo?.tilt === 5,
    JSON.stringify({ t1, run, tilt: geo?.tilt }),
  );
  // เทียบปกที่แนบกับรูปที่ทำจากค่าเอียงใหม่และค่าเดิม
  const out = existsSync(MOV)
    ? MOV
    : readdirSync(DIR)
        .filter((f) => /\.mkv$/i.test(f))
        .map((f) => `${DIR}\\${f}`)[0];
  const j = JSON.parse(execFileSync(`${T}/mkvmerge.exe`, ["-J", out]).toString("utf8"));
  const a = (j.attachments ?? []).find((x) => x.file_name === "cover.jpg");
  const att = `${DIR}\\ปกที่แนบ.jpg`;
  if (a) execFileSync(`${T}/mkvextract.exe`, [out, "attachments", `${a.id}:${att}`], { stdio: "ignore" });
  // ภาพตัวอย่างของคำสั่งทำรูปใช้ช่องเดียวกัน ทำรูปใหม่แล้วไฟล์ก่อนหน้าถูกลบ ย่ออ่านทันทีหลังทำแต่ละรูป
  const rNew = geo
    ? await inv("poster_render", {
        req: { geo, format: "jpg", quality: 90, choose: false, sizes: false, target: null },
      })
    : null;
  const sNew = rNew?.preview ? small(rNew.preview) : null;
  const rOld = geo
    ? await inv("poster_render", {
        req: { geo: { ...geo, tilt: 3 }, format: "jpg", quality: 90, choose: false, sizes: false, target: null },
      })
    : null;
  const sOld = rOld?.preview ? small(rOld.preview) : null;
  if (a && sNew && sOld) {
    const A = small(att),
      dNew = mad(A, sNew),
      dOld = mad(A, sOld);
    console.log(`   ความต่างเฉลี่ยของปกที่แนบ กับรูปเอียง +5° ${dNew} · กับรูปเอียง +3° ${dOld}`);
    check(
      "AUDIT 53 ปกที่แนบในไฟล์เอียงตามค่าใหม่ ใกล้รูปเอียง +5° ชัดกว่ารูปเอียง +3°",
      dNew < 4 && dOld > dNew * 2,
      `+5° ${dNew} · +3° ${dOld}`,
    );
  } else
    check(
      "AUDIT 53 ปกที่แนบในไฟล์เอียงตามค่าใหม่",
      false,
      JSON.stringify({ att: !!a, rNew: rNew?.error ?? !!rNew, rOld: rOld?.error ?? !!rOld }),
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
